import type { Direction, Locale } from "./translations";

export const LOCALE_STORAGE_KEY = "matager-locale";
export const LOCALE_COOKIE_NAME = "matager-locale";
export const DEFAULT_LOCALE: Locale = "en";
export const SUPPORTED_LOCALES: readonly Locale[] = ["en", "ar"] as const;

const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

export function isSupportedLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

export function resolveLocale(
  value: unknown,
  fallback: Locale = DEFAULT_LOCALE
): Locale {
  return isSupportedLocale(value) ? value : fallback;
}

export function getLocaleDirection(locale: Locale): Direction {
  return locale === "ar" ? "rtl" : "ltr";
}

export function readLocaleCookie(): Locale | null {
  if (typeof document === "undefined") return null;
  const prefix = `${LOCALE_COOKIE_NAME}=`;
  const entry = document.cookie
    .split("; ")
    .find((row) => row.startsWith(prefix));
  if (!entry) return null;
  try {
    const raw = decodeURIComponent(entry.slice(prefix.length));
    return isSupportedLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function persistLocaleCookie(locale: Locale): void {
  if (typeof document === "undefined") return;
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(
    locale
  )}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
}
