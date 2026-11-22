import React, { useState, useEffect, useRef } from "react";
import {
  Settings,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Shield,
  Cpu,
  Key,
  Globe,
  Clock,
  ToggleLeft,
  ToggleRight,
  Send,
  Webhook,
  Zap,
  Eye,
  EyeOff,
  Copy,
  Check,
  Smartphone,
  Server,
  Layers,
  HelpCircle,
  Activity,
  Palette,
  Image as ImageIcon,
  Sparkles,
  ExternalLink,
  Upload,
} from "lucide-react";
import { apiFetch } from "../lib/api";

interface SettingsViewProps {
  onSettingsSaved?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onSettingsSaved }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"gateways" | "webhook" | "appearance" | "security">("gateways");

  // Show/Hide password toggles
  const [showShopeeToken, setShowShopeeToken] = useState(false);
  const [showAdminSecret, setShowAdminSecret] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Webhook Test State
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookTestResult, setWebhookTestResult] = useState<{
    ok: boolean;
    statusCode?: number;
    latencyMs?: number;
    responseBody?: string;
    message: string;
  } | null>(null);

  // Branding Upload State
  const logoInputRef = useRef<HTMLInputElement>(null);
  const faviconInputRef = useRef<HTMLInputElement>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);

  const [formData, setFormData] = useState({
    shopeepay: {
      enabled: true,
      gateway_url: "http://127.0.0.1:4000",
      api_key: "",
      static_qris: "",
    },
    gopay: {
      enabled: false,
      static_qris: "",
      merchant_id: "",
      gobiz_token: "",
      relay_url: "",
      api_key: "",
      webhook_secret: "revd_gopay_secret",
    },
    webhook: {
      url: "http://127.0.0.1:5000/api/webhook/shopeepay",
      secret: "revd_secret_2026",
    },
    general: {
      admin_secret: "",
      api_key: "pg_live_revd_master",
      default_callback_url: "http://127.0.0.1:5000/api/webhook/shopeepay",
      qris_expiry_minutes: 15,
    },
    branding: {
      app_name: "REVD PAYMENT",
      app_tagline: "Central Payment Gateway Hub",
      app_logo_url: "",
      app_favicon_url: "",
      app_footer_text: "© 2026 REVD PAYMENT. All rights reserved.",
      theme_color: "emerald",
      cs_telegram_enabled: true,
      cs_telegram_username: "ValltzID",
      cs_telegram_label: "Bantuan (@ValltzID)",
    },
  });

  const fetchSettings = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch("/api/admin/settings");
      const json = await res.json();
      if (json.success && json.data) {
        setFormData({
          shopeepay: {
            enabled: json.data.shopeepay?.enabled ?? true,
            gateway_url: json.data.shopeepay?.gateway_url || "http://127.0.0.1:4000",
            api_key: json.data.shopeepay?.api_key || "",
            static_qris: json.data.shopeepay?.static_qris || "",
          },
          gopay: {
            enabled: json.data.gopay?.enabled ?? false,
            static_qris: json.data.gopay?.static_qris || "",
            merchant_id: json.data.gopay?.merchant_id || "",
            gobiz_token: json.data.gopay?.gobiz_token || "",
            relay_url: json.data.gopay?.relay_url || "",
            api_key: json.data.gopay?.api_key || "",
            webhook_secret: json.data.gopay?.webhook_secret || "revd_gopay_secret",
          },
          webhook: {
            url: json.data.webhook?.url || json.data.general?.default_callback_url || "http://127.0.0.1:5000/api/webhook/shopeepay",
            secret: json.data.webhook?.secret || "revd_secret_2026",
          },
          general: {
            admin_secret: json.data.general?.admin_secret || "",
            api_key: json.data.general?.api_key || "pg_live_revd_master",
            default_callback_url: json.data.general?.default_callback_url || "http://127.0.0.1:5000/api/webhook/shopeepay",
            qris_expiry_minutes: json.data.general?.qris_expiry_minutes || 15,
          },
          branding: {
            app_name: json.data.branding?.app_name || "REVD PAYMENT",
            app_tagline: json.data.branding?.app_tagline || "Central Payment Gateway Hub",
            app_logo_url: json.data.branding?.app_logo_url || "",
            app_favicon_url: json.data.branding?.app_favicon_url || "",
            app_footer_text: json.data.branding?.app_footer_text || "© 2026 REVD PAYMENT. All rights reserved.",
            theme_color: json.data.branding?.theme_color || "emerald",
            cs_telegram_enabled: json.data.branding?.cs_telegram_enabled !== false,
            cs_telegram_username: json.data.branding?.cs_telegram_username || "ValltzID",
            cs_telegram_label: json.data.branding?.cs_telegram_label || "Bantuan (@ValltzID)",
          },
        });
      }
    } catch (err: any) {
      console.error("Failed to fetch settings:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);

    try {
      const res = await apiFetch("/api/admin/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });

      const json = await res.json();
      if (json.success) {
        setStatusMsg({ ok: true, message: json.message || "Pengaturan berhasil disimpan dan aktif!" });
        if (onSettingsSaved) onSettingsSaved();
      } else {
        setStatusMsg({ ok: false, message: json.error || "Gagal menyimpan pengaturan" });
      }
    } catch (err: any) {
      setStatusMsg({ ok: false, message: err?.message || "Koneksi ke gateway gagal" });
    } finally {
      setSaving(false);
    }
  };

  const handleTestWebhook = async () => {
    setTestingWebhook(true);
    setWebhookTestResult(null);

    try {
      const res = await apiFetch("/api/admin/webhooks/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: formData.webhook.url,
          secret: formData.webhook.secret,
          provider: formData.shopeepay.enabled ? "shopeepay" : "gopay",
        }),
      });

      const json = await res.json();
      const statusCode = json.data?.statusCode ?? json.statusCode ?? json.status_code;
      const latencyMs = json.data?.latencyMs ?? json.latencyMs ?? json.latency_ms ?? 0;
      const ok = Boolean(json.success && (statusCode === undefined || (statusCode >= 200 && statusCode < 300)));

      setWebhookTestResult({
        ok,
        statusCode,
        latencyMs,
        responseBody: json.data?.responseBody ?? json.response_body ?? json.responseBody,
        message: statusCode !== undefined
          ? (ok
              ? `Webhook berhasil diterima! Respons HTTP ${statusCode} (${latencyMs}ms)`
              : `Webhook merespons dengan HTTP ${statusCode} (${latencyMs}ms)`)
          : (json.message || json.error || (ok ? "Webhook berhasil diterima!" : "Gagal mengirim webhook")),
      });
    } catch (err: any) {
      setWebhookTestResult({
        ok: false,
        message: `Koneksi gagal: ${err?.message || "Connection error"}`,
      });
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: "logo" | "favicon") => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 4 * 1024 * 1024) {
      alert("Ukuran file maksimal 4MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64Data = reader.result as string;
      if (type === "logo") setUploadingLogo(true);
      else setUploadingFavicon(true);

      try {
        const res = await apiFetch("/api/admin/branding/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type,
            fileName: file.name,
            fileData: base64Data,
          }),
        });
        const json = await res.json();
        if (json.success && json.url) {
          setFormData((prev) => ({
            ...prev,
            branding: {
              ...prev.branding,
              [type === "logo" ? "app_logo_url" : "app_favicon_url"]: json.url,
            },
          }));
          setStatusMsg({
            ok: true,
            message: `${type === "logo" ? "Logo" : "Favicon"} berhasil diunggah dan disimpan!`,
          });
        } else {
          alert(json.error || "Gagal mengunggah file");
        }
      } catch (err: any) {
        alert("Gagal mengunggah file: " + (err?.message || "Kesalahan jaringan"));
      } finally {
        if (type === "logo") setUploadingLogo(false);
        else setUploadingFavicon(false);
        // Reset file input value so user can re-upload same file if desired
        if (e.target) e.target.value = "";
      }
    };
    reader.readAsDataURL(file);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-400 gap-3 text-sm animate-fade-in">
        <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
        Memuat preferensi pengaturan gateway...
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/30 border border-slate-800 rounded-2xl p-6 relative overflow-hidden shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-1">
              <Zap className="w-3.5 h-3.5" />
              Direct Merchant Engine (EMVCo)
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              Pengaturan Gateway & Webhook
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Konfigurasi kanal pembayaran mandiri (ShopeePay & GoPay EMVCo), webhook dispatcher ke bot/website toko, dan kredensial keamanan server.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={fetchSettings}
              disabled={loading || saving}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700/60 transition-all flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Segarkan
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-semibold transition-all flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
            >
              <Save className="w-4 h-4 stroke-[2.5]" />
              {saving ? "Menyimpan..." : "Simpan Pengaturan"}
            </button>
          </div>
        </div>
      </div>

      {/* Status Alert */}
      {statusMsg && (
        <div
          className={`p-4 rounded-2xl flex items-center gap-3 text-xs border animate-fade-in ${
            statusMsg.ok
              ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
              : "bg-rose-500/10 text-rose-300 border-rose-500/30"
          }`}
        >
          {statusMsg.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span className="font-medium">{statusMsg.message}</span>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setActiveTab("gateways")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeTab === "gateways"
              ? "bg-emerald-500 text-slate-950 font-bold shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          Kanal ShopeePay & GoPay
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("webhook")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeTab === "webhook"
              ? "bg-emerald-500 text-slate-950 font-bold shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Webhook className="w-3.5 h-3.5" />
          Integrasi Webhook Klien
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("appearance")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeTab === "appearance"
              ? "bg-emerald-500 text-slate-950 font-bold shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          Tampilan & Branding
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("security")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeTab === "security"
              ? "bg-emerald-500 text-slate-950 font-bold shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          Keamanan & Server
        </button>
      </div>

      {/* Form Content */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ── TAB 1: GATEWAYS (SHOPEEPAY & GOPAY) ─────────────────────────── */}
        {activeTab === "gateways" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ShopeePay Card */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-orange-500/10 text-orange-400 flex items-center justify-center font-bold text-xs">
                    SP
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      ShopeePay Merchant
                      {formData.shopeepay.enabled && (
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      )}
                    </h3>
                    <p className="text-[11px] text-slate-400">Daemon Lokal Port 4000 + Dynamic Tag 54</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFormData({
                      ...formData,
                      shopeepay: { ...formData.shopeepay, enabled: !formData.shopeepay.enabled },
                    })
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                    formData.shopeepay.enabled
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                      : "bg-slate-800 text-slate-500 border-slate-700"
                  }`}
                >
                  {formData.shopeepay.enabled ? <ToggleRight className="w-4 h-4 text-emerald-400" /> : <ToggleLeft className="w-4 h-4" />}
                  {formData.shopeepay.enabled ? "Aktif" : "Nonaktif"}
                </button>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-300">Sesi Token ShopeePay Merchant</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400">CEK DI HALAMAN GATEWAY</span>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Status & update token sesi ada di halaman <b className="text-slate-300">Gateway</b> (tombol Update Token). Ambil token dari partner.shopee.co.id (field data.metadata.token).
                  </p>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                    <span>API Key Internal Daemon</span>
                    <span className="text-[10px] text-slate-500">autentikasi hub ke daemon :4100</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showShopeeToken ? "text" : "password"}
                      value={formData.shopeepay.api_key}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          shopeepay: { ...formData.shopeepay, api_key: e.target.value },
                        })
                      }
                      placeholder="pg_live_..."
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500 pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowShopeeToken(!showShopeeToken)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    >
                      {showShopeeToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Bukan token Shopee. Kunci internal antar service - biarkan seperti semula. Update Sesi Token ShopeePay lewat tombol <b>Update Token</b> di halaman Gateway.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                    <span>String Template QRIS Statis ShopeePay</span>
                    <span className="text-[10px] text-slate-500">EMVCo Payload</span>
                  </label>
                  <textarea
                    rows={3}
                    value={formData.shopeepay.static_qris}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        shopeepay: { ...formData.shopeepay, static_qris: e.target.value },
                      })
                    }
                    placeholder="00020101021126610016ID.CO.SHOPEE.WWW..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500 resize-none"
                  />
                  <p className="text-[10px] text-slate-500">
                    Bisa dipindai otomatis dari stiker QR toko Anda via menu <b>QR Decoder & Tools</b>.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Daemon Gateway URL</label>
                  <input
                    type="text"
                    value={formData.shopeepay.gateway_url}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        shopeepay: { ...formData.shopeepay, gateway_url: e.target.value },
                      })
                    }
                    placeholder="http://127.0.0.1:4000"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-slate-400 focus:outline-hidden focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* GoPay Card */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-400 flex items-center justify-center font-bold text-xs">
                    GP
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      GoPay / GoBiz (Merchant Engine)
                      {formData.gopay.enabled && (
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      )}
                    </h3>
                    <p className="text-[11px] text-slate-400">Engine Integrasi Direct EMVCo</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFormData({
                      ...formData,
                      gopay: { ...formData.gopay, enabled: !formData.gopay.enabled },
                    })
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                    formData.gopay.enabled
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                      : "bg-slate-800 text-slate-500 border-slate-700"
                  }`}
                >
                  {formData.gopay.enabled ? <ToggleRight className="w-4 h-4 text-emerald-400" /> : <ToggleLeft className="w-4 h-4" />}
                  {formData.gopay.enabled ? "Aktif" : "Nonaktif"}
                </button>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                    <span>String Template QRIS Statis GoPay / GoBiz</span>
                    <span className="text-[10px] text-slate-500">Stiker Merchant</span>
                  </label>
                  <textarea
                    rows={3}
                    value={formData.gopay.static_qris}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        gopay: { ...formData.gopay, static_qris: e.target.value },
                      })
                    }
                    placeholder="00020101021126590014ID.LINKAJA.WWW0118936009140000000000..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500 resize-none"
                  />
                  <p className="text-[10px] text-slate-500">
                    Sistem secara lokal menyuntikkan nominal (Tag 54) dan menghitung ulang CRC16 secara internal.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300">Merchant ID (Opsional)</label>
                    <input
                      type="text"
                      value={formData.gopay.merchant_id}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          gopay: { ...formData.gopay, merchant_id: e.target.value },
                        })
                      }
                      placeholder="G-XXXXXX"
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300">GoBiz Bearer Token (Opsional)</label>
                    <input
                      type="password"
                      value={formData.gopay.gobiz_token}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          gopay: { ...formData.gopay, gobiz_token: e.target.value },
                        })
                      }
                      placeholder="Bearer token resmi GoBiz"
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-slate-300 leading-relaxed">
                  <span className="font-semibold text-emerald-400">Arsitektur Direct Merchant: </span>
                  Sistem memproses string QRIS statis menjadi dinamis secara in-memory sesuai standar EMVCo dan melakukan verifikasi mutasi langsung ke server merchant resmi.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: WEBHOOK DISPATCHER ───────────────────────────────────── */}
        {activeTab === "webhook" && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
            <div className="border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Webhook className="w-4 h-4 text-emerald-400" />
                Integrasi Webhook Klien (Bot WhatsApp & Web Toko)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Setiap kali ada pembayaran ShopeePay atau GoPay yang lunas, Gateway Hub ini akan menembak notifikasi HTTP POST ke URL di bawah.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Client Webhook Callback URL</span>
                  <span className="text-[10px] text-slate-500 font-mono">POST</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={formData.webhook.url}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        webhook: { ...formData.webhook, url: e.target.value },
                      })
                    }
                    placeholder="http://127.0.0.1:5000/api/webhook/shopeepay"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500 pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy(formData.webhook.url, "webhookUrl")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {copiedKey === "webhookUrl" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Default untuk Bot WA: <code className="text-slate-400 font-mono">http://127.0.0.1:5000/api/webhook/shopeepay</code> (atau domain publik jika VPS terpisah).
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Webhook Secret (HMAC SHA-256)</span>
                  <span className="text-[10px] text-slate-500">Header: x-callback-signature</span>
                </label>
                <div className="relative">
                  <input
                    type={showWebhookSecret ? "text" : "password"}
                    value={formData.webhook.secret}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        webhook: { ...formData.webhook, secret: e.target.value },
                      })
                    }
                    placeholder="revd_secret_2026"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500 pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowWebhookSecret(!showWebhookSecret)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showWebhookSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Digunakan bot untuk memvalidasi bahwa payload benar-benar berasal dari gateway internal Anda.
                </p>
              </div>
            </div>

            {/* Interactive Webhook Ping Tester */}
            <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Send className="w-3.5 h-3.5 text-sky-400" />
                    Simulasi & Uji Coba Webhook (Live Ping)
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Kirim payload simulasi <code className="text-slate-300 font-mono">payment.test</code> ke endpoint di atas untuk memastikan aplikasi klien merespons <code className="text-emerald-400 font-mono">HTTP 200</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTestWebhook}
                  disabled={testingWebhook}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-slate-950 transition-all flex items-center gap-1.5 self-start sm:self-auto shrink-0 shadow-sm"
                >
                  <Activity className={`w-3.5 h-3.5 ${testingWebhook ? "animate-spin" : ""}`} />
                  {testingWebhook ? "Mengirim Ping..." : "Kirim Test Webhook"}
                </button>
              </div>

              {webhookTestResult && (
                <div
                  className={`p-3 rounded-xl border text-xs space-y-1.5 animate-fade-in ${
                    webhookTestResult.ok
                      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300"
                      : "bg-rose-500/10 border-rose-500/20 text-rose-300"
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span className="flex items-center gap-1.5">
                      {webhookTestResult.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                      )}
                      {webhookTestResult.message}
                    </span>
                    {webhookTestResult.latencyMs !== undefined && (
                      <span className="font-mono text-[10px] text-slate-400">
                        {webhookTestResult.latencyMs}ms
                      </span>
                    )}
                  </div>
                  {webhookTestResult.responseBody && (
                    <div className="font-mono text-[11px] bg-slate-950 p-2 rounded-lg border border-slate-800/80 text-slate-300 max-h-24 overflow-y-auto select-all">
                      {webhookTestResult.responseBody}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── TAB: APPEARANCE & BRANDING (NEW) ─────────────────────────── */}
        {activeTab === "appearance" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Form Fields (7 Cols) */}
            <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
              <div className="border-b border-slate-800 pb-3">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-1.5">
                  <Sparkles className="w-3 h-3" />
                  Kustomisasi Antarmuka Web
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Palette className="w-4 h-4 text-emerald-400" />
                  Identitas Brand & Visual Portal
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Sesuaikan nama web, logo, favicon, dan teks footer yang tampil di dashboard admin dan form login.
                </p>
              </div>

              <div className="space-y-4">
                {/* App Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                    <span>Nama Website / Portal</span>
                    <span className="text-[10px] text-slate-500 font-mono">app_name</span>
                  </label>
                  <input
                    type="text"
                    value={formData.branding.app_name}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        branding: { ...formData.branding, app_name: e.target.value },
                      })
                    }
                    placeholder="REVD PAYMENT"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-medium text-white focus:outline-hidden focus:border-emerald-500"
                  />
                  <p className="text-[11px] text-slate-500">
                    Nama portal utama yang muncul pada header navigasi, title bar tab browser, dan kartu branding.
                  </p>
                </div>

                {/* App Tagline */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                    <span>Tagline / Sub-judul Deskripsi</span>
                    <span className="text-[10px] text-slate-500 font-mono">app_tagline</span>
                  </label>
                  <input
                    type="text"
                    value={formData.branding.app_tagline}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        branding: { ...formData.branding, app_tagline: e.target.value },
                      })
                    }
                    placeholder="Central Payment Gateway Hub"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-medium text-white focus:outline-hidden focus:border-emerald-500"
                  />
                  <p className="text-[11px] text-slate-500">
                    Teks kecil pelengkap di bawah nama portal pada sidebar dan form login admin.
                  </p>
                </div>

                {/* App Logo */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300">Logo Portal Web</label>
                    <span className="text-[10px] text-slate-500 font-mono">PNG / SVG / JPG / WebP (Maks 4MB)</span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    {/* Preview Thumbnail */}
                    <div className="w-12 h-12 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                      {formData.branding.app_logo_url ? (
                        <img
                          src={formData.branding.app_logo_url}
                          alt="Preview Logo"
                          className="w-full h-full object-contain p-1"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center font-black text-white text-xs shadow-xs">
                          PG
                        </div>
                      )}
                    </div>

                    {/* URL Input & Upload Action */}
                    <div className="flex-1 flex gap-2">
                      <input
                        type="text"
                        value={formData.branding.app_logo_url}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            branding: { ...formData.branding, app_logo_url: e.target.value },
                          })
                        }
                        placeholder="Pilih file atau masukkan URL gambar..."
                        className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500"
                      />
                      <input
                        type="file"
                        ref={logoInputRef}
                        onChange={(e) => handleFileUpload(e, "logo")}
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        disabled={uploadingLogo}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-semibold transition-all flex items-center gap-1.5 shrink-0 shadow-sm shadow-emerald-500/10 disabled:opacity-50"
                      >
                        <Upload className={`w-3.5 h-3.5 ${uploadingLogo ? "animate-bounce" : ""}`} />
                        <span>{uploadingLogo ? "Mengunggah..." : "Upload Logo"}</span>
                      </button>
                      {formData.branding.app_logo_url && (
                        <button
                          type="button"
                          onClick={() =>
                            setFormData({
                              ...formData,
                              branding: { ...formData.branding, app_logo_url: "" },
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-400 hover:text-white shrink-0"
                          title="Hapus logo dan pakai default monogram"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Gambar logo yang tampil pada sidebar navigasi, header mobile, dan form login admin.
                  </p>
                </div>

                {/* App Favicon */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300">Favicon Tab Browser</label>
                    <span className="text-[10px] text-slate-500 font-mono">.ico / .png / .svg / .webp (Maks 4MB)</span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    {/* Preview Thumbnail */}
                    <div className="w-12 h-12 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                      {formData.branding.app_favicon_url ? (
                        <img
                          src={formData.branding.app_favicon_url}
                          alt="Preview Favicon"
                          className="w-6 h-6 object-contain"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                      ) : (
                        <Globe className="w-5 h-5 text-slate-500" />
                      )}
                    </div>

                    {/* URL Input & Upload Action */}
                    <div className="flex-1 flex gap-2">
                      <input
                        type="text"
                        value={formData.branding.app_favicon_url}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            branding: { ...formData.branding, app_favicon_url: e.target.value },
                          })
                        }
                        placeholder="Pilih file atau masukkan URL favicon..."
                        className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500"
                      />
                      <input
                        type="file"
                        ref={faviconInputRef}
                        onChange={(e) => handleFileUpload(e, "favicon")}
                        accept="image/x-icon,image/vnd.microsoft.icon,image/png,image/svg+xml,image/webp"
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => faviconInputRef.current?.click()}
                        disabled={uploadingFavicon}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-semibold transition-all flex items-center gap-1.5 shrink-0 shadow-sm shadow-emerald-500/10 disabled:opacity-50"
                      >
                        <Upload className={`w-3.5 h-3.5 ${uploadingFavicon ? "animate-bounce" : ""}`} />
                        <span>{uploadingFavicon ? "Mengunggah..." : "Upload Favicon"}</span>
                      </button>
                      {formData.branding.app_favicon_url && (
                        <button
                          type="button"
                          onClick={() =>
                            setFormData({
                              ...formData,
                              branding: { ...formData.branding, app_favicon_url: "" },
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-400 hover:text-white shrink-0"
                          title="Hapus favicon"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Ikon tab browser (favicon). Setelah diunggah dan disimpan, ikon tab browser langsung diperbarui seketika.
                  </p>
                </div>

                {/* Footer Text */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                    <span>Teks Hak Cipta / Footer</span>
                    <span className="text-[10px] text-slate-500 font-mono">app_footer_text</span>
                  </label>
                  <input
                    type="text"
                    value={formData.branding.app_footer_text}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        branding: { ...formData.branding, app_footer_text: e.target.value },
                      })
                    }
                    placeholder="© 2026 REVD PAYMENT. All rights reserved."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-medium text-white focus:outline-hidden focus:border-emerald-500"
                  />
                  <p className="text-[11px] text-slate-500">
                    Teks footer di bagian bawah navigasi sidebar admin dan kartu login.
                  </p>
                </div>

                {/* CS Telegram Floating Button Settings */}
                <div className="pt-3 border-t border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <span className="text-xs font-semibold text-slate-300 block">Tombol Bantuan Telegram (Floating CS)</span>
                      <p className="text-[11px] text-slate-500">
                        Kontrol aktifkan atau nonaktifkan tombol bantuan chat melayang pada portal tenant & landing page.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.branding.cs_telegram_enabled}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            branding: { ...formData.branding, cs_telegram_enabled: e.target.checked },
                          })
                        }
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                    </label>
                  </div>

                  {formData.branding.cs_telegram_enabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-400">Username Telegram CS</label>
                        <input
                          type="text"
                          value={formData.branding.cs_telegram_username}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              branding: { ...formData.branding, cs_telegram_username: e.target.value },
                            })
                          }
                          placeholder="ValltzID"
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-medium text-white focus:outline-hidden focus:border-emerald-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-400">Label Teks Tombol</label>
                        <input
                          type="text"
                          value={formData.branding.cs_telegram_label}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              branding: { ...formData.branding, cs_telegram_label: e.target.value },
                            })
                          }
                          placeholder="Bantuan (@ValltzID)"
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-medium text-white focus:outline-hidden focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Live Interactive Preview (5 Cols) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-sm">
                <div className="border-b border-slate-800 pb-2.5 flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                    Live Visual Preview
                  </h4>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
                    Realtime Mockup
                  </span>
                </div>

                {/* 1. Browser Tab Mockup */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    1. Tampilan Tab Browser:
                  </span>
                  <div className="bg-slate-950 rounded-xl p-2.5 border border-slate-800 flex items-center gap-2 max-w-full overflow-hidden">
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-750 text-xs text-slate-200 min-w-0 max-w-full">
                      {formData.branding.app_favicon_url ? (
                        <img
                          src={formData.branding.app_favicon_url}
                          alt="fav"
                          className="w-3.5 h-3.5 rounded-xs object-contain shrink-0"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-xs bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-[9px] font-black text-emerald-400 shrink-0">
                          P
                        </div>
                      )}
                      <span className="truncate font-medium text-[11px]">
                        {formData.branding.app_name || "REVD PAYMENT"} — Dashboard
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Sidebar Header Mockup */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    2. Tampilan Header Sidebar:
                  </span>
                  <div className="bg-slate-900 rounded-xl p-3 border border-slate-800 flex items-center gap-3">
                    {formData.branding.app_logo_url ? (
                      <img
                        src={formData.branding.app_logo_url}
                        alt="Logo"
                        className="w-9 h-9 rounded-lg object-contain bg-slate-800 border border-slate-700 p-0.5 shrink-0"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center font-black text-white text-sm shadow-md shadow-emerald-500/20 border border-emerald-400/30 shrink-0">
                        PG
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-slate-100 text-xs tracking-tight block truncate">
                        {formData.branding.app_name || "REVD PAYMENT"}
                      </span>
                      <span className="text-[10px] text-emerald-400 font-mono font-medium flex items-center gap-1 truncate">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
                        <span className="truncate">{formData.branding.app_tagline || (typeof window !== "undefined" ? window.location.hostname : "Payment Gateway")}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3. Login Page Mockup */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    3. Tampilan Halaman Login:
                  </span>
                  <div className="bg-slate-950 rounded-xl p-4 border border-slate-800 text-center space-y-2">
                    {formData.branding.app_logo_url ? (
                      <img
                        src={formData.branding.app_logo_url}
                        alt="Logo"
                        className="w-10 h-10 mx-auto rounded-xl object-contain bg-slate-900 border border-slate-700 p-0.5 shadow-md shadow-emerald-500/10"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="w-10 h-10 mx-auto rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-white font-black text-sm flex items-center justify-center shadow-md shadow-emerald-500/20 border border-emerald-400/30">
                        PG
                      </div>
                    )}
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {formData.branding.app_name || "REVD Payment Gateway"}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {formData.branding.app_tagline || "Central Payment Gateway Hub"}
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-800 text-[9px] text-slate-500 truncate">
                      {formData.branding.app_footer_text || "© 2026 REVD PAYMENT. All rights reserved."}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 3: SECURITY & GENERAL CONFIG ───────────────────────────── */}
        {activeTab === "security" && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-sm">
            <div className="border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400" />
                Keamanan & Parameter Sistem
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Konfigurasi otentikasi admin, kunci API master, dan batas waktu kedaluwarsa QRIS dinamis.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Master API Key Gateway</span>
                  <span className="text-[10px] text-slate-500 font-mono">Header: x-api-key</span>
                </label>
                <div className="relative">
                  <input
                    type={showApiKey ? "text" : "password"}
                    value={formData.general.api_key}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        general: { ...formData.general, api_key: e.target.value },
                      })
                    }
                    placeholder="pg_live_revd_master"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500 pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Kunci utama yang digunakan klien/bot untuk membuat transaksi QRIS dinamis.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Password Login Administrator</span>
                  <span className="text-[10px] text-slate-500">Admin Secret</span>
                </label>
                <div className="relative">
                  <input
                    type={showAdminSecret ? "text" : "password"}
                    value={formData.general.admin_secret}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        general: { ...formData.general, admin_secret: e.target.value },
                      })
                    }
                    placeholder="Password login dashboard"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500 pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminSecret(!showAdminSecret)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showAdminSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Password untuk autentikasi masuk ke dashboard admin.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Masa Berlaku QRIS Dinamis (Menit)</span>
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={formData.general.qris_expiry_minutes}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      general: {
                        ...formData.general,
                        qris_expiry_minutes: parseInt(e.target.value, 10) || 15,
                      },
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500"
                />
                <p className="text-[11px] text-slate-500">
                  QRIS akan otomatis dibatalkan/kedaluwarsa setelah waktu ini jika belum dibayar pembeli.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Fallback Webhook Callback URL</span>
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                </label>
                <input
                  type="text"
                  value={formData.general.default_callback_url}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      general: { ...formData.general, default_callback_url: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-hidden focus:border-emerald-500"
                />
                <p className="text-[11px] text-slate-500">
                  Digunakan jika transaksi tidak mencantumkan callback_url spesifik saat dibuat.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Submit Bar */}
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Perubahan pengaturan langsung aktif secara instan tanpa perlu me-restart daemon server secara manual.</span>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-semibold transition-all flex items-center gap-2 shrink-0 shadow-lg shadow-emerald-500/20"
          >
            <Save className="w-4 h-4 stroke-[2.5]" />
            {saving ? "Menyimpan..." : "Simpan Semua Perubahan"}
          </button>
        </div>
      </form>
    </div>
  );
};
