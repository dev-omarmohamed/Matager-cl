"use client";

import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { useTheme } from "@/theme/useTheme";
import { APP_ROUTES, buildStorefrontUrl, buildCashierUrl, buildStudioUrl } from "@/config/routes";
import { getStoreProfile } from "@/lib/store-registry";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { useAuth } from "@/context/AuthContext";
import { useDash } from "@/lib/useDash";
import { useFeatureConfig } from "@/context/FeatureConfigContext";
import { useReportCenter } from "@/context/ReportCenterContext";
import type { DashboardSectionId } from "@/lib/dashboard-search";
import { DashboardCommandSearch } from "./DashboardCommandSearch";
import { focusRing } from "./ui/styles";

interface TopNavProps {
  onSearchChange?: (term: string) => void;
  searchValue?: string;
  onNavigateSection?: (section: DashboardSectionId) => void;
  storeOwnerUid?: string;
}

type Popover = "quick" | "profile" | null;

/** Close a popover on outside press or Escape. */
function useDismiss(active: boolean, onClose: () => void, ref: React.RefObject<HTMLElement>) {
  useEffect(() => {
    if (!active) return;
    const down = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", down);
    document.addEventListener("touchstart", down, { passive: true });
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("touchstart", down);
      document.removeEventListener("keydown", key);
    };
  }, [active, onClose, ref]);
}

const popClass = (open: boolean, origin: string) =>
  `absolute z-50 ${origin} bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[10px] shadow-[var(--shadow-pop)] overflow-hidden transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none ${
    open ? "opacity-100 translate-y-0 scale-100 visible" : "opacity-0 -translate-y-1 scale-[0.985] invisible pointer-events-none"
  }`;

const iconBtn = `w-9 h-9 sm:w-8 sm:h-8 rounded-md flex items-center justify-center shrink-0 text-xs bg-transparent border border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] hover:border-[var(--color-border)] active:translate-y-px transition-all ${focusRing}`;

