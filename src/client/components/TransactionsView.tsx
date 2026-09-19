import React from "react";
import { Search, Filter, RefreshCw, CheckCircle2, Clock, XCircle, ChevronRight, Eye } from "lucide-react";

interface TransactionsViewProps {
  transactions: any[];
  pagination: any;
  loading: boolean;
  filters: {
    search: string;
    provider: string;
    status: string;
    page: number;
  };
  setFilters: React.Dispatch<React.SetStateAction<any>>;
  onSelectTx: (tx: any) => void;
  onCheckStatus: (id: number) => Promise<void>;
  checkingId: number | null;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  pagination,
  loading,
  filters,
  setFilters,
  onSelectTx,
  onCheckStatus,
  checkingId,
}) => {
  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(val);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "paid":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            LUNAS
          </span>
        );
      case "pending":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
            <Clock className="w-3 h-3 mr-1" />
            PENDING
          </span>
        );
      case "expired":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-500/10 text-slate-400 border border-slate-500/30">
            <XCircle className="w-3 h-3 mr-1" />
            KADALUARSA
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/30">
            <XCircle className="w-3 h-3 mr-1" />
            GAGAL
          </span>
        );
    }
  };

  const getProviderBadge = (provider: string) => {
    if (provider === "shopeepay") {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-orange-500/10 text-orange-400 border border-orange-500/30">
          ShopeePay
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
        GoPay
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Search & Filters Header */}
      <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-center justify-between shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="Cari ID Order, Pelanggan, Ref..."
            value={filters.search}
            onChange={(e) => setFilters((prev: any) => ({ ...prev, search: e.target.value, page: 1 }))}
            className="w-full pl-9 pr-4 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-emerald-500/60 transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          {/* Provider Filter */}
          <div className="flex bg-slate-100 dark:bg-slate-950/80 p-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
            <button
              onClick={() => setFilters((p: any) => ({ ...p, provider: "all", page: 1 }))}
              className={`px-2.5 py-1 rounded font-medium ${
                filters.provider === "all" ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs" : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              Semua
            </button>
            <button
              onClick={() => setFilters((p: any) => ({ ...p, provider: "shopeepay", page: 1 }))}
              className={`px-2.5 py-1 rounded font-medium ${
                filters.provider === "shopeepay" ? "bg-orange-500/20 text-orange-600 dark:text-orange-400" : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              ShopeePay
            </button>
            <button
              onClick={() => setFilters((p: any) => ({ ...p, provider: "gopay", page: 1 }))}
              className={`px-2.5 py-1 rounded font-medium ${
                filters.provider === "gopay" ? "bg-cyan-500/20 text-cyan-600 dark:text-cyan-400" : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              GoPay
            </button>
          </div>

          {/* Status Filter */}
          <select
            value={filters.status}
            onChange={(e) => setFilters((p: any) => ({ ...p, status: e.target.value, page: 1 }))}
            className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-300 py-2 px-3 rounded-lg focus:outline-none focus:border-emerald-500/60 shadow-xs"
          >
            <option value="all">Semua Status</option>
            <option value="paid">Lunas (Paid)</option>
            <option value="pending">Pending</option>
            <option value="expired">Expired</option>
            <option value="failed">Gagal</option>
          </select>
        </div>
      </div>

      {/* Desktop Table View */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl overflow-hidden hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">ID Transaksi / Order</th>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Nominal</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Pelanggan</th>
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-500" />
                    Memuat data transaksi...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    Tidak ada transaksi yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-800/50 transition group">
                    <td className="py-3 px-4 font-mono font-medium text-slate-200">
                      <div>#{tx.id}</div>
                      <div className="text-[11px] text-slate-400 font-sans">{tx.orderId}</div>
                    </td>
                    <td className="py-3 px-4">{getProviderBadge(tx.provider)}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-200">
                      {formatRupiah(tx.amount)}
                    </td>
                    <td className="py-3 px-4">{getStatusBadge(tx.status)}</td>
                    <td className="py-3 px-4 text-slate-300">
                      <div>{tx.customerName || "-"}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{tx.customerPhone || "-"}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                      {new Date(tx.createdAt).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      {tx.status === "pending" && (
                        <button
                          onClick={() => onCheckStatus(tx.id)}
                          disabled={checkingId === tx.id}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-emerald-400 border border-slate-700 hover:border-emerald-500/50 transition"
                        >
                          {checkingId === tx.id ? "Mengecek..." : "Cek Bayar"}
                        </button>
                      )}
                      <button
                        onClick={() => onSelectTx(tx)}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200 border border-slate-700 transition inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3 text-slate-400" /> Detail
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
          <div className="py-8 text-center text-slate-500">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-500" />
            Memuat data...
          </div>
        ) : transactions.length === 0 ? (
          <div className="py-8 text-center text-slate-500 bg-slate-900/60 rounded-xl border border-slate-800">
            Tidak ada transaksi ditemukan.
          </div>
        ) : (
          transactions.map((tx) => (
            <div
              key={tx.id}
              onClick={() => onSelectTx(tx)}
              className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3 cursor-pointer active:scale-[0.99] transition"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-slate-400">#{tx.id} • {tx.orderId}</span>
                {getStatusBadge(tx.status)}
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-base font-bold text-slate-100 font-mono">{formatRupiah(tx.amount)}</p>
                  <p className="text-xs text-slate-400">{tx.customerName || "Pelanggan Guest"}</p>
                </div>
                {getProviderBadge(tx.provider)}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-800/60 text-[11px] text-slate-500">
                <span>{new Date(tx.createdAt).toLocaleTimeString("id-ID")}</span>
                <div className="flex items-center gap-2">
                  {tx.status === "pending" && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onCheckStatus(tx.id);
                      }}
                      disabled={checkingId === tx.id}
                      className="px-2 py-0.5 rounded bg-slate-800 text-emerald-400 text-[11px] font-medium border border-slate-700"
                    >
                      {checkingId === tx.id ? "Mengecek..." : "Cek Bayar"}
                    </button>
                  )}
                  <span className="text-emerald-400 flex items-center gap-0.5">
                    Buka Detail <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination Footer */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
          <div>
            Total <span className="text-slate-200 font-semibold">{pagination.total}</span> transaksi
          </div>
          <div className="flex space-x-1">
            <button
              disabled={pagination.page <= 1}
              onClick={() => setFilters((p: any) => ({ ...p, page: p.page - 1 }))}
              className="px-3 py-1.5 rounded bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-50"
            >
              Sebelumnya
            </button>
            <span className="px-3 py-1.5 font-mono text-slate-300">
              {pagination.page} / {pagination.totalPages}
            </span>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setFilters((p: any) => ({ ...p, page: p.page + 1 }))}
              className="px-3 py-1.5 rounded bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-50"
            >
              Selanjutnya
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
