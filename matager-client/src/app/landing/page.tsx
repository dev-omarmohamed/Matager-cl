"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useLanguage, LanguageSwitcher } from "@/i18n";
import { ThemeToggle } from "@/theme";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { SystemShowcaseSection } from "@/components/landing/SystemShowcaseSection";
import { ValuePillars } from "@/components/landing/ValuePillars";
import { MultiDeviceExperience } from "@/components/landing/MultiDeviceExperience";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { EcosystemGrid } from "@/components/landing/EcosystemGrid";
import { TestimonialsSection } from "@/components/landing/TestimonialsSection";
import { IntegrationsGrid } from "@/components/landing/IntegrationsGrid";
import { PricingCalculator, InitialPlanOptions } from "@/components/landing/PricingCalculator";
import { WholesalerCTABanner } from "@/components/landing/WholesalerCTABanner";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { AuthModal } from "@/components/auth/AuthModal";
import { DownloadAppModal } from "@/components/modals/DownloadAppModal";
import { WholesaleContactModal } from "@/components/modals/WholesaleContactModal";
import { useDownloadApp } from "@/hooks/useDownloadApp";
import { LiveRegion } from "@/components/common/LiveRegion";
import { LanguageTransitionOverlay } from "@/components/common/LanguageTransitionOverlay";
import { GsapScrollManager } from "@/components/layout/GsapScrollManager";
import { ArrowRight, Building2, CheckCircle2, Download, ShieldCheck, Zap, Globe2 } from "lucide-react";

