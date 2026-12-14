"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Plus, RefreshCw, RotateCcw } from "lucide-react";
import { adminApi, type PaymentRecordItem } from "@/lib/admin-api";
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

export default function AdminFinancePage() {
  const { tr, fmtMoney, fmtNum, fmtDate } = useAdminI18n();
  const [tab, setTab] = useState<"revenue" | "payments" | "reconciliation" | "webhooks" | "adjustments" | "commissions">("revenue");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [revenue, setRevenue] = useState<Awaited<ReturnType<typeof adminApi.revenueBreakdown>> | null>(null);
  const [payments, setPayments] = useState<PaymentRecordItem[]>([]);
  const [reconciliation, setReconciliation] = useState<Awaited<ReturnType<typeof adminApi.reconciliation>> | null>(null);
  const [webhooks, setWebhooks] = useState<Array<Record<string, unknown>>>([]);
  const [adjustments, setAdjustments] = useState<Array<Record<string, unknown>>>([]);
  const [commissionRules, setCommissionRules] = useState<Array<Record<string, unknown>>>([]);

  // Refund modal
  const [refundTarget, setRefundTarget] = useState<PaymentRecordItem | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [refundAmount, setRefundAmount] = useState("");

  // Adjustment modal
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjForm, setAdjForm] = useState({
    storeId: "",
    type: "CREDIT",
    amount: 0,
    reason: "",
    supportingReference: "",
  });

  // Commission rule modal
  const [ruleOpen, setRuleOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    nameEn: "",
    nameAr: "",
    scope: "MARKETPLACE",
    ratePercent: 3,
    effectiveFrom: new Date().toISOString().slice(0, 10),
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rev, pay, rec, hooks, adj, rules] = await Promise.all([
        adminApi.revenueBreakdown(),
        adminApi.listPayments({ limit: 50 }),
        adminApi.reconciliation(),
        adminApi.listKashierWebhooks(),
        adminApi.listAdjustments(),
        adminApi.listCommissionRules(),
      ]);
      setRevenue(rev);
      setPayments(pay.items || []);
      setReconciliation(rec);
      setWebhooks(hooks || []);
      setAdjustments(adj || []);
      setCommissionRules(rules || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to load financial operations", "فشل تحميل البيانات المالية"));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    try {
      const res = await adminApi.initiateRefund(refundTarget.id, {
        reason: refundReason,
        amount: refundAmount ? Number(refundAmount) : undefined,
      });
      setRefundTarget(null);
      setRefundReason("");
      setRefundAmount("");
      setNotice(
        res.requiresApproval
          ? res.message || tr("Refund queued for dual-control approval.", "تم إرسال الاسترداد للاعتماد المزدوج.")
          : tr("Refund executed and audited.", "تم تنفيذ الاسترداد وتسجيله في التدقيق."),
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Refund failed", "فشل الاسترداد"));
    }
  };

  const handleCreateAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createAdjustment({
        ...adjForm,
        amount: Number(adjForm.amount),
      });
      setAdjOpen(false);
      setNotice(tr("Compensating financial adjustment recorded.", "تم تسجيل التسوية المالية التعويضية."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Adjustment failed", "فشلت التسوية"));
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createCommissionRule({
        ...ruleForm,
        ratePercent: Number(ruleForm.ratePercent),
      });
      setRuleOpen(false);
      setNotice(tr("Commission rule created.", "تم إنشاء قاعدة العمولة."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to create rule", "تعذر إنشاء القاعدة"));
    }
  };

  return (
    <div>
      <AdminPageHeader
        title={tr("Billing, Kashier Payments & Platform Revenue", "الفوترة ومدفوعات كاشير وإيرادات المنصة")}
        subtitle={tr(
          "Strict financial separation between Matager SaaS/commission revenue and merchant ecosystem GMV, backed by Kashier reconciliation.",
          "فصل مالي دقيق بين إيرادات منصة متاجر ومبيعات التجار مع مطابقة مدفوعات كاشير والاستردادات الخاضعة للرقابة.",
        )}
        actions={
          <>
            <button
              type="button"
              onClick={() => void adminApi.downloadCsv("/admin/reports/export/payments", "matager-payments.csv")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] px-3.5 py-2 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              {tr("Export Payments CSV", "تصدير المدفوعات")}
            </button>
            <button
              type="button"
              onClick={() => setAdjOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary)] text-white px-3.5 py-2 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              {tr("Manual Adjustment", "تسوية مالية")}
            </button>
            <button
              type="button"
              onClick={() => void load()}
              className="p-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)]"
            >
              <RefreshCw className="w-4 h-4" />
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { id: "revenue", en: "Revenue & Separation", ar: "الإيرادات والفصل المالي" },
          { id: "payments", en: `Payments (${payments.length})`, ar: `المدفوعات (${payments.length})` },
          { id: "reconciliation", en: `Reconciliation (${reconciliation?.summary.unresolvedCount ?? 0})`, ar: `المطابقة (${reconciliation?.summary.unresolvedCount ?? 0})` },
          { id: "webhooks", en: `Kashier Webhooks (${webhooks.length})`, ar: `أحداث كاشير (${webhooks.length})` },
          { id: "adjustments", en: `Adjustments (${adjustments.length})`, ar: `التسويات (${adjustments.length})` },
          { id: "commissions", en: `Commission Rules (${commissionRules.length})`, ar: `قواعد العمولة (${commissionRules.length})` },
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
      ) : tab === "revenue" && revenue ? (
        <div className="space-y-6">
          <AdminCard title={tr("Matager Platform Revenue (Authoritative)", "إيرادات منصة متاجر (المعتمدة)")}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiTile label={tr("Total Platform Revenue", "إجمالي إيرادات المنصة")} value={fmtMoney(revenue.platformRevenue.totalPlatformRevenue)} tone="success" />
              <KpiTile label={tr("SaaS Subscriptions", "اشتراكات SaaS")} value={fmtMoney(revenue.platformRevenue.saasSubscriptions)} />
              <KpiTile label={tr("Marketplace Commissions", "عمولات سوق الجملة")} value={fmtMoney(revenue.platformRevenue.marketplaceCommissions)} />
              <KpiTile label={tr("Store Commissions", "عمولات المتاجر")} value={fmtMoney(revenue.platformRevenue.storeCommissions)} />
            </div>
          </AdminCard>

          <AdminCard title={tr("Merchant & Ecosystem Volume (Pass-Through — Not Platform Revenue)", "حجم مبيعات التجار والمنظومة (ليست إيراداً للمنصة)")}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <KpiTile label={tr("Merchant Retail Sales", "مبيعات تجار التجزئة")} value={fmtMoney(revenue.ecosystemVolume.merchantRetailSales)} tone="info" />
              <KpiTile label={tr("B2B Marketplace GMV", "حجم معاملات الجملة")} value={fmtMoney(revenue.ecosystemVolume.marketplaceTransactionValue)} />
              <KpiTile label={tr("Supplier Payables", "مستحقات الموردين")} value={fmtMoney(revenue.ecosystemVolume.supplierPayableAmounts)} />
              <KpiTile label={tr("Merchant Taxes Collected", "ضرائب التجار المحصلة")} value={fmtMoney(revenue.ecosystemVolume.merchantTaxesCollected)} />
              <KpiTile label={tr("Gateway Fees", "رسوم بوابة الدفع")} value={fmtMoney(revenue.ecosystemVolume.gatewayFees)} />
              <KpiTile label={tr("Total Refunds", "إجمالي الاستردادات")} value={fmtMoney(revenue.ecosystemVolume.refundsTotal)} tone="warning" />
            </div>
          </AdminCard>
        </div>
      ) : tab === "payments" ? (
        <AdminCard>
          {payments.length === 0 ? (
            <AdminEmptyState title={tr("No payment transactions recorded yet", "لا توجد معاملات دفع مسجلة بعد")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[var(--color-border)] dark:border-white/10 text-[var(--color-text-muted)]">
                    <th className="py-3 pe-3 text-start">{tr("Reference", "المرجع")}</th>
                    <th className="py-3 px-3 text-start">{tr("Merchant", "التاجر")}</th>
                    <th className="py-3 px-3 text-start">{tr("Provider", "البوابة")}</th>
                    <th className="py-3 px-3 text-end">{tr("Amount", "المبلغ")}</th>
                    <th className="py-3 px-3 text-start">{tr("Status", "الحالة")}</th>
                    <th className="py-3 px-3 text-start">{tr("Date", "التاريخ")}</th>
                    <th className="py-3 ps-3 text-end">{tr("Actions", "الإجراءات")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)] dark:divide-white/5">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pe-3 font-mono text-[11px]">
                        <div className="font-bold">{p.orderNumber || p.id}</div>
                        <div className="text-[var(--color-text-muted)]">{p.gatewayTransactionId || "—"}</div>
                      </td>
                      <td className="py-3 px-3 font-semibold">{p.storeName || p.storeId || "Platform"}</td>
                      <td className="py-3 px-3">{p.provider || "KASHIER"}</td>
                      <td className="py-3 px-3 text-end font-bold">{fmtMoney(p.amount, p.currency || "EGP")}</td>
                      <td className="py-3 px-3"><StatusBadge status={p.status} /></td>
                      <td className="py-3 px-3 text-[var(--color-text-muted)]">{fmtDate(p.createdAt, true)}</td>
                      <td className="py-3 ps-3 text-end">
                        {String(p.status).toUpperCase() === "CAPTURED" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTarget(p);
                              setRefundAmount(String(p.amount));
                              setRefundReason("");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--color-status-red-bg)] text-[var(--color-status-red)] font-semibold hover:bg-[var(--color-status-red-bg)]"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {tr("Refund", "استرداد")}
                          </button>
                        ) : (
                          <span className="text-[var(--color-text-muted)]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      ) : tab === "reconciliation" && reconciliation ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <KpiTile label={tr("Payments Checked", "دفعات تم فحصها")} value={fmtNum(reconciliation.summary.totalPaymentsChecked)} />
            <KpiTile label={tr("Webhooks Checked", "أحداث كاشير")} value={fmtNum(reconciliation.summary.totalWebhooksChecked)} />
            <KpiTile label={tr("Discrepancies", "الفروقات")} value={fmtNum(reconciliation.summary.discrepanciesCount)} tone={reconciliation.summary.discrepanciesCount > 0 ? "warning" : "success"} />
            <KpiTile label={tr("Unresolved", "غير محلولة")} value={fmtNum(reconciliation.summary.unresolvedCount)} tone={reconciliation.summary.unresolvedCount > 0 ? "danger" : "success"} />
          </div>
          <AdminCard title={tr("Reconciliation Discrepancies", "فروقات المطابقة المالية")}>
            {reconciliation.discrepancies.length === 0 ? (
              <AdminEmptyState title={tr("All checked payments are reconciled cleanly", "جميع المدفوعات متطابقة بدون فروقات")} />
            ) : (
              <div className="space-y-3">
                {reconciliation.discrepancies.map((d) => (
                  <div key={`${d.paymentId}-${d.issueType}`} className="p-3.5 rounded-xl border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono font-bold">{d.orderNumber || d.paymentId}</span>
                        <StatusBadge status={d.issueType} />
                        <StatusBadge status={d.reconciliationStatus} />
                      </div>
                      <p className="text-[var(--color-text-secondary)]">{d.explanation}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.resolveReconciliation(d.paymentId, {
                          status: "RESOLVED",
                          notes: "Verified and resolved via Finance Reconciliation Center",
                        });
                        await load();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[var(--color-status-green-solid)] text-white font-semibold hover:bg-[var(--color-status-green-solid)]"
                    >
                      {tr("Mark Resolved", "تحديد كمحلول")}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </AdminCard>
        </div>
      ) : tab === "webhooks" ? (
        <AdminCard title={tr("Kashier Webhook Event Log", "سجل أحداث Webhook لكاشير")}>
          {webhooks.length === 0 ? (
            <AdminEmptyState title={tr("No Kashier webhook events received yet", "لم يتم استقبال أحداث كاشير بعد")} />
          ) : (
            <div className="space-y-2 text-xs">
              {webhooks.map((w) => (
                <div key={String(w.id)} className="flex items-center justify-between p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-mono font-bold">{String(w.paymentId || w.orderId || w.id)}</div>
                    <div className="text-[var(--color-text-muted)]">{fmtDate(String(w.createdAt || ""), true)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={w.processed === false ? "FAILED" : "CAPTURED"} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : tab === "adjustments" ? (
        <AdminCard title={tr("Auditable Financial Adjustments (Compensating Entries)", "التسويات المالية التعويضية الموثقة")}>
          {adjustments.length === 0 ? (
            <AdminEmptyState title={tr("No manual adjustments recorded", "لا توجد تسويات مالية مسجلة")} />
          ) : (
            <div className="space-y-2 text-xs">
              {adjustments.map((a) => (
                <div key={String(a.id)} className="flex items-center justify-between p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{String(a.referenceNumber)} · {String(a.storeName || a.storeId)}</div>
                    <div className="text-[var(--color-text-muted)]">{String(a.reason)}</div>
                  </div>
                  <div className="text-end">
                    <div className="font-bold">{String(a.type)} · {fmtMoney(Number(a.amount || 0), String(a.currency || "EGP"))}</div>
                    <StatusBadge status={String(a.status)} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : (
        <AdminCard
          title={tr("Platform & Marketplace Commission Rules", "قواعد عمولات المنصة وسوق الجملة")}
          action={
            <button
              type="button"
              onClick={() => setRuleOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> {tr("Add Rule", "إضافة قاعدة")}
            </button>
          }
        >
          {commissionRules.length === 0 ? (
            <AdminEmptyState title={tr("No custom commission rules defined (using platform defaults)", "لا توجد قواعد عمولة مخصصة (يتم استخدام الإعدادات الافتراضية)")} />
          ) : (
            <div className="space-y-2 text-xs">
              {commissionRules.map((r) => (
                <div key={String(r.id)} className="flex items-center justify-between p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{tr(String(r.nameEn), String(r.nameAr || r.nameEn))}</div>
                    <div className="text-[var(--color-text-muted)]">{String(r.scope)} · Effective {String(r.effectiveFrom)}</div>
                  </div>
                  <div className="font-bold text-[var(--color-primary-light)] dark:text-[var(--color-primary-light)]">{String(r.ratePercent)}%</div>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      )}

      {/* Refund Modal */}
      <AdminModal open={Boolean(refundTarget)} onClose={() => setRefundTarget(null)} title={tr("Initiate Audited Refund", "تنفيذ استرداد مالي موثّق")}>
        <form onSubmit={handleRefund} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">{tr("Refund Amount (EGP)", "مبلغ الاسترداد")}</label>
            <input type="number" step="0.01" min={1} max={refundTarget?.amount} value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <div>
            <label className="block font-semibold mb-1">{tr("Business Reason", "سبب الاسترداد")} *</label>
            <textarea required minLength={3} rows={2} value={refundReason} onChange={(e) => setRefundReason(e.target.value)} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRefundTarget(null)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-status-red-solid)] text-white font-semibold hover:bg-[var(--color-status-red-solid)]">{tr("Submit Refund", "تأكيد الاسترداد")}</button>
          </div>
        </form>
      </AdminModal>

      {/* Financial Adjustment Modal */}
      <AdminModal open={adjOpen} onClose={() => setAdjOpen(false)} title={tr("Create Compensating Financial Adjustment", "إنشاء تسوية مالية تعويضية")}>
        <form onSubmit={handleCreateAdjustment} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">{tr("Target Store ID", "معرف المتجر")} *</label>
            <input required value={adjForm.storeId} onChange={(e) => setAdjForm({ ...adjForm, storeId: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">{tr("Type", "النوع")}</label>
              <select value={adjForm.type} onChange={(e) => setAdjForm({ ...adjForm, type: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
                <option value="CREDIT">CREDIT</option>
                <option value="DEBIT">DEBIT</option>
                <option value="FEE_WAIVER">FEE_WAIVER</option>
                <option value="SETTLEMENT_CORRECTION">SETTLEMENT_CORRECTION</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Amount (EGP)", "المبلغ (ج.م)")} *</label>
              <input required type="number" step="0.01" min={1} value={adjForm.amount} onChange={(e) => setAdjForm({ ...adjForm, amount: Number(e.target.value) })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">{tr("Supporting Reference", "المرجع الداعم")}</label>
            <input value={adjForm.supportingReference} onChange={(e) => setAdjForm({ ...adjForm, supportingReference: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <div>
            <label className="block font-semibold mb-1">{tr("Reason", "السبب")} *</label>
            <textarea required minLength={3} rows={2} value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAdjOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">{tr("Record Adjustment", "تسجيل التسوية")}</button>
          </div>
        </form>
      </AdminModal>

      {/* Commission Rule Modal */}
      <AdminModal open={ruleOpen} onClose={() => setRuleOpen(false)} title={tr("Create Commission Rule", "إنشاء قاعدة عمولة")}>
        <form onSubmit={handleCreateRule} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">{tr("Name (EN)", "الاسم (إنجليزي)")} *</label>
              <input required value={ruleForm.nameEn} onChange={(e) => setRuleForm({ ...ruleForm, nameEn: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Name (AR)", "الاسم (عربي)")} *</label>
              <input required value={ruleForm.nameAr} onChange={(e) => setRuleForm({ ...ruleForm, nameAr: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Scope", "النطاق")}</label>
              <select value={ruleForm.scope} onChange={(e) => setRuleForm({ ...ruleForm, scope: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
                <option value="GLOBAL">GLOBAL</option>
                <option value="MARKETPLACE">MARKETPLACE</option>
                <option value="CATEGORY">CATEGORY</option>
                <option value="SUPPLIER">SUPPLIER</option>
                <option value="STORE">STORE</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Rate (%)", "النسبة (%)")} *</label>
              <input required type="number" step="0.1" min={0} max={50} value={ruleForm.ratePercent} onChange={(e) => setRuleForm({ ...ruleForm, ratePercent: Number(e.target.value) })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRuleOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">{tr("Save Rule", "حفظ القاعدة")}</button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
