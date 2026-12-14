"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Plus, Send } from "lucide-react";
import { adminApi, type SupportTicketItem } from "@/lib/admin-api";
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

export default function AdminOperationsPage() {
  const { tr, fmtNum, fmtDate } = useAdminI18n();
  const [tab, setTab] = useState<"tickets" | "leads" | "notifications" | "success">("tickets");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicketItem | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyInternal, setReplyInternal] = useState(false);

  const [leads, setLeads] = useState<Array<Record<string, unknown>>>([]);
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [successBoard, setSuccessBoard] = useState<Awaited<ReturnType<typeof adminApi.merchantSuccess>> | null>(null);

  // Create ticket modal
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    requesterName: "",
    requesterEmail: "",
    category: "TECHNICAL",
    priority: "MEDIUM",
    subject: "",
    description: "",
  });

  // Broadcast notification modal
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [notifForm, setNotifForm] = useState({
    titleEn: "",
    titleAr: "",
    bodyEn: "",
    bodyAr: "",
    category: "PLATFORM_ANNOUNCEMENT",
    channels: ["IN_APP"] as string[],
    targetAll: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "tickets") {
        setTickets(await adminApi.listTickets());
      } else if (tab === "leads") {
        setLeads(await adminApi.listRequests());
      } else if (tab === "notifications") {
        setNotifications(await adminApi.listNotifications());
      } else {
        setSuccessBoard(await adminApi.merchantSuccess());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to load operations data", "فشل تحميل بيانات العمليات"));
    } finally {
      setLoading(false);
    }
  }, [tab, tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createTicket(ticketForm);
      setTicketModalOpen(false);
      setNotice(tr("Support ticket created.", "تم إنشاء تذكرة الدعم."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to create ticket", "تعذر إنشاء التذكرة"));
    }
  };

  const handleReplyTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    try {
      const updated = await adminApi.replyTicket(selectedTicket.id, {
        message: replyText,
        isInternal: replyInternal,
      });
      setSelectedTicket(updated);
      setReplyText("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to send reply", "تعذر إرسال الرد"));
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.sendNotification(notifForm);
      setNotifModalOpen(false);
      setNotice(tr("Bilingual platform broadcast dispatched.", "تم إرسال الإشعار الثنائي اللغة بنجاح."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to send notification", "تعذر إرسال الإشعار"));
    }
  };

  return (
    <div>
      <AdminPageHeader
        title={tr("Support Operations, Leads, Notifications & Merchant Success", "الدعم الفني وطلبات الانضمام والإشعارات ونجاح التجار")}
        subtitle={tr(
          "Centralized ticket handling with private internal notes, lead conversion workflow, targeted EN/AR broadcasts, and merchant health tracking.",
          "إدارة تذاكر الدعم والملاحظات الداخلية وطلبات الانضمام والإشعارات المستهدفة ومتابعة صحة التجار.",
        )}
        actions={
          <>
            <button
              type="button"
              onClick={() => setTicketModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary)] text-white px-3.5 py-2 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> {tr("New Ticket", "تذكرة جديدة")}
            </button>
            <button
              type="button"
              onClick={() => setNotifModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] px-3.5 py-2 text-xs font-semibold"
            >
              <Bell className="w-3.5 h-3.5" /> {tr("Send Broadcast", "إرسال إشعار")}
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
          { id: "tickets", en: "Support Tickets", ar: "تذاكر الدعم" },
          { id: "leads", en: "Enterprise & Wholesale Leads", ar: "طلبات الانضمام" },
          { id: "notifications", en: "Broadcast Notifications", ar: "الإشعارات والتنبيهات" },
          { id: "success", en: "Merchant Health & Onboarding", ar: "صحة التجار والتفعيل" },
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
      ) : tab === "tickets" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <AdminCard className="lg:col-span-1" title={tr(`Tickets (${tickets.length})`, `التذاكر (${tickets.length})`)}>
            {tickets.length === 0 ? (
              <AdminEmptyState title={tr("No support tickets yet", "لا توجد تذاكر دعم بعد")} />
            ) : (
              <div className="space-y-2 text-xs">
                {tickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTicket(t)}
                    className={`w-full text-start p-3 rounded-xl border transition ${
                      selectedTicket?.id === t.id
                        ? "border-[var(--color-primary-light)] bg-[var(--color-status-blue-bg)] dark:bg-[var(--color-primary)]"
                        : "border-[var(--color-border)] dark:border-white/10 hover:bg-[var(--color-canvas)] dark:hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono font-bold text-[11px]">{t.ticketNumber}</span>
                      <StatusBadge status={t.priority} />
                    </div>
                    <div className="font-semibold truncate">{t.subject}</div>
                    <div className="flex items-center justify-between mt-1 text-[11px] text-[var(--color-text-muted)]">
                      <span>{t.requesterName}</span>
                      <StatusBadge status={t.status} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </AdminCard>

          <AdminCard className="lg:col-span-2" title={selectedTicket ? `${selectedTicket.ticketNumber} — ${selectedTicket.subject}` : tr("Select a Ticket", "اختر تذكرة")}>
            {!selectedTicket ? (
              <AdminEmptyState title={tr("Choose a support ticket to view conversation and reply", "اختر تذكرة لعرض المحادثة والرد")} />
            ) : (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)] dark:border-white/10">
                  <div>
                    <div className="font-semibold">{selectedTicket.requesterName} ({selectedTicket.requesterEmail})</div>
                    <div className="text-[var(--color-text-muted)]">{selectedTicket.category} · {fmtDate(selectedTicket.createdAt, true)}</div>
                  </div>
                  <select
                    value={selectedTicket.status}
                    onChange={async (e) => {
                      const updated = await adminApi.updateTicket(selectedTicket.id, { status: e.target.value });
                      setSelectedTicket(updated);
                      await load();
                    }}
                    className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-2.5 py-1.5 font-semibold"
                  >
                    {["OPEN", "ASSIGNED", "IN_PROGRESS", "WAITING_MERCHANT", "ESCALATED", "RESOLVED", "CLOSED"].map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>

                <div className="p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">{selectedTicket.description}</div>

                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {(selectedTicket.replies || []).map((r) => (
                    <div
                      key={r.id}
                      className={`p-3 rounded-xl border ${
                        r.isInternal
                          ? "border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)]"
                          : "border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-white/5"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold">{r.authorName} {r.isInternal ? `(${tr("Internal Note", "ملاحظة داخلية")})` : ""}</span>
                        <span className="text-[10px] text-[var(--color-text-muted)]">{fmtDate(r.createdAt, true)}</span>
                      </div>
                      <p>{r.message}</p>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleReplyTicket} className="space-y-2 pt-2 border-t border-[var(--color-border)] dark:border-white/10">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={tr("Write a reply or private internal note...", "اكتب رداً أو ملاحظة داخلية...")}
                    className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2"
                  />
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 font-semibold text-[var(--color-status-amber)]">
                      <input type="checkbox" checked={replyInternal} onChange={(e) => setReplyInternal(e.target.checked)} />
                      {tr("Internal Note (hidden from merchant)", "ملاحظة داخلية (مخفية عن التاجر)")}
                    </label>
                    <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">
                      <Send className="w-3.5 h-3.5" /> {tr("Send", "إرسال")}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </AdminCard>
        </div>
      ) : tab === "leads" ? (
        <AdminCard title={tr("Enterprise Store-Owner & Wholesaler Lead Requests", "طلبات انضمام الشركات والموردين")}>
          {leads.length === 0 ? (
            <AdminEmptyState title={tr("No lead requests received", "لا توجد طلبات انضمام")} />
          ) : (
            <div className="space-y-2 text-xs">
              {leads.map((l) => (
                <div key={String(l.id)} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{String(l.name || l.businessName || l.companyName || l.id)}</div>
                    <div className="text-[var(--color-text-muted)]">{String(l.email || "—")} · {String(l.phone || "—")} · {String(l.type || "LEAD")}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={String(l.status || "PENDING")} />
                    <select
                      value={String(l.status || "PENDING")}
                      onChange={async (e) => {
                        await adminApi.updateLeadRequest(String(l.id), { status: e.target.value });
                        await load();
                      }}
                      className="rounded-lg border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-black/40 px-2 py-1 font-semibold"
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="CONTACTED">CONTACTED</option>
                      <option value="APPROVED">APPROVED</option>
                      <option value="REJECTED">REJECTED</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : tab === "notifications" ? (
        <AdminCard title={tr("Sent Platform Broadcasts", "سجل الإشعارات المرسلة")}>
          {notifications.length === 0 ? (
            <AdminEmptyState title={tr("No broadcasts sent yet", "لم يتم إرسال إشعارات بعد")} />
          ) : (
            <div className="space-y-2 text-xs">
              {notifications.map((n) => (
                <div key={String(n.id)} className="flex items-center justify-between p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <div className="font-bold">{tr(String(n.titleEn), String(n.titleAr || n.titleEn))}</div>
                    <div className="text-[var(--color-text-muted)]">{String(n.category)} · {String(n.deliveredCount ?? 0)}/{String(n.recipientCount ?? 0)} {tr("delivered", "تم التسليم")}</div>
                  </div>
                  <StatusBadge status={String(n.status || "SENT")} />
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : successBoard ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <KpiTile label={tr("Healthy", "صحي")} value={fmtNum(successBoard.summary.healthy)} tone="success" />
            <KpiTile label={tr("Needs Attention", "يحتاج متابعة")} value={fmtNum(successBoard.summary.needsAttention)} tone="warning" />
            <KpiTile label={tr("At Risk", "معرض للخطر")} value={fmtNum(successBoard.summary.atRisk)} tone="danger" />
            <KpiTile label={tr("Inactive", "غير نشط")} value={fmtNum(successBoard.summary.inactive)} />
            <KpiTile label={tr("Payment Issue", "مشكلة دفع")} value={fmtNum(successBoard.summary.paymentIssue)} tone="danger" />
            <KpiTile label={tr("Avg Onboarding", "متوسط التفعيل")} value={`${successBoard.summary.averageOnboardingPercent}%`} tone="info" />
          </div>
          <AdminCard title={tr("Merchant Health & Onboarding Leaderboard", "متابعة صحة التجار والتفعيل")}>
            <div className="space-y-2 text-xs">
              {successBoard.merchants.map((m) => (
                <div key={m.storeId} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[var(--color-canvas)] dark:bg-white/5">
                  <div>
                    <Link href={`/admin/merchants/${m.storeId}`} className="font-bold hover:text-[var(--color-primary-light)]">
                      {m.storeName}
                    </Link>
                    <div className="text-[11px] text-[var(--color-text-muted)]">
                      {tr("Onboarding", "التفعيل")}: {m.onboardingPercent}% ({m.onboardingCompleted}/{m.onboardingTotal}) · {m.productsCount} {tr("products", "منتج")} · {m.ordersCount} {tr("orders", "طلب")}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{m.healthScore}/100</span>
                    <StatusBadge status={m.healthStatus} />
                  </div>
                </div>
              ))}
            </div>
          </AdminCard>
        </div>
      ) : null}

      {/* Create Ticket Modal */}
      <AdminModal open={ticketModalOpen} onClose={() => setTicketModalOpen(false)} title={tr("Create Support Ticket", "إنشاء تذكرة دعم")}>
        <form onSubmit={handleCreateTicket} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder={tr("Requester Name", "اسم صاحب الطلب")} value={ticketForm.requesterName} onChange={(e) => setTicketForm({ ...ticketForm, requesterName: e.target.value })} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            <input required type="email" placeholder={tr("Requester Email", "البريد الإلكتروني")} value={ticketForm.requesterEmail} onChange={(e) => setTicketForm({ ...ticketForm, requesterEmail: e.target.value })} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            <select value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
              <option value="PAYMENT">PAYMENT</option>
              <option value="SUBSCRIPTION">SUBSCRIPTION</option>
              <option value="POS">POS</option>
              <option value="STOREFRONT">STOREFRONT</option>
              <option value="MARKETPLACE">MARKETPLACE</option>
              <option value="TECHNICAL">TECHNICAL</option>
            </select>
            <select value={ticketForm.priority} onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
          </div>
          <input required placeholder={tr("Subject", "الموضوع")} value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          <textarea required rows={3} placeholder={tr("Description", "التفاصيل")} value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTicketModalOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold">{tr("Create Ticket", "إنشاء التذكرة")}</button>
          </div>
        </form>
      </AdminModal>

      {/* Send Notification Modal */}
      <AdminModal open={notifModalOpen} onClose={() => setNotifModalOpen(false)} title={tr("Send Bilingual Platform Broadcast", "إرسال إشعار عام ثنائي اللغة")}>
        <form onSubmit={handleSendBroadcast} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder={tr("Title (EN)", "العنوان (إنجليزي)")} value={notifForm.titleEn} onChange={(e) => setNotifForm({ ...notifForm, titleEn: e.target.value })} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            <input required placeholder={tr("Title (AR)", "العنوان (عربي)")} value={notifForm.titleAr} onChange={(e) => setNotifForm({ ...notifForm, titleAr: e.target.value })} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <textarea required rows={2} placeholder={tr("Message Body (EN)", "النص (إنجليزي)")} value={notifForm.bodyEn} onChange={(e) => setNotifForm({ ...notifForm, bodyEn: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          <textarea required rows={2} placeholder={tr("Message Body (AR)", "النص (عربي)")} value={notifForm.bodyAr} onChange={(e) => setNotifForm({ ...notifForm, bodyAr: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNotifModalOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold">{tr("Dispatch Broadcast", "إرسال الإشعار")}</button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
