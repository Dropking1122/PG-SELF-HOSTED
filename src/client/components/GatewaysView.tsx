import React, { useState, useEffect } from "react";
import {
  Cpu,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Key,
  ExternalLink,
  Check,
  QrCode,
  Power,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import { apiFetch } from "../lib/api";

interface GatewaysViewProps {
  onOpenUpdateToken: () => void;
}

export const GatewaysView: React.FC<GatewaysViewProps> = ({ onOpenUpdateToken }) => {
  const [providers, setProviders] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [testingShopee, setTestingShopee] = useState(false);
  const [testingGopay, setTestingGopay] = useState(false);
  const [testResult, setTestResult] = useState<{ provider: string; ok: boolean; message: string } | null>(null);

  // Quick Test QR Generation
  const [testAmount, setTestAmount] = useState<number>(1000);
  const [testProvider, setTestProvider] = useState<string>("shopeepay");
  const [generating, setGenerating] = useState(false);
  const [generatedResult, setGeneratedResult] = useState<any>(null);
  const [apiKey, setApiKey] = useState<string>("");

  const fetchProviders = async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/admin/providers");
      const json = await res.json();
      if (json.success) setProviders(json.data);
    } catch (e) {
      console.error("Failed to fetch providers:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProviders();
    // Fetch master API key for sandbox QR generation
    apiFetch("/api/admin/clients").then(r => r.json()).then(j => {
      if (j.success && j.data?.masterKey) setApiKey(j.data.masterKey);
    }).catch(() => {});
  }, []);

  const handleToggle = async (provider: "shopeepay" | "gopay", currentStatus: boolean) => {
    try {
      const newStatus = !currentStatus;
      const res = await apiFetch(`/api/admin/providers/${provider}/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: newStatus }),
      });
      const json = await res.json();
      if (json.success) {
        await fetchProviders();
      }
    } catch (e) {
      console.error("Failed to toggle provider:", e);
    }
  };

  const handleTest = async (provider: "shopeepay" | "gopay") => {
    if (provider === "shopeepay") setTestingShopee(true);
    else setTestingGopay(true);
    setTestResult(null);

    try {
      const res = await apiFetch(`/api/admin/providers/${provider}/test`, { method: "POST" });
      const json = await res.json();
      setTestResult({ provider, ok: json.ok, message: json.message });
      fetchProviders();
    } catch (err: any) {
      setTestResult({ provider, ok: false, message: err?.message || "Koneksi gagal" });
    } finally {
      if (provider === "shopeepay") setTestingShopee(false);
      else setTestingGopay(false);
    }
  };

  const handleGenerateTestQr = async () => {
    setGenerating(true);
    setGeneratedResult(null);
    try {
      const res = await fetch("/api/v1/payments/create-qris", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify({
          order_id: `TEST-${Date.now().toString().slice(-6)}`,
          amount: Number(testAmount),
          provider: testProvider,
        }),
      });
      const json = await res.json();
      setGeneratedResult(json);
    } catch (err: any) {
      setGeneratedResult({ success: false, error: err?.message });
    } finally {
      setGenerating(false);
    }
  };

  const shopee = providers?.shopeepay;
  const gopay = providers?.gopay;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-cyan-400" />
            Integrasi Gateway Pembayaran
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Status relay, toggle aktif/nonaktif, otentikasi sesi merchant, dan parameter kanal pembayaran.
          </p>
        </div>
        <button
          onClick={fetchProviders}
          disabled={loading}
          className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700/60 transition flex items-center gap-2 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Status
        </button>
      </div>

      {testResult && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between text-xs transition ${
            testResult.ok
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          }`}
        >
          <div className="flex items-center space-x-2.5">
            {testResult.ok ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>
              <strong>{testResult.provider.toUpperCase()}:</strong> {testResult.message}
            </span>
          </div>
          <button onClick={() => setTestResult(null)} className="text-slate-400 hover:text-slate-200">
            Tutup
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* ShopeePay Gateway Card */}
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center font-bold text-orange-400">
                SP
              </div>
              <div>
                <h3 className="font-bold text-slate-100 text-sm">ShopeePay Partner Gateway</h3>
                <p className="text-xs text-slate-400">EMVCo Dynamic QR + Sesi Merchant</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => handleToggle("shopeepay", Boolean(shopee?.enabled))}
                disabled={loading || !providers}
                className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-lg border transition ${
                  shopee?.enabled
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-rose-500/10 hover:text-rose-400 hover:border-rose-500/30"
                    : "bg-slate-800 text-slate-400 border-slate-700 hover:bg-emerald-500/10 hover:text-emerald-400"
                }`}
                title="Klik untuk mengubah status aktif/nonaktif"
              >
                {shopee?.enabled ? (
                  <>
                    <ToggleRight className="w-4 h-4 text-emerald-400" />
                    <span>Aktif</span>
                  </>
                ) : (
                  <>
                    <ToggleLeft className="w-4 h-4 text-slate-400" />
                    <span>Nonaktif</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-800/50">
              <span className="text-slate-400">Status Gateway:</span>
              <span className={`font-semibold ${shopee?.enabled ? "text-emerald-400" : "text-slate-400"}`}>
                {shopee?.enabled ? "● Aktif Melayani Transaksi" : "○ Dinonaktifkan"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-800/50">
              <span className="text-slate-400">Gateway URL:</span>
              <span className="font-mono text-slate-200">{shopee?.gatewayUrl || "http://127.0.0.1:4000"}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-800/50">
              <span className="text-slate-400">Sesi Token:</span>
              <span className={`font-medium ${shopee?.tokenValid ? "text-emerald-400" : "text-amber-400"}`}>
                {shopee?.tokenMessage || "Checking..."}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-400">Static QRIS Template:</span>
              <span className="font-mono text-slate-300">
                {shopee?.staticQrisConfigured ? "Terkonfigurasi" : "Belum diatur"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={onOpenUpdateToken}
              className="flex-1 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5 shadow-lg shadow-orange-500/10"
            >
              <Key className="w-3.5 h-3.5" />
              Update Token Shopee
            </button>
            <button
              onClick={() => handleTest("shopeepay")}
              disabled={testingShopee}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testingShopee ? "animate-spin" : ""}`} />
              Test Koneksi
            </button>
          </div>
        </div>

        {/* GoPay Gateway Card */}
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center font-bold text-cyan-400">
                GP
              </div>
              <div>
                <h3 className="font-bold text-slate-100 text-sm">GoPay Merchant Gateway</h3>
                <p className="text-xs text-slate-400">GoBiz QRIS Settlement</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => handleToggle("gopay", Boolean(gopay?.enabled))}
                disabled={loading || !providers}
                className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-lg border transition ${
                  gopay?.enabled
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-rose-500/10 hover:text-rose-400 hover:border-rose-500/30"
                    : "bg-slate-800 text-slate-400 border-slate-700 hover:bg-emerald-500/10 hover:text-emerald-400"
                }`}
                title="Klik untuk mengubah status aktif/nonaktif"
              >
                {gopay?.enabled ? (
                  <>
                    <ToggleRight className="w-4 h-4 text-emerald-400" />
                    <span>Aktif</span>
                  </>
                ) : (
                  <>
                    <ToggleLeft className="w-4 h-4 text-slate-400" />
                    <span>Nonaktif</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800/80 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-800/50">
              <span className="text-slate-400">Status Gateway:</span>
              <span className={`font-semibold ${gopay?.enabled ? "text-emerald-400" : "text-slate-400"}`}>
                {gopay?.enabled ? "● Aktif Melayani Transaksi" : "○ Dinonaktifkan"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-800/50">
              <span className="text-slate-400">Gateway URL:</span>
              <span className="font-mono text-slate-200">{gopay?.gatewayUrl || "Internal Native (Direct GoBiz / In-Memory)"}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-800/50">
              <span className="text-slate-400">API Key / Token:</span>
              <span className={`font-medium ${gopay?.apiKeyConfigured ? "text-emerald-400" : "text-slate-400"}`}>
                {gopay?.apiKeyConfigured ? "Tersimpan" : "Belum diatur"}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-400">Integrasi Type:</span>
              <span className="font-mono text-slate-300">GoBiz QRIS Relay / Merchant</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={() => handleTest("gopay")}
              disabled={testingGopay}
              className="flex-1 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition flex items-center justify-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testingGopay ? "animate-spin" : ""}`} />
              Test Koneksi GoPay
            </button>
          </div>
        </div>
      </div>

      {/* Quick Test QR Code Sandbox */}
      <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-6">
        <div className="flex items-center space-x-2.5 mb-2">
          <QrCode className="w-5 h-5 text-purple-400" />
          <h3 className="font-bold text-slate-100 text-sm">Sandbox Pembuatan Dynamic QRIS Instan</h3>
        </div>
        <p className="text-xs text-slate-400 mb-5">
          Gunakan panel ini untuk menguji apakah gateway yang sedang aktif dapat men-generate string dan gambar QRIS dengan nominal dinamis.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Nominal (Rp)</label>
            <input
              type="number"
              value={testAmount}
              onChange={(e) => setTestAmount(Number(e.target.value))}
              min={1}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-500/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Pilih Gateway</label>
            <select
              value={testProvider}
              onChange={(e) => setTestProvider(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500/50"
            >
              <option value="shopeepay">ShopeePay Partner</option>
              <option value="gopay">GoPay Merchant</option>
              <option value="auto">Auto (Sistem Otomatis)</option>
            </select>
          </div>

          <div>
            <button
              onClick={handleGenerateTestQr}
              disabled={generating}
              className="w-full px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5 shadow-lg shadow-cyan-500/10"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${generating ? "animate-spin" : ""}`} />
              Generate QRIS
            </button>
          </div>
        </div>

        {generatedResult && (
          <div className="mt-5 p-4 rounded-xl bg-slate-950 border border-slate-800/80 text-xs">
            {generatedResult.success ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-emerald-400 font-semibold">
                  <span>✓ QRIS Berhasil Dibuat</span>
                  <span className="text-slate-400 font-mono">Invoice: {generatedResult.data.order_id}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[11px] text-slate-300 break-all select-all">
                  {generatedResult.data.qris_string}
                </div>
                <div className="flex items-center space-x-4 pt-1">
                  <span className="text-slate-400">Total: <strong className="text-slate-100">Rp {generatedResult.data.total_payment.toLocaleString("id-ID")}</strong></span>
                  <span className="text-slate-400">Provider: <strong className="text-cyan-400 uppercase">{generatedResult.data.provider}</strong></span>
                  <a
                    href={`/qr/${generatedResult.data.transaction_id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-cyan-400 hover:underline flex items-center gap-1"
                  >
                    Buka Halaman QR <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ) : (
              <div className="text-rose-400 flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Gagal membuat QRIS: {generatedResult.error}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
