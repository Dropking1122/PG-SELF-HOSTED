import React, { useState, useEffect, useCallback } from "react";
import { LoginPage } from "./pages/LoginPage";
import { SidebarLayout, type NavTab, type BrandingConfig } from "./components/SidebarLayout";
import { StatsView } from "./components/StatsView";
import { TransactionsView } from "./components/TransactionsView";
import { TransactionDetailModal } from "./components/TransactionDetailModal";
import { GatewaysView } from "./components/GatewaysView";
import { QrToolsView } from "./components/QrToolsView";
import { WebhooksView } from "./components/WebhooksView";
import { LogsView } from "./components/LogsView";
import { SettingsView } from "./components/SettingsView";
import { RemoteServerView } from "./components/RemoteServerView";
import { DocumentationView } from "./components/DocumentationView";
import { UpdateTokenModal } from "./components/UpdateTokenModal";

const VALID_TABS: NavTab[] = [
  "overview",
  "transactions",
  "gateways",
  "qr-tools",
  "remote-servers",
  "docs",
  "webhooks",
  "logs",
  "settings",
];

const TAB_ALIASES: Record<string, NavTab> = {
  transaksi: "transactions",
  transaction: "transactions",
  dashboard: "overview",
  gateway: "gateways",
  qr: "qr-tools",
  tools: "qr-tools",
  server: "remote-servers",
  servers: "remote-servers",
  client: "remote-servers",
  clients: "remote-servers",
  doc: "docs",
  dokumentasi: "docs",
  webhook: "webhooks",
  log: "logs",
  setting: "settings",
  pengaturan: "settings",
};

function resolveTab(raw: string | null | undefined): NavTab | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (VALID_TABS.includes(clean as NavTab)) {
    return clean as NavTab;
  }
  if (TAB_ALIASES[clean]) {
    return TAB_ALIASES[clean];
  }
  return null;
}

