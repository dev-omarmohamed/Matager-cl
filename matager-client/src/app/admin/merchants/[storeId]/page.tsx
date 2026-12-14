"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  KeyRound,
  Percent,
  Save,
} from "lucide-react";
import { adminApi, type Merchant360Profile } from "@/lib/admin-api";
import { useAdminI18n } from "@/lib/admin-i18n";
import {
  AdminCard,
  AdminErrorBanner,
  AdminLoadingState,
  AdminModal,
  AdminPageHeader,
  KpiTile,
  StatusBadge,
} from "@/components/admin/AdminUi";

export default function AdminMerchantDetailPage() {
  const params = useParams<{ storeId: string }>();
  const storeId = params?.storeId || "";
  const { tr, fmtMoney, fmtNum, fmtDate } = useAdminI18n();

  const [profile, setProfile] = useState<Merchant360Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"overview" | "business" | "finance" | "support" | "audit">("overview");

  // Commission edit
  const [commissionRate, setCommissionRate] = useState("5");
  const [commissionReason, setCommissionReason] = useState("");
  const [savingCommission, setSavingCommission] = useState(false);

  // Impersonation modal
  const [impOpen, setImpOpen] = useState(false);
  const [impReason, setImpReason] = useState("");
  const [impMode, setImpMode] = useState<"READ_ONLY" | "ELEVATED">("READ_ONLY");
  const [impSubmitting, setImpSubmitting] = useState(false);

  // Internal Note
  const [noteCategory, setNoteCategory] = useState("GENERAL");
  const [noteContent, setNoteContent] = useState("");

  const load = useCallback(async () => {
    if (!storeId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getMerchantProfile(storeId);
      setProfile(res);
      setCommissionRate(String(res.store.commissionRate ?? 5));
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to load merchant profile", "فشل تحميل ملف التاجر"));
    } finally {
      setLoading(false);
    }
  }, [storeId, tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCommission(true);
    setError(null);
    try {
      await adminApi.updateStoreCommission(storeId, Number(commissionRate), commissionReason || undefined);
      setCommissionReason("");
      setNotice(tr("Platform commission rate updated and audited.", "تم تحديث نسبة العمولة وتسجيلها في التدقيق."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to update commission", "تعذر تحديث العمولة"));
    } finally {
      setSavingCommission(false);
    }
  };

  const handleStartImpersonation = async (e: React.FormEvent) => {
    e.preventDefault();
    setImpSubmitting(true);
    setError(null);
    try {
      const res = await adminApi.startImpersonation(storeId, {
        reason: impReason,
        mode: impMode,
        durationMinutes: 30,
      });
      setImpOpen(false);
      setImpReason("");
      setNotice(tr("Audited support session started.", "تم بدء جلسة الدعم الموثّقة."));
      window.open(res.launchUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to start support session", "تعذر بدء جلسة الدعم"));
    } finally {
      setImpSubmitting(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    try {
      await adminApi.addMerchantNote(storeId, { category: noteCategory, content: noteContent });
      setNoteContent("");
      setNotice(tr("Internal note added.", "تمت إضافة الملاحظة الداخلية."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to add note", "تعذر إضافة الملاحظة"));
    }
  };

  if (loading && !profile) return <AdminLoadingState />;
  if (!profile) return <AdminErrorBanner message={error || tr("Merchant not found", "التاجر غير موجود")} />;

  return (
    <div>
      <div className="mb-4">
        <Link
          href="/admin/merchants"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-primary-light)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {tr("Back to Merchants", "العودة لقائمة التجار")}
        </Link>
      </div>

      <AdminPageHeader
        title={profile.store.name}
        subtitle={`${profile.store.subdomain || profile.store.id} · ${profile.store.email || "—"} · ${profile.store.city || "Cairo"}, ${profile.store.country || "Egypt"}`}
        actions={
          <>
            <StatusBadge status={profile.store.status} />
            <StatusBadge status={profile.health.status} />
            <button
              type="button"
              onClick={() => setImpOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary)] text-white px-3.5 py-2 text-xs font-semibold"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {tr("Start Support Session", "بدء جلسة دعم")}
            </button>
            <Link
              href={`/storefront?storeId=${encodeURIComponent(profile.store.id)}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] dark:border-white/10 px-3 py-2 text-xs font-semibold hover:bg-[var(--color-surface-hover)] dark:hover:bg-white/10"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {tr("Storefront", "المتجر")}
            </Link>
          </>
        }
      />

      {notice ? (
        <div className="mb-4 rounded-xl border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-4 py-3 text-xs font-semibold text-[var(--color-status-green)]">
          {notice}
        </div>
      ) : null}
      {error ? <AdminErrorBanner message={error} onRetry={() => void load()} /> : null}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <KpiTile label={tr("Health Score", "مؤشر الصحة")} value={`${profile.health.score}/100`} tone={profile.health.score >= 75 ? "success" : "warning"} />
        <KpiTile label={tr("Onboarding", "التفعيل")} value={`${profile.health.onboarding.percent}%`} />
        <KpiTile label={tr("Products", "المنتجات")} value={fmtNum(profile.counts.products)} />
        <KpiTile label={tr("Orders", "الطلبات")} value={fmtNum(profile.counts.orders)} />
        <KpiTile label={tr("POS Nodes", "نقاط البيع")} value={fmtNum(profile.counts.posTerminals)} />
        <KpiTile label={tr("Open Tickets", "تذاكر مفتوحة")} value={fmtNum(profile.counts.openTickets)} tone={profile.counts.openTickets > 0 ? "warning" : "default"} />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border)] dark:border-white/10 pb-3 mb-6">
        {[
          { id: "overview", en: "Overview & Onboarding", ar: "نظرة عامة والتفعيل" },
          { id: "business", en: "POS, Team & Activity", ar: "نقاط البيع والفريق" },
          { id: "finance", en: "Subscription, Payments & Commission", ar: "الاشتراك والمدفوعات والعمولة" },
          { id: "support", en: "Support & Internal Notes", ar: "الدعم والملاحظات" },
          { id: "audit", en: "Audit History", ar: "سجل التدقيق" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              tab === t.id
                ? "bg-[var(--color-primary)] text-white"
                : "bg-white dark:bg-[var(--color-surface)] border border-[var(--color-border)] dark:border-white/10 text-[var(--color-text-secondary)]"
            }`}
          >
            {tr(t.en, t.ar)}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <AdminCard title={tr("Owner & Business Information", "بيانات المالك والنشاط")}>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-[var(--color-text-muted)]">{tr("Owner Name", "اسم المالك")}</dt>
                <dd className="font-semibold mt-0.5">{profile.owner?.name || "—"}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-text-muted)]">{tr("Owner Email", "البريد")}</dt>
                <dd className="font-semibold mt-0.5">{profile.owner?.email || profile.store.email || "—"}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-text-muted)]">{tr("Phone", "الهاتف")}</dt>
                <dd className="font-semibold mt-0.5">{profile.owner?.phone || profile.store.phone || "—"}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-text-muted)]">{tr("Plan", "الباقة")}</dt>
                <dd className="font-semibold mt-0.5 uppercase">{profile.store.planCode || "tier_1"}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-text-muted)]">{tr("Commercial Register", "السجل التجاري")}</dt>
                <dd className="font-semibold mt-0.5">{profile.store.commercialRegister || "—"}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-text-muted)]">{tr("Tax ID", "البطاقة الضريبية")}</dt>
                <dd className="font-semibold mt-0.5">{profile.store.taxId || "—"}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-text-muted)]">{tr("Custom Domain", "النطاق المخصص")}</dt>
                <dd className="font-semibold mt-0.5">{profile.store.customDomain || "—"}</dd>
              </div>
              <div>
                <dt className="text-[var(--color-text-muted)]">{tr("Registered", "تاريخ التسجيل")}</dt>
                <dd className="font-semibold mt-0.5">{fmtDate(profile.store.createdAt, true)}</dd>
              </div>
            </dl>
          </AdminCard>

          <AdminCard title={tr("Onboarding Milestones & Health Signals", "مراحل التفعيل ومؤشرات الصحة")}>
            <div className="space-y-2 mb-4">
              {profile.health.onboarding.milestones.map((m) => (
                <div key={m.key} className="flex items-center gap-2 text-xs">
                  {m.completed ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--color-status-green)] shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-[var(--color-text-dim)] dark:text-[var(--color-text-secondary)] shrink-0" />
                  )}
                  <span className={m.completed ? "font-semibold" : "text-[var(--color-text-muted)]"}>
                    {m.key.replace(/_/g, " ")}
                  </span>
                </div>
              ))}
            </div>
            {profile.health.reasons.length > 0 ? (
              <div className="rounded-xl bg-[var(--color-status-amber-bg)] border border-[var(--color-status-amber-border)] p-3 text-xs text-[var(--color-status-amber)]">
                <div className="font-bold mb-1">{tr("Attention Signals", "تنبيهات المتابعة")}</div>
                <ul className="list-disc ps-4 space-y-0.5">
                  {profile.health.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </AdminCard>
        </div>
      ) : null}

      {tab === "business" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <AdminCard title={tr(`POS Terminals (${profile.posTerminals.length})`, `نقاط البيع (${profile.posTerminals.length})`)}>
            <div className="space-y-2 text-xs">
              {profile.posTerminals.map((t) => (
                <div key={String(t.id)} className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-semibold">{String(t.name || t.id)}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)]">{String(t.branchName || "—")}</div>
                  </div>
                  <StatusBadge status={String(t.status || "ACTIVE")} />
                </div>
              ))}
            </div>
          </AdminCard>

          <AdminCard title={tr(`Merchant Team (${profile.employees.length})`, `فريق العمل (${profile.employees.length})`)}>
            <div className="space-y-2 text-xs">
              {profile.employees.map((e) => (
                <div key={String(e.id)} className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-semibold">{String(e.name || e.email || e.id)}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)]">{String(e.role || "STAFF")}</div>
                  </div>
                  <StatusBadge status={String(e.status || "ACTIVE")} />
                </div>
              ))}
            </div>
          </AdminCard>
        </div>
      ) : null}

      {tab === "finance" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <AdminCard title={tr("Platform Commission Rate", "نسبة عمولة المنصة")}>
            <form onSubmit={handleSaveCommission} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">{tr("Commission Rate (%)", "نسبة العمولة (%)")}</label>
                <div className="relative">
                  <Percent className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute start-3 top-2.5" />
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={50}
                    value={commissionRate}
                    onChange={(e) => setCommissionRate(e.target.value)}
                    className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 ps-8 pe-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">{tr("Audit Reason", "سبب التعديل")}</label>
                <input
                  value={commissionReason}
                  onChange={(e) => setCommissionReason(e.target.value)}
                  placeholder={tr("Contractual adjustment...", "تعديل تعاقدي...")}
                  className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
                />
              </div>
              <button
                type="submit"
                disabled={savingCommission}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary)] text-white py-2 font-semibold disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {tr("Save Commission Rate", "حفظ نسبة العمولة")}
              </button>
            </form>
          </AdminCard>

          <AdminCard className="lg:col-span-2" title={tr("Recent Payments", "أحدث المدفوعات")}>
            <div className="space-y-2 text-xs">
              {profile.recentPayments.slice(0, 10).map((p) => (
                <div key={String(p.id)} className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-semibold">{String(p.orderNumber || p.id)}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)]">
                      {String(p.provider || "KASHIER")} · {fmtDate(String(p.createdAt || ""), true)}
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="font-bold">{fmtMoney(Number(p.amount || 0), String(p.currency || "EGP"))}</div>
                    <StatusBadge status={String(p.status)} />
                  </div>
                </div>
              ))}
            </div>
          </AdminCard>
        </div>
      ) : null}

      {tab === "support" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <AdminCard title={tr("Internal Administrative Notes", "الملاحظات الإدارية الداخلية")}>
            <form onSubmit={handleAddNote} className="space-y-2.5 mb-4 text-xs">
              <div className="flex gap-2">
                <select
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value)}
                  className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-2.5 py-2"
                >
                  <option value="GENERAL">GENERAL</option>
                  <option value="SUCCESS_FOLLOWUP">SUCCESS_FOLLOWUP</option>
                  <option value="RISK">RISK</option>
                  <option value="FINANCE">FINANCE</option>
                  <option value="SUPPORT">SUPPORT</option>
                </select>
                <input
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder={tr("Add a private note for Matager team...", "أضف ملاحظة داخلية لفريق متاجر...")}
                  className="flex-1 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]"
                >
                  {tr("Add", "إضافة")}
                </button>
              </div>
            </form>
            <div className="space-y-2 text-xs">
              {profile.notes.map((n) => (
                <div key={n.id} className="p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold">{n.authorName}</span>
                    <StatusBadge status={n.category} />
                  </div>
                  <p className="text-[var(--color-text-secondary)]">{n.content}</p>
                  <div className="text-[10px] text-[var(--color-text-muted)] mt-1">{fmtDate(n.createdAt, true)}</div>
                </div>
              ))}
            </div>
          </AdminCard>

          <AdminCard title={tr(`Support Tickets (${profile.supportTickets.length})`, `تذاكر الدعم (${profile.supportTickets.length})`)}>
            <div className="space-y-2 text-xs">
              {profile.supportTickets.map((t) => (
                <div key={String(t.id)} className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-semibold">{String(t.ticketNumber)} — {String(t.subject)}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)]">{fmtDate(String(t.createdAt || ""), true)}</div>
                  </div>
                  <StatusBadge status={String(t.status)} />
                </div>
              ))}
            </div>
          </AdminCard>
        </div>
      ) : null}

      {tab === "audit" ? (
        <AdminCard title={tr("Store Audit History", "سجل تدقيق المتجر")}>
          <div className="space-y-2 text-xs">
            {profile.auditHistory.map((a) => (
              <div key={String(a.id)} className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                <div>
                  <div className="font-bold">{String(a.action)}</div>
                  <div className="text-[11px] text-[var(--color-text-muted)]">
                    {String(a.actorEmail || a.actorId)} {a.reason ? `· ${String(a.reason)}` : ""}
                  </div>
                </div>
                <span className="text-[11px] text-[var(--color-text-muted)]">{fmtDate(String(a.createdAt || ""), true)}</span>
              </div>
            ))}
          </div>
        </AdminCard>
      ) : null}

      {/* Controlled Support Impersonation Modal */}
      <AdminModal
        open={impOpen}
        onClose={() => setImpOpen(false)}
        title={tr("Start Controlled Support Session", "بدء جلسة دعم فني خاضعة للرقابة")}
      >
        <form onSubmit={handleStartImpersonation} className="space-y-3 text-xs">
          <div className="rounded-xl bg-[var(--color-status-amber-bg)] border border-[var(--color-status-amber-border)] p-3 text-[var(--color-status-amber)]">
            {tr(
              "All actions during this 30-minute session are logged in the immutable audit trail. Merchant credentials are never exposed.",
              "جميع الإجراءات خلال هذه الجلسة (30 دقيقة) مسجلة في سجل التدقيق ولا يتم كشف بيانات دخول التاجر.",
            )}
          </div>
          <div>
            <label className="block font-semibold mb-1">{tr("Access Mode", "وضع الوصول")}</label>
            <select
              value={impMode}
              onChange={(e) => setImpMode(e.target.value as "READ_ONLY" | "ELEVATED")}
              className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
            >
              <option value="READ_ONLY">{tr("Read-Only Investigation (Recommended)", "وضع القراءة فقط (موصى به)")}</option>
              <option value="ELEVATED">{tr("Elevated Support (Super Admin only)", "صلاحية دعم مرتفعة (للمدير الأعلى فقط)")}</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">{tr("Documented Reason", "السبب الموثّق")} *</label>
            <textarea
              required
              minLength={5}
              rows={2}
              value={impReason}
              onChange={(e) => setImpReason(e.target.value)}
              placeholder={tr("Ticket #TKT-... investigating storefront domain setup", "تذكرة دعم رقم ... لفحص إعدادات المتجر")}
              className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setImpOpen(false)}
              className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold"
            >
              {tr("Cancel", "إلغاء")}
            </button>
            <button
              type="submit"
              disabled={impSubmitting}
              className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)] disabled:opacity-50"
            >
              {tr("Launch Audited Session", "بدء الجلسة الموثّقة")}
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
