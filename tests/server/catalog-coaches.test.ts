import { beforeEach, describe, expect, it } from 'vitest';
import { setup, type TestEnv } from './helpers.ts';

let t: TestEnv;
let admin: string;
beforeEach(async () => {
  t = setup();
  admin = await t.login('admin@gym.test');
});

const plan = { name: '1 Bulan Starter', price: 425000, durationDays: 30, periodLabel: 'per bulan', features: ['Akses gym'], isPopular: true, isActive: true };
const state = async (cookie?: string) => (await t.call('GET', '/api/state', { cookie })).json;

describe('price list', () => {
  it('new orders use the edited price while an open order keeps its own', async () => {
    const siti = await t.login('siti@gym.test');
    const buy = async () => {
      const res = await t.call('POST', '/api/payments/orders', { cookie: siti, body: { kind: 'MEMBERSHIP', itemId: 'plan-1m', method: 'MANUAL_CASH' } });
      return (t.db.prepare('SELECT amount FROM payments WHERE id = ?').get(res.json.paymentId) as { amount: number }).amount;
    };
    expect(await buy()).toBe(380000);
    expect((await t.call('PUT', '/api/admin/membership-plans/plan-1m', { cookie: admin, body: plan })).status).toBe(200);
    expect(await buy()).toBe(425000);
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM payments WHERE member_id = 'member-siti' AND status = 'PENDING' AND amount = 380000").get()).toEqual({ n: 1 });
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'UPDATE_PLAN'").get()).toEqual({ n: 1 });
    // Only one plan carries the "popular" badge
    expect(t.db.prepare('SELECT id FROM membership_plans WHERE is_popular = 1').all()).toEqual([{ id: 'plan-1m' }]);
  });

  it('a hidden package disappears for buyers, cannot be ordered, and stays visible to admins', async () => {
    const siti = await t.login('siti@gym.test');
    const pack = { name: 'Paket Kickstart', price: 1200000, sessionCount: 4, description: '', isPopular: false, isActive: false };
    expect((await t.call('PUT', '/api/admin/pt-packages/pt-4', { cookie: admin, body: pack })).status).toBe(200);
    const ids = (s: { ptPackages: { id: string }[] }) => s.ptPackages.map(p => p.id);
    expect(ids(await state())).not.toContain('pt-4');
    expect(ids(await state(siti))).not.toContain('pt-4');
    expect(ids(await state(admin))).toContain('pt-4');
    expect((await t.call('POST', '/api/payments/orders', { cookie: siti, body: { kind: 'PT_PACKAGE', itemId: 'pt-4', method: 'MANUAL_CASH' } })).status).toBe(404);
  });

  it('refuses unusable prices and unknown packages', async () => {
    for (const price of [0, -1, 1000.5]) {
      expect((await t.call('PUT', '/api/admin/membership-plans/plan-1m', { cookie: admin, body: { ...plan, price } })).status).toBe(400);
    }
    expect((await t.call('PUT', '/api/admin/membership-plans/tidak-ada', { cookie: admin, body: plan })).status).toBe(404);
  });
});

