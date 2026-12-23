# Menguji pembayaran di sandbox Midtrans

Panduan ini membuktikan alur pembayaran terhadap Midtrans sungguhan tanpa uang nyata. Tes otomatis (`npm test`) memakai Midtrans palsu, jadi tidak menggantikan langkah di bawah.

Fakta tentang Midtrans di sini diambil dari dokumentasi resminya pada 23 Desember 2026: [Access Keys](https://docs.midtrans.com/docs/access-keys), [Webhooks](https://docs.midtrans.com/docs/https-notification-webhooks), [Testing Payment on Sandbox](https://docs.midtrans.com/docs/testing-payment-on-sandbox).

## 1. Akun dan kunci sandbox

1. Daftar di <https://dashboard.midtrans.com/register> (butuh email dan nomor telepon).
2. Masuk ke dashboard **sandbox**: <https://dashboard.sandbox.midtrans.com>. Pastikan Anda tidak berada di lingkungan Production.
3. Buka **Settings > Access Keys**, tab **Payment**:
   - **Generate server key**, lalu beri izin **Snap Checkout: Write** dan **Core API: Read**. Server key hanya ditampilkan sekali, jadi simpan langsung.
   - Salin **Signature Secret Key** (ikon mata).

Sejak 28 Oktober 2026, webhook ditandatangani dengan Signature Secret Key yang terpisah dari server key. Pada akun lama nilainya sama sampai Anda membuat server key baru atau me-regenerate Signature Secret Key.

## 2. Variabel lingkungan

Isi di `.env` pada akar repo. File itu diabaikan git; jangan menaruh nilai rahasia di file lain.

| Variabel | Isi |
|---|---|
| `MIDTRANS_SERVER_KEY` | server key sandbox |
| `MIDTRANS_SIGNATURE_SECRET_KEY` | Signature Secret Key sandbox |
| `MIDTRANS_IS_PRODUCTION` | `false` atau kosong. Skrip menolak berjalan bila aktif |

Client key tidak dipakai aplikasi ini.

## 3. Jalankan skrip

```bash
npm run test:midtrans            # BCA virtual account
npm run test:midtrans -- QRIS    # QRIS
```

Skrip menjalankan aplikasi asli dengan database di memori (folder `data/` tidak disentuh) dan hanya menghubungi host sandbox. Yang diperiksa:

1. Membuat transaksi lewat API aplikasi dan memastikan statusnya `PENDING`.
2. Menampilkan halaman bayar dan alamat simulator, lalu menunggu maksimal 10 menit. **Langkah ini butuh Anda**: buka halaman bayar, salin nomor VA (atau URL gambar QR untuk QRIS), lalu bayar di simulator.
3. Mengirim webhook dengan tanda tangan diubah, tanda tangan dihapus, nominal diubah, dan `order_id` diubah. Semua harus ditolak 401.
4. Mengirim data bertanda tangan asli dari Midtrans. Harus diterima dan mengaktifkan membership.
5. Mengirim ulang data yang sama tiga kali serentak. Harus diabaikan tanpa menambah masa aktif.

Hasil `LULUS` dengan kode keluar 0 berarti semua langkah terbukti. Kode keluar lain berarti ada yang gagal atau belum dijalankan.

Batasnya: isi webhook pada langkah 4 diambil dari Status API Midtrans (field dan tanda tangannya sama dengan notifikasi), lalu dikirim oleh skrip. Pengiriman oleh Midtrans lewat internet dibuktikan di bagian 4.

## 4. Webhook yang dikirim Midtrans

Midtrans tidak dapat mengirim ke `localhost`, jadi server harus punya URL HTTPS publik (staging, atau tunnel seperti ngrok).

1. Di `.env`, isi juga `PAYMENT_PROVIDER=midtrans`, `DATABASE_PATH=./data/sandbox.db`, dan `SEED_PASSWORD` dengan password kuat pilihan Anda.
2. Buat database uji: jalankan `DEMO_MODE=true node --env-file=.env server/index.ts` sekali, lalu hentikan (Ctrl+C). Paket membership hanya dibuat oleh data demo, jadi langkah ini wajib.
3. Jalankan ulang dengan `DEMO_MODE=false node --env-file=.env server/index.ts`. **Jangan membuka tunnel dengan mode demo aktif**: siapa pun yang punya URL bisa masuk sebagai admin. Jalankan frontend dengan `npm run dev` dan masuk sebagai `siti@gym.test` memakai `SEED_PASSWORD`.
4. Arahkan tunnel ke port 8787, lalu isi **Payment Notification URL** di dashboard sandbox dengan `https://<host-publik>/api/payments/webhooks/midtrans`.
5. Buat pesanan dari halaman membership, bayar di simulator, dan pastikan statusnya berubah menjadi lunas tanpa menekan tombol periksa status.
6. Setelah selesai, matikan tunnel dan hapus URL itu dari dashboard.

## Bila gagal

| Gejala | Kemungkinan sebab |
|---|---|
| Langkah 1 gagal dengan `GATEWAY_ERROR` | server key salah, milik production, atau tidak punya izin Snap Checkout |
| Langkah 2 tidak pernah selesai walau sudah dibayar | server key tidak punya izin membaca status transaksi |
| Langkah 4 gagal 401 | `MIDTRANS_SIGNATURE_SECRET_KEY` salah atau baru di-regenerate |
| Webhook dibalas 503 | Status API belum mengonfirmasi pembayaran. Midtrans akan mengirim ulang, dan event diproses saat itu |
