"use client";

import React, { useMemo, useState } from "react";
import { useDash } from "@/lib/useDash";
import type { OverviewAnalytics } from "./overview-analytics";
import { surface, divider, eyebrow, focusRing } from "./ui/styles";

interface OverviewSalesChartProps {
  analytics: OverviewAnalytics;
  currency: string;
}

export const OverviewSalesChart: React.FC<OverviewSalesChartProps> = ({
  analytics,
  currency,
}) => {
  const { tr } = useDash();
  const [metric, setMetric] = useState<"revenue" | "orders">("revenue");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = analytics.series;
  const values = useMemo(
    () => series.map((pt) => (metric === "revenue" ? pt.revenue : pt.orders)),
    [series, metric],
  );

  const maxVal = useMemo(() => Math.max(...values, 1), [values]);
  const totalVal = useMemo(() => values.reduce((a, b) => a + b, 0), [values]);
  const avgVal = useMemo(
    () => (values.length > 0 ? Math.round(totalVal / values.length) : 0),
    [totalVal, values.length],
  );
  const peakIdx = useMemo(() => {
    let best = 0;
    for (let i = 1; i < values.length; i++) {
      if (values[i] > values[best]) best = i;
    }
    return best;
  }, [values]);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : null;
  const activePoint = activeIdx !== null ? series[activeIdx] : null;

  /* SVG geometry */
  const W = 640;
  const H = 200;
  const padX = 16;
  const padTop = 18;
  const padBottom = 22;
  const plotW = W - padX * 2;
  const plotH = H - padTop - padBottom;

  const coords = useMemo(() => {
    const count = Math.max(series.length, 1);
    return values.map((v, i) => {
      const x = count === 1 ? padX + plotW / 2 : padX + (i / (count - 1)) * plotW;
      const y = padTop + plotH - (v / maxVal) * plotH;
      return { x, y, v };
    });
  }, [values, series.length, maxVal, plotW, plotH]);

  const linePath = useMemo(() => {
    if (coords.length === 0) return "";
    return coords
      .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");
  }, [coords]);

  const areaPath = useMemo(() => {
    if (coords.length === 0) return "";
    const baseY = padTop + plotH;
    return `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`;
  }, [coords, linePath, plotH]);

  const labelStep = Math.max(1, Math.ceil(series.length / 6));
  const { channelSplit, paymentBreakdown } = analytics;
  const hasChannelData = channelSplit.onlineRevenue + channelSplit.posRevenue > 0;

  return (
    <section className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4 sm:gap-5">
      {/* Left: Interactive Revenue & Orders Trend Chart */}
      <div className={`${surface} p-4 sm:p-5 flex flex-col justify-between`}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={eyebrow}>{tr("Sales Performance", "أداء المبيعات")}</span>
              {totalVal > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)] border border-[var(--color-status-blue-border)]">
                  {tr("Peak:", "الذروة:")}{" "}
                  {metric === "revenue"
                    ? `${currency} ${values[peakIdx]?.toLocaleString()}`
                    : `${values[peakIdx]} ${tr("ord", "طلب")}`}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
              <h3 className="text-lg sm:text-xl font-bold font-heading text-[var(--color-text-primary)] tabular-nums">
                {activePoint
                  ? metric === "revenue"
                    ? `${currency} ${activePoint.revenue.toLocaleString()}`
                    : `${activePoint.orders.toLocaleString()} ${tr("orders", "طلب")}`
                  : metric === "revenue"
                    ? `${currency} ${analytics.revenue.toLocaleString()}`
                    : `${analytics.ordersCount.toLocaleString()} ${tr("orders", "طلب")}`}
              </h3>
              <span className="text-xs text-[var(--color-text-muted)]">
                {activePoint
                  ? `${activePoint.label} · ${activePoint.orders} ${tr("orders", "طلبات")}`
                  : tr(
                      `Avg ${metric === "revenue" ? `${currency} ${avgVal.toLocaleString()}` : avgVal} / period`,
                      `المتوسط ${metric === "revenue" ? `${currency} ${avgVal.toLocaleString()}` : avgVal} / فترة`,
                    )}
              </span>
            </div>
          </div>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]">
            <button
              type="button"
              onClick={() => setMetric("revenue")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${focusRing} ${
                metric === "revenue"
                  ? "bg-[var(--color-primary-light)] text-white"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {tr("Revenue", "الإيرادات")}
            </button>
            <button
              type="button"
              onClick={() => setMetric("orders")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${focusRing} ${
                metric === "orders"
                  ? "bg-[var(--color-primary-light)] text-white"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {tr("Orders", "الطلبات")}
            </button>
          </div>
        </div>

        {/* SVG Area Chart */}
        <div className="relative w-full" onMouseLeave={() => setHoveredIdx(null)}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-[190px] sm:h-[210px] overflow-visible select-none"
            role="img"
            aria-label={tr("Sales performance chart", "مخطط أداء المبيعات")}
          >
            <defs>
              <linearGradient id="matagerOverviewArea" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={
                    metric === "revenue" ? "var(--color-primary-light)" : "var(--color-status-green)"
                  }
                  stopOpacity="0.28"
                />
                <stop
                  offset="100%"
                  stopColor={
                    metric === "revenue" ? "var(--color-primary-light)" : "var(--color-status-green)"
                  }
                  stopOpacity="0.01"
                />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padTop + plotH * frac;
              return (
                <line
                  key={frac}
                  x1={padX}
                  x2={W - padX}
                  y1={y}
                  y2={y}
                  stroke="var(--color-border-subtle)"
                  strokeDasharray={frac === 1 ? undefined : "3 4"}
                  strokeWidth="1"
                />
              );
            })}

            {/* Area & Stroke */}
            {coords.length > 0 && (
              <>
                <path d={areaPath} fill="url(#matagerOverviewArea)" />
                <path
                  d={linePath}
                  fill="none"
                  stroke={
                    metric === "revenue" ? "var(--color-primary-light)" : "var(--color-status-green)"
                  }
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Hover crosshair + interactive points */}
            {coords.map((c, idx) => {
              const isHovered = activeIdx === idx;
              const bandW = plotW / Math.max(coords.length, 1);
              return (
                <g key={series[idx]?.key || idx}>
                  {isHovered && (
                    <line
                      x1={c.x}
                      x2={c.x}
                      y1={padTop}
                      y2={padTop + plotH}
                      stroke="var(--color-border)"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                  )}
                  {(isHovered || (c.v > 0 && coords.length <= 14)) && (
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={isHovered ? 4.5 : 2.75}
                      fill={
                        metric === "revenue"
                          ? "var(--color-primary-light)"
                          : "var(--color-status-green)"
                      }
                      stroke="var(--color-surface)"
                      strokeWidth="1.5"
                    />
                  )}
                  <rect
                    x={Math.max(0, c.x - bandW / 2)}
                    y={0}
                    width={Math.max(bandW, 14)}
                    height={H}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                  />
                </g>
              );
            })}

            {/* X-axis labels */}
            {series.map((pt, idx) => {
              if (idx % labelStep !== 0 && idx !== series.length - 1) return null;
              const x = coords[idx]?.x ?? padX;
              return (
                <text
                  key={`lbl-${pt.key}`}
                  x={x}
                  y={H - 4}
                  textAnchor={idx === 0 ? "start" : idx === series.length - 1 ? "end" : "middle"}
                  fill="var(--color-text-muted)"
                  fontSize="10"
                  fontWeight="600"
                >
                  {pt.label}
                </text>
              );
            })}
          </svg>
        </div>

        {/* Footer Channel Legend */}
        <div className={`mt-3 pt-3 border-t ${divider} flex flex-wrap items-center justify-between gap-2 text-[11px]`}>
          <div className="flex items-center gap-4 text-[var(--color-text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[var(--color-primary-light)]" />
              <span>
                {tr("Online:", "المتجر الإلكتروني:")}{" "}
                <strong className="text-[var(--color-text-primary)] tabular-nums">
                  {currency} {channelSplit.onlineRevenue.toLocaleString()}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[var(--color-status-green)]" />
              <span>
                {tr("In-Store POS:", "نقاط البيع POS:")}{" "}
                <strong className="text-[var(--color-text-primary)] tabular-nums">
                  {currency} {channelSplit.posRevenue.toLocaleString()}
                </strong>
              </span>
            </span>
          </div>
          <span className="text-[10px] text-[var(--color-text-muted)]">
            {tr("Hover chart to inspect each period", "مرّر المؤشر لمعاينة كل فترة")}
          </span>
        </div>
      </div>

      {/* Right: Omnichannel Split + Payment Methods */}
      <div className={`${surface} p-4 sm:p-5 flex flex-col justify-between gap-4`}>
        {/* Omnichannel Revenue Split */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className={eyebrow}>{tr("Omnichannel Mix", "توزيع قنوات البيع")}</h3>
            <span className="text-[10px] font-semibold text-[var(--color-text-muted)]">
              {analytics.ordersCount} {tr("orders", "طلب")}
            </span>
          </div>

          {/* Stacked Bar */}
          <div className="h-2.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] flex">
            {hasChannelData ? (
              <>
                <div
                  className="h-full bg-[var(--color-primary-light)] transition-[width] duration-500"
                  style={{ width: `${channelSplit.onlineSharePct}%` }}
                  title={`Online ${channelSplit.onlineSharePct}%`}
                />
                <div
                  className="h-full bg-[var(--color-status-green)] transition-[width] duration-500"
                  style={{ width: `${channelSplit.posSharePct}%` }}
                  title={`POS ${channelSplit.posSharePct}%`}
                />
              </>
            ) : (
              <div className="h-full w-full bg-[color-mix(in_srgb,var(--color-border-subtle)_40%,transparent)]" />
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="p-2.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]">
              <div className="flex items-center justify-between text-[10px] font-bold text-[var(--color-text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--color-primary-light)]" />
                  {tr("Online", "أونلاين")}
                </span>
                <span className="text-[var(--color-primary-light)] tabular-nums">
                  {channelSplit.onlineSharePct}%
                </span>
              </div>
              <p className="mt-1.5 text-sm font-bold font-heading text-[var(--color-text-primary)] tabular-nums truncate">
                {currency} {channelSplit.onlineRevenue.toLocaleString()}
              </p>
              <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5 tabular-nums">
                {channelSplit.onlineOrders} {tr("ord", "طلب")} · {tr("AOV", "متوسط")}{" "}
                {channelSplit.onlineAov.toLocaleString()}
              </p>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]">
              <div className="flex items-center justify-between text-[10px] font-bold text-[var(--color-text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--color-status-green)]" />
                  {tr("POS", "الكاشير")}
                </span>
                <span className="text-[var(--color-status-green)] tabular-nums">
                  {channelSplit.posSharePct}%
                </span>
              </div>
              <p className="mt-1.5 text-sm font-bold font-heading text-[var(--color-text-primary)] tabular-nums truncate">
                {currency} {channelSplit.posRevenue.toLocaleString()}
              </p>
              <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5 tabular-nums">
                {channelSplit.posOrders} {tr("ord", "طلب")} · {tr("AOV", "متوسط")}{" "}
                {channelSplit.posAov.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {/* Payment Methods Breakdown */}
        <div className={`pt-3.5 border-t ${divider}`}>
          <h4 className={`${eyebrow} mb-2.5`}>{tr("Payment Methods", "طرق الدفع")}</h4>
          {paymentBreakdown.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)] py-2">
              {tr("Payment breakdown will appear once orders arrive.", "سيظهر توزيع طرق الدفع بمجرد وصول الطلبات.")}
            </p>
          ) : (
            <div className="space-y-2">
              {paymentBreakdown.map((pm) => (
                <div key={pm.method} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-[var(--color-text-secondary)] truncate">
                      {pm.method}
                    </span>
                    <span className="font-bold text-[var(--color-text-primary)] tabular-nums shrink-0">
                      {currency} {pm.revenue.toLocaleString()}{" "}
                      <span className="text-[10px] font-normal text-[var(--color-text-muted)]">
                        ({pm.sharePct}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--color-surface-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[color-mix(in_srgb,var(--color-primary-light)_80%,transparent)] transition-[width] duration-500"
                      style={{ width: `${Math.max(pm.sharePct, 3)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
