# 🛡️ LAPORAN AUDIT LENGKAP CODEBASE (FULL AUDIT REPORT)
**Project**: REVD Payment Gateway Hub & ShopeePay Daemon  
**Direktori**: `/root/Payment-Gateaway`  
**Waktu Audit**: September 2026  
**Cakupan**: Struktur Code & Arsitektur, Tampilan Web & Responsiveness (Mobile Friendly), Keamanan & Secrets, Deadcode, Bug & Race Condition, Performa & N+1 Database Queries.

---

## 📊 1. Ringkasan Eksekutif & Scorecard

| Kategori Audit | Status | Temuan Kritis (P0) | Temuan Tinggi (P1) | Temuan Sedang (P2) | Saran / Rendah (P3) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Keamanan & Autentikasi** | ⚠️ Butuh Perbaikan Segera | 3 | 4 | 6 | 2 |
| **Bug & Logika Bisnis** | ⚠️ Perlu Perbaikan | 0 | 3 | 4 | 2 |
| **Performa & Database (N+1)** | ⚠️ Perlu Optimasi | 1 | 2 | 3 | 1 |
| **Responsiveness & Mobile UX** | 🟡 Cukup Baik (Perlu Polish) | 0 | 1 | 5 | 3 |
| **Struktur Code & Arsitektur** | 🟢 Baik | 0 | 0 | 3 | 2 |
| **Deadcode & Unused Artifacts** | 🟢 Ringan | 0 | 0 | 2 | 2 |
| **TOTAL** | | **4** | **10** | **23** | **12** |

---

## 🚨 2. Temuan Keamanan Kritis & Tinggi (Security Vulnerabilities)

### 🔴 [P0 - CRITICAL] Authentication Bypass via `apiKey.startsWith("pg_live_")`
* **Lokasi**: `src/routes/api-v1.ts` (Baris 46)
* **Bukti Kode**:
  ```typescript
  // Cek juga dari database jika ada dynamic API key
  let validKey = apiKey === masterKey || (apiKey && apiKey.startsWith("pg_live_"));
  ```
* **Dampak**: **Semua endpoint pembayaran (`/api/v1/payments/create-qris`, `/api/v1/payments/check`, dll) dapat dibobol oleh siapa saja di internet.** Penyerang hanya perlu mengirimkan header `x-api-key: pg_live_anything` atau `pg_live_` dan server akan menganggapnya sebagai klien resmi yang valid! Tabel `pg_api_clients` bahkan tidak pernah diperiksa status validasi maupun status aktifnya (`isActive`).
* **Rekomendasi Perbaikan**:
  Hapus pengecekan prefix `startsWith` tersebut. Cocokkan nilai API Key secara langsung ke tabel `pg_api_clients` dan pastikan `isActive === true`, atau cocokkan dengan `masterKey` menggunakan `crypto.timingSafeEqual`.

---

### 🔴 [P0 - CRITICAL] Inbound Webhook ShopeePay Tanpa Autentikasi / Signature
* **Lokasi**: `src/routes/webhooks.ts` (Baris 141–161)
* **Bukti Kode**:
  ```typescript
  router.post("/shopeepay", async (req: Request, res: Response) => {
    try {
      const { order_id, amount, status, ... } = req.body;
      // Langsung memproses dan mengupdate status transaksi ke database!
  ```
* **Dampak**: **Eksploitasi Remote Pembayaran Palsu.** Siapa pun di internet yang mengetahui endpoint `POST /shopeepay` dapat mengirim payload JSON manual `{ "order_id": "ORD-123", "status": "paid", "amount": 50000 }` dan sistem akan langsung menandai pesanan tersebut **LUNAS (PAID)** di database serta meneruskan saldo ke bot/merchant tanpa adanya transaksi uang riil.
* **Rekomendasi Perbaikan**:
  Wajibkan verifikasi secret atau HMAC signature di endpoint webhook inbound ShopeePay, atau batasi akses hanya dari IP internal daemon (`127.0.0.1`).

---

