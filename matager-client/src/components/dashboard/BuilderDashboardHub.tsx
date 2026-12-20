"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  GitBranch,
  Layers,
  LayoutTemplate,
  MonitorSmartphone,
  RefreshCw,
} from "lucide-react";
import { useDash } from "@/lib/useDash";
import { useFeatureConfig } from "@/context/FeatureConfigContext";
import { buildStorefrontUrl, buildStudioUrl } from "@/config/routes";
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
import { StudioUiBuilder } from "@/components/studio/StudioUiBuilder";
import { StudioDataManager } from "@/components/studio/StudioDataManager";
import { StudioPosDesigner } from "@/components/studio/StudioPosDesigner";
import { StudioWorkflowBuilder } from "@/components/studio/StudioWorkflowBuilder";

type BuilderTab = "ui" | "data" | "pos" | "workflows";

interface BuilderDashboardHubProps {
  storeId: string;
}

export const BuilderDashboardHub: React.FC<BuilderDashboardHubProps> = ({ storeId }) => {
  const { locale: dashLocale, tr } = useDash();
  const { can } = useFeatureConfig();
  const locale: StudioLocale = dashLocale === "ar" ? "ar" : "en";
  const t = studioTranslations[locale];

  const [activeTab, setActiveTab] = useState<BuilderTab>("ui");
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

  const loadOverview = useCallback(async () => {
    if (!storeId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await studioApi.getOverview(storeId);
      setOverview(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr("Failed to load Builder workspace", "تعذر تحميل مساحة الباني وإدارة البيانات"),
      );
    } finally {
      setLoading(false);
    }
  }, [storeId, tr]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const tabs: Array<{
    id: BuilderTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    {
      id: "ui",
      label: tr("UI Builder", "باني الواجهات"),
      icon: LayoutTemplate,
      count: overview?.stats.totalPages,
    },
    {
      id: "data",
      label: tr("Data Management", "إدارة البيانات والنماذج"),
      icon: Database,
      count: overview?.stats.totalSchemas,
    },
    {
      id: "pos",
      label: tr("POS Studio", "تصميم نقطة البيع"),
      icon: MonitorSmartphone,
    },
    {
      id: "workflows",
      label: tr("Data Workflows", "أتمتة سير العمل"),
      icon: GitBranch,
      count: overview?.stats.totalWorkflows,
    },
  ];

  return (
    <section className="space-y-4">
      {/* Executive Header & Live Studio KPIs */}
      <div className="rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)] border border-[var(--color-status-blue-border)]">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
                {tr("Builder & Data Management", "الباني وإدارة البيانات")}
              </h1>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                {tr(
                  "Visually design storefront pages, define custom data schemas, configure POS layouts, and automate workflows.",
                  "صمّم صفحات متجرك بصرياً، أنشئ نماذج بيانات مخصصة، خصّص شاشة الكاشير، وأتمت سير العمل من مكان واحد.",
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadOverview}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{tr("Refresh", "تحديث")}</span>
            </button>
            <a
              href={
                overview?.storeSubdomain
                  ? `/store/${encodeURIComponent(overview.storeSubdomain)}`
                  : buildStorefrontUrl(storeId)
              }
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--color-status-green)] hover:opacity-90 transition-opacity"
            >
              <span>{tr("Preview Store", "معاينة المتجر")}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={buildStudioUrl(storeId, activeTab)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 transition-opacity"
            >
              <span>{tr("Open Fullscreen Studio", "فتح الاستوديو بملء الشاشة")}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2.5">
            <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
              {tr("Storefront Pages", "صفحات المتجر")}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                {overview ? overview.stats.totalPages : "—"}
              </span>
              {overview && (
                <span className="text-[11px] text-[var(--color-status-green)] tabular-nums">
                  ({overview.stats.publishedPages} {tr("live", "منشورة")})
                </span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2.5">
            <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
              {tr("Custom Data Schemas", "نماذج البيانات")}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                {overview ? overview.stats.totalSchemas : "—"}
              </span>
              {overview && (
                <span className="text-[11px] text-[var(--color-text-secondary)] tabular-nums">
                  ({overview.stats.totalRecords} {tr("records", "سجل")})
                </span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2.5">
            <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
              {tr("Automation Workflows", "مسارات الأتمتة")}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                {overview ? overview.stats.totalWorkflows : "—"}
              </span>
              {overview && (
                <span className="text-[11px] text-[var(--color-primary-light)] tabular-nums">
                  ({overview.stats.activeWorkflows} {tr("active", "نشط")})
                </span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2.5">
            <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
              {tr("POS Payment Modes", "وسائل دفع الكاشير")}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                {overview ? overview.posConfig.enabledPaymentMethods.length : "—"}
              </span>
              {overview && (
                <span className="text-[11px] text-[var(--color-text-secondary)]">
                  {overview.posConfig.receipt.paperWidth}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border-subtle)] pt-3.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "border-[var(--color-primary-light)] bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)]"
                    : "border-transparent bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="rounded-full bg-[var(--color-canvas)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="h-[520px] animate-pulse rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] lg:col-span-3" />
          <div className="h-[520px] animate-pulse rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] lg:col-span-6" />
          <div className="h-[520px] animate-pulse rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] lg:col-span-3" />
        </div>
      ) : error || !overview ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center">
          <AlertTriangle className="h-8 w-8 text-[var(--color-status-amber)]" />
          <p className="text-sm font-semibold text-[var(--color-text-primary)]">
            {error || tr("Unable to load Builder workspace", "تعذر تحميل مساحة الباني")}
          </p>
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tr("Retry", "إعادة المحاولة")}
          </button>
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
              canPublish={can("dashboard.builder.publish")}
              locale={locale}
              t={t}
              onPagesChange={(pages: StudioPage[]) =>
                setOverview((prev) =>
                  prev
                    ? {
                        ...prev,
                        pages,
                        stats: {
                          ...prev.stats,
                          totalPages: pages.length,
                          publishedPages: pages.filter((p) => p.status === "PUBLISHED").length,
                        },
                      }
                    : prev,
                )
              }
              onTemplatesChange={(templates: StudioTemplate[]) =>
                setOverview((prev) => (prev ? { ...prev, templates } : prev))
              }
              onNotify={notify}
            />
          )}

          {activeTab === "data" && (
            <StudioDataManager
              storeId={overview.storeId}
              schemas={overview.schemas}
              canManageSchemas={can("dashboard.builder.schemas")}
              locale={locale}
              t={t}
              onSchemasChange={(schemas: StudioSchema[]) =>
                setOverview((prev) =>
                  prev
                    ? {
                        ...prev,
                        schemas,
                        stats: {
                          ...prev.stats,
                          totalSchemas: schemas.length,
                          totalRecords: schemas.reduce((s, item) => s + (item.recordCount || 0), 0),
                        },
                      }
                    : prev,
                )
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
                setOverview((prev) => (prev ? { ...prev, posConfig } : prev))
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
                setOverview((prev) =>
                  prev
                    ? {
                        ...prev,
                        workflows,
                        stats: {
                          ...prev.stats,
                          totalWorkflows: workflows.length,
                          activeWorkflows: workflows.filter((w) => w.isActive).length,
                        },
                      }
                    : prev,
                )
              }
              onRunsChange={(recentRuns: StudioWorkflowRun[]) =>
                setOverview((prev) => (prev ? { ...prev, recentRuns } : prev))
              }
              onNotify={notify}
            />
          )}
        </>
      )}

      {/* Toast Feedback */}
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
    </section>
  );
};
