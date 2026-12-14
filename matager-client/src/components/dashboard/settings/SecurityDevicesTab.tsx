"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useAuth, type ActiveDeviceSession } from "@/context/AuthContext";
import { useDash } from "@/lib/useDash";
import { btnGhost, btnPrimary, focusRing, inputCls } from "../ui/styles";

interface SessionsListResponse {
  sessions: ActiveDeviceSession[];
  rememberedCount: number;
  temporaryCount: number;
}

function deviceIcon(deviceType: string, surface: string): string {
  if (surface === "cashier") return "bi-pc-display";
  const t = deviceType.toLowerCase();
  if (t === "mobile") return "bi-phone";
  if (t === "tablet") return "bi-tablet";
  if (t === "desktop") return "bi-laptop";
  return "bi-hdd-network";
}

function surfaceLabel(surface: string, tr: (en: string, ar: string) => string): string {
  switch (surface) {
    case "cashier":
      return tr("POS Cashier", "نقطة البيع");
    case "wholesaler":
      return tr("Wholesaler", "تاجر الجملة");
    case "admin":
      return tr("Super Admin", "الإدارة العليا");
    case "storefront":
      return tr("Storefront", "المتجر الإلكتروني");
    default:
      return tr("Dashboard", "لوحة التحكم");
  }
}

function formatDateTime(iso: string | undefined, locale: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 16).replace("T", " ");
  }
}

function formatRemaining(expiresAt: string, tr: (en: string, ar: string) => string): string {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return tr("Expiring soon", "تنتهي قريباً");
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours >= 24) {
    const days = Math.ceil(hours / 24);
    return tr(`${days}d left`, `متبقي ${days} يوم`);
  }
  const mins = Math.max(1, Math.ceil(diffMs / 60_000));
  if (hours >= 1) {
    return tr(`${hours}h left`, `متبقي ${hours} ساعة`);
  }
  return tr(`${mins}m left`, `متبقي ${mins} دقيقة`);
}

