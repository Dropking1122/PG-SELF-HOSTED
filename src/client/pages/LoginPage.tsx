import React, { useState, useEffect } from "react";
import {
  User,
  KeyRound,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  Sun,
  Moon,
  AlertCircle,
  Clock,
  MessageCircle,
} from "lucide-react";
import type { BrandingConfig } from "../components/SidebarLayout";
import { useTheme } from "../context/ThemeContext";

interface LoginPageProps {
  onLoginSuccess: (token: string, user: any) => void;
  branding?: BrandingConfig;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess, branding }) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);

  // Global Theme Management
  const { theme, toggleTheme } = useTheme();

  // Client-side lockout protection (5 failed attempts -> cooldown)
  const [failedAttempts, setFailedAttempts] = useState<number>(() => {
    try {
      const stored = sessionStorage.getItem("revd_login_fails");
      return stored ? parseInt(stored, 10) : 0;
    } catch {
      return 0;
    }
  });
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("expired") === "1" || params.get("reason") === "session_expired") {
        setSessionExpiredNotice(true);
      }
    } catch {}
  }, []);

  // Countdown timer when locked out
  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSeconds > 0) return;

    if (!password) {
      setError("Masukkan password admin.");
      return;
    }

    setLoading(true);
    setError(null);
    setSessionExpiredNotice(false);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: (username.trim() || "admin").slice(0, 100),
          password: password.slice(0, 256),
        }),
      });

      const json = await res.json();
      if (res.ok && json.success && json.token) {
        sessionStorage.removeItem("revd_login_fails");
        setFailedAttempts(0);
        localStorage.setItem("revd_admin_token", json.token);
        localStorage.setItem("revd_admin_user", JSON.stringify(json.user));
        onLoginSuccess(json.token, json.user);
      } else {
        setPassword("");
        const newFails = failedAttempts + 1;
        setFailedAttempts(newFails);
        try {
          sessionStorage.setItem("revd_login_fails", String(newFails));
        } catch {}

        if (res.status === 429) {
          setError(json.error || "Terlalu banyak percobaan. Akses dibatasi sementara.");
          setLockoutSeconds(900); // 15 menit
        } else if (newFails >= 5) {
          setError("Terlalu banyak percobaan gagal. Silakan tunggu 60 detik.");
          setLockoutSeconds(60);
        } else {
          setError(json.error || "Username atau password salah.");
        }
      }
    } catch (err: any) {
      setPassword("");
      setError(err?.message || "Koneksi ke gateway gagal.");
    } finally {
      setLoading(false);
    }
  };

  const siteTitle = branding?.appName || "REVD Payment";
  const copyrightText =
    branding?.appFooterText ||
    `Copyright © ${new Date().getFullYear()} ${siteTitle}. All rights reserved.`;

  return (
    <div className="min-h-dvh w-full bg-slate-100/70 dark:bg-slate-950 flex flex-col md:items-center md:justify-center md:p-6 lg:p-10 select-none transition-colors duration-300 relative">
      {/* ── DESKTOP FLOATING THEME TOGGLE ── */}
      <div className="hidden md:block fixed top-6 right-6 z-50">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle Theme"
          title={theme === "dark" ? "Ganti ke Mode Terang" : "Ganti ke Mode Gelap"}
          className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-white dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-lg shadow-black/5 dark:shadow-black/40 hover:shadow-black/10 transition-all duration-200 active:scale-95 group cursor-pointer"
        >
          {theme === "dark" ? (
            <>
              <Sun className="w-4 h-4 text-amber-400 group-hover:rotate-45 transition-transform duration-300" />
              <span className="text-xs font-semibold">Mode Terang</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 text-sky-600 group-hover:-rotate-12 transition-transform duration-300" />
              <span className="text-xs font-semibold">Mode Gelap</span>
            </>
          )}
        </button>
      </div>

      {/* ── MOBILE VIEW: MODERN NATIVE APP INTERFACE (<MD) ── */}
      <div className="flex md:hidden flex-col justify-between min-h-dvh w-full bg-gradient-to-b from-sky-50/50 via-slate-50 to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 px-6 py-8">
        <div className="w-full max-w-sm mx-auto">
          {/* Top Bar: Theme toggle */}
          <div className="flex justify-end items-center mb-6">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Ganti Tema"
              className="p-2.5 rounded-full bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 shadow-xs border border-slate-200 dark:border-slate-700 transition active:scale-95"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Center Brand Identity */}
          <div className="text-center space-y-2 mb-8">
            {branding?.appLogoUrl ? (
              <img
                src={branding.appLogoUrl}
                alt={siteTitle}
                className="w-16 h-16 rounded-2xl object-cover mx-auto shadow-md border border-slate-200 dark:border-slate-700"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = "none";
                }}
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-sky-500 mx-auto flex items-center justify-center shadow-md shadow-blue-500/20 text-white">
                <MessageCircle className="w-8 h-8 stroke-[2.2]" />
              </div>
            )}
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {siteTitle}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                Panel Admin
              </p>
            </div>
          </div>

          {/* Form Container */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-md shadow-slate-200/50 dark:shadow-none border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Masuk
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gunakan kredensial admin Anda
              </p>
            </div>

            {sessionExpiredNotice && (
              <div className="rounded-xl py-2 px-3 text-xs border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0 text-amber-500" />
                <span className="font-medium">Sesi Anda telah berakhir.</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl py-2 px-3 text-xs border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span className="font-medium">{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Username Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Username
                </label>
                <div className="group relative flex items-center w-full">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={100}
                    disabled={lockoutSeconds > 0}
                    required
                    className="w-full h-11 rounded-xl pl-10 pr-4 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600 transition disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <div className="group relative flex items-center w-full">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={128}
                    disabled={lockoutSeconds > 0}
                    required
                    className="w-full h-11 rounded-xl pl-10 pr-10 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600 transition disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                    tabIndex={-1}
                    aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading || lockoutSeconds > 0}
                className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-500/25 active:scale-[0.98] transition flex items-center justify-center gap-2 mt-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Memverifikasi...</span>
                  </>
                ) : lockoutSeconds > 0 ? (
                  <span>Terkunci ({lockoutSeconds}s)</span>
                ) : (
                  <span>Masuk</span>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Footer info */}
        <div className="pt-6 text-center">
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            {copyrightText}
          </p>
        </div>
      </div>

      {/* ── DESKTOP VIEW: CENTERED 2-COLUMN SPLIT CARD (>=MD) ── */}
      <div className="hidden md:flex w-full max-w-4xl min-h-[520px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-[32px] shadow-2xl shadow-slate-900/10 dark:shadow-black/70 border border-slate-200/80 dark:border-slate-800 overflow-hidden flex-row relative z-10 transition-all duration-300">
        {/* Left Hero Brand Panel */}
        <div className="login-hero w-[44%] bg-gradient-to-br from-blue-600 via-[#1d4ed8] to-indigo-900 dark:from-slate-900 dark:via-[#0c1a2e] dark:to-slate-950 text-white p-8 lg:p-12 flex flex-col justify-between relative overflow-hidden shrink-0 border-r border-white/10 dark:border-slate-800 transition-colors duration-300">
          {/* Ambient Glow Orbs */}
          <div className="absolute -top-16 -left-16 w-60 h-60 rounded-full bg-white/10 dark:bg-sky-500/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -right-16 w-60 h-60 rounded-full bg-white/10 dark:bg-indigo-500/10 blur-3xl pointer-events-none" />

          {/* Geometric decorative shapes */}
          <div className="absolute -top-12 -left-12 w-48 h-48 rounded-full border border-white/15 dark:border-white/[0.07] pointer-events-none" />
          <div className="absolute top-1/2 -right-16 w-64 h-64 rounded-full border border-white/15 dark:border-white/[0.07] pointer-events-none" />

          {/* Header Bar */}
          <div className="relative z-10 flex items-center gap-3">
            {branding?.appLogoUrl ? (
              <img
                src={branding.appLogoUrl}
                alt={siteTitle}
                className="w-11 h-11 rounded-2xl object-cover border border-white/20 dark:border-slate-700 shadow-sm"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = "none";
                }}
              />
            ) : (
              <div className="w-11 h-11 rounded-2xl bg-white/15 dark:bg-slate-800/80 backdrop-blur-md flex items-center justify-center border border-white/20 dark:border-slate-700 shadow-sm">
                <MessageCircle className="w-6 h-6 text-white stroke-[2.2]" />
              </div>
            )}
            <div>
              <p className="font-bold text-lg tracking-tight leading-none text-white">{siteTitle}</p>
              <p className="text-xs text-sky-200 dark:text-sky-300 font-medium tracking-wide mt-1">
                Panel Admin
              </p>
            </div>
          </div>

          {/* Hero Welcome Text */}
          <div className="relative z-10 my-auto space-y-2.5">
            <h1 className="text-3xl font-bold tracking-tight text-white leading-tight">
              Selamat Datang
            </h1>
            <p className="text-sm text-sky-100/90 dark:text-slate-300 leading-relaxed max-w-xs font-normal">
              Masuk untuk mengelola sistem dan layanan transaksi.
            </p>
          </div>

          {/* Desktop Status Badge */}
          <div className="relative z-10 flex items-center gap-2 text-xs text-sky-100/80 dark:text-slate-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-medium text-white">Sistem Siap Digunakan</span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="w-[56%] p-8 lg:p-12 flex flex-col justify-between items-center relative transition-colors duration-300 flex-1">
          <div className="w-full max-w-[340px] my-auto space-y-5 text-center">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Masuk ke Panel
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gunakan kredensial admin Anda
              </p>
            </div>

            {sessionExpiredNotice && (
              <div className="rounded-xl py-2 px-3 text-xs border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-left flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0 text-amber-500" />
                <span className="font-medium">Sesi Anda telah berakhir. Silakan masuk kembali.</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl py-2 px-3 text-xs border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-left flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span className="font-medium">{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-left">
              {/* Username Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Username
                </label>
                <div className="group relative flex items-center w-full">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10 text-slate-400 group-focus-within:text-blue-600 transition-colors duration-200">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={100}
                    disabled={lockoutSeconds > 0}
                    required
                    className="w-full h-11 rounded-xl pl-10 pr-4 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600 shadow-2xs transition-all duration-200 disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <div className="group relative flex items-center w-full">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10 text-slate-400 group-focus-within:text-blue-600 transition-colors duration-200">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={128}
                    disabled={lockoutSeconds > 0}
                    required
                    className="w-full h-11 rounded-xl pl-10 pr-10 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600 shadow-2xs transition-all duration-200 disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 z-10 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 active:scale-90 transition-all cursor-pointer"
                    tabIndex={-1}
                    aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Tombol Login */}
              <button
                type="submit"
                disabled={loading || lockoutSeconds > 0}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold text-xs sm:text-sm shadow-md shadow-blue-500/25 active:scale-[0.98] transition flex items-center justify-center gap-2 mt-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span className="text-white">Memverifikasi...</span>
                  </>
                ) : lockoutSeconds > 0 ? (
                  <span className="text-white">Terkunci ({lockoutSeconds} detik)</span>
                ) : (
                  <>
                    <span className="text-white">Masuk</span>
                    <ArrowRight className="w-4 h-4 text-white" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Footer Copyright */}
          <div className="pt-4 text-center">
            <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
              {copyrightText}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
