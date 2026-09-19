import React, { useState, useEffect } from "react";
import {
  User,
  KeyRound,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Loader2,
  Sun,
  Moon,
  Sparkles,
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
    <div className="min-h-screen w-full bg-[#e8ecf4] dark:bg-slate-950 flex flex-col items-center justify-center p-3 sm:p-6 md:p-10 select-none transition-colors duration-300 relative overflow-x-hidden">
      {/* ── DESKTOP FLOATING THEME TOGGLE ── */}
      <div className="hidden md:block fixed top-6 right-6 z-50">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle Theme"
          title={theme === "dark" ? "Ganti ke Mode Terang" : "Ganti ke Mode Gelap"}
          className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-white dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-lg shadow-black/5 dark:shadow-black/40 hover:shadow-black/10 transition-all duration-200 active:scale-95 group"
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

      {/* ── UNIFIED RESPONSIVE CARD (ALA REVDWABOT) ── */}
      <div className="w-full max-w-[420px] md:max-w-4xl min-h-auto md:min-h-[540px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-[32px] shadow-2xl shadow-slate-900/10 dark:shadow-black/70 border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col md:flex-row relative transition-all duration-300">
        {/* ── LEFT / TOP PANEL: BRAND & HERO ── */}
        <div className="w-full md:w-[44%] bg-gradient-to-br from-sky-500 via-[#169de5] to-blue-700 dark:from-slate-900 dark:via-[#0c1a2e] dark:to-slate-950 text-white p-6 sm:p-8 md:p-10 lg:p-12 flex flex-col justify-between relative overflow-hidden shrink-0 border-b md:border-b-0 md:border-r border-white/10 dark:border-slate-800 transition-colors duration-300">
          {/* Ambient Glow Orbs */}
          <div className="absolute -top-16 -left-16 w-60 h-60 rounded-full bg-white/10 dark:bg-sky-500/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -right-16 w-60 h-60 rounded-full bg-white/10 dark:bg-indigo-500/10 blur-3xl pointer-events-none" />

          {/* Geometric decorative shapes */}
          <div className="absolute -top-12 -left-12 w-48 h-48 rounded-full border border-white/15 dark:border-white/[0.07] pointer-events-none" />
          <div className="absolute top-1/2 -right-16 w-64 h-64 rounded-full border border-white/15 dark:border-white/[0.07] pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-56 h-56 rounded-full bg-white/5 dark:bg-white/[0.02] pointer-events-none" />

          {/* Header Bar */}
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-3">
              {branding?.appLogoUrl ? (
                <img
                  src={branding.appLogoUrl}
                  alt={siteTitle}
                  className="w-10 h-10 rounded-2xl object-cover border border-white/20 dark:border-slate-700 shadow-sm"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="w-10 h-10 rounded-2xl bg-white/15 dark:bg-slate-800/80 backdrop-blur-md flex items-center justify-center border border-white/20 dark:border-slate-700 shadow-sm">
                  <MessageCircle className="w-5 h-5 text-white stroke-[2.2]" />
                </div>
              )}
              <div>
                <p className="font-bold text-base tracking-tight leading-none text-white">{siteTitle}</p>
                <p className="text-[11px] text-sky-100/80 dark:text-sky-400 font-medium tracking-wide mt-1">
                  Single Sign-On (SSO)
                </p>
              </div>
            </div>

            {/* Mobile Theme Toggle in Header */}
            <div className="md:hidden">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle Theme"
                className="p-2 rounded-full bg-white/15 dark:bg-slate-800/80 hover:bg-white/25 text-white border border-white/20 dark:border-slate-700 backdrop-blur-md transition-all active:scale-90 shadow-xs"
              >
                {theme === "dark" ? (
                  <Sun className="w-4 h-4 text-amber-300" />
                ) : (
                  <Moon className="w-4 h-4 text-white" />
                )}
              </button>
            </div>
          </div>

          {/* Hero Welcome Text */}
          <div className="relative z-10 my-6 sm:my-8 md:my-auto space-y-2.5 md:space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 dark:bg-sky-500/10 text-white dark:text-sky-300 border border-white/15 dark:border-sky-500/20 backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-sky-200 dark:text-sky-400" />
              <span>Portal Kendali Otomatis</span>
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-[32px] font-black tracking-tight text-white leading-tight">
              WELCOME BACK !
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/90 dark:text-slate-300 leading-relaxed max-w-xs font-normal">
              Enter your ID and Password to access the payment gateway administration portal.
            </p>
          </div>

          {/* Bottom Badge (Desktop) */}
          <div className="hidden md:flex relative z-10 items-center gap-2 text-xs text-sky-100/80 dark:text-slate-400 pt-2">
            <ShieldCheck className="w-4 h-4 text-sky-200 dark:text-sky-400" />
            <span>Secure Admin Session • 256-bit TLS</span>
          </div>
        </div>

        {/* ── RIGHT / BOTTOM PANEL: FORM ── */}
        <div className="w-full md:w-[56%] bg-white dark:bg-slate-900 p-6 sm:p-8 md:p-10 lg:p-12 flex flex-col justify-between items-center relative transition-colors duration-300 flex-1">
          {/* Mobile Drag Indicator Bar */}
          <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-4 md:hidden" />

          <div className="w-full max-w-[340px] my-auto space-y-6 text-center">
            {/* Title & Subtitle */}
            <div className="space-y-1">
              <h2 className="text-2xl font-black tracking-tight text-[#003a66] dark:text-white">
                SIGN IN
              </h2>
              <p className="text-[11px] font-bold tracking-widest text-[#003a66]/70 dark:text-slate-400 uppercase">
                TO ACCESS THE PORTAL
              </p>
            </div>

            {sessionExpiredNotice && (
              <div className="rounded-2xl py-2 px-3 text-xs border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-left flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0 text-amber-500" />
                <span className="font-medium">Sesi Anda telah berakhir. Silakan masuk kembali.</span>
              </div>
            )}

            {error && (
              <div className="rounded-2xl py-2 px-3 text-xs border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-left flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span className="font-medium">{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5 text-left">
              {/* Username Input with clean absolute icon and full-pill input */}
              <div className="group relative flex items-center w-full">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none z-10 text-slate-400 group-focus-within:text-sky-500 transition-colors duration-200">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter User Name Here"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={100}
                  disabled={lockoutSeconds > 0}
                  required
                  className="w-full h-12 rounded-full pl-11 pr-4 text-xs sm:text-sm bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500 shadow-xs transition-all duration-200 disabled:opacity-50"
                />
              </div>

              {/* Password Input with clean absolute icons and full-pill input */}
              <div className="group relative flex items-center w-full">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none z-10 text-slate-400 group-focus-within:text-sky-500 transition-colors duration-200">
                  <KeyRound className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Password"
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={128}
                  disabled={lockoutSeconds > 0}
                  required
                  className="w-full h-12 rounded-full pl-11 pr-11 text-xs sm:text-sm bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500 shadow-xs transition-all duration-200 disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 z-10 p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 active:scale-90 transition-all"
                  tabIndex={-1}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Tombol Login with shimmer & arrow animations */}
              <button
                type="submit"
                disabled={loading || lockoutSeconds > 0}
                className="relative overflow-hidden group w-full h-12 rounded-full bg-gradient-to-r from-[#169de5] via-[#0ea5e9] to-[#0284c7] hover:from-[#0ea5e9] hover:to-[#0369a1] text-white font-bold text-sm shadow-md shadow-sky-500/25 active:scale-[0.97] transition-all duration-200 flex items-center justify-center gap-2 mt-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi...</span>
                  </>
                ) : lockoutSeconds > 0 ? (
                  <span>Terkunci ({lockoutSeconds} detik)</span>
                ) : (
                  <>
                    <span>Login</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Footer Info */}
          <div className="pt-6 text-center space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Sesi terenkripsi & terlindungi aman</span>
            </div>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">{copyrightText}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