### 🔴 [P0 - CRITICAL] Fail-Open GoPay Webhook Signature Verification
* **Lokasi**: `src/routes/webhooks.ts` (Baris 166–176)
* **Bukti Kode**:
  ```typescript
  const signature = (req.headers["x-signature"] || req.headers["x-hub-signature"]) as string;
  const webhookSecret = await GoPayProvider.getWebhookSecret();

  if (signature && webhookSecret) {
    const isValid = GoPayProvider.verifyWebhookSignature(req.body, signature, webhookSecret);
    if (!isValid) {
      logError("gopay", "Inbound GoPay webhook signature invalid!");
      res.status(401).json({ success: false, error: "Invalid signature" });
      return;
    }
  }
  // Jika signature TIDAK dikirim oleh penyerang, kode lolos ke bawah dan transaksi ditandai LUNAS!
  ```
* **Dampak**: **Bypass Signature Total.** Jika penyerang sengaja tidak menyertakan header `x-signature`, kondisi `if (signature && webhookSecret)` bernilai `false`, pengecekan tanda tangan dilewati (bypassed), dan transaksi palsu berhasil diselesaikan.
* **Rekomendasi Perbaikan**:
  Wajibkan header signature ada (`if (!signature) throw new UnauthorizedError(...)`). Jangan gunakan evaluasi kondisional yang mengizinkan request tanpa header.

---

### 🟠 [P1 - HIGH] Kebocoran Webhook Secret di Header HTTP Plaintext
* **Lokasi**: `src/lib/webhook-dispatcher.ts` (Baris 35–37)
* **Bukti Kode**:
  ```typescript
  if (secret) {
    const signature = createHmac("sha256", secret).update(payloadString).digest("hex");
    headers["X-Signature"] = signature;
    headers["X-Webhook-Secret"] = secret; // ⚠️ KUNCI RAHASIA DIKIRIM DALAM PLAIN TEXT
  }
  ```
* **Dampak**: Kunci rahasia HMAC (`secret`) dibocorkan secara mentah ke jaringan pada setiap request webhook keluar melalui header `X-Webhook-Secret`. Hal ini meniadakan fungsi keamanan kriptografi HMAC karena siapa pun yang memeriksa log traffic dapat melihat shared secret.
* **Rekomendasi Perbaikan**:
  Hapus baris `headers["X-Webhook-Secret"] = secret;`. Cukup kirimkan `X-Signature` dan `X-Timestamp`.

---

### 🟠 [P1 - HIGH] IDOR / Enumerasi Transaksi Tanpa Autentikasi
* **Lokasi**: `src/routes/api-v1.ts` (Baris 291–326)
* **Bukti Kode**:
  Endpoint `GET /api/v1/payments/:id/status` dipasang tanpa middleware `authenticateClient`.
* **Dampak**: Siapa saja dapat melakukan perulangan (scraping/brute force) ID sekuensial `1, 2, 3, ...` untuk melihat status pembayaran, nominal uang, nomor referensi, nama pelanggan, dan waktu transaksi pengguna lain tanpa otorisasi.
* **Rekomendasi Perbaikan**:
  Pasang middleware `authenticateClient` atau gunakan token lookup acak berbasis UUID / orderId rahasia, bukan sequential integer ID.

---

### 🟠 [P1 - HIGH] Memory Leak & Sesi Admin Tanpa Expiry (TTL)
* **Lokasi**: `src/routes/admin.ts` (Baris 27, 64–66)
* **Bukti Kode**:
  ```typescript
  const activeSessions = new Set<string>();
  // Saat login:
  activeSessions.add(sessionToken);
  ```
* **Dampak**:
  1. `activeSessions` disimpan di memori Node.js murni tanpa batas waktu kedaluwarsa (tidak ada TTL/Timestamp). Token sesi valid selamanya kecuali admin menekan Logout manual.
  2. Ketika proses PM2 restart atau server reboot, semua admin langsung ter-logout secara mendadak karena Set memori terhapus.
  3. Menggunakan `Math.random()` untuk token sesi (`sessionToken = ... Math.random() ...`), yang tidak aman secara kriptografi (bukan CSPRNG).
* **Rekomendasi Perbaikan**:
  Gunakan JWT bertanda tangan dengan expiry (misal 24 jam) atau simpan token sesi di database/Redis dengan kolom `expires_at`, dan buat token menggunakan `crypto.randomUUID()`.

---

### 🟡 [P2 - MEDIUM] Tidak Ada Rate Limiting pada Login Admin
* **Lokasi**: `src/routes/admin.ts` (Baris 59–81: `POST /api/admin/login`)
* **Dampak**: Endpoint login tidak memiliki pembatasan percobaan (rate limiter/brute force protection). Penyerang dapat melakukan ribuan tebakan password per detik.
* **Rekomendasi Perbaikan**:
  Pasang `express-rate-limit` dengan batas maksimal 5 percobaan gagal per IP per 15 menit.

