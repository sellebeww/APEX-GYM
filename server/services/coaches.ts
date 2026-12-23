import type { Actor, Deps } from '../context.ts';
import { tx } from '../db/index.ts';
import { audit } from '../lib/audit.ts';
import { hashPassword, newId, temporaryPassword } from '../lib/crypto.ts';
import { conflict, notFound } from '../lib/errors.ts';
import { decodePhoto } from '../lib/storage.ts';

export interface NewCoach {
  fullName: string;
  email: string;
  phone: string;
  title: string;
  specialties: string[];
  certifications: string[];
  experienceYears: number;
  bio: string;
  pricePerSession: number;
}

/**
 * Creates a coach login plus profile, hidden from the public site until an admin approves it.
 * The temporary password is returned once and must be changed at first login.
 */
export async function createCoach(deps: Deps, actor: Actor, input: NewCoach, ip: string) {
  const { db } = deps;
  const now = deps.now();
  const iso = now.toISOString();
  const digits = input.phone.replace(/\D/g, '');
  const password = temporaryPassword();
  const hash = await hashPassword(password);
  return tx(db, () => {
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(input.email)) throw conflict('Email sudah terdaftar.');
    if (db.prepare('SELECT 1 FROM users WHERE phone_digits = ?').get(digits)) throw conflict('Nomor telepon sudah terdaftar.');
    const id = newId('coach');
    db.prepare(
      `INSERT INTO users (id, role, name, email, phone, phone_digits, password_hash, must_change_password, created_at, updated_at)
       VALUES (?, 'COACH', ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(id, input.fullName, input.email, input.phone, digits, hash, iso, iso);
    db.prepare(
      `INSERT INTO coach_profiles (user_id, full_name, title, specialties, certifications, experience_years, bio, price_per_session)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, input.fullName, input.title, JSON.stringify(input.specialties), JSON.stringify(input.certifications), input.experienceYears, input.bio, input.pricePerSession);
    // Without rows here nobody can book the coach. Monday to Saturday until the coach sets their own hours.
    const day = db.prepare("INSERT INTO coach_availability (coach_id, day_of_week, start_time, end_time, is_available) VALUES (?, ?, '07:00', '21:00', ?)");
    for (let dow = 0; dow < 7; dow++) day.run(id, dow, dow === 0 ? 0 : 1);
    audit(db, actor, 'CREATE_COACH', `Akun coach ${input.fullName} (${input.email}) dibuat`, ip, now);
    return { id, temporaryPassword: password };
  });
}

/**
 * Closes or reopens a coach account. Closing signs the coach out and releases their clients; it is refused
 * while members still have booked sessions or classes with them, so nobody arrives to an absent coach.
 */
export function setCoachActive(deps: Deps, actor: Actor, coachId: string, active: boolean, ip: string) {
  const { db } = deps;
  const now = deps.now();
  const iso = now.toISOString();
  tx(db, () => {
    const coach = db.prepare("SELECT name FROM users WHERE id = ? AND role = 'COACH'").get(coachId) as { name: string } | undefined;
    if (!coach) throw notFound('Coach tidak ditemukan.');
    if (!active) {
      const count = (sql: string, ...params: unknown[]) => (db.prepare(sql).get(...params) as { n: number }).n;
      const sessions = count("SELECT COUNT(*) AS n FROM training_sessions WHERE coach_id = ? AND status = 'SCHEDULED' AND ends_at > ?", coachId, iso);
      const classes = count('SELECT COUNT(*) AS n FROM group_classes WHERE coach_id = ?', coachId);
      if (sessions || classes) throw conflict(`${coach.name} masih punya ${sessions} sesi PT terjadwal dan ${classes} kelas. Batalkan sesi dan hapus kelasnya dulu.`);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(coachId);
      db.prepare('UPDATE member_profiles SET assigned_coach_id = NULL, version = version + 1, updated_at = ? WHERE assigned_coach_id = ?').run(iso, coachId);
      db.prepare('UPDATE coach_profiles SET is_public_approved = 0, version = version + 1 WHERE user_id = ?').run(coachId);
    }
    db.prepare('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?').run(active ? 1 : 0, iso, coachId);
    audit(db, actor, active ? 'REACTIVATE_COACH' : 'DEACTIVATE_COACH', `Akun coach ${coach.name} ${active ? 'diaktifkan kembali' : 'dinonaktifkan'}`, ip, now);
  });
}

export function setCoachPhoto(deps: Deps, actor: Actor, coachId: string, dataUrl: string, ip: string) {
  const { db, storage } = deps;
  const { data, mime } = decodePhoto(dataUrl);
  const coach = db.prepare('SELECT full_name, photo_url FROM coach_profiles WHERE user_id = ?').get(coachId) as { full_name: string; photo_url: string | null } | undefined;
  if (!coach) throw notFound('Coach tidak ditemukan.');
  const key = storage.save(data, mime);
  try {
    tx(db, () => {
      db.prepare('UPDATE coach_profiles SET photo_url = ?, version = version + 1 WHERE user_id = ?').run(`/api/coach-photos/${key}`, coachId);
      audit(db, actor, 'UPDATE_COACH', `Foto ${coach.full_name} diganti`, ip, deps.now());
    });
  } catch (err) {
    storage.remove(key);
    throw err;
  }
  const old = coach.photo_url?.match(/^\/api\/coach-photos\/(.+)$/);
  if (old) storage.remove(old[1]);
}
