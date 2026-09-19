import React, { useState, useMemo } from "react";
import {
  DollarSign,
  CheckCircle2,
  Clock,
  TrendingUp,
  AlertCircle,
  ArrowUpRight,
  BarChart2,
  Calendar,
  Zap,
  Layers,
  ArrowRight,
} from "lucide-react";

interface StatsViewProps {
  stats: any;
  onOpenGateways: () => void;
  onOpenUpdateToken: () => void;
  days?: number;
  onDaysChange?: (days: number) => void;
}

// Helper formatting IDR
function formatIDR(val: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(val || 0);
}

// Compact short number formatter (e.g. 1.5jt, 500rb)
function formatShortNumber(val: number, isCurrency: boolean): string {
  if (val === 0) return "0";
  if (!isCurrency) {
    if (val >= 1000) return `${(val / 1000).toFixed(1)}k`;
    return `${val}`;
  }
  if (val >= 1000000000) return `${(val / 1000000000).toFixed(1)}M`;
  if (val >= 1000000) return `${(val / 1000000).toFixed(1)}jt`;
  if (val >= 1000) return `${(val / 1000).toFixed(0)}rb`;
  return `${val}`;
}

// Generate smooth cubic bezier SVG path
function generateSmoothPath(
  points: { x: number; y: number }[],
  baselineY: number
): { linePath: string; areaPath: string } {
  if (!points || points.length === 0) return { linePath: "", areaPath: "" };
  if (points.length === 1) {
    const p = points[0];
    return {
      linePath: `M ${p.x} ${p.y} L ${p.x + 1} ${p.y}`,
      areaPath: `M ${p.x} ${p.y} L ${p.x + 1} ${p.y} L ${p.x + 1} ${baselineY} L ${p.x} ${baselineY} Z`,
    };
  }

  let line = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = (prev.x + curr.x) / 2;
    line += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
  }

  const first = points[0];
  const last = points[points.length - 1];
  const area = `${line} L ${last.x} ${baselineY} L ${first.x} ${baselineY} Z`;

  return { linePath: line, areaPath: area };
}