describe('coach accounts', () => {
  const coach = {
    fullName: 'Coach Baru', email: 'baru@gym.test', phone: '0812-9999-0001', title: 'Personal Trainer',
    specialties: ['Strength'], certifications: [], experienceYears: 2, bio: '', pricePerSession: 250000,
  };

  it('a new coach can sign in, must change the password, and is bookable but not yet public', async () => {
    const res = await t.call('POST', '/api/admin/coaches', { cookie: admin, body: coach });
    expect(res.status).toBe(201);
    const { id, temporaryPassword } = res.json;
    const login = await t.call('POST', '/api/auth/login', { body: { email: coach.email, password: temporaryPassword } });
    expect(login.json).toMatchObject({ role: 'COACH', mustChangePassword: true });
    expect((await state()).coachProfiles[id]).toBeUndefined();
    expect((await state(admin)).coachProfiles[id].commissionRatePercent).toBe(40);

    const reza = await t.login('reza@gym.test');
    const booking = { coachId: id, date: '2026-10-20', time: '14:00' }; // a Tuesday
    expect((await t.call('POST', '/api/member/pt-sessions', { cookie: reza, body: booking })).status).toBe(201);
    expect(JSON.stringify(t.db.prepare('SELECT details FROM audit_logs').all())).not.toContain(temporaryPassword);
  });

  it('refuses a duplicate email or phone number', async () => {
    expect((await t.call('POST', '/api/admin/coaches', { cookie: admin, body: { ...coach, email: 'reza@gym.test' } })).status).toBe(409);
    await t.call('POST', '/api/admin/coaches', { cookie: admin, body: coach });
    expect((await t.call('POST', '/api/admin/coaches', { cookie: admin, body: { ...coach, email: 'lain@gym.test' } })).status).toBe(409);
  });

  it('edits a profile and rejects a stale copy', async () => {
    const { version } = (await state(admin)).coachProfiles['coach-hendra'];
    const { email: _e, phone: _p, ...fields } = coach;
    const put = () => t.call('PUT', '/api/admin/coaches/coach-hendra', { cookie: admin, body: { ...fields, version } });
    expect((await put()).status).toBe(200);
    expect((await state(admin)).coachProfiles['coach-hendra']).toMatchObject({ fullName: 'Coach Baru', pricePerSession: 250000 });
    expect((await put()).json.error.code).toBe('STALE_VERSION');
  });

  it('closing an account is refused while sessions or classes remain, then signs the coach out until reopened', async () => {
    const setActive = (id: string, active: boolean) => t.call('PUT', `/api/admin/coaches/${id}/active`, { cookie: admin, body: { active } });
    expect((await setActive('coach-hendra', false)).status).toBe(409);
    expect((await setActive('user-admin', false)).status).toBe(404);

    const { id, temporaryPassword } = (await t.call('POST', '/api/admin/coaches', { cookie: admin, body: coach })).json;
    await t.call('PATCH', '/api/admin/members/member-siti', { cookie: admin, body: { assignedCoachId: id } });
    const cookie = await t.login(coach.email, temporaryPassword);
    expect((await setActive(id, false)).status).toBe(200);
    expect((await state(cookie)).me).toBeNull();
    expect((await t.call('POST', '/api/auth/login', { body: { email: coach.email, password: temporaryPassword } })).status).toBe(401);
    expect(t.db.prepare("SELECT assigned_coach_id AS c FROM member_profiles WHERE user_id = 'member-siti'").get()).toEqual({ c: null });
    expect((await setActive(id, true)).status).toBe(200);
    await t.login(coach.email, temporaryPassword);
  });

  it('coach portraits are public, replaced files disappear, and progress photos never leak through that route', async () => {
    const png = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]).toString('base64')}`;
    const upload = (dataUrl: string) => t.call('PUT', '/api/admin/coaches/coach-hendra/photo', { cookie: admin, body: { dataUrl } });
    const url = async () => (await state()).coachProfiles['coach-hendra'].photoUrl as string;
    expect((await upload(png)).status).toBe(200);
    const first = await url();
    expect((await t.call('GET', first)).headers.get('content-type')).toBe('image/png');
    expect((await upload(png)).status).toBe(200);
    expect((await t.call('GET', first)).status).toBe(404);
    expect((await t.call('GET', await url())).status).toBe(200);
    expect((await upload(`data:image/png;base64,${Buffer.from('<script>').toString('base64')}`)).status).toBe(400);

    const reza = await t.login('reza@gym.test');
    await t.call('POST', '/api/member/photos', { cookie: reza, body: { dataUrl: png, notes: '' } });
    const { storage_key } = t.db.prepare('SELECT storage_key FROM progress_photos ORDER BY created_at DESC LIMIT 1').get() as { storage_key: string };
    expect((await t.call('GET', `/api/coach-photos/${storage_key}`)).status).toBe(404);
  });
});

describe('new packages and equipment', () => {
  it('a new plan and PT package can be bought right away', async () => {
    const siti = await t.login('siti@gym.test');
    await t.call('POST', '/api/admin/membership-plans', { cookie: admin, body: { ...plan, name: 'Paket Pelajar', price: 250000 } });
    await t.call('POST', '/api/admin/pt-packages', { cookie: admin, body: { name: 'Paket Coba', price: 275000, sessionCount: 1, description: '', isPopular: false, isActive: true } });
    const s = await state(siti);
    const student = s.membershipPlans.at(-1);
    expect(student).toMatchObject({ name: 'Paket Pelajar', price: 250000 });
    expect(s.ptPackages.at(-1)).toMatchObject({ name: 'Paket Coba', sessionCount: 1 });
    expect((await t.call('POST', '/api/payments/orders', { cookie: siti, body: { kind: 'MEMBERSHIP', itemId: student.id, method: 'MANUAL_CASH' } })).status).toBe(201);
  });

  it('adds equipment and only deletes units without damage reports', async () => {
    const add = async (name: string) => {
      const res = await t.call('POST', '/api/admin/equipment', { cookie: admin, body: { name, category: 'Cardio', location: 'Lantai 1', nextServiceDate: null } });
      expect(res.status).toBe(201);
      return (t.db.prepare('SELECT id FROM equipment WHERE name = ?').get(name) as { id: string }).id;
    };
    const [reported, clean] = [await add('Rower Uji'), await add('Sepeda Uji')];
    const reza = await t.login('reza@gym.test');
    expect((await t.call('POST', '/api/member/equipment-reports', { cookie: reza, body: { equipmentId: reported, issue: 'Tali tarik macet' } })).status).toBe(201);
    expect((await t.call('DELETE', `/api/admin/equipment/${reported}`, { cookie: admin })).status).toBe(409);
    expect((await t.call('DELETE', `/api/admin/equipment/${clean}`, { cookie: admin })).status).toBe(200);
  });
});
