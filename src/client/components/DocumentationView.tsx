import React, { useState } from "react";
import {
  BookOpen,
  Code2,
  Copy,
  Check,
  Zap,
  Key,
  Globe,
  ShieldCheck,
  Send,
  CheckCircle2,
  Terminal,
  ExternalLink,
  ChevronRight,
  Layers,
  HelpCircle,
  FileCode,
  Lock,
  ArrowRight,
} from "lucide-react";

export const DocumentationView: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>("quickstart");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [codeLang, setCodeLang] = useState<"curl" | "nodejs" | "php" | "python" | "go">("nodejs");

  const baseUrl = typeof window !== "undefined" && window.location.origin
    ? window.location.origin
    : "https://pg.revdstore.app";
  const defaultApiKey = "pg_live_revd_master";

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const docSections = [
    { id: "quickstart", label: "Ringkasan & Alur", icon: Zap },
    { id: "auth", label: "Otentikasi & API Key", icon: Key },
    { id: "create-qris", label: "Buat Dynamic QRIS", icon: Code2 },
    { id: "check-status", label: "Cek Status Transaksi", icon: ShieldCheck },
    { id: "webhooks", label: "Webhook Callback & HMAC", icon: Send },
    { id: "tokens", label: "Panduan Token Provider", icon: Key },
    { id: "sdk", label: "Contoh Kode & SDK", icon: Terminal },
    { id: "errors", label: "Kode Error & Troubleshooting", icon: HelpCircle },
  ];

  return (
    <div className="space-y-6 pb-16 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/40 border border-slate-800 rounded-2xl p-6 relative overflow-hidden shadow-sm">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-1">
            <BookOpen className="w-3.5 h-3.5" />
            Dokumentasi Pengembang & Integrasi API
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            Panduan Integrasi Payment Gateway (100% Native)
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
            Dokumentasi lengkap untuk menghubungkan bot WhatsApp, toko online, website e-commerce, atau aplikasi pihak ketiga dengan mesin QRIS dinamis mandiri tanpa perantara.
          </p>
        </div>
      </div>

      {/* Mobile Navigation Tabs (Horizontal Scrollable Pills with Slide Indicator) */}
      <div className="lg:hidden space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 px-1">
          <span className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
            Dokumentasi
          </span>
          <span className="text-[10px] text-emerald-400/90 font-mono flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
            Geser menu &rarr;
          </span>
        </div>
        <div className="relative">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
            {docSections.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 border ${
                    isActive
                      ? "bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-xs"
                      : "bg-slate-900/90 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
          <div className="pointer-events-none absolute right-0 top-0 bottom-2 w-8 bg-gradient-to-l from-slate-950 to-transparent" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Desktop Sidebar Table of Contents */}
        <div className="hidden lg:block bg-slate-900/90 border border-slate-800 rounded-2xl p-3 space-y-1 lg:sticky lg:top-20 shadow-sm">
          <div className="px-3 py-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              Documentation
            </span>
            <span className="text-[10px] text-slate-500 font-mono font-normal">Menu</span>
          </div>
          {docSections.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center justify-between ${
                  isActive
                    ? "bg-emerald-500 text-slate-950 font-bold shadow-xs"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/60"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </div>
                <ChevronRight className={`w-3.5 h-3.5 ${isActive ? "opacity-100" : "opacity-40"}`} />
              </button>
            );
          })}
        </div>

        {/* Main Content Pane */}
        <div className="lg:col-span-3 space-y-6">
          {/* ── 1. QUICKSTART ─────────────────────────────────────────── */}
          {activeSection === "quickstart" && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-emerald-400" />
                  Ringkasan & Alur Kerja Integrasi
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Payment Gateway ini beroperasi secara 100% internal (Native EMVCo). Tidak ada perantara berbayar dan tidak ada potongan fee pihak ketiga.
                </p>
              </div>

              {/* Steps Workflow */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-400 font-bold text-xs flex items-center justify-center">
                    1
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">Generate QRIS</h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Aplikasi klien menembak endpoint <code className="text-emerald-400 font-mono">/payments/create-qris</code> dengan membawa nominal dan order_id.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-400 font-bold text-xs flex items-center justify-center">
                    2
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">Pembeli Membayar</h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Pelanggan memindai QRIS dinamis via aplikasi bank atau e-wallet (GoPay, BCA, DANA, ShopeePay, OVO, dll).
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-400 font-bold text-xs flex items-center justify-center">
                    3
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">Webhook Settlement</h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Setelah mutasi terdeteksi, Gateway Hub otomatis memanggil URL Webhook Anda dengan tanda tangan HMAC SHA-256.
                  </p>
                </div>
              </div>

              {/* Endpoint Base URL Box */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-400">Base URL Server Gateway:</div>
                  <div className="font-mono text-sm font-bold text-emerald-400 mt-0.5">{baseUrl}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(baseUrl, "quickBase")}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 self-start sm:self-auto border border-slate-700"
                >
                  {copiedKey === "quickBase" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === "quickBase" ? "Tersalin" : "Salin URL"}
                </button>
              </div>
            </div>
          )}

          {/* ── 2. AUTHENTICATION ─────────────────────────────────────── */}
          {activeSection === "auth" && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Key className="w-4 h-4 text-emerald-400" />
                  Otentikasi & Keamanan API
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Semua permintaan API ke gateway memerlukan header <code className="text-emerald-400 font-mono">x-api-key</code> yang valid.
                </p>
              </div>

              <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
                <p>
                  Anda dapat menggunakan <b>Master API Key</b> atau membuat <b>API Key Klien Khusus</b> melalui menu <b>Client</b> pada dashboard ini.
                </p>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="font-semibold text-white">Contoh Format Header HTTP:</div>
                  <pre className="font-mono text-[11px] text-emerald-300">
{`x-api-key: pg_live_revd_master
Content-Type: application/json`}
                  </pre>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/20 text-slate-300 space-y-1">
                  <div className="font-semibold text-amber-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Pemberitahuan Keamanan:
                  </div>
                  <p className="text-[11px]">
                    Jangan pernah mengekspos API Key Anda di sisi frontend browser publik (client-side React/Vue). Simpan API Key hanya di environment server backend Anda.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ── 3. CREATE DYNAMIC QRIS ────────────────────────────────── */}
          {activeSection === "create-qris" && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-1">
                  POST /api/v1/payments/create-qris
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Buat Pembayaran QRIS Dinamis
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Menghasilkan payload string EMVCo QRIS dinamis yang berisi nominal tagihan sesuai pesanan.
                </p>
              </div>

              {/* Request Parameters Table */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">Parameter Request (JSON Body):</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-slate-800 rounded-xl overflow-hidden">
                    <thead className="bg-slate-800/50 text-slate-400 font-medium">
                      <tr>
                        <th className="py-2.5 px-3">Field</th>
                        <th className="py-2.5 px-3">Tipe</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300">
                      <tr>
                        <td className="py-2.5 px-3 font-mono text-emerald-400">order_id</td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">string</td>
                        <td className="py-2.5 px-3 text-rose-400 font-medium">Wajib</td>
                        <td className="py-2.5 px-3">ID unik pesanan dari sistem/bot Anda (contoh: <code className="text-slate-400">INV-2026-001</code>).</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-mono text-emerald-400">amount</td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">number</td>
                        <td className="py-2.5 px-3 text-rose-400 font-medium">Wajib</td>
                        <td className="py-2.5 px-3">Nominal rupiah tanpa titik (contoh: <code className="text-slate-400">15000</code>).</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-mono text-emerald-400">provider</td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">string</td>
                        <td className="py-2.5 px-3 text-slate-500">Opsional</td>
                        <td className="py-2.5 px-3">Pilihan kanal: <code className="text-slate-300">"auto"</code>, <code className="text-slate-300">"shopeepay"</code>, atau <code className="text-slate-300">"gopay"</code> (default: <code className="text-slate-300">auto</code>).</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-mono text-emerald-400">customer_name</td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">string</td>
                        <td className="py-2.5 px-3 text-slate-500">Opsional</td>
                        <td className="py-2.5 px-3">Nama pembeli untuk pencatatan di dashboard.</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-mono text-emerald-400">callback_url</td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">string</td>
                        <td className="py-2.5 px-3 text-slate-500">Opsional</td>
                        <td className="py-2.5 px-3">URL Webhook khusus untuk pesanan ini jika berbeda dari URL bawaan.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Sample Response */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-200">Contoh Respon Berhasil (HTTP 200 OK):</div>
                  <button
                    type="button"
                    onClick={() => handleCopy(`{\n  "success": true,\n  "data": {\n    "transaction_id": 42,\n    "order_id": "INV-2026-001",\n    "provider": "shopeepay",\n    "amount": 15000,\n    "total_payment": 15000,\n    "qris_string": "00020101021126610016ID.CO.SHOPEE.WWW...",\n    "qr_url": "${baseUrl}/qr/42",\n    "status": "pending",\n    "expires_at": "2026-09-16T10:30:00.000Z"\n  }\n}`, "respCreate")}
                    className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1"
                  >
                    {copiedKey === "respCreate" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    Salin JSON
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-400/90 overflow-x-auto leading-relaxed">
{`{
  "success": true,
  "data": {
    "transaction_id": 42,
    "order_id": "INV-2026-001",
    "provider": "shopeepay",
    "amount": 15000,
    "total_payment": 15000,
    "qris_string": "00020101021126610016ID.CO.SHOPEE.WWW...",
    "qr_url": "${baseUrl}/qr/42",
    "status": "pending",
    "expires_at": "2026-09-16T10:30:00.000Z"
  }
}`}
                </pre>
              </div>
            </div>
          )}

          {/* ── 4. CHECK STATUS ───────────────────────────────────────── */}
          {activeSection === "check-status" && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-sky-500/10 text-sky-400 border border-sky-500/20 mb-1">
                  POST /api/v1/payments/check
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Cek Status Pembayaran (Polling Fallback)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Digunakan jika server Anda ingin melakukan verifikasi status transaksi secara langsung (on-demand polling).
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">Request Body:</div>
                <pre className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
{`{
  "order_id": "INV-2026-001"
}`}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">Respon Saat Lunas (HTTP 200):</div>
                <pre className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-400">
{`{
  "success": true,
  "paid": true,
  "status": "paid",
  "order_id": "INV-2026-001",
  "amount": 15000,
  "paid_at": "2026-09-16T10:15:22.000Z",
  "provider": "shopeepay"
}`}
                </pre>
              </div>
            </div>
          )}

          {/* ── 5. WEBHOOKS & SIGNATURE ───────────────────────────────── */}
          {activeSection === "webhooks" && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Send className="w-4 h-4 text-emerald-400" />
                  Spesifikasi Webhook Callback & Verifikasi Signature
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Notifikasi instan dikirim ke aplikasi klien saat dana berhasil masuk ke akun merchant Anda.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">Format Payload Webhook (Dikirim oleh Gateway):</div>
                <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`{
  "event": "payment.settled",
  "order_id": "INV-2026-001",
  "transaction_id": 42,
  "provider": "shopeepay",
  "amount": 15000,
  "status": "paid",
  "timestamp": "2026-09-16T10:15:22.000Z"
}`}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">Header Keamanan Webhook:</div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-300">
                  <span className="text-slate-500">Header:</span> <span className="text-sky-400">x-callback-signature</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Tanda tangan dihitung menggunakan algoritma <b>HMAC SHA-256</b> dengan rumus:
                  <br />
                  <code className="text-emerald-400 font-mono bg-slate-950 px-2 py-0.5 rounded border border-slate-800 inline-block mt-1">
                    signature = HMAC_SHA256(JSON.stringify(payload), webhook_secret)
                  </code>
                </p>
              </div>

              {/* Code Verification Example */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">Contoh Verifikasi Signature di Server Klien (Node.js / Express):</div>
                <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`import crypto from "crypto";
import express from "express";

const app = express();
app.use(express.json());

const WEBHOOK_SECRET = "revd_secret_2026";

app.post("/api/webhook/payment", (req, res) => {
  const signature = req.headers["x-callback-signature"];
  const payload = req.body;

  // Hitung ulang signature
  const expectedSignature = crypto
    .createHmac("sha256", WEBHOOK_SECRET)
    .update(JSON.stringify(payload))
    .digest("hex");

  if (signature !== expectedSignature) {
    return res.status(401).json({ error: "Invalid signature" });
  }

  // Tangani pelunasan pesanan Anda
  if (payload.status === "paid") {
    console.log("Pesanan lunas:", payload.order_id);
    // Kirim barang / update database toko Anda
  }

  // Wajib kembalikan HTTP 200 OK
  res.json({ success: true });
});`}
                </pre>
              </div>
            </div>
          )}

          {/* ── 5B. PANDUAN TOKEN SHOPEEPAY & GOPAY ────────────────── */}
          {activeSection === "tokens" && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-6 shadow-sm">
              <div className="border-b border-slate-800 pb-4">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-2">
                  <Key className="w-3.5 h-3.5" />
                  Konfigurasi Akun Merchant
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Panduan Mengambil & Memasukkan Token ShopeePay & GoPay
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Langkah praktis menghubungkan akun merchant resmi Anda ke gateway ini tanpa biaya pihak ketiga perantara (100% BYOA).
                </p>
              </div>

              {/* ShopeePay Guide */}
              <div className="p-4 rounded-xl bg-slate-950/80 border border-amber-500/20 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-amber-400"></div>
                  <h4 className="text-sm font-bold text-amber-300">1. ShopeePay Merchant (QRIS & Cookie Token)</h4>
                </div>
                <ol className="list-decimal list-inside space-y-2 text-xs text-slate-300 leading-relaxed">
                  <li>
                    <strong className="text-white">Ambil QRIS Statis:</strong> Buka aplikasi Shopee Partner / stiker QRIS toko Anda. Scan dengan Google Lens atau QR Scanner, lalu salin string teks berawalan <code className="text-amber-300 font-mono">000201...</code>.
                  </li>
                  <li>
                    <strong className="text-white">Ambil Token (F12 DevTools):</strong> Buka browser PC dan login ke portal resmi <a href="https://merchant.shopee.co.id/" target="_blank" rel="noreferrer" className="text-emerald-400 underline">merchant.shopee.co.id</a>.
                  </li>
                  <li>
                    Tekan tombol <code className="bg-slate-800 px-1.5 py-0.5 rounded text-white font-mono">F12</code> pada keyboard, pilih tab <strong>Network</strong>, lalu pilih filter <strong>Fetch/XHR</strong>.
                  </li>
                  <li>
                    Klik menu transaksi di dashboard Shopee, lalu klik salah satu request yang muncul di DevTools.
                  </li>
                  <li>
                    Di tab <strong>Headers</strong> &rarr; <strong>Request Headers</strong>, salin nilai header <code className="text-amber-300 font-mono">Cookie</code> (khususnya nilai token sesi aktif).
                  </li>
                  <li>
                    Buka Dashboard Gateway ini &rarr; menu <strong>Gateways</strong> / <strong>Pengaturan</strong> &rarr; tab <strong>ShopeePay</strong>. Tempelkan QRIS Statis dan Token Shopee, lalu klik <strong>Simpan Perubahan</strong> & <strong>Test Koneksi</strong>.
                  </li>
                </ol>
              </div>

              {/* GoPay Guide */}
              <div className="p-4 rounded-xl bg-slate-950/80 border border-emerald-500/20 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-400"></div>
                  <h4 className="text-sm font-bold text-emerald-300">2. GoPay / GoBiz (Native Direct QRIS)</h4>
                </div>
                <ol className="list-decimal list-inside space-y-2 text-xs text-slate-300 leading-relaxed">
                  <li>
                    <strong className="text-white">Ambil QRIS Statis GoPay:</strong> Scan stiker QRIS GoPay / GoBiz toko Anda dengan QR Scanner di ponsel. Salin kode teks yang diawali <code className="text-emerald-300 font-mono">000201...</code>.
                  </li>
                  <li>
                    <strong className="text-white">Input ke Gateway:</strong> Buka menu <strong>Pengaturan</strong> &rarr; tab <strong>GoPay</strong>. Aktifkan toggle GoPay dan tempelkan string QRIS tadi ke kolom <strong>GoPay Static QRIS</strong>.
                  </li>
                  <li>
                    <strong className="text-white">(Opsional) GoBiz Sync:</strong> Jika ingin sinkronisasi cek saldo otomatis, masukkan Merchant ID (dari aplikasi GoBiz) dan GoBiz Bearer Token (dari portal.gobiz.co.id via F12 Network).
                  </li>
                  <li>
                    Klik <strong>Simpan Pengaturan</strong>. Mesin EMVCo internal akan secara otomatis mengkonversi QRIS statis menjadi dinamis setiap ada transaksi baru.
                  </li>
                </ol>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-slate-300">
                💡 <strong className="text-emerald-400">Tips Pengujian:</strong> Setelah memasukkan token, buka menu <strong>QR Tools</strong> di dashboard untuk melakukan simulasi generate dynamic QRIS Rp 1.000 dan pastikan nominal otomatis terkunci saat discan.
              </div>
            </div>
          )}

          {/* ── 6. SDK & CODE EXAMPLES ────────────────────────────────── */}
          {activeSection === "sdk" && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-emerald-400" />
                    Contoh Kode Siap Pakai (Multi-Language)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Salin kode di bawah ini untuk memulai integrasi ke sistem Anda dalam hitungan menit.
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl border border-slate-700">
                  {(["nodejs", "python", "php", "curl", "go"] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setCodeLang(lang)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium uppercase transition-all ${
                        codeLang === lang
                          ? "bg-emerald-500 text-slate-950 font-bold"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>

              {/* Node.js Snippet */}
              {codeLang === "nodejs" && (
                <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`// Install: npm install axios
import axios from "axios";

const PG_URL = "${baseUrl}";
const API_KEY = "${defaultApiKey}";

async function generateQris(orderId, amount) {
  try {
    const res = await axios.post(\`\${PG_URL}/api/v1/payments/create-qris\`, {
      order_id: orderId,
      amount: amount,
      provider: "auto"
    }, {
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
        "User-Agent": "REVD-Payment-Client/1.0"
      }
    });

    console.log("QRIS String:", res.data.data.qris_string);
    console.log("Gambar QR:", res.data.data.qr_url);
    return res.data.data;
  } catch (err) {
    console.error("Gagal generate QRIS:", err.response?.data || err.message);
  }
}

// Panggil fungsi
generateQris("INV-" + Date.now(), 25000);`}
                </pre>
              )}

              {/* Python Snippet */}
              {codeLang === "python" && (
                <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`# Install: pip install requests
import requests
import time

PG_URL = "${baseUrl}"
API_KEY = "${defaultApiKey}"

def create_qris(order_id: str, amount: int):
    headers = {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
        "User-Agent": "REVD-Payment-Client/1.0"
    }
    payload = {
        "order_id": order_id,
        "amount": amount,
        "provider": "auto"
    }
    
    response = requests.post(f"{PG_URL}/api/v1/payments/create-qris", json=payload, headers=headers)
    result = response.json()
    
    if result.get("success"):
        print("QRIS String:", result["data"]["qris_string"])
        print("QR Image:", result["data"]["qr_url"])
        return result["data"]
    else:
        print("Error:", result.get("error"))

create_qris(f"INV-{int(time.time())}", 15000)`}
                </pre>
              )}

              {/* PHP Snippet */}
              {codeLang === "php" && (
                <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`<?php
$pgUrl = "${baseUrl}";
$apiKey = "${defaultApiKey}";

$orderId = "INV-" . time();
$amount = 20000;

$ch = curl_init("$pgUrl/api/v1/payments/create-qris");
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => json_encode([
        'order_id' => $orderId,
        'amount' => $amount,
        'provider' => 'auto'
    ]),
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'User-Agent: REVD-Payment-Client/1.0',
        "x-api-key: $apiKey"
    ]
]);

$response = curl_exec($ch);
curl_close($ch);

$data = json_decode($response, true);
if ($data['success']) {
    $qrisString = $data['data']['qris_string'];
    $qrUrl = $data['data']['qr_url'];
    echo "QRIS Berhasil Dibuat: " . $qrisString;
} else {
    echo "Gagal: " . $data['error'];
}
?>`}
                </pre>
              )}

              {/* cURL Snippet */}
              {codeLang === "curl" && (
                <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`curl -X POST ${baseUrl}/api/v1/payments/create-qris \\
  -H "Content-Type: application/json" \\
  -H "User-Agent: REVD-Payment-Client/1.0" \\
  -H "x-api-key: ${defaultApiKey}" \\
  -d '{
    "order_id": "TEST-TERMINAL-01",
    "amount": 10000,
    "provider": "auto",
    "customer_name": "Pelanggan Toko"
  }'`}
                </pre>
              )}

              {/* Go Snippet */}
              {codeLang === "go" && (
                <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

func main() {
	payload, _ := json.Marshal(map[string]interface{}{
		"order_id": fmt.Sprintf("INV-%d", time.Now().Unix()),
		"amount":   15000,
		"provider": "auto",
	})

	req, _ := http.NewRequest("POST", "${baseUrl}/api/v1/payments/create-qris", bytes.NewBuffer(payload))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-api-key", "${defaultApiKey}")
	req.Header.Set("User-Agent", "REVD-Payment-Client/1.0")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		panic(err)
	}
	defer resp.Body.Close()

	fmt.Println("Status Code:", resp.StatusCode)
}`}
                </pre>
              )}
            </div>
          )}

          {/* ── 7. ERRORS & TROUBLESHOOTING ───────────────────────────── */}
          {activeSection === "errors" && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-emerald-400" />
                  Kamus Kode HTTP & Panduan Pemecahan Masalah
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Daftar respon status code dan langkah solusinya jika terjadi kendala integrasi.
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-emerald-400">200 OK</span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">Transaksi Berhasil Dibuat</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Permintaan valid, QRIS dinamis berhasil di-generate dan siap ditampilkan ke pembeli.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-rose-400">401 Unauthorized</span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">API Key Hilang atau Tidak Valid</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Pastikan header <code className="text-slate-300 font-mono">x-api-key</code> dikirim dan cocok dengan Master Key atau Client Key terdaftar.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-amber-400">400 Bad Request</span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">Parameter Tidak Lengkap</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Periksa kembali body JSON. Pastikan field <code className="text-slate-300 font-mono">order_id</code> dan <code className="text-slate-300 font-mono">amount</code> (angka lebih dari 0) terisi.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-purple-400">403 Forbidden</span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">Ditolak oleh Cloudflare WAF</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Sertakan header <code className="text-slate-300 font-mono">User-Agent: REVD-Payment-Client/1.0</code> di request klien Anda agar Cloudflare tidak mencurigai request sebagai automated bot crawler.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
