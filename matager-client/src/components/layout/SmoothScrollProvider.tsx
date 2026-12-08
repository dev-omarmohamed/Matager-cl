"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useMemo,
} from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "@/hooks/useReducedMotion";

interface SmoothScrollContextValue {
  lenis: Lenis | null;
  scrollTo: (
    target: string | number | HTMLElement,
    options?: {
      offset?: number;
      immediate?: boolean;
      duration?: number;
      easing?: (t: number) => number;
      onComplete?: () => void;
    }
  ) => void;
  start: () => void;
  stop: () => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  lenis: null,
  scrollTo: () => {},
  start: () => {},
  stop: () => {},
});

export const useSmoothScroll = () => useContext(SmoothScrollContext);

interface SmoothScrollProviderProps {
  children: React.ReactNode;
}

export const SmoothScrollProvider: React.FC<SmoothScrollProviderProps> = ({
  children,
}) => {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const lenisRef = useRef<Lenis | null>(null);

  // Only enable Lenis smooth-scroll on marketing routes — keep business workspaces
  // (/dashboard, /cashier, /wholesaler, /admin, /storefront) on native scroll to avoid
  // 60fps RAF overhead and wheel-hijacking inside tables, modals, and drawers.
  const isMarketingRoute = pathname === "/" || pathname === "/landing";

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (prefersReducedMotion || !isMarketingRoute) {
      document.documentElement.classList.remove("lenis", "lenis-smooth");
      return;
    }

    gsap.registerPlugin(ScrollTrigger);

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: "vertical",
      gestureOrientation: "vertical",
      smoothWheel: true,
      wheelMultiplier: 1.0,
      touchMultiplier: 1.4,
      infinite: false,
    });

    lenisRef.current = lenis;
    (window as any).__lenis = lenis;

    lenis.on("scroll", ScrollTrigger.update);

    const tickerCallback = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tickerCallback);
      lenis.destroy();
      lenisRef.current = null;
      if ((window as any).__lenis === lenis) {
        delete (window as any).__lenis;
      }
    };
  }, [prefersReducedMotion, isMarketingRoute]);

  // Reset scroll to top on route navigation
  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
      const timer = setTimeout(() => {
        ScrollTrigger.refresh();
      }, 80);
      return () => clearTimeout(timer);
    } else if (typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
  }, [pathname]);

  // Stable context object — never triggers tree re-renders on mount
  const contextValue = useMemo<SmoothScrollContextValue>(
    () => ({
      get lenis() {
        return lenisRef.current;
      },
      scrollTo: (target, options) => {
        if (lenisRef.current) {
          lenisRef.current.scrollTo(target, options);
        } else if (typeof window !== "undefined") {
          if (typeof target === "number") {
            window.scrollTo({
              top: target,
              behavior: options?.immediate ? "auto" : "smooth",
            });
          } else if (typeof target === "string") {
            const el = document.querySelector(target);
            if (el) {
              const top =
                el.getBoundingClientRect().top +
                window.pageYOffset +
                (options?.offset || 0);
              window.scrollTo({
                top,
                behavior: options?.immediate ? "auto" : "smooth",
              });
            }
          } else if (target instanceof HTMLElement) {
            const top =
              target.getBoundingClientRect().top +
              window.pageYOffset +
              (options?.offset || 0);
            window.scrollTo({
              top,
              behavior: options?.immediate ? "auto" : "smooth",
            });
          }
        }
      },
      start: () => lenisRef.current?.start(),
      stop: () => lenisRef.current?.stop(),
    }),
    []
  );

  return (
    <SmoothScrollContext.Provider value={contextValue}>
      {children}
    </SmoothScrollContext.Provider>
  );
};