export const TopNav: React.FC<TopNavProps> = React.memo(
  ({ onSearchChange, searchValue = "", onNavigateSection, storeOwnerUid }) => {
    const { locale, toggleLocale, t, tr } = useDash();
    const { theme, toggleTheme } = useTheme();
    const searchParams = useSearchParams();
    const { user, activeStoreId, logout, resendVerification } = useAuth();
    const { can } = useFeatureConfig();
    const { openReportCenter } = useReportCenter();
    const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);
    const { storeConfig } = useStoreOwnerData();

    const [popover, setPopover] = useState<Popover>(null);
    const [searchOpen, setSearchOpen] = useState(false);
    const [isMac, setIsMac] = useState(false);

    const quickRef = useRef<HTMLDivElement>(null);
    const profileRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
      if (typeof navigator !== "undefined") {
        setIsMac(/Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent));
      }
    }, []);

    const storeId =
      activeStoreId ||
      user?.storeId ||
      searchParams.get("storeId") ||
      searchParams.get("store") ||
      "peacock_store";
    const store = useMemo(() => getStoreProfile(storeId), [storeId]);
    const ownerDisplayName =
      storeConfig?.store_name && storeConfig.store_name !== "My Store"
        ? storeConfig.store_name
        : user?.name || store.ownerName;
    const storeSubtitle =
      storeConfig?.subdomain ||
      (storeConfig?.category ? `${storeConfig.category} Store` : store.name);
    const initials =
      ownerDisplayName
        .split(" ")
        .map((w: string) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "MO";

    const navigateTo = useCallback(
      (section: DashboardSectionId) => {
        if (onNavigateSection) {
          onNavigateSection(section);
        } else if (typeof window !== "undefined") {
          window.location.hash = section;
        }
      },
      [onNavigateSection]
    );

    const allQuickLinks: Array<{
      label: string;
      icon: string;
      href: string;
      section?: DashboardSectionId;
      featureKey?: string;
      tone: string;
      external?: boolean;
    }> = [
      { label: tr("Orders", "الطلبات"), icon: "bi-bag-check", href: "#orders", section: "orders", featureKey: "dashboard.orders", tone: "text-[var(--color-status-blue)] bg-[var(--color-status-blue-bg)]" },
      { label: tr("Catalog", "الكتالوج"), icon: "bi-box-seam", href: "#catalog", section: "catalog", featureKey: "dashboard.catalog", tone: "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)]" },
      { label: tr("Customers", "العملاء"), icon: "bi-people", href: "#customers", section: "customers", featureKey: "dashboard.customers", tone: "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)]" },
      { label: tr("Finance", "المالية"), icon: "bi-bar-chart", href: "#finance", section: "finance", featureKey: "dashboard.finance", tone: "text-[var(--color-status-amber)] bg-[var(--color-status-amber-bg)]" },
      { label: tr("Reports", "التقارير"), icon: "bi-printer", href: "#reports", section: "reports", featureKey: "dashboard.reports", tone: "text-[var(--color-primary-light)] bg-[var(--color-status-blue-bg)]" },
      { label: tr("Permissions", "الصلاحيات"), icon: "bi-shield-lock", href: "#features", section: "features", featureKey: "dashboard.feature_config", tone: "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)]" },
      { label: tr("Builder", "الباني والبيانات"), icon: "bi-layers-half", href: "#builder", section: "builder", featureKey: "dashboard.store", tone: "text-[var(--color-status-blue)] bg-[var(--color-status-blue-bg)]" },
      { label: tr("Cashier", "الكاشير"), icon: "bi-pc-display", href: buildCashierUrl(storeId), featureKey: "pos.enabled", tone: "text-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)]", external: true },
      { label: tr("Fullscreen Studio", "استوديو متاجر"), icon: "bi-layers", href: buildStudioUrl(storeId), tone: "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)]", external: true },
      { label: tr("Store", "المتجر"), icon: "bi-gear", href: "#store", section: "store", featureKey: "dashboard.store", tone: "text-[var(--color-text-secondary)] bg-[var(--color-surface-elevated)]" },
    ];
    const quickLinks = allQuickLinks.filter((item) => !item.featureKey || can(item.featureKey));

    const closePop = useCallback(() => setPopover(null), []);
    useDismiss(popover === "quick", closePop, quickRef);
    useDismiss(popover === "profile", closePop, profileRef);

    /* Global keyboard shortcuts: Cmd/Ctrl+K or "/" opens Command Search */
    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          setPopover(null);
          setSearchOpen((prev) => !prev);
          return;
        }
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        const isEditable =
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          Boolean(target?.isContentEditable);
        if (e.key === "/" && !isEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          setPopover(null);
          setSearchOpen(true);
        }
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }, []);

    const openSearch = useCallback(() => {
      setPopover(null);
      setSearchOpen(true);
    }, []);

    const hasActiveFilter = searchValue.trim().length > 0;

    return (
      <>
        <header className="sticky top-0 z-50 backdrop-blur-xl bg-[color-mix(in_srgb,var(--color-canvas)_88%,transparent)] border-b border-[var(--color-border)]">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
            {/* Brand */}
            <a href={APP_ROUTES.dashboard} className={`flex items-center shrink-0 rounded-md ${focusRing}`} aria-label="Matager Home">
              <MatagerLogo size="sm" showWordmark={true} />
            </a>

            {/* Desktop Command Search Trigger */}
            <div className="flex-1 max-w-xl hidden md:flex items-center">
              <div
                className={`group flex items-center w-full rounded-md bg-[var(--color-surface)] border transition-all ${
                  hasActiveFilter
                    ? "border-[color-mix(in_srgb,var(--color-primary-light)_60%,transparent)] ring-1 ring-[color-mix(in_srgb,var(--color-primary-light)_20%,transparent)]"
                    : "border-[var(--color-border)] hover:border-[var(--color-border-hover)]"
                }`}
              >
                <button
                  type="button"
                  onClick={openSearch}
                  aria-label={t.nav.searchPlaceholder}
                  aria-haspopup="dialog"
                  aria-expanded={searchOpen}
                  className={`flex-1 min-w-0 flex items-center gap-2.5 ps-3 pe-2 py-2 text-start rounded-md ${focusRing}`}
                >
                  <i
                    className={`bi bi-search text-[11px] shrink-0 transition-colors ${
                      hasActiveFilter
                        ? "text-[var(--color-primary-light)]"
                        : "text-[var(--color-text-muted)] group-hover:text-[var(--color-text-secondary)]"
                    }`}
                    aria-hidden="true"
                  />
                  {hasActiveFilter ? (
                    <span className="flex items-center gap-1.5 min-w-0 text-xs">
                      <span className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--color-primary-light)] shrink-0">
                        {tr("Filter", "تصفية")}:
                      </span>
                      <span className="font-semibold text-[var(--color-text-primary)] truncate">
                        {searchValue}
                      </span>
                    </span>
                  ) : (
                    <span className="text-[12px] text-[var(--color-text-muted)] truncate">
                      {tr(
                        "Search orders, products, customers, commands...",
                        "ابحث في الطلبات، المنتجات، العملاء والأوامر..."
                      )}
                    </span>
                  )}
                </button>

                {hasActiveFilter ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSearchChange?.("");
                    }}
                    aria-label={tr("Clear active filter", "مسح التصفية النشطة")}
                    className={`me-1.5 w-6 h-6 rounded-md shrink-0 flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors ${focusRing}`}
                  >
                    <i className="bi bi-x-lg text-[9px]" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openSearch}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="me-2 hidden lg:inline-flex items-center gap-1 shrink-0"
                  >
                    <span className="kbd">{isMac ? "⌘" : "Ctrl"}</span>
                    <span className="kbd">K</span>
                  </button>
                )}
              </div>
            </div>

            {/* Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {/* Mobile Search Trigger */}
              <button
                type="button"
                className={`${iconBtn} md:hidden relative`}
                onClick={openSearch}
                aria-label={tr("Open search", "فتح البحث")}
                aria-haspopup="dialog"
                aria-expanded={searchOpen}
              >
                <i className="bi bi-search" aria-hidden="true" />
                {hasActiveFilter && (
                  <span className="absolute -top-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-[var(--color-primary-light)] border-2 border-[var(--color-canvas)]" />
                )}
              </button>

              {/* Global Print / Export Reports Trigger */}
              {can("dashboard.reports") && (
                <button
                  type="button"
                  onClick={() => openReportCenter()}
                  title={tr("Print & Export Reports", "طباعة وتصدير التقارير")}
                  aria-label={tr("Print & Export Reports", "طباعة وتصدير التقارير")}
                  className={`h-9 sm:h-8 px-2.5 rounded-md flex items-center gap-1.5 shrink-0 text-[11.5px] font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] active:translate-y-px transition-all ${focusRing}`}
                >
                  <i className="bi bi-printer text-[13px]" aria-hidden="true" />
                  <span className="hidden xl:inline">{tr("Reports", "التقارير")}</span>
                </button>
              )}

              {/* Quick navigation */}
              <div className="relative" ref={quickRef}>
                <button
                  type="button"
                  onClick={() => setPopover((p) => (p === "quick" ? null : "quick"))}
                  aria-expanded={popover === "quick"}
                  aria-label={tr("Quick navigation", "تنقل سريع")}
                  className={iconBtn}
                >
                  <i className="bi bi-grid" aria-hidden="true" />
                </button>
                <div className={`${popClass(popover === "quick", "top-full end-0 mt-2 w-64 origin-top-right")} p-2`}>
                  <div className="grid grid-cols-3 gap-1.5">
                    {quickLinks.map((l) => (
                      <a
                        key={l.label}
                        href={l.href}
                        target={l.external ? "_blank" : undefined}
                        rel={l.external ? "noreferrer" : undefined}
                        onClick={(e) => {
                          if (!l.external && l.section) {
                            e.preventDefault();
                            navigateTo(l.section);
                          }
                          closePop();
                        }}
                        className="flex flex-col items-center gap-1.5 py-2.5 rounded-md hover:bg-[var(--color-surface-hover)] active:bg-[var(--color-surface-hover)] transition-colors"
                      >
                        <span className={`w-8 h-8 rounded-md flex items-center justify-center border border-[var(--color-border-subtle)] ${l.tone}`}>
                          <i className={`bi ${l.icon} text-xs`} aria-hidden="true" />
                        </span>
                        <span className="text-[10px] font-semibold text-[var(--color-text-secondary)] font-ui">{l.label}</span>
                      </a>
                    ))}
                  </div>
                </div>
              </div>

              {/* Language */}
              <button
                type="button"
                onClick={toggleLocale}
                aria-label={t.nav.switchLang}
                className={`${iconBtn} sm:!w-auto sm:px-2.5 sm:gap-1.5 font-bold font-ui`}
              >
                <i className="bi bi-translate text-[var(--color-primary-light)]" aria-hidden="true" />
                <span className="hidden sm:inline text-[11px]">{t.nav.switchLang}</span>
              </button>

              {/* Theme */}
              <button type="button" onClick={toggleTheme} aria-label={t.nav.switchTheme} className={iconBtn}>
                <i className={`bi ${theme === "dark" ? "bi-sun text-[var(--color-status-amber)]" : "bi-moon-stars text-[var(--color-primary-light)]"}`} aria-hidden="true" />
              </button>

              {/* Open storefront */}
              <a
                href={buildStorefrontUrl(storeId)}
                target="_blank"
                rel="noreferrer"
                aria-label={t.nav.openStorefront}
                className={`h-9 sm:h-8 px-3 rounded-md flex items-center gap-1.5 text-[11.5px] font-semibold font-ui text-[var(--color-btn-primary-text)] bg-[var(--color-btn-primary-bg)] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-[var(--color-primary-dark)] active:translate-y-px transition-all ${focusRing}`}
              >
                <i className="bi bi-arrow-up-right-square" aria-hidden="true" />
                <span className="hidden lg:inline">{t.nav.openStorefront}</span>
              </a>

              {/* Profile */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setPopover((p) => (p === "profile" ? null : "profile"))}
                  aria-expanded={popover === "profile"}
                  aria-label={tr("Account menu", "قائمة الحساب")}
                  className={`flex items-center gap-2 rounded-md p-0.5 ${focusRing}`}
                >
                  <span className="relative">
                    <span className="w-9 h-9 sm:w-8 sm:h-8 rounded-md flex items-center justify-center text-[10.5px] font-semibold font-mono text-[var(--color-text-primary)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)]">
                      {initials}
                    </span>
                    <span className="absolute -bottom-0.5 -end-0.5 w-2 h-2 rounded-full bg-[var(--color-status-green)] border-2 border-[var(--color-canvas)]" />
                  </span>
                  <span className="hidden xl:flex flex-col leading-none text-start">
                    <span className="text-xs font-bold font-ui text-[var(--color-text-primary)]">{ownerDisplayName}</span>
                    <span className="text-[10px] font-subtitle text-[var(--color-text-muted)] mt-0.5 truncate max-w-[150px]">{storeSubtitle}</span>
                  </span>
                  <i className={`hidden sm:block bi bi-chevron-down text-[10px] text-[var(--color-text-muted)] transition-transform duration-200 ${popover === "profile" ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>

                <div className={`${popClass(popover === "profile", "top-full end-0 mt-2 w-52 origin-top-right")} py-1`}>
                  <a
                    href="#store"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo("store");
                      closePop();
                    }}
                    className="w-full text-start px-4 py-2.5 text-xs font-medium text-[var(--color-text-secondary)] flex items-center gap-2 hover:bg-[var(--color-surface-elevated)] active:bg-[var(--color-surface-elevated)]"
                  >
                    <i className="bi bi-person-gear text-sm text-[var(--color-primary-light)]" aria-hidden="true" />
                    {tr("Edit Profile", "تعديل الملف الشخصي")}
                  </a>
                  <a
                    href="#store"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo("store");
                      closePop();
                    }}
                    className="w-full text-start px-4 py-2.5 text-xs font-medium text-[var(--color-text-secondary)] flex items-center gap-2 hover:bg-[var(--color-surface-elevated)] active:bg-[var(--color-surface-elevated)]"
                  >
                    <i className="bi bi-shop text-sm text-[var(--color-primary-light)]" aria-hidden="true" />
                    {tr("Store Settings", "إعدادات المتجر")}
                  </a>
                  <a
                    href="#store"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo("store");
                      setTimeout(() => {
                        window.dispatchEvent(new CustomEvent("matager:select-settings-tab", { detail: "security" }));
                      }, 50);
                      closePop();
                    }}
                    className="w-full text-start px-4 py-2.5 text-xs font-medium text-[var(--color-text-secondary)] flex items-center gap-2 hover:bg-[var(--color-surface-elevated)] active:bg-[var(--color-surface-elevated)]"
                  >
                    <i className="bi bi-shield-lock text-sm text-[var(--color-status-green)]" aria-hidden="true" />
                    {tr("Security & Devices", "الأمان والأجهزة")}
                  </a>
                  {user && user.emailVerified === false && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await resendVerification(locale === "ar" ? "ar" : "en");
                          setVerifyFeedback(res.message);
                        } catch {
                          setVerifyFeedback(tr("Could not send verification email.", "تعذر إرسال رسالة التأكيد."));
                        }
                      }}
                      className="w-full text-start px-4 py-2.5 text-xs font-medium text-[var(--color-status-amber)] flex items-center gap-2 hover:bg-[var(--color-surface-elevated)] active:bg-[var(--color-surface-elevated)]"
                    >
                      <i className="bi bi-envelope-check text-sm" aria-hidden="true" />
                      {tr("Verify Email", "تأكيد البريد الإلكتروني")}
                    </button>
                  )}
                  {verifyFeedback && (
                    <p className="px-4 py-1.5 text-[10px] text-[var(--color-primary-light)]">
                      {verifyFeedback}
                    </p>
                  )}
                  <div className="h-px bg-[var(--color-border-subtle)] my-1" />
                  <button
                    type="button"
                    onClick={async () => {
                      closePop();
                      await logout();
                      window.location.href = "/landing";
                    }}
                    className="w-full text-start px-4 py-2.5 text-xs font-bold text-[var(--color-status-red)] flex items-center gap-2 hover:bg-[var(--color-status-red-bg)] active:bg-[var(--color-status-red-bg)]"
                  >
                    <i className="bi bi-box-arrow-right text-sm" aria-hidden="true" />
                    {tr("Sign Out", "تسجيل الخروج")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Global Command Palette Search Modal */}
        <DashboardCommandSearch
          isOpen={searchOpen}
          onClose={() => setSearchOpen(false)}
          storeId={storeId}
          storeOwnerUid={storeOwnerUid}
          activeFilter={searchValue}
          onApplyFilter={(term) => onSearchChange?.(term)}
          onNavigateSection={navigateTo}
        />
      </>
    );
  }
);

TopNav.displayName = "TopNav";
