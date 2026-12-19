"use client";

import React, { useState, useEffect, useCallback, memo } from "react";
import { useLanguage, LanguageSwitcher } from "@/i18n";
import { ThemeToggle } from "@/theme";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { useSmoothScroll } from "@/components/layout/SmoothScrollProvider";
import { Menu, X, ArrowUpRight } from "lucide-react";

interface LandingHeaderProps {
  onOpenAuth: (mode?: "signin" | "signup", role?: "owner" | "employee" | "wholesaler") => void;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  dashboardHref: string;
}

export const LandingHeader: React.FC<LandingHeaderProps> = memo(({ onOpenAuth, isAuthenticated, isAuthLoading, dashboardHref }) => {
  const { t, locale } = useLanguage();
  const isAr = locale === "ar";
  const { scrollTo } = useSmoothScroll();

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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

          {!isAuthenticated && !isAuthLoading && <button
            type="button"
            onClick={() => onOpenAuth("signin", "owner")}
            className="btn-ghost-action text-[12.5px] py-1.5 px-2.5 hidden sm:inline-flex"
          >
            {t.nav.signIn}
          </button>}

          <a
            href={isAuthenticated ? dashboardHref : undefined}
            onClick={(event) => {
              if (!isAuthenticated) { event.preventDefault(); onOpenAuth("signup", "owner"); }
            }}
            className="btn-primary-pill text-[12.5px] py-1.5 px-3 sm:px-3.5"
          >
            <span>{isAuthenticated ? t.nav.workspace : t.nav.getStarted}</span>
            <ArrowUpRight className="w-3.5 h-3.5 rtl-flip opacity-80" aria-hidden="true" />
          </a>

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
            <div className="flex items-center justify-between mt-2 pt-3 border-t border-[var(--color-border-subtle)]">
              <div className="flex items-center gap-1.5">
                <LanguageSwitcher />
                <ThemeToggle />
              </div>
              {isAuthenticated ? <a href={dashboardHref} className="btn-primary-pill text-[12px] py-1.5 px-2.5">{t.nav.workspace}</a> : <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAuth("signin", "owner");
                }}
                className="btn-ghost-action text-[12px] py-1.5 px-2.5"
              >
                {t.nav.signIn}
              </button>}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
});

LandingHeader.displayName = "LandingHeader";
