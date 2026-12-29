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

const BLUE_PRIMARY = "var(--color-primary-light)";
const BLUE_TINT_BG = "color-mix(in srgb, var(--color-primary-light) 12%, transparent)";
const BLUE_TINT_BORDER = "color-mix(in srgb, var(--color-primary-light) 28%, transparent)";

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
  badge?: string;
  livePulse?: boolean;
  onClick?: () => void;
}

const HubKpiTile: React.FC<HubKpiTileProps> = ({
  title,
  value,
  subtitle,
  icon,
  badge,
  livePulse,
  onClick,
}) => {
  const inner = (
    <>
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <span className="flex items-center gap-1.5 min-w-0">
          {livePulse && (
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse"
              style={{ backgroundColor: BLUE_PRIMARY }}
            />
          )}
          <span
            title={title}
            className="text-[10px] font-semibold tracking-[0.04em] text-[var(--color-text-muted)] truncate"
          >
            {title}
          </span>
        </span>
        <i
          className={`bi ${icon} text-xs shrink-0 text-[var(--color-primary-light)]`}
          aria-hidden="true"
        />
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-2">
        <p className="text-xl font-bold font-heading leading-none text-[var(--color-text-primary)] tabular-nums">
          {value}
        </p>
        {badge && (
          <span
            className="px-1.5 py-0.5 rounded text-[9.5px] font-bold border shrink-0"
            style={{
              backgroundColor: BLUE_TINT_BG,
              borderColor: BLUE_TINT_BORDER,
              color: BLUE_PRIMARY,
            }}
          >
            {badge}
          </span>
        )}
      </div>

      <p className="mt-1.5 text-[10.5px] text-[var(--color-text-muted)] truncate">
        {subtitle}
      </p>
    </>
  );

  const cls = `bg-[var(--color-surface)] px-3.5 py-3 min-w-0 flex flex-col justify-between text-start transition-colors ${onClick
    ? `cursor-pointer hover:bg-[color-mix(in_srgb,var(--color-primary-light)_6%,var(--color-surface-elevated))] ${focusRing}`
    : ""
    }`;

  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
};

export interface OverviewPanelProps {
  range?: OverviewTimeRange;
  analytics?: OverviewAnalytics;
  onNavigate?: (section: DashboardSectionId) => void;
}

