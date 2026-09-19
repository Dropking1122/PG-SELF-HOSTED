# ⚡ Central Payment Gateway Hub & Dashboard (100% Self-Hosted)

Central Payment Gateway Hub dan Web Dashboard monitoring mandiri untuk **ShopeePay** dan **GoPay / GoBiz**, dirancang untuk integrasi mulus dengan bot WhatsApp, Telegram store, web e-commerce, kasir POS, maupun aplikasi checkout lainnya tanpa penampung dana perantara pihak ketiga.

---

## 🚀 Fitur Utama

- **100% Direct BYOA (*Bring Your Own Account*)**: Dana pembayaran dari pembeli langsung masuk ke saldo rekening ShopeePay Merchant atau GoBiz Anda sendiri. Tanpa perantara.
- **Dynamic QRIS In-Memory Engine**: Menginjeksi nominal unik dan menghitung ulang *checksum* CRC16 EMVCo secara lokal di server Anda.
- **Multi-Gateway Support**:
  - **ShopeePay Partner Integration**: Menggunakan helper daemon lokal untuk verifikasi status mutasi real-time.
  - **GoPay / GoBiz Direct**: Mendukung QRIS GoPay statis-ke-dinamis dan integrasi GoBiz API langsung.
- **Web Dashboard Lengkap**:
  - **Overview & Statistik**: Volume sukses, pending, rasio kesuksesan, dan agregasi omset.
  - **Mutasi Transaksi**: Filter status, pencarian order ID / pelanggan, dan cek pembayaran real-time.
  - **Gateways Management**: Monitor status koneksi token Shopee & GoPay, form update token, dan tombol uji koneksi.
  - **QR Tools Generator**: Generator QRIS dinamis mandiri langsung dari dashboard.
  - **Client API Keys**: Kelola hak akses multi-aplikasi (toko online, bot WA, bot Telegram).
  - **Dokumentasi & Webhook Logs**: Audit trail seluruh callback webhook transaksi.
- **Database Terenkripsi & Acak**: Nama database dan kredensial diacak otomatis (`pg_db_xxxxxx`) untuk mencegah serangan *database sniffing*.

---

## 📖 Panduan Konfigurasi Token Shopee & GoPay

Untuk panduan lengkap cara mengambil token ShopeePay via browser DevTools (F12) dan cara menyalin string QRIS statis, silakan baca dokumentasi khusus:
👉 **[PANDUAN LENGKAP TOKEN SHOPEEPAY & GOPAY](./PANDUAN_TOKEN_GATEWAY.md)**

---

## ⚡ Instalasi Otomatis (1 Perintah di Server VPS Baru)

Jalankan perintah ini di terminal VPS baru Anda (Ubuntu 20.04 / 22.04 / 24.04 atau Debian 11 / 12):

```bash
git clone https://github.com/Dropking1122/PG-SELF-HOSTED.git /root/Payment-Gateway-SelfHosted
cd /root/Payment-Gateway-SelfHosted
sudo bash install.sh
```

### Yang Ditangani Otomatis oleh `install.sh`:
1. Instalasi dependensi sistem Linux (`curl`, `git`, `build-essential`, `openssl`, `jq`, `nginx`).
2. Pemasangan Node.js LTS, pnpm, dan PM2.
3. Instalasi PostgreSQL & **pembuatan database dengan nama acak unik** demi keamanan maksimal.
4. Migrasi skema database Drizzle ORM (`db:push`).
5. Kompilasi build frontend Vite ke folder `dist/`.
6. Pendaftaran daemon proses PM2 (`pg-selfhosted` & `pg-shopeepay`).
7. Konfigurasi Nginx reverse proxy & penerbitan sertifikat SSL Let's Encrypt gratis.

---

## 📦 Menjalankan Project Secara Manual (Developer Mode)

### 1. Instalasi Dependensi
```bash
pnpm install
```

### 2. Konfigurasi Environment
Salin template `.env.example` ke `.env`:
```bash
cp .env.example .env
```
Sesuaikan konfigurasi di dalam file `.env`:
```env
PORT=7000
DATABASE_URL=postgresql://pg_usr_acak:PASSWORD_ACAK@localhost:5432/pg_db_acak
ADMIN_SECRET=password_rahasia_dashboard_anda
API_KEY=pg_live_master_key_anda

SHOPEEPAY_GATEWAY_URL=http://127.0.0.1:4000
SHOPEE_TOKEN=
QRIS_STATIC=

GOPAY_QRIS_STATIC=
GOBIZ_MERCHANT_ID=
GOBIZ_TOKEN=
```

### 3. Migrasi Database & Build Frontend
```bash
pnpm run db:push
pnpm run build
```

### 4. Jalankan Service
```bash
# Menjalankan Gateway Hub
pm2 start ecosystem.config.cjs

# Atau jalankan langsung via Node
pnpm run start
```

---

## 🛡️ Keamanan & Lisensi
Hak Cipta © 2026 REVD Store. Dilisensikan untuk penggunaan mandiri (*Self-Hosted Single Tenant*).
Dilarang mendistribusikan ulang atau menjual kembali source code ini tanpa izin tertulis dari pemilik hak cipta.
