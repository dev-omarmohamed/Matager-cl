"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { Locale, Direction, TranslationDictionary, translations } from "./translations";
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  getLocaleDirection,
  isSupportedLocale,
  persistLocaleCookie,
  readLocaleCookie,
} from "./locale";

interface LanguageContextValue {
  locale: Locale;
  dir: Direction;
  isSwitching: boolean;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: TranslationDictionary;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function persistLocale(nextLocale: Locale): void {
  persistLocaleCookie(nextLocale);
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
  } catch {
    // Storage unavailable
  }
}

export const LanguageProvider: React.FC<{
  children: React.ReactNode;
  defaultLocale?: Locale;
}> = ({ children, defaultLocale = DEFAULT_LOCALE }) => {
  const [locale, setLocaleState] = useState<Locale>(defaultLocale);
  const [isSwitching, setIsSwitching] = useState(false);
  const localeRef = useRef<Locale>(defaultLocale);
  localeRef.current = locale;
  const timersRef = useRef<{
    t1?: ReturnType<typeof setTimeout>;
    t2?: ReturnType<typeof setTimeout>;
  }>({});

  // One-time mount check: only migrates legacy localStorage-only preferences
  // into the SSR cookie. When the cookie is already present (normal path),
  // SSR has already rendered the matching locale and no state update occurs.
  useEffect(() => {
    const cookieLocale = readLocaleCookie();
    if (cookieLocale) {
      try {
        if (localStorage.getItem(LOCALE_STORAGE_KEY) !== cookieLocale) {
          localStorage.setItem(LOCALE_STORAGE_KEY, cookieLocale);
        }
      } catch {
        // Storage unavailable
      }
      if (cookieLocale !== defaultLocale) {
        setLocaleState(cookieLocale);
      }
      return;
    }

    try {
      const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (isSupportedLocale(stored)) {
        persistLocaleCookie(stored);
        if (stored !== defaultLocale) {
          setLocaleState(stored);
        }
      }
    } catch {
      // Storage unavailable
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dir: Direction = getLocaleDirection(locale);

  // Keep <html lang dir> aligned when locale changes (no-op when SSR already matches)
  useEffect(() => {
    const root = document.documentElement;
    if (root.getAttribute("lang") !== locale) {
      root.setAttribute("lang", locale);
    }
    if (root.getAttribute("dir") !== dir) {
      root.setAttribute("dir", dir);
    }
  }, [locale, dir]);

  // Clear transition timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      if (timers.t1) clearTimeout(timers.t1);
      if (timers.t2) clearTimeout(timers.t2);
    };
  }, []);

  const switchWithAnimation = useCallback((targetLocale: Locale) => {
    if (targetLocale === localeRef.current) return;

    // Persist immediately so any navigation or reload during transition uses the new locale on SSR
    persistLocale(targetLocale);

    if (timersRef.current.t1) clearTimeout(timersRef.current.t1);
    if (timersRef.current.t2) clearTimeout(timersRef.current.t2);

    setIsSwitching(true);

    // Phase 1: Begin transition out
    timersRef.current.t1 = setTimeout(() => {
      setLocaleState(targetLocale);

      // Phase 2: Settle and reveal
      timersRef.current.t2 = setTimeout(() => {
        setIsSwitching(false);
      }, 320);
    }, 180);
  }, []);

  const setLocale = useCallback(
    (newLocale: Locale) => {
      switchWithAnimation(newLocale);
    },
    [switchWithAnimation]
  );

  const toggleLocale = useCallback(() => {
    const nextLocale = localeRef.current === "en" ? "ar" : "en";
    switchWithAnimation(nextLocale);
  }, [switchWithAnimation]);

  const t = useMemo(() => translations[locale], [locale]);

  const value = useMemo(
    () => ({
      locale,
      dir,
      isSwitching,
      setLocale,
      toggleLocale,
      t,
    }),
    [locale, dir, isSwitching, setLocale, toggleLocale, t]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a <LanguageProvider />");
  }
  return context;
}
