"use client";

import React, { useState, useEffect, useCallback, memo } from "react";
import { useLanguage, LanguageSwitcher } from "@/i18n";
import { ThemeToggle } from "@/theme";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { useSmoothScroll } from "@/components/layout/SmoothScrollProvider";

interface LandingHeaderProps {
  onOpenAuth: (mode?: "signin" | "signup", role?: "owner" | "employee" | "wholesaler") => void;
}

export const LandingHeader: React.FC<LandingHeaderProps> = memo(({ onOpenAuth }) => {
  const { t, locale } = useLanguage();
  const isAr = locale === "ar";
  const { scrollTo } = useSmoothScroll();

  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const next = window.scrollY > 24;
      setScrolled((prev) => (prev === next ? prev : next));
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleNavClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
      e.preventDefault();
      const targetId = href.replace("#", "");
      if (targetId === "top") {
        scrollTo(0);
        return;
      }
      const element = document.getElementById(targetId);
      if (element) {
        scrollTo(element, { offset: -88 });
      }
    },
    [scrollTo]
  );

  const navLinks = [
    { href: "#pillars", label: isAr ? "المزايا" : "Platform" },
    { href: "#how-it-works", label: isAr ? "كيف يعمل" : "How It Works" },
    { href: "#ecosystem", label: isAr ? "المنظومة" : "Solutions" },
    { href: "#pricing", label: isAr ? "الأسعار" : "Pricing" },
  ];

  return (
    <header
      suppressHydrationWarning
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-200 border-b ${
        scrolled
          ? "bg-[var(--color-canvas)]/92 backdrop-blur-xl border-[var(--color-border)] shadow-sm"
          : "bg-[var(--color-canvas)]/70 backdrop-blur-md border-transparent"
      }`}
    >
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <a
          href="#top"
          onClick={(e) => handleNavClick(e, "#top")}
          className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-light)] rounded-lg shrink-0"
          aria-label={t.hero.brand}
        >
          <MatagerLogo size="sm" showWordmark={true} animated={false} />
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
              className="px-3.5 py-2 rounded-lg text-[13px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]/60 transition-colors"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Actions: Locale, Theme, Auth */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div className="hidden sm:flex items-center gap-1 pe-1 border-e border-[var(--color-border)]">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>

          <button
            type="button"
            onClick={() => onOpenAuth("signin", "owner")}
            className="btn-ghost-action text-[13px] py-2 px-3"
          >
            {t.nav.signIn}
          </button>

          <button
            type="button"
            onClick={() => onOpenAuth("signup", "owner")}
            className="btn-primary-pill text-[13px] py-2 px-4"
          >
            <span>{t.nav.getStarted}</span>
          </button>
        </div>
      </div>
    </header>
  );
});

LandingHeader.displayName = "LandingHeader";
