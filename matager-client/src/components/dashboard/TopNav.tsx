"use client";

import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { useTheme } from "@/theme/useTheme";
import { APP_ROUTES, buildStorefrontUrl, buildCashierUrl, buildStudioUrl } from "@/config/routes";
import { useAuth } from "@/context/AuthContext";
import { useDash } from "@/lib/useDash";
import { useFeatureConfig } from "@/context/FeatureConfigContext";
import type { DashboardSectionId } from "@/lib/dashboard-search";
import { DashboardCommandSearch } from "./DashboardCommandSearch";
import { Tooltip } from "./ui/tooltip";
import { focusRing } from "./ui/styles";

interface TopNavProps {
  onSearchChange?: (term: string) => void;
  searchValue?: string;
  onNavigateSection?: (section: DashboardSectionId) => void;
  storeOwnerUid?: string;
}

type Popover = "quick" | null;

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
  `absolute z-50 ${origin} bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl shadow-[var(--shadow-pop)] overflow-hidden transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none ${open
    ? "opacity-100 translate-y-0 visible"
    : "opacity-0 -translate-y-1 invisible pointer-events-none"
  }`;

const asideBtnBase = `h-9 rounded-xl flex items-center justify-center shrink-0 text-xs border-0 outline-none transition-colors duration-150 active:translate-y-px ${focusRing}`;
const asideBtnIdle = `${asideBtnBase} w-9 bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]`;
const asideBtnActive = `${asideBtnBase} w-9 bg-[var(--color-primary-light)] text-white shadow-[0_4px_12px_-2px_rgba(37,99,235,0.4)] hover:brightness-105`;

