import React, { useState, useEffect } from "react";
import {
  Server,
  Globe,
  Key,
  Copy,
  Check,
  Plus,
  Trash2,
  RefreshCw,
  ShieldCheck,
  Code2,
  Activity,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Laptop,
} from "lucide-react";
import { apiFetch } from "../lib/api";

interface ApiClient {
  id: string;
  name: string;
  apiKey: string;
  webhookUrl: string | null;
  isActive: boolean;
  createdAt: string;
}

interface TestResult {
  ok: boolean;
  message: string;
  statusCode?: number;
  latencyMs?: number;
}

export const RemoteServerView: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState<ApiClient[]>([]);
  const [masterKey, setMasterKey] = useState("pg_live_revd_master");
  const [serverUrl, setServerUrl] = useState(() =>
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://pg.revdstore.app"
  );
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  // New Client Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newName, setNewName] = useState("");
  const [newWebhook, setNewWebhook] = useState("");
  const [newCustomKey, setNewCustomKey] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [activeCodeTab, setActiveCodeTab] = useState<"wabot" | "nodejs" | "php" | "curl">("wabot");

  // Test Webhook per client
  const [testingClientId, setTestingClientId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});

  const fetchClients = async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/admin/clients");
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setClients(json.data.clients || []);
          if (json.data.masterKey) setMasterKey(json.data.masterKey);
          if (json.data.serverUrl) setServerUrl(json.data.serverUrl);
        }
      }
    } catch (err) {
      console.error("Failed to fetch client applications:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setErrorMsg("Nama aplikasi / server wajib diisi");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await apiFetch("/api/admin/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          webhookUrl: newWebhook.trim() || undefined,
          customApiKey: newCustomKey.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setShowAddModal(false);
        setNewName("");
        setNewWebhook("");
        setNewCustomKey("");
        fetchClients();
      } else {
        setErrorMsg(json.error || "Gagal menambahkan client");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (client: ApiClient) => {
    try {
      const res = await apiFetch(`/api/admin/clients/${client.id}/toggle`, { method: "POST" });
      if (res.ok) {
        setClients(prev =>
          prev.map(c => (c.id === client.id ? { ...c, isActive: !c.isActive } : c))
        );
      }
    } catch (err) {
      console.error("Toggle client error:", err);
    }
  };

  const handleDeleteClient = async (client: ApiClient) => {
    if (!confirm(`Yakin ingin menghapus koneksi client "${client.name}"? Kunci API ini tidak akan dapat digunakan lagi.`)) return;
    try {
      const res = await apiFetch(`/api/admin/clients/${client.id}`, { method: "DELETE" });
      if (res.ok) {
        setClients(prev => prev.filter(c => c.id !== client.id));
      }
    } catch (err) {
      console.error("Delete client error:", err);
    }
  };

  const handleTestClientWebhook = async (client: ApiClient) => {
    if (!client.webhookUrl) {
      alert("Aplikasi ini belum memiliki Webhook Callback URL terdaftar.");
      return;
    }
    setTestingClientId(client.id);
    try {
      const res = await apiFetch("/api/admin/webhooks/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: client.webhookUrl,
          apiKey: client.apiKey,
          provider: "shopeepay",
        }),
      });

      const json = await res.json();
      const statusCode = json.data?.statusCode ?? json.statusCode ?? json.status_code;
      const latencyMs = json.data?.latencyMs ?? json.latencyMs ?? json.latency_ms ?? 0;
      const isOk = Boolean(json.success && (statusCode === undefined || (statusCode >= 200 && statusCode < 300)));

      let message = "";
      if (statusCode !== undefined && statusCode !== null) {
        message = isOk
          ? `Respons HTTP ${statusCode} (${latencyMs}ms)`
          : `HTTP ${statusCode} (${latencyMs}ms) - ${json.error || json.message || "Gagal"}`;
      } else {
        message = json.error || json.message || (isOk ? `Berhasil (${latencyMs}ms)` : "Timeout / unreachable");
      }

      setTestResults(prev => ({
        ...prev,
        [client.id]: {
          ok: isOk,
          message,
          statusCode,
          latencyMs,
        },
      }));
    } catch (err: any) {
      setTestResults(prev => ({
        ...prev,
        [client.id]: {
          ok: false,
          message: `Koneksi gagal: ${err?.message || "Network error"}`,
        },
      }));
    } finally {
      setTestingClientId(null);
    }
  };

  const activeClientsCount = clients.filter(c => c.isActive).length;

  return (
    <div className="space-y-6 pb-12 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-500/10 via-slate-500/5 to-transparent dark:from-emerald-950/40 dark:via-slate-900 dark:to-slate-900 border border-emerald-500/20 rounded-2xl p-6 relative overflow-hidden shadow-xs">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 mb-1">
              <Laptop className="w-3.5 h-3.5" />
              Client & Multi-Server Architecture
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              Koneksi Client & Multi-Server
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              Manajemen API Key dan integrasi aplikasi klien (bot WhatsApp <span className="text-slate-800 dark:text-slate-200 font-mono font-medium">revdwabot</span>, toko online, server terpisah) ke REVD Payment Gateway.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={fetchClients}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60 shadow-xs transition-all flex items-center gap-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Segarkan
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-600 text-slate-950 transition-all flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              Tambah Client
            </button>
          </div>
        </div>
      </div>

      {/* Info Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Gateway Base URL</span>
            <Globe className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
          </div>
          <div className="font-mono text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <span className="truncate">{serverUrl}</span>
            <button
              onClick={() => handleCopy(serverUrl, "serverUrl")}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
              title="Salin URL"
            >
              {copiedKeyId === "serverUrl" ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400/90 flex items-center gap-1 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
            HTTPS Terproteksi SSL
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Master API Key</span>
            <Key className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
          </div>
          <div className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <span className="truncate">{masterKey}</span>
            <button
              onClick={() => handleCopy(masterKey, "masterKey")}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
              title="Salin API Key"
            >
              {copiedKeyId === "masterKey" ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Akses Penuh Seluruh Endpoint
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Signature Header</span>
            <ShieldCheck className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
          </div>
          <div className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">
            x-callback-signature
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            HMAC-SHA256 Payload Hash
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Client Terdaftar</span>
            <Server className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />
          </div>
          <div className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">
            {clients.length} Terdaftar ({activeClientsCount} Aktif)
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Multi-Tenant API Keys
          </div>
        </div>
      </div>

      {/* Clients Table */}
      <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
              Daftar Aplikasi Client & API Keys ({clients.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Kunci akses khusus untuk tiap aplikasi atau server terpisah.
            </p>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-medium flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Client
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" />
            Memuat daftar aplikasi client...
          </div>
        ) : clients.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm text-slate-600 dark:text-slate-400 font-medium">Belum ada aplikasi client terdaftar.</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Secara bawaan aplikasi client dapat menggunakan <b>Master API Key</b>. Daftarkan client di sini jika ingin API Key khusus per server.
            </p>
            <button
              onClick={() => setShowAddModal(true)}
              className="mt-2 px-3.5 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Daftarkan Client Pertama
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 font-semibold">
                <tr>
                  <th className="py-3 px-4">Nama Aplikasi / Client</th>
                  <th className="py-3 px-4">API Key</th>
                  <th className="py-3 px-4">Target Webhook Callback & Tes Ping</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {clients.map(client => {
                  const currentTest = testResults[client.id];
                  return (
                    <tr key={client.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/20 transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{client.name}</div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">{client.id}</div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-center gap-1.5 font-mono">
                          <span className="text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/60 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700/50 text-xs">
                            {client.apiKey.slice(0, 10)}...{client.apiKey.slice(-4)}
                          </span>
                          <button
                            onClick={() => handleCopy(client.apiKey, client.id)}
                            className="p-1 hover:text-slate-900 dark:hover:text-white text-slate-400 rounded transition-colors"
                            title="Salin API Key Lengkap"
                          >
                            {copiedKeyId === client.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top max-w-sm">
                        {client.webhookUrl ? (
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-slate-700 dark:text-slate-300 text-xs truncate bg-slate-50 dark:bg-slate-800/40 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800 max-w-xs" title={client.webhookUrl}>
                                {client.webhookUrl}
                              </span>
                              <button
                                onClick={() => handleTestClientWebhook(client)}
                                disabled={testingClientId === client.id}
                                className="text-[11px] px-2.5 py-0.5 rounded-md font-medium bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/20 whitespace-nowrap transition-colors flex items-center gap-1 shrink-0 disabled:opacity-50"
                                title="Kirim payload webhook test"
                              >
                                {testingClientId === client.id ? (
                                  <>
                                    <RefreshCw className="w-3 h-3 animate-spin" />
                                    <span>Testing...</span>
                                  </>
                                ) : (
                                  <>
                                    <Activity className="w-3 h-3" />
                                    <span>Tes Ping</span>
                                  </>
                                )}
                              </button>
                            </div>
                            {currentTest && (
                              <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium font-sans ${
                                currentTest.ok
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                  : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                              }`}>
                                {currentTest.ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                                <span>{currentTest.message}</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 italic text-xs">Belum diatur (Gunakan Global)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <button
                          onClick={() => handleToggleActive(client)}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                            client.isActive
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${client.isActive ? "bg-emerald-500 dark:bg-emerald-400" : "bg-slate-400"}`} />
                          {client.isActive ? "Aktif" : "Nonaktif"}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right">
                        <button
                          onClick={() => handleDeleteClient(client)}
                          className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors"
                          title="Hapus Client"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Integration Guide / Code Snippets */}
      <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Code2 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
              Panduan Integrasi Client di Server Terpisah
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Contoh konfigurasi dan pemanggilan API dari aplikasi klien Anda di server lain.
            </p>
          </div>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60">
            <button
              onClick={() => setActiveCodeTab("wabot")}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                activeCodeTab === "wabot" ? "bg-emerald-500 text-slate-950 font-bold shadow-xs" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Bot WA (revdwabot)
            </button>
            <button
              onClick={() => setActiveCodeTab("nodejs")}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                activeCodeTab === "nodejs" ? "bg-emerald-500 text-slate-950 font-bold shadow-xs" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Node.js / Express
            </button>
            <button
              onClick={() => setActiveCodeTab("php")}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                activeCodeTab === "php" ? "bg-emerald-500 text-slate-950 font-bold shadow-xs" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              PHP / Laravel
            </button>
            <button
              onClick={() => setActiveCodeTab("curl")}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                activeCodeTab === "curl" ? "bg-emerald-500 text-slate-950 font-bold shadow-xs" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              cURL (Terminal)
            </button>
          </div>
        </div>

        {activeCodeTab === "wabot" && (
          <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
            <p>
              Jika bot WhatsApp (<span className="text-slate-900 dark:text-white font-semibold">revdwabot</span>) berjalan di server/VPS lain:
            </p>
            <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed text-slate-600 dark:text-slate-300">
              <li>Buka Web Admin Bot WhatsApp Anda (misal: <code className="text-emerald-600 dark:text-emerald-400 bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded font-mono">https://revdstore.app/admin</code>).</li>
              <li>Masuk ke menu <b>Pengaturan</b> &rarr; Bagian <b>Metode Pembayaran QRIS</b>.</li>
              <li>Pilih <b>REVD Gateway (Internal)</b> lalu pilih opsi <b>Server Terpisah (Remote Domain)</b>.</li>
              <li>
                Masukkan <b>Payment Hub URL</b>: <code className="text-emerald-600 dark:text-emerald-400 font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">{serverUrl}</code>
              </li>
              <li>
                Masukkan <b>Hub API Key</b>: <code className="text-emerald-600 dark:text-emerald-400 font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">{masterKey}</code> (atau API Key client yang dibuat di atas).
              </li>
              <li>Klik tombol <b>Tes Koneksi ke Hub</b> di admin bot untuk mengonfirmasi keterhubungan.</li>
              <li>
                Di dashboard Payment Gateway ini, pastikan <b>Target Webhook Callback</b> pada client terdaftar diisi alamat webhook bot: <code className="text-emerald-600 dark:text-emerald-400 font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">https://revdstore.app/api/webhook/shopeepay</code>.
              </li>
            </ol>
          </div>
        )}

        {activeCodeTab === "nodejs" && (
          <div className="relative">
            <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`// Contoh generate QRIS dinamis dari Server Klien (Node.js/TypeScript)
import fetch from "node-fetch";

async function createPayment(orderId, amount) {
  const response = await fetch("${serverUrl}/api/v1/payments/create-qris", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": "${masterKey}"
    },
    body: JSON.stringify({
      order_id: orderId,
      amount: amount,
      provider: "auto", // "shopeepay" | "gopay" | "auto"
      callback_url: "https://your-store.com/api/webhook/payment"
    })
  });

  const result = await response.json();
  if (result.success) {
    console.log("String QRIS Dinamis:", result.data.qris_string);
    console.log("URL Gambar QR:", result.data.qr_url);
    return result.data;
  } else {
    throw new Error(result.error);
  }
}`}
            </pre>
            <button
              onClick={() => handleCopy(`// Node.js code\nconst response = await fetch("${serverUrl}/api/v1/payments/create-qris", {\n  method: "POST",\n  headers: { "Content-Type": "application/json", "x-api-key": "${masterKey}" },\n  body: JSON.stringify({ order_id: "ORD-123", amount: 15000, provider: "auto" })\n});`, "codeNode")}
              className="absolute top-3 right-3 p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs flex items-center gap-1 border border-slate-700 shadow-xs"
            >
              {copiedKeyId === "codeNode" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copiedKeyId === "codeNode" ? "Tersalin" : "Salin"}
            </button>
          </div>
        )}

        {activeCodeTab === "php" && (
          <div className="relative">
            <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`<?php
// PHP cURL snippet untuk generate QRIS dari server web toko
$curl = curl_init();

$payload = json_encode([
    'order_id'     => 'ORDER-' . time(),
    'amount'       => 25000,
    'provider'     => 'auto',
    'callback_url' => 'https://toko-anda.com/webhook/payment'
]);

curl_setopt_array($curl, [
    CURLOPT_URL => '${serverUrl}/api/v1/payments/create-qris',
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $payload,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'x-api-key: ${masterKey}'
    ],
]);

$response = curl_exec($curl);
curl_close($curl);

$data = json_decode($response, true);
if ($data['success']) {
    $qrisString = $data['data']['qris_string'];
    $qrImage    = $data['data']['qr_url'];
}
?>`}
            </pre>
            <button
              onClick={() => handleCopy(`// PHP Code snippet\n$curl = curl_init();\ncurl_setopt($curl, CURLOPT_URL, '${serverUrl}/api/v1/payments/create-qris');\ncurl_setopt($curl, CURLOPT_HTTPHEADER, ['Content-Type: application/json', 'x-api-key: ${masterKey}']);`, "codePhp")}
              className="absolute top-3 right-3 p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs flex items-center gap-1 border border-slate-700 shadow-xs"
            >
              {copiedKeyId === "codePhp" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copiedKeyId === "codePhp" ? "Tersalin" : "Salin"}
            </button>
          </div>
        )}

        {activeCodeTab === "curl" && (
          <div className="relative">
            <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
{`# 1. Tes Koneksi Health
curl -s ${serverUrl}/health

# 2. Buat Pembayaran QRIS Dinamis dari Terminal Server Lain
curl -X POST ${serverUrl}/api/v1/payments/create-qris \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${masterKey}" \\
  -d '{
    "order_id": "TEST-REMOTE-001",
    "amount": 10000,
    "provider": "auto",
    "customer_name": "Pelanggan Client"
  }'

# 3. Cek Status Pembayaran
curl -X POST ${serverUrl}/api/v1/payments/check \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${masterKey}" \\
  -d '{"order_id": "TEST-REMOTE-001"}'`}
            </pre>
            <button
              onClick={() => handleCopy(`curl -X POST ${serverUrl}/api/v1/payments/create-qris -H "Content-Type: application/json" -H "x-api-key: ${masterKey}" -d '{"order_id": "TEST-001", "amount": 10000}'`, "codeCurl")}
              className="absolute top-3 right-3 p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs flex items-center gap-1 border border-slate-700 shadow-xs"
            >
              {copiedKeyId === "codeCurl" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copiedKeyId === "codeCurl" ? "Tersalin" : "Salin"}
            </button>
          </div>
        )}
      </div>

      {/* Modal Add Client */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                Daftarkan Client / Server Baru
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white text-sm p-1"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Buat API Key khusus untuk server atau aplikasi klien Anda (contoh: Bot WhatsApp, Website Toko, dll).
            </p>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleAddClient} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Nama Aplikasi / Client *</label>
                <input
                  type="text"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  placeholder="Contoh: VPS Bot WhatsApp Singapore"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-emerald-500 font-sans"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Target Webhook Callback URL (Opsional)
                </label>
                <input
                  type="url"
                  value={newWebhook}
                  onChange={e => setNewWebhook(e.target.value)}
                  placeholder="https://revdstore.app/api/webhook/shopeepay"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white font-mono focus:outline-hidden focus:border-emerald-500"
                />
                <p className="text-[10px] text-slate-500">
                  Endpoint di server klien yang akan menerima notifikasi otomatis saat pembayaran lunas.
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Custom API Key (Opsional)
                </label>
                <input
                  type="text"
                  value={newCustomKey}
                  onChange={e => setNewCustomKey(e.target.value)}
                  placeholder="Biarkan kosong untuk auto-generate (pg_live_...)"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white font-mono focus:outline-hidden focus:border-emerald-500"
                />
                <p className="text-[10px] text-slate-500">
                  Kunci akses rahasia yang dimasukkan ke config aplikasi klien.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-600 text-slate-950 flex items-center gap-1.5 shadow-sm shadow-emerald-500/20 disabled:opacity-50"
                >
                  {submitting ? "Menyimpan..." : "Daftarkan Client"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
