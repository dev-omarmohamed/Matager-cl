"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/i18n";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { ShieldCheck, Download, ArrowRight } from "lucide-react";

interface LandingFooterProps {
  onOpenAuth: (mode?: "signin" | "signup", role?: "owner" | "employee") => void;
  onOpenDownload?: () => void;
  isAuthenticated?: boolean;
  dashboardHref?: string;
  workspaceLabel?: string;
}

export const LandingFooter: React.FC<LandingFooterProps> = ({
  onOpenAuth,
  onOpenDownload,
  isAuthenticated = false,
  dashboardHref = "/dashboard",
  workspaceLabel,
}) => {
  const { t, locale } = useLanguage();
  const isAr = locale === "ar";
  const resolvedWorkspaceLabel = workspaceLabel || t.nav.workspace;

  return (
    <footer className="w-full relative border-t border-[var(--color-border)] bg-[var(--color-surface)]/40">
      {/* ─── FINAL ARCHITECTURAL CTA BAND ─── */}
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="surface-card corner-frame p-8 sm:p-12 lg:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-4 text-start">
            <p className="eyebrow !text-[var(--color-primary-light)]">
              {isAr ? "ابدأ التشغيل" : "Start Operating"}
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl lg:text-[44px] font-bold leading-[1.06] tracking-[-0.03em] text-[var(--color-text-primary)]">
              {t.finalCta.heading}
            </h2>
            <p className="text-sm sm:text-base text-[var(--color-text-secondary)] leading-relaxed max-w-[54ch]">
              {t.finalCta.subhead}
            </p>
            <div className="pt-1 text-xs text-[var(--color-text-muted)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--color-status-green)] shrink-0" aria-hidden="true" />
              <span>{t.finalCta.noCardRequired}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isAuthenticated ? (
              <Link
                href={dashboardHref}
                className="btn-primary-pill text-sm py-3 px-5"
              >
                <span>{resolvedWorkspaceLabel}</span>
                <ArrowRight className="w-4 h-4 rtl-flip" aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth("signup", "owner")}
                className="btn-primary-pill text-sm py-3 px-5"
              >
                <span>{t.finalCta.primaryButton}</span>
                <ArrowRight className="w-4 h-4 rtl-flip" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenDownload}
              className="btn-outline-action text-sm py-3 px-5"
            >
              <Download className="w-4 h-4 opacity-75" aria-hidden="true" />
              <span>{t.finalCta.secondaryButton}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ─── TECHNICAL TERMINAL FOOTER BAR ─── */}
      <div className="border-t border-[var(--color-border-subtle)] py-8 px-4 sm:px-6 bg-[var(--color-canvas)]">
        <div className="max-w-[1320px] mx-auto flex flex-col md:flex-row items-center justify-between gap-5 text-xs text-[var(--color-text-secondary)]">
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <a href="#top" aria-label="Matager">
              <MatagerLogo size="sm" showWordmark={true} animated={false} />
            </a>
            <span className="hidden sm:inline-block text-[var(--color-border-hover)]">/</span>
            <span className="text-[var(--color-text-muted)]">
              {t.footer.tagline}
            </span>
          </div>

          <div className="font-mono text-[11px] text-[var(--color-text-muted)]">
            © {new Date().getFullYear()} {t.footer.rights}
          </div>
        </div>
      </div>
    </footer>
  );
};