// Mini Sparkline Component for KPI Cards
const Sparkline: React.FC<{
  data: number[];
  color: string;
  gradientId: string;
}> = ({ data, color, gradientId }) => {
  const width = 140;
  const height = 28;
  const padding = 3;

  const points = useMemo(() => {
    if (!data || data.length === 0) return [];
    const max = Math.max(...data, 1);
    const min = Math.min(...data, 0);
    const range = max - min || 1;

    return data.map((val, idx) => {
      const x = padding + (idx / Math.max(1, data.length - 1)) * (width - padding * 2);
      const y = height - padding - ((val - min) / range) * (height - padding * 2);
      return { x, y };
    });
  }, [data]);

  const { linePath, areaPath } = useMemo(
    () => generateSmoothPath(points, height),
    [points]
  );

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-6 sm:h-7 overflow-visible"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.4} />
          <stop offset="100%" stopColor={color} stopOpacity={0.0} />
        </linearGradient>
      </defs>
      {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};

export const StatsView: React.FC<StatsViewProps> = ({
  stats,
  onOpenGateways,
  onOpenUpdateToken,
  days = 7,
  onDaysChange,
}) => {
  const [chartMetric, setChartMetric] = useState<"revenue" | "count">("revenue");
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const summary = stats?.summary || {
    totalCount: 0,
    totalVolume: 0,
    paidCount: 0,
    pendingCount: 0,
    failedCount: 0,
    successRate: 100,
  };

  const shopee = stats?.shopeepay || {
    count: 0,
    volume: 0,
    paidCount: 0,
    tokenValid: false,
    tokenMessage: "Belum dicek",
    enabled: true,
  };

  const gopay = stats?.gopay || {
    count: 0,
    volume: 0,
    paidCount: 0,
    enabled: false,
  };

  const dailyChart: Array<{
    date: string;
    shortLabel?: string;
    label?: string;
    volume: number;
    count: number;
    paidCount: number;
    shopeeVolume?: number;
    gopayVolume?: number;
    shopeeCount?: number;
    gopayCount?: number;
  }> = stats?.dailyChart || [];

  // Sparkline data arrays
  const sparkRevenue = useMemo(() => dailyChart.map((d) => d.volume), [dailyChart]);
  const sparkPaidCount = useMemo(() => dailyChart.map((d) => d.paidCount), [dailyChart]);
  const sparkPending = useMemo(() => dailyChart.map((d) => Math.max(0, d.count - d.paidCount)), [dailyChart]);
  const sparkTotal = useMemo(() => dailyChart.map((d) => d.count), [dailyChart]);

  // Main Chart Dimensions & Calculation
  const chartWidth = 720;
  const chartHeight = 220;
  const padLeft = 55;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 35;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;
  const baselineY = chartHeight - padBottom;

  const maxChartValue = useMemo(() => {
    if (dailyChart.length === 0) return chartMetric === "revenue" ? 100000 : 10;
    const values = dailyChart.map((d) => (chartMetric === "revenue" ? d.volume : d.count));
    const highest = Math.max(...values, 0);
    if (chartMetric === "revenue") {
      if (highest <= 0) return 100000;
      // Round up nicely
      const factor = Math.pow(10, Math.floor(Math.log10(highest)));
      return Math.ceil(highest / factor) * factor;
    }
    return Math.max(highest, 5);
  }, [dailyChart, chartMetric]);

  // Calculated SVG Points for Main Chart
  const chartPoints = useMemo(() => {
    if (dailyChart.length === 0) return [];
    return dailyChart.map((item, idx) => {
      const val = chartMetric === "revenue" ? item.volume : item.count;
      const x = padLeft + (idx / Math.max(1, dailyChart.length - 1)) * plotWidth;
      const y = padTop + (1 - val / maxChartValue) * plotHeight;
      return { x, y, val, item };
    });
  }, [dailyChart, chartMetric, maxChartValue, plotWidth, plotHeight, padLeft, padTop]);

  const { linePath, areaPath } = useMemo(() => {
    return generateSmoothPath(
      chartPoints.map((p) => ({ x: p.x, y: p.y })),
      baselineY
    );
  }, [chartPoints, baselineY]);

  // Active Hovered Data
  const activeItem = hoverIndex !== null && chartPoints[hoverIndex] ? chartPoints[hoverIndex] : null;

  // Chart aggregated stats for summary strip
  const chartSummary = useMemo(() => {
    let totalVol = 0;
    let totalTx = 0;
    let peakVol = 0;
    let peakDate = "-";
    let shopeeTot = 0;
    let gopayTot = 0;

    dailyChart.forEach((d) => {
      totalVol += d.volume || 0;
      totalTx += d.count || 0;
      if (d.volume > peakVol) {
        peakVol = d.volume;
        peakDate = d.label || d.date;
      }
      shopeeTot += d.shopeeVolume || 0;
      gopayTot += d.gopayVolume || 0;
    });

    const avgVol = dailyChart.length > 0 ? Math.round(totalVol / dailyChart.length) : 0;
    const totalProviderVol = shopeeTot + gopayTot || 1;
    const shopeePct = Math.round((shopeeTot / totalProviderVol) * 100);
    const gopayPct = 100 - shopeePct;

    return { totalVol, totalTx, avgVol, peakVol, peakDate, shopeeTot, gopayTot, shopeePct, gopayPct };
  }, [dailyChart]);

  const activeColor = chartMetric === "revenue" ? "#10b981" : "#3b82f6";

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in">
      {/* ShopeePay Token Warning Banner */}
      {!shopee.tokenValid && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 shadow-xs">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-amber-300">Sesi Token ShopeePay Perlu Diperbarui</p>
              <p className="text-[11px] sm:text-xs text-amber-400/80">
                {shopee.tokenMessage || "Token kedaluwarsa atau tidak terhubung ke Shopee Partner Portal."}
              </p>
            </div>
          </div>
          <button
            onClick={onOpenUpdateToken}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0 shadow transition"
          >
            Update Token
          </button>
        </div>
      )}

      {/* ── 4 KPI CARDS WITH SPARKLINE TRENDS (GRID COMPACT ON MOBILE) ─────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {/* Card 1: Total Volume */}
        <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-3 sm:p-4 flex flex-col justify-between shadow-xs hover:border-slate-700 transition">
          <div>
            <div className="flex items-center justify-between text-slate-400 mb-1 sm:mb-1.5">
              <span className="text-[11px] sm:text-xs font-semibold tracking-tight text-slate-300 truncate">Volume Sukses</span>
              <span className="p-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                <DollarSign className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="text-base sm:text-xl font-extrabold text-slate-100 font-mono tracking-tight truncate">
              {formatIDR(summary.totalVolume)}
            </div>
            <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 truncate">
              <span className="text-emerald-400 font-bold">{summary.paidCount} tx</span> lunas
            </p>
          </div>
          <div className="mt-2 pt-1.5 border-t border-slate-800/60">
            <Sparkline data={sparkRevenue} color="#10b981" gradientId="sparkVol" />
          </div>
        </div>

        {/* Card 2: Pembayaran Sukses */}
        <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-3 sm:p-4 flex flex-col justify-between shadow-xs hover:border-slate-700 transition">
          <div>
            <div className="flex items-center justify-between text-slate-400 mb-1 sm:mb-1.5">
              <span className="text-[11px] sm:text-xs font-semibold tracking-tight text-slate-300 truncate">Bayar Sukses</span>
              <span className="p-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="text-base sm:text-xl font-extrabold text-emerald-400 font-mono tracking-tight">
              {summary.paidCount}
            </div>
            <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 truncate">
              Rate: <span className="text-slate-200 font-bold">{summary.successRate}%</span>
            </p>
          </div>
          <div className="mt-2 pt-1.5 border-t border-slate-800/60">
            <Sparkline data={sparkPaidCount} color="#10b981" gradientId="sparkPaid" />
          </div>
        </div>

        {/* Card 3: Menunggu Bayar */}
        <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-3 sm:p-4 flex flex-col justify-between shadow-xs hover:border-slate-700 transition">
          <div>
            <div className="flex items-center justify-between text-slate-400 mb-1 sm:mb-1.5">
              <span className="text-[11px] sm:text-xs font-semibold tracking-tight text-slate-300 truncate">Menunggu</span>
              <span className="p-1 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0">
                <Clock className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="text-base sm:text-xl font-extrabold text-amber-400 font-mono tracking-tight">
              {summary.pendingCount}
            </div>
            <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 truncate">
              QRIS pending scan
            </p>
          </div>
          <div className="mt-2 pt-1.5 border-t border-slate-800/60">
            <Sparkline data={sparkPending} color="#f59e0b" gradientId="sparkPending" />
          </div>
        </div>

        {/* Card 4: Total Request */}
        <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-3 sm:p-4 flex flex-col justify-between shadow-xs hover:border-slate-700 transition">
          <div>
            <div className="flex items-center justify-between text-slate-400 mb-1 sm:mb-1.5">
              <span className="text-[11px] sm:text-xs font-semibold tracking-tight text-slate-300 truncate">Total Request</span>
              <span className="p-1 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0">
                <TrendingUp className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="text-base sm:text-xl font-extrabold text-slate-100 font-mono tracking-tight">
              {summary.totalCount}
            </div>
            <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 truncate">
              Batal: <span className="text-rose-400 font-bold">{summary.failedCount}</span>
            </p>
          </div>
          <div className="mt-2 pt-1.5 border-t border-slate-800/60">
            <Sparkline data={sparkTotal} color="#38bdf8" gradientId="sparkTot" />
          </div>
        </div>
      </div>

      {/* ── MAIN CHART: STATISTIK PENJUALAN & TRANSAKSI (ALA REVDWABOT) ──── */}
      <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl sm:rounded-2xl p-3.5 sm:p-5 shadow-md space-y-3.5 sm:space-y-4 overflow-hidden relative">
        {/* Header with Title & Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <BarChart2 className="w-4 h-4" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-100 tracking-tight">
                Grafik Penjualan & Transaksi
              </h3>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              Tren volume perputaran uang dan frekuensi transaksi harian gateway
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period selector */}
            {onDaysChange && (
              <div className="flex items-center p-0.5 bg-slate-950/80 border border-slate-800 rounded-lg sm:rounded-xl">
                {[7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDaysChange(d)}
                    className={`px-2 py-1 text-[11px] sm:text-xs font-semibold rounded-md sm:rounded-lg transition-all ${
                      days === d
                        ? "bg-slate-800 text-emerald-400 shadow-xs border border-slate-700/60"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {d} Hari
                  </button>
                ))}
              </div>
            )}

            {/* Metric toggle */}
            <div className="flex items-center p-0.5 bg-slate-950/80 border border-slate-800 rounded-lg sm:rounded-xl">
              <button
                type="button"
                onClick={() => setChartMetric("revenue")}
                className={`px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-md sm:rounded-lg transition-all ${
                  chartMetric === "revenue"
                    ? "bg-emerald-500 text-slate-950 font-bold shadow-xs"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Omset (IDR)
              </button>
              <button
                type="button"
                onClick={() => setChartMetric("count")}
                className={`px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-md sm:rounded-lg transition-all ${
                  chartMetric === "count"
                    ? "bg-sky-500 text-slate-950 font-bold shadow-xs"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Pesanan
              </button>
            </div>
          </div>
        </div>

        {/* SVG Interactive Area Chart Container */}
        <div className="relative w-full overflow-hidden select-none">
          <div className="h-48 sm:h-64 w-full">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full h-full overflow-visible"
              preserveAspectRatio="none"
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = (e.clientX - rect.left) / rect.width;
                const idx = Math.min(
                  chartPoints.length - 1,
                  Math.max(0, Math.round(relX * (chartPoints.length - 1)))
                );
                setHoverIndex(idx);
              }}
              onMouseLeave={() => setHoverIndex(null)}
              onTouchStart={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = (e.touches[0].clientX - rect.left) / rect.width;
                const idx = Math.min(
                  chartPoints.length - 1,
                  Math.max(0, Math.round(relX * (chartPoints.length - 1)))
                );
                setHoverIndex(idx);
              }}
              onTouchMove={(e) => {
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = (e.touches[0].clientX - rect.left) / rect.width;
                const idx = Math.min(
                  chartPoints.length - 1,
                  Math.max(0, Math.round(relX * (chartPoints.length - 1)))
                );
                setHoverIndex(idx);
              }}
              onTouchEnd={() => setHoverIndex(null)}
            >
              <defs>
                <linearGradient id="mainAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={activeColor} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={activeColor} stopOpacity={0.0} />
                </linearGradient>

                <filter id="glowEffect" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor={activeColor} floodOpacity="0.4" />
                </filter>
              </defs>

              {/* Horizontal Gridlines & Y-Axis Labels */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, i) => {
                const y = padTop + (1 - ratio) * plotHeight;
                const val = Math.round(ratio * maxChartValue);
                return (
                  <g key={i}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartWidth - padRight}
                      y2={y}
                      stroke="#334155"
                      strokeDasharray="4 4"
                      strokeOpacity={0.4}
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="text-[10px] font-mono fill-slate-500 select-none"
                    >
                      {formatShortNumber(val, chartMetric === "revenue")}
                    </text>
                  </g>
                );
              })}

              {/* Area fill */}
              {areaPath && <path d={areaPath} fill="url(#mainAreaGradient)" />}

              {/* Monotone stroke curve */}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke={activeColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#glowEffect)"
                />
              )}

              {/* Data dots */}
              {chartPoints.map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={hoverIndex === idx ? "6" : "3.5"}
                  fill={hoverIndex === idx ? "#ffffff" : activeColor}
                  stroke={activeColor}
                  strokeWidth="2"
                  className="transition-all duration-150"
                />
              ))}

              {/* Active hover crosshair line */}
              {activeItem && (
                <g>
                  <line
                    x1={activeItem.x}
                    y1={padTop}
                    x2={activeItem.x}
                    y2={baselineY}
                    stroke="#94a3b8"
                    strokeDasharray="3 3"
                    strokeWidth="1.5"
                    strokeOpacity={0.7}
                  />
                  <circle
                    cx={activeItem.x}
                    cy={activeItem.y}
                    r="7"
                    fill={activeColor}
                    fillOpacity="0.3"
                    className="animate-ping"
                  />
                  <circle
                    cx={activeItem.x}
                    cy={activeItem.y}
                    r="5"
                    fill="#ffffff"
                    stroke={activeColor}
                    strokeWidth="3"
                  />
                </g>
              )}

              {/* X-Axis bottom labels */}
              {chartPoints.map((pt, idx) => {
                // For 14 or 30 days, skip every 2nd or 3rd label so it does not overlap
                const shouldShow =
                  days <= 7
                    ? true
                    : days <= 14
                    ? idx % 2 === 0 || idx === chartPoints.length - 1
                    : idx % 3 === 0 || idx === chartPoints.length - 1;

                if (!shouldShow) return null;

                return (
                  <text
                    key={idx}
                    x={pt.x}
                    y={chartHeight - 10}
                    textAnchor="middle"
                    className={`text-[10px] font-mono select-none ${
                      hoverIndex === idx ? "fill-emerald-400 font-bold" : "fill-slate-500"
                    }`}
                  >
                    {pt.item.shortLabel || pt.item.date.slice(5)}
                  </text>
                );
              })}
            </svg>
          </div>

          {/* Interactive Tooltip Card (Matching RevdWABot style) */}
          {activeItem && (
            <div
              className="absolute top-2 pointer-events-none transition-all duration-75 z-20"
              style={{
                left: `${Math.min(
                  85,
                  Math.max(15, ((activeItem.x - padLeft) / plotWidth) * 100)
                )}%`,
                transform: "translateX(-50%)",
              }}
            >
              <div className="bg-slate-950/95 border border-slate-700/90 rounded-xl p-3 shadow-2xl backdrop-blur-md min-w-[200px] text-xs space-y-1.5">
                <div className="flex items-center justify-between pb-1 border-b border-slate-800">
                  <span className="font-semibold text-slate-300">
                    {activeItem.item.label || activeItem.item.date}
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-slate-400">
                    {activeItem.item.date}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-400">
                    {chartMetric === "revenue" ? "Total Omset:" : "Total Transaksi:"}
                  </span>
                  <span
                    className="font-extrabold font-mono text-sm"
                    style={{ color: activeColor }}
                  >
                    {chartMetric === "revenue"
                      ? formatIDR(activeItem.item.volume)
                      : `${activeItem.item.count} Pesanan`}
                  </span>
                </div>

                <div className="pt-1.5 border-t border-slate-800/80 space-y-1 text-[11px] text-slate-400">
                  <div className="flex justify-between">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                      ShopeePay:
                    </span>
                    <span className="font-mono text-slate-200">
                      {formatIDR(activeItem.item.shopeeVolume || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                      GoPay:
                    </span>
                    <span className="font-mono text-slate-200">
                      {formatIDR(activeItem.item.gopayVolume || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 text-[10px] text-slate-500 border-t border-slate-800/50">
                    <span>Sukses: {activeItem.item.paidCount}</span>
                    <span>Pending/Batal: {Math.max(0, activeItem.item.count - activeItem.item.paidCount)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Summary Strip below Chart */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 pt-2.5 sm:pt-3 border-t border-slate-800/80">
          <div className="bg-slate-950/60 p-2.5 sm:p-3 rounded-lg sm:rounded-xl border border-slate-800/70">
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 block">Akumulasi Periode</span>
            <span className="text-xs sm:text-sm font-bold text-slate-100 font-mono mt-0.5 block truncate">
              {formatIDR(chartSummary.totalVol)}
            </span>
            <span className="text-[9px] sm:text-[10px] text-slate-500 truncate block">{chartSummary.totalTx} request masuk</span>
          </div>

          <div className="bg-slate-950/60 p-2.5 sm:p-3 rounded-lg sm:rounded-xl border border-slate-800/70">
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 block">Rata-Rata Harian</span>
            <span className="text-xs sm:text-sm font-bold text-emerald-400 font-mono mt-0.5 block truncate">
              {formatIDR(chartSummary.avgVol)}
            </span>
            <span className="text-[9px] sm:text-[10px] text-slate-500 truncate block">per hari ({days} hari)</span>
          </div>

          <div className="bg-slate-950/60 p-2.5 sm:p-3 rounded-lg sm:rounded-xl border border-slate-800/70">
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 block">Puncak Tertinggi</span>
            <span className="text-xs sm:text-sm font-bold text-sky-400 font-mono mt-0.5 block truncate">
              {formatIDR(chartSummary.peakVol)}
            </span>
            <span className="text-[9px] sm:text-[10px] text-slate-500 truncate block">{chartSummary.peakDate}</span>
          </div>

          <div className="bg-slate-950/60 p-2.5 sm:p-3 rounded-lg sm:rounded-xl border border-slate-800/70">
            <div className="flex justify-between items-center text-[10px] sm:text-[11px] text-slate-400 mb-1">
              <span>Distribusi Kanal</span>
              <span className="font-mono text-[9px] sm:text-[10px] text-slate-300">
                {chartSummary.shopeePct}% : {chartSummary.gopayPct}%
              </span>
            </div>
            {/* Progress bar */}
            <div className="w-full h-1.5 sm:h-2 bg-slate-800 rounded-full overflow-hidden flex">
              <div
                className="bg-orange-500 h-full transition-all"
                style={{ width: `${chartSummary.shopeePct}%` }}
                title={`ShopeePay: ${chartSummary.shopeePct}%`}
              ></div>
              <div
                className="bg-cyan-400 h-full transition-all"
                style={{ width: `${chartSummary.gopayPct}%` }}
                title={`GoPay: ${chartSummary.gopayPct}%`}
              ></div>
            </div>
            <div className="flex justify-between text-[9px] text-slate-500 mt-1">
              <span className="text-orange-400">Shopee</span>
              <span className="text-cyan-400">GoPay</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── GATEWAY ACTIVITY BREAKDOWN CARDS (GRID COMPACT ON MOBILE) ─────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {/* ShopeePay Card */}
        <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl sm:rounded-2xl p-3.5 sm:p-4 shadow-xs relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2 sm:mb-3">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-pulse shrink-0"></span>
                <div>
                  <h3 className="font-bold text-slate-100 text-xs sm:text-sm">ShopeePay Partner</h3>
                  <p className="text-[10px] text-slate-400">Kanal QRIS Merchant Shopee</p>
                </div>
              </div>
              <div className="flex items-center space-x-1.5">
                <span
                  className={`text-[9px] sm:text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                    shopee.enabled
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                      : "bg-slate-800 text-slate-400 border-slate-700"
                  }`}
                >
                  {shopee.enabled ? "● Aktif" : "○ Off"}
                </span>
                <span
                  className={`text-[9px] sm:text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                    shopee.tokenValid
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                      : "bg-rose-500/10 text-rose-400 border-rose-500/30"
                  }`}
                >
                  {shopee.tokenValid ? "Token OK" : "Expired"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 py-2 border-y border-slate-800/60 my-2 bg-slate-950/40 p-2 rounded-lg text-xs">
              <div>
                <p className="text-[10px] text-slate-400">Total Volume Shopee</p>
                <p className="text-sm sm:text-base font-bold text-slate-200 font-mono mt-0.5 truncate">{formatIDR(shopee.volume)}</p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400">Transaksi Sukses</p>
                <p className="text-sm sm:text-base font-bold text-emerald-400 font-mono mt-0.5 truncate">
                  {shopee.paidCount} <span className="text-[11px] text-slate-400 font-normal">/ {shopee.count}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <p className="text-[11px] text-slate-400">
              Port: <span className="text-slate-300 font-mono">4000 (Internal)</span>
            </p>
            <button
              onClick={onOpenGateways}
              className="text-[11px] text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1 transition"
            >
              Kelola Token <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* GoPay Card */}
        <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl sm:rounded-2xl p-3.5 sm:p-4 shadow-xs relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2 sm:mb-3">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse shrink-0"></span>
                <div>
                  <h3 className="font-bold text-slate-100 text-xs sm:text-sm">GoPay Gateway</h3>
                  <p className="text-[10px] text-slate-400">Kanal EMVCo QRIS GoBiz</p>
                </div>
              </div>
              <span
                className={`text-[9px] sm:text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                  gopay.enabled
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    : "bg-slate-800 text-slate-400 border-slate-700"
                }`}
              >
                {gopay.enabled ? "● Aktif" : "○ Off"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 py-2 border-y border-slate-800/60 my-2 bg-slate-950/40 p-2 rounded-lg text-xs">
              <div>
                <p className="text-[10px] text-slate-400">Total Volume GoPay</p>
                <p className="text-sm sm:text-base font-bold text-slate-200 font-mono mt-0.5 truncate">{formatIDR(gopay.volume)}</p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400">Transaksi Sukses</p>
                <p className="text-sm sm:text-base font-bold text-emerald-400 font-mono mt-0.5 truncate">
                  {gopay.paidCount} <span className="text-[11px] text-slate-400 font-normal">/ {gopay.count}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <p className="text-[11px] text-slate-400">
              Integrasi: <span className="text-slate-300 font-mono">Dynamic QRIS</span>
            </p>
            <button
              onClick={onOpenGateways}
              className="text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1 transition"
            >
              Konfigurasi <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
