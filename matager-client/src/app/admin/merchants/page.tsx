"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { adminApi, type AdminStoreItem } from "@/lib/admin-api";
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

export default function AdminMerchantsPage() {
  const { tr, fmtMoney, fmtNum, fmtDate } = useAdminI18n();
  const [stores, setStores] = useState<AdminStoreItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [country, setCountry] = useState("all");
  const [plan, setPlan] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  // Modals
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [provisionForm, setProvisionForm] = useState({
    storeName: "",
    subdomain: "",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
    country: "Egypt",
    city: "Cairo",
    plan: "tier_3",
    posNodesCount: 2,
  });
  const [submitting, setSubmitting] = useState(false);

  const [statusTarget, setStatusTarget] = useState<AdminStoreItem | null>(null);
  const [statusForm, setStatusForm] = useState({
    status: "SUSPENDED",
    reason: "",
    suspensionScope: "FULL",
    internalNote: "",
    notifyMerchant: true,
  });

  const [deleteTarget, setDeleteTarget] = useState<AdminStoreItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listStores({
        search: search || undefined,
        status,
        country,
        plan,
        sortBy,
        page,
        limit: 20,
      });
      setStores(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to load merchants", "فشل تحميل التجار"));
    } finally {
      setLoading(false);
    }
  }, [search, status, country, plan, sortBy, page, tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await adminApi.provisionStore({
        ...provisionForm,
        posNodesCount: Number(provisionForm.posNodesCount) || 1,
      });
      setProvisionOpen(false);
      setProvisionForm({
        storeName: "",
        subdomain: "",
        ownerName: "",
        ownerEmail: "",
        ownerPhone: "",
        country: "Egypt",
        city: "Cairo",
        plan: "tier_3",
        posNodesCount: 2,
      });
      setNotice(tr("Merchant store provisioned successfully.", "تم إنشاء متجر التاجر بنجاح."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to provision store", "تعذر إنشاء المتجر"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      await adminApi.updateStoreStatus(statusTarget.id, statusForm);
      setStatusTarget(null);
      setNotice(tr("Merchant status updated and audited.", "تم تحديث حالة التاجر وتسجيلها في سجل التدقيق."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to update status", "تعذر تحديث الحالة"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      await adminApi.deleteStore(deleteTarget.id);
      setDeleteTarget(null);
      setNotice(tr("Store soft-deleted (historical data preserved).", "تم إيقاف وحذف المتجر مع الحفاظ على السجلات التاريخية."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to delete store", "تعذر حذف المتجر"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <AdminPageHeader
        title={tr("Merchants, Stores & Domains", "إدارة التجار والمتاجر والنطاقات")}
        subtitle={tr(
          `${fmtNum(total)} active tenant records across the Matager EG platform.`,
          `${fmtNum(total)} متجر مسجل عبر منصة متاجر مصر.`,
        )}
        actions={
          <>
            <button
              type="button"
              onClick={() => void adminApi.downloadCsv("/admin/reports/export/merchants", "matager-merchants.csv")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--color-canvas)] dark:hover:bg-white/5"
            >
              <Download className="w-3.5 h-3.5" />
              {tr("Export CSV", "تصدير CSV")}
            </button>
            <button
              type="button"
              onClick={() => setProvisionOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary)] text-white px-3.5 py-2 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              {tr("Provision Store", "إنشاء متجر جديد")}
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

      <AdminCard className="mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute start-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder={tr("Search name, domain, email, store ID...", "ابحث بالاسم، النطاق، البريد، المعرف...")}
              className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/30 ps-9 pe-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-light)]"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
            className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/30 px-3 py-2 text-xs font-medium"
          >
            <option value="all">{tr("All Statuses", "كل الحالات")}</option>
            <option value="ACTIVE">{tr("Active", "نشط")}</option>
            <option value="TRIAL">{tr("Trial", "تجريبي")}</option>
            <option value="PENDING">{tr("Pending", "قيد المراجعة")}</option>
            <option value="PAST_DUE">{tr("Past Due", "متأخر السداد")}</option>
            <option value="SUSPENDED">{tr("Suspended", "موقوف")}</option>
          </select>
          <select
            value={country}
            onChange={(e) => {
              setPage(1);
              setCountry(e.target.value);
            }}
            className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/30 px-3 py-2 text-xs font-medium"
          >
            <option value="all">{tr("All Countries", "كل الدول")}</option>
            <option value="Egypt">{tr("Egypt", "مصر")}</option>
            <option value="Saudi Arabia">{tr("Saudi Arabia", "السعودية")}</option>
            <option value="UAE">{tr("UAE", "الإمارات")}</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/30 px-3 py-2 text-xs font-medium"
          >
            <option value="newest">{tr("Newest First", "الأحدث أولاً")}</option>
            <option value="gmv_desc">{tr("Highest 30d GMV", "الأعلى مبيعاً")}</option>
            <option value="orders_desc">{tr("Most Orders", "الأكثر طلبات")}</option>
            <option value="name_asc">{tr("Name A–Z", "الاسم أ-ي")}</option>
          </select>
        </div>
      </AdminCard>

      <AdminCard>
        {loading ? (
          <AdminLoadingState />
        ) : stores.length === 0 ? (
          <AdminEmptyState
            title={tr("No merchant stores match your filters", "لا توجد متاجر مطابقة للفلاتر")}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[var(--color-border)] dark:border-white/10 text-[var(--color-text-muted)] dark:text-[var(--color-text-secondary)]">
                    <th className="py-3 pe-4 font-semibold text-start">{tr("Merchant / Store", "التاجر / المتجر")}</th>
                    <th className="py-3 px-3 font-semibold text-start">{tr("Domain", "النطاق")}</th>
                    <th className="py-3 px-3 font-semibold text-start">{tr("Plan", "الباقة")}</th>
                    <th className="py-3 px-3 font-semibold text-start">{tr("Status", "الحالة")}</th>
                    <th className="py-3 px-3 font-semibold text-end">{tr("30d GMV", "مبيعات 30 يوم")}</th>
                    <th className="py-3 px-3 font-semibold text-end">{tr("Commission", "العمولة")}</th>
                    <th className="py-3 ps-3 font-semibold text-end">{tr("Actions", "الإجراءات")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)] dark:divide-white/5">
                  {stores.map((store) => (
                    <tr key={store.id} className="hover:bg-[var(--color-canvas)] dark:hover:bg-white/[0.02]">
                      <td className="py-3 pe-4">
                        <Link
                          href={`/admin/merchants/${store.id}`}
                          className="font-bold text-[var(--color-text-primary)] hover:text-[var(--color-primary-light)] dark:hover:text-[var(--color-primary-light)]"
                        >
                          {store.name}
                        </Link>
                        <div className="text-[11px] text-[var(--color-text-muted)] dark:text-[var(--color-text-secondary)]">
                          {store.email || "—"} · {store.city || store.country || "Egypt"}
                        </div>
                        <div className="text-[10px] text-[var(--color-text-muted)]">
                          {fmtDate(store.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono text-[11px] text-[var(--color-text-secondary)]">
                          {store.customDomain || store.subdomain || "—"}
                        </div>
                        {store.customDomainConflict ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-[var(--color-status-red)] font-semibold">
                            <AlertTriangle className="w-3 h-3" /> {tr("Domain Conflict", "تعارض نطاق")}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 px-3 font-semibold uppercase text-[var(--color-text-secondary)]">
                        {store.planCode || "tier_1"}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={store.status} />
                      </td>
                      <td className="py-3 px-3 text-end font-semibold tabular-nums">
                        {fmtMoney(store.gmv30d, store.currency || "EGP")}
                        <div className="text-[10px] text-[var(--color-text-muted)] font-normal">
                          {fmtNum(store.orders30d)} {tr("orders", "طلب")}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-end font-semibold tabular-nums">
                        {Number(store.commissionRate ?? 5).toFixed(1)}%
                      </td>
                      <td className="py-3 ps-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/admin/merchants/${store.id}`}
                            className="px-2.5 py-1 rounded-lg bg-[var(--color-primary)] text-[var(--color-primary-light)] dark:text-[var(--color-primary-light)] hover:bg-[var(--color-primary)] font-semibold"
                          >
                            {tr("360° Profile", "الملف الكامل")}
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setStatusTarget(store);
                              setStatusForm({
                                status: store.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED",
                                reason: "",
                                suspensionScope: "FULL",
                                internalNote: "",
                                notifyMerchant: true,
                              });
                            }}
                            className="p-1.5 rounded-lg text-[var(--color-status-amber)] hover:bg-[var(--color-status-amber-bg)]"
                            title={tr("Change status / suspend", "تغيير الحالة / إيقاف")}
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                          </button>
                          <Link
                            href={`/storefront?storeId=${encodeURIComponent(store.id)}`}
                            target="_blank"
                            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] dark:hover:bg-white/10"
                            title={tr("Open storefront", "فتح المتجر")}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(store)}
                            className="p-1.5 rounded-lg text-[var(--color-status-red)] hover:bg-[var(--color-status-red-bg)]"
                            title={tr("Soft delete", "حذف ناعم")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-[var(--color-text-muted)]">
              <span>
                {tr(`Page ${page} of ${totalPages} (${total} stores)`, `صفحة ${page} من ${totalPages} (${total} متجر)`)}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg border border-[var(--color-border)] dark:border-white/10 disabled:opacity-40"
                >
                  {tr("Previous", "السابق")}
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded-lg border border-[var(--color-border)] dark:border-white/10 disabled:opacity-40"
                >
                  {tr("Next", "التالي")}
                </button>
              </div>
            </div>
          </>
        )}
      </AdminCard>

      {/* Provision Store Modal */}
      <AdminModal
        open={provisionOpen}
        onClose={() => setProvisionOpen(false)}
        title={tr("Provision New Merchant Store", "إنشاء متجر تاجر جديد")}
      >
        <form onSubmit={handleProvision} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">{tr("Store Name", "اسم المتجر")} *</label>
              <input
                required
                value={provisionForm.storeName}
                onChange={(e) => setProvisionForm({ ...provisionForm, storeName: e.target.value })}
                className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Subdomain Slug", "النطاق الفرعي")}</label>
              <input
                value={provisionForm.subdomain}
                onChange={(e) => setProvisionForm({ ...provisionForm, subdomain: e.target.value })}
                placeholder="cairo-fashion"
                className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Owner Name", "اسم المالك")} *</label>
              <input
                required
                value={provisionForm.ownerName}
                onChange={(e) => setProvisionForm({ ...provisionForm, ownerName: e.target.value })}
                className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Owner Email", "بريد المالك")} *</label>
              <input
                required
                type="email"
                value={provisionForm.ownerEmail}
                onChange={(e) => setProvisionForm({ ...provisionForm, ownerEmail: e.target.value })}
                className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Egyptian Phone", "رقم الهاتف")}</label>
              <input
                value={provisionForm.ownerPhone}
                onChange={(e) => setProvisionForm({ ...provisionForm, ownerPhone: e.target.value })}
                placeholder="+20 10..."
                className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("City", "المدينة")}</label>
              <input
                value={provisionForm.city}
                onChange={(e) => setProvisionForm({ ...provisionForm, city: e.target.value })}
                className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Plan", "الباقة")}</label>
              <select
                value={provisionForm.plan}
                onChange={(e) => setProvisionForm({ ...provisionForm, plan: e.target.value })}
                className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
              >
                <option value="tier_1">Starter Micro (tier_1)</option>
                <option value="tier_2">Starter Plus (tier_2)</option>
                <option value="tier_3">Commerce Pro (tier_3)</option>
                <option value="tier_4">Scale Growth (tier_4)</option>
                <option value="tier_5">Enterprise Flagship (tier_5)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("POS Terminals", "نقاط البيع")}</label>
              <input
                type="number"
                min={1}
                max={20}
                value={provisionForm.posNodesCount}
                onChange={(e) => setProvisionForm({ ...provisionForm, posNodesCount: Number(e.target.value) })}
                className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setProvisionOpen(false)}
              className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold"
            >
              {tr("Cancel", "إلغاء")}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)] disabled:opacity-50"
            >
              {submitting ? tr("Provisioning...", "جاري الإنشاء...") : tr("Create Store", "إنشاء المتجر")}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Status / Suspension Modal */}
      <AdminModal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={tr(`Update Status — ${statusTarget?.name || ""}`, `تحديث الحالة — ${statusTarget?.name || ""}`)}
      >
        <form onSubmit={handleStatusUpdate} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">{tr("New Status", "الحالة الجديدة")}</label>
            <select
              value={statusForm.status}
              onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
              className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="TRIAL">TRIAL</option>
              <option value="PAST_DUE">PAST_DUE</option>
              <option value="SUSPENDED">SUSPENDED</option>
              <option value="PENDING">PENDING</option>
            </select>
          </div>
          {statusForm.status === "SUSPENDED" ? (
            <div>
              <label className="block font-semibold mb-1">{tr("Suspension Scope", "نطاق الإيقاف")}</label>
              <select
                value={statusForm.suspensionScope}
                onChange={(e) => setStatusForm({ ...statusForm, suspensionScope: e.target.value })}
                className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
              >
                <option value="FULL">{tr("Full Account Suspension (preserves data)", "إيقاف كامل للحساب (مع حفظ البيانات)")}</option>
                <option value="STOREFRONT_ONLY">{tr("Storefront Only", "المتجر الإلكتروني فقط")}</option>
                <option value="POS_ONLY">{tr("POS Only", "نقاط البيع فقط")}</option>
                <option value="MARKETPLACE_ONLY">{tr("Marketplace Only", "سوق الجملة فقط")}</option>
              </select>
            </div>
          ) : null}
          <div>
            <label className="block font-semibold mb-1">
              {tr("Reason", "السبب")} {statusForm.status === "SUSPENDED" ? "*" : ""}
            </label>
            <textarea
              required={statusForm.status === "SUSPENDED"}
              rows={2}
              value={statusForm.reason}
              onChange={(e) => setStatusForm({ ...statusForm, reason: e.target.value })}
              placeholder={tr("Document the reason for this administrative action...", "وثّق سبب هذا الإجراء الإداري...")}
              className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">{tr("Internal Note (private)", "ملاحظة داخلية (سرية)")}</label>
            <input
              value={statusForm.internalNote}
              onChange={(e) => setStatusForm({ ...statusForm, internalNote: e.target.value })}
              className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
            />
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={statusForm.notifyMerchant}
              onChange={(e) => setStatusForm({ ...statusForm, notifyMerchant: e.target.checked })}
            />
            {tr("Send email notification to merchant", "إرسال إشعار بالبريد الإلكتروني للتاجر")}
          </label>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setStatusTarget(null)}
              className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold"
            >
              {tr("Cancel", "إلغاء")}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-[var(--color-status-amber-solid)] text-white font-semibold hover:bg-[var(--color-status-amber-solid)] disabled:opacity-50"
            >
              {tr("Confirm Status Update", "تأكيد تحديث الحالة")}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Soft Delete Confirmation Modal */}
      <AdminModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={tr("Confirm Soft Delete", "تأكيد الحذف الناعم")}
      >
        <p className="text-xs text-[var(--color-text-secondary)] mb-4">
          {tr(
            `Soft-deleting "${deleteTarget?.name}" will suspend its storefront and hide it from active listings while preserving all historical orders, payments, and inventory records.`,
            `الحذف الناعم لمتجر "${deleteTarget?.name}" سيوقفه ويخفيه من القوائم النشطة مع الحفاظ الكامل على الطلبات والمدفوعات والمخزون التاريخي.`,
          )}
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 text-xs font-semibold"
          >
            {tr("Cancel", "إلغاء")}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleDelete()}
            className="px-4 py-2 rounded-xl bg-[var(--color-status-red-solid)] text-white text-xs font-semibold hover:bg-[var(--color-status-red-solid)] disabled:opacity-50"
          >
            {tr("Soft Delete Store", "تأكيد الحذف")}
          </button>
        </div>
      </AdminModal>
    </div>
  );
}
