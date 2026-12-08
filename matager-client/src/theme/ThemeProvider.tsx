"use client";

import React, { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { Theme, ResolvedTheme, ThemeContext } from "./useTheme";
import { THEME_STORAGE_KEY } from "./noFlashScript";

interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: Theme;
}

function applyThemeToDom(activeResolved: ResolvedTheme) {
  const root = document.documentElement;
  if (root.getAttribute("data-theme") !== activeResolved) {
    root.setAttribute("data-theme", activeResolved);
  }
  if (activeResolved === "dark") {
    root.classList.add("dark");
    root.classList.remove("light");
  } else {
    root.classList.add("light");
    root.classList.remove("dark");
  }
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  defaultTheme = "dark",
}) => {
  const [theme, setThemeState] = useState<Theme>(defaultTheme);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(
    defaultTheme === "light" ? "light" : "dark"
  );
  const initializedRef = useRef(false);

  // Determine system theme
  const getSystemTheme = useCallback((): ResolvedTheme => {
    if (typeof window === "undefined") return "dark";
    return window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }, []);

  // One-time sync from localStorage on mount without forcing an unconditional re-render
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY) as Theme | null;
      const nextTheme: Theme =
        stored === "light" || stored === "dark" || stored === "system"
          ? stored
          : defaultTheme;
      const nextResolved: ResolvedTheme =
        nextTheme === "system" ? getSystemTheme() : nextTheme;

      applyThemeToDom(nextResolved);
      setThemeState((prev) => (prev === nextTheme ? prev : nextTheme));
      setResolvedTheme((prev) => (prev === nextResolved ? prev : nextResolved));
    } catch {
      // Storage unavailable
    }
  }, [defaultTheme, getSystemTheme]);

  // Apply theme to DOM and persist when user changes theme
  useEffect(() => {
    if (!initializedRef.current) return;

    const activeResolved = theme === "system" ? getSystemTheme() : theme;
    setResolvedTheme((prev) => (prev === activeResolved ? prev : activeResolved));
    applyThemeToDom(activeResolved);

    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Storage unavailable or quota exceeded
    }
  }, [theme, getSystemTheme]);

  // Listen for OS scheme updates when in system mode
  useEffect(() => {
    if (typeof window === "undefined" || theme !== "system") return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: light)");
    const handleChange = () => {
      const nextResolved: ResolvedTheme = mediaQuery.matches ? "light" : "dark";
      setResolvedTheme((prev) => (prev === nextResolved ? prev : nextResolved));
      applyThemeToDom(nextResolved);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [theme]);

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const current = prev === "system" ? getSystemTheme() : prev;
      return current === "dark" ? "light" : "dark";
    });
  }, [getSystemTheme]);

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      resolvedTheme,
    }),
    [theme, setTheme, toggleTheme, resolvedTheme]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};
