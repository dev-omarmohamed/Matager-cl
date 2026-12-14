"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Download, RefreshCw, Search, ShieldAlert, X } from "lucide-react";
import {
  adminApi,
  type AdminApprovalItem,
  type AuditLogItem,
} from "@/lib/admin-api";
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

export default function AdminSecurityPage() {
  const { tr, fmtMoney, fmtNum, fmtDate } = useAdminI18n();
  const [tab, setTab] = useState<"audit" | "security" | "approvals" | "impersonation">("audit");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditSearch, setAuditSearch] = useState("");
  const [security, setSecurity] = useState<Awaited<ReturnType<typeof adminApi.securityOverview>> | null>(null);
  const [approvals, setApprovals] = useState<AdminApprovalItem[]>([]);
  const [sessions, setSessions] = useState<Array<Record<string, unknown>>>([]);

  // Approval review modal
  const [reviewTarget, setReviewTarget] = useState<{
    approval: AdminApprovalItem;
    decision: "APPROVED" | "REJECTED";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [aud, sec, app, imp] = await Promise.all([
        adminApi.listAuditLogs({ search: auditSearch || undefined, limit: 50 }),
        adminApi.securityOverview(),
        adminApi.listApprovals(),
        adminApi.listImpersonationSessions(),
      ]);
      setAuditLogs(aud.items || []);
      setSecurity(sec);
      setApprovals(app || []);
      setSessions(imp || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to load security center", "فشل تحميل مركز الأمان"));
    } finally {
      setLoading(false);
    }
  }, [auditSearch, tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReviewApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      await adminApi.reviewApproval(reviewTarget.approval.id, {
        decision: reviewTarget.decision,
        reviewNote,
      });
      setReviewTarget(null);
      setReviewNote("");
      setNotice(tr("Dual-control approval decision recorded.", "تم تسجيل قرار الاعتماد المزدوج."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Approval review failed", "فشل تنفيذ القرار"));
    }
  };

  return (
    <div>
      <AdminPageHeader
        title={tr("Security Center, Audit Logs & Dual-Control Approvals", "مركز الأمان وسجل التدقيق والاعتمادات")}
        subtitle={tr(
          "Immutable administrative audit trail, anomaly alerts, dual-control approval queue, and active support impersonation sessions.",
          "سجل تدقيق إداري غير قابل للتعديل وتنبيهات أمنية وقائمة الاعتماد المزدوج وجلسات الدعم الفني.",
        )}
        actions={
          <>
            <button
              type="button"
              onClick={() => void adminApi.downloadCsv("/admin/audit-logs/export", "matager-audit-logs.csv")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] px-3.5 py-2 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> {tr("Export Audit CSV", "تصدير سجل التدقيق")}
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

      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { id: "audit", en: `Audit Logs (${auditLogs.length})`, ar: `سجل التدقيق (${auditLogs.length})` },
          { id: "security", en: "Security Monitoring", ar: "المراقبة الأمنية" },
          { id: "approvals", en: `Approvals (${approvals.filter((a) => a.status === "PENDING").length})`, ar: `الاعتمادات (${approvals.filter((a) => a.status === "PENDING").length})` },
          { id: "impersonation", en: `Support Sessions (${sessions.length})`, ar: `جلسات الدعم (${sessions.length})` },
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
      ) : tab === "audit" ? (
        <AdminCard
          title={tr("Immutable Administrative Audit Trail", "سجل التدقيق الإداري")}
          action={
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute start-3 top-2.5" />
              <input
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder={tr("Filter by action, actor, reason...", "تصفية حسب الإجراء أو المنفذ...")}
                className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/30 ps-8 pe-3 py-1.5 text-xs"
              />
            </div>
          }
        >
          {auditLogs.length === 0 ? (
            <AdminEmptyState title={tr("No audit records found", "لا توجد سجلات تدقيق")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[var(--color-border)] dark:border-white/10 text-[var(--color-text-muted)]">
                    <th className="py-3 pe-3 text-start">{tr("Timestamp", "الوقت")}</th>
                    <th className="py-3 px-3 text-start">{tr("Actor", "المنفذ")}</th>
                    <th className="py-3 px-3 text-start">{tr("Action", "الإجراء")}</th>
                    <th className="py-3 px-3 text-start">{tr("Entity", "الكيان")}</th>
                    <th className="py-3 px-3 text-start">{tr("Result", "النتيجة")}</th>
                    <th className="py-3 ps-3 text-start">{tr("Reason", "السبب")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)] dark:divide-white/5">
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 pe-3 text-[var(--color-text-muted)] whitespace-nowrap">{fmtDate(l.createdAt, true)}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold">{l.actorEmail || l.actorId}</div>
                        <div className="text-[10px] text-[var(--color-text-muted)]">{l.actorRole || "—"}</div>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-[11px]">{l.action}</td>
                      <td className="py-3 px-3">{l.entityType || "—"} {l.entityId ? `(${l.entityId.slice(0, 8)})` : ""}</td>
                      <td className="py-3 px-3"><StatusBadge status={l.result || "SUCCESS"} /></td>
                      <td className="py-3 ps-3 text-[var(--color-text-muted)] max-w-xs truncate">{l.reason || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      ) : tab === "security" && security ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <KpiTile label={tr("Audit Events", "أحداث التدقيق")} value={fmtNum(security.summary.totalAuditEvents)} />
            <KpiTile label={tr("Privilege Changes", "تغييرات الصلاحيات")} value={fmtNum(security.summary.permissionChangeEvents)} />
            <KpiTile label={tr("Denied / Failed", "محاولات مرفوضة")} value={fmtNum(security.summary.deniedOrFailedEvents)} tone={security.summary.deniedOrFailedEvents > 0 ? "danger" : "success"} />
            <KpiTile label={tr("Suspended Users", "مستخدمون موقوفون")} value={fmtNum(security.summary.suspendedUsersCount)} />
            <KpiTile label={tr("Failed Payments", "دفعات فاشلة")} value={fmtNum(security.summary.failedPaymentsCount)} tone={security.summary.failedPaymentsCount > 0 ? "warning" : "default"} />
          </div>
          <AdminCard title={tr("Security Alerts", "التنبيهات الأمنية")}>
            {security.alerts.length === 0 ? (
              <AdminEmptyState title={tr("No active security anomalies detected", "لم يتم رصد شذوذ أمني نشط")} />
            ) : (
              <div className="space-y-2 text-xs">
                {security.alerts.map((a) => (
                  <div key={a.id} className="flex items-center justify-between p-3 rounded-xl border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)]">
                    <div className="flex items-center gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-[var(--color-status-amber)] shrink-0" />
                      <div>
                        <div className="font-bold">{a.title}</div>
                        <div className="text-[var(--color-text-muted)]">{a.category} · {fmtNum(a.count)} events</div>
                      </div>
                    </div>
                    <StatusBadge status={a.severity} />
                  </div>
                ))}
              </div>
            )}
          </AdminCard>
        </div>
      ) : tab === "approvals" ? (
        <AdminCard title={tr("Dual-Control Approval Queue", "قائمة الاعتماد المزدوج للإجراءات الحساسة")}>
          {approvals.length === 0 ? (
            <AdminEmptyState title={tr("No approval requests in queue", "لا توجد طلبات اعتماد معلقة")} />
          ) : (
            <div className="space-y-3 text-xs">
              {approvals.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold">{a.actionType}</span>
                      <StatusBadge status={a.status} />
                      {a.amount ? <span className="font-bold text-[var(--color-primary-light)]">{fmtMoney(a.amount, a.currency || "EGP")}</span> : null}
                    </div>
                    <div className="text-[var(--color-text-secondary)]">{a.reason}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                      Requested by {a.requestedByName || a.requestedBy} · {fmtDate(a.createdAt, true)}
                    </div>
                  </div>
                  {a.status === "PENDING" ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTarget({ approval: a, decision: "APPROVED" });
                          setReviewNote("");
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-status-green-solid)] text-white font-semibold hover:bg-[var(--color-status-green-solid)]"
                      >
                        <Check className="w-3.5 h-3.5" /> {tr("Approve", "اعتماد")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTarget({ approval: a, decision: "REJECTED" });
                          setReviewNote("");
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--color-status-red-solid)] text-white font-semibold hover:bg-[var(--color-status-red-solid)]"
                      >
                        <X className="w-3.5 h-3.5" /> {tr("Reject", "رفض")}
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : (
        <AdminCard title={tr("Controlled Support Impersonation Sessions", "جلسات الدعم الفني الخاضعة للرقابة")}>
          {sessions.length === 0 ? (
            <AdminEmptyState title={tr("No impersonation sessions recorded", "لا توجد جلسات دعم مسجلة")} />
          ) : (
            <div className="space-y-2 text-xs">
              {sessions.map((s) => (
                <div key={String(s.id)} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{String(s.adminName)} → {String(s.targetStoreName)}</div>
                    <div className="text-[var(--color-text-muted)]">{String(s.reason)} · {String(s.mode)}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)]">
                      Started {fmtDate(String(s.startedAt), true)} · Expires {fmtDate(String(s.expiresAt), true)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={String(s.status)} />
                    {s.status === "ACTIVE" ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.revokeImpersonation(String(s.id));
                          setNotice(tr("Support session revoked immediately.", "تم إنهاء جلسة الدعم فوراً."));
                          await load();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[var(--color-status-red-solid)] text-white font-semibold"
                      >
                        {tr("Revoke", "إنهاء فوري")}
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      )}

      <AdminModal open={Boolean(reviewTarget)} onClose={() => setReviewTarget(null)} title={tr(`Confirm ${reviewTarget?.decision || ""}`, `تأكيد القرار`)}>
        <form onSubmit={handleReviewApproval} className="space-y-3 text-xs">
          <textarea
            required
            minLength={3}
            rows={3}
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            placeholder={tr("Document your review decision note...", "اكتب ملاحظة الاعتماد أو الرفض...")}
            className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReviewTarget(null)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold">{tr("Submit Decision", "تأكيد القرار")}</button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
