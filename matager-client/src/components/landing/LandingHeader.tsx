"use client";

import React, { useState, useEffect, useCallback, memo } from "react";
import Link from "next/link";
import { useLanguage, LanguageSwitcher } from "@/i18n";
import { ThemeToggle } from "@/theme";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { useSmoothScroll } from "@/components/layout/SmoothScrollProvider";
import { Menu, X, ArrowUpRight, LogOut, LayoutDashboard } from "lucide-react";

interface LandingHeaderProps {
  onOpenAuth: (mode?: "signin" | "signup", role?: "owner" | "employee" | "wholesaler") => void;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  dashboardHref: string;
  workspaceLabel?: string;
  userName?: string | null;
  userEmail?: string | null;
  onLogout?: () => void;
}

export const LandingHeader: React.FC<LandingHeaderProps> = memo(({
  onOpenAuth,
  isAuthenticated,
  isAuthLoading,
  dashboardHref,
  workspaceLabel,
  userName,
  userEmail,
  onLogout,
}) => {
  const { t, locale } = useLanguage();
  const isAr = locale === "ar";
  const { scrollTo } = useSmoothScroll();

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const resolvedWorkspaceLabel = workspaceLabel || t.nav.workspace;
  const userInitial = (userName || userEmail || "M").trim().charAt(0).toUpperCase();

  const handleLogoutClick = useCallback(async () => {
    if (!onLogout || isLoggingOut) return;
    setIsLoggingOut(true);
    setMobileOpen(false);
    try {
      await onLogout();
    } finally {
      setIsLoggingOut(false);
    }
  }, [onLogout, isLoggingOut]);

  useEffect(() => {
    const handleScroll = () => {
      const next = window.scrollY > 16;
      setScrolled((prev) => (prev === next ? prev : next));
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const handleNavClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
      e.preventDefault();
      setMobileOpen(false);
      const targetId = href.replace("#", "");
      if (targetId === "top") {
        scrollTo(0);
        return;
      }
      const element = document.getElementById(targetId);
      if (element) {
        scrollTo(element, { offset: -84 });
      }
    },
    [scrollTo]
  );

  const navLinks = [
    { href: "#pillars", label: isAr ? "القدرات" : "Capabilities" },
    { href: "#platform", label: isAr ? "المنصة" : "Platform" },
    { href: "#how-it-works", label: isAr ? "التشغيل" : "Operations" },
    { href: "#ecosystem", label: isAr ? "الحلول" : "Solutions" },
    { href: "#pricing", label: isAr ? "الأسعار" : "Pricing" },
  ];

  return (
    <header
      suppressHydrationWarning
      className={`fixed top-0 inset-x-0 z-50 transition-[background-color,border-color] duration-200 ${
        scrolled || mobileOpen
          ? "bg-[color-mix(in_srgb,var(--color-canvas)_92%,transparent)] backdrop-blur-xl border-b border-[var(--color-border)]"
          : "bg-transparent border-b border-transparent"
      }`}
    >
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <a
          href="#top"
          onClick={(e) => handleNavClick(e, "#top")}
          className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-light)] rounded-md shrink-0"
          aria-label={t.hero.brand}
        >
          <MatagerLogo size="sm" showWordmark={true} animated={false} />
          <span className="hidden sm:inline-flex items-center h-4 px-1.5 rounded-[3px] border border-[var(--color-border)] text-[9px] font-mono font-medium tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
            EG
          </span>
        </a>

        {/* Desktop Business Navigation */}
        <nav
          aria-label={isAr ? "التنقل الرئيسي" : "Primary navigation"}
          className="hidden lg:flex items-center gap-1"
        >
          {navLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleNavClick(e, item.href)}
              className="relative px-3 py-2 rounded-md text-[12.5px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]/60 transition-colors group"
            >
              {item.label}
              <span className="absolute inset-x-3 -bottom-px h-px bg-[var(--color-primary-light)] scale-x-0 group-hover:scale-x-100 origin-center transition-transform duration-200" />
            </a>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1 pe-2 me-0.5 border-e border-[var(--color-border-subtle)]">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>

          {isAuthLoading ? (
            <div
              className="flex items-center gap-2"
              aria-hidden="true"
            >
              <div className="hidden sm:block h-8 w-16 rounded-md bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] animate-pulse" />
              <div className="h-8 w-28 sm:w-32 rounded-md bg-[var(--color-surface-elevated)] border border-[var(--color-border)] animate-pulse" />
            </div>
          ) : isAuthenticated ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              {userName && (
                <div
                  className="hidden md:inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] max-w-[170px]"
                  title={userEmail || userName}
                >
                  <span className="w-5 h-5 rounded-full bg-[color-mix(in_srgb,var(--color-primary-light)_18%,transparent)] border border-[color-mix(in_srgb,var(--color-primary-light)_35%,transparent)] text-[10px] font-semibold text-[var(--color-primary-light)] flex items-center justify-center shrink-0">
                    {userInitial}
                  </span>
                  <span className="text-[12px] font-medium text-[var(--color-text-secondary)] truncate">
                    {userName}
                  </span>
                </div>
              )}

              <Link
                href={dashboardHref}
                className="btn-primary-pill text-[12.5px] py-1.5 px-3 sm:px-3.5"
              >
                <LayoutDashboard className="w-3.5 h-3.5 opacity-85" aria-hidden="true" />
                <span>{resolvedWorkspaceLabel}</span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl-flip opacity-80" aria-hidden="true" />
              </Link>

              {onLogout && (
                <button
                  type="button"
                  onClick={handleLogoutClick}
                  disabled={isLoggingOut}
                  aria-label={t.nav.signOut}
                  title={t.nav.signOut}
                  className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-status-red)] hover:border-[var(--color-status-red-border)] hover:bg-[var(--color-status-red-bg)] transition-colors disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5 rtl-flip" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenAuth("signin", "owner")}
                className="btn-ghost-action text-[12.5px] py-1.5 px-2.5 hidden sm:inline-flex"
              >
                {t.nav.signIn}
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth("signup", "owner")}
                className="btn-primary-pill text-[12.5px] py-1.5 px-3 sm:px-3.5"
              >
                <span>{t.nav.getStarted}</span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl-flip opacity-80" aria-hidden="true" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={isAr ? "فتح القائمة" : "Open menu"}
            className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation sheet */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-canvas)_98%,transparent)] backdrop-blur-xl">
          <nav className="max-w-[1320px] mx-auto px-4 py-3 grid gap-1" aria-label={isAr ? "التنقل" : "Navigation"}>
            {navLinks.map((item, i) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                className="flex items-center justify-between px-2.5 py-2.5 rounded-md text-[13px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
              >
                <span className="flex items-center gap-3">
                  <span className="font-mono text-[10px] text-[var(--color-text-dim)]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {item.label}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 rtl-flip opacity-40" aria-hidden="true" />
              </a>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2 pt-3 border-t border-[var(--color-border-subtle)]">
              <div className="flex items-center gap-1.5">
                <LanguageSwitcher />
                <ThemeToggle />
              </div>
              {isAuthLoading ? (
                <div className="h-8 w-28 rounded-md bg-[var(--color-surface-elevated)] animate-pulse" aria-hidden="true" />
              ) : isAuthenticated ? (
                <div className="flex items-center gap-1.5">
                  <Link
                    href={dashboardHref}
                    onClick={() => setMobileOpen(false)}
                    className="btn-primary-pill text-[12px] py-1.5 px-2.5"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{resolvedWorkspaceLabel}</span>
                  </Link>
                  {onLogout && (
                    <button
                      type="button"
                      onClick={handleLogoutClick}
                      disabled={isLoggingOut}
                      className="btn-ghost-action text-[12px] py-1.5 px-2 text-[var(--color-text-muted)] hover:text-[var(--color-status-red)]"
                      aria-label={t.nav.signOut}
                    >
                      <LogOut className="w-3.5 h-3.5 rtl-flip" aria-hidden="true" />
                      <span>{t.nav.signOut}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenAuth("signin", "owner");
                    }}
                    className="btn-ghost-action text-[12px] py-1.5 px-2.5"
                  >
                    {t.nav.signIn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenAuth("signup", "owner");
                    }}
                    className="btn-primary-pill text-[12px] py-1.5 px-2.5"
                  >
                    {t.nav.getStarted}
                  </button>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
});

LandingHeader.displayName = "LandingHeader";
