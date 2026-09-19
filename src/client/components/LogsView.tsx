import React, { useState, useEffect } from "react";
import {
  TerminalSquare,
  RefreshCw,
  Search,
  Filter,
  Trash2,
  AlertCircle,
  AlertTriangle,
  Info,
  Code,
  X,
} from "lucide-react";
import { apiFetch } from "../lib/api";

export const LogsView: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [pagination, setPagination] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [level, setLevel] = useState("all");
  const [source, setSource] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Selected Log Modal
  const [selectedLog, setSelectedLog] = useState<any>(null);

  const fetchLogs = async (currentPage = page, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        level,
        source,
        search,
      });

      const res = await apiFetch(`/api/admin/logs?${params.toString()}`);
      const json = await res.json();
      if (json.success && json.data) {
        setLogs(json.data.logs);
        setPagination(json.data.pagination);
      }
    } catch {}
    if (!silent) setLoading(false);
  };

  useEffect(() => {
    fetchLogs(page);
  }, [level, source, page]);

  // Auto-refresh live logs every 5s when tab is active
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchLogs(page, true);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [level, source, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchLogs(1);
  };

  const handleClearLogs = async () => {
    if (!window.confirm("Hapus semua log error dan aktivitas sistem?")) return;
    try {
      const res = await apiFetch("/api/admin/logs/clear", {
        method: "POST",
      });
      const json = await res.json();
      if (json.success) {
        fetchLogs(1);
      }
    } catch {}
  };

  const getLevelBadge = (lvl: string) => {
    switch (lvl) {
      case "ERROR":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30">
            <AlertCircle className="w-3 h-3" /> ERROR
          </span>
        );
      case "WARN":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
            <AlertTriangle className="w-3 h-3" /> WARN
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-400 border border-blue-500/30">
            <Info className="w-3 h-3" /> INFO
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          <TerminalSquare className="w-5 h-5 text-emerald-400" />
          <div>
            <h2 className="text-sm font-bold text-slate-100">System & Error Logs</h2>
            <p className="text-[11px] text-slate-400">Monitoring error transaksi, gateway, dan autentikasi.</p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={() => {
              setRefreshing(true);
              fetchLogs().finally(() => setRefreshing(false));
            }}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 border border-slate-700 flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-emerald-400" : ""}`} />
            <span>Segarkan</span>
          </button>
          <button
            onClick={handleClearLogs}
            className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-400 border border-rose-500/30 flex items-center gap-1.5 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Bersihkan</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 flex flex-col sm:flex-row gap-3 items-center justify-between shadow-xs"
      >
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="Cari pesan error, IP, source..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <select
            value={level}
            onChange={(e) => {
              setLevel(e.target.value);
              setPage(1);
            }}
            className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-300 py-2 px-3 rounded-xl focus:outline-none shadow-xs"
          >
            <option value="all">Semua Level</option>
            <option value="ERROR">ERROR Saja</option>
            <option value="WARN">WARN Saja</option>
            <option value="INFO">INFO Saja</option>
          </select>

          <select
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPage(1);
            }}
            className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-300 py-2 px-3 rounded-xl focus:outline-none shadow-xs"
          >
            <option value="all">Semua Source</option>
            <option value="shopeepay">ShopeePay</option>
            <option value="gopay">GoPay</option>
            <option value="api">API Endpoint</option>
            <option value="webhook">Webhook Inbound</option>
            <option value="auth">Autentikasi</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      </form>

      {/* Table */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl overflow-hidden hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Waktu (WIB)</th>
                <th className="py-3 px-4">Level</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Pesan Log</th>
                <th className="py-3 px-4">IP</th>
                <th className="py-3 px-4 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-sans">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-500" />
                    Memuat data log sistem...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    Tidak ada log yang tercatat untuk filter ini.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/40 transition">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </td>
                    <td className="py-2.5 px-4">{getLevelBadge(log.level)}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px] uppercase text-slate-300 font-bold">
                      {log.source}
                    </td>
                    <td className="py-2.5 px-4 text-slate-200 max-w-md truncate">{log.message}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">
                      {log.ipAddress || "-"}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {log.details ? (
                        <button
                          onClick={() => setSelectedLog(log)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium inline-flex items-center gap-1 border border-slate-700"
                        >
                          <Code className="w-3 h-3" /> Inspect
                        </button>
                      ) : (
                        <span className="text-slate-600 text-[11px]">-</span>
                      )}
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
          <div className="py-8 text-center text-slate-500">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-500" />
            Memuat data log sistem...
          </div>
        ) : logs.length === 0 ? (
          <div className="py-8 text-center text-slate-500 bg-slate-900/60 rounded-xl border border-slate-800">
            Tidak ada log yang tercatat untuk filter ini.
          </div>
        ) : (
          logs.map((log) => (
            <div
              key={log.id}
              className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-slate-400">
                  {new Date(log.createdAt).toLocaleString("id-ID", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
                {getLevelBadge(log.level)}
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono uppercase text-slate-300 font-bold">{log.source}</span>
                {log.ipAddress && <span className="font-mono text-slate-500">{log.ipAddress}</span>}
              </div>
              <p className="text-xs text-slate-200 line-clamp-2">{log.message}</p>
              {log.details && (
                <div className="pt-2 border-t border-slate-800/60">
                  <button
                    onClick={() => setSelectedLog(log)}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium inline-flex items-center gap-1 border border-slate-700"
                  >
                    <Code className="w-3 h-3" /> Inspect
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-400 pt-2">
          <div>
            Total <strong className="text-slate-200">{pagination.total}</strong> log
          </div>
          <div className="flex gap-1">
            <button
              disabled={pagination.page <= 1}
              onClick={() => setPage(pagination.page - 1)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-50"
            >
              Sebelumnya
            </button>
            <span className="px-3 py-1.5 font-mono text-slate-300">
              {pagination.page} / {pagination.totalPages}
            </span>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage(pagination.page + 1)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-50"
            >
              Selanjutnya
            </button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                {getLevelBadge(selectedLog.level)}
                <span className="text-xs font-bold uppercase text-slate-300 font-mono">
                  [{selectedLog.source}]
                </span>
                <span className="text-xs text-slate-400">
                  {new Date(selectedLog.createdAt).toLocaleString("id-ID")}
                </span>
              </div>
              <button onClick={() => setSelectedLog(null)} className="text-slate-400 hover:text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <p className="text-xs font-bold text-slate-200 mb-1">Pesan:</p>
              <p className="text-xs text-slate-300 p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                {selectedLog.message}
              </p>
            </div>

            {selectedLog.details && (
              <div>
                <p className="text-xs font-bold text-slate-200 mb-1">Detail Trace / Metadata:</p>
                <pre className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-72">
                  {selectedLog.details}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
