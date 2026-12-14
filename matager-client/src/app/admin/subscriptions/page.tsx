"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Edit3, Plus } from "lucide-react";
import {
  adminApi,
  type SubscriptionPlanItem,
  type SubscriptionRecordItem,
} from "@/lib/admin-api";
import { useAdminI18n } from "@/lib/admin-i18n";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminModal,
  AdminPageHeader,
  StatusBadge,
} from "@/components/admin/AdminUi";

export default function AdminSubscriptionsPage() {
  const { tr, fmtMoney, fmtDate } = useAdminI18n();
  const [tab, setTab] = useState<"subscriptions" | "plans">("subscriptions");
  const [plans, setPlans] = useState<SubscriptionPlanItem[]>([]);
  const [subs, setSubs] = useState<SubscriptionRecordItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Plan modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planForm, setPlanForm] = useState({
    code: "",
    name: "",
    nameAr: "",
    productRange: "50-100",
    monthlyBasePrice: 570,
    trialDays: 14,
    freePosCount: 0,
    maxProducts: 100,
    maxUsers: 5,
    customDomainEnabled: true,
    advancedReportsEnabled: false,
    isActive: true,
  });

  // Update subscription modal
  const [subTarget, setSubTarget] = useState<SubscriptionRecordItem | null>(null);
  const [subForm, setSubForm] = useState({
    planCode: "",
    status: "ACTIVE",
    billingCycle: "monthly",
    extendTrialDays: 0,
    reason: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, sRes] = await Promise.all([
        adminApi.listPlans(),
        adminApi.listSubscriptions({ status: statusFilter, limit: 50 }),
      ]);
      setPlans(pRes || []);
      setSubs(sRes.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to load subscriptions", "فشل تحميل الاشتراكات"));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertPlan(planForm);
      setPlanModalOpen(false);
      setNotice(tr("Subscription plan saved and cache invalidated.", "تم حفظ باقة الاشتراك وتحديث الذاكرة المؤقتة."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to save plan", "تعذر حفظ الباقة"));
    }
  };

  const handleUpdateSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subTarget) return;
    try {
      await adminApi.updateSubscription(subTarget.id, {
        planCode: subForm.planCode || undefined,
        status: subForm.status,
        billingCycle: subForm.billingCycle,
        extendTrialDays: subForm.extendTrialDays > 0 ? Number(subForm.extendTrialDays) : undefined,
        reason: subForm.reason,
      });
      setSubTarget(null);
      setNotice(tr("Subscription updated with audit history.", "تم تحديث الاشتراك وتسجيله في التدقيق."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to update subscription", "تعذر تحديث الاشتراك"));
    }
  };

  return (
    <div>
      <AdminPageHeader
        title={tr("Subscription Plans & SaaS Billing", "باقات الاشتراك والفوترة السحابية")}
        subtitle={tr(
          "Manage EGP pricing plans, backend feature entitlements, trial extensions, and merchant subscription lifecycles.",
          "إدارة باقات الأسعار بالجنيه المصري وصلاحيات الميزات وتمديد الفترات التجريبية واشتراكات التجار.",
        )}
        actions={
          <>
            <button
              type="button"
              onClick={() => void adminApi.downloadCsv("/admin/reports/export/subscriptions", "matager-subscriptions.csv")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] px-3.5 py-2 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              {tr("Export CSV", "تصدير CSV")}
            </button>
            <button
              type="button"
              onClick={() => {
                setPlanForm({
                  code: "",
                  name: "",
                  nameAr: "",
                  productRange: "50-100",
                  monthlyBasePrice: 570,
                  trialDays: 14,
                  freePosCount: 0,
                  maxProducts: 100,
                  maxUsers: 5,
                  customDomainEnabled: true,
                  advancedReportsEnabled: false,
                  isActive: true,
                });
                setPlanModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary)] text-white px-3.5 py-2 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              {tr("Create / Edit Plan", "إنشاء / تعديل باقة")}
            </button>
          </>
        }
      />

      {notice ? (
        <div className="mb-4 rounded-xl border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-4 py-3 text-xs font-semibold text-[var(--color-status-green)]">
          {notice}
        </div>
      ) : null}
      {error ? <AdminErrorBanner message={error} onRetry={() => void load()} /> : null}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("subscriptions")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${
              tab === "subscriptions"
                ? "bg-[var(--color-primary)] text-white"
                : "bg-white dark:bg-[var(--color-surface)] border border-[var(--color-border)] dark:border-white/10"
            }`}
          >
            {tr(`Merchant Subscriptions (${subs.length})`, `اشتراكات التجار (${subs.length})`)}
          </button>
          <button
            type="button"
            onClick={() => setTab("plans")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${
              tab === "plans"
                ? "bg-[var(--color-primary)] text-white"
                : "bg-white dark:bg-[var(--color-surface)] border border-[var(--color-border)] dark:border-white/10"
            }`}
          >
            {tr(`SaaS Plans & Entitlements (${plans.length})`, `باقات الاشتراك (${plans.length})`)}
          </button>
        </div>

        {tab === "subscriptions" ? (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] px-3 py-2 text-xs font-semibold"
          >
            <option value="all">{tr("All Statuses", "كل الحالات")}</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="TRIAL">TRIAL</option>
            <option value="PAST_DUE">PAST_DUE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="EXPIRED">EXPIRED</option>
          </select>
        ) : null}
      </div>

      {loading ? (
        <AdminLoadingState />
      ) : tab === "plans" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {plans.map((p) => (
            <AdminCard
              key={p.code}
              title={tr(p.name, p.nameAr || p.name)}
              subtitle={`${p.code} · ${p.productRange || `${p.maxProducts || "∞"} products`}`}
              action={<StatusBadge status={p.isActive !== false ? "ACTIVE" : "SUSPENDED"} />}
            >
              <div className="text-2xl font-bold text-[var(--color-text-primary)] mb-3">
                {fmtMoney(p.monthlyBasePrice, p.currency || "EGP")}
                <span className="text-xs font-normal text-[var(--color-text-muted)]"> / {tr("mo", "شهرياً")}</span>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-xs text-[var(--color-text-secondary)] mb-4">
                <div>{tr("Free POS", "نقاط بيع مجانية")}: <strong>{p.freePosCount ?? 0}</strong></div>
                <div>{tr("Trial", "تجريبي")}: <strong>{p.trialDays ?? 14}d</strong></div>
                <div>{tr("Max Products", "المنتجات")}: <strong>{p.maxProducts ?? "—"}</strong></div>
                <div>{tr("Max Users", "المستخدمين")}: <strong>{p.maxUsers ?? "—"}</strong></div>
                <div>{tr("Custom Domain", "نطاق مخصص")}: <strong>{p.customDomainEnabled ? "✓" : "—"}</strong></div>
                <div>{tr("Adv. Reports", "تقارير متقدمة")}: <strong>{p.advancedReportsEnabled ? "✓" : "—"}</strong></div>
              </dl>
              <button
                type="button"
                onClick={() => {
                  setPlanForm({
                    code: p.code,
                    name: p.name,
                    nameAr: p.nameAr || p.name,
                    productRange: p.productRange || "",
                    monthlyBasePrice: p.monthlyBasePrice,
                    trialDays: p.trialDays ?? 14,
                    freePosCount: p.freePosCount ?? 0,
                    maxProducts: p.maxProducts ?? 100,
                    maxUsers: p.maxUsers ?? 5,
                    customDomainEnabled: Boolean(p.customDomainEnabled),
                    advancedReportsEnabled: Boolean(p.advancedReportsEnabled),
                    isActive: p.isActive !== false,
                  });
                  setPlanModalOpen(true);
                }}
                className="w-full py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 text-xs font-semibold hover:bg-[var(--color-canvas)] dark:hover:bg-white/5 inline-flex items-center justify-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {tr("Configure Plan", "تعديل الباقة")}
              </button>
            </AdminCard>
          ))}
        </div>
      ) : (
        <AdminCard>
          {subs.length === 0 ? (
            <AdminEmptyState title={tr("No subscription records found", "لا توجد اشتراكات مسجلة")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[var(--color-border)] dark:border-white/10 text-[var(--color-text-muted)]">
                    <th className="py-3 pe-3 text-start">{tr("Merchant", "التاجر")}</th>
                    <th className="py-3 px-3 text-start">{tr("Plan", "الباقة")}</th>
                    <th className="py-3 px-3 text-start">{tr("Cycle", "الدورة")}</th>
                    <th className="py-3 px-3 text-end">{tr("Amount", "المبلغ")}</th>
                    <th className="py-3 px-3 text-start">{tr("Status", "الحالة")}</th>
                    <th className="py-3 px-3 text-start">{tr("Created", "التاريخ")}</th>
                    <th className="py-3 ps-3 text-end">{tr("Actions", "الإجراءات")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)] dark:divide-white/5">
                  {subs.map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 pe-3">
                        <div className="font-bold">{s.storeName || s.storeId}</div>
                        <div className="text-[11px] text-[var(--color-text-muted)]">{s.storeEmail || s.id}</div>
                      </td>
                      <td className="py-3 px-3 font-semibold uppercase">{s.planCode}</td>
                      <td className="py-3 px-3 uppercase">{s.billingCycle || "monthly"}</td>
                      <td className="py-3 px-3 text-end font-semibold">
                        {fmtMoney(s.amount, s.currency || "EGP")}
                      </td>
                      <td className="py-3 px-3"><StatusBadge status={s.status} /></td>
                      <td className="py-3 px-3 text-[var(--color-text-muted)]">{fmtDate(s.createdAt)}</td>
                      <td className="py-3 ps-3 text-end">
                        <button
                          type="button"
                          onClick={() => {
                            setSubTarget(s);
                            setSubForm({
                              planCode: s.planCode,
                              status: s.status,
                              billingCycle: s.billingCycle || "monthly",
                              extendTrialDays: 0,
                              reason: "",
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[var(--color-primary)] text-[var(--color-primary-light)] dark:text-[var(--color-primary-light)] font-semibold hover:bg-[var(--color-primary)]"
                        >
                          {tr("Manage", "إدارة")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      )}

      {/* Upsert Plan Modal */}
      <AdminModal open={planModalOpen} onClose={() => setPlanModalOpen(false)} title={tr("Configure Subscription Plan", "إعداد باقة الاشتراك")}>
        <form onSubmit={handleSavePlan} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">{tr("Plan Code", "كود الباقة")} *</label>
              <input required value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })} placeholder="tier_3" className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Monthly Price (EGP)", "السعر الشهري (ج.م)")} *</label>
              <input required type="number" min={0} value={planForm.monthlyBasePrice} onChange={(e) => setPlanForm({ ...planForm, monthlyBasePrice: Number(e.target.value) })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Name (EN)", "الاسم بالإنجليزية")} *</label>
              <input required value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Name (AR)", "الاسم بالعربية")}</label>
              <input value={planForm.nameAr} onChange={(e) => setPlanForm({ ...planForm, nameAr: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Max Products", "حد المنتجات")}</label>
              <input type="number" min={1} value={planForm.maxProducts} onChange={(e) => setPlanForm({ ...planForm, maxProducts: Number(e.target.value) })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Free POS Terminals", "نقاط البيع المجانية")}</label>
              <input type="number" min={0} value={planForm.freePosCount} onChange={(e) => setPlanForm({ ...planForm, freePosCount: Number(e.target.value) })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
          </div>
          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={planForm.customDomainEnabled} onChange={(e) => setPlanForm({ ...planForm, customDomainEnabled: e.target.checked })} /> {tr("Custom Domain", "نطاق مخصص")}</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={planForm.advancedReportsEnabled} onChange={(e) => setPlanForm({ ...planForm, advancedReportsEnabled: e.target.checked })} /> {tr("Advanced Reports", "تقارير متقدمة")}</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={planForm.isActive} onChange={(e) => setPlanForm({ ...planForm, isActive: e.target.checked })} /> {tr("Active", "نشطة")}</label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPlanModalOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">{tr("Save Plan", "حفظ الباقة")}</button>
          </div>
        </form>
      </AdminModal>

      {/* Update Subscription Modal */}
      <AdminModal open={Boolean(subTarget)} onClose={() => setSubTarget(null)} title={tr(`Manage Subscription — ${subTarget?.storeName || ""}`, `إدارة الاشتراك — ${subTarget?.storeName || ""}`)}>
        <form onSubmit={handleUpdateSub} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">{tr("Plan Code", "الباقة")}</label>
              <select value={subForm.planCode} onChange={(e) => setSubForm({ ...subForm, planCode: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
                {plans.map((p) => (
                  <option key={p.code} value={p.code}>{p.name} ({p.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Status", "الحالة")}</label>
              <select value={subForm.status} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
                <option value="ACTIVE">ACTIVE</option>
                <option value="TRIAL">TRIAL</option>
                <option value="PAST_DUE">PAST_DUE</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Extend Trial (days)", "تمديد التجربة (أيام)")}</label>
              <input type="number" min={0} max={90} value={subForm.extendTrialDays} onChange={(e) => setSubForm({ ...subForm, extendTrialDays: Number(e.target.value) })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Billing Cycle", "دورة الفوترة")}</label>
              <select value={subForm.billingCycle} onChange={(e) => setSubForm({ ...subForm, billingCycle: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly (10% off)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">{tr("Audit Reason", "سبب التغيير")} *</label>
            <textarea required minLength={3} rows={2} value={subForm.reason} onChange={(e) => setSubForm({ ...subForm, reason: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSubTarget(null)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">{tr("Apply Changes", "تطبيق التعديلات")}</button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
