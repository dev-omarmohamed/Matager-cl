"use client";

import React, { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { StoreOwnerDataProvider } from "@/context/StoreOwnerDataContext";
import { buildCashierUrl, buildStorefrontUrl, buildStudioUrl } from "@/config/routes";
import { DashboardLanguageProvider } from "@/lib/i18n";
import { useDash } from "@/lib/useDash";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { DashboardModalProvider } from "@/components/dashboard/DashboardModalContext";
import { TopNav } from "@/components/dashboard/TopNav";
import { EmailVerificationBanner } from "@/components/auth/EmailVerificationBanner";
import { KpiStrip } from "@/components/dashboard/KpiStrip";
import { OverviewPanel } from "@/components/dashboard/OverviewPanel";
import {
  buildOverviewAnalytics,
  type OverviewTimeRange,
} from "@/components/dashboard/overview-analytics";
import { RecentOrders } from "@/components/dashboard/RecentOrders";
import { InventoryPanel } from "@/components/dashboard/InventoryPanel";
import { WholesalerPanel } from "@/components/dashboard/WholesalerPanel";
import { Discounts } from "@/components/dashboard/Discounts";
import { FinancePanel } from "@/components/dashboard/FinancePanel";
import { CustomersPanel } from "@/components/dashboard/CustomersPanel";
import { StoreCashierSettingsHub } from "@/components/dashboard/settings/StoreCashierSettingsHub";
import { FeatureConfigPanel } from "@/components/dashboard/FeatureConfigPanel";
import { BuilderDashboardHub } from "@/components/dashboard/BuilderDashboardHub";
import { MarketingHub } from "@/components/dashboard/MarketingHub";
import { AppMarketplaceHub } from "@/components/dashboard/AppMarketplaceHub";
import { ReportStudio } from "@/components/reports/ReportStudio";
import { FeatureConfigProvider, useFeatureConfig } from "@/context/FeatureConfigContext";
import { ReportCenterProvider, useReportCenter } from "@/context/ReportCenterContext";
import type { ReportType } from "@/lib/report-service";
import { btnGhost, focusRing, scrollNone } from "@/components/dashboard/ui/styles";
import { WorkspaceSkeleton } from "@/components/ui/Skeleton";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Tooltip } from "@/components/dashboard/ui/tooltip";

type SectionId =
  | "overview"
  | "orders"
  | "catalog"
  | "finance"
  | "customers"
  | "marketing"
  | "apps"
  | "builder"
  | "store"
  | "reports"
  | "features";
const SECTION_IDS: SectionId[] = [
  "overview",
  "orders",
  "catalog",
  "finance",
  "customers",
  "marketing",
  "apps",
  "builder",
  "store",
  "reports",
  "features",
];

const SECTION_FEATURE_KEY: Record<SectionId, string> = {
  overview: "dashboard.overview",
  orders: "dashboard.orders",
  catalog: "dashboard.catalog",
  finance: "dashboard.finance",
  customers: "dashboard.customers",
  marketing: "dashboard.overview",
  apps: "dashboard.overview",
  builder: "dashboard.builder",
  store: "dashboard.store",
  reports: "dashboard.reports",
  features: "dashboard.feature_config",
};

const SECTION_DEFAULT_REPORT: Partial<Record<SectionId, ReportType>> = {
  overview: "EXECUTIVE_SUMMARY",
  orders: "SALES_ORDERS",
  catalog: "INVENTORY_VALUATION",
  finance: "FINANCIAL_LEDGER",
  customers: "CUSTOMERS_CRM",
  store: "TEAM_ACTIVITY",
};

const readHash = (): SectionId => {
  const h = (typeof window !== "undefined" ? window.location.hash : "").replace("#", "") as SectionId;
  return SECTION_IDS.includes(h) ? h : "overview";
};

interface NavItem {
  id: SectionId;
  label: string;
  icon: string;
  group: "operations" | "growth" | "builder" | "settings";
  badge?: number;
}

