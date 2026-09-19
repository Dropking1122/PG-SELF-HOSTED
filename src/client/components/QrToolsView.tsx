import React, { useState, useEffect, useRef } from "react";
import jsQR from "jsqr";
import {
  QrCode,
  Upload,
  Copy,
  Check,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RefreshCw,
  ClipboardPaste,
  ShieldCheck,
  Zap,
  Monitor,
  Server,
} from "lucide-react";
import { apiFetch } from "../lib/api";

interface QrToolsViewProps {
  onQrisUpdated?: () => void;
}

interface ParsedTag {
  tag: string;
  name: string;
  value: string;
}

export const QrToolsView: React.FC<QrToolsViewProps> = ({ onQrisUpdated }) => {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [decodedString, setDecodedString] = useState<string>("");
  const [decodeSource, setDecodeSource] = useState<"client" | "server" | null>(null);
  const [isDecoding, setIsDecoding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Status simpan ke gateway
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Manual input
  const [manualInput, setManualInput] = useState("");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Listen for Clipboard Paste (Ctrl+V)
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf("image") !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            handleImageFile(blob);
            break;
          }
        }
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  const tryServerDecode = async (dataUrl: string): Promise<string | null> => {
    try {
      const res = await apiFetch("/api/admin/tools/decode-qr-file", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ image_base64: dataUrl }),
      });
      const json = await res.json();
      if (json.success && json.qris_string) {
        return json.qris_string;
      }
      return null;
    } catch {
      return null;
    }
  };

  const handleImageFile = (file: File) => {
    setErrorMsg(null);
    setSaveSuccess(false);
    setIsDecoding(true);
    setDecodedString("");
    setDecodeSource(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setImageSrc(dataUrl);

      const img = new Image();
      img.onload = async () => {
        // Step 1: Coba decode client-side dengan canvas terisolasi
        let foundString: string | null = null;
        try {
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            // Resize jika gambar terlalu besar (> 1200px)
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            const maxDim = 1200;
            if (w > maxDim || h > maxDim) {
              const ratio = Math.min(maxDim / w, maxDim / h);
              w = Math.round(w * ratio);
              h = Math.round(h * ratio);
            }

            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(img, 0, 0, w, h);

            const imageData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imageData.data, w, h, { inversionAttempts: "dontInvert" });
            if (code && code.data) {
              foundString = code.data;
              setDecodeSource("client");
            } else {
              const codeInverted = jsQR(imageData.data, w, h, { inversionAttempts: "onlyInvert" });
              if (codeInverted && codeInverted.data) {
                foundString = codeInverted.data;
                setDecodeSource("client");
              }
            }
          }
        } catch {}

        // Step 2: Jika client-side gagal, otomatis panggil server decoder fallback
        if (!foundString) {
          const serverResult = await tryServerDecode(dataUrl);
          if (serverResult) {
            foundString = serverResult;
            setDecodeSource("server");
          }
        }

        setIsDecoding(false);

        if (foundString) {
          setDecodedString(foundString);
        } else {
          setErrorMsg(
            "QR Code tidak terbaca dari gambar ini. Pastikan foto tegak lurus, fokus, dan kode QR tidak blur atau terpotong."
          );
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleImageFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleImageFile(e.dataTransfer.files[0]);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Simpan string QRIS ke Shopee Gateway
  const handleSaveToGateway = async () => {
    const qrisToSave = decodedString || manualInput;
    if (!qrisToSave) return;

    setSaving(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch("/api/admin/tools/save-qris-static", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ qris_string: qrisToSave.trim() }),
      });

      const json = await res.json();
      if (json.success) {
        setSaveSuccess(true);
        if (onQrisUpdated) onQrisUpdated();
      } else {
        setErrorMsg(json.error || "Gagal menyimpan QRIS.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Koneksi ke gateway gagal.");
    } finally {
      setSaving(false);
    }
  };

  // Parse EMVCo TLV Format
  const parseEMVCo = (str: string): ParsedTag[] => {
    const list: ParsedTag[] = [];
    if (!str || !str.startsWith("000201")) return list;

    let i = 0;
    while (i < str.length) {
      if (i + 4 > str.length) break;
      const tag = str.slice(i, i + 2);
      const len = parseInt(str.slice(i + 2, i + 4), 10);
      if (isNaN(len)) break;
      i += 4;
      if (i + len > str.length) break;
      const value = str.slice(i, i + len);
      i += len;

      let name = `Tag ${tag}`;
      if (tag === "00") name = "Payload Format";
      else if (tag === "01") name = "Point of Initiation (" + (value === "12" ? "Dinamis" : "Statis") + ")";
      else if (tag >= "26" && tag <= "51") name = "Merchant Account / Acquirer";
      else if (tag === "52") name = "Merchant Category Code (MCC)";
      else if (tag === "53") name = "Mata Uang (Currency)";
      else if (tag === "54") name = "Nominal Transaksi";
      else if (tag === "58") name = "Negara";
      else if (tag === "59") name = "Nama Merchant / Toko";
      else if (tag === "60") name = "Kota Merchant";
      else if (tag === "61") name = "Kode Pos";
      else if (tag === "62") name = "Data Tambahan";
      else if (tag === "63") name = "Checksum CRC16";

      list.push({ tag, name, value });
    }
    return list;
  };

  const activeString = decodedString || manualInput;
  const parsedTags = parseEMVCo(activeString);

  return (
    <div className="space-y-6">
      <canvas ref={canvasRef} className="hidden"></canvas>

      {/* Header Info */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <QrCode className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-100">QR Code Decoder & EMVCo Inspector</h2>
              <p className="text-xs text-slate-400">
                Ubah gambar/screenshot QRIS toko menjadi raw string EMVCo untuk generator dinamis ShopeePay.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-400 flex items-center gap-1.5 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
            <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
            Tips: Bisa langsung tekan <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">Ctrl+V</kbd>
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-slate-400 hover:text-slate-200">
            ✕
          </button>
        </div>
      )}

      {saveSuccess && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>
              <strong>Berhasil!</strong> String QRIS statis telah disimpan dan aktif di generator pembayaran ShopeePay.
            </span>
          </div>
          <button onClick={() => setSaveSuccess(false)} className="text-slate-400 hover:text-slate-200">
            ✕
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload & Scanner Zone (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-800 hover:border-emerald-500/60 rounded-2xl p-6 text-center cursor-pointer transition bg-slate-900/40 hover:bg-slate-900/70 group"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />

            {imageSrc ? (
              <div className="space-y-3">
                <div className="bg-white p-2 rounded-xl inline-block shadow-lg mx-auto max-w-[200px]">
                  <img src={imageSrc} alt="Preview QR" className="max-h-48 object-contain rounded" />
                </div>
                <p className="text-xs text-slate-400">Klik atau drag gambar lain untuk mengganti</p>
              </div>
            ) : (
              <div className="space-y-3 py-6">
                <div className="w-12 h-12 rounded-2xl bg-slate-800 group-hover:bg-emerald-600/20 text-slate-400 group-hover:text-emerald-400 flex items-center justify-center mx-auto transition">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-200">Upload Foto atau Screenshot QRIS</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Drag & drop file gambar di sini, atau tekan <span className="text-emerald-400 font-semibold">Ctrl+V</span>
                  </p>
                </div>
                <span className="inline-block text-[10px] text-slate-400 bg-slate-800/80 px-2.5 py-1 rounded-md">
                  PNG, JPG, JPEG, WEBP didukung
                </span>
              </div>
            )}

            {isDecoding && (
              <div className="mt-3 flex items-center justify-center gap-2 text-xs text-emerald-400">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Membaca kode QR (Client & Server Scanner)...
              </div>
            )}
          </div>

          {/* Manual Input Fallback */}
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 space-y-2">
            <label className="block text-xs font-semibold text-slate-300">
              Atau Paste Raw String QRIS Manual:
            </label>
            <textarea
              rows={2}
              value={manualInput}
              onChange={(e) => {
                setManualInput(e.target.value);
                setDecodedString("");
                setDecodeSource(null);
              }}
              placeholder="000201010211..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 font-mono text-[11px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500/60"
            ></textarea>
          </div>
        </div>

        {/* Results & EMVCo Inspector (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {activeString ? (
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 space-y-5">
              {/* String Result Box */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      Hasil Ekstraksi String QRIS:
                    </span>
                    {decodeSource && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400 flex items-center gap-1">
                        {decodeSource === "client" ? <Monitor className="w-3 h-3 text-emerald-400" /> : <Server className="w-3 h-3 text-blue-400" />}
                        {decodeSource === "client" ? "Browser Decode" : "Server Fallback"}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => copyToClipboard(activeString)}
                    className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 flex items-center gap-1 transition"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? "Disalin!" : "Salin String"}</span>
                  </button>
                </div>

                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-xs text-emerald-400 break-all select-all max-h-28 overflow-y-auto">
                  {activeString}
                </div>
              </div>

              {/* Action: Apply as ShopeePay Static QRIS */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/40 to-slate-900 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-100">Gunakan String Ini untuk ShopeePay?</p>
                  <p className="text-[11px] text-slate-400">
                    Sistem akan menginjeksi nominal dinamis secara otomatis dari template QRIS statis ini.
                  </p>
                </div>
                <button
                  onClick={handleSaveToGateway}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/20 transition flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Terapkan ke Gateway
                </button>
              </div>

              {/* EMVCo Breakdown Table */}
              {parsedTags.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Struktur Tag EMVCo MPM
                  </h3>
                  <div className="border border-slate-800 rounded-xl overflow-hidden text-xs max-h-64 overflow-y-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                        <tr>
                          <th className="py-2 px-3">Tag</th>
                          <th className="py-2 px-3">Deskripsi</th>
                          <th className="py-2 px-3">Nilai</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                        {parsedTags.map((t, idx) => (
                          <tr key={idx} className="hover:bg-slate-800/40">
                            <td className="py-2 px-3 text-emerald-400 font-bold">{t.tag}</td>
                            <td className="py-2 px-3 text-slate-300 font-sans">{t.name}</td>
                            <td className="py-2 px-3 text-slate-400 break-all">{t.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-12 text-center text-slate-500 flex flex-col items-center justify-center space-y-2">
              <QrCode className="w-8 h-8 text-slate-600" />
              <p className="text-xs font-medium text-slate-400">Belum ada QR yang diproses</p>
              <p className="text-[11px] max-w-sm">
                Upload atau paste gambar QR code toko di panel sebelah kiri untuk melihat raw string dan struktur datanya.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
