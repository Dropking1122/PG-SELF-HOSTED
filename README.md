# REVD Payment Gateway & Dashboard

Central Payment Gateway Hub dan Web Dashboard monitoring untuk **ShopeePay** dan **GoPay**, dirancang untuk integrasi mulus dengan `revdwabot` maupun aplikasi checkout lainnya.

## 🚀 Fitur Utama

- **ShopeePay Partner Integration**: Manipulasi EMVCo Dynamic QRIS (Tag 54 + CRC16-CCITT) dan auto-verifikasi transaksi via sesi partner portal.
- **GoPay Gateway Integration**: Integrasi endpoint GoPay / GoBiz merchant dengan fast polling status pembayaran.
- **Web Dashboard**:
  - Ringkasan KPI: Volume sukses, pending, rasio kesuksesan, dan tren harian 7 hari.
  - Manajemen Transaksi: Filter provider, filter status, pencarian order ID / pelanggan, dan cek pembayaran manual.
  - Detail Transaksi Modal: Timeline pembayaran, raw dynamic QRIS string, preview QR code, dan log event.
  - Manajemen Gateway: Status sesi token ShopeePay, modal pembaruan token instan, dan pengujian koneksi.
  - Webhook Logs Viewer: Audit trail seluruh event webhook yang masuk dari penyedia pembayaran.
- **Universal API v1**: Kontrak API terstandarisasi untuk client apps (`revdwabot`, web store, kasir).
- **PostgreSQL Database**: Menggunakan Drizzle ORM dengan tabel audit mandiri terisolasi (`revd_payment_db`).

---

## 🛠️ Arsitektur & Port

- **Port 7000**: Central Gateway Hub & Web Dashboard (`src/index.ts`)
- **Port 4000**: ShopeePay Partner Microservice (`Shopee/server.js`)
- **Database**: PostgreSQL (`revd_payment_db`)

---

## ⚡ Quick Start / Instalasi Otomatis (Server Baru)

Jika Anda ingin melakukan setup di VPS baru atau migrasi server, cukup jalankan skrip installer otomatis:

```bash
git clone https://github.com/Dropking1122/REVD-PAYMENT.git /root/Payment-Gateaway
cd /root/Payment-Gateaway
sudo bash install.sh
```

Installer otomatis akan menangani:
1. Update repositori sistem, instalasi curl, git, build-essential, jq, openssl, nginx.
2. Pemasangan Node.js 22 LTS + pnpm + PM2.
3. Instalasi dan konfigurasi PostgreSQL (pembuatan user, database `revd_payment_db`, dan hak akses).
4. Pembuatan file konfigurasi `.env` dan `Shopee/.env`.
5. Pemasangan dependensi dan migrasi skema tabel Drizzle ORM (`db:push`).
6. Build antarmuka frontend dashboard Vite ke folder `dist/`.
7. Registrasi daemon PM2 (`ecosystem.config.cjs`) dan konfigurasi auto-start saat VPS boot.
8. Konfigurasi virtual host reverse proxy Nginx dan opsi penerbitan SSL Certbot Let's Encrypt.

---

## 📦 Menjalankan Project Secara Manual

### 1. Instalasi Dependensi
```bash
pnpm install
```

### 2. Konfigurasi Environment
Salin `.env.example` ke `.env` lalu sesuaikan kredensial:
```bash
cp .env.example .env
```

### 3. Migrasi Database
```bash
pnpm run db:push
```

### 4. Build Frontend Dashboard
```bash
pnpm run build
```

### 5. Jalankan via PM2
```bash
pm2 start ecosystem.config.cjs
```

---

## 📡 Dokumentasi API (Client Integration)

### 1. Generate QRIS Dinamis
```http
POST /api/v1/payments/create-qris
Content-Type: application/json
X-API-Key: <YOUR_API_KEY>

{
  "order_id": "ORDER-10023",
  "amount": 25000,
  "provider": "shopeepay",
  "customer_name": "Valltz",
  "customer_phone": "08123456789",
  "callback_url": "https://your-domain.com/api/webhook/callback"
}
```

### 2. Cek Status Pembayaran
```http
GET /api/v1/payments/:order_id/status
```

### 3. Trigger Cek Manual ke Provider
```http
POST /api/v1/payments/check
Content-Type: application/json
X-API-Key: <YOUR_API_KEY>

{
  "order_id": "ORDER-10023"
}
```

---

## 🔒 Keamanan
- Token dan API key tersimpan di environment aman dan tidak pernah di-commit ke repositori publik.
- Webhook diverifikasi dengan audit logger lengkap pada tabel `pg_webhook_events`.
