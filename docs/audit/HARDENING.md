# Hardening server dan data (23 Desember 2026)

## Yang diperbaiki

| Area | Masalah | Perbaikan | Test |
|---|---|---|---|
| Webhook Midtrans | Tanda tangan dihitung dengan server key. Sejak 28 Oktober 2026 Midtrans memakai Signature Secret Key terpisah, sehingga webhook sah dari akun baru ditolak 401 | `MIDTRANS_SIGNATURE_SECRET_KEY`, dengan server key sebagai cadangan untuk akun lama | `payments.test.ts` |
| Webhook Midtrans | Event dicatat sebelum dikonfirmasi. Bila Status API gagal sesaat, pengiriman ulang dianggap duplikat dan pembayaran sah tidak pernah aktif | Event dicatat setelah diproses; hasil belum terkonfirmasi dibalas 503 agar Midtrans mengirim ulang | `payments.test.ts` |
| Webhook Midtrans | `signature_key` bukan string menyebabkan error 500 | Tipe field diperiksa: 400 atau 401 | `payments.test.ts` |
| Rate limit login | Dengan `TRUST_PROXY=true`, entri pertama `X-Forwarded-For` dipakai. Nilai itu bisa dipalsukan bila proxy menambahkan (bukan menimpa) header | Entri dihitung dari kanan sesuai jumlah proxy tepercaya (`TRUST_PROXY=true` satu, `2` untuk CDN + proxy) | `auth.test.ts` |
| Bayar setelah dibatalkan | Pesanan `FAILED`/`EXPIRED` yang tetap dibayar di halaman Midtrans tidak pernah aktif, padahal uangnya masuk | Bila Status API mengonfirmasi lunas, paket diaktifkan sekali dan dicatat di audit log. Pesanan yang sudah di-refund tidak bisa aktif lagi | `payments.test.ts` |
| Paket di produksi | Paket hanya dibuat oleh data demo, jadi database produksi baru tidak bisa berjualan | Katalog kosong diisi paket standar saat start; katalog yang sudah ada tidak disentuh | `seed.test.ts` |
| Password sementara | Kewajiban ganti password hanya ditampilkan UI; API tetap terbuka | Server membalas 403 `PASSWORD_CHANGE_REQUIRED` sampai password diganti | `auth.test.ts` |

## Yang ditinjau dan sudah memadai

- **Otorisasi**: `authorization.test.ts` sekarang membaca semua rute `/api/admin`, `/api/coach`, dan `/api/member` langsung dari router dan memastikan pengunjung anonim (401) serta peran yang salah (403) ditolak. Akses antar-member dan antar-coach diuji terpisah.
- **Login**: 30 percobaan per IP dan 10 per akun tiap 15 menit, ditambah kunci akun setelah 8 kegagalan.
- **Validasi input**: semua body JSON lewat skema zod, kecuali webhook yang diperiksa di `server/payments/midtrans.ts`. Query SQL memakai parameter.
- **Header**: CSP, `nosniff`, `X-Frame-Options`, COOP/CORP, `Permissions-Policy`, dan HSTS di production.
- **CORS**: sengaja tidak diaktifkan, jadi origin lain tidak bisa membaca respons. Test baru menjaga hal ini.
- **Data demo**: database kosong diisi otomatis dari `server/db/seed.ts` saat mode demo aktif. Semua akun memakai domain `.test` (dijaga `seed.test.ts`), `data/` diabaikan git, dan riwayat git tidak memuat file database.

## Ringkasan npm audit

| Perintah | Sebelum | Sesudah `npm audit fix` |
|---|---|---|
| `npm audit --omit=dev` | 4 (3 sedang, 1 kritis) | 0 |
| `npm audit` | 6 (5 sedang, 1 kritis) | 0 |

Pembaruan tanpa `--force`, jadi tetap dalam rentang versi `package.json`: `vite` 8.4.5 (kritis: eksekusi kode lewat dev server yang terbuka ke jaringan), `hono` 4.13.28, `@hono/node-server` 2.1.13, `vitest` 4.1.12, dan `semver`.

## Risiko yang masih terbuka

- **Harga paket**: belum ada layar admin; perubahan lewat SQL (lihat README).
- Rate limiter disimpan di memori: hanya efektif untuk satu instance dan kembali nol saat restart.