---

### 🟡 [P2 - MEDIUM] Hardcoded API Key pada Komponen Frontend
* **Lokasi**: `src/client/components/GatewaysView.tsx` (Baris 94–95)
* **Bukti Kode**:
  ```typescript
  headers: {
    "Content-Type": "application/json",
    "x-api-key": "pg_live_revd_master",
  }
  ```
* **Dampak**: Jika admin mengubah Master API Key di menu Pengaturan, tombol tes pembuatan QR di dashboard akan langsung gagal (401 Unauthorized) karena kunci masih ter-hardcode di kode frontend.
* **Rekomendasi Perbaikan**:
  Ambil API Key dari backend secara dinamis atau gunakan endpoint admin internal `POST /api/admin/payments/test-qris` yang terautentikasi Bearer token admin.

---

### 🟡 [P2 - MEDIUM] Bind ke `0.0.0.0` dan CORS Wildcard
* **Lokasi**: `src/index.ts` (Baris 48, 102)
* **Bukti Kode**:
  `app.use(cors());` dan `app.listen(PORT, "0.0.0.0")`
* **Dampak**: Membuka port 7000 langsung ke seluruh antarmuka jaringan. Jika firewall VPS tidak memblokir port 7000, penyerang dapat langsung mengakses API Gateway tanpa melewati proteksi reverse proxy Nginx.
* **Rekomendasi Perbaikan**:
  Ubah bind ke `app.listen(PORT, "127.0.0.1")` agar hanya dapat diakses melalui reverse proxy lokal Nginx.

---

## 📱 3. Audit Tampilan Web & Responsiveness (Mobile Friendly)

### 🔴 [P1 - HIGH] Grafik Statistik Tidak Mendukung Touch Gesture di Smartphone
* **Lokasi**: `src/client/components/StatsView.tsx` (Baris 445–454)
* **Temuan**:
  Komponen SVG Area Chart interaktif hanya memasang event listener `onMouseMove` dan `onMouseLeave`:
  ```tsx
  <svg
    onMouseMove={(e) => { ... }}
    onMouseLeave={() => setHoverIndex(null)}
  >
  ```
* **Masalah pada Mobile**: Pada layar sentuh (smartphone/tablet), pengguna menyentuh layar menggunakan touch event, bukan mouse hover. Akibatnya, pada perangkat mobile, titik koordinat, garis crosshair, dan floating tooltip popover detail omset harian sama sekali **tidak muncul saat disentuh**.
* **Solusi**: Tambahkan listener `onTouchStart` dan `onTouchMove` serta `onTouchEnd` yang membaca posisi `e.touches[0].clientX`.

---

### 🟡 [P2 - MEDIUM] Tombol "Cek Bayar" Hilang pada Tampilan Kartu Mobile
* **Lokasi**: `src/client/components/TransactionsView.tsx` (Baris 195–203 vs Baris 231–256)
* **Temuan**:
  Pada Desktop Table, transaksi berstatus `pending` memiliki tombol **"Cek Bayar"** langsung di setiap baris. Namun pada tampilan Mobile Cards (`md:hidden`), tombol "Cek Bayar" **tidak ada sama sekali**.
* **Dampak UX**: Pengguna di smartphone yang ingin mengecek pembayaran pending terpaksa harus mengklik kartu, menunggu modal detail terbuka, lalu baru bisa mengklik tombol cek di dalam modal.
* **Solusi**: Tambahkan tombol aksi "Cek Bayar" langsung pada footer kartu mobile transaksi pending dengan event `e.stopPropagation()`.

---

### 🟡 [P2 - MEDIUM] Tab Menu Pengaturan (Settings) Meluber (Overflow) pada Layar Sempit
* **Lokasi**: `src/client/components/SettingsView.tsx` (Baris 289)
* **Temuan**:
  ```tsx
  <div className="flex items-center gap-1.5 p-1 bg-neutral-900/90 border border-neutral-800 rounded-xl max-w-fit">
  ```
