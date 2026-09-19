# 📖 Panduan Lengkap Konfigurasi Token ShopeePay & GoPay
> Panduan praktis langkah-demi-langkah bagi pemilik source code untuk menghubungkan akun ShopeePay Merchant dan GoPay/GoBiz ke Central Payment Gateway Hub.

---

## 📑 Daftar Isi
1. [Prinsip Kerja Gateway (100% Self-Hosted)](#1-prinsip-kerja-gateway-100-self-hosted)
2. [Panduan Token & QRIS ShopeePay](#2-panduan-token--qris-shopeepay)
   - [Langkah 1: Mengambil String QRIS Statis](#langkah-1-mengambil-string-qris-statis-shopeepay)
   - [Langkah 2: Mengambil Token ShopeePay (F12 DevTools)](#langkah-2-mengambil-token-shopeepay-f12-devtools)
   - [Langkah 3: Memasukkan ke Dashboard Gateway](#langkah-3-memasukkan-ke-dashboard-gateway)
3. [Panduan Konfigurasi GoPay / GoBiz](#3-panduan-konfigurasi-gopay--gobiz)
   - [Langkah 1: Mengambil String QRIS Statis GoPay](#langkah-1-mengambil-string-qris-statis-gopay)
   - [Langkah 2: Mendapatkan Merchant ID & Token GoBiz (Opsional)](#langkah-2-mendapatkan-merchant-id--token-gobiz-opsional)
   - [Langkah 3: Memasukkan ke Dashboard Gateway](#langkah-3-memasukkan-ke-dashboard-gateway-1)
4. [Uji Coba Transaksi & Verifikasi](#4-uji-coba-transaksi--verifikasi)
5. [Tanya Jawab & Pemecahan Masalah (FAQ)](#5-tanya-jawab--pemecahan-masalah-faq)

---

## 1. Prinsip Kerja Gateway (100% Self-Hosted)

Gateway ini bekerja secara **Direct BYOA (*Bring Your Own Account*)**:
* **Uang Masuk Langsung ke Rekening Anda**: Seluruh pembayaran dari pembeli langsung masuk ke saldo ShopeePay Merchant atau GoBiz Anda. Tidak ada pihak penampung dana perantara.
* **Mesin Dynamic QRIS In-Memory**: Gateway secara otomatis menyuntikkan nominal tagihan unik (Tag EMVCo 54) dan menghitung ulang *checksum* CRC16 di server Anda sendiri, sehingga pembeli tidak perlu repot mengetikkan nominal transfer secara manual.

---

## 2. Panduan Token & QRIS ShopeePay

### Langkah 1: Mengambil String QRIS Statis ShopeePay
1. Siapkan stiker fisik QRIS ShopeePay toko Anda atau buka aplikasi **Shopee Partner** lalu buka menu **Kode QR Toko**.
2. Scan kode QR tersebut menggunakan kamera HP (Google Lens) atau aplikasi scanner QR Code gratis.
3. Salin teks hasil scan. Formatnya adalah teks panjang berawalan `000201...`, contohnya:
   ```text
   00020101021126590014ID.LINKAJA.WWW01189360091400000000000210G12345678951440014ID.CO.SHOPEE.WWW0215ID1020023456789...5802ID5910NAMA TOKO6007JAKARTA6304ABCD
   ```
4. Simpan teks ini ke catatan sementara.

---

### Langkah 2: Mengambil Token ShopeePay (F12 DevTools)
1. Buka browser di Laptop/PC (disarankan Google Chrome, Microsoft Edge, atau Brave).
2. Buka dan login ke portal resmi: **[https://merchant.shopee.co.id/](https://merchant.shopee.co.id/)**
3. Setelah berhasil masuk ke beranda Shopee Merchant, buka Developer Tools:
   * Tekan tombol **`F12`** pada keyboard (atau tekan **`Ctrl + Shift + I`** di Windows / **`Cmd + Option + I`** di Mac).
4. Klik tab **Network** di panel DevTools.
5. Pada kotak filter pencarian, ketik: `api` atau pilih filter **Fetch/XHR**.
6. Klik menu apa saja di halaman merchant (misal: menu **Riwayat Transaksi** / **Dashboard**), atau tekan **`F5`** untuk memuat ulang halaman.
7. Pada daftar request yang muncul di DevTools, klik salah satu request (misal `query_order_list` atau `get_user_info`).
8. Di tab samping kanan, klik **Headers** dan gulir ke bagian **Request Headers**.
9. Temukan header **`Cookie`** atau **`Authorization`**:
   * Cari parameter token sesi seperti `SPC_EC=...` atau `SPC_T_ID=...` atau salin seluruh string Cookie aktif.
10. Salin nilai token tersebut.

---

### Langkah 3: Memasukkan ke Dashboard Gateway
1. Buka web dashboard gateway Anda dan masuk menggunakan password admin (`ADMIN_SECRET`).
2. Masuk ke menu **Gateways** atau **Pengaturan (Settings)** -> tab **ShopeePay**.
3. Isi kolom yang tersedia:
   * **ShopeePay Static QRIS**: Tempelkan string `000201...` dari Langkah 1.
   * **Shopee Cookie / Auth Token**: Tempelkan token yang Anda salin dari Langkah 2.
4. Klik **Simpan Perubahan**.
5. Klik tombol **`[ Test Koneksi ShopeePay ]`**. Jika status berubah menjadi hijau (Aktif), berarti gateway sudah terhubung langsung ke akun ShopeePay Anda.

---

## 3. Panduan Konfigurasi GoPay / GoBiz

### Langkah 1: Mengambil String QRIS Statis GoPay
1. Buka aplikasi **GoBiz** di ponsel Anda, atau ambil stiker QRIS GoPay akrilik toko Anda.
2. Scan QRIS tersebut menggunakan aplikasi QR Code Scanner / Google Lens.
3. Salin string teks yang dihasilkan (diawali `000201...`).

---

### Langkah 2: Mendapatkan Merchant ID & Token GoBiz (Opsional)
*Jika Anda hanya ingin membuat Dynamic QRIS otomatis tanpa cek saldo otomatis, Anda **cukup mengisi QRIS Statis saja**.*

Jika Anda ingin mengaktifkan sinkronisasi mutasi otomatis via GoBiz API:
1. **Merchant ID**:
   * Buka aplikasi GoBiz -> Menu **Lainnya** -> **Profil Toko**.
   * Salin kode Merchant ID (biasanya berformat `G-XXXXXX` atau ID angka unik).
2. **GoBiz Bearer Token**:
   * Buka browser di PC dan login ke portal: **[https://portal.gobiz.co.id/](https://portal.gobiz.co.id/)**
   * Tekan **`F12`** -> Tab **Network** -> Filter **Fetch/XHR**.
   * Klik salah satu request API ke GoBiz.
   * Di bagian **Request Headers**, cari `Authorization: Bearer eyJhbGciOi...`
   * Salin kode setelah kata `Bearer ` (mulai dari `eyJ...`).

---

### Langkah 3: Memasukkan ke Dashboard Gateway
1. Masuk ke Dashboard Gateway -> menu **Pengaturan (Settings)** -> tab **GoPay**.
2. Aktifkan opsi **Aktifkan Gateway GoPay**.
3. Tempelkan string `000201...` ke kolom **GoPay Static QRIS**.
4. *(Opsional)* Tempelkan **Merchant ID** dan **GoBiz Bearer Token** jika menggunakan pengecekan mutasi otomatis.
5. Klik **Simpan Pengaturan**.

---

## 4. Uji Coba Transaksi & Verifikasi

Setelah kedua gateway terkonfigurasi, lakukan pengujian berikut:

1. **Uji Generator Dynamic QRIS**:
   * Buka menu **QR Tools** di dashboard.
   * Masukkan nominal uji coba, misalnya `Rp 1.000` (atau Rp 10.000).
   * Klik **Generate QRIS**.
   * Sistem akan menampilkan QRIS Dinamis lengkap dengan kode QR dan string EMVCo.
2. **Uji Scan & Bayar**:
   * Buka aplikasi BCA, Mandiri, Dana, GoPay, atau ShopeePay di HP lain.
   * Scan kode QR tersebut.
   * **Perhatikan**: Nominal pembayaran akan otomatis terkunci sesuai angka yang Anda tentukan tanpa perlu input manual oleh pembeli.
3. **Uji Integrasi API**:
   * Buka menu **Dokumentasi** untuk melihat contoh integrasi cURL, Node.js, PHP, atau Python.
   * Gunakan endpoint `POST /api/v1/payments/create-qris` untuk generate invoice otomatis dari aplikasi atau toko online Anda.

---

## 5. Tanya Jawab & Pemecahan Masalah (FAQ)

### Q: Apakah token ShopeePay bisa kedaluwarsa?
> **A:** Ya. Sesi login Shopee biasanya bertahan antara 14 hingga 30 hari tergantung kebijakan Shopee. Jika transaksi tiba-tiba tidak terverifikasi otomatis, Anda cukup login ulang ke portal Shopee Merchant di browser dan memperbarui token di menu Pengaturan Gateway.

### Q: Apakah saldo masuk ke rekening saya secara instan?
> **A:** Ya, 100%. Karena QRIS yang digunakan adalah QRIS resmi milik toko Anda sendiri, seluruh dana masuk langsung ke saldo merchant Anda tanpa melewati dompet perantara siapa pun.

### Q: Apakah aman menggunakan database dengan nama acak?
> **A:** Sangat aman. Sistem instalasi otomatis (`install.sh`) membuat nama database unik seperti `pg_db_a9f2b8` dan kredensial acak agar terlindung dari serangan *database enumeration* dan bot pemindai celah keamanan.
