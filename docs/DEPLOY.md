# Memasang APEX Gym di server sendiri

Untuk satu server Ubuntu 24.04 dengan domain yang sudah diarahkan ke IP server. Jalankan **satu instance saja**: database SQLite dan rate limiter berada di server itu. Ganti `apexgym.example.com` dengan domain Anda.

## 1. Paket dan pengguna sistem

Pasang Node.js 22.18 atau lebih baru ([NodeSource](https://github.com/nodesource/distributions)) dan [Caddy](https://caddyserver.com/docs/install#debian-ubuntu-raspbian), lalu:

```bash
sudo apt install -y git sqlite3 build-essential python3
sudo useradd --system --home /var/lib/apex-gym --shell /usr/sbin/nologin apex
sudo install -d -o apex -g apex -m 700 /var/lib/apex-gym
sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable
```

Pastikan `node` ada di `/usr/bin/node` (`which node`); jika tidak, sesuaikan `ExecStart` di `deploy/apex-gym.service`.

## 2. Aplikasi

```bash
sudo git clone https://github.com/sellebeww/APEX-GYM.git /opt/apex-gym
cd /opt/apex-gym
sudo npm ci && sudo npm run native:check && sudo npm run build
```

## 3. Konfigurasi

Buat `/etc/apex-gym.env` dengan `sudo nano /etc/apex-gym.env`:

```ini
NODE_ENV=production
HOST=127.0.0.1
PORT=8787
PUBLIC_URL=https://apexgym.example.com
DATABASE_PATH=/var/lib/apex-gym/apex.db
UPLOAD_DIR=/var/lib/apex-gym/uploads
TRUST_PROXY=1
# hasil: openssl rand -hex 32
QR_SIGNING_SECRET=
PAYMENT_PROVIDER=midtrans
# Mulai dengan kunci SANDBOX. Ganti ke production di bagian 6.
MIDTRANS_SERVER_KEY=
MIDTRANS_SIGNATURE_SECRET_KEY=
MIDTRANS_IS_PRODUCTION=false
```

```bash
sudo chmod 600 /etc/apex-gym.env
```

Buat admin pertama. Password diketik tersembunyi dan tidak masuk riwayat shell:

```bash
read -rsp 'Password admin: ' ADMIN_PASSWORD; echo; export ADMIN_PASSWORD
sudo --preserve-env=ADMIN_PASSWORD \
  ADMIN_NAME='Nama Anda' ADMIN_EMAIL='owner@domain.com' ADMIN_PHONE='0812xxxxxxxx' node --env-file=/etc/apex-gym.env scripts/create-admin.ts
unset ADMIN_PASSWORD
sudo chown -R apex:apex /var/lib/apex-gym
```

## 4. Jalankan

```bash
sudo cp deploy/*.service deploy/*.timer /etc/systemd/system/
sudo sed 's/apexgym.example.com/DOMAIN-ANDA/' deploy/Caddyfile | sudo tee /etc/caddy/Caddyfile
sudo systemctl daemon-reload
sudo systemctl enable --now apex-gym apex-gym-backup.timer
sudo systemctl reload caddy
curl https://DOMAIN-ANDA/api/health
```

Log: `journalctl -u apex-gym -f`.

## 5. Isi data dan uji dengan sandbox

1. Masuk sebagai admin. Periksa **Paket & Harga**, buat akun di **Manajemen Coach**, dan isi inventaris di **Pemeliharaan Alat Gym**.
2. Di dashboard **sandbox** Midtrans, isi Payment Notification URL: `https://DOMAIN-ANDA/api/payments/webhooks/midtrans`.
3. Daftar sebagai member uji, beli paket, lalu bayar di [simulator](https://docs.midtrans.com/docs/testing-payment-on-sandbox). Status harus menjadi lunas **tanpa** menekan tombol periksa status. Ulangi untuk QRIS dan BCA VA.
4. Buka QR member itu dan scan dari akun admin.

## 6. Buka penjualan

1. Hapus data uji sebelum ada member sungguhan: `sudo systemctl stop apex-gym`, pindahkan `/var/lib/apex-gym/apex.db*` ke tempat lain, lalu ulangi pembuatan admin di bagian 3 dan pengisian data di bagian 5 langkah 1.
2. Di `/etc/apex-gym.env`, isi kunci **production** dan `MIDTRANS_IS_PRODUCTION=true`, lalu `sudo systemctl start apex-gym`.
3. Isi Payment Notification URL yang sama di dashboard **production**.
4. Beli satu paket termurah dengan uang asli dan pastikan lunas otomatis, lalu refund.

## Backup

Backup berjalan tiap hari pukul 02:30 WIB ke `/var/lib/apex-gym/backups` dan disimpan 14 hari. Coba sekarang: `sudo systemctl start apex-gym-backup && sudo ls -lh /var/lib/apex-gym/backups`.

Backup di server yang sama hilang bila server rusak. Salin juga ke tempat lain secara rutin, misalnya dengan `rclone`. Isinya data pribadi member, jadi gunakan penyimpanan privat.

Mengembalikan backup:

```bash
sudo systemctl stop apex-gym
sudo mkdir /var/lib/apex-gym/lama && sudo sh -c 'mv /var/lib/apex-gym/apex.db* /var/lib/apex-gym/uploads /var/lib/apex-gym/lama/'
sudo tar -xzf /var/lib/apex-gym/backups/NAMA-BACKUP.tar.gz -C /var/lib/apex-gym
sudo chown -R apex:apex /var/lib/apex-gym
sudo systemctl start apex-gym
```

## Memperbarui aplikasi

```bash
sudo systemctl start apex-gym-backup
cd /opt/apex-gym && sudo git pull && sudo npm ci && sudo npm run build
sudo systemctl restart apex-gym
```
