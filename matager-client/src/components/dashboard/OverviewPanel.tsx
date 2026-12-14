"use client";

import React, { useState, useMemo } from "react";
import { useDash } from "@/lib/useDash";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { Collapse } from "./ui/Collapse";
import { OverviewSalesChart } from "./OverviewSalesChart";
import { OverviewInsightsGrid } from "./OverviewInsightsGrid";
import {
  buildOverviewAnalytics,
  type DashboardSectionId,
  type OverviewAnalytics,
  type OverviewTimeRange,
} from "./overview-analytics";
import { surface, divider, eyebrow, btnPrimary, btnGhost, focusRing } from "./ui/styles";

/* Strip leading numbers from translation strings (e.g. "14 Pending Orders" -> "Pending Orders") */
const stripLeadingNumber = (s: string) => s.replace(/^\s*\d+\s*/, "");

/* Format byte sizes cleanly into KB / MB / GB */
const formatStorageBytes = (bytes: number): string => {
  if (bytes <= 0) return "0 MB";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

/* Estimate exact byte footprint of uploaded data URLs, remote images, and attached PDF manuals */
const estimateAssetBytes = (urlOrData: unknown): number => {
  if (typeof urlOrData !== "string" || !urlOrData.trim()) return 0;
  const val = urlOrData.trim();

  if (val.startsWith("data:")) {
    const base64Part = val.split(",")[1] || "";
    return Math.ceil((base64Part.length * 3) / 4);
  }
  if (/\.pdf($|\?)/i.test(val)) return 450 * 1024;
  if (/^(https?:\/\/|\/)/i.test(val)) return 240 * 1024;

  return 0;
};

interface HubKpiTileProps {
  title: string;
  value: string | number;
  subtitle: string;
  icon: string;
  index: number;
  tone?: "default" | "amber" | "red" | "green";
  badge?: string;
  livePulse?: boolean;
  onClick?: () => void;
}

const HubKpiTile: React.FC<HubKpiTileProps> = ({
  title,
  value,
  subtitle,
  icon,
  index,
  tone = "default",
  badge,
  livePulse,
  onClick,
}) => {
  const marginClasses =
    index === 1
      ? "-ms-px"
      : index === 2
        ? "-mt-px sm:mt-0 sm:-ms-px"
        : index === 3
          ? "-ms-px -mt-px sm:mt-0"
          : "";

  const iconToneCls =
    tone === "amber"
      ? "text-[var(--color-status-amber)]"
      : tone === "red"
        ? "text-[var(--color-status-red)]"
        : tone === "green"
          ? "text-[var(--color-status-green)]"
          : "text-[var(--color-text-muted)] group-hover:text-[var(--color-primary-light)]";

  const badgeToneCls =
    tone === "amber"
      ? "bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] border-[var(--color-status-amber-border)]"
      : tone === "red"
        ? "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)] border-[var(--color-status-red-border)]"
        : "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] border-[var(--color-status-green-border)]";

  const baseClasses = `glass-panel bg-[var(--color-glass-card-bg)] border border-[var(--color-glass-card-border)] transition-colors duration-200 ease-out p-3.5 sm:p-4 min-w-0 flex flex-col justify-between group rounded-none text-start ${marginClasses} ${
    onClick ? `cursor-pointer hover:bg-[color-mix(in_srgb,var(--color-surface-elevated)_70%,transparent)] ${focusRing}` : ""
  }`;

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 min-w-0">
          {livePulse && (
            <span className="w-2 h-2 rounded-full shrink-0 bg-[var(--color-status-green)] animate-pulse" />
          )}
          <span className="text-[10px] font-semibold ltr:uppercase ltr:tracking-[0.09em] text-[var(--color-text-muted)] font-subtitle truncate">
            {title}
          </span>
        </span>
        <span
          className={`w-7 h-7 rounded-lg flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] transition-colors shrink-0 ${iconToneCls}`}
        >
          <i className={`bi ${icon} text-xs`} aria-hidden="true" />
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xl sm:text-2xl font-bold font-heading leading-none text-[var(--color-text-primary)] tabular-nums truncate">
            {value}
          </p>
          <p className="text-[10px] font-subtitle text-[var(--color-text-muted)] mt-1.5 truncate">
            {subtitle}
          </p>
        </div>

        {badge && (
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold font-ui border shrink-0 ${badgeToneCls}`}
          >
            <span>{badge}</span>
          </span>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClasses}>
        {content}
      </button>
    );
  }

  return <div className={baseClasses}>{content}</div>;
};

export interface OverviewPanelProps {
  range?: OverviewTimeRange;
  analytics?: OverviewAnalytics;
  onNavigate?: (section: DashboardSectionId) => void;
}

/**
 * Executive Merchant Overview:
 * 1. Sales & Omnichannel Performance Chart + Payment Methods
 * 2. Actionable Operations Hub + Fulfillment Pipeline + Plan & Storage Counter + Readiness Checklist
 * 3. Business Intelligence Grid (Top Products, Inventory Health, Recent Orders, POS & Promos)
 */
export const OverviewPanel: React.FC<OverviewPanelProps> = ({
  range = "30d",
  analytics: providedAnalytics,
  onNavigate,
}) => {
  const { t, tr, locale } = useDash();
  const { orders, storeConfig, subscription, products, discounts, posNodes, teamMembers } =
    useStoreOwnerData();
  const [checklistOpen, setChecklistOpen] = useState(true);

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
  const currentDomain = storeConfig?.subdomain || t.actionHub.domainValue;

  const planId = (subscription?.plan_id || "pro").toLowerCase();
  const planName = subscription?.plan_id ? subscription.plan_id.toUpperCase() : t.plan.planName;
  const endsDate = subscription?.end_date
    ? new Date(subscription.end_date).toLocaleDateString()
    : t.plan.endsDate;

  const usageCount = products.length;
  const maxCapacity = planId === "enterprise" ? 5000 : planId === "pro" ? 500 : 100;
  const usagePct = Math.min(100, Math.round((usageCount / maxCapacity) * 100));

  const storageStats = useMemo(() => {
    const uniqueAssets = new Set<string>();
    let imageCount = 0;
    let pdfCount = 0;
    let totalBytes = 0;

    (products || []).forEach((prod: any) => {
      const candidates: string[] = [];
      if (prod?.image) candidates.push(prod.image);
      if (Array.isArray(prod?.images)) candidates.push(...prod.images);
      if (prod?.attachedManual) candidates.push(prod.attachedManual);

      if (Array.isArray(prod?.variants)) {
        prod.variants.forEach((v: any) => {
          if (v?.mainImage) candidates.push(v.mainImage);
          if (v?.imageUrl) candidates.push(v.imageUrl);
          if (v?.colorRefImage) candidates.push(v.colorRefImage);
          if (Array.isArray(v?.imageUrls)) candidates.push(...v.imageUrls);
        });
      }

      candidates.forEach((asset) => {
        if (typeof asset !== "string" || !asset.trim()) return;
        const clean = asset.trim();
        if (uniqueAssets.has(clean)) return;
        uniqueAssets.add(clean);

        const bytes = estimateAssetBytes(clean);
        if (bytes > 0) {
          totalBytes += bytes;
          if (/\.pdf($|\?)/i.test(clean) || clean.startsWith("data:application/pdf")) {
            pdfCount += 1;
          } else {
            imageCount += 1;
          }
        }
      });
    });

    const maxStorageBytes =
      planId === "enterprise"
        ? 10 * 1024 * 1024 * 1024
        : planId === "pro"
          ? 2 * 1024 * 1024 * 1024
          : 500 * 1024 * 1024;

    const storagePct = Math.min(
      100,
      Math.max(totalBytes > 0 ? 1 : 0, Math.round((totalBytes / maxStorageBytes) * 100)),
    );

    return {
      totalBytes,
      maxStorageBytes,
      formattedUsed: formatStorageBytes(totalBytes),
      formattedMax: formatStorageBytes(maxStorageBytes),
      storagePct,
      imageCount,
      pdfCount,
    };
  }, [products, planId]);

  const navigate = (target: DashboardSectionId) => {
    if (onNavigate) {
      onNavigate(target);
    } else if (typeof window !== "undefined") {
      window.location.hash = target;
    }
  };

  const pendingOrdersCount = orders.filter((o) => o.status === "Pending").length;
  const cancelledOrdersCount = orders.filter((o) => o.status === "Cancelled").length;
  const restockCount = analytics.inventory.lowStockCount + analytics.inventory.outOfStockCount;

  const hubTiles: HubKpiTileProps[] = [
    {
      index: 0,
      title: stripLeadingNumber(t.actionHub.pendingOrders),
      value: pendingOrdersCount,
      subtitle: pendingOrdersCount > 0 ? t.actionHub.pendingDesc : tr("All caught up", "لا توجد طلبات معلقة"),
      icon: "bi-clock-history",
      tone: pendingOrdersCount > 0 ? "amber" : "default",
      badge: pendingOrdersCount > 0 ? tr("Action", "إجراء") : undefined,
      onClick: () => navigate("orders"),
    },
    {
      index: 1,
      title: tr("Low / Out of Stock", "مخزون منخفض / نافد"),
      value: restockCount,
      subtitle: tr(
        `${analytics.inventory.outOfStockCount} out · ${analytics.inventory.lowStockCount} low`,
        `${analytics.inventory.outOfStockCount} نافد · ${analytics.inventory.lowStockCount} منخفض`,
      ),
      icon: "bi-box-seam",
      tone: analytics.inventory.outOfStockCount > 0 ? "red" : restockCount > 0 ? "amber" : "default",
      badge: restockCount > 0 ? tr("Restock", "تزويد") : undefined,
      onClick: () => navigate("catalog"),
    },
    {
      index: 2,
      title: tr("Returns & Cancelled", "المرتجعات والملغاة"),
      value: cancelledOrdersCount,
      subtitle: tr(
        `${analytics.fulfillment.cancellationRate}% cancellation rate`,
        `نسبة الإلغاء ${analytics.fulfillment.cancellationRate}%`,
      ),
      icon: "bi-arrow-return-left",
      tone: cancelledOrdersCount > 0 ? "red" : "default",
      onClick: () => navigate("orders"),
    },
    {
      index: 3,
      title: tr("Active POS Nodes", "نقاط البيع النشطة"),
      value: `${analytics.activePosCount}/${analytics.totalPosCount}`,
      subtitle: tr(
        `${currency} ${analytics.channelSplit.posRevenue.toLocaleString()} POS sales`,
        `مبيعات الكاشير ${currency} ${analytics.channelSplit.posRevenue.toLocaleString()}`,
      ),
      icon: "bi-pc-display",
      tone: analytics.activePosCount > 0 ? "green" : "default",
      badge: analytics.activePosCount > 0 ? tr("Live", "متصل") : undefined,
      livePulse: analytics.activePosCount > 0,
      onClick: () => navigate("store"),
    },
  ];

  const { fulfillment, readiness } = analytics;
  const pipeTotal = Math.max(fulfillment.total, 1);
  const pipelineSegments = [
    {
      key: "pending",
      label: tr("Pending", "قيد الانتظار"),
      count: fulfillment.pending,
      barCls: "bg-[var(--color-status-amber)]",
      dotCls: "bg-[var(--color-status-amber)]",
    },
    {
      key: "accepted",
      label: tr("Accepted", "مقبول"),
      count: fulfillment.accepted,
      barCls: "bg-[var(--color-primary-light)]",
      dotCls: "bg-[var(--color-primary-light)]",
    },
    {
      key: "shipped",
      label: tr("Shipped", "تم الشحن"),
      count: fulfillment.shipped,
      barCls: "bg-[var(--color-status-purple)]",
      dotCls: "bg-[var(--color-status-purple)]",
    },
    {
      key: "delivered",
      label: tr("Delivered", "تم التوصيل"),
      count: fulfillment.delivered,
      barCls: "bg-[var(--color-status-green)]",
      dotCls: "bg-[var(--color-status-green)]",
    },
    {
      key: "cancelled",
      label: tr("Cancelled", "ملغي"),
      count: fulfillment.cancelled,
      barCls: "bg-[var(--color-status-red)]",
      dotCls: "bg-[var(--color-status-red)]",
    },
  ];

  const readinessLabels: Record<string, { label: string; cta: string }> = {
    profile: {
      label: tr("Configure store identity & domain", "إعداد هوية المتجر والنطاق"),
      cta: tr("Settings", "الإعدادات"),
    },
    catalog: {
      label: tr("Publish your first product", "نشر منتجك الأول"),
      cta: tr("Catalog", "الكتالوج"),
    },
    pos: {
      label: tr("Connect a POS cashier terminal", "ربط نقطة بيع كاشير"),
      cta: tr("POS", "الكاشير"),
    },
    discount: {
      label: tr("Launch a promo code or sale", "إنشاء كود خصم أو عرض"),
      cta: tr("Discounts", "الخصومات"),
    },
    team: {
      label: tr("Invite staff or cashiers", "دعوة فريق العمل أو الكاشير"),
      cta: tr("Team", "الفريق"),
    },
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. Interactive Sales Trend + Omnichannel & Payment Mix */}
      <OverviewSalesChart analytics={analytics} currency={currency} />

      {/* 2. Immediate Action Hub, Fulfillment Pipeline & Plan/Storage */}
      <section className={`${surface} overflow-hidden`}>
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,3.2fr)_minmax(0,2fr)]">
          {/* Left: Actionable Operations Hub + Fulfillment Pipeline + Domain */}
          <div className="p-4 sm:p-5 lg:p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className={eyebrow}>{t.actionHub.title}</h3>
                <span className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                  {tr("Click any tile to act", "اضغط على أي بطاقة للانتقال")}
                </span>
              </div>

              <div className="rounded-[16px] overflow-hidden w-full border border-[var(--color-glass-card-border)]">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-0 w-full">
                  {hubTiles.map((tile) => (
                    <HubKpiTile key={tile.index} {...tile} />
                  ))}
                </div>
              </div>
            </div>

            {/* Order Fulfillment Pipeline Strip */}
            <div className="px-3.5 py-3 rounded-xl bg-[color-mix(in_srgb,var(--color-surface-elevated)_70%,transparent)] border border-[var(--color-border-subtle)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {tr("Order Fulfillment Pipeline", "مسار تنفيذ الطلبات")}
                </span>
                <span className="text-[11px] font-bold text-[var(--color-status-green)] tabular-nums">
                  {fulfillment.fulfillmentRate}% {tr("Fulfilled", "مكتمل")}
                </span>
              </div>

              <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--color-surface)] border border-[var(--color-border-subtle)] flex">
                {fulfillment.total > 0 ? (
                  pipelineSegments.map((seg) =>
                    seg.count > 0 ? (
                      <div
                        key={seg.key}
                        className={`h-full ${seg.barCls} transition-[width] duration-500`}
                        style={{ width: `${(seg.count / pipeTotal) * 100}%` }}
                        title={`${seg.label}: ${seg.count}`}
                      />
                    ) : null,
                  )
                ) : (
                  <div className="h-full w-full bg-[color-mix(in_srgb,var(--color-border-subtle)_30%,transparent)]" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                {pipelineSegments.map((seg) => (
                  <span
                    key={seg.key}
                    className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]"
                  >
                    <span className={`w-2 h-2 rounded-full ${seg.dotCls}`} />
                    <span>{seg.label}</span>
                    <strong className="text-[var(--color-text-primary)] tabular-nums">
                      {seg.count}
                    </strong>
                  </span>
                ))}
              </div>
            </div>

            {/* Integrated Domain Bar */}
            <div className="px-3.5 py-2.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-lg flex items-center justify-center bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)] text-[var(--color-primary-light)] shrink-0">
                  <i className="bi bi-globe2 text-sm" aria-hidden="true" />
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] font-subtitle">
                    {t.actionHub.defaultDomain}
                  </p>
                  <p
                    dir="ltr"
                    className="text-xs sm:text-sm font-medium text-[var(--color-text-primary)] select-all truncate text-start mt-0.5"
                  >
                    {currentDomain}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate("store")}
                className={`${btnPrimary} !py-1.5 !px-3 !text-xs shrink-0`}
              >
                {t.actionHub.requestDomain}
              </button>
            </div>
          </div>

          {/* Right: Current Plan, Product Quota & Live Media Storage Counter */}
          <div
            className={`p-4 sm:p-5 lg:p-6 border-t xl:border-t-0 xl:border-s ${divider} flex flex-col justify-between gap-3.5`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={eyebrow}>{t.plan.currentPlan}</span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)] text-[var(--color-primary-light)] border border-[color-mix(in_srgb,var(--color-primary-light)_20%,transparent)]">
                    {subscription?.status || t.plan.statusActive}
                  </span>
                </div>
                <span
                  dir="ltr"
                  className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0"
                >
                  {endsDate}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-3">
                <h4 className="text-base sm:text-xl font-bold font-heading text-[var(--color-text-primary)] truncate">
                  {planName}
                </h4>
                <a href="/landing#pricing" className={btnGhost}>
                  {t.plan.upgradeButton}
                </a>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between text-[11px] font-subtitle mb-1">
                  <span className="text-[var(--color-text-secondary)]">
                    {usageCount} / {maxCapacity} {tr("products connected", "منتج متصل")}
                  </span>
                  <span className="font-mono font-bold text-[var(--color-text-primary)]">
                    {usagePct}%
                  </span>
                </div>
                <div
                  className={`h-1.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)] border ${divider}`}
                  role="progressbar"
                  aria-valuenow={usagePct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-[var(--color-primary-light)] transition-[width] duration-500"
                    style={{ width: `${usagePct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-subtitle mb-1">
                  <span className="flex items-center gap-1.5 text-[var(--color-text-secondary)] truncate">
                    <i className="bi bi-hdd text-[var(--color-primary-light)] text-xs" />
                    <span>
                      {tr("Storage Used:", "المساحة المستخدمة:")}{" "}
                      <strong dir="ltr" className="text-[var(--color-text-primary)] font-mono">
                        {storageStats.formattedUsed}
                      </strong>{" "}
                      / <span dir="ltr">{storageStats.formattedMax}</span>
                    </span>
                  </span>
                  <span className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0">
                    {storageStats.imageCount} {tr("img", "صورة")} · {storageStats.pdfCount}{" "}
                    {tr("PDF", "ملف")} ({storageStats.storagePct}%)
                  </span>
                </div>
                <div
                  className={`h-1.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)] border ${divider}`}
                  role="progressbar"
                  aria-valuenow={storageStats.storagePct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ${
                      storageStats.storagePct > 85
                        ? "bg-[var(--color-status-red)]"
                        : "bg-[var(--color-status-green)]"
                    }`}
                    style={{ width: `${storageStats.storagePct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Store Readiness Mini-Progress */}
            <div className={`pt-3 border-t ${divider}`}>
              <button
                type="button"
                onClick={() => setChecklistOpen((v) => !v)}
                className={`w-full flex items-center justify-between gap-2 text-start rounded-lg ${focusRing}`}
              >
                <span className="flex items-center gap-2">
                  <i
                    className={`bi ${
                      readiness.pct === 100
                        ? "bi-patch-check-fill text-[var(--color-status-green)]"
                        : "bi-list-check text-[var(--color-primary-light)]"
                    } text-sm`}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-bold text-[var(--color-text-primary)]">
                    {tr("Store Launch Readiness", "جاهزية إطلاق المتجر")}
                  </span>
                </span>
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-primary-light)] tabular-nums">
                  <span>
                    {readiness.completedCount}/{readiness.totalCount} ({readiness.pct}%)
                  </span>
                  <i
                    className={`bi bi-chevron-down text-[10px] transition-transform duration-200 ${
                      checklistOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </span>
              </button>

              <Collapse open={checklistOpen}>
                <div className="mt-2.5 space-y-1.5">
                  {readiness.items.map((item) => {
                    const meta = readinessLabels[item.id];
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-[11px] py-1"
                      >
                        <span
                          className={`flex items-center gap-2 min-w-0 ${
                            item.done
                              ? "text-[var(--color-text-muted)] line-through"
                              : "text-[var(--color-text-secondary)]"
                          }`}
                        >
                          <i
                            className={`bi ${
                              item.done
                                ? "bi-check-circle-fill text-[var(--color-status-green)]"
                                : "bi-circle text-[var(--color-border)]"
                            } text-xs shrink-0`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{meta?.label || item.id}</span>
                        </span>
                        {!item.done && (
                          <button
                            type="button"
                            onClick={() => navigate(item.targetSection)}
                            className="text-[10px] font-bold text-[var(--color-primary-light)] hover:underline shrink-0"
                          >
                            {meta?.cta || tr("Open", "فتح")}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Collapse>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Business Intelligence & Live Operations Grid */}
      <OverviewInsightsGrid analytics={analytics} currency={currency} onNavigate={navigate} />
    </div>
  );
};