export const TopNav: React.FC<TopNavProps> = React.memo(
  ({ onSearchChange, searchValue = "", onNavigateSection, storeOwnerUid }) => {
    const { toggleLocale, t, tr } = useDash();
    const { theme, toggleTheme } = useTheme();
    const searchParams = useSearchParams();
    const { user, activeStoreId } = useAuth();
    const { can } = useFeatureConfig();

    const [popover, setPopover] = useState<Popover>(null);
    const [searchOpen, setSearchOpen] = useState(false);
    const [isMac, setIsMac] = useState(false);

    const quickRef = useRef<HTMLDivElement>(null);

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

    const quickLinks = useMemo(() => {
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
          { label: tr("Permissions", "الصلاحيات"), icon: "bi-shield-lock", href: "#features", section: "features", featureKey: "dashboard.feature_config", tone: "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)]" },
          { label: tr("Builder", "الباني والبيانات"), icon: "bi-layers-half", href: "#builder", section: "builder", featureKey: "dashboard.store", tone: "text-[var(--color-status-blue)] bg-[var(--color-status-blue-bg)]" },
          { label: tr("Cashier", "الكاشير"), icon: "bi-pc-display", href: buildCashierUrl(storeId), featureKey: "pos.enabled", tone: "text-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)]", external: true },
          { label: tr("Fullscreen Studio", "استوديو متاجر"), icon: "bi-layers", href: buildStudioUrl(storeId), tone: "text-[var(--color-status-purple)] bg-[var(--color-status-purple-bg)]", external: true },
          { label: tr("Store", "المتجر"), icon: "bi-gear", href: "#store", section: "store", featureKey: "dashboard.store", tone: "text-[var(--color-text-secondary)] bg-[var(--color-surface-elevated)]" },
        ];
      return allQuickLinks.filter((item) => !item.featureKey || can(item.featureKey));
    }, [tr, storeId, can]);

    const closePop = useCallback(() => setPopover(null), []);
    useDismiss(popover === "quick", closePop, quickRef);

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
        <header className="sticky top-0 z-50 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur-xl">
          <div className="mx-auto flex h-14 max-w-[var(--layout-content-max)] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6 lg:px-8">
            {/* Brand */}
            <Tooltip label={tr("Dashboard Home", "الرئيسية")} placement="bottom">
              <a
                href={APP_ROUTES.dashboard}
                className={`flex shrink-0 items-center rounded-xl border-0 outline-none px-2.5 py-1.5 transition-colors hover:bg-[var(--color-surface-hover)] ${focusRing}`}
                aria-label="Matager Home"
              >
                <MatagerLogo size="sm" showWordmark={true} />
              </a>
            </Tooltip>

            {/* Desktop Command Search Trigger */}
            <div className="hidden max-w-xl flex-1 items-center md:flex">
              <div
                className={`group flex w-full items-center rounded-xl border bg-[var(--color-surface-elevated)] transition-colors ${hasActiveFilter
                  ? "border-[var(--color-primary-light)] ring-1 ring-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)]"
                  : "border-[var(--color-border-subtle)] hover:border-[var(--color-border)]"
                  }`}
              >
                <button
                  type="button"
                  onClick={openSearch}
                  aria-label={t.nav.searchPlaceholder}
                  aria-haspopup="dialog"
                  aria-expanded={searchOpen}
                  className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-2 ps-3 pe-2 text-start border-0 outline-none ${focusRing}`}
                >
                  <i
                    className={`bi bi-search shrink-0 text-[11px] transition-colors ${hasActiveFilter
                      ? "text-[var(--color-primary-light)]"
                      : "text-[var(--color-text-muted)] group-hover:text-[var(--color-text-secondary)]"
                      }`}
                    aria-hidden="true"
                  />
                  {hasActiveFilter ? (
                    <span className="flex min-w-0 items-center gap-1.5 text-xs">
                      <span className="shrink-0 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--color-primary-light)]">
                        {tr("Filter", "تصفية")}:
                      </span>
                      <span className="truncate font-semibold text-[var(--color-text-primary)]">
                        {searchValue}
                      </span>
                    </span>
                  ) : (
                    <span className="truncate text-[12px] text-[var(--color-text-muted)]">
                      {tr(
                        "Search orders, products, customers, commands...",
                        "ابحث في الطلبات، المنتجات، العملاء والأوامر..."
                      )}
                    </span>
                  )}
                </button>

                {hasActiveFilter ? (
                  <Tooltip label={tr("Clear active filter", "مسح التصفية النشطة")} placement="bottom">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSearchChange?.("");
                      }}
                      aria-label={tr("Clear active filter", "مسح التصفية النشطة")}
                      className={`me-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-0 outline-none text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
                    >
                      <i className="bi bi-x-lg text-[9px]" aria-hidden="true" />
                    </button>
                  </Tooltip>
                ) : (
                  <button
                    type="button"
                    onClick={openSearch}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="me-2 hidden shrink-0 items-center gap-1 border-0 outline-none lg:inline-flex"
                  >
                    <span className="kbd">{isMac ? "⌘" : "Ctrl"}</span>
                    <span className="kbd">K</span>
                  </button>
                )}
              </div>
            </div>

            {/* Sidebar-matched Horizontal Rail Controls */}
            <div className="flex shrink-0 items-center gap-1 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-1">
              {/* Mobile Search Trigger */}
              <Tooltip label={tr("Open search", "فتح البحث")} placement="bottom">
                <button
                  type="button"
                  className={`${asideBtnIdle} md:hidden relative`}
                  onClick={openSearch}
                  aria-label={tr("Open search", "فتح البحث")}
                  aria-haspopup="dialog"
                  aria-expanded={searchOpen}
                >
                  <i className="bi bi-search" aria-hidden="true" />
                  {hasActiveFilter && (
                    <span className="absolute top-1.5 end-1.5 h-2 w-2 rounded-full bg-[var(--color-primary-light)] ring-2 ring-[var(--color-surface-elevated)]" />
                  )}
                </button>
              </Tooltip>


              {/* Language */}
              <Tooltip label={t.nav.switchLang} placement="bottom">
                <button
                  type="button"
                  onClick={toggleLocale}
                  aria-label={t.nav.switchLang}
                  className={`${asideBtnBase} w-9 sm:w-auto sm:gap-1.5 sm:px-2.5 bg-transparent font-bold font-ui text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]`}
                >
                  <i className="bi bi-translate text-[var(--color-primary-light)]" aria-hidden="true" />
                  <span className="hidden text-[11px] sm:inline">{t.nav.switchLang}</span>
                </button>
              </Tooltip>

              {/* Theme */}
              <Tooltip label={t.nav.switchTheme} placement="bottom">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={t.nav.switchTheme}
                  className={asideBtnIdle}
                >
                  <i
                    className={`bi ${theme === "dark"
                      ? "bi-sun text-[var(--color-status-amber)]"
                      : "bi-moon-stars text-[var(--color-primary-light)]"
                      }`}
                    aria-hidden="true"
                  />
                </button>
              </Tooltip>

              {/* Open Storefront */}

            </div>
          </div>
        </header>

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