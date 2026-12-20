"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage, LanguageSwitcher } from "@/i18n";
import { ThemeToggle } from "@/theme";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { SystemShowcaseSection } from "@/components/landing/SystemShowcaseSection";
import { PlatformExplorer } from "@/components/landing/PlatformExplorer";
import { ValuePillars } from "@/components/landing/ValuePillars";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { EcosystemGrid } from "@/components/landing/EcosystemGrid";
import { IntegrationsGrid } from "@/components/landing/IntegrationsGrid";
import {
  PricingCalculator,
  InitialPlanOptions,
} from "@/components/landing/PricingCalculator";
import { WholesalerCTABanner } from "@/components/landing/WholesalerCTABanner";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { AuthModal } from "@/components/auth/AuthModal";
import { DownloadAppModal } from "@/components/modals/DownloadAppModal";
import { WholesaleContactModal } from "@/components/modals/WholesaleContactModal";
import { useDownloadApp } from "@/hooks/useDownloadApp";
import { LiveRegion } from "@/components/common/LiveRegion";
import { LanguageTransitionOverlay } from "@/components/common/LanguageTransitionOverlay";
import { useAuth } from "@/context/AuthContext";
import {
  getWorkspaceKind,
  resolveDefaultWorkspaceUrl,
  resolveSafeNextUrl,
} from "@/config/routes";
import { GsapScrollManager } from "@/components/layout/GsapScrollManager";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  ShieldCheck,
  Zap,
  Globe2,
  CircleDot,
  LayoutDashboard,
  LogIn,
} from "lucide-react";

