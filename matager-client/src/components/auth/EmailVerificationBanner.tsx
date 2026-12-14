"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Mail, RefreshCw, CheckCircle2, ExternalLink, AlertTriangle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useDashboardLanguage } from "@/lib/i18n";
import { getEmailInboxInfo } from "@/lib/email-inbox";
import { ApiError } from "@/lib/api-client";

interface EmailVerificationBannerProps {
  className?: string;
}

/**
 * Persistent, non-blocking workspace banner shown to authenticated users whose
 * email address is not yet verified. Follows SaaS commerce best practices:
 * - Soft-gate onboarding (user can explore workspace while verifying)
 * - 1-click resend with 60s cooldown timer
 * - Direct webmail inbox shortcut
 * - 1-click status sync (for users who verified on mobile or another tab)
 */
export const EmailVerificationBanner: React.FC<EmailVerificationBannerProps> = ({
  className = "",
}) => {
  const { user, resendVerification, syncEmailVerification } = useAuth();
  const { locale } = useDashboardLanguage();
  const isAr = locale === "ar";

  const [isResending, setIsResending] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [hasSentRecently, setHasSentRecently] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "info" | "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const inbox = useMemo(
    () => (user?.email ? getEmailInboxInfo(user.email) : null),
    [user?.email],
  );

  // Only show for authenticated, unverified accounts (skip SUPER_ADMIN & PIN-only staff)
  if (!user || user.emailVerified !== false || user.role === "SUPER_ADMIN" || !user.email) {
    return null;
  }

  const handleResend = async () => {
    if (isResending || cooldown > 0) return;
    setIsResending(true);
    setFeedback(null);
    try {
      const res = await resendVerification(isAr ? "ar" : "en");
      if (res.alreadyVerified) {
        setFeedback({
          tone: "success",
          text: isAr
            ? "تم تأكيد بريدك الإلكتروني بالفعل."
            : "Your email address is already verified.",
        });
        return;
      }
      if (res.retryAfterSeconds && res.retryAfterSeconds > 0) {
        setCooldown(res.retryAfterSeconds);
      }
      if (res.sent) {
        setHasSentRecently(true);
        setFeedback({
          tone: "success",
          text: isAr
            ? `تم إرسال رابط التأكيد إلى ${user.email}. تحقق من بريدك الوارد.`
            : `Verification link sent to ${user.email}. Please check your inbox.`,
        });
      } else {
        setFeedback({
          tone: "info",
          text: res.message,
        });
      }
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setFeedback({
        tone: "error",
        text:
          apiErr?.message ||
          (isAr
            ? "تعذر إرسال رسالة التأكيد حالياً. حاول مرة أخرى."
            : "Could not send verification email right now. Please try again."),
      });
    } finally {
      setIsResending(false);
    }
  };

  const handleCheckStatus = async () => {
    if (isChecking) return;
    setIsChecking(true);
    setFeedback(null);
    try {
      const res = await syncEmailVerification();
      if (res.verified) {
        setFeedback({
          tone: "success",
          text: isAr
            ? "تم تأكيد بريدك الإلكتروني بنجاح!"
            : "Your email address is verified!",
        });
      } else {
        setFeedback({
          tone: "info",
          text: isAr
            ? "لم يتم تأكيد البريد الإلكتروني بعد. يرجى فتح الرابط المرسل إلى بريدك."
            : "Not verified yet. Please click the verification link in your inbox first.",
        });
      }
    } catch {
      setFeedback({
        tone: "error",
        text: isAr
          ? "تعذر التحقق من الحالة حالياً."
          : "Unable to refresh verification status right now.",
      });
    } finally {
      setIsChecking(false);
    }
  };

  const openInboxLabel = inbox?.providerName
    ? isAr
      ? `فتح ${inbox.providerNameAr}`
      : `Open ${inbox.providerName}`
    : isAr
      ? "فتح البريد"
      : "Open Inbox";

  return (
    <div
      role="region"
      aria-label={isAr ? "تنبيه تأكيد البريد الإلكتروني" : "Email verification notice"}
      data-testid="email-verification-banner"
      className={`border-b border-[color-mix(in_srgb,var(--color-status-amber)_30%,transparent)] bg-[color-mix(in_srgb,var(--color-status-amber-bg)_90%,transparent)] backdrop-blur-sm ${className}`}
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[color-mix(in_srgb,var(--color-status-amber)_15%,transparent)] border border-[color-mix(in_srgb,var(--color-status-amber)_30%,transparent)] flex items-center justify-center text-[var(--color-status-amber)] shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--color-text-primary)] leading-snug">
              {isAr ? (
                <>
                  يرجى تأكيد بريدك الإلكتروني{" "}
                  <span dir="ltr" className="font-mono text-[var(--color-status-amber)]">
                    {user.email}
                  </span>
                </>
              ) : (
                <>
                  Please verify your email address{" "}
                  <span dir="ltr" className="font-mono text-[var(--color-status-amber)]">
                    {user.email}
                  </span>
                </>
              )}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5 leading-snug">
              {feedback ? (
                <span
                  className={
                    feedback.tone === "success"
                      ? "text-[var(--color-status-green)] font-medium"
                      : feedback.tone === "error"
                        ? "text-[var(--color-status-red)] font-medium"
                        : "text-[var(--color-text-secondary)]"
                  }
                >
                  {feedback.text}
                </span>
              ) : isAr ? (
                "أكّد بريدك لتأمين حسابك وضمان استلام إشعارات الطلبات والمدفوعات واستعادة الحساب."
              ) : (
                "Confirm your inbox to secure your account and ensure order, payout, and recovery emails are delivered."
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResend}
            disabled={isResending || cooldown > 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--color-status-amber)] text-[var(--color-text-primary)] hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>
              {isResending
                ? isAr
                  ? "جاري الإرسال..."
                  : "Sending..."
                : cooldown > 0
                  ? isAr
                    ? `إعادة الإرسال (${cooldown}ث)`
                    : `Resend in ${cooldown}s`
                  : isAr
                    ? "إعادة إرسال رابط التأكيد"
                    : "Resend Verification Email"}
            </span>
          </button>

          {hasSentRecently && inbox && (
            <a
              href={inbox.url}
              target={inbox.isWebmail ? "_blank" : undefined}
              rel={inbox.isWebmail ? "noopener noreferrer" : undefined}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-primary)] hover:border-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] transition-colors"
            >
              <span>{openInboxLabel}</span>
              {inbox.isWebmail && <ExternalLink className="w-3 h-3 opacity-80" />}
            </a>
          )}

          <button
            type="button"
            onClick={handleCheckStatus}
            disabled={isChecking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border)] disabled:opacity-60 transition-colors"
          >
            {isChecking ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-status-green)]" />
            )}
            <span>{isAr ? "تحققت، حدّث الحالة" : "I've verified"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