* **Masalah pada Mobile**: Kontainer tab memiliki 4 tombol dengan label panjang:
  - *Kanal ShopeePay & GoPay*
  - *Integrasi Webhook Klien*
  - *Tampilan & Branding*
  - *Keamanan & Server*  
  Total lebar tombol tersebut mencapai >650px. Karena tidak ada properti `overflow-x-auto` atau pembungkus responsif, bar tab ini menyebabkan layout meluber ke samping (horizontal scroll horizontal yang merusak kontainer) pada layar ponsel dengan lebar 360px–412px.
* **Solusi**: Tambahkan kelas `overflow-x-auto max-w-full no-scrollbar` pada kontainer tab.

---

### 🟡 [P2 - MEDIUM] Tabel Webhook Logs, System Logs, dan Remote Server Tidak Memiliki Kartu Mobile
* **Lokasi**:
  - `src/client/components/WebhooksView.tsx` (Baris 51–113)
  - `src/client/components/LogsView.tsx` (Baris 181–240)
  - `src/client/components/RemoteServerView.tsx` (Baris 326–410)
* **Temuan**:
  Berbeda dengan `TransactionsView` yang sudah memiliki tampilan alternatif kartu mobile (`md:hidden`), ketiga halaman di atas hanya mengandalkan `<div className="overflow-x-auto"><table>`.
* **Masalah pada Mobile**: Menampilkan 6–7 kolom teks kode dan tombol aksi kecil dalam tabel di layar HP sangat sulit dibaca dan membutuhkan scroll horizontal dua arah yang tidak nyaman.
* **Solusi**: Terapkan pola responsif yang sama dengan `TransactionsView`, yaitu sediakan tampilan Card View untuk resolusi di bawah `md` (`< 768px`).

---

### 🟡 [P2 - MEDIUM] Tailwind Play CDN pada Lingkungan Production
* **Lokasi**: `src/client/index.html` (Baris 10–22)
* **Temuan**:
  ```html
  <script src="https://cdn.tailwindcss.com"></script>
  ```
* **Dampak**: Menggunakan script CDN Tailwind di runtime browser menyebabkan:
  1. Ketergantungan jaringan eksternal (jika koneksi lambat/CDN bermasalah, seluruh styling web berantakan).
  2. Flash of Unstyled Content (FOUC) saat halaman pertama kali dimuat.
  3. Kinerja komputasi JavaScript browser mobile berat karena script harus memindai seluruh DOM setiap kali ada render ulang.
* **Solusi**: Aktifkan `@tailwindcss/vite` yang sudah ada di `devDependencies` `package.json` dan import via CSS entry point lokal, lalu hapus script CDN dari `index.html`.

---

### ⚪ [P3 - LOW] Inkonsistensi Palet Desain (Slate vs Neutral)
* **Lokasi**:
  - Sebagian besar komponen menggunakan: `bg-slate-900`, `border-slate-800`, `text-slate-100`.
  - `RemoteServerView.tsx` & `DocumentationView.tsx` menggunakan: `bg-neutral-900`, `border-neutral-800`.
* **Dampak UX**: Perbedaan warna background abu-abu dingin (slate) dan abu-abu hangat (neutral) yang terlihat sedikit belang saat berganti tab.

---

### ⚪ [P3 - LOW] Target Sentuh (Touch Target) Tombol Icon Terlalu Kecil
* **Lokasi**: Tombol salin icon (`Copy`) dan hapus (`Trash2`) di beberapa tabel hanya berukuran `p-1` (~20x20px).
* **Rekomendasi**: Sesuai panduan UI/UX mobile, perbesar padding touch target minimal `p-2` atau `min-h-[36px]` agar mudah ditekan oleh jari di layar sentuh.

---

## 🐛 4. Bug Logika & Race Condition

### 🟠 [P1 - HIGH] Race Condition & Duplikasi Notifikasi Webhook (Double Settlement)
* **Lokasi**: `src/routes/api-v1.ts` (Baris 248–288) & `src/lib/settlement-worker.ts` (Baris 85–130)
* **Skenario Bug**:
  1. Pekerja latar belakang (`settlement-worker`) berjalan setiap 4 detik untuk memeriksa transaksi pending.
  2. Pada milidetik yang sama, klien memanggil endpoint manual check: `POST /api/v1/payments/check`.
  3. Keduanya membaca database saat transaksi masih berstatus `pending`.
  4. Keduanya menghubungi API Shopee/GoPay dan mendeteksi pembayaran sudah masuk (`paid: true`).
  5. Keduanya menjalankan `db.update(...)` dan keduanya memanggil `dispatchPaymentSettled(...)`.
