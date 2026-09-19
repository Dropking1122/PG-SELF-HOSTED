import React, { useState, useEffect } from "react";
import { X, CheckCircle2, Clock, XCircle, Copy, ExternalLink, RefreshCw } from "lucide-react";
import { apiFetch } from "../lib/api";

interface TransactionDetailModalProps {
  transaction: any;
  onClose: () => void;
  onCheckStatus: (id: number) => Promise<void>;
  checking: boolean;
}

export const TransactionDetailModal: React.FC<TransactionDetailModalProps> = ({
  transaction,
  onClose,
  onCheckStatus,
  checking,
}) => {
  const [detailData, setDetailData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!transaction?.id) return;
    setLoading(true);
    apiFetch(`/api/admin/transactions/${transaction.id}`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setDetailData(res.data);
        }
      })
      .finally(() => setLoading(false));
  }, [transaction?.id]);

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(val);
  };

  const copyQris = () => {
    const qris = detailData?.transaction?.qrisString || transaction?.qrisString;
    if (qris) {
      navigator.clipboard.writeText(qris);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const tx = detailData?.transaction || transaction;
  const webhooks = detailData?.webhooks || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between sticky top-0 bg-slate-900 z-10">
          <div>
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <span>Detail Transaksi #{tx?.id}</span>
              <span className="text-xs uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                {tx?.orderId}
              </span>
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Main Info Card */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <div>
              <p className="text-[11px] text-slate-400">Total Nominal</p>
              <p className="text-lg font-bold text-slate-100 font-mono">{formatRupiah(tx?.amount || 0)}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Provider</p>
              <p className="text-sm font-bold uppercase text-orange-400">{tx?.provider}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Status</p>
              <p className="text-sm font-bold uppercase text-emerald-400">{tx?.status}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Ref / Issuer</p>
              <p className="text-sm font-mono text-slate-300">{tx?.issuer || tx?.providerTxId || "-"}</p>
            </div>
          </div>

          {/* QR Code Section jika ada */}
          {tx?.qrisString && (
            <div className="flex flex-col sm:flex-row items-center gap-6 p-4 rounded-xl bg-slate-950/40 border border-slate-800">
              <div className="bg-white p-2.5 rounded-lg shadow shrink-0">
                <img src={`/qr/${tx.id}`} alt="QRIS Code" className="w-36 h-36 object-contain" />
              </div>
              <div className="space-y-2 text-xs w-full">
                <p className="font-semibold text-slate-200">Dynamic EMVCo QRIS Payload</p>
                <div className="p-2.5 rounded bg-slate-900 border border-slate-800 font-mono text-[10px] text-slate-400 break-all max-h-24 overflow-y-auto">
                  {tx.qrisString}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={copyQris}
                    className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 text-[11px] font-medium transition"
                  >
                    <Copy className="w-3 h-3" /> {copied ? "Disalin!" : "Salin Raw String"}
                  </button>
                  {tx.status === "pending" && (
                    <button
                      onClick={() => onCheckStatus(tx.id)}
                      disabled={checking}
                      className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1 text-[11px] font-medium transition"
                    >
                      <RefreshCw className={`w-3 h-3 ${checking ? "animate-spin" : ""}`} />
                      Cek Pembayaran Sekarang
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Timeline */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Timeline Transaksi</h3>
            <div className="space-y-2">
              <div className="flex items-start gap-3 text-xs">
                <span className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0"></span>
                <div>
                  <p className="font-medium text-slate-200">Invoice Dibuat & Dynamic QR Terbit</p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {new Date(tx?.createdAt).toLocaleString("id-ID")}
                  </p>
                </div>
              </div>

              {tx?.paidAt && (
                <div className="flex items-start gap-3 text-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0"></span>
                  <div>
                    <p className="font-medium text-emerald-400">Pembayaran Terkonfirmasi Masuk (Settled)</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {new Date(tx.paidAt).toLocaleString("id-ID")}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Webhook Events Log */}
          {webhooks.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Event Webhook Masuk</h3>
              <div className="space-y-2">
                {webhooks.map((wh: any) => (
                  <div key={wh.id} className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-300">Provider: {wh.provider}</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {new Date(wh.createdAt).toLocaleTimeString("id-ID")}
                      </span>
                    </div>
                    <pre className="text-[10px] font-mono text-slate-400 bg-slate-900 p-2 rounded overflow-x-auto">
                      {wh.rawPayload}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
