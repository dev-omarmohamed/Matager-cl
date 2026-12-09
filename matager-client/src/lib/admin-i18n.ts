"use client";

import { useLanguage } from "@/i18n/LanguageContext";

export function formatAdminCurrency(
  amount: number | undefined | null,
  locale: "en" | "ar" = "en",
  currency = "EGP",
): string {
  const num = Number(amount || 0);
  const formatted = new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(num);

  if (currency.toUpperCase() === "EGP") {
    return locale === "ar" ? `${formatted} ج.م` : `EGP ${formatted}`;
  }
  return `${currency.toUpperCase()} ${formatted}`;
}

export function formatAdminNumber(
  value: number | undefined | null,
  locale: "en" | "ar" = "en",
): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-US").format(Number(value || 0));
}

export function formatAdminDate(
  iso: string | undefined | null,
  locale: "en" | "ar" = "en",
  includeTime = false,
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(d);
}

export function useAdminI18n() {
  const { locale, dir, setLocale, toggleLocale } = useLanguage();
  const isRtl = dir === "rtl";

  const tr = (en: string, ar: string) => (locale === "ar" ? ar : en);
  const fmtMoney = (amount?: number | null, currency = "EGP") =>
    formatAdminCurrency(amount, locale, currency);
  const fmtNum = (val?: number | null) => formatAdminNumber(val, locale);
  const fmtDate = (iso?: string | null, withTime = false) =>
    formatAdminDate(iso, locale, withTime);

  return { locale, dir, isRtl, setLocale, toggleLocale, tr, fmtMoney, fmtNum, fmtDate };
}
