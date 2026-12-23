<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/apex-logo-dark.png">
  <img src="docs/brand/apex-logo-light.png" alt="APEX Gym" width="220">
</picture>

### Satu platform untuk member, coach, dan admin.

<p>Aplikasi web gym: situs publik, area member, area coach, dan panel admin.</p>

<p><img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&labelColor=3a3f47" alt="React 19"> <img src="https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white&labelColor=3a3f47" alt="TypeScript 7"> <img src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white&labelColor=3a3f47" alt="Vite 8"> <img src="https://img.shields.io/badge/Tailwind-4-38BDF8?logo=tailwindcss&logoColor=white&labelColor=3a3f47" alt="Tailwind 4"> <img src="https://img.shields.io/badge/Hono-API-E36002?logo=hono&logoColor=white&labelColor=3a3f47" alt="Hono API"> <img src="https://img.shields.io/badge/SQLite-better--sqlite3-003B57?logo=sqlite&logoColor=white&labelColor=3a3f47" alt="SQLite better-sqlite3"> <img src="https://img.shields.io/badge/status-siap%20staging-d4a017?labelColor=3a3f47" alt="status siap staging"></p>

<p><a href="https://sellebew-apex-gym.vercel.app"><b>Lihat demo langsung &rarr;</b></a></p>
</div>