export default function LandingPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, user, activeStoreId, wholesalerId, logout } = useAuth();
  const { t, locale } = useLanguage();
  const isAr = locale === "ar";

  const workspaceHref = useMemo(
    () => resolveDefaultWorkspaceUrl(user, { activeStoreId, wholesalerId }),
    [user, activeStoreId, wholesalerId],
  );

  const workspaceLabel = useMemo(() => {
    switch (getWorkspaceKind(user?.role)) {
      case "admin":
        return t.nav.adminConsole;
      case "wholesaler":
        return t.nav.wholesalerPortal;
      case "cashier":
        return t.nav.posTerminal;
      case "storefront":
        return t.nav.openStorefront;
      case "dashboard":
      default:
        return t.nav.goToDashboard;
    }
  }, [user?.role, t.nav]);

  // Auth modal management
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");
  const [authRole, setAuthRole] = useState<"owner" | "employee" | "wholesaler">(
    "owner",
  );
  const [authNextUrl, setAuthNextUrl] = useState<string | null>(null);
  const [initialPlanOptions, setInitialPlanOptions] = useState<
    InitialPlanOptions | undefined
  >(undefined);

  // Contact requests modal (wholesaler or storeowner enterprise > 550)
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [contactModalMode, setContactModalMode] = useState<
    "wholesaler" | "storeowners"
  >("wholesaler");

  // App download modal & OS redirect hook
  const { isDownloadModalOpen, handleDownload, closeDownloadModal } =
    useDownloadApp();

  // Screen-reader live region announcement
  const [announcement, setAnnouncement] = useState("");

  const handleOpenAuth = useCallback(
    (
      mode: "signin" | "signup" = "signin",
      role: "owner" | "employee" | "wholesaler" = "owner",
      options?: InitialPlanOptions,
    ) => {
      if (isAuthenticated) {
        router.replace(workspaceHref);
        return;
      }
      setAuthMode(mode);
      setAuthRole(role);
      setInitialPlanOptions(options);
      setAuthModalOpen(true);
      setAnnouncement(
        mode === "signup"
          ? "Opening Matager merchant signup portal."
          : "Opening Matager sign in portal.",
      );
    },
    [isAuthenticated, router, workspaceHref],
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
  const handleOpenDownload = useCallback(
    () => handleDownload(),
    [handleDownload],
  );

  // Detect query param ?auth=signin, ?auth=signup, ?reset=1, or Firebase ?mode=resetPassword&oobCode=...
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isLoading) return;
    const searchParams = new URLSearchParams(window.location.search);
    const modeParam = searchParams.get("mode");
    const oobCode = searchParams.get("oobCode");
    if (modeParam === "resetPassword" && oobCode) {
      window.location.replace(
        `/reset-password?oobCode=${encodeURIComponent(oobCode)}`,
      );
      return;
    }
    const authQuery = searchParams.get("auth");
    const resetDone = searchParams.get("reset");
    const safeNext = resolveSafeNextUrl(searchParams.get("next"));
    const roleParam = searchParams.get("role");
    const resolvedRole: "owner" | "employee" | "wholesaler" =
      roleParam === "wholesaler"
        ? "wholesaler"
        : roleParam === "employee"
          ? "employee"
          : "owner";

    if ((authQuery === "signin" || authQuery === "signup" || resetDone === "1") && isAuthenticated) {
      router.replace(safeNext || workspaceHref);
      return;
    }
    setAuthNextUrl(safeNext);
    if (authQuery === "signin" || resetDone === "1") {
      handleOpenAuth("signin", resolvedRole);
    } else if (authQuery === "signup") {
      handleOpenAuth("signup", resolvedRole);
    }
  }, [handleOpenAuth, isAuthenticated, isLoading, router, workspaceHref]);

  const executiveHighlights = [
    {
      icon: Zap,
      value: isAr ? "نقاط البيع" : "Point of sale",
      label: isAr
        ? "إدارة المبيعات والورديات والمرتجعات"
        : "Manage sales, shifts and returns",
    },
    {
      icon: Building2,
      value: isAr ? "المتجر الإلكتروني" : "Online store",
      label: isAr
        ? "عرض المنتجات وإدارة طلبات العملاء"
        : "Publish products and manage customer orders",
    },
    {
      icon: ShieldCheck,
      value: isAr ? "سوق الجملة" : "Wholesale",
      label: isAr
        ? "تصفح المنتجات وإرسال طلبات عروض الأسعار"
        : "Browse products and request quotes",
    },
    {
      icon: Globe2,
      value: isAr ? "مساحة التاجر" : "Merchant workspace",
      label: isAr
        ? "المنتجات والمخزون والطلبات والتقارير"
        : "Products, inventory, orders and reports",
    },
  ];

  const ledgerRows = [
    {
      label: isAr ? "مبيعات اليوم · مثال توضيحي" : "Today revenue · sample",
      value: "EGP 8,420",
      delta: "+2.4%",
      positive: true,
    },
    {
      label: isAr ? "طلبات مكتملة" : "Orders fulfilled",
      value: "128",
      delta: "+9",
      positive: true,
    },
    {
      label: isAr ? "مخزون منخفض" : "Low-stock SKUs",
      value: "07",
      delta: isAr ? "يحتاج مراجعة" : "needs review",
      positive: false,
    },
  ];

  return (
    <GsapScrollManager>
      <div className="min-h-screen w-full bg-[var(--color-canvas)] text-[var(--color-text-primary)] relative overflow-x-hidden selection:bg-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)]">
        {/* Subtle Executive Grid Background */}
        <div className="landing-grid-bg opacity-70" aria-hidden="true" />

        {/* Screen-reader live region announcer */}
        <LiveRegion message={announcement} />

        {/* Smooth animated language switching transition overlay */}
        <LanguageTransitionOverlay />

        {/* Persistent Business Navigation Header */}
        <LandingHeader
          onOpenAuth={handleOpenAuth}
          isAuthenticated={isAuthenticated}
          isAuthLoading={isLoading}
          dashboardHref={workspaceHref}
          workspaceLabel={workspaceLabel}
          userName={user?.name}
          userEmail={user?.email}
          onLogout={logout}
        />

        <main id="top" className="relative pt-24 sm:pt-28">
          {/* ══════════════════════════════════════════════════════════════════════
              SECTION 1: EDITORIAL EXECUTIVE HERO
              ══════════════════════════════════════════════════════════════════════ */}
          <section className="relative px-4 sm:px-6 py-12 sm:py-16 max-w-[1320px] mx-auto">
            {/* Atmospheric accent */}
            <div
              className="pointer-events-none absolute inset-x-0 -top-24 h-[520px] opacity-90"
              style={{ background: "var(--gradient-atmospheric)" }}
              aria-hidden="true"
            />

            <div className="">
              {/* Mobile-only quick locale/theme controls */}
              <div className="sm:hidden inline-flex items-center gap-1.5 p-1 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] mb-6">
                <LanguageSwitcher />
                <div className="w-px h-4 bg-[var(--color-border)]" />
                <ThemeToggle />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] gap-10 lg:gap-14 items-center pt-4 sm:pt-10">
                {/* ── Editorial column ── */}
                <div className="min-w-0">
                  <div className="flex items-center gap-3 mb-6">
                    <span
                      className="h-px w-8 bg-[var(--color-primary-light)]"
                      aria-hidden="true"
                    />
                    <span className="eyebrow !text-[var(--color-primary-light)]">
                      {isAr
                        ? "منصة التجارة الموحدة"
                        : "Unified commerce infrastructure"}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-accent-brass-border)] bg-[var(--color-accent-brass-bg)] px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--color-accent-brass)]">
                      <CircleDot className="w-2.5 h-2.5" aria-hidden="true" />
                      {isAr ? "مصر" : "Egypt"}
                    </span>
                  </div>

                  <h1 className="font-heading text-[38px] sm:text-[52px] lg:text-[60px] font-bold leading-[1.02] text-[var(--color-text-primary)] tracking-[-0.04em] max-w-[15ch]">
                    {isAr ? (
                      <>
                        {t.hero.brand}
                        <span className="block text-[var(--color-text-secondary)] font-normal">
                          {t.hero.tagline}
                        </span>
                      </>
                    ) : (
                      <>
                        Commerce,
                        <br />
                        <span className="text-[var(--color-text-secondary)] font-medium">
                          run like a ledger.
                        </span>
                      </>
                    )}
                  </h1>

                  <p className="text-[15px] sm:text-[16px] text-[var(--color-text-secondary)] leading-[1.65] max-w-[52ch] mt-6">
                    {t.hero.supporting}
                  </p>

                  {/* Primary & Secondary Business CTAs */}
                  <div className="mt-8 space-y-3">
                    {!isLoading && isAuthenticated && user && (
                      <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-3 py-1 text-[11px] font-medium text-[var(--color-status-green)]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-status-green-solid)]" aria-hidden="true" />
                        <span>
                          {t.nav.signedInAs}{" "}
                          <strong className="font-semibold text-[var(--color-text-primary)]">
                            {user.name || user.email}
                          </strong>
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2.5">
                      {isLoading ? (
                        <div
                          className="h-[42px] w-44 rounded-md bg-[var(--color-surface-elevated)] border border-[var(--color-border)] animate-pulse"
                          aria-hidden="true"
                        />
                      ) : isAuthenticated ? (
                        <Link
                          href={workspaceHref}
                          className="btn-primary-pill text-[13.5px] py-2.5 px-4"
                        >
                          <LayoutDashboard className="w-4 h-4 opacity-85" aria-hidden="true" />
                          <span>{workspaceLabel}</span>
                          <ArrowRight
                            className="w-4 h-4 rtl-flip"
                            aria-hidden="true"
                          />
                        </Link>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenAuth("signup", "owner")}
                            className="btn-primary-pill text-[13.5px] py-2.5 px-4"
                          >
                            <span>{t.hero.primaryCta}</span>
                            <ArrowRight
                              className="w-4 h-4 rtl-flip"
                              aria-hidden="true"
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenAuth("signin", "owner")}
                            className="btn-outline-action text-[13.5px] py-2.5 px-4"
                          >
                            <LogIn
                              className="w-3.5 h-3.5 opacity-75 rtl-flip"
                              aria-hidden="true"
                            />
                            <span>{t.nav.signIn}</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={(e) => handleDownload(e.currentTarget)}
                        className="btn-ghost-action text-[13px] py-2.5 px-3.5"
                      >
                        <Download
                          className="w-3.5 h-3.5 opacity-70"
                          aria-hidden="true"
                        />
                        <span>{t.hero.secondaryCta}</span>
                      </button>
                    </div>
                  </div>

                  {/* Trust Line */}
                  <div className="mt-6 flex items-center gap-2 text-[11.5px] text-[var(--color-text-muted)]">
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-[var(--color-status-green)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{t.hero.trustLine}</span>
                  </div>
                </div>

                {/* ── Ledger console composition ── */}
                <div className="relative min-w-0">
                  <div
                    className="pointer-events-none absolute -inset-6 rounded-[18px] border border-[color-mix(in_srgb,var(--color-border-subtle)_60%,transparent)] opacity-50"
                    aria-hidden="true"
                  />
                  <div className="relative surface-card corner-frame overflow-hidden">
                    {/* terminal bar */}
                    <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[color-mix(in_srgb,var(--color-status-red)_70%,transparent)]" />
                        <span className="w-2 h-2 rounded-full bg-[color-mix(in_srgb,var(--color-status-amber)_70%,transparent)]" />
                        <span className="w-2 h-2 rounded-full bg-[color-mix(in_srgb,var(--color-status-green)_70%,transparent)]" />
                        <span className="ms-2 font-mono text-[10px] text-[var(--color-text-muted)]">
                          matager / operations
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.09em] text-[var(--color-status-green)]">
                        <span className="mint-live-dot" />
                        {isAr ? "معاينة توضيحية" : "Illustrative preview"}
                      </span>
                    </div>

                    {/* store header */}
                    <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="eyebrow">
                          {isAr ? "دفتر التشغيل" : "Operating ledger"}
                        </p>
                        <p className="text-[15px] font-heading font-semibold tracking-[-0.02em] mt-1 truncate">
                          {isAr
                            ? "متجر تجريبي — القاهرة"
                            : "Sample Store — Cairo"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-[4px] border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-1.5 py-0.5 text-[9px] font-mono font-semibold text-[var(--color-status-green)]">
                        OPEN
                      </span>
                    </div>

                    <div className="px-4">
                      <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
                        {ledgerRows.map((row) => (
                          <div
                            key={row.label}
                            className="flex items-center justify-between gap-3 py-2.5"
                          >
                            <span className="text-[11.5px] text-[var(--color-text-secondary)]">
                              {row.label}
                            </span>
                            <span className="flex items-baseline gap-2">
                              <span className="numeric text-[13px] font-medium text-[var(--color-text-primary)]">
                                {row.value}
                              </span>
                              <span
                                className={`text-[10px] font-medium tabular-nums ${
                                  row.positive
                                    ? "text-[var(--color-status-green)]"
                                    : "text-[var(--color-status-amber)]"
                                }`}
                              >
                                {row.delta}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* chart bars */}
                    <div className="px-4 py-4">
                      <div
                        className="flex items-end justify-between gap-1.5 h-20"
                        aria-hidden="true"
                      >
                        {[42, 58, 36, 72, 54, 88, 64, 92, 70, 96, 78, 84].map(
                          (h, i) => (
                            <span
                              key={i}
                              className="flex-1 rounded-[2px] bg-[var(--color-primary-light)] transition-opacity"
                              style={{
                                height: `${h}%`,
                                opacity: i > 8 ? 0.9 : 0.28 + i * 0.04,
                              }}
                            />
                          ),
                        )}
                      </div>
                      <div className="mt-3 flex items-center justify-between text-[9px] font-mono uppercase tracking-[0.08em] text-[var(--color-text-dim)]">
                        <span>{isAr ? "السبت" : "Sat"}</span>
                        <span>{isAr ? "الجمعة" : "Fri"}</span>
                      </div>
                    </div>

                    <div className="px-4 py-2.5 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex items-center justify-between gap-2">
                      <span className="font-mono text-[9.5px] text-[var(--color-text-muted)]">
                        POS · Storefront · B2B
                      </span>
                      <span className="font-mono text-[9.5px] text-[var(--color-text-dim)]">
                        {isAr ? "آخر مزامنة 14:32" : "synced 14:32"}
                      </span>
                    </div>
                  </div>

                  {/* floating brass tag */}
                  <div className="absolute -bottom-3 start-6 hidden sm:flex items-center gap-2 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 shadow-[var(--shadow-pop)]">
                    <span className="w-1 h-1 rounded-full bg-[var(--color-accent-brass)]" />
                    <span className="font-mono text-[9.5px] uppercase tracking-[0.09em] text-[var(--color-text-secondary)]">
                      {isAr
                        ? "دفتر واحد لكل قناة"
                        : "one ledger, every channel"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Executive KPI rule-strip */}
              <div className="mt-14 sm:mt-20 border-y border-[var(--color-border)]">
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-[var(--color-border-subtle)] rtl:divide-x-reverse">
                  {executiveHighlights.map((item, idx) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={idx}
                        className="group px-4 sm:px-6 py-4 sm:py-5 flex items-start gap-3 transition-colors hover:bg-[color-mix(in_srgb,var(--color-surface)_50%,transparent)]"
                      >
                        <Icon
                          className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-text-muted)] group-hover:text-[var(--color-primary-light)] transition-colors"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="text-[13px] sm:text-[14px] font-heading font-semibold text-[var(--color-text-primary)] tabular-nums truncate">
                            {item.value}
                          </div>
                          <div className="text-[10.5px] text-[var(--color-text-muted)] mt-0.5 leading-snug">
                            {item.label}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 2: PLATFORM WORKSPACE SHOWCASE */}
          <SystemShowcaseSection />

          {/* SECTION 3: CORE BUSINESS CAPABILITIES */}
          <ValuePillars />

          {/* SECTION 4: WORKSPACE EXPLORER */}
          <PlatformExplorer />

          {/* SECTION 5: HOW IT WORKS */}
          <HowItWorks />

          {/* SECTION 6: ECOSYSTEM MODULES */}
          <EcosystemGrid />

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
        <LandingFooter
          onOpenAuth={handleOpenAuth}
          onOpenDownload={handleOpenDownload}
          isAuthenticated={isAuthenticated}
          dashboardHref={workspaceHref}
          workspaceLabel={workspaceLabel}
        />

        {/* MODALS (Mounted only when open to eliminate idle reconciliation cost) */}
        {authModalOpen && (
          <AuthModal
            isOpen={authModalOpen}
            initialMode={authMode}
            initialRole={authRole}
            nextUrl={authNextUrl}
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
