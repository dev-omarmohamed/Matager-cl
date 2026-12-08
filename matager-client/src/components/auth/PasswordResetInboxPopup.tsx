"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ExternalLink, Mail, X } from "lucide-react";
import { useLanguage } from "@/i18n";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { getEmailInboxInfo } from "@/lib/email-inbox";

interface PasswordResetInboxPopupProps {
  email: string | null;
  onClose: () => void;
}

export function PasswordResetInboxPopup({ email, onClose }: PasswordResetInboxPopupProps) {
  const { locale, dir } = useLanguage();
  const isAr = locale === "ar";
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  const inbox = email ? getEmailInboxInfo(email) : null;
  const openLabel = inbox?.providerName
    ? isAr
      ? `فتح ${inbox.providerNameAr}`
      : `Open ${inbox.providerName}`
    : isAr
      ? "فتح البريد الوارد"
      : "Open Email Inbox";

  return createPortal(
    <AnimatePresence>
      {email && inbox && (
        <div
          dir={dir}
          role="status"
          aria-live="polite"
          className="fixed top-4 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-[120] sm:w-full sm:max-w-[540px] pointer-events-none"
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -20, scale: 0.96 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto relative overflow-hidden rounded-2xl bg-[var(--color-surface)] border border-[var(--color-primary-light)]/40 p-4 shadow-2xl text-[var(--color-text-primary)]"
            style={{
              boxShadow:
                "0 20px 50px -12px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(0, 131, 254, 0.2)",
            }}
          >
            <div
              className="absolute -top-12 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 w-64 h-24 pointer-events-none blur-2xl opacity-40"
              style={{
                background:
                  "radial-gradient(ellipse at center, rgba(4, 121, 232, 0.5) 0%, rgba(0, 131, 254, 0.15) 60%, transparent 80%)",
              }}
              aria-hidden="true"
            />

            <div className="relative flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div className="shrink-0 w-10 h-10 rounded-xl bg-gradient-to-tr from-[var(--color-primary-dark)] to-[var(--color-primary-light)] flex items-center justify-center text-white shadow-md">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--color-text-primary)] leading-snug">
                    {isAr ? "تم إرسال رابط إعادة التعيين بنجاح" : "Password reset email sent"}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 leading-relaxed break-words">
                    {isAr ? (
                      <>
                        تم إرسال رابط استعادة كلمة المرور إلى{" "}
                        <span dir="ltr" className="font-medium text-[var(--color-text-primary)]">
                          {email}
                        </span>
                      </>
                    ) : (
                      <>
                        We sent a reset link to{" "}
                        <span dir="ltr" className="font-medium text-[var(--color-text-primary)]">
                          {email}
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={isAr ? "إغلاق" : "Dismiss"}
                  className="sm:hidden shrink-0 p-1 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={inbox.url}
                  target={inbox.isWebmail ? "_blank" : undefined}
                  rel={inbox.isWebmail ? "noopener noreferrer" : undefined}
                  className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-[var(--color-primary-dark)] to-[var(--color-primary-light)] hover:brightness-110 transition-all shadow-sm"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>{openLabel}</span>
                  {inbox.isWebmail && <ExternalLink className="w-3 h-3 shrink-0 opacity-85" />}
                </a>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={isAr ? "إغلاق" : "Dismiss"}
                  className="hidden sm:inline-flex shrink-0 p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