function DashboardWorkspaceInner({
  effectiveDashboardUid,
  resolvedStoreId,
}: {
  effectiveDashboardUid?: string;
  resolvedStoreId: string;
}) {
  const { tr, locale } = useDash();
  const { user } = useAuth();
  const { orders, products, discounts, posNodes, teamMembers, storeConfig } =
    useStoreOwnerData();
  const { can } = useFeatureConfig();
  const { openReportCenter } = useReportCenter();
  const [globalSearch, setGlobalSearch] = useState("");
  const [section, setSection] = useState<SectionId>("overview");
  const [navigationCollapsed, setNavigationCollapsed] = useState(false);
  const [overviewRange, setOverviewRange] = useState<OverviewTimeRange>("30d");

  const storeName = storeConfig?.store_name || tr("My Store", "متجري");
  const signedEmail = user?.email || storeConfig?.email || "";
  const storeLogoUrl = useMemo(() => {
    const cfg = storeConfig as Record<string, unknown> | null | undefined;
    const candidate = cfg?.logo_url ?? cfg?.logoUrl ?? cfg?.logo ?? cfg?.store_logo;
    return typeof candidate === "string" && candidate.trim().length > 0 ? candidate.trim() : "";
  }, [storeConfig]);
  const storeInitials = useMemo(
    () =>
      storeName
        .split(" ")
        .map((w: string) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "MS",
    [storeName]
  );

  const overviewAnalytics = useMemo(
    () =>
      buildOverviewAnalytics({
        orders,
        products,
        discounts,
        posNodes,
        teamMembers,
        storeConfig,
        range: overviewRange,
        locale,
      }),
    [orders, products, discounts, posNodes, teamMembers, storeConfig, overviewRange, locale]
  );

  useEffect(() => {
    setSection(readHash());
    const onHash = () => {
      setSection(readHash());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const changeSection = useCallback((id: SectionId) => {
    setSection(id);
    window.history.replaceState(null, "", `#${id}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const pendingOrders = useMemo(
    () => orders.filter((o) => String(o.status).toLowerCase() === "pending").length,
    [orders]
  );

  const navItems = useMemo<NavItem[]>(
    () =>
      (
        [
          { id: "overview", label: tr("Overview", "نظرة عامة"), icon: "bi-speedometer2", group: "operations" },
          { id: "orders", label: tr("Orders", "الطلبات"), icon: "bi-bag-check", group: "operations", badge: pendingOrders },
          { id: "catalog", label: tr("Catalog & Stock", "الكتالوج والمخزون"), icon: "bi-box-seam", group: "operations" },
          { id: "finance", label: tr("Finance", "المالية والتسويات"), icon: "bi-cash-stack", group: "growth" },
          { id: "customers", label: tr("Customers", "العملاء"), icon: "bi-people", group: "growth" },
          { id: "marketing", label: tr("Marketing", "التسويق والحملات"), icon: "bi-megaphone", group: "growth" },
          { id: "apps", label: tr("Apps & Integrations", "التطبيقات والتكاملات"), icon: "bi-grid-1x2", group: "growth" },
          { id: "reports", label: tr("Reports & Print", "التقارير والطباعة"), icon: "bi-printer", group: "growth" },
          { id: "builder", label: tr("Builder", "الباني وإدارة البيانات"), icon: "bi-layers-half", group: "builder" },
          { id: "store", label: tr("Store & Cashier", "إعدادات المتجر والكاشير"), icon: "bi-sliders2", group: "settings" },
          { id: "features", label: tr("Feature Config", "إعدادات الصلاحيات"), icon: "bi-shield-lock", group: "settings" },
        ] as NavItem[]
      ).filter((item) => can(SECTION_FEATURE_KEY[item.id])),
    [tr, pendingOrders, can]
  );

  useEffect(() => {
    if (navItems.length > 0 && !navItems.some((item) => item.id === section)) {
      const fallback = navItems[0].id;
      setSection(fallback);
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `#${fallback}`);
      }
    }
  }, [navItems, section]);

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)] font-ui selection:bg-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)] pb-[max(4rem,env(safe-area-inset-bottom))] transition-colors duration-200">
      <TopNav
        searchValue={globalSearch}
        onSearchChange={setGlobalSearch}
        onNavigateSection={changeSection}
        storeOwnerUid={effectiveDashboardUid}
      />

      <EmailVerificationBanner />

      {/* Mobile / Tablet Section Bar */}
      <nav
        aria-label={tr("Dashboard sections", "أقسام لوحة التحكم")}
        className={`lg:hidden sticky top-14 sm:top-16 z-40 bg-[color-mix(in_srgb,var(--color-canvas)_95%,transparent)] backdrop-blur-xl border-b border-[var(--color-border-subtle)] py-2 ${scrollNone}`}
      >
        <div className={`max-w-[1440px] mx-auto px-3 sm:px-6 flex items-center gap-1.5 overflow-x-auto ${scrollNone}`}>
          {navItems.map((it) => {
            const on = it.id === section;
            return (
              <Tooltip key={it.id} label={it.label} placement="bottom">
                <button
                  type="button"
                  onClick={() => changeSection(it.id)}
                  aria-current={on ? "page" : undefined}
                  className={`relative shrink-0 flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-colors rounded-xl ${focusRing} ${on
                    ? "bg-[var(--color-primary-light)] text-white shadow-[0_4px_12px_-2px_rgba(37,99,235,0.4)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)]"
                    }`}
                >
                  <i className={`bi ${it.icon} text-[13px]`} aria-hidden="true" />
                  <span>{it.label}</span>
                  {!!it.badge && (
                    <span
                      className={`min-w-4 h-4 px-1 rounded-full font-mono text-[9px] leading-4 text-center font-semibold ${on
                        ? "bg-white/20 text-white"
                        : "bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] border border-[var(--color-status-amber-border)]"
                        }`}
                    >
                      {it.badge}
                    </span>
                  )}
                </button>
              </Tooltip>
            );
          })}
        </div>
      </nav>

      {/* Executive Workspace Layout: Persistent Sidebar (Desktop) + Fluid Main Content */}
      <div className="mx-auto flex max-w-[var(--layout-content-max)] items-start gap-3 px-3 pt-4 sm:gap-5 sm:px-6 sm:pt-6 lg:px-8">
        <aside
          aria-label={tr("Merchant workspace navigation", "قائمة لوحة التاجر")}
          className={`hidden lg:flex flex-col shrink-0 sticky top-20 rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] p-2 transition-[width] duration-200 ease-out ${navigationCollapsed
            ? "w-[var(--layout-nav-rail)] items-center"
            : "w-[var(--layout-nav-expanded)] items-stretch"
            }`}
        >
          {/* Collapse Toggle */}
          <Tooltip
            label={
              navigationCollapsed
                ? tr("Expand navigation", "توسيع قائمة التنقل")
                : tr("Collapse navigation", "طي قائمة التنقل")
            }
            placement="side"
            className={navigationCollapsed ? "flex w-full justify-center" : "w-full"}
          >
            <button
              type="button"
              onClick={() => setNavigationCollapsed((value) => !value)}
              aria-label={
                navigationCollapsed
                  ? tr("Expand navigation", "توسيع قائمة التنقل")
                  : tr("Collapse navigation", "طي قائمة التنقل")
              }
              className={`mb-2 flex h-9 items-center rounded-xl text-[var(--color-text-muted)] transition-colors duration-150 hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-light)] ${navigationCollapsed
                ? "mx-auto h-10 w-10 justify-center shrink-0"
                : "w-full justify-end px-2.5"
                }`}
            >
              {navigationCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </Tooltip>

          {/* Active Store Summary: Logo + Name + Signed Email */}
          <Tooltip
            label={signedEmail ? `${storeName} · ${signedEmail}` : storeName}
            placement="side"
            disabled={!navigationCollapsed}
            className={navigationCollapsed ? "flex w-full justify-center" : "w-full"}
          >
            <div
              className={`mb-2 overflow-hidden rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] transition-colors duration-150 ${navigationCollapsed
                ? "mx-auto flex h-10 w-10 items-center justify-center p-0 shrink-0"
                : "w-full px-2.5 py-2.5"
                }`}
            >
              {navigationCollapsed ? (
                <span className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                  {storeLogoUrl ? (
                    <img
                      src={storeLogoUrl}
                      alt={storeName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-mono text-[10px] font-bold text-[var(--color-text-primary)]">
                      {storeInitials}
                    </span>
                  )}
                </span>
              ) : (
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                    {storeLogoUrl ? (
                      <img
                        src={storeLogoUrl}
                        alt={storeName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="font-mono text-[11px] font-bold text-[var(--color-text-primary)]">
                        {storeInitials}
                      </span>
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                        {storeName}
                      </span>
                    </div>
                    {signedEmail ? (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--color-text-secondary)]" title={signedEmail}>
                        {signedEmail}
                      </p>
                    ) : (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--color-text-muted)]">
                        {storeConfig?.subdomain || tr("Merchant Workspace", "مساحة عمل التاجر")}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </Tooltip>

          {/* Navigation Groups */}
          <div className={`space-y-3 py-1 ${navigationCollapsed ? "flex w-full flex-col items-center" : "w-full"}`}>
            {(
              [
                { key: "operations", label: tr("Operations", "العمليات") },
                { key: "growth", label: tr("Finance & CRM", "المالية والعملاء") },
                { key: "builder", label: tr("Builder", "الباني والبيانات") },
                { key: "settings", label: tr("Channels & Team", "القنوات والفريق") },
              ] as const
            ).map((grp) => (
              <div key={grp.key} className={navigationCollapsed ? "flex w-full flex-col items-center" : "w-full"}>
                {navigationCollapsed ? (
                  <div
                    className="mx-auto my-2 h-px w-6 bg-[var(--color-border-subtle)]"
                    aria-hidden="true"
                  />
                ) : (
                  <p className="mb-1.5 px-2.5 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--color-text-muted)]">
                    {grp.label}
                  </p>
                )}

                <div className={`space-y-1 ${navigationCollapsed ? "flex w-full flex-col items-center" : "w-full"}`}>
                  {navItems
                    .filter((i) => i.group === grp.key)
                    .map((it) => {
                      const on = it.id === section;
                      return (
                        <Tooltip
                          key={it.id}
                          label={it.label}
                          placement="side"
                          disabled={!navigationCollapsed}
                          className={navigationCollapsed ? "flex w-full justify-center" : "w-full"}
                        >
                          <button
                            type="button"
                            onClick={() => changeSection(it.id)}
                            aria-current={on ? "page" : undefined}
                            className={`relative flex items-center rounded-xl text-[13px] transition-colors duration-150 ${focusRing} ${navigationCollapsed
                              ? "mx-auto h-10 w-10 justify-center p-0 shrink-0"
                              : "w-full justify-between gap-2 px-3 py-2.5"
                              } ${on
                                ? "bg-[var(--color-primary-light)] font-semibold text-white shadow-[0_4px_12px_-2px_rgba(37,99,235,0.4)] hover:brightness-105"
                                : "font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
                              }`}
                          >
                            <span
                              className={`flex items-center min-w-0 ${navigationCollapsed ? "justify-center" : "gap-2.5"
                                }`}
                            >
                              <i
                                className={`bi ${it.icon} shrink-0 text-[16px] leading-none ${on ? "text-white" : ""
                                  }`}
                                aria-hidden="true"
                              />
                              {!navigationCollapsed && (
                                <span className="truncate">{it.label}</span>
                              )}
                            </span>

                            {!!it.badge &&
                              (navigationCollapsed ? (
                                <span
                                  className={`absolute top-1.5 end-1.5 h-2 w-2 rounded-full ring-2 ${on
                                    ? "bg-white ring-[var(--color-primary-light)]"
                                    : "bg-[var(--color-status-amber)] ring-[var(--color-surface)]"
                                    }`}
                                />
                              ) : (
                                <span
                                  className={`h-5 min-w-5 rounded-full px-1.5 text-center text-[10px] font-bold leading-5 ${on
                                    ? "bg-white/20 text-white"
                                    : "border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)]"
                                    }`}
                                >
                                  {it.badge}
                                </span>
                              ))}
                          </button>
                        </Tooltip>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>

          {/* Quick Channel Launchers */}
          <div className={`mt-auto space-y-1 border-t border-[var(--color-border-subtle)] pt-3 ${navigationCollapsed ? "flex w-full flex-col items-center" : "w-full"}`}>
            {[
              {
                href: buildStudioUrl(resolvedStoreId),
                tooltip: tr("Matager Studio", "استوديو متاجر"),
                label: tr("Fullscreen Studio", "استوديو بملء الشاشة"),
                icon: "bi-layers",
                iconColor: "text-[var(--color-status-purple)]",
              },
              {
                href: buildCashierUrl(resolvedStoreId),
                tooltip: tr("POS Cashier Terminal", "نقطة بيع الكاشير"),
                label: tr("POS Cashier Terminal", "نقطة بيع الكاشير"),
                icon: "bi-pc-display",
                iconColor: "text-[var(--color-primary-light)]",
              },
              {
                href: buildStorefrontUrl(resolvedStoreId),
                tooltip: tr("Live Storefront", "المتجر الإلكتروني"),
                label: tr("Live Storefront", "المتجر الإلكتروني"),
                icon: "bi-globe2",
                iconColor: "text-[var(--color-status-green)]",
              },
            ].map((link) => (
              <Tooltip
                key={link.label}
                label={link.tooltip}
                placement="side"
                disabled={!navigationCollapsed}
                className={navigationCollapsed ? "flex w-full justify-center" : "w-full"}
              >
                <a
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className={`flex items-center rounded-xl text-xs font-medium text-[var(--color-text-secondary)] transition-colors duration-150 hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text-primary)] ${navigationCollapsed
                    ? "mx-auto h-10 w-10 justify-center p-0 shrink-0"
                    : "w-full justify-between px-3 py-2"
                    }`}
                >
                  <span className={`flex items-center min-w-0 ${navigationCollapsed ? "justify-center" : "gap-2"}`}>
                    <i
                      className={`bi ${link.icon} shrink-0 text-[15px] leading-none ${link.iconColor}`}
                      aria-hidden="true"
                    />
                    {!navigationCollapsed && (
                      <span className="truncate">{link.label}</span>
                    )}
                  </span>
                  {!navigationCollapsed && (
                    <i
                      className="bi bi-box-arrow-up-right shrink-0 text-[10px] opacity-60"
                      aria-hidden="true"
                    />
                  )}
                </a>
              </Tooltip>
            ))}
          </div>
        </aside>

        {/* Main Workspace Surface */}
        <main className="flex-1 min-w-0">
          {globalSearch.trim() && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--color-status-blue-bg)] border border-[var(--color-status-blue-border)] text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <i className="bi bi-funnel-fill text-[var(--color-primary-light)] shrink-0" aria-hidden="true" />
                <span className="text-[var(--color-text-secondary)]">
                  {tr("Global search filter:", "تصفية البحث الشامل:")}
                </span>
                <span className="font-bold text-[var(--color-text-primary)] truncate">
                  &ldquo;{globalSearch.trim()}&rdquo;
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {(["orders", "catalog", "customers"] as const).map((target) => (
                  <button
                    key={target}
                    type="button"
                    onClick={() => changeSection(target)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${section === target
                      ? "bg-[var(--color-primary-light)] text-white"
                      : "bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-[var(--color-border-subtle)]"
                      }`}
                  >
                    {target === "orders"
                      ? tr("Orders", "الطلبات")
                      : target === "catalog"
                        ? tr("Catalog", "الكتالوج")
                        : tr("Customers", "العملاء")}
                  </button>
                ))}
                <Tooltip label={tr("Clear global search", "مسح البحث الشامل")} placement="top">
                  <button
                    type="button"
                    onClick={() => setGlobalSearch("")}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-[var(--color-status-red)] hover:bg-[var(--color-status-red-bg)] transition-colors"
                  >
                    <i className="bi bi-x-lg text-[10px]" aria-hidden="true" />
                    <span>{tr("Clear", "مسح")}</span>
                  </button>
                </Tooltip>
              </div>
            </div>
          )}

          {/* Contextual Quick Print Bar for Operational Sections */}
          {can("dashboard.reports") && SECTION_DEFAULT_REPORT[section] && (
            <div className="mb-4 flex items-center justify-end gap-2">
              <Tooltip label={tr("Open report & export center", "فتح مركز التقارير والتصدير")} placement="top">
                <button
                  type="button"
                  onClick={() =>
                    openReportCenter({ reportType: SECTION_DEFAULT_REPORT[section] })
                  }
                  className={btnGhost}
                >
                  <i className="bi bi-printer text-[var(--color-primary-light)]" aria-hidden="true" />
                  <span>{tr("Print / Export Section Report", "طباعة / تصدير تقرير القسم")}</span>
                </button>
              </Tooltip>
            </div>
          )}

          <div key={section} className="space-y-4 sm:space-y-6 animate-in fade-in duration-200">
            {section === "overview" && can("dashboard.overview") && (
              <>
                {can("dashboard.overview.kpis") && (
                  <KpiStrip
                    range={overviewRange}
                    onRangeChange={setOverviewRange}
                    analytics={overviewAnalytics}
                    onNavigate={changeSection}
                  />
                )}
                {can("dashboard.overview.analytics") && (
                  <OverviewPanel
                    range={overviewRange}
                    analytics={overviewAnalytics}
                    onNavigate={changeSection}
                  />
                )}
              </>
            )}

            {section === "orders" && can("dashboard.orders") && (
              <RecentOrders externalFilter={globalSearch} />
            )}

            {section === "catalog" && can("dashboard.catalog") && (
              <>
                {can("dashboard.catalog.products") && (
                  <InventoryPanel
                    externalFilter={globalSearch}
                    storeOwnerUid={effectiveDashboardUid}
                  />
                )}
                {can("dashboard.catalog.discounts") && (
                  <Discounts externalFilter={globalSearch} />
                )}
                {can("dashboard.catalog.wholesalers") && <WholesalerPanel />}
              </>
            )}

            {section === "finance" && can("dashboard.finance") && <FinancePanel />}

            {section === "customers" && can("dashboard.customers") && (
              <CustomersPanel externalFilter={globalSearch} />
            )}

            {section === "marketing" && (
              <MarketingHub storeId={resolvedStoreId} />
            )}

            {section === "apps" && (
              <AppMarketplaceHub storeId={resolvedStoreId} />
            )}

            {section === "builder" && can("dashboard.builder") && (
              <BuilderDashboardHub storeId={resolvedStoreId} />
            )}

            {section === "store" && can("dashboard.store") && <StoreCashierSettingsHub />}

            {section === "reports" && can("dashboard.reports") && (
              <ReportStudio storeId={resolvedStoreId} />
            )}

            {section === "features" && can("dashboard.feature_config") && (
              <FeatureConfigPanel />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function DashboardWorkspaceShell({
  effectiveDashboardUid,
}: {
  effectiveDashboardUid?: string;
}) {
  const { storeId } = useStoreOwnerData();
  const resolvedStoreId =
    storeId || (effectiveDashboardUid ? `store_${effectiveDashboardUid}` : "peacock_store");

  return (
    <FeatureConfigProvider storeId={resolvedStoreId}>
      <ReportCenterProvider storeId={resolvedStoreId}>
        <DashboardWorkspaceInner
          effectiveDashboardUid={effectiveDashboardUid}
          resolvedStoreId={resolvedStoreId}
        />
      </ReportCenterProvider>
    </FeatureConfigProvider>
  );
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, activeStoreId, isLoading: authLoading, syncEmailVerification } = useAuth();
  const urlStoreId = searchParams.get("storeId") || searchParams.get("store");
  const verifiedParam = searchParams.get("verified");

  useEffect(() => {
    if (!authLoading && user && verifiedParam === "1" && user.emailVerified === false) {
      void syncEmailVerification();
    }
  }, [authLoading, user, verifiedParam, syncEmailVerification]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/?auth=signin");
      return;
    }
    if (user.role === "WHOLESALER") {
      const wid = user.wholesalerId || "";
      router.replace(wid ? `/wholesaler?wholesalerId=${encodeURIComponent(wid)}` : "/wholesaler");
      return;
    }
    if (user.role === "CASHIER") {
      const cashierTarget = user.storeId || activeStoreId || "";
      router.replace(cashierTarget ? buildCashierUrl(cashierTarget) : "/cashier");
      return;
    }
  }, [user, activeStoreId, authLoading, router]);

  const effectiveDashboardUid = useMemo(() => {
    if (!user) return undefined;
    if (user.role === "SUPER_ADMIN" && urlStoreId) {
      return urlStoreId.replace(/^store_/, "");
    }
    const resolved = activeStoreId || user.storeId || user.id;
    return resolved ? resolved.replace(/^store_/, "") : undefined;
  }, [user, activeStoreId, urlStoreId]);

  if (authLoading) {
    return <WorkspaceSkeleton label="Loading Matager Merchant Workspace..." />;
  }

  if (!user || user.role === "WHOLESALER" || user.role === "CASHIER") {
    return null;
  }

  return (
    <StoreOwnerDataProvider customUid={effectiveDashboardUid}>
      <DashboardWorkspaceShell effectiveDashboardUid={effectiveDashboardUid} />
    </StoreOwnerDataProvider>
  );
}

export default function MerchantDashboardPage() {
  return (
    <Suspense
      fallback={<WorkspaceSkeleton label="Loading Matager Merchant Workspace..." />}
    >
      <DashboardLanguageProvider>
        <DashboardModalProvider>
          <DashboardContent />
        </DashboardModalProvider>
      </DashboardLanguageProvider>
    </Suspense>
  );
}