> **Status:** siap diuji dan siap staging. **Belum terbukti siap untuk pelanggan nyata**: pembayaran Midtrans **belum terbukti** karena belum pernah dijalankan terhadap akun sandbox atau produksi sungguhan (skripnya sudah tersedia, lihat [panduan sandbox](docs/MIDTRANS-SANDBOX.md)), Safari/iOS belum diuji di perangkat, dan belum ada penetration test independen. Lihat [Batasan](#batasan-dan-yang-belum-terbukti).

## Persyaratan

- Node.js **>= 22.18** (server dijalankan langsung dari TypeScript, tanpa langkah kompilasi)
- npm (package manager yang dipakai; satu-satunya lockfile adalah `package-lock.json`)

## Menjalankan untuk development

```bash
npm install
npm run dev:server      # API di http://127.0.0.1:8787 (membuat DB demo sintetis di ./data pada run pertama)
npm run dev             # frontend di http://127.0.0.1:3000, /api diteruskan ke server
```

Semua variabel environment opsional di development (lihat `.env.example`). Untuk mulai dari data kosong lagi, hentikan server lalu hapus folder `data/`.

### Modul native `better-sqlite3`

Server dan tes memakai `better-sqlite3`, modul native yang harus cocok dengan versi Node, OS, dan arsitektur CPU. `npm ci` biasanya mengunduh binary siap pakai atau mengompilasinya. Bila skrip instalasi dilewati (`ignore-scripts`) atau versi Node diganti setelah instalasi, server dan tes gagal dengan pesan seperti `Could not locate the bindings file` atau `was compiled against a different Node.js version`.

```bash
npm run native:check            # tanpa output = modul siap dipakai
npm rebuild better-sqlite3      # jalankan bila perintah di atas gagal
```

Bila tidak ada binary siap pakai untuk platform Anda, rebuild membutuhkan Python 3 dan compiler C++ (macOS: `xcode-select --install`; Debian/Ubuntu: `sudo apt install python3 build-essential`; Windows: Visual Studio Build Tools dengan workload C++).

### Akun demo (khusus development)

`DEMO_MODE` aktif otomatis di development: DB kosong diisi data sintetis dan tombol **Akun Demo** muncul di header. Password semua akun demo: `ApexDemo2026` (ubah dengan `SEED_PASSWORD` sebelum run pertama). Server **menolak start** di production jika `DEMO_MODE=true`.

| Peran | Email |
|---|---|
| Admin | `admin@gym.test` |
| Coach | `hendra@gym.test`, `sarah@gym.test`, ... |
| Member | `reza@gym.test` (aktif), `nadia@gym.test` (segera habis), `siti@gym.test` (kedaluwarsa) |

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run typecheck` | `tsc` strict untuk frontend, server, dan tes E2E |
| `npm run lint` | oxlint |
| `npm run native:check` | memastikan modul native `better-sqlite3` bisa dimuat |
| `npm test` | unit + integrasi (vitest; server diuji lewat `app.request` dengan DB in-memory) |
| `npm run test:e2e` | build lalu Playwright (Chromium; server + DB sementara di `test-results/`). Pertama kali: `npx playwright install chromium` |
| `npm run build` | build produksi frontend ke `dist/` |
| `npm run check` | typecheck + lint + test + build |
| `npm run test:midtrans` | uji pembayaran terhadap **sandbox** Midtrans sungguhan (butuh kunci Anda, lihat [docs/MIDTRANS-SANDBOX.md](docs/MIDTRANS-SANDBOX.md)) |
| `npm audit` | audit dependensi (butuh internet) |

## Fitur: nyata (server) vs simulasi

Nyata, divalidasi dan disimpan server (SQLite, transaksi, versi optimistik untuk edit bersamaan, audit log):

- Login/registrasi/logout, sesi cookie `HttpOnly` + `SameSite=Lax` (`__Host-` di HTTPS), password di-hash scrypt, kunci akun setelah 8 kegagalan, rate limit login.
- Otorisasi per peran di setiap endpoint; member hanya menerima datanya sendiri (profil, pembayaran, chat, dll.).
- QR check-in: token bertanda tangan HMAC, berlaku 60 detik, sekali pakai (anti-replay), pencatatan check-in atomik, anti double check-in 20 menit.
- Pembayaran: harga selalu dari server; tunai tetap **PENDING** sampai admin mengonfirmasi; konfirmasi ganda tidak memperpanjang dua kali; webhook Midtrans memverifikasi signature dan idempoten; refund.
- Booking PT (slot, kuota, aturan batal 12 jam, zona waktu WIB), kelas studio (bentrok coach/ruangan), referral, meal plan, workout tracker, progres tubuh + foto (validasi isi file, metadata JPEG dibuang), chat coach, survei, tiket, pengumuman, keuangan + ekspor CSV (aman dari formula injection), audit log.
- Header keamanan (CSP ketat, HSTS di production, `frame-ancestors 'none'`), CSRF (origin + header khusus), batas ukuran body.

Simulasi / belum terbukti:

- **Simulator pembayaran** (`PAYMENT_PROVIDER=simulator`): hanya development. Tidak ada uang sungguhan.
- **Midtrans**: **belum terbukti**. Tes otomatis memakai Midtrans palsu. Skrip `npm run test:midtrans` baru dijalankan terhadap tiruan, belum dengan kredensial sandbox sungguhan.
- **Notifikasi WhatsApp/email tidak ada.** Reset password dilakukan admin (password sementara ditampilkan sekali, wajib diganti saat login).

## Konfigurasi production (wajib dilakukan pemilik)

Salin `.env.example`, isi di server (jangan commit). Di production server menolak start jika konfigurasi tidak aman.

| Variabel | Keterangan |
|---|---|
| `NODE_ENV=production` | mengaktifkan aturan ketat |
| `PUBLIC_URL` | URL HTTPS situs, mis. `https://apexgym.example.com` |
| `QR_SIGNING_SECRET` | 32+ karakter acak (`openssl rand -hex 32`). Mengganti nilai ini membatalkan semua QR yang sedang aktif |
| `PAYMENT_PROVIDER=midtrans` | `simulator` dilarang di production |
| `MIDTRANS_SERVER_KEY` | dari dashboard Midtrans (Settings → Access Keys); `MIDTRANS_IS_PRODUCTION=true` untuk produksi |
| `MIDTRANS_SIGNATURE_SECRET_KEY` | Signature Secret Key dari halaman yang sama, untuk memverifikasi webhook. Sejak 28 Oktober 2026 nilainya terpisah dari server key; bila kosong dipakai server key (hanya benar untuk akun lama) |
| `DATABASE_PATH`, `UPLOAD_DIR` | arahkan ke disk persisten |
| `TRUST_PROXY` | jumlah proxy tepercaya di depan server yang menambahkan `X-Forwarded-For`: `false` atau `0` tanpa proxy, `true` atau `1` satu reverse proxy, `2` CDN + reverse proxy. Angka yang terlalu besar membuat IP bisa dipalsukan |

Langkah:

1. `npm ci && npm run build`
2. Buat admin pertama (password tidak masuk riwayat shell):
   `ADMIN_NAME="Nama" ADMIN_EMAIL=owner@domain.com ADMIN_PHONE=0812xxxxxxxx ADMIN_PASSWORD='...' NODE_ENV=production npm run admin:create`
   (perintah ini juga membutuhkan `QR_SIGNING_SECRET`, `PUBLIC_URL`, dan `MIDTRANS_SERVER_KEY` karena memakai validasi konfigurasi yang sama).
3. `npm start` (server API + file statis `dist/` pada port `PORT`, default 8787). Pasang reverse proxy HTTPS di depannya (Caddy/nginx) dan teruskan `X-Forwarded-For`.
4. Periksa paket yang dijual. Pada start pertama, database kosong diisi paket dan harga standar dari `server/db/seed-data.ts`. Ubah harga **sebelum** membuka penjualan, misalnya:
   `sqlite3 data/apex.db "UPDATE membership_plans SET price = 400000, period_label = 'per bulan' WHERE id = 'plan-1m'"`
   (`is_active = 0` menyembunyikan paket; paket PT ada di tabel `pt_packages`).
5. Di Midtrans, set **Payment Notification URL** ke `https://<domain>/api/payments/webhooks/midtrans`.
6. Jalankan **satu instance saja**: SQLite dan rate limiter berada di memori/berkas lokal proses.

Backup/restore: salin DB dengan `sqlite3 data/apex.db ".backup 'backup.db'"` (aman saat server berjalan) beserta folder `UPLOAD_DIR`. Restore: hentikan server, ganti file, start. Pasang cron untuk backup harian dan simpan di luar server. Log ditulis ke stdout/stderr; simpan lewat process manager (systemd/pm2/Docker) dan pantau `GET /api/health`.

Checklist deployment: typecheck/lint/test/E2E hijau → env production terisi → backup dibuat → deploy → `/api/health` OK → login admin → pembelian uji kecil di sandbox Midtrans → webhook sampai → QR check-in uji. Rollback: kembalikan kode dan `dist/` versi sebelumnya; restore backup DB bila rilis baru menambah migrasi (`server/db/migrations/*.sql`).

## Demo di Vercel

`npm run vercel-build` membuat bundle Build Output API: SPA statis + seluruh API sebagai satu Node Function (`server/vercel.ts`), dalam mode demo di SQLite sementara `/tmp`.

- Data **reset** setiap cold start dan **tidak dibagi** antar-instance. Cocok untuk demo, bukan untuk member sungguhan (butuh database terkelola).
- Sesi demo ditandatangani HMAC (`SESSION_SECRET`) sehingga tetap valid saat request jatuh ke instance lain atau setelah cold start; ganti akun lewat pemilih demo tetap jalan.
- Set `SESSION_SECRET` dan `QR_SIGNING_SECRET` (masing-masing `openssl rand -hex 32`) di Environment Variables Vercel. Tanpa itu dipakai nilai turunan yang bisa ditebak, aman hanya karena mode demo memang membuka semua akun.

## Batasan dan yang belum terbukti

- **Pembayaran Midtrans belum terbukti** terhadap sandbox sungguhan, termasuk pengiriman webhook lewat internet.
- **Belum ada layar admin untuk paket dan harga.** Database kosong otomatis diisi paket standar saat server start (lihat langkah 4 di atas); perubahan harga dilakukan lewat SQL.
- Pesanan yang dibatalkan di aplikasi masih bisa dibayar di halaman Midtrans yang terbuka. Setelah Midtrans mengonfirmasi uangnya masuk, paket tetap diaktifkan dan dicatat di audit log. Bila member tidak menginginkannya, lakukan refund.
- **Nomor WhatsApp gym belum diisi.** Isi `whatsappIntl` dan `whatsappDisplay` di `src/config/gym.ts` dengan nomor resmi; selama kosong, tautan WhatsApp dan formulir kontak disembunyikan.
- Safari/iOS **belum diuji di perangkat**. Scanner memakai `BarcodeDetector` bila ada, jika tidak memakai `jsqr` (decode diuji unit, bukan dengan kamera nyata); kamera butuh HTTPS. Input manual/barcode reader selalu tersedia dan divalidasi server.
- Tes E2E hanya di Chromium (desktop dan emulasi Pixel 7). Firefox/WebKit belum dijalankan.
- Cakupan E2E UI: login/registrasi, hak akses, scanner admin, kelas, ekspor keuangan, manajemen member, dan rute portal terpilih (axe WCAG A/AA, overflow, console). Alur UI member (booking PT, meal planner, workout tracker, upload foto) diuji di tingkat API/server, belum lewat klik UI.
- axe tidak membuktikan seluruh aksesibilitas; belum ada uji screen reader manual.
- Font dimuat dari Google Fonts (diizinkan di CSP). Untuk privasi/ketersediaan, pertimbangkan self-host.
- `npm audit` terakhir (23 Desember 2026): 0 kerentanan. Hasil itu bisa berubah saat ada temuan baru. Ringkasan dan tinjauan keamanan: [docs/audit/HARDENING.md](docs/audit/HARDENING.md).

## Identitas visual

Hitam `#050505`, putih logo `#F5F5F5`, abu netral; warna lain hanya untuk status. Tipografi Archivo (judul), Plus Jakarta Sans (teks), JetBrains Mono (angka). Logo vektor di `src/assets/brand/logoPaths.ts` (jangan digambar ulang). Aset asli ada di `assets-original/`.

## Struktur

```
server/        Hono API: routes/, services/ (aturan bisnis), db/ (migrasi + seed), payments/, lib/
shared/        aturan murni dipakai server dan frontend (uang, waktu, CSV, aturan bisnis)
src/           frontend React (components/, context/AppContext.tsx, lib/)
scripts/       create-admin.ts, midtrans-sandbox.ts
tests/server/  tes integrasi API    tests/e2e/  tes Playwright
```

## Lisensi

[MIT](LICENSE). Copyright (c) 2026 Vassel Goleyu.
