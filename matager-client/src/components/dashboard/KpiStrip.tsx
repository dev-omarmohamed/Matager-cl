"use client";

import React, { memo, useMemo, useState, useCallback } from "react";
import { useDash } from "@/lib/useDash";
import { useAuth } from "@/context/AuthContext";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { buildCashierUrl, buildStorefrontUrl } from "@/config/routes";
import {
  buildOverviewAnalytics,
  type DashboardSectionId,
  type DeltaMetric,
  type OverviewAnalytics,
  type OverviewTimeRange,
} from "./overview-analytics";
import { btnGhost, btnPrimary, focusRing } from "./ui/styles";

const MiniSparkline: React.FC<{
  values: number[];
  strokeColor: string;
}> = memo(({ values, strokeColor }) => {
  const safe = values.length >= 2 ? values : [0, ...values, 0];
  const max = Math.max(...safe, 1);
  const min = Math.min(...safe, 0);
  const span = Math.max(max - min, 1);
  const width = 76;
  const height = 24;
  const pad = 2;

  const pts = safe.map((v, i) => {
    const x = pad + (i / (safe.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const lastPt = pts[pts.length - 1]?.split(",") || ["74", "12"];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(" ")}
      />
      <circle cx={lastPt[0]} cy={lastPt[1]} r="2.2" fill={strokeColor} />
    </svg>
  );
});
MiniSparkline.displayName = "MiniSparkline";

interface KpiTileProps {
  title: string;
  value: string;
  delta: DeltaMetric;
  hint: string;
  icon: string;
  sparkValues: number[];
  accentColor: string;
  onClick?: () => void;
}

const KpiTile: React.FC<KpiTileProps> = memo(
  ({ title, value, delta, hint, icon, sparkValues, accentColor, onClick }) => {
    const deltaStyle =
      delta.direction === "up"
        ? "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] border border-[var(--color-status-green-border)]"
        : delta.direction === "down"
          ? "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)] border border-[var(--color-status-red-border)]"
          : "bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)] border border-[var(--color-border-subtle)]";

    const deltaIcon =
      delta.direction === "up"
        ? "bi-arrow-up-right"
        : delta.direction === "down"
          ? "bi-arrow-down-right"
          : "bi-dash";

    const inner = (
      <>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)] truncate">
            {title}
          </span>
          <span className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] group-hover:text-[var(--color-primary-light)] transition-colors shrink-0">
            <i className={`bi ${icon} text-xs`} aria-hidden="true" />
          </span>
        </div>

        <div className="mt-3.5 flex items-end justify-between gap-2">
          <p className="text-xl sm:text-2xl font-semibold font-mono leading-none text-[var(--color-text-primary)] tabular-nums tracking-[-0.03em] truncate">
            {value}
          </p>
          <MiniSparkline values={sparkValues} strokeColor={accentColor} />
        </div>

        <div className="mt-3 pt-2.5 border-t border-[var(--color-border-subtle)] flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--color-text-muted)] truncate">{hint}</span>
          <span
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0 ${deltaStyle}`}
          >
            <i className={`bi ${deltaIcon} text-[9px]`} aria-hidden="true" />
            <span>{delta.label}</span>
          </span>
        </div>
      </>
    );

    const cardCls = `bg-[var(--color-surface)] p-4 sm:p-5 min-w-0 flex flex-col justify-between group transition-colors duration-150 text-start ${
      onClick ? `cursor-pointer hover:bg-[var(--color-surface-elevated)] ${focusRing}` : ""
    }`;

    if (onClick) {
      return (
        <button type="button" onClick={onClick} className={cardCls}>
          {inner}
        </button>
      );
    }

    return <div className={cardCls}>{inner}</div>;
  },
);

KpiTile.displayName = "KpiTile";

export interface KpiStripProps {
  range?: OverviewTimeRange;
  onRangeChange?: (range: OverviewTimeRange) => void;
  analytics?: OverviewAnalytics;
  onNavigate?: (section: DashboardSectionId) => void;
}

export const KpiStrip: React.FC<KpiStripProps> = memo(
  ({ range: controlledRange, onRangeChange, analytics: providedAnalytics, onNavigate }) => {
    const { t, tr, locale } = useDash();
    const { user } = useAuth();
    const { orders, products, discounts, posNodes, teamMembers, storeConfig, storeId } =
      useStoreOwnerData();

    const [internalRange, setInternalRange] = useState<OverviewTimeRange>("30d");
    const [copied, setCopied] = useState(false);

    const range = controlledRange ?? internalRange;
    const handleRangeChange = useCallback(
      (next: OverviewTimeRange) => {
        if (onRangeChange) onRangeChange(next);
        else setInternalRange(next);
      },
      [onRangeChange],
    );

    const analytics = useMemo(
      () =>
        providedAnalytics ??
        buildOverviewAnalytics({
          orders,
          products,
          discounts,
          posNodes,
          teamMembers,
          storeConfig,
          range,
          locale,
        }),
      [
        providedAnalytics,
        orders,
        products,
        discounts,
        posNodes,
        teamMembers,
        storeConfig,
        range,
        locale,
      ],
    );

    const currency = storeConfig?.currency || "EGP";
    const resolvedStoreId = storeId || "peacock_store";
    const storefrontUrl = buildStorefrontUrl(resolvedStoreId);
    const cashierUrl = buildCashierUrl(resolvedStoreId);

    const handleCopyStoreLink = useCallback(() => {
      if (typeof window === "undefined") return;
      const fullUrl = storefrontUrl.startsWith("http")
        ? storefrontUrl
        : `${window.location.origin}${storefrontUrl}`;
      navigator.clipboard?.writeText(fullUrl).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      });
    }, [storefrontUrl]);

    const welcomeSubtitle = user?.name
      ? tr(
          `Welcome back, ${user.name} — here is your live store performance`,
          `أهلاً بك مجدداً، ${user.name} — إليك أداء متجرك المباشر`,
        )
      : t.welcome.subtitle;

    const rangeOptions: { id: OverviewTimeRange; label: string }[] = [
      { id: "7d", label: tr("7D", "٧ أيام") },
      { id: "30d", label: tr("30D", "٣٠ يوم") },
      { id: "90d", label: tr("90D", "٩٠ يوم") },
      { id: "all", label: tr("All", "الكل") },
    ];

    const translateDelta = (d: DeltaMetric): DeltaMetric => {
      if (d.label === "All time") return { ...d, label: tr("All time", "الإجمالي") };
      if (d.label === "New") return { ...d, label: tr("New", "جديد") };
      return d;
    };

    const revSpark = analytics.series.map((p) => p.revenue);
    const ordSpark = analytics.series.map((p) => p.orders);
    const aovSpark = analytics.series.map((p) => (p.orders > 0 ? Math.round(p.revenue / p.orders) : 0));

    const tiles: KpiTileProps[] = [
      {
        title:
          range === "all"
            ? tr("Total Revenue", "إجمالي الإيرادات")
            : tr("Gross Revenue", "إجمالي المبيعات"),
        value: `${currency} ${analytics.revenue.toLocaleString()}`,
        delta: translateDelta(analytics.deltas.revenue),
        hint: tr(
          `Today: ${currency} ${analytics.todayRevenue.toLocaleString()}`,
          `اليوم: ${currency} ${analytics.todayRevenue.toLocaleString()}`,
        ),
        icon: "bi-cash-coin",
        sparkValues: revSpark,
        accentColor: "var(--color-status-green)",
        onClick: onNavigate ? () => onNavigate("finance") : undefined,
      },
      {
        title: t.kpis.orders.title,
        value: analytics.ordersCount.toLocaleString(),
        delta: translateDelta(analytics.deltas.orders),
        hint: tr(
          `${analytics.fulfillment.fulfillmentRate}% fulfilled · ${analytics.todayOrders} today`,
          `تم تسليم ${analytics.fulfillment.fulfillmentRate}% · ${analytics.todayOrders} اليوم`,
        ),
        icon: "bi-bag-check",
        sparkValues: ordSpark,
        accentColor: "var(--color-primary-light)",
        onClick: onNavigate ? () => onNavigate("orders") : undefined,
      },
      {
        title: t.kpis.customers.title,
        value: analytics.customersCount.toLocaleString(),
        delta: translateDelta(analytics.deltas.customers),
        hint: tr(
          `${analytics.repeatRatePct}% repeat buyers (${analytics.repeatCustomersCount})`,
          `${analytics.repeatRatePct}% عملاء متكررون (${analytics.repeatCustomersCount})`,
        ),
        icon: "bi-people",
        sparkValues: ordSpark,
        accentColor: "var(--color-status-purple)",
        onClick: onNavigate ? () => onNavigate("customers") : undefined,
      },
      {
        title: t.kpis.cartValue.title,
        value: `${currency} ${analytics.aov.toLocaleString()}`,
        delta: translateDelta(analytics.deltas.aov),
        hint: tr(
          `Avg ${analytics.avgItemsPerOrder} items / order`,
          `متوسط ${analytics.avgItemsPerOrder} قطعة / طلب`,
        ),
        icon: "bi-cart3",
        sparkValues: aovSpark,
        accentColor: "var(--color-status-amber)",
        onClick: onNavigate ? () => onNavigate("finance") : undefined,
      },
    ];

    return (
      <section className="space-y-4">
        {/* Executive Header Row */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold font-heading tracking-tight text-[var(--color-text-primary)]">
                {t.welcome.title}
              </h1>
              {storeConfig?.store_name && storeConfig.store_name !== "My Store" && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-status-green)]" />
                  <span>{storeConfig.store_name}</span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-0.5">
              {welcomeSubtitle}
            </p>
          </div>

          {/* Timeframe Switcher + Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label={tr("Reporting period", "فترة التقرير")}
              className="inline-flex items-center p-0.5 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-border)]"
            >
              {rangeOptions.map((opt) => {
                const active = opt.id === range;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleRangeChange(opt.id)}
                    className={`px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[11px] font-semibold transition-colors ${focusRing} ${
                      active
                        ? "bg-[var(--color-btn-primary-bg)] text-[var(--color-btn-primary-text)] shadow-[var(--shadow-xs)]"
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleCopyStoreLink}
              className={`${btnGhost} !py-1.5 !px-2.5`}
              title={tr("Copy Storefront URL", "نسخ رابط المتجر")}
            >
              <i
                className={`bi ${copied ? "bi-check2 text-[var(--color-status-green)]" : "bi-link-45deg"} text-xs`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {copied ? tr("Copied", "تم النسخ") : tr("Share Store", "مشاركة المتجر")}
              </span>
            </button>

            <a
              href={cashierUrl}
              target="_blank"
              rel="noreferrer"
              className={`${btnGhost} !py-1.5 !px-2.5`}
            >
              <i className="bi bi-pc-display text-xs text-[var(--color-primary-light)]" aria-hidden="true" />
              <span className="hidden sm:inline">{tr("Open POS", "فتح الكاشير")}</span>
            </a>

            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("catalog")}
                className={`${btnPrimary} !py-1.5 !px-3`}
              >
                <i className="bi bi-plus-lg text-xs" aria-hidden="true" />
                <span>{tr("Add Product", "إضافة منتج")}</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Dynamic KPI Ledger Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px overflow-hidden rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-border)] shadow-[var(--shadow-glass-card)] w-full">
          {tiles.map((tile) => (
            <KpiTile key={tile.icon} {...tile} />
          ))}
        </div>
      </section>
    );
  },
);

KpiStrip.displayName = "KpiStrip";
