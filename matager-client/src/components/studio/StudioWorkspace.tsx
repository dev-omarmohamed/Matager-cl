"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Database,
  ExternalLink,
  GitBranch,
  Globe,
  Layers,
  LayoutTemplate,
  MonitorSmartphone,
  Moon,
  RefreshCw,
  Sun,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import { useTheme } from "@/theme/useTheme";
import { APP_ROUTES, buildCashierUrl, buildDashboardUrl, buildStorefrontUrl } from "@/config/routes";
import {
  studioApi,
  type StudioOverviewResponse,
  type StudioPage,
  type StudioPosConfig,
  type StudioSchema,
  type StudioTemplate,
  type StudioWorkflow,
  type StudioWorkflowRun,
} from "@/lib/studio-api";
import { studioTranslations, type StudioLocale } from "@/lib/studio-i18n";
import { StudioUiBuilder } from "./StudioUiBuilder";
import { StudioPosDesigner } from "./StudioPosDesigner";
import { StudioDataManager } from "./StudioDataManager";
import { StudioWorkflowBuilder } from "./StudioWorkflowBuilder";

type StudioTab = "ui" | "pos" | "data" | "workflows";

export const StudioWorkspace: React.FC = () => {
  const searchParams = useSearchParams();
  const { user, activeStoreId, ownedStores: stores, isLoading: authLoading } = useAuth();
  const { locale: appLocale, toggleLocale } = useLanguage();
  const { theme, toggleTheme } = useTheme();

  const locale: StudioLocale = appLocale === "ar" ? "ar" : "en";
  const t = studioTranslations[locale];
  const isAr = locale === "ar";

  const initialTab = (searchParams.get("tab") as StudioTab) || "ui";
  const [activeTab, setActiveTab] = useState<StudioTab>(
    ["ui", "pos", "data", "workflows"].includes(initialTab) ? initialTab : "ui",
  );

  const resolvedStoreId = useMemo(
    () =>
      searchParams.get("storeId") ||
      activeStoreId ||
      user?.storeId ||
      stores[0]?.id ||
      "",
    [searchParams, activeStoreId, user?.storeId, stores],
  );

  const [selectedStoreId, setSelectedStoreId] = useState<string>(resolvedStoreId);
  useEffect(() => {
    if (resolvedStoreId && !selectedStoreId) {
      setSelectedStoreId(resolvedStoreId);
    }
  }, [resolvedStoreId, selectedStoreId]);

  const [overview, setOverview] = useState<StudioOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "err" } | null>(null);

  const notify = useCallback((msg: string, tone: "ok" | "err" = "ok") => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3500);
  }, []);

  const loadStudio = useCallback(async () => {
    if (!selectedStoreId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await studioApi.getOverview(selectedStoreId);
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Matager Studio");
    } finally {
      setLoading(false);
    }
  }, [selectedStoreId]);

  useEffect(() => {
    if (!authLoading && user && selectedStoreId) {
      loadStudio();
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, selectedStoreId, loadStudio]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] p-6">
        <div className="space-y-3 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[var(--color-accent)] border-t-transparent" />
          <p className="text-xs text-[var(--color-text-secondary)]">{t.loadingStudio}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] p-6"
      >
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-7 text-center shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-accent)]/15 text-[var(--color-accent)]">
            <LayoutTemplate className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-[var(--color-text-primary)]">{t.authRequiredTitle}</h1>
          <p className="text-xs text-[var(--color-text-secondary)]">{t.authRequiredDesc}</p>
          <Link
            href="/login?next=/studio"
            className="inline-flex items-center justify-center rounded-lg bg-[var(--color-accent)] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90"
          >
            {t.signInCta}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      {/* Standalone Studio Topbar */}
      <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-3 px-4">
          {/* Brand + Back */}
          <div className="flex items-center gap-3">
            <Link
              href={buildDashboardUrl(selectedStoreId)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              <span className="hidden sm:inline">{t.backToDashboard}</span>
            </Link>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-accent)] text-white">
                <Layers className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <div className="text-sm font-bold tracking-tight">{t.brand}</div>
                <div className="hidden text-[10px] text-[var(--color-text-secondary)] xl:block">
                  {t.subtitle}
                </div>
              </div>
            </div>
          </div>

          {/* Center Pillar Tabs */}
          <nav className="flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-1">
            {(
              [
                { id: "ui", label: t.tabs.uiBuilder, icon: LayoutTemplate },
                { id: "pos", label: t.tabs.posStudio, icon: MonitorSmartphone },
                { id: "data", label: t.tabs.dataStudio, icon: Database },
                { id: "workflows", label: t.tabs.workflows, icon: GitBranch },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? "bg-[var(--color-accent)] text-white shadow-sm"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-2">
            {stores.length > 1 && (
              <select
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="hidden rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] lg:block"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            <Link
              href={
                overview?.storeSubdomain
                  ? `/store/${encodeURIComponent(overview.storeSubdomain)}`
                  : buildStorefrontUrl(selectedStoreId)
              }
              target="_blank"
              className="hidden items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 sm:inline-flex"
            >
              {t.openStorefront}
              <ExternalLink className="h-3 w-3" />
            </Link>

            <Link
              href={buildCashierUrl(selectedStoreId)}
              target="_blank"
              className="hidden items-center gap-1 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] xl:inline-flex"
            >
              {t.openCashier}
              <ExternalLink className="h-3 w-3" />
            </Link>

            <button
              type="button"
              onClick={toggleLocale}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--color-border)] px-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
              title="Switch language"
            >
              <Globe className="h-3.5 w-3.5" />
              {locale === "ar" ? "EN" : "AR"}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
              title="Toggle theme"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Body */}
      <main className="mx-auto max-w-[1680px] p-4">
        {loading ? (
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="h-[72vh] animate-pulse rounded-xl bg-[var(--color-surface)] lg:col-span-3" />
            <div className="h-[72vh] animate-pulse rounded-xl bg-[var(--color-surface)] lg:col-span-6" />
            <div className="h-[72vh] animate-pulse rounded-xl bg-[var(--color-surface)] lg:col-span-3" />
          </div>
        ) : error || !overview ? (
          <div className="mx-auto my-16 max-w-md space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-center">
            <AlertTriangle className="mx-auto h-9 w-9 text-amber-400" />
            <p className="text-sm font-semibold">{error || "Unable to load studio workspace"}</p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={loadStudio}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t.retry}
              </button>
              <Link
                href={APP_ROUTES.dashboard}
                className="rounded-md border border-[var(--color-border)] px-4 py-2 text-xs text-[var(--color-text-secondary)]"
              >
                {t.backToDashboard}
              </Link>
            </div>
          </div>
        ) : (
          <>
            {activeTab === "ui" && (
              <StudioUiBuilder
                storeId={overview.storeId}
                storeName={overview.storeName}
                storeSubdomain={overview.storeSubdomain}
                currency={overview.currency}
                pages={overview.pages}
                schemas={overview.schemas}
                templates={overview.templates}
                liveProducts={overview.liveProducts}
                liveCategories={overview.liveCategories}
                schemaRecordsMap={overview.schemaRecordsPreview}
                mediaAssets={overview.mediaAssets}
                locale={locale}
                t={t}
                onPagesChange={(pages: StudioPage[]) => setOverview((o) => (o ? { ...o, pages } : o))}
                onTemplatesChange={(templates: StudioTemplate[]) =>
                  setOverview((o) => (o ? { ...o, templates } : o))
                }
                onNotify={notify}
              />
            )}

            {activeTab === "pos" && (
              <StudioPosDesigner
                storeId={overview.storeId}
                config={overview.posConfig}
                locale={locale}
                t={t}
                onConfigChange={(posConfig: StudioPosConfig) =>
                  setOverview((o) => (o ? { ...o, posConfig } : o))
                }
                onNotify={notify}
              />
            )}

            {activeTab === "data" && (
              <StudioDataManager
                storeId={overview.storeId}
                schemas={overview.schemas}
                locale={locale}
                t={t}
                onSchemasChange={(schemas: StudioSchema[]) =>
                  setOverview((o) => (o ? { ...o, schemas } : o))
                }
                onNotify={notify}
              />
            )}

            {activeTab === "workflows" && (
              <StudioWorkflowBuilder
                storeId={overview.storeId}
                workflows={overview.workflows}
                recentRuns={overview.recentRuns}
                schemas={overview.schemas}
                locale={locale}
                t={t}
                onWorkflowsChange={(workflows: StudioWorkflow[]) =>
                  setOverview((o) => (o ? { ...o, workflows } : o))
                }
                onRunsChange={(recentRuns: StudioWorkflowRun[]) =>
                  setOverview((o) => (o ? { ...o, recentRuns } : o))
                }
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 end-5 z-50 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold shadow-2xl ${
            toast.tone === "ok"
              ? "border-emerald-500/30 bg-[var(--color-surface)] text-emerald-400"
              : "border-rose-500/30 bg-[var(--color-surface)] text-rose-400"
          }`}
        >
          {toast.tone === "ok" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
};