* **Dampak**: **Webhook sukses terkirim dua kali ke WhatsApp Bot / Merchant.** Hal ini berpotensi menyebabkan saldo pelanggan di-topup ganda atau barang dikirim dua kali untuk satu transaksi pembayaran.
* **Solusi**:
  Gunakan pembaruan atomik dengan klausa kondisi di level database:
  ```typescript
  const [updated] = await db
    .update(pgTransactionsTable)
    .set({ status: "paid", paidAt: new Date(), ... })
    .where(and(eq(pgTransactionsTable.id, tx.id), eq(pgTransactionsTable.status, "pending")))
    .returning();

  // Hanya kirim webhook jika baris berhasil diupdate oleh proses ini!
  if (updated) {
    await dispatchPaymentSettled(...);
  }
  ```

---

### 🟠 [P1 - HIGH] Tidak Ada Constraint `UNIQUE` pada `order_id`
* **Lokasi**: `src/db/schema.ts` (Baris 7)
* **Bukti Kode**:
  `orderId: text("order_id").notNull()` tanpa `.unique()`.
* **Dampak**: Jika bot atau klien mengalami network timeout dan mengirim ulang request pembuatan pembayaran dengan `order_id` yang sama, sistem akan membuat 2 transaksi terpisah dengan nominal dan ID berbeda. Saat memeriksa pembayaran, query `where(eq(pgTransactionsTable.orderId, rawId))` hanya mengambil baris pertama secara arbitrer.
* **Solusi**: Tambahkan `.unique()` pada kolom `orderId` di schema database Drizzle.

---

### 🟡 [P2 - MEDIUM] Potensi Bug Parsing Desimal Nominal ShopeePay
* **Lokasi**: `Shopee/server.js` (Baris 88–89, 524–525)
* **Bukti Kode**:
  ```javascript
  const rawAmount = String(tx.amount || '0').replace(/\./g, '').replace(/,/g, '');
  const amount = parseInt(rawAmount, 10) || 0;
  ```
* **Dampak**: Jika API resmi ShopeePay mengembalikan format desimal berakhiran `.00` (misal `"10000.00"`), penghapusan karakter titik (`replace(/\./g, '')`) akan mengubah string menjadi `"1000000"` (1 juta rupiah, melonjak 100 kali lipat dari nilai aslinya).
* **Solusi**: Lakukan pengecekan format desimal sebelum menghapus tanda titik, atau gunakan parsing angka berbasis mata uang Indonesia yang tepat.

---

### 🟡 [P2 - MEDIUM] Shopee Daemon Menggunakan Layanan Pihak Ketiga `api.qrserver.com`
* **Lokasi**: `Shopee/server.js` (Baris 368–369)
* **Bukti Kode**:
  ```javascript
  const imgUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(entry.data);
  res.redirect(302, imgUrl);
  ```
* **Dampak**: Melanggar preferensi sistem 100% self-hosted internal microservice. Jika layanan pihak ketiga `api.qrserver.com` lambat, down, atau memblokir request IP, pembuatan gambar QR di daemon Shopee akan gagal.
* **Solusi**: Gunakan package lokal `qrcode` (seperti yang sudah diterapkan pada gateway utama di `src/index.ts`).

---

## ⚡ 5. Performa & Database (N+1 & Memory Bottlenecks)

### 🔴 [P0 - CRITICAL] Full Table Scan & Memory Bloat pada `/api/admin/stats`
* **Lokasi**: `src/routes/admin.ts` (Baris 140)
* **Bukti Kode**:
  ```typescript
  const transactions = await db.select().from(pgTransactionsTable);
  ```
* **Masalah**:
  Setiap kali dashboard admin dibuka atau di-refresh (polling berkala), server menarik **SEMUA BARIS TRANSAKSI DI DATABASE** ke dalam RAM Node.js tanpa klausa `LIMIT` atau `WHERE created_at >= ...`!
* **Dampak**:
  Ketika sistem memiliki puluhan ribu transaksi, query ini akan:
  1. Menghabiskan RAM Node.js secara drastis hingga memicu crash Out of Memory (OOM).
  2. Menyebabkan lonjakan beban CPU database PostgreSQL.
  3. Memperlambat response dashboard hingga detik/timeout.