export default function LandingPage() {
  const { t, locale } = useLanguage();
  const isAr = locale === "ar";

  // Auth modal management
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");
  const [authRole, setAuthRole] = useState<"owner" | "employee" | "wholesaler">("owner");
  const [initialPlanOptions, setInitialPlanOptions] = useState<InitialPlanOptions | undefined>(
    undefined
  );

  // Contact requests modal (wholesaler or storeowner enterprise > 550)
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [contactModalMode, setContactModalMode] = useState<"wholesaler" | "storeowners">(
    "wholesaler"
  );

  // App download modal & OS redirect hook
  const { isDownloadModalOpen, handleDownload, closeDownloadModal } = useDownloadApp();

  // Screen-reader live region announcement
  const [announcement, setAnnouncement] = useState("");

  const handleOpenAuth = useCallback(
    (
      mode: "signin" | "signup" = "signin",
      role: "owner" | "employee" | "wholesaler" = "owner",
      options?: InitialPlanOptions
    ) => {
      setAuthMode(mode);
      setAuthRole(role);
      setInitialPlanOptions(options);
      setAuthModalOpen(true);
      setAnnouncement(
        mode === "signup"
          ? "Opening Matager merchant signup portal."
          : "Opening Matager sign in portal."
      );
    },
    []
  );

  const handleOpenEnterpriseContact = useCallback(() => {
    setContactModalMode("storeowners");
    setContactModalOpen(true);
  }, []);

  const handleOpenWholesaleContact = useCallback(() => {
    setContactModalMode("wholesaler");
    setContactModalOpen(true);
  }, []);

  const handleCloseAuth = useCallback(() => setAuthModalOpen(false), []);
  const handleCloseContact = useCallback(() => setContactModalOpen(false), []);
  const handleOpenDownload = useCallback(() => handleDownload(), [handleDownload]);

  // Detect query param ?auth=signin, ?auth=signup, ?reset=1, or Firebase ?mode=resetPassword&oobCode=...
  useEffect(() => {
    if (typeof window === "undefined") return;
    const searchParams = new URLSearchParams(window.location.search);
    const modeParam = searchParams.get("mode");
    const oobCode = searchParams.get("oobCode");
    if (modeParam === "resetPassword" && oobCode) {
      window.location.replace(`/reset-password?oobCode=${encodeURIComponent(oobCode)}`);
      return;
    }
    const authQuery = searchParams.get("auth");
    const resetDone = searchParams.get("reset");
    if (authQuery === "signin" || resetDone === "1") {
      handleOpenAuth("signin", "owner");
    } else if (authQuery === "signup") {
      handleOpenAuth("signup", "owner");
    }
  }, [handleOpenAuth]);

  const executiveHighlights = [
    {
      icon: Zap,
      value: "99.98%",
      label: isAr ? "استقرار وتشغيل مستمر" : "Platform Uptime SLA",
    },
    {
      icon: Building2,
      value: isAr ? "متعدد الفروع" : "Omnichannel",
      label: isAr ? "كاشير POS + متجر إلكتروني" : "Unified POS & Storefront",
    },
    {
      icon: ShieldCheck,
      value: isAr ? "تسوية فورية" : "PCI-DSS Ready",
      label: isAr ? "بوابات دفع كاشير ومحاكم أمان" : "Instant Kashier Settlements",
    },
    {
      icon: Globe2,
      value: isAr ? "توريد B2B" : "B2B Supply",
      label: isAr ? "شبكة موردين وتجار جملة معتمدين" : "Verified Wholesaler Network",
    },
  ];

  return (
    <GsapScrollManager>
      <div className="min-h-screen w-full bg-[var(--color-canvas)] text-[var(--color-text-primary)] relative overflow-x-hidden selection:bg-[var(--color-primary-light)]/25">
        {/* Subtle Executive Grid Background */}
        <div className="landing-grid-bg opacity-60" aria-hidden="true" />

        {/* Screen-reader live region announcer */}
        <LiveRegion message={announcement} />

        {/* Smooth animated language switching transition overlay */}
        <LanguageTransitionOverlay />

        {/* Persistent Business Navigation Header */}
        <LandingHeader onOpenAuth={handleOpenAuth} />

        <main id="top" className="relative pt-24 sm:pt-32">
          {/* ══════════════════════════════════════════════════════════════════════
              SECTION 1: EXECUTIVE B2B HERO
              ══════════════════════════════════════════════════════════════════════ */}
          <section className="relative px-4 sm:px-6 pt-6 sm:pt-12 pb-16 sm:pb-24">
            {/* Subtle top radial accent */}
            <div
              className="pointer-events-none absolute inset-x-0 -top-16 h-[420px] opacity-80"
              style={{ background: "var(--gradient-atmospheric)" }}
              aria-hidden="true"
            />

            <div className="relative max-w-[1120px] mx-auto text-center">
              {/* Mobile-only quick locale/theme controls */}
              <div className="sm:hidden inline-flex items-center gap-1.5 p-1 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] mb-6">
                <LanguageSwitcher />
                <div className="w-[1px] h-4 bg-[var(--color-border)]" />
                <ThemeToggle />
              </div>

              {/* Enterprise Eyebrow */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--color-badge-bg)] border border-[var(--color-badge-border)] text-[var(--color-badge-text)] text-xs font-semibold mb-6">
                <span className="w-2 h-2 rounded-full bg-[var(--color-accent-mint)]" />
                <span>
                  {isAr
                    ? "منصة التجارة الموحدة للشركات وتجار التجزئة والجملة"
                    : "Unified Commerce Infrastructure for Retail & B2B Wholesale"}
                </span>
              </div>

              {/* Hero Headline */}
              <div className="space-y-5 max-w-[860px] mx-auto">
                <h1 className="font-heading text-[34px] sm:text-[48px] md:text-[56px] font-bold leading-[1.08] text-[var(--color-text-primary)] tracking-tight">
                  {t.hero.brand} — {t.hero.tagline}
                </h1>

                <p className="text-[16px] sm:text-[18px] text-[var(--color-text-secondary)] leading-[1.6] max-w-[660px] mx-auto">
                  {t.hero.supporting}
                </p>
              </div>

              {/* Primary & Secondary Business CTAs */}
              <div className="flex flex-wrap items-center justify-center gap-3.5 mt-9">
                <button
                  type="button"
                  onClick={() => handleOpenAuth("signup", "owner")}
                  className="btn-primary-pill text-[15px] py-3 px-6"
                >
                  <span>{t.hero.primaryCta}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>

                <button
                  type="button"
                  onClick={(e) => handleDownload(e.currentTarget)}
                  className="btn-outline-action text-[15px] py-3 px-6"
                >
                  <Download className="w-4 h-4 opacity-75" />
                  <span>{t.hero.secondaryCta}</span>
                </button>
              </div>

              {/* Trust Line */}
              <div className="mt-6 text-[13px] text-[var(--color-text-muted)] flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--color-accent-mint)] shrink-0" />
                <span>{t.hero.trustLine}</span>
              </div>

              {/* Executive KPI / SLA Strip */}
              <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-start">
                {executiveHighlights.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/90 px-4 py-4 flex items-start gap-3 shadow-sm"
                    >
                      <div className="w-9 h-9 rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] flex items-center justify-center shrink-0 text-[var(--color-primary-light)]">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-heading font-bold text-[var(--color-text-primary)] tabular-nums truncate">
                          {item.value}
                        </div>
                        <div className="text-xs text-[var(--color-text-secondary)] mt-0.5 leading-snug">
                          {item.label}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SECTION 2: PLATFORM WORKSPACE SHOWCASE */}
          <SystemShowcaseSection />

          {/* SECTION 3: CORE BUSINESS PILLARS (4-Column Grid) */}
          <ValuePillars />

          {/* SECTION 3.5: MULTI-DEVICE EXPERIENCE */}
          <MultiDeviceExperience
            onOpenAuth={handleOpenAuth}
            onOpenDownload={handleOpenDownload}
          />

          {/* SECTION 4: HOW IT WORKS (3-Step Progression) */}
          <HowItWorks />

          {/* SECTION 5: ECOSYSTEM MODULES (3x2 Enterprise Grid) */}
          <EcosystemGrid />

          {/* SECTION 6: CUSTOMER & PARTNER STORIES */}
          <TestimonialsSection />

          {/* SECTION 7: INTEGRATIONS */}
          <IntegrationsGrid />

          {/* SECTION 8: COMMERCIAL VOLUME & PRICING CALCULATOR */}
          <PricingCalculator
            onOpenAuth={handleOpenAuth}
            onOpenEnterpriseContact={handleOpenEnterpriseContact}
          />

          {/* SECTION 9: WHOLESALER B2B SUPPLY CTA BANNER */}
          <WholesalerCTABanner onOpenContact={handleOpenWholesaleContact} />
        </main>

        {/* FOOTER */}
        <LandingFooter onOpenAuth={handleOpenAuth} onOpenDownload={handleOpenDownload} />

        {/* MODALS (Mounted only when open to eliminate idle reconciliation cost) */}
        {authModalOpen && (
          <AuthModal
            isOpen={authModalOpen}
            initialMode={authMode}
            initialRole={authRole}
            initialPlanOptions={initialPlanOptions}
            onOpenEnterpriseContact={handleOpenEnterpriseContact}
            onClose={handleCloseAuth}
          />
        )}

        {isDownloadModalOpen && (
          <DownloadAppModal
            isOpen={isDownloadModalOpen}
            onClose={closeDownloadModal}
          />
        )}

        {contactModalOpen && (
          <WholesaleContactModal
            isOpen={contactModalOpen}
            mode={contactModalMode}
            onClose={handleCloseContact}
          />
        )}
      </div>
    </GsapScrollManager>
  );
}
