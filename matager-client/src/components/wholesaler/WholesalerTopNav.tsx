"use client";

import React from "react";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { useDashboardLanguage } from "@/lib/i18n";
import { useTheme } from "@/theme/useTheme";
import { useAuth } from "@/context/AuthContext";
import { StatusPill } from "@/components/ui/StatusPill";
import { Wholesaler } from "@/lib/wholesalers";

interface WholesalerTopNavProps {
  wholesaler?: Wholesaler | null;
  wholesalerName?: string;
  status?: "active" | "pending" | "suspended";
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_55%,transparent)]";

const iconBtn = `w-8 h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] transition-[background-color,border-color,color] duration-150 flex items-center justify-center text-xs ${focusRing}`;

export const WholesalerTopNav: React.FC<WholesalerTopNavProps> = ({
  wholesaler,
  wholesalerName,
  status: statusProp,
}) => {
  const { locale, toggleLocale, t } = useDashboardLanguage();
  const { theme, toggleTheme } = useTheme();
  const { logout } = useAuth();

  const isAr = locale === "ar";
  const name =
    wholesalerName ||
    (wholesaler
      ? isAr && wholesaler.profile.nameAr
        ? wholesaler.profile.nameAr
        : wholesaler.profile.name
      : "Wholesaler Console");

  const status = statusProp || wholesaler?.profile.status || "active";

  return (
    <header className="sticky top-0 z-50 backdrop-blur-xl bg-[color-mix(in_srgb,var(--color-canvas)_88%,transparent)] border-b border-[var(--color-border)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left: Breadcrumbs */}
        <div className="flex items-center gap-3 shrink-0">
          <a
            href="/"
            className={`flex items-center gap-2 hover:opacity-90 transition-opacity rounded-md ${focusRing}`}
            aria-label="Matager Home"
          >
            <MatagerLogo size="md" showWordmark={true} />
          </a>

          <span
            className="h-4 w-px bg-[var(--color-border)] hidden sm:inline-block"
            aria-hidden="true"
          />

          <div className="flex items-center gap-2 text-xs font-ui">
            <span className="text-[var(--color-text-muted)] hidden sm:inline">
              Matager
            </span>
            <i className="bi bi-chevron-right text-[10px] text-[var(--color-text-dim)] rtl:rotate-180 hidden sm:inline" />
            <span className="text-[var(--color-text-secondary)] font-medium hidden md:inline">
              {t.wholesaler.consoleTitle}
            </span>
            <i className="bi bi-chevron-right text-[10px] text-[var(--color-text-dim)] rtl:rotate-180 hidden md:inline" />
            <span className="text-[var(--color-text-primary)] font-semibold max-w-[180px] sm:max-w-[260px] truncate">
              {name}
            </span>
          </div>

          <StatusPill variant={status === "active" ? "success" : "pending"} className="ms-2">
            {status === "active" ? t.wholesaler.active : t.wholesaler.paused}
          </StatusPill>
        </div>

        {/* Right: Actions, Language, Theme & Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Language Switch */}
          <button
            type="button"
            onClick={toggleLocale}
            className={`px-2.5 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] transition-[background-color,border-color,color] duration-150 flex items-center gap-1.5 font-ui ${focusRing}`}
            aria-label={t.nav.switchLang}
          >
            <i className="bi bi-translate text-xs text-[var(--color-primary-light)]" />
            <span className="text-[11px]">{t.nav.switchLang}</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className={iconBtn}
            aria-label={t.nav.switchTheme}
          >
            {theme === "dark" ? (
              <i className="bi bi-sun text-xs text-[var(--color-status-amber)]" />
            ) : (
              <i className="bi bi-moon-stars text-xs text-[var(--color-primary-light)]" />
            )}
          </button>

          {/* Avatar Chip */}
          <div className="flex items-center gap-2 ps-1">
            <div className="relative">
              <div className="w-8 h-8 rounded-md bg-[var(--color-surface-elevated)] border border-[var(--color-border)] flex items-center justify-center text-[11px] font-mono font-semibold text-[var(--color-text-primary)]">
                {name.slice(0, 2).toUpperCase()}
              </div>
              <span className="absolute -bottom-0.5 -end-0.5 w-2 h-2 rounded-full bg-[var(--color-status-green)] border-2 border-[var(--color-canvas)]" />
            </div>
            <div className="hidden xl:flex flex-col leading-none">
              <span className="text-xs font-semibold font-ui text-[var(--color-text-primary)]">
                {name}
              </span>
              <span className="text-[10px] font-subtitle text-[var(--color-text-muted)] mt-0.5">
                {isAr ? "مورد جملة معتمد" : "Verified Wholesaler"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await logout();
              window.location.href = "/landing";
            }}
            className={`px-2.5 py-1.5 rounded-md bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-[var(--color-status-red)] hover:brightness-110 transition-[filter] flex items-center gap-1.5 text-[11px] font-semibold ${focusRing}`}
            aria-label={isAr ? "تسجيل الخروج" : "Sign Out"}
          >
            <i className="bi bi-box-arrow-right text-xs" />
            <span className="hidden sm:inline">{isAr ? "خروج" : "Sign Out"}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
