import React, { useState } from "react";
import {
  LayoutDashboard,
  ReceiptText,
  Cpu,
  QrCode,
  Webhook,
  TerminalSquare,
  Settings,
  LogOut,
  RefreshCw,
  Menu,
  X,
  Server,
  BookOpen,
  Sun,
  Moon,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";

export type NavTab = "overview" | "transactions" | "gateways" | "qr-tools" | "remote-servers" | "docs" | "webhooks" | "logs" | "settings";

export interface BrandingConfig {
  appName?: string;
  appTagline?: string;
  appLogoUrl?: string;
  appFaviconUrl?: string;
  appFooterText?: string;
  themeColor?: string;
  csTelegramEnabled?: boolean;
  csTelegramUsername?: string;
  csTelegramLabel?: string;
}

interface SidebarLayoutProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  onRefresh: () => void;
  refreshing: boolean;
  onLogout: () => void;
  stats: any;
  user: any;
  branding?: BrandingConfig;
  isLive?: boolean;
  children: React.ReactNode;
}

export const SidebarLayout: React.FC<SidebarLayoutProps> = ({
  activeTab,
  setActiveTab,
  onRefresh,
  refreshing,
  onLogout,
  stats,
  user,
  branding,
  isLive = false,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const shopee = stats?.shopeepay || { tokenValid: false, enabled: true };
  const gopay = stats?.gopay || { active: true, enabled: false };

  const navItems: {
    id: NavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: string;
  }[] = [
    { id: "overview", label: "Dashboard", icon: LayoutDashboard },
    { id: "transactions", label: "Transaksi", icon: ReceiptText },
    {
      id: "gateways",
      label: "Gateways",
      icon: Cpu,
      badge: !shopee.enabled ? "Shopee Off" : !gopay.enabled ? "GoPay Off" : undefined,
    },
    { id: "qr-tools", label: "QR Decoder & Tools", icon: QrCode },
    { id: "remote-servers", label: "Client", icon: Server },
    { id: "docs", label: "Dokumentasi API", icon: BookOpen },
    { id: "webhooks", label: "Webhook Logs", icon: Webhook },
    { id: "logs", label: "System & Error Logs", icon: TerminalSquare },
    { id: "settings", label: "Pengaturan", icon: Settings },
  ];

  const getPageTitle = () => {
    switch (activeTab) {
      case "overview":
        return { title: "Payment Dashboard", subtitle: "Monitoring metrik transaksi dan performa pembayaran" };
      case "transactions":
        return { title: "Daftar Transaksi", subtitle: "Riwayat pembayaran, status settlement, dan invoice" };
      case "gateways":
        return { title: "Manajemen Gateways", subtitle: "Status koneksi, kontrol toggle, dan pengujian provider" };
      case "qr-tools":
        return { title: "QR Code Decoder & Tools", subtitle: "Ekstraksi string QRIS statis dan pengujian EMVCo" };
      case "remote-servers":
        return { title: "Koneksi Client & Multi-Server", subtitle: "Manajemen API Key dan panduan integrasi aplikasi klien" };
      case "docs":
        return { title: "Dokumentasi API & Integrasi", subtitle: "Spesifikasi endpoint, webhook, dan contoh kode multi-language" };
      case "webhooks":
        return { title: "Inbound Webhook Logs", subtitle: "Riwayat notifikasi webhook pembayaran yang diterima" };
      case "logs":
        return { title: "System & Error Logs", subtitle: "Audit log sistem, peringatan gateway, dan stack trace error" };
      case "settings":
        return { title: "Pengaturan Sistem", subtitle: "Kelola konfigurasi gateway, URL, dan API key tanpa hardcode" };
    }
  };

  const { title, subtitle } = getPageTitle();

  return (
    <div className="min-h-screen bg-[#e8ecf4] dark:bg-slate-950 flex text-slate-800 dark:text-slate-100 selection:bg-emerald-500/20 selection:text-emerald-400 transition-colors duration-200">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        ></div>
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-all duration-300 ease-in-out lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3 overflow-hidden">
            {branding?.appLogoUrl ? (
              <img
                src={branding.appLogoUrl}
                alt={branding.appName || "Logo"}
                className="w-8 h-8 rounded-lg object-contain bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 p-0.5 shrink-0"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = "none";
                }}
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center font-black text-white text-sm shadow-md shadow-emerald-500/20 border border-emerald-400/30 shrink-0">
                PG
              </div>
            )}
            <div className="min-w-0 flex-1">
              <span className="font-bold text-slate-900 dark:text-slate-100 text-sm tracking-tight block truncate">
                {branding?.appName || "REVD PAYMENT"}
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-medium flex items-center gap-1 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                <span className="truncate">{branding?.appTagline || (typeof window !== "undefined" ? window.location.hostname : "Payment Gateway")}</span>
              </span>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Navigasi Menu
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Icon className={`w-4 h-4 ${active ? "text-white" : "text-slate-400"}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Footer Text */}
        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800/60 text-[10px] text-slate-400 dark:text-slate-500 truncate text-center shrink-0">
          {branding?.appFooterText || "© 2026 REVD PAYMENT Hub"}
        </div>

        {/* Bottom User Card & Theme Switcher */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
            <div className="flex items-center space-x-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-center font-bold text-xs text-slate-700 dark:text-slate-300 shrink-0">
                AD
              </div>
              <div className="overflow-hidden">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-200 truncate">{user?.name || "Admin REVD"}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Superadmin</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={toggleTheme}
                type="button"
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-800 transition"
                title={theme === "dark" ? "Ganti ke Mode Terang" : "Ganti ke Mode Gelap"}
              >
                {theme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-600" />}
              </button>
              <button
                onClick={onLogout}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 backdrop-blur sticky top-0 z-30 px-4 sm:px-6 lg:px-8 flex items-center justify-between transition-colors">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            {branding?.appLogoUrl ? (
              <img
                src={branding.appLogoUrl}
                alt={branding.appName || "Logo"}
                className="w-7 h-7 rounded-lg object-contain bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 p-0.5 lg:hidden"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = "none";
                }}
              />
            ) : null}
            <div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">{title}</h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center space-x-2 sm:space-x-3">
            {/* Shopee Status Pill */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                !shopee.enabled
                  ? "bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                  : shopee.tokenValid
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  !shopee.enabled ? "bg-slate-400" : shopee.tokenValid ? "bg-emerald-500" : "bg-amber-500"
                }`}
              ></span>
              <span>
                ShopeePay: {!shopee.enabled ? "Nonaktif" : shopee.tokenValid ? "Token OK" : "Perlu Token"}
              </span>
            </div>

            {/* GoPay Status Pill */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                gopay.enabled
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                  : "bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${gopay.enabled ? "bg-emerald-500" : "bg-slate-400"}`}
              ></span>
              <span>GoPay: {gopay.enabled ? "Aktif" : "Nonaktif"}</span>
            </div>

            {/* Live Real-time Status Badge */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                isLive
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
              }`}
              title={isLive ? "Real-time Live Sync Aktif (SSE stream terhubung)" : "Menghubungkan ke live stream..."}
            >
              <span className="relative flex h-2 w-2">
                {isLive && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                )}
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    isLive ? "bg-emerald-500" : "bg-slate-400"
                  }`}
                ></span>
              </span>
              <span className="font-mono text-[10px] tracking-wide font-bold">
                {isLive ? "LIVE" : "SYNC"}
              </span>
            </div>

            {/* Dark / Light Mode Toggle Button */}
            <button
              onClick={toggleTheme}
              type="button"
              title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 active:scale-95 transition"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden md:inline">Terang</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-sky-600" />
                  <span className="hidden md:inline">Gelap</span>
                </>
              )}
            </button>

            {/* Refresh Button */}
            <button
              onClick={onRefresh}
              disabled={refreshing}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 active:scale-95 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-emerald-500" : ""}`} />
              <span className="hidden sm:inline">Segarkan</span>
            </button>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>

        {/* Footer */}
        <footer className="px-4 sm:px-6 lg:px-8 py-6 border-t border-slate-200 dark:border-slate-800/60">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-400 dark:text-slate-500">
            <span>{branding?.appFooterText || "© 2026 REVD PAYMENT. All rights reserved."}</span>
            <span className="font-mono">v1.0.0</span>
          </div>
        </footer>
      </div>
    </div>
  );
};
