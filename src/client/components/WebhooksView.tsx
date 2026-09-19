import React, { useState } from "react";
import {
  Webhook,
  CheckCircle2,
  XCircle,
  Code,
  RotateCw,
  AlertTriangle,
  Copy,
  Check,
  Send,
} from "lucide-react";

interface WebhooksViewProps {
  webhooks: any[];
  pagination: any;
  loading: boolean;
  onPageChange: (page: number) => void;
}

const apiFetch = async (url: string, options: RequestInit = {}) => {
  const token = localStorage.getItem("revd_admin_token");
  const headers = new Headers(options.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { ...options, headers });
};

export const WebhooksView: React.FC<WebhooksViewProps> = ({
  webhooks,
  pagination,
  loading,
  onPageChange,
}) => {
  const [selectedPayload, setSelectedPayload] = useState<any>(null);
  const [resendingId, setResendingId] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const getStatusBadge = (status: string) => {
    const s = String(status || "").toLowerCase();
    switch (s) {
      case "delivered":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Delivered
          </span>
        );
      case "success":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Success
          </span>
        );
      case "ignored":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/30">
            Ignored
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30">
            <XCircle className="w-3 h-3 mr-1" />
            Failed
          </span>
        );
    }
  };

  const getProviderBadge = (provider: string) => {
    const p = String(provider || "").toLowerCase();
    if (p.includes("shopee")) {
      return (
        <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/30">
          {provider}
        </span>
      );
    }
    if (p.includes("gopay")) {
      return (
        <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
          {provider}
        </span>
      );
    }
    return (
      <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
        {provider}
      </span>
    );
  };

  const handleResend = async (id: number) => {
    setResendingId(id);
    try {
      const res = await apiFetch(`/api/admin/webhooks/${id}/resend`, { method: "POST" });
      const json = await res.json();
      if (json.success) {
        alert("Berhasil: Webhook berhasil dikirim ulang ke client!");
        onPageChange(pagination?.page || 1);
        if (selectedPayload?.id === id) {
          setSelectedPayload((prev: any) => ({ ...prev, status: "delivered", clientNotified: true, errorMessage: null }));
        }
      } else {
        alert("Gagal kirim ulang: " + (json.error || json.message || "Unknown error"));
      }
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setResendingId(null);
    }
  };

  const handleCopyJson = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Header Info */}
      <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex items-center justify-between shadow-xs">
        <div>
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
            <Webhook className="w-4 h-4 text-emerald-500" />
            Riwayat Aktivitas Webhook
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Log penerimaan payload dari provider e-wallet & pengiriman callback ke bot/website toko.
          </p>
        </div>
      </div>

      {/* Desktop Table View */}
      <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl overflow-hidden hidden md:block shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Event ID</th>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Order ID</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Status Kirim</th>
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Memuat data webhook...
                  </td>
                </tr>
              ) : webhooks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Belum ada riwayat event webhook.
                  </td>
                </tr>
              ) : (
                webhooks.map((wh) => (
                  <tr key={wh.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                      #{wh.id}
                    </td>
                    <td className="py-3 px-4">{getProviderBadge(wh.provider)}</td>
                    <td className="py-3 px-4 font-mono text-slate-800 dark:text-slate-200">
                      {wh.orderId || "-"}
                    </td>
                    <td className="py-3 px-4">{getStatusBadge(wh.status)}</td>
                    <td className="py-3 px-4">
                      {wh.status === "delivered" || wh.clientNotified ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-[11px] flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Terkirim
                        </span>
                      ) : wh.status === "failed" ? (
                        <span className="text-rose-600 dark:text-rose-400 font-medium text-[11px] flex items-center gap-1">
                          <XCircle className="w-3 h-3" /> Gagal
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                      {new Date(wh.createdAt).toLocaleString("id-ID")}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {wh.status === "failed" && (
                        <button
                          onClick={() => handleResend(wh.id)}
                          disabled={resendingId === wh.id}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[11px] font-medium inline-flex items-center gap-1 active:scale-95 transition"
                          title="Kirim ulang webhook ke bot/toko"
                        >
                          <RotateCw className={`w-3 h-3 ${resendingId === wh.id ? "animate-spin" : ""}`} />
                          Kirim Ulang
                        </button>
                      )}
                      <button
                        onClick={() => setSelectedPayload(wh)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-medium inline-flex items-center gap-1 border border-slate-200 dark:border-slate-700 active:scale-95 transition"
                      >
                        <Code className="w-3 h-3" /> Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards View */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {loading ? (
          <div className="py-8 text-center text-slate-400">Memuat data webhook...</div>
        ) : webhooks.length === 0 ? (
          <div className="py-8 text-center text-slate-400 bg-white dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800">
            Belum ada event webhook.
          </div>
        ) : (
          webhooks.map((wh) => (
            <div
              key={wh.id}
              className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">#{wh.id}</span>
                {getStatusBadge(wh.status)}
              </div>
              <div className="flex items-center justify-between">
                {getProviderBadge(wh.provider)}
                <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {wh.orderId || "-"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  {wh.status === "delivered" || wh.clientNotified ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Terkirim
                    </span>
                  ) : wh.status === "failed" ? (
                    <span className="text-rose-600 dark:text-rose-400 font-medium flex items-center gap-1">
                      <XCircle className="w-3 h-3" /> Gagal
                    </span>
                  ) : (
                    "-"
                  )}
                </span>
                <span className="font-mono">{new Date(wh.createdAt).toLocaleString("id-ID")}</span>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-end gap-2">
                {wh.status === "failed" && (
                  <button
                    onClick={() => handleResend(wh.id)}
                    disabled={resendingId === wh.id}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-medium inline-flex items-center gap-1 active:scale-95 transition"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${resendingId === wh.id ? "animate-spin" : ""}`} />
                    Kirim Ulang
                  </button>
                )}
                <button
                  onClick={() => setSelectedPayload(wh)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium inline-flex items-center gap-1 border border-slate-200 dark:border-slate-700 active:scale-95 transition"
                >
                  <Code className="w-3.5 h-3.5" /> Inspect
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination Footer */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-slate-500 dark:text-slate-400">
          <div>
            Total <span className="text-slate-900 dark:text-slate-200 font-semibold">{pagination.total}</span> event webhook
          </div>
          <div className="flex space-x-1">
            <button
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition"
            >
              Sebelumnya
            </button>
            <span className="px-3 py-1.5 font-mono text-slate-700 dark:text-slate-300 font-medium">
              {pagination.page} / {pagination.totalPages}
            </span>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition"
            >
              Selanjutnya
            </button>
          </div>
        </div>
      )}

      {/* Inspect & Detail Modal */}
      {selectedPayload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Webhook className="w-4 h-4 text-emerald-500" />
                  Detail Event #{selectedPayload.id}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Provider: <span className="font-semibold text-slate-700 dark:text-slate-300">{selectedPayload.provider}</span> | Status: {getStatusBadge(selectedPayload.status)}
                </p>
              </div>
              <button
                onClick={() => setSelectedPayload(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                ✕
              </button>
            </div>

            {/* Error message alert box if present */}
            {selectedPayload.errorMessage && (
              <div className="p-3.5 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl space-y-1">
                <div className="text-xs font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-500" />
                  Keterangan Error:
                </div>
                <div className="font-mono text-xs text-rose-800 dark:text-rose-300 break-all">
                  {selectedPayload.errorMessage}
                </div>
                <div className="pt-2">
                  <button
                    onClick={() => handleResend(selectedPayload.id)}
                    disabled={resendingId === selectedPayload.id}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition active:scale-95"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${resendingId === selectedPayload.id ? "animate-spin" : ""}`} />
                    Kirim Ulang Webhook Sekarang
                  </button>
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Raw JSON Payload:</span>
                <button
                  onClick={() => {
                    try {
                      handleCopyJson(JSON.stringify(JSON.parse(selectedPayload.rawPayload), null, 2));
                    } catch {
                      handleCopyJson(selectedPayload.rawPayload);
                    }
                  }}
                  className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  {copied ? "Tersalin" : "Salin JSON"}
                </button>
              </div>
              <pre className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto max-h-64">
                {(() => {
                  try {
                    return JSON.stringify(JSON.parse(selectedPayload.rawPayload), null, 2);
                  } catch {
                    return selectedPayload.rawPayload;
                  }
                })()}
              </pre>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setSelectedPayload(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
