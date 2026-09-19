import React, { useState } from "react";
import { X, Key, RefreshCw, CheckCircle2, AlertCircle } from "lucide-react";
import { apiFetch } from "../lib/api";

interface UpdateTokenModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export const UpdateTokenModal: React.FC<UpdateTokenModalProps> = ({ onClose, onSuccess }) => {
  const [token, setToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;

    setSubmitting(true);
    setStatusMsg(null);

    try {
      const res = await apiFetch("/api/admin/providers/shopeepay/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim() }),
      });

      const json = await res.json();
      if (json.success) {
        setStatusMsg({ ok: true, message: json.message || "Token ShopeePay berhasil diperbarui!" });
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 1200);
      } else {
        setStatusMsg({ ok: false, message: json.error || json.message || "Gagal memperbarui token" });
      }
    } catch (err: any) {
      setStatusMsg({ ok: false, message: err?.message || "Koneksi ke gateway gagal" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-2">
            <Key className="w-4 h-4 text-orange-400" />
            <h3 className="text-sm font-bold text-slate-100">Update Sesi Token ShopeePay</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        {statusMsg && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              statusMsg.ok
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-300"
            }`}
          >
            {statusMsg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{statusMsg.message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-300 font-medium mb-1">
              Paste Token Merchant Baru:
            </label>
            <p className="text-[11px] text-slate-500 mb-2">
              Dapatkan token dari cookies / header <code>token</code> saat login di Partner Portal ShopeePay.
            </p>
            <textarea
              rows={4}
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Contoh: eyJhbGciOiJIUzI1NiIsIn..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-orange-500/60"
            ></textarea>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !token.trim()}
              className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold transition flex items-center gap-1.5 disabled:opacity-50"
            >
              {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Simpan & Validasi Token
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