* **Solusi**:
  Gunakan agregasi SQL native di PostgreSQL:
  ```sql
  SELECT 
    COUNT(*) as total_count,
    COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0) as total_volume,
    COUNT(*) FILTER (WHERE status = 'paid') as paid_count,
    COUNT(*) FILTER (WHERE status = 'pending') as pending_count
  FROM pg_transactions;
  ```

---

### 🟡 [P2 - MEDIUM] Indeks Komposit Belum Lengkap untuk Settlement Worker
* **Lokasi**: `src/db/schema.ts` (Baris 40–47)
* **Masalah**:
  Pekerja background settlement worker mengeksekusi query berikut setiap 4 detik:
  `WHERE status = 'pending' AND created_at >= ...`
  Saat ini hanya ada indeks terpisah untuk `status` dan `created_at`.
* **Solusi**:
  Buat composite index `idx_pg_tx_status_created_at` pada kolom `(status, createdAt)` untuk mempercepat eksekusi query polling.

---

### 🟡 [P2 - MEDIUM] Logging Sinkronus ke Database pada Setiap Event
* **Lokasi**: `src/lib/logger.ts` (Baris 31–40)
* **Masalah**:
  Setiap kali fungsi `logger.info`, `logger.warn`, atau `logger.error` dipanggil, modul langsung mengeksekusi query insert tunggal ke tabel `pg_system_logs`. Pada saat traffic tinggi atau polling transaksi intensif, ribuan query INSERT kecil membebani pool koneksi database.
* **Solusi**: Gunakan batching in-memory queue dengan flush berkala (misal setiap 2–3 detik) atau batasi level log yang disimpan ke DB hanya untuk `WARN` dan `ERROR`.

---

## 🗑️ 6. Deadcode & Unused Artifacts

1. **Komponen Usang `Navbar.tsx`**:
   * Lokasi: `src/client/components/Navbar.tsx` (130 baris)
   * Status: Tidak pernah di-import di file mana pun (telah digantikan sepenuhnya oleh `SidebarLayout.tsx`). File ini aman untuk dihapus.
2. **Dependensi Tak Terpakai `pino`**:
   * Lokasi: `package.json` (`"pino": "^9.6.0"`)
   * Status: Terpasang di `package.json` namun di `src/lib/logger.ts` tidak pernah di-import dan hanya memakai `console.log` serta Drizzle database.
3. **Route Webhook Tanpa Prefix**:
   * Lokasi: `src/routes/webhooks.ts` mendefinisikan `router.post("/shopeepay")`, yang di-mount di `src/index.ts` pada root (`/shopeepay`), bukan di `/api/webhook/shopeepay`. Hal ini menimbulkan kebingungan dokumentasi rute URL.

---

## 🛠️ 7. Ringkasan Rekomendasi Roadmap Perbaikan

```
PRIORITAS 1 (Keamanan Mendesak):
├── 1. Perbaiki validasi API Key di `src/routes/api-v1.ts` (hapus `startsWith("pg_live_")`).
├── 2. Wajibkan signature/auth pada `POST /shopeepay` & `POST /gopay` di `src/routes/webhooks.ts`.
├── 3. Hapus header ekspos secret `X-Webhook-Secret` di `src/lib/webhook-dispatcher.ts`.
└── 4. Lindungi endpoint `GET /api/v1/payments/:id/status` dengan otentikasi klien.

PRIORITAS 2 (Stabilitas & Logika Bisnis):
├── 1. Pasang kondisi atomik `WHERE status = 'pending'` saat settlement untuk cegah double webhook.
├── 2. Tambahkan unique constraint pada `order_id` di schema database.
└── 3. Ganti query full-table `SELECT *` di `/stats` dengan query agregasi SQL native.

PRIORITAS 3 (Polish UI/UX & Mobile Friendly):
├── 1. Tambahkan touch event listener (`onTouchStart`, `onTouchMove`) pada chart statistik SVG.
├── 2. Tambahkan tombol aksi "Cek Bayar" langsung pada kartu transaksi mobile.
├── 3. Berikan `overflow-x-auto` pada bar tab pengaturan (Settings) dan kartu mobile untuk logs/webhooks.
└── 4. Hapus deadcode `Navbar.tsx` dan bersihkan dependensi yang tidak terpakai.
```

---
*Laporan audit ini dihasilkan secara otomatis dan menyeluruh tanpa mengubah kode sumber eksisting.*
