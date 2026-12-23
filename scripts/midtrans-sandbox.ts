// Copyright (c) 2026 Vassel Goleyu. MIT License.
/**
 * End-to-end payment check against the real Midtrans SANDBOX (never production):
 *   npm run test:midtrans            BCA virtual account
 *   npm run test:midtrans -- QRIS    QRIS
 * Runs the real app on an in-memory database, so nothing touches ./data. Guide: docs/MIDTRANS-SANDBOX.md
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { setup } from '../tests/server/helpers.ts';

const WAIT_MINUTES = 10;
const method = process.argv[2] ?? 'TRANSFER_BCA';
const { MIDTRANS_SERVER_KEY, MIDTRANS_SIGNATURE_SECRET_KEY, MIDTRANS_IS_PRODUCTION } = process.env;

function stop(message: string): never {
  console.error(message);
  process.exit(2);
}
if (!['TRANSFER_BCA', 'QRIS'].includes(method)) stop(`Metode tidak dikenal: ${method}. Pilih TRANSFER_BCA atau QRIS.`);
if (MIDTRANS_IS_PRODUCTION && !['false', '0'].includes(MIDTRANS_IS_PRODUCTION.toLowerCase())) stop('MIDTRANS_IS_PRODUCTION aktif. Skrip ini hanya untuk sandbox; tidak ada yang dijalankan.');
if (!MIDTRANS_SERVER_KEY || !MIDTRANS_SIGNATURE_SECRET_KEY) {
  stop(`Kunci sandbox belum lengkap; tidak ada transaksi yang dibuat.
1. Buka https://dashboard.sandbox.midtrans.com, lalu Settings > Access Keys.
2. Isi MIDTRANS_SERVER_KEY dan MIDTRANS_SIGNATURE_SECRET_KEY di file .env (diabaikan git).
3. Jalankan lagi: npm run test:midtrans
Panduan lengkap: docs/MIDTRANS-SANDBOX.md`);
}

const ok = (text: string) => console.info(`  OK  ${text}`);

const t = setup({
  now: new Date(),
  env: { PAYMENT_PROVIDER: 'midtrans', MIDTRANS_SERVER_KEY, MIDTRANS_SIGNATURE_SECRET_KEY, MIDTRANS_IS_PRODUCTION: 'false' },
});
const paymentStatus = () => (t.db.prepare('SELECT status FROM payments WHERE id = ?').get(paymentId) as { status: string }).status;
const endDate = () => (t.db.prepare("SELECT end_date FROM member_profiles WHERE user_id = 'member-siti'").get() as { end_date: string }).end_date;
const hook = (body: unknown) => t.call('POST', '/api/payments/webhooks/midtrans', { body, headers: { origin: '', 'x-apex-csrf': '' } });

console.info('1. Membuat transaksi di sandbox');
const cookie = await t.login('siti@gym.test');
const order = await t.call('POST', '/api/payments/orders', { cookie, body: { kind: 'MEMBERSHIP', itemId: 'plan-1m', method } });
assert.equal(order.status, 201, `Midtrans menolak transaksi: ${JSON.stringify(order.json)}. Periksa server key sandbox dan izin Snap Checkout (Write).`);
const paymentId: string = order.json.paymentId;
const row = t.db.prepare('SELECT provider_order_id, checkout_url, amount FROM payments WHERE id = ?').get(paymentId) as { provider_order_id: string; checkout_url: string; amount: number };
assert.equal(new URL(row.checkout_url).host, 'app.sandbox.midtrans.com');
assert.equal(paymentStatus(), 'PENDING');
ok(`transaksi ${row.provider_order_id} (Rp${row.amount.toLocaleString('id-ID')}) berstatus PENDING`);

console.info(`\n2. Bayar dengan simulator (menunggu maksimal ${WAIT_MINUTES} menit)`);
console.info(`   Halaman bayar: ${row.checkout_url}`);
console.info(`   Simulator    : https://simulator.sandbox.midtrans.com/${method === 'QRIS' ? 'v2/qris/index' : 'bca/va/index'}`);
const deadline = Date.now() + WAIT_MINUTES * 60_000;
let paid = await t.deps.gateway.fetchStatus(row.provider_order_id);
while (paid?.status !== 'SUCCESS') {
  if (paid && paid.status !== 'PENDING') stop(`Transaksi berakhir dengan status ${paid.status}. Jalankan ulang skrip.`);
  if (Date.now() > deadline) stop('Belum ada pembayaran terkonfirmasi. BELUM TERBUKTI: langkah 3 sampai 5 tidak dijalankan. Bila sudah dibayar, periksa izin baca Core API/Snap pada server key.');
  await sleep(5_000);
  paid = await t.deps.gateway.fetchStatus(row.provider_order_id);
}
assert.equal(paid.grossAmount, row.amount);
ok('Status API Midtrans melaporkan lunas dengan nominal yang cocok');

// The Status API answers with the same signed fields as a notification, so this body carries a
// signature made by Midtrans itself, not one computed here.
const real = paid.raw as Record<string, string>;

console.info('\n3. Tanda tangan webhook');
const before = endDate();
const flipped = (real.signature_key?.startsWith('0') ? '1' : '0') + real.signature_key?.slice(1);
for (const [name, body] of Object.entries({
  'tanda tangan diubah': { ...real, signature_key: flipped },
  'tanda tangan dihapus': { ...real, signature_key: undefined },
  'nominal diubah': { ...real, gross_amount: '1.00' },
  'order_id diubah': { ...real, order_id: `${real.order_id}x` },
})) {
  assert.equal((await hook(body)).status, 401, name);
  ok(`${name}: ditolak 401`);
}
assert.equal(paymentStatus(), 'PENDING');
assert.equal(endDate(), before);

console.info('\n4. Notifikasi asli');
const first = await hook(real);
assert.notEqual(first.status, 401, 'Tanda tangan asli Midtrans ditolak. Periksa MIDTRANS_SIGNATURE_SECRET_KEY.');
assert.equal(first.json.result, 'settled', JSON.stringify(first.json));
assert.equal(paymentStatus(), 'SUCCESS');
const after = endDate();
assert.ok(after > before);
ok(`tanda tangan buatan Midtrans diterima; membership aktif s/d ${after}`);

console.info('\n5. Idempotensi dan replay');
for (const r of await Promise.all([hook(real), hook(real), hook(real)])) {
  assert.equal(r.status, 200);
  assert.equal(r.json.result, 'duplicate');
}
await t.call('POST', `/api/payments/${paymentId}/refresh`, { cookie });
assert.equal(endDate(), after);
assert.deepEqual(t.db.prepare('SELECT COUNT(*) AS n FROM payment_events WHERE payment_id = ?').get(paymentId), { n: 1 });
ok('3 pengiriman ulang serentak diabaikan; masa aktif tidak bertambah');

console.info('\nLULUS. Pengiriman webhook lewat internet (Midtrans ke server Anda) diuji terpisah: docs/MIDTRANS-SANDBOX.md bagian 4.');