export const SecurityDevicesTab: React.FC = () => {
  const { tr, locale } = useDash();
  const { revokeAllSessions, revokeOtherSessions } = useAuth();

  const [sessions, setSessions] = useState<ActiveDeviceSession[]>([]);
  const [rememberedCount, setRememberedCount] = useState(0);
  const [temporaryCount, setTemporaryCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState<"others" | "all" | null>(null);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<SessionsListResponse>("/auth/sessions");
      setSessions(Array.isArray(res.sessions) ? res.sessions : []);
      setRememberedCount(Number(res.rememberedCount || 0));
      setTemporaryCount(Number(res.temporaryCount || 0));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : tr("Failed to load active sessions.", "تعذر تحميل الجلسات النشطة.");
      setFeedback({ type: "err", text: msg });
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleToggleRemember = async (session: ActiveDeviceSession) => {
    setBusyId(session.familyId);
    setFeedback(null);
    try {
      const nextRemember = !session.rememberDevice;
      await apiClient.patch<ActiveDeviceSession>(
        `/auth/sessions/${encodeURIComponent(session.familyId)}`,
        { rememberDevice: nextRemember },
      );
      setFeedback({
        type: "ok",
        text: nextRemember
          ? tr("Device is now remembered for 30 days.", "تم تفعيل تذكر هذا الجهاز لمدة 30 يوماً.")
          : tr("Device switched to a temporary 12-hour session.", "تم تحويل الجهاز إلى جلسة مؤقتة لمدة 12 ساعة."),
      });
      await loadSessions();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : tr("Could not update device trust.", "تعذر تحديث إعداد الثقة للجهاز."),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveLabel = async (familyId: string) => {
    setBusyId(familyId);
    setFeedback(null);
    try {
      await apiClient.patch<ActiveDeviceSession>(
        `/auth/sessions/${encodeURIComponent(familyId)}`,
        { deviceLabel: labelDraft.trim() },
      );
      setEditingId(null);
      setLabelDraft("");
      setFeedback({
        type: "ok",
        text: tr("Device label updated.", "تم تحديث اسم الجهاز."),
      });
      await loadSessions();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : tr("Could not rename device.", "تعذر تعديل اسم الجهاز."),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeOne = async (session: ActiveDeviceSession) => {
    setBusyId(session.familyId);
    setFeedback(null);
    try {
      const res = await apiClient.delete<{ revoked: true; wasCurrent: boolean }>(
        `/auth/sessions/${encodeURIComponent(session.familyId)}`,
      );
      if (res?.wasCurrent) {
        window.location.href = "/landing";
        return;
      }
      setFeedback({
        type: "ok",
        text: tr("Device signed out successfully.", "تم تسجيل الخروج من الجهاز بنجاح."),
      });
      await loadSessions();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : tr("Could not revoke device session.", "تعذر إنهاء جلسة الجهاز."),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeOthers = async () => {
    setBulkBusy("others");
    setFeedback(null);
    try {
      const res = await revokeOtherSessions();
      setFeedback({
        type: "ok",
        text: tr(
          `Signed out ${res.revokedCount} other session(s). Your current device remains active.`,
          `تم تسجيل الخروج من ${res.revokedCount} جلسة أخرى مع إبقاء هذا الجهاز نشطاً.`,
        ),
      });
      await loadSessions();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : tr("Failed to revoke other sessions.", "تعذر إنهاء الجلسات الأخرى."),
      });
    } finally {
      setBulkBusy(null);
    }
  };

  const handleRevokeAll = async () => {
    setBulkBusy("all");
    setFeedback(null);
    try {
      await revokeAllSessions();
      window.location.href = "/landing";
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : tr("Failed to sign out everywhere.", "تعذر تسجيل الخروج من جميع الأجهزة."),
      });
      setBulkBusy(null);
      setConfirmRevokeAll(false);
    }
  };

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Feedback banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 border ${
            feedback.type === "ok"
              ? "bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)] text-[var(--color-status-green)]"
              : "bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)] text-[var(--color-status-red)]"
          }`}
        >
          <span className="flex items-center gap-2">
            <i className={`bi ${feedback.type === "ok" ? "bi-check-circle-fill" : "bi-exclamation-triangle-fill"}`} aria-hidden="true" />
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100"
            aria-label={tr("Dismiss", "إغلاق")}
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Summary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
            <span>{tr("Active Devices", "الأجهزة النشطة")}</span>
            <i className="bi bi-shield-check text-[var(--color-primary-light)]" aria-hidden="true" />
          </div>
          <p className="text-2xl font-bold text-[var(--color-text-primary)] mt-1">{sessions.length}</p>
          <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
            {tr("Across Dashboard, POS & Web", "عبر لوحة التحكم ونقاط البيع والويب")}
          </p>
        </div>

        <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
            <span>{tr("Remembered (30 Days)", "الأجهزة الموثوقة (30 يوماً)")}</span>
            <i className="bi bi-patch-check text-[var(--color-status-green)]" aria-hidden="true" />
          </div>
          <p className="text-2xl font-bold text-[var(--color-status-green)] mt-1">{rememberedCount}</p>
          <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
            {tr("Persistent HttpOnly refresh cookie", "جلسة مستمرة حتى 30 يوماً")}
          </p>
        </div>

        <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
            <span>{tr("Temporary Sessions (12h)", "الجلسات المؤقتة (12 ساعة)")}</span>
            <i className="bi bi-clock-history text-[var(--color-status-amber)]" aria-hidden="true" />
          </div>
          <p className="text-2xl font-bold text-[var(--color-status-amber)] mt-1">{temporaryCount}</p>
          <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
            {tr("Cleared when browser closes", "تنتهي تلقائياً عند إغلاق المتصفح")}
          </p>
        </div>
      </div>

      {/* Main Devices Panel */}
      <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[var(--color-text-primary)]">
              {tr("Trusted Devices & Active Sessions", "الأجهزة الموثوقة والجلسات النشطة")}
            </h3>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {tr(
                "Review browsers and POS terminals signed into your account. Label dedicated registers or revoke unfamiliar devices immediately.",
                "راجع المتصفحات ونقاط البيع المسجلة بحسابك. يمكنك تسمية الأجهزة المخصصة أو تسجيل الخروج عن بُعد من أي جهاز غير معروف.",
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadSessions()}
              disabled={loading}
              className={btnGhost}
            >
              <i className={`bi bi-arrow-clockwise ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>{tr("Refresh", "تحديث")}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRevokeOthers()}
              disabled={bulkBusy !== null || otherSessionsCount === 0}
              className={`${btnGhost} disabled:opacity-45`}
            >
              <i className="bi bi-shield-minus text-[var(--color-status-amber)]" aria-hidden="true" />
              <span>
                {bulkBusy === "others"
                  ? tr("Signing out...", "جاري الإنهاء...")
                  : tr(`Sign Out Others (${otherSessionsCount})`, `إخراج الأجهزة الأخرى (${otherSessionsCount})`)}
              </span>
            </button>

            {!confirmRevokeAll ? (
              <button
                type="button"
                onClick={() => setConfirmRevokeAll(true)}
                disabled={bulkBusy !== null || sessions.length === 0}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] text-[var(--color-status-red)] hover:brightness-110 transition-all disabled:opacity-45 ${focusRing}`}
              >
                <i className="bi bi-power me-1.5" aria-hidden="true" />
                {tr("Sign Out Everywhere", "خروج من كل الأجهزة")}
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleRevokeAll()}
                  disabled={bulkBusy === "all"}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-[var(--color-status-red)] text-white hover:brightness-110 transition-all"
                >
                  {bulkBusy === "all"
                    ? tr("Revoking...", "جاري الخروج...")
                    : tr("Confirm Sign Out All", "تأكيد الخروج الكامل")}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRevokeAll(false)}
                  className={btnGhost}
                >
                  {tr("Cancel", "إلغاء")}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Devices list */}
        {loading && sessions.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--color-text-muted)]">
            <i className="bi bi-arrow-repeat animate-spin text-lg block mb-2 text-[var(--color-primary-light)]" aria-hidden="true" />
            {tr("Loading active sessions...", "جاري تحميل الأجهزة النشطة...")}
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--color-text-muted)] border border-dashed border-[var(--color-border)] rounded-xl">
            {tr("No active refresh sessions found for this account.", "لا توجد جلسات نشطة مسجلة لهذا الحساب.")}
          </div>
        ) : (
          <div className="space-y-2.5">
            {sessions.map((s) => {
              const isBusy = busyId === s.familyId;
              const isEditing = editingId === s.familyId;
              return (
                <div
                  key={s.familyId}
                  className={`rounded-xl border p-3.5 sm:p-4 transition-colors ${
                    s.isCurrent
                      ? "border-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] bg-[color-mix(in_srgb,var(--color-status-blue-bg)_35%,transparent)]"
                      : "border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-surface-elevated)_50%,transparent)]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span
                        className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center border ${
                          s.isCurrent
                            ? "bg-[color-mix(in_srgb,var(--color-primary-light)_15%,transparent)] border-[color-mix(in_srgb,var(--color-primary-light)_40%,transparent)] text-[var(--color-primary-light)]"
                            : "bg-[var(--color-surface)] border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
                        }`}
                      >
                        <i className={`bi ${deviceIcon(s.deviceType, s.surface)} text-base`} aria-hidden="true" />
                      </span>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-bold text-[var(--color-text-primary)] truncate">
                            {s.deviceLabel || s.deviceSummary}
                          </span>

                          {s.isCurrent && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-primary-light)] text-white">
                              {tr("Current Device", "الجهاز الحالي")}
                            </span>
                          )}

                          {s.rememberDevice ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] border border-[var(--color-status-green-border)]">
                              {tr("Remembered · 30d", "موثوق · 30 يوماً")}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] border border-[var(--color-status-amber-border)]">
                              {tr("Session Only · 12h", "جلسة مؤقتة · 12 ساعة")}
                            </span>
                          )}

                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--color-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]">
                            {surfaceLabel(s.surface, tr)}
                          </span>
                        </div>

                        {s.deviceLabel && (
                          <p className="text-[11px] text-[var(--color-text-secondary)]">
                            {s.deviceSummary}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                          {s.ipAddress && (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                              <i className="bi bi-globe2" aria-hidden="true" />
                              {s.ipAddress}
                            </span>
                          )}
                          <span>
                            {tr("Signed in:", "تسجيل الدخول:")} {formatDateTime(s.createdAt, locale)}
                          </span>
                          <span>
                            {tr("Last active:", "آخر نشاط:")} {formatDateTime(s.lastActiveAt, locale)}
                          </span>
                          <span className="font-semibold text-[var(--color-text-secondary)]">
                            {formatRemaining(s.expiresAt, tr)}
                          </span>
                        </div>

                        {isEditing && (
                          <div className="flex flex-wrap items-center gap-2 pt-2">
                            <input
                              type="text"
                              value={labelDraft}
                              maxLength={64}
                              onChange={(e) => setLabelDraft(e.target.value)}
                              placeholder={tr("e.g. Maadi Counter 1 or Owner Laptop", "مثال: كاشير فرع المعادي أو لابتوب المدير")}
                              className={`${inputCls} max-w-xs py-1.5 text-xs`}
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveLabel(s.familyId)}
                              className={`${btnPrimary} py-1.5 px-3 text-xs`}
                            >
                              {tr("Save", "حفظ")}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setLabelDraft("");
                              }}
                              className={`${btnGhost} py-1.5 px-3 text-xs`}
                            >
                              {tr("Cancel", "إلغاء")}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Per-device actions */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingId(s.familyId);
                          setLabelDraft(s.deviceLabel || "");
                        }}
                        className={`${btnGhost} py-1.5 px-2.5 text-[11px]`}
                        title={tr("Label this device", "تسمية الجهاز")}
                      >
                        <i className="bi bi-pencil-square" aria-hidden="true" />
                        <span className="hidden sm:inline">{tr("Label", "تسمية")}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleRemember(s)}
                        className={`${btnGhost} py-1.5 px-2.5 text-[11px]`}
                      >
                        <i
                          className={`bi ${s.rememberDevice ? "bi-shield-slash text-[var(--color-status-amber)]" : "bi-patch-check text-[var(--color-status-green)]"}`}
                          aria-hidden="true"
                        />
                        <span>
                          {s.rememberDevice
                            ? tr("Set Temporary", "تحويل لمؤقتة")
                            : tr("Remember 30d", "تذكر 30 يوماً")}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRevokeOne(s)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] text-[var(--color-status-red)] hover:brightness-110 transition-all disabled:opacity-45 ${focusRing}`}
                      >
                        <i className="bi bi-box-arrow-right me-1" aria-hidden="true" />
                        {s.isCurrent ? tr("Sign Out", "خروج") : tr("Revoke", "إلغاء")}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