function getInitialTab(): NavTab {
  if (typeof window === "undefined") return "overview";

  // 1. From Pathname (misal: /transactions atau /transaksi)
  const path = window.location.pathname.replace(/^\/+|\/+$/g, "");
  const fromPath = resolveTab(path);
  if (fromPath) return fromPath;

  // 2. From Hash (misal: #/transactions atau #transactions)
  const hash = window.location.hash.replace(/^#\/?/, "");
  const fromHash = resolveTab(hash);
  if (fromHash) return fromHash;

  // 3. From Query Param (misal: ?tab=transactions)
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const fromQuery = resolveTab(searchParams.get("tab") || searchParams.get("page"));
    if (fromQuery) return fromQuery;
  } catch {}

  // 4. From LocalStorage (persist tab terakhir saat reload)
  try {
    const saved = localStorage.getItem("revd_admin_active_tab");
    const fromSaved = resolveTab(saved);
    if (fromSaved) return fromSaved;
  } catch {}

  return "overview";
}

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("revd_admin_token"));
  const [user, setUser] = useState<any>(() => {
    try {
      const u = localStorage.getItem("revd_admin_user");
      return u ? JSON.parse(u) : null;
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTabState] = useState<NavTab>(getInitialTab);
  const [branding, setBranding] = useState<BrandingConfig>({
    appName: "REVD PAYMENT",
    appTagline: "Central Payment Gateway Hub",
    appLogoUrl: "",
    appFaviconUrl: "",
    appFooterText: "© 2026 REVD PAYMENT. All rights reserved.",
    themeColor: "emerald",
  });
  const [statsDays, setStatsDays] = useState(7);
  const [stats, setStats] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [pagination, setPagination] = useState<any>(null);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [whPagination, setWhPagination] = useState<any>(null);

  const [loadingTx, setLoadingTx] = useState(false);
  const [loadingWh, setLoadingWh] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isLiveConnected, setIsLiveConnected] = useState(false);

  // Filters
  const [txFilters, setTxFilters] = useState({
    search: "",
    provider: "all",
    status: "all",
    page: 1,
  });

  // Modals & Active Selections
  const [selectedTx, setSelectedTx] = useState<any>(null);
  const [showUpdateToken, setShowUpdateToken] = useState(false);
  const [checkingId, setCheckingId] = useState<number | null>(null);

  // Helper authenticated fetch
  const authFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers || {});
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      const res = await fetch(url, { ...options, headers });
      if (res.status === 401) {
        localStorage.removeItem("revd_admin_token");
        localStorage.removeItem("revd_admin_user");
        setToken(null);
        setUser(null);
      }
      return res;
    },
    [token]
  );

  // Navigasi Tab dengan Sinkronisasi URL & LocalStorage
  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState(tab);
    try {
      localStorage.setItem("revd_admin_active_tab", tab);
      const targetPath = tab === "overview" ? "/" : `/${tab}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ tab }, "", targetPath);
      }
    } catch {}
  }, []);

  // Listen to browser Back/Forward (popstate) & Hash changes
  useEffect(() => {
    const handlePopState = () => {
      const currentTab = getInitialTab();
      setActiveTabState(currentTab);
      try {
        localStorage.setItem("revd_admin_active_tab", currentTab);
      } catch {}
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("hashchange", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("hashchange", handlePopState);
    };
  }, []);

  // Sinkronkan URL path saat awal mount atau refresh
  useEffect(() => {
    if (token) {
      const expectedPath = activeTab === "overview" ? "/" : `/${activeTab}`;
      if (window.location.pathname !== expectedPath) {
        window.history.replaceState({ tab: activeTab }, "", expectedPath);
      }
    }
  }, [token, activeTab]);

  // Fetch Stats
  const fetchStats = useCallback(
    async (days = statsDays) => {
      if (!token) return;
      try {
        const res = await authFetch(`/api/admin/stats?days=${days}`);
        if (res.ok) {
          const json = await res.json();
          if (json.success) setStats(json.data);
        }
      } catch {}
    },
    [token, authFetch, statsDays]
  );

  // Fetch Transactions
  const fetchTransactions = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setLoadingTx(true);
      try {
        const params = new URLSearchParams({
          page: String(txFilters.page),
          provider: txFilters.provider,
          status: txFilters.status,
          search: txFilters.search,
        });
        const res = await authFetch(`/api/admin/transactions?${params.toString()}`);
        if (res.ok) {
          const json = await res.json();
          if (json.success) {
            setTransactions(json.data.transactions);
            setPagination(json.data.pagination);
          }
        }
      } catch {}
      if (!silent) setLoadingTx(false);
    },
    [token, txFilters, authFetch]
  );

  // Fetch Webhooks
  const fetchWebhooks = useCallback(
    async (page = 1, silent = false) => {
      if (!token) return;
      if (!silent) setLoadingWh(true);
      try {
        const res = await authFetch(`/api/admin/webhooks?page=${page}`);
        if (res.ok) {
          const json = await res.json();
          if (json.success) {
            setWebhooks(json.data.webhooks);
            setWhPagination(json.data.pagination);
          }
        }
      } catch {}
      if (!silent) setLoadingWh(false);
    },
    [token, authFetch]
  );

  // Fetch Branding Config (Public)
  const fetchBranding = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/branding");
      const json = await res.json();
      if (json.success && json.data) {
        setBranding(json.data);
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchBranding();
  }, [fetchBranding]);

  // Dynamic Browser Title & Favicon Update
  useEffect(() => {
    const title = branding.appName ? `${branding.appName} — Dashboard` : "REVD Payment Gateway — Dashboard";
    document.title = title;

    if (branding.appFaviconUrl) {
      let link: HTMLLinkElement | null = document.querySelector("link[rel~='icon']");
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = branding.appFaviconUrl;
    }
  }, [branding]);

  // Manual Check Payment
  const handleCheckStatus = async (id: number) => {
    setCheckingId(id);
    try {
      const res = await authFetch(`/api/admin/transactions/${id}/check`, { method: "POST" });
      const json = await res.json();
      alert(json.message || (json.paid ? "Pembayaran Sukses!" : "Belum ada pembayaran."));
      fetchTransactions();
      fetchStats();
      if (selectedTx && selectedTx.id === id) {
        setSelectedTx((prev: any) => ({ ...prev, status: json.paid ? "paid" : prev.status }));
      }
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setCheckingId(null);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchStats(), fetchTransactions(), fetchWebhooks()]);
    setRefreshing(false);
  };

  const handleLogout = async () => {
    if (window.confirm("Apakah Anda yakin ingin logout dari dashboard?")) {
      try {
        await authFetch("/api/admin/logout", { method: "POST" });
      } catch {}
      localStorage.removeItem("revd_admin_token");
      localStorage.removeItem("revd_admin_user");
      localStorage.removeItem("revd_admin_active_tab");
      window.history.replaceState(null, "", "/");
      setActiveTabState("overview");
      setToken(null);
      setUser(null);
    }
  };

  useEffect(() => {
    if (token) {
      fetchStats();
      fetchTransactions();
    }
  }, [token, fetchStats, fetchTransactions]);

  useEffect(() => {
    if (activeTab === "transactions" && token) {
      fetchTransactions();
    }
  }, [activeTab, token, fetchTransactions]);

  useEffect(() => {
    if (activeTab === "webhooks" && token) {
      fetchWebhooks();
    }
  }, [activeTab, token, fetchWebhooks]);

  // Real-time live data stream via SSE (Server-Sent Events)
  useEffect(() => {
    if (!token) return;

    let es: EventSource | null = null;
    let reconnectTimer: any = null;

    const connectSSE = () => {
      try {
        es = new EventSource(`/api/admin/events?token=${encodeURIComponent(token)}`);

        es.onopen = () => {
          setIsLiveConnected(true);
        };

        es.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (
              payload.type === "transaction_created" ||
              payload.type === "transaction_paid" ||
              payload.type === "transaction_updated"
            ) {
              fetchTransactions(true);
              fetchStats();
            } else if (payload.type === "webhook_received") {
              fetchWebhooks(1, true);
            } else if (payload.type === "stats_updated") {
              fetchStats();
            }
          } catch {}
        };

        es.onerror = () => {
          setIsLiveConnected(false);
          es?.close();
          reconnectTimer = setTimeout(connectSSE, 4000);
        };
      } catch {
        setIsLiveConnected(false);
      }
    };

    connectSSE();

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (es) es.close();
      setIsLiveConnected(false);
    };
  }, [token, fetchTransactions, fetchStats, fetchWebhooks]);

  // Live polling fallback: ensures data is continuously up-to-date even during network fluctuation
  useEffect(() => {
    if (!token) return;

    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;

      if (activeTab === "overview" || activeTab === "transactions") {
        fetchTransactions(true);
        fetchStats();
      } else if (activeTab === "webhooks") {
        fetchWebhooks(1, true);
      }
    }, 4000);

    return () => clearInterval(timer);
  }, [token, activeTab, fetchStats, fetchTransactions, fetchWebhooks]);

  // If not logged in, render LoginPage
  if (!token) {
    return (
      <LoginPage
        branding={branding}
        onLoginSuccess={(tok, usr) => {
          setToken(tok);
          setUser(usr);
          const currentTab = getInitialTab();
          setActiveTabState(currentTab);
          const targetPath = currentTab === "overview" ? "/" : `/${currentTab}`;
          window.history.replaceState({ tab: currentTab }, "", targetPath);
        }}
      />
    );
  }

  return (
    <SidebarLayout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      onRefresh={handleRefresh}
      refreshing={refreshing}
      onLogout={handleLogout}
      stats={stats}
      user={user}
      branding={branding}
      isLive={isLiveConnected}
    >
      {activeTab === "overview" && (
        <StatsView
          stats={stats}
          onOpenGateways={() => setActiveTab("gateways")}
          onOpenUpdateToken={() => setShowUpdateToken(true)}
          days={statsDays}
          onDaysChange={(d) => {
            setStatsDays(d);
            fetchStats(d);
          }}
        />
      )}

      {activeTab === "transactions" && (
        <TransactionsView
          transactions={transactions}
          pagination={pagination}
          loading={loadingTx}
          filters={txFilters}
          setFilters={setTxFilters}
          onSelectTx={setSelectedTx}
          onCheckStatus={handleCheckStatus}
          checkingId={checkingId}
        />
      )}

      {activeTab === "gateways" && (
        <GatewaysView onOpenUpdateToken={() => setShowUpdateToken(true)} />
      )}

      {activeTab === "qr-tools" && (
        <QrToolsView onQrisUpdated={() => fetchStats()} />
      )}

      {activeTab === "remote-servers" && (
        <RemoteServerView />
      )}

      {activeTab === "docs" && (
        <DocumentationView />
      )}

      {activeTab === "webhooks" && (
        <WebhooksView
          webhooks={webhooks}
          pagination={whPagination}
          loading={loadingWh}
          onPageChange={(page: number) => fetchWebhooks(page)}
        />
      )}

      {activeTab === "logs" && <LogsView />}

      {activeTab === "settings" && (
        <SettingsView
          onSettingsSaved={() => {
            fetchStats();
            fetchBranding();
          }}
        />
      )}

      {/* Transaction Detail Modal */}
      {selectedTx && (
        <TransactionDetailModal
          transaction={selectedTx}
          onClose={() => setSelectedTx(null)}
          onCheckStatus={handleCheckStatus}
          checking={checkingId === selectedTx.id}
        />
      )}

      {/* Update Shopee Token Modal */}
      {showUpdateToken && (
        <UpdateTokenModal
          onClose={() => setShowUpdateToken(false)}
          onSuccess={() => {
            fetchStats();
          }}
        />
      )}
    </SidebarLayout>
  );
}
