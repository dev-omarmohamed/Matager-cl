"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Plus, RefreshCw, Save } from "lucide-react";
import { adminApi, type PlatformSettingsData } from "@/lib/admin-api";
import { useAdminI18n } from "@/lib/admin-i18n";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminModal,
  AdminPageHeader,
  KpiTile,
  StatusBadge,
} from "@/components/admin/AdminUi";

export default function AdminSystemPage() {
  const { tr, fmtNum, fmtDate } = useAdminI18n();
  const [tab, setTab] = useState<"health" | "flags" | "settings" | "reports">("health");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [health, setHealth] = useState<Awaited<ReturnType<typeof adminApi.systemHealth>> | null>(null);
  const [flags, setFlags] = useState<Array<Record<string, unknown>>>([]);
  const [settings, setSettings] = useState<PlatformSettingsData | null>(null);

  // Modals
  const [incOpen, setIncOpen] = useState(false);
  const [incForm, setIncForm] = useState({
    title: "",
    module: "PAYMENTS",
    category: "EXTERNAL_INTEGRATION",
    severity: "HIGH",
    summary: "",
  });

  const [flagOpen, setFlagOpen] = useState(false);
  const [flagForm, setFlagForm] = useState({
    key: "",
    nameEn: "",
    nameAr: "",
    scope: "GLOBAL",
    isEnabled: true,
    rolloutPercentage: 100,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, f, s] = await Promise.all([
        adminApi.systemHealth(),
        adminApi.listFeatureFlags(),
        adminApi.getSettings(),
      ]);
      setHealth(h);
      setFlags(f || []);
      setSettings(s);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to load system telemetry", "فشل تحميل بيانات النظام"));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createIncident(incForm);
      setIncOpen(false);
      setNotice(tr("Operational incident logged.", "تم تسجيل الحادث التشغيلي."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to create incident", "تعذر تسجيل الحادث"));
    }
  };

  const handleCreateFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createFeatureFlag(flagForm);
      setFlagOpen(false);
      setNotice(tr("Feature flag created and audited.", "تم إنشاء مفتاح الميزة وتسجيله."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to create flag", "تعذر إنشاء المفتاح"));
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      const updated = await adminApi.updateSettings({
        platformNameEn: settings.platformNameEn,
        platformNameAr: settings.platformNameAr,
        supportEmail: settings.supportEmail,
        supportPhone: settings.supportPhone,
        defaultCurrency: settings.defaultCurrency,
        defaultVatRate: Number(settings.defaultVatRate),
        vatEnabled: settings.vatEnabled,
        defaultStoreCommissionRate: Number(settings.defaultStoreCommissionRate),
        defaultMarketplaceCommissionRate: Number(settings.defaultMarketplaceCommissionRate),
        maintenanceMode: settings.maintenanceMode,
        refundApprovalThresholdEgp: Number(settings.refundApprovalThresholdEgp),
        adjustmentApprovalThresholdEgp: Number(settings.adjustmentApprovalThresholdEgp),
        impersonationMaxMinutes: Number(settings.impersonationMaxMinutes),
      });
      setSettings(updated);
      setNotice(tr("Platform configuration saved and audited.", "تم حفظ إعدادات المنصة وتسجيلها في التدقيق."));
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to save settings", "تعذر حفظ الإعدادات"));
    }
  };

  return (
    <div>
      <AdminPageHeader
        title={tr("System Health, Feature Flags, Configuration & Reports", "صحة النظام ومفاتيح الميزات والإعدادات والتقارير")}
        subtitle={tr(
          "Live NestJS/Firebase/Redis/Kashier dependency telemetry, incident tracking, scoped feature flags, platform settings, and CSV exports.",
          "مراقبة حية للخادم وقواعد البيانات وكاشير والحوادث ومفاتيح الميزات وإعدادات المنصة وتصدير التقارير.",
        )}
        actions={
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] px-3.5 py-2 text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" /> {tr("Refresh", "تحديث")}
          </button>
        }
      />

      {notice ? (
        <div className="mb-4 rounded-xl border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-4 py-3 text-xs font-semibold text-[var(--color-status-green)]">
          {notice}
        </div>
      ) : null}
      {error ? <AdminErrorBanner message={error} onRetry={() => void load()} /> : null}

      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { id: "health", en: "System Health & Incidents", ar: "صحة النظام والحوادث" },
          { id: "flags", en: `Feature Flags (${flags.length})`, ar: `مفاتيح الميزات (${flags.length})` },
          { id: "settings", en: "Platform Configuration", ar: "إعدادات المنصة" },
          { id: "reports", en: "Reports & Data Exports", ar: "التقارير وتصدير البيانات" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${
              tab === t.id
                ? "bg-[var(--color-primary)] text-white"
                : "bg-white dark:bg-[var(--color-surface)] border border-[var(--color-border)] dark:border-white/10"
            }`}
          >
            {tr(t.en, t.ar)}
          </button>
        ))}
      </div>

      {loading ? (
        <AdminLoadingState />
      ) : tab === "health" && health ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <KpiTile label={tr("Platform Status", "حالة المنصة")} value={health.status} tone={health.status === "HEALTHY" ? "success" : "warning"} />
            <KpiTile label={tr("API Uptime", "وقت التشغيل")} value={`${fmtNum(Number(health.runtime.uptimeSeconds))}s`} hint={`Node ${String(health.runtime.nodeVersion)}`} />
            <KpiTile label={tr("Memory (Heap)", "استهلاك الذاكرة")} value={`${health.runtime.heapUsedMb} / ${health.runtime.heapTotalMb} MB`} hint={`RSS: ${health.runtime.rssMb} MB`} />
            <KpiTile label={tr("Open Incidents", "الحوادث المفتوحة")} value={fmtNum(health.signals.openIncidentsCount)} tone={health.signals.openIncidentsCount > 0 ? "danger" : "success"} />
          </div>

          <AdminCard title={tr("Live Infrastructure Dependencies", "حالة البنية التحتية والخدمات")}>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              {Object.entries(health.dependencies).map(([k, v]) => (
                <div key={k} className="p-3 rounded-xl border border-[var(--color-border)] dark:border-white/10">
                  <div className="text-[11px] text-[var(--color-text-muted)] uppercase mb-1">{k}</div>
                  <StatusBadge status={v} />
                </div>
              ))}
            </div>
          </AdminCard>

          <AdminCard
            title={tr("Operational Incidents", "سجل الحوادث التشغيلية")}
            action={
              <button
                type="button"
                onClick={() => setIncOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> {tr("Log Incident", "تسجيل حادث")}
              </button>
            }
          >
            {health.incidents.length === 0 ? (
              <AdminEmptyState title={tr("No operational incidents logged", "لا توجد حوادث تشغيلية مسجلة")} />
            ) : (
              <div className="space-y-2 text-xs">
                {health.incidents.map((inc) => (
                  <div key={String(inc.id)} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                    <div>
                      <div className="font-bold">{String(inc.incidentNumber)} — {String(inc.title)}</div>
                      <div className="text-[var(--color-text-muted)]">{String(inc.module)} · {String(inc.summary)}</div>
                      <div className="text-[10px] text-[var(--color-text-muted)]">{fmtDate(String(inc.createdAt || ""), true)}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={String(inc.severity)} />
                      <StatusBadge status={String(inc.status)} />
                      {inc.status !== "RESOLVED" ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.updateIncident(String(inc.id), { status: "RESOLVED" });
                            await load();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[var(--color-status-green-solid)] text-white font-semibold"
                        >
                          {tr("Resolve", "إغلاق")}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AdminCard>
        </div>
      ) : tab === "flags" ? (
        <AdminCard
          title={tr("Scoped Platform Feature Flags", "مفاتيح الميزات على مستوى المنصة")}
          action={
            <button
              type="button"
              onClick={() => setFlagOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> {tr("New Flag", "مفتاح جديد")}
            </button>
          }
        >
          {flags.length === 0 ? (
            <AdminEmptyState title={tr("No feature flags configured yet", "لا توجد مفاتيح ميزات مهيأة بعد")} />
          ) : (
            <div className="space-y-2 text-xs">
              {flags.map((f) => (
                <div key={String(f.id)} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{tr(String(f.nameEn || f.name || f.id), String(f.nameAr || f.nameEn || f.id))}</div>
                    <div className="font-mono text-[11px] text-[var(--color-text-muted)]">
                      {String(f.key || f.id)} · Scope: {String(f.scope || "GLOBAL")} · Rollout: {String(f.rolloutPercentage ?? 100)}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminApi.updateFeatureFlag(String(f.id), { isEnabled: !f.isEnabled });
                      await load();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] dark:border-white/10 font-semibold"
                  >
                    <StatusBadge status={f.isEnabled ? "ACTIVE" : "SUSPENDED"} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : tab === "settings" && settings ? (
        <AdminCard title={tr("Matager EG Platform Configuration", "إعدادات منصة متاجر مصر")}>
          <form onSubmit={handleSaveSettings} className="space-y-4 text-xs max-w-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">{tr("Platform Name (EN)", "اسم المنصة (إنجليزي)")}</label>
                <input value={settings.platformNameEn} onChange={(e) => setSettings({ ...settings, platformNameEn: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold mb-1">{tr("Platform Name (AR)", "اسم المنصة (عربي)")}</label>
                <input value={settings.platformNameAr} onChange={(e) => setSettings({ ...settings, platformNameAr: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold mb-1">{tr("Support Email", "بريد الدعم")}</label>
                <input type="email" value={settings.supportEmail} onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold mb-1">{tr("Support Phone", "هاتف الدعم")}</label>
                <input value={settings.supportPhone} onChange={(e) => setSettings({ ...settings, supportPhone: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold mb-1">{tr("Default VAT Rate (%)", "ضريبة القيمة المضافة الافتراضية (%)")}</label>
                <input type="number" step="0.1" value={settings.defaultVatRate} onChange={(e) => setSettings({ ...settings, defaultVatRate: Number(e.target.value) })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold mb-1">{tr("Default Store Commission (%)", "عمولة المتاجر الافتراضية (%)")}</label>
                <input type="number" step="0.1" value={settings.defaultStoreCommissionRate} onChange={(e) => setSettings({ ...settings, defaultStoreCommissionRate: Number(e.target.value) })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold mb-1">{tr("Refund Dual-Control Threshold (EGP)", "حد اعتماد الاسترداد المزدوج (ج.م)")}</label>
                <input type="number" value={settings.refundApprovalThresholdEgp} onChange={(e) => setSettings({ ...settings, refundApprovalThresholdEgp: Number(e.target.value) })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
              </div>
              <div>
                <label className="block font-semibold mb-1">{tr("Adjustment Dual-Control Threshold (EGP)", "حد اعتماد التسويات (ج.م)")}</label>
                <input type="number" value={settings.adjustmentApprovalThresholdEgp} onChange={(e) => setSettings({ ...settings, adjustmentApprovalThresholdEgp: Number(e.target.value) })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
              </div>
            </div>
            <label className="flex items-center gap-2 font-semibold text-[var(--color-status-amber)]">
              <input type="checkbox" checked={settings.maintenanceMode} onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })} />
              {tr("Enable Platform Maintenance Mode", "تفعيل وضع الصيانة الشامل للمنصة")}
            </label>
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">
              <Save className="w-3.5 h-3.5" /> {tr("Save Configuration", "حفظ الإعدادات")}
            </button>
          </form>
        </AdminCard>
      ) : (
        <AdminCard title={tr("Audited Platform Reports & CSV Exports", "التقارير الإدارية وتصدير البيانات")}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {[
              { type: "merchants", en: "Merchants & Stores Directory", ar: "تقرير التجار والمتاجر" },
              { type: "payments", en: "Payments & Kashier Ledger", ar: "تقرير المدفوعات وكاشير" },
              { type: "orders", en: "Unified Orders Report", ar: "تقرير الطلبات الموحد" },
              { type: "subscriptions", en: "SaaS Subscriptions Report", ar: "تقرير الاشتراكات" },
              { type: "tickets", en: "Support Operations Report", ar: "تقرير تذاكر الدعم" },
            ].map((rep) => (
              <div key={rep.type} className="p-4 rounded-xl border border-[var(--color-border)] dark:border-white/10 flex items-center justify-between gap-3">
                <div className="font-bold">{tr(rep.en, rep.ar)}</div>
                <button
                  type="button"
                  onClick={() =>
                    void adminApi.downloadCsv(`/admin/reports/export/${rep.type}`, `matager-${rep.type}.csv`)
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)] shrink-0"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            ))}
          </div>
        </AdminCard>
      )}

      {/* Incident Modal */}
      <AdminModal open={incOpen} onClose={() => setIncOpen(false)} title={tr("Log Operational Incident", "تسجيل حادث تشغيلي")}>
        <form onSubmit={handleCreateIncident} className="space-y-3 text-xs">
          <input required placeholder={tr("Incident Title", "عنوان الحادث")} value={incForm.title} onChange={(e) => setIncForm({ ...incForm, title: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          <div className="grid grid-cols-2 gap-3">
            <select value={incForm.module} onChange={(e) => setIncForm({ ...incForm, module: e.target.value })} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
              <option value="PAYMENTS">PAYMENTS</option>
              <option value="DATABASE">DATABASE</option>
              <option value="POS">POS</option>
              <option value="STOREFRONT">STOREFRONT</option>
              <option value="MARKETPLACE">MARKETPLACE</option>
              <option value="AUTH">AUTH</option>
            </select>
            <select value={incForm.severity} onChange={(e) => setIncForm({ ...incForm, severity: e.target.value })} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
          </div>
          <textarea required rows={3} placeholder={tr("Summary & impact", "ملخص الحادث والأثر")} value={incForm.summary} onChange={(e) => setIncForm({ ...incForm, summary: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setIncOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold">{tr("Create Incident", "تسجيل الحادث")}</button>
          </div>
        </form>
      </AdminModal>

      {/* Feature Flag Modal */}
      <AdminModal open={flagOpen} onClose={() => setFlagOpen(false)} title={tr("Create Scoped Feature Flag", "إنشاء مفتاح ميزة")}>
        <form onSubmit={handleCreateFlag} className="space-y-3 text-xs">
          <input required placeholder="pos_offline_sync" value={flagForm.key} onChange={(e) => setFlagForm({ ...flagForm, key: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2 font-mono" />
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder={tr("Name (EN)", "الاسم (إنجليزي)")} value={flagForm.nameEn} onChange={(e) => setFlagForm({ ...flagForm, nameEn: e.target.value })} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            <input placeholder={tr("Name (AR)", "الاسم (عربي)")} value={flagForm.nameAr} onChange={(e) => setFlagForm({ ...flagForm, nameAr: e.target.value })} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFlagOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold">{tr("Save Flag", "حفظ المفتاح")}</button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
