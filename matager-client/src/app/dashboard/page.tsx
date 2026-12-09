"use client";

import React, { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { StoreOwnerDataProvider } from "@/context/StoreOwnerDataContext";
import { buildCashierUrl, buildStorefrontUrl } from "@/config/routes";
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
import { ReportStudio } from "@/components/reports/ReportStudio";
import { FeatureConfigProvider, useFeatureConfig } from "@/context/FeatureConfigContext";
import { ReportCenterProvider, useReportCenter } from "@/context/ReportCenterContext";
import type { ReportType } from "@/lib/report-service";
import { btnGhost, focusRing, scrollNone } from "@/components/dashboard/ui/styles";

type SectionId =
  | "overview"
  | "orders"
  | "catalog"
  | "finance"
  | "customers"
  | "store"
  | "reports"
  | "features";
const SECTION_IDS: SectionId[] = [
  "overview",
  "orders",
  "catalog",
  "finance",
  "customers",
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
  group: "operations" | "growth" | "settings";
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
  const { orders, products, discounts, posNodes, teamMembers, storeConfig } =
    useStoreOwnerData();
  const { can } = useFeatureConfig();
  const { openReportCenter } = useReportCenter();
  const [globalSearch, setGlobalSearch] = useState("");
  const [section, setSection] = useState<SectionId>("overview");
  const [overviewRange, setOverviewRange] = useState<OverviewTimeRange>("30d");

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
          { id: "reports", label: tr("Reports & Print", "التقارير والطباعة"), icon: "bi-printer", group: "growth" },
          { id: "store", label: tr("Store & Cashier", "إعدادات المتجر والكاشير"), icon: "bi-sliders2", group: "settings" },
          { id: "features", label: tr("Feature Config", "إعدادات الصلاحيات"), icon: "bi-shield-lock", group: "settings" },
        ] as NavItem[]
      ).filter((item) => can(SECTION_FEATURE_KEY[item.id])),
    [tr, pendingOrders, can]
  );

  // Auto-fallback to first permitted section if the active section is hidden by Feature Configuration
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
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)] font-ui selection:bg-[var(--color-primary-light)]/25 pb-[max(4rem,env(safe-area-inset-bottom))] transition-colors duration-200">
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
        className="lg:hidden sticky top-14 sm:top-16 z-40 bg-[var(--color-canvas)]/95 backdrop-blur-xl border-b border-[var(--color-border-subtle)] py-2"
      >
        <div className={`max-w-[1440px] mx-auto px-3 sm:px-6 flex items-center gap-1.5 overflow-x-auto ${scrollNone}`}>
          {navItems.map((it) => {
            const on = it.id === section;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => changeSection(it.id)}
                aria-current={on ? "page" : undefined}
                className={`relative shrink-0 flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-colors rounded-lg ${focusRing} ${
                  on
                    ? "bg-[var(--color-primary-light)] text-white shadow-sm"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)]"
                }`}
              >
                <i className={`bi ${it.icon} text-[13px]`} aria-hidden="true" />
                <span>{it.label}</span>
                {!!it.badge && (
                  <span
                    className={`min-w-4 h-4 px-1 rounded-full text-[9px] leading-4 text-center font-bold ${
                      on ? "bg-white text-[var(--color-primary-light)]" : "bg-[var(--color-status-amber)] text-white"
                    }`}
                  >
                    {it.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Executive Workspace Layout: Persistent Sidebar (Desktop) + Fluid Main Content */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 flex items-start gap-6">
        <aside
          aria-label={tr("Merchant workspace navigation", "قائمة لوحة التاجر")}
          className="hidden lg:flex flex-col w-[240px] shrink-0 sticky top-20 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-sm"
        >
          {/* Active Store Summary */}
          <div className="px-2.5 py-2.5 mb-2 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                {storeConfig?.store_name || tr("My Store", "متجري")}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--color-status-green)] shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-status-green)]" />
                {tr("Live", "نشط")}
              </span>
            </div>
            <p className="text-[11px] text-[var(--color-text-muted)] truncate mt-0.5">
              {storeConfig?.subdomain || tr("Merchant Workspace", "مساحة عمل التاجر")}
            </p>
          </div>

          {/* Navigation Groups */}
          <div className="space-y-4 py-1">
            {(
              [
                { key: "operations", label: tr("Operations", "العمليات") },
                { key: "growth", label: tr("Finance & CRM", "المالية والعملاء") },
                { key: "settings", label: tr("Channels & Team", "القنوات والفريق") },
              ] as const
            ).map((grp) => (
              <div key={grp.key}>
                <p className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {grp.label}
                </p>
                <div className="space-y-0.5">
                  {navItems
                    .filter((i) => i.group === grp.key)
                    .map((it) => {
                      const on = it.id === section;
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => changeSection(it.id)}
                          aria-current={on ? "page" : undefined}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${focusRing} ${
                            on
                              ? "bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)] font-semibold"
                              : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)]"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <i className={`bi ${it.icon} text-sm shrink-0`} aria-hidden="true" />
                            <span className="truncate">{it.label}</span>
                          </span>
                          {!!it.badge && (
                            <span className="min-w-5 h-5 px-1.5 rounded-full text-[10px] leading-5 text-center font-bold bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] border border-[var(--color-status-amber-border)]">
                              {it.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>

          {/* Quick Channel Launchers */}
          <div className="mt-4 pt-3 border-t border-[var(--color-border-subtle)] space-y-1.5">
            <a
              href={buildCashierUrl(resolvedStoreId)}
              target="_blank"
              rel="noreferrer"
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)] transition-colors"
            >
              <span className="flex items-center gap-2">
                <i className="bi bi-pc-display text-[var(--color-primary-light)]" aria-hidden="true" />
                <span>{tr("POS Cashier Terminal", "نقطة بيع الكاشير")}</span>
              </span>
              <i className="bi bi-box-arrow-up-right text-[10px] opacity-60" aria-hidden="true" />
            </a>
            <a
              href={buildStorefrontUrl(resolvedStoreId)}
              target="_blank"
              rel="noreferrer"
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)] transition-colors"
            >
              <span className="flex items-center gap-2">
                <i className="bi bi-globe2 text-[var(--color-status-green)]" aria-hidden="true" />
                <span>{tr("Live Storefront", "المتجر الإلكتروني")}</span>
              </span>
              <i className="bi bi-box-arrow-up-right text-[10px] opacity-60" aria-hidden="true" />
            </a>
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
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      section === target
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
                <button
                  type="button"
                  onClick={() => setGlobalSearch("")}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold text-[var(--color-status-red)] hover:bg-[var(--color-status-red-bg)] transition-colors"
                >
                  <i className="bi bi-x-lg text-[10px]" aria-hidden="true" />
                  <span>{tr("Clear", "مسح")}</span>
                </button>
              </div>
            </div>
          )}

          {/* Contextual Quick Print Bar for Operational Sections */}
          {can("dashboard.reports") && SECTION_DEFAULT_REPORT[section] && (
            <div className="mb-4 flex items-center justify-end gap-2">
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

  /* Strict server-backed Auth / Role Guard */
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
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-secondary)] flex items-center justify-center text-sm font-medium">
        Loading Matager Merchant Workspace...
      </div>
    );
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
      fallback={
        <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-secondary)] flex items-center justify-center text-sm font-medium">
          Loading Matager Merchant Workspace...
        </div>
      }
    >
      <DashboardLanguageProvider>
        <DashboardModalProvider>
          <DashboardContent />
        </DashboardModalProvider>
      </DashboardLanguageProvider>
    </Suspense>
  );
}
