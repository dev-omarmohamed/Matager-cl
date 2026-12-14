"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { useLanguage } from "@/i18n";
import { apiClient, ApiError } from "@/lib/api-client";
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { locale, dir } = useLanguage();
  const isAr = locale === "ar";

  const oobCode = (searchParams.get("oobCode") || searchParams.get("token") || "").trim();

  const [verifying, setVerifying] = useState(true);
  const [codeValid, setCodeValid] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    if (!oobCode || oobCode.length < 16) {
      setCodeValid(false);
      setCodeError(
        isAr
          ? "رابط إعادة تعيين كلمة المرور غير صالح أو منتهي الصلاحية."
          : "This password reset link is invalid or missing a verification code.",
      );
      setVerifying(false);
      return;
    }

    (async () => {
      try {
        await apiClient.post(
          "/auth/reset-password/verify",
          { token: oobCode },
          { skipAuth: true },
        );
        if (active) {
          setCodeValid(true);
          setCodeError(null);
        }
      } catch (err) {
        if (!active) return;
        const apiErr = err instanceof ApiError ? err : null;
        setCodeValid(false);
        setCodeError(
          apiErr?.code === "NETWORK_ERROR"
            ? isAr
              ? "تعذر الاتصال بالخادم. يرجى المحاولة مرة أخرى."
              : "Network error — unable to verify reset link. Please try again."
            : isAr
              ? "رابط إعادة تعيين كلمة المرور غير صالح أو منتهي الصلاحية."
              : "This password reset link is invalid or has expired.",
        );
      } finally {
        if (active) setVerifying(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [oobCode, isAr]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (newPassword.length < 8) {
      setFormError(
        isAr
          ? "يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل."
          : "New password must be at least 8 characters long.",
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setFormError(
        isAr
          ? "كلمة المرور وتأكيد كلمة المرور غير متطابقتين."
          : "Passwords do not match.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await apiClient.post(
        "/auth/reset-password",
        { token: oobCode, newPassword },
        { skipAuth: true },
      );
      setResetSuccess(true);
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      if (apiErr?.code === "NETWORK_ERROR") {
        setFormError(
          isAr
            ? "تعذر الاتصال بالخادم. يرجى التحقق من اتصالك بالإنترنت والمحاولة مرة أخرى."
            : "Network error — unable to reach the server. Please try again.",
        );
      } else {
        setFormError(
          apiErr?.message ||
            (isAr
              ? "تعذر تحديث كلمة المرور. قد يكون الرابط منتهي الصلاحية."
              : "Could not reset password. The reset link may have expired."),
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      dir={dir}
      className="min-h-screen w-full bg-[var(--color-canvas)] text-[var(--color-text-primary)] flex items-center justify-center p-4 sm:p-6"
    >
      <div className="w-full max-w-[460px] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-6 sm:p-8 shadow-[var(--shadow-pop)] space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border-subtle)]">
          <MatagerLogo size="sm" showWordmark={true} animated={false} />
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--color-text-muted)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-primary-light)]" />
            {isAr ? "استعادة الحساب" : "Account Recovery"}
          </span>
        </div>

        {verifying ? (
          <div className="py-10 text-center space-y-3" data-testid="reset-verifying">
            <div className="w-8 h-8 border-2 border-[var(--color-primary-light)] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-[var(--color-text-secondary)]">
              {isAr ? "جاري التحقق من رابط إعادة التعيين..." : "Verifying your password reset link..."}
            </p>
          </div>
        ) : resetSuccess ? (
          <div className="py-4 text-center space-y-4" data-testid="reset-success">
            <div className="w-14 h-14 rounded-full bg-[var(--color-status-green-bg)] border border-[var(--color-status-green-border)] flex items-center justify-center text-[var(--color-status-green)] mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-heading text-2xl text-[var(--color-text-primary)]">
                {isAr ? "تم تحديث كلمة المرور بنجاح" : "Password Updated"}
              </h1>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                {isAr
                  ? "يمكنك الآن تسجيل الدخول باستخدام كلمة المرور الجديدة."
                  : "Your password has been updated and all previous sessions have been signed out. You can now sign in with your new password."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push("/?auth=signin")}
              className="msm-next w-full py-2.5 text-xs"
            >
              <span>{isAr ? "تسجيل الدخول الآن" : "Sign In Now"}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>
        ) : !codeValid ? (
          <div className="py-4 text-center space-y-4" data-testid="reset-invalid">
            <div className="w-14 h-14 rounded-full bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] flex items-center justify-center text-[var(--color-status-red)] mx-auto">
              <AlertCircle className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-heading text-xl text-[var(--color-text-primary)]">
                {isAr ? "رابط غير صالح أو منتهي الصلاحية" : "Invalid or Expired Link"}
              </h1>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                {codeError}
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push("/?auth=signin")}
              className="msm-next w-full py-2.5 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
              <span>{isAr ? "العودة لتسجيل الدخول" : "Back to Sign In"}</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" data-testid="reset-form" noValidate>
            <div>
              <h1 className="font-heading text-2xl text-[var(--color-text-primary)]">
                {isAr ? "تعيين كلمة مرور جديدة" : "Set a New Password"}
              </h1>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                {isAr
                  ? "أدخل كلمة مرور قوية مكونة من 8 أحرف على الأقل."
                  : "Enter a strong new password of at least 8 characters."}
              </p>
            </div>

            {formError && (
              <div
                role="alert"
                data-testid="reset-error"
                className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-xs text-[var(--color-status-red)]"
              >
                {formError}
              </div>
            )}

            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5"
              >
                {isAr ? "كلمة المرور الجديدة" : "New Password"}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--color-text-muted)] absolute start-3 top-2.5 pointer-events-none" />
                <input
                  id="new-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="••••••••••••"
                  dir="ltr"
                  autoComplete="new-password"
                  className="input-theme-gradient w-full ps-9 pe-10 py-2 rounded-[10px] text-sm font-ui"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute end-3 top-2.5 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5"
              >
                {isAr ? "تأكيد كلمة المرور الجديدة" : "Confirm New Password"}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--color-text-muted)] absolute start-3 top-2.5 pointer-events-none" />
                <input
                  id="confirm-password"
                  type={showConfirm ? "text" : "password"}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="••••••••••••"
                  dir="ltr"
                  autoComplete="new-password"
                  className="input-theme-gradient w-full ps-9 pe-10 py-2 rounded-[10px] text-sm font-ui"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                  className="absolute end-3 top-2.5 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="msm-next w-full py-2.5 text-xs"
            >
              <span>
                {isSubmitting
                  ? isAr
                    ? "جاري التحديث..."
                    : "Updating password..."
                  : isAr
                    ? "تحديث كلمة المرور"
                    : "Update Password"}
              </span>
              {!isSubmitting && <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)] flex items-center justify-center text-xs">
          Loading password reset...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
