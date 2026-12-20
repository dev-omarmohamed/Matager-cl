"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Code2,
  Coins,
  ShieldAlert,
  Star,
  Wallet,
  XCircle,
} from "lucide-react";
import { useAdminI18n } from "@/lib/admin-i18n";
import { AdminPageHeader, KpiTile } from "@/components/admin/AdminUi";
import { ecosystemApi, type DeveloperAccount, type EcosystemApp } from "@/lib/ecosystem-api";

type AdminEcoTab = "developers" | "apps" | "commissions" | "payouts" | "audit";

export default function AdminEcosystemPage() {
  const { tr, locale } = useAdminI18n();
  const isAr = locale === "ar";

  const [tab, setTab] = useState<AdminEcoTab>("apps");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [developers, setDevelopers] = useState<DeveloperAccount[]>([]);
  const [apps, setApps] = useState<EcosystemApp[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Commission rule form
  const [ruleScope, setRuleScope] = useState<"GLOBAL" | "CATEGORY" | "DEVELOPER" | "PROMOTIONAL">("GLOBAL");
  const [ruleTarget, setRuleTarget] = useState("");
  const [ruleRate, setRuleRate] = useState("15");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, devs, appList, commRules, payList, logs] = await Promise.all([
        ecosystemApi.adminGetOverview(),
        ecosystemApi.adminListDevelopers(),
        ecosystemApi.adminListApps(),
        ecosystemApi.adminListCommissionRules(),
        ecosystemApi.adminListPayouts(),
        ecosystemApi.adminListAuditLogs(),
      ]);
      setOverview(ov);
      setDevelopers(devs);
      setApps(appList);
      setRules(commRules);
      setPayouts(payList);
      setAuditLogs(logs);
    } catch (err: any) {
      setError(err?.message || tr("Failed to load ecosystem governance data", "تعذر تحميل بيانات حوكمة المنظومة"));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={tr("Developer Ecosystem & App Marketplace Control Center", "مركز التحكم في منظومة المطورين ومتجر التطبيقات")}
        subtitle={tr(
          "Verify developers, review apps & sensitive scopes, curate featured placements, configure revenue-share commissions, and approve payouts.",
          "توثيق المطورين، مراجعة التطبيقات والصلاحيات الحساسة، إدارة التطبيقات المميزة، ضبط العمولات واعتماد صرف الأرباح.",
        )}
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiTile
          label={tr("Registered Developers", "المطورون المسجلون")}
          value={String(overview?.developersTotal ?? 0)}
          hint={`${overview?.developersVerified ?? 0} ${tr("verified", "موثق")} • ${overview?.developersPending ?? 0} ${tr("pending", "معلق")}`}
        />
        <KpiTile
          label={tr("Marketplace Apps", "تطبيقات المتجر")}
          value={String(overview?.appsPublished ?? 0)}
          hint={`${overview?.appsInReview ?? 0} ${tr("in review", "قيد المراجعة")} (${overview?.appsSensitivePending ?? 0} ${tr("sensitive", "حساس")})`}
        />
        <KpiTile
          label={tr("Active Store Installs", "التثبيتات النشطة")}
          value={String(overview?.activeInstallations ?? 0)}
          hint={`${overview?.pendingPayoutsCount ?? 0} ${tr("payouts awaiting review", "طلبات صرف معلقة")}`}
        />
        <KpiTile
          label={tr("Platform Commission (EGP)", "عمولة المنصة (ج.م)")}
          value={`${overview?.platformCommissionEgp ?? 0}`}
          hint={`${tr("Gross GMV", "إجمالي المبيعات")}: ${overview?.grossEcosystemGmvEgp ?? 0} EGP`}
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: "apps", label: tr("App Review & Curation", "مراجعة وإدارة التطبيقات"), icon: Code2 },
          { id: "developers", label: tr("Developers", "المطورون"), icon: CheckCircle2 },
          { id: "commissions", label: tr("Commission Rules", "قواعد العمولة"), icon: Coins },
          { id: "payouts", label: tr("Developer Payouts", "صرف الأرباح"), icon: Wallet },
          { id: "audit", label: tr("Audit Trail", "سجل التدقيق"), icon: ShieldAlert },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as AdminEcoTab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border ${
                active
                  ? "bg-brand-blue text-white border-brand-blue"
                  : "bg-surface text-ink-secondary border-line hover:text-ink-primary"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {error && <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 text-xs">{error}</div>}
      {notice && <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs">{notice}</div>}

      {/* TAB: APPS */}
      {tab === "apps" && (
        <div className="space-y-3">
          {loading ? (
            <div className="h-32 rounded-xl bg-surface border border-line animate-pulse" />
          ) : apps.length === 0 ? (
            <div className="rounded-xl bg-surface border border-line p-8 text-center text-xs text-ink-secondary">
              {tr("No developer applications submitted yet.", "لا توجد تطبيقات مقدمة للمراجعة بعد.")}
            </div>
          ) : (
            apps.map((app) => (
              <div key={app.id} className="rounded-xl bg-surface border border-line p-4 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold">{isAr ? app.nameAr : app.nameEn}</h3>
                    <span className="px-2 py-0.5 rounded bg-canvas border border-line text-[10px] font-semibold">{app.status}</span>
                    {app.hasSensitiveScopes && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-semibold flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3" /> {tr("Sensitive Scopes", "صلاحيات حساسة")}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink-secondary">{app.developerName} • {app.appType} • {app.priceEgp} EGP ({app.pricingModel})</p>
                  <div className="flex flex-wrap gap-1">
                    {app.requestedScopes.map((s) => (
                      <span key={s} className="px-1.5 py-0.5 rounded bg-canvas border border-line text-[10px] font-mono">{s}</span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={async () => {
                      await ecosystemApi.adminReviewApp(app.id, { decision: "PUBLISHED", notes: "Approved by Super Admin" });
                      setNotice(tr("Application approved and published.", "تم اعتماد التطبيق ونشره."));
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> {tr("Approve & Publish", "اعتماد ونشر")}
                  </button>
                  <button
                    onClick={async () => {
                      await ecosystemApi.adminReviewApp(app.id, { decision: "CHANGES_REQUESTED", notes: "Security & scope review required" });
                      setNotice(tr("Changes requested.", "تم طلب تعديلات."));
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-line bg-canvas text-xs"
                  >
                    {tr("Request Changes", "طلب تعديل")}
                  </button>
                  <button
                    onClick={async () => {
                      await ecosystemApi.adminToggleFeatured(app.id, !app.featured);
                      await loadAll();
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1 ${
                      app.featured ? "border-amber-400 text-amber-400" : "border-line bg-canvas text-ink-secondary"
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" /> {app.featured ? tr("Featured", "مميز") : tr("Feature", "تمييز")}
                  </button>
                  <button
                    onClick={async () => {
                      await ecosystemApi.adminReviewApp(app.id, { decision: "SUSPENDED", notes: "Suspended by Super Admin" });
                      await loadAll();
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-red-500/30 text-red-400 text-xs flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" /> {tr("Suspend", "تعليق")}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: DEVELOPERS */}
      {tab === "developers" && (
        <div className="space-y-2.5">
          {developers.map((dev) => (
            <div key={dev.id} className="rounded-xl bg-surface border border-line p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold">{dev.displayName}</h3>
                  <span className="px-2 py-0.5 rounded bg-canvas border border-line text-[10px]">{dev.verificationStatus}</span>
                </div>
                <p className="text-xs text-ink-secondary">{dev.email} • {dev.accountType} • {dev.country}</p>
              </div>
              <div className="flex items-center gap-2">
                {dev.verificationStatus !== "VERIFIED" && (
                  <button
                    onClick={async () => {
                      await ecosystemApi.adminReviewDeveloper(dev.id, { status: "VERIFIED" });
                      setNotice(tr("Developer verified.", "تم توثيق المطور."));
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    {tr("Verify", "توثيق")}
                  </button>
                )}
                {dev.verificationStatus !== "SUSPENDED" && (
                  <button
                    onClick={async () => {
                      await ecosystemApi.adminReviewDeveloper(dev.id, { status: "SUSPENDED", reason: "Policy violation" });
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-red-500/30 text-red-400 text-xs"
                  >
                    {tr("Suspend", "تعليق")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB: COMMISSIONS */}
      {tab === "commissions" && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await ecosystemApi.adminUpsertCommissionRule({
                scope: ruleScope,
                targetKey: ruleTarget || undefined,
                commissionRatePercent: Number(ruleRate),
                active: true,
              });
              setNotice(tr("Commission rule saved.", "تم حفظ قاعدة العمولة."));
              await loadAll();
            }}
            className="rounded-xl bg-surface border border-line p-4 flex flex-wrap items-center gap-3"
          >
            <select value={ruleScope} onChange={(e) => setRuleScope(e.target.value as any)} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
              <option value="GLOBAL">GLOBAL</option>
              <option value="CATEGORY">CATEGORY</option>
              <option value="DEVELOPER">DEVELOPER</option>
              <option value="PROMOTIONAL">PROMOTIONAL</option>
            </select>
            <input value={ruleTarget} onChange={(e) => setRuleTarget(e.target.value)} placeholder={tr("Target Key (optional)", "المفتاح المستهدف (اختياري)")} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
            <input type="number" min={0} max={50} value={ruleRate} onChange={(e) => setRuleRate(e.target.value)} className="w-24 px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
            <span className="text-xs text-ink-secondary">%</span>
            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold">
              {tr("Add Commission Rule", "إضافة قاعدة عمولة")}
            </button>
          </form>

          <div className="space-y-2">
            {rules.map((r) => (
              <div key={r.id} className="p-3 rounded-lg bg-surface border border-line text-xs flex items-center justify-between">
                <span><strong>{r.scope}</strong> {r.targetKey ? `(${r.targetKey})` : ""}</span>
                <span className="font-mono font-bold">{r.commissionRatePercent}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: PAYOUTS */}
      {tab === "payouts" && (
        <div className="space-y-2.5">
          {payouts.map((p) => (
            <div key={p.id} className="p-4 rounded-xl bg-surface border border-line flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <strong>{(p.amountPiastres / 100).toFixed(2)} {p.currency}</strong> • {p.method} • Dev: {p.developerId}
                <div className="text-[11px] text-ink-secondary">Status: {p.status}</div>
              </div>
              {p.status === "REQUESTED" && (
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      await ecosystemApi.adminReviewPayout(p.id, { status: "PAID", payoutReference: `PAY-${Date.now()}` });
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                  >
                    {tr("Mark Paid", "تأكيد الصرف")}
                  </button>
                  <button
                    onClick={async () => {
                      await ecosystemApi.adminReviewPayout(p.id, { status: "REJECTED" });
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-red-500/30 text-red-400"
                  >
                    {tr("Reject", "رفض")}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB: AUDIT */}
      {tab === "audit" && (
        <div className="space-y-2">
          {auditLogs.map((log) => (
            <div key={log.id} className="p-3 rounded-lg bg-surface border border-line text-xs flex items-center justify-between">
              <span className="font-mono">{log.action} • {log.entityType}:{log.entityId}</span>
              <span className="text-[11px] text-ink-secondary">{log.actorId}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
