"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Mail,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { useLanguage } from "@/i18n";
import { useAuth, type UserRole } from "@/context/AuthContext";
import { ApiError } from "@/lib/api-client";
import { getEmailInboxInfo } from "@/lib/email-inbox";
import { isValidEmail } from "@/lib/validation";

type VerifyState = "verifying" | "success" | "already_verified" | "error";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { locale, dir } = useLanguage();
  const isAr = locale === "ar";
  const {
    user,
    confirmEmailVerification,
    resendVerification,
    requestPublicVerificationResend,
  } = useAuth();

  const token = (searchParams.get("token") || "").trim();
  const oobCode = (searchParams.get("oobCode") || "").trim();

  const [state, setState] = useState<VerifyState>("verifying");
  const [verifiedEmail, setVerifiedEmail] = useState<string>("");
  const [verifiedRole, setVerifiedRole] = useState<UserRole | undefined>(undefined);
  const [errorCode, setErrorCode] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Resend state (supports both authenticated 1-click resend and public email form)
  const [resendEmail, setResendEmail] = useState<string>("");
  const [isResending, setIsResending] = useState(false);
  const [resendSentTo, setResendSentTo] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  // Prevent duplicate confirmation calls in React StrictMode
  const attemptedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  useEffect(() => {
    if (!token && !oobCode) {
      setState("error");
      setErrorCode("MISSING_TOKEN");
      setErrorMessage(
        isAr
          ? "رابط تأكيد البريد الإلكتروني غير مكتمل أو يفتقد رمز التحقق."
          : "This verification link is incomplete or missing a verification token.",
      );
      return;
    }

    const attemptKey = `${token}|${oobCode}`;
    if (attemptedKeyRef.current === attemptKey) return;
    attemptedKeyRef.current = attemptKey;

    let active = true;
    setState("verifying");

    (async () => {
      try {
        const res = await confirmEmailVerification({
          ...(token ? { token } : {}),
          ...(oobCode ? { oobCode } : {}),
        });
        if (!active) return;
        setVerifiedEmail(res.email || "");
        setVerifiedRole(res.role);
        setState(res.alreadyVerified ? "already_verified" : "success");
      } catch (err) {
        if (!active) return;
        const apiErr = err instanceof ApiError ? err : null;
        const code = apiErr?.code || "INVALID_VERIFICATION_TOKEN";
        setErrorCode(code);
        setState("error");

        if (code === "NETWORK_ERROR") {
          setErrorMessage(
            isAr
              ? "تعذر الاتصال بالخادم للتحقق من الرابط. يرجى المحاولة مرة أخرى."
              : "Network error — unable to verify your email right now. Please try again.",
          );
        } else if (code === "VERIFICATION_TOKEN_EXPIRED") {
          setErrorMessage(
            isAr
              ? "انتهت صلاحية رابط التأكيد (تنتهي الروابط خلال 24 ساعة). يمكنك طلب رابط جديد أدناه."
              : "This verification link has expired (links are valid for 24 hours). Request a fresh link below.",
          );
        } else if (code === "VERIFICATION_TOKEN_SUPERSEDED") {
          setErrorMessage(
            isAr
              ? "تم إرسال رابط تأكيد أحدث إلى بريدك. يرجى استخدام أحدث رسالة في بريدك الوارد أو طلب رابط جديد."
              : "A newer verification link was sent to your inbox. Please open the most recent email or request a new one.",
          );
        } else {
          setErrorMessage(
            isAr
              ? "رابط تأكيد البريد الإلكتروني غير صالح أو تم استخدامه مسبقاً."
              : apiErr?.message ||
                  "This verification link is invalid or has already been used.",
          );
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [token, oobCode, confirmEmailVerification, isAr]);

  const effectiveRole = user?.role || verifiedRole;
  const primaryDestination = useMemo(() => {
    if (!user) {
      return {
        href: "/?auth=signin",
        label: isAr ? "تسجيل الدخول إلى حسابك" : "Sign In to Your Account",
      };
    }
    if (effectiveRole === "WHOLESALER") {
      const wid = user.wholesalerId || "";
      return {
        href: wid ? `/wholesaler?wholesalerId=${encodeURIComponent(wid)}` : "/wholesaler",
        label: isAr ? "الانتقال إلى لوحة المورد" : "Go to Wholesaler Console",
      };
    }
    if (effectiveRole === "CASHIER") {
      return {
        href: user.storeId
          ? `/cashier?storeId=${encodeURIComponent(user.storeId)}`
          : "/cashier",
        label: isAr ? "الانتقال إلى نقطة البيع" : "Go to POS Terminal",
      };
    }
    return {
      href: "/dashboard",
      label: isAr ? "الانتقال إلى لوحة التحكم" : "Go to Merchant Dashboard",
    };
  }, [user, effectiveRole, isAr]);

  const handleAuthenticatedResend = async () => {
    if (isResending || cooldown > 0) return;
    setIsResending(true);
    setResendError(null);
    setResendNotice(null);
    try {
      const res = await resendVerification(isAr ? "ar" : "en");
      if (res.alreadyVerified) {
        setState("already_verified");
        setVerifiedEmail(user?.email || "");
        return;
      }
      if (res.retryAfterSeconds) setCooldown(res.retryAfterSeconds);
      if (res.sent) {
        setResendSentTo(user?.email || null);
        setResendNotice(
          isAr
            ? "تم إرسال رابط تأكيد جديد إلى بريدك الإلكتروني."
            : "A fresh verification link has been sent to your email.",
        );
      } else {
        setResendError(res.message);
      }
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setResendError(
        apiErr?.message ||
          (isAr
            ? "تعذر إرسال رابط التأكيد. يرجى المحاولة لاحقاً."
            : "Could not send a new verification link. Please try again."),
      );
    } finally {
      setIsResending(false);
    }
  };

  const handlePublicResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResendError(null);
    setResendNotice(null);
    const cleaned = resendEmail.trim().toLowerCase();
    if (!isValidEmail(cleaned)) {
      setResendError(
        isAr ? "يرجى إدخال بريد إلكتروني صحيح." : "Please enter a valid email address.",
      );
      return;
    }
    setIsResending(true);
    try {
      await requestPublicVerificationResend(cleaned, isAr ? "ar" : "en");
      setResendSentTo(cleaned);
      setCooldown(60);
      setResendNotice(
        isAr
          ? "إذا كان هناك حساب غير مؤكد بهذا البريد، فقد تم إرسال رابط تأكيد جديد."
          : "If an unverified account exists for this email, a fresh verification link has been sent.",
      );
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setResendError(
        apiErr?.message ||
          (isAr
            ? "تعذر إرسال الطلب حالياً. حاول مرة أخرى."
            : "Unable to send verification email right now. Please try again."),
      );
    } finally {
      setIsResending(false);
    }
  };

  const inbox = resendSentTo ? getEmailInboxInfo(resendSentTo) : null;

  return (
    <div
      dir={dir}
      className="min-h-screen w-full bg-[var(--color-canvas)] text-[var(--color-text-primary)] flex items-center justify-center p-4 sm:p-6"
    >
      <div className="w-full max-w-[480px] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-6 sm:p-8 shadow-[var(--shadow-pop)] space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border-subtle)]">
          <MatagerLogo size="sm" showWordmark={true} animated={false} />
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--color-text-muted)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-primary-light)]" />
            {isAr ? "تأكيد البريد الإلكتروني" : "Email Verification"}
          </span>
        </div>

        {state === "verifying" && (
          <div className="py-10 text-center space-y-3" data-testid="verify-loading">
            <div className="w-9 h-9 border-2 border-[var(--color-primary-light)] border-t-transparent rounded-full animate-spin mx-auto" />
            <h1 className="font-heading text-xl text-[var(--color-text-primary)]">
              {isAr ? "جاري تأكيد بريدك الإلكتروني..." : "Verifying your email..."}
            </h1>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {isAr
                ? "لحظات قليلة بينما نتحقق من صحة الرابط ونفعّل حسابك."
                : "Please wait a moment while we confirm your verification link."}
            </p>
          </div>
        )}

        {(state === "success" || state === "already_verified") && (
          <div className="py-4 text-center space-y-4" data-testid="verify-success">
            <div className="w-14 h-14 rounded-full bg-[var(--color-status-green-bg)] border border-[var(--color-status-green-border)] flex items-center justify-center text-[var(--color-status-green)] mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-heading text-2xl text-[var(--color-text-primary)]">
                {state === "already_verified"
                  ? isAr
                    ? "بريدك الإلكتروني مؤكد بالفعل"
                    : "Email Already Verified"
                  : isAr
                    ? "تم تأكيد بريدك الإلكتروني بنجاح!"
                    : "Email Verified Successfully!"}
              </h1>
              {verifiedEmail && (
                <p
                  dir="ltr"
                  className="text-xs font-mono text-[var(--color-primary-light)]"
                >
                  {verifiedEmail}
                </p>
              )}
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed pt-1">
                {isAr
                  ? "حسابك الآن مؤمّن بالكامل ومستعد لاستقبال تنبيهات الطلبات والمدفوعات والأمان."
                  : "Your account is now fully verified and ready to receive order, payout, and security notifications."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push(primaryDestination.href)}
              className="msm-next w-full py-2.5 text-xs"
            >
              <span>{primaryDestination.label}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>
        )}

        {state === "error" && (
          <div className="py-2 space-y-5" data-testid="verify-error">
            <div className="text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] flex items-center justify-center text-[var(--color-status-red)] mx-auto">
                <AlertCircle className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-heading text-xl text-[var(--color-text-primary)]">
                  {errorCode === "VERIFICATION_TOKEN_EXPIRED"
                    ? isAr
                      ? "انتهت صلاحية رابط التأكيد"
                      : "Verification Link Expired"
                    : isAr
                      ? "تعذر تأكيد البريد الإلكتروني"
                      : "Verification Link Invalid"}
                </h1>
                <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                  {errorMessage}
                </p>
              </div>
            </div>

            {resendNotice && (
              <div
                role="status"
                className="p-3 rounded-xl bg-[var(--color-status-green-bg)] border border-[var(--color-status-green-border)] text-xs text-[var(--color-status-green)] space-y-2"
              >
                <p>{resendNotice}</p>
                {inbox && (
                  <a
                    href={inbox.url}
                    target={inbox.isWebmail ? "_blank" : undefined}
                    rel={inbox.isWebmail ? "noopener noreferrer" : undefined}
                    className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-status-green)] underline underline-offset-2"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>
                      {inbox.providerName
                        ? isAr
                          ? `فتح ${inbox.providerNameAr}`
                          : `Open ${inbox.providerName}`
                        : isAr
                          ? "فتح البريد الوارد"
                          : "Open Email Inbox"}
                    </span>
                    {inbox.isWebmail && <ExternalLink className="w-3 h-3" />}
                  </a>
                )}
              </div>
            )}

            {resendError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-xs text-[var(--color-status-red)]"
              >
                {resendError}
              </div>
            )}

            {user && !user.emailVerified ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleAuthenticatedResend}
                  disabled={isResending || cooldown > 0}
                  className="msm-next w-full py-2.5 text-xs disabled:opacity-60"
                >
                  {isResending ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mail className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isResending
                      ? isAr
                        ? "جاري إرسال رابط جديد..."
                        : "Sending new link..."
                      : cooldown > 0
                        ? isAr
                          ? `إعادة الإرسال بعد ${cooldown} ثانية`
                          : `Resend available in ${cooldown}s`
                        : isAr
                          ? "إرسال رابط تأكيد جديد"
                          : "Send New Verification Link"}
                  </span>
                </button>
              </div>
            ) : (
              <form onSubmit={handlePublicResend} className="space-y-3" noValidate>
                <div>
                  <label
                    htmlFor="resend-verify-email"
                    className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5"
                  >
                    {isAr
                      ? "أدخل بريدك الإلكتروني لإرسال رابط تأكيد جديد"
                      : "Enter your email to receive a new verification link"}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--color-text-muted)] absolute start-3 top-2.5 pointer-events-none" />
                    <input
                      id="resend-verify-email"
                      type="email"
                      required
                      value={resendEmail}
                      onChange={(e) => {
                        setResendEmail(e.target.value);
                        setResendError(null);
                      }}
                      placeholder="name@store.com"
                      dir="ltr"
                      autoComplete="email"
                      className="input-theme-gradient w-full ps-9 pe-3 py-2 rounded-[10px] text-sm font-ui"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isResending || cooldown > 0}
                  className="msm-next w-full py-2.5 text-xs disabled:opacity-60"
                >
                  {isResending ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mail className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isResending
                      ? isAr
                        ? "جاري الإرسال..."
                        : "Sending..."
                      : cooldown > 0
                        ? isAr
                          ? `إعادة الإرسال بعد ${cooldown} ثانية`
                          : `Resend available in ${cooldown}s`
                        : isAr
                          ? "إرسال رابط تأكيد جديد"
                          : "Send New Verification Link"}
                  </span>
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => router.push(primaryDestination.href)}
              className="w-full py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
              <span>{primaryDestination.label}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)] flex items-center justify-center text-xs">
          Verifying email...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