/**
 * Executive Merchant Overview:
 * 1. Sales & Omnichannel Performance Chart + Payment Methods
 * 2. Combined Operations Hub, Fulfillment Pipeline, Domain & Plan/Storage
 * 3. Standalone Store Launch Readiness Card
 * 4. Business Intelligence Grid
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
      title: stripLeadingNumber(t.actionHub.pendingOrders),
      value: pendingOrdersCount,
      subtitle:
        pendingOrdersCount > 0
          ? t.actionHub.pendingDesc
          : tr("All caught up", "لا توجد طلبات معلقة"),
      icon: "bi-clock-history",
      badge: pendingOrdersCount > 0 ? tr("Action", "إجراء") : undefined,
      onClick: () => navigate("orders"),
    },
    {
      title: tr("Low / Out of Stock", "مخزون منخفض / نافد"),
      value: restockCount,
      subtitle: tr(
        `${analytics.inventory.outOfStockCount} out · ${analytics.inventory.lowStockCount} low`,
        `${analytics.inventory.outOfStockCount} نافد · ${analytics.inventory.lowStockCount} منخفض`,
      ),
      icon: "bi-box-seam",
      badge: restockCount > 0 ? tr("Restock", "تزويد") : undefined,
      onClick: () => navigate("catalog"),
    },
    {
      title: tr("Returns & Cancelled", "المرتجعات والملغاة"),
      value: cancelledOrdersCount,
      subtitle: tr(
        `${analytics.fulfillment.cancellationRate}% cancellation rate`,
        `نسبة الإلغاء ${analytics.fulfillment.cancellationRate}%`,
      ),
      icon: "bi-arrow-return-left",
      onClick: () => navigate("orders"),
    },
    {
      title: tr("Active POS Nodes", "نقاط البيع النشطة"),
      value: `${analytics.activePosCount}/${analytics.totalPosCount}`,
      subtitle: tr(
        `${currency} ${analytics.channelSplit.posRevenue.toLocaleString()} POS sales`,
        `مبيعات الكاشير ${currency} ${analytics.channelSplit.posRevenue.toLocaleString()}`,
      ),
      icon: "bi-pc-display",
      badge: analytics.activePosCount > 0 ? tr("Live", "متصل") : undefined,
      livePulse: analytics.activePosCount > 0,
      onClick: () => navigate("store"),
    },
  ];

  const { fulfillment, readiness } = analytics;
  const pipeTotal = Math.max(fulfillment.total, 1);
  const pipelineSegments = [
    { key: "pending", label: tr("Pending", "قيد الانتظار"), count: fulfillment.pending, alpha: 0.35 },
    { key: "accepted", label: tr("Accepted", "مقبول"), count: fulfillment.accepted, alpha: 0.55 },
    { key: "shipped", label: tr("Shipped", "تم الشحن"), count: fulfillment.shipped, alpha: 0.75 },
    { key: "delivered", label: tr("Delivered", "تم التوصيل"), count: fulfillment.delivered, alpha: 1 },
    { key: "cancelled", label: tr("Cancelled", "ملغي"), count: fulfillment.cancelled, alpha: 0.22 },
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
    <div className="space-y-3 sm:space-y-4">
      {/* 1. Interactive Sales Trend + Omnichannel & Payment Mix */}
      <OverviewSalesChart analytics={analytics} currency={currency} />

      {/* 2. Combined Operations Hub, Pipeline, Domain & Plan/Storage */}
      <section className={`${surface} overflow-hidden`}>
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] divide-y xl:divide-y-0 xl:divide-x rtl:xl:divide-x-reverse divide-[var(--color-border-subtle)]">
          {/* Left: Action Hub + Pipeline + Domain */}
          <div className="divide-y divide-[var(--color-border-subtle)] flex flex-col">
            <div className="p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className={eyebrow}>{t.actionHub.title}</h3>
                <span className="text-[10.5px] font-medium text-[var(--color-primary-light)]">
                  {tr("Click any tile to act", "اضغط على أي بطاقة للانتقال")}
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--color-border-subtle)] rounded-lg overflow-hidden ring-1 ring-[var(--color-border-subtle)]">
                {hubTiles.map((tile, idx) => (
                  <HubKpiTile key={idx} {...tile} />
                ))}
              </div>
            </div>

            {/* Fulfillment Pipeline */}
            <div className="px-3.5 sm:px-4 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {tr("Order Fulfillment Pipeline", "مسار تنفيذ الطلبات")}
                </span>
                <span className="text-[11px] font-bold tabular-nums text-[var(--color-primary-light)]">
                  {fulfillment.fulfillmentRate}% {tr("Fulfilled", "مكتمل")}
                </span>
              </div>

              <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)] flex">
                {fulfillment.total > 0 ? (
                  pipelineSegments.map((seg) =>
                    seg.count > 0 ? (
                      <div
                        key={seg.key}
                        className="h-full transition-[width] duration-500"
                        style={{
                          width: `${(seg.count / pipeTotal) * 100}%`,
                          backgroundColor: `color-mix(in srgb, ${BLUE_PRIMARY} ${Math.round(seg.alpha * 100)}%, transparent)`,
                        }}
                      />
                    ) : null,
                  )
                ) : (
                  <div
                    className="h-full w-full"
                    style={{ backgroundColor: "color-mix(in srgb, var(--color-primary-light) 18%, transparent)" }}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                {pipelineSegments.map((seg) => (
                  <span
                    key={seg.key}
                    className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${BLUE_PRIMARY} ${Math.round(seg.alpha * 100)}%, transparent)`,
                      }}
                    />
                    <span>{seg.label}</span>
                    <strong className="text-[var(--color-text-primary)] tabular-nums">
                      {seg.count}
                    </strong>
                  </span>
                ))}
              </div>
            </div>

            {/* Domain Bar */}
            <div className="px-3.5 sm:px-4 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 bg-[color-mix(in_srgb,var(--color-primary-light)_3%,var(--color-surface))]">
              <div className="flex items-center gap-2 min-w-0">
                <i className="bi bi-globe2 text-sm text-[var(--color-primary-light)] shrink-0" aria-hidden="true" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] shrink-0">
                  {t.actionHub.defaultDomain}:
                </span>
                <span
                  dir="ltr"
                  className="text-xs font-semibold text-[var(--color-text-primary)] select-all truncate"
                >
                  {currentDomain}
                </span>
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

          {/* Right: Balanced Plan, Quota & Storage */}
          <div className="p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={eyebrow}>{t.plan.currentPlan}</span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border"
                    style={{
                      backgroundColor: BLUE_TINT_BG,
                      borderColor: BLUE_TINT_BORDER,
                      color: BLUE_PRIMARY,
                    }}
                  >
                    {subscription?.status || t.plan.statusActive}
                  </span>
                </div>
                <a href="/landing#pricing" className={`${btnGhost} !py-1 !px-2.5 !text-[11px]`}>
                  {t.plan.upgradeButton}
                </a>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <h4 className="text-2xl font-bold font-heading tracking-tight text-[var(--color-text-primary)]">
                  {planName}
                </h4>
                <span dir="ltr" className="text-[11px] font-mono text-[var(--color-text-muted)]">
                  {tr("Ends", "ينتهي")}: {endsDate}
                </span>
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-[var(--color-border-subtle)]">
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="text-[var(--color-text-secondary)]">
                    <strong className="font-mono text-[var(--color-text-primary)]">{usageCount}</strong>{" "}
                    / {maxCapacity} {tr("products connected", "منتج متصل")}
                  </span>
                  <span className="font-mono font-bold text-[var(--color-primary-light)]">
                    {usagePct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-primary-light)] transition-[width] duration-500"
                    style={{ width: `${usagePct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                  <span className="flex items-center gap-1.5 text-[var(--color-text-secondary)] truncate">
                    <i className="bi bi-hdd text-[var(--color-primary-light)] text-xs" />
                    <span>
                      {tr("Storage", "المساحة")}:{" "}
                      <strong dir="ltr" className="font-mono text-[var(--color-text-primary)]">
                        {storageStats.formattedUsed}
                      </strong>{" "}
                      / <span dir="ltr">{storageStats.formattedMax}</span>
                    </span>
                  </span>
                  <span className="text-[10.5px] font-mono text-[var(--color-text-muted)] shrink-0">
                    {storageStats.imageCount} {tr("img", "صورة")} · {storageStats.pdfCount} PDF ({storageStats.storagePct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-primary-light)] transition-[width] duration-500"
                    style={{ width: `${storageStats.storagePct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Standalone Store Launch Readiness Card */}
      <section className={`${surface} p-3.5 sm:p-4`}>
        <button
          type="button"
          onClick={() => setChecklistOpen((v) => !v)}
          className={`w-full flex items-center justify-between gap-2 text-start rounded-lg ${focusRing}`}
        >
          <span className="flex items-center gap-2">
            <i
              className={`bi ${readiness.pct === 100 ? "bi-patch-check-fill" : "bi-list-check"
                } text-sm text-[var(--color-primary-light)]`}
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
              className={`bi bi-chevron-down text-[10px] transition-transform duration-200 ${checklistOpen ? "rotate-180" : ""
                }`}
              aria-hidden="true"
            />
          </span>
        </button>

        <Collapse open={checklistOpen}>
          <div className="mt-2.5 pt-2.5 border-t border-[var(--color-border-subtle)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5">
            {readiness.items.map((item) => {
              const meta = readinessLabels[item.id];
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-[11px] py-0.5"
                >
                  <span
                    className={`flex items-center gap-2 min-w-0 ${item.done
                      ? "text-[var(--color-text-muted)] line-through"
                      : "text-[var(--color-text-secondary)]"
                      }`}
                  >
                    <i
                      className={`bi ${item.done
                        ? "bi-check-circle-fill text-[var(--color-primary-light)]"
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
      </section>

      {/* 4. Business Intelligence & Live Operations Grid */}
      <OverviewInsightsGrid analytics={analytics} currency={currency} onNavigate={navigate} />
    </div>
  );
};