"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MatagerLogo } from "@/components/brand/MatagerLogo";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { ArrowRight, ShoppingBag, Store, ShieldCheck } from "lucide-react";

interface GateSectionProps {
  onCustomerSelect: () => void;
  onInsiderSelect: () => void;
  isUnlocked: boolean;
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_55%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

const monoMeta =
  "font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--color-text-muted)]";

export const GateSection: React.FC<GateSectionProps> = ({
  onCustomerSelect,
  onInsiderSelect,
  isUnlocked,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [stage, setStage] = useState<"overture" | "gate">("overture");

  const handleOvertureComplete = () => {
    setTimeout(
      () => {
        setStage("gate");
      },
      prefersReducedMotion ? 0 : 400
    );
  };

  return (
    <section
      aria-labelledby="gate-headline"
      className={`relative flex w-full flex-col items-center justify-between overflow-hidden transition-all duration-700 ${
        isUnlocked ? "min-h-[85vh] py-16" : "h-[100vh] max-h-[100svh] min-h-[100svh]"
      }`}
      style={{
        minHeight: "100svh",
        paddingTop: "max(1.5rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
        paddingLeft: "max(1.25rem, env(safe-area-inset-left))",
        paddingRight: "max(1.25rem, env(safe-area-inset-right))",
      }}
    >
      {/* Background: hairline ledger grid, no gradient wash */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[var(--color-canvas)]" aria-hidden="true">
        <div
          className="absolute inset-0 opacity-[0.55]"
          style={{
            backgroundImage:
              "linear-gradient(to right, var(--color-border-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--color-border-subtle) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
            maskImage: "radial-gradient(ellipse 62% 52% at 50% 38%, #000 62%, transparent 100%)",
            WebkitMaskImage: "radial-gradient(ellipse 62% 52% at 50% 38%, #000 62%, transparent 100%)",
          }}
        />
      </div>

      {/* Top header row */}
      <header className="z-10 flex w-full max-w-6xl items-center justify-between">
        <MatagerLogo size="sm" showWordmark={true} />
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1 text-[11px] font-medium text-[var(--color-text-secondary)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-status-green-solid)]" aria-hidden="true" />
          <span className="numeric">v1.0</span>
          <span className="text-[var(--color-text-muted)]">·</span>
          <span>{stage === "overture" ? "Live Platform" : "Live Platform"}</span>
        </span>
      </header>

      {/* Center stage */}
      <div className="relative z-10 mx-auto my-auto flex w-full max-w-4xl flex-col items-center justify-center px-4 text-center">
        <AnimatePresence mode="wait">
          {stage === "overture" && !prefersReducedMotion ? (
            <motion.div
              key="overture"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98, filter: "blur(6px)" }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center justify-center py-10"
            >
              <MatagerLogo
                size="xl"
                animated={true}
                showWordmark={true}
                onAnimationComplete={handleOvertureComplete}
              />
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8, duration: 0.6 }}
                className={`mt-4 ${monoMeta}`}
              >
                Commerce, without the noise.
              </motion.p>
            </motion.div>
          ) : (
            <motion.div
              key="gate"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="flex w-full flex-col items-center"
            >
              <span className={`mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 ${monoMeta}`}>
                <Store className="h-3.5 w-3.5 text-[var(--color-primary-light)]" aria-hidden="true" />
                Identity verification &amp; routing
              </span>

              <h1
                id="gate-headline"
                className="mb-4 max-w-[18ch] font-heading text-4xl font-bold leading-[1.04] tracking-[-0.04em] text-[var(--color-text-primary)] sm:text-5xl md:text-6xl"
              >
                Are you a{" "}
                <span className="text-[var(--color-text-muted)]">customer?</span>
              </h1>

              <p className="mb-10 max-w-xl text-base font-normal leading-relaxed text-[var(--color-text-secondary)] sm:text-lg">
                Select your path to enter the live storefront or access the unified store operations
                platform.
              </p>

              <div
                className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-4 md:grid-cols-2"
                role="group"
                aria-label="Role entry choices"
              >
                <motion.button
                  type="button"
                  onClick={onCustomerSelect}
                  whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  aria-label="Yes, I am a customer — take me to the store"
                  className={`group relative flex flex-col items-start overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-start transition-colors duration-200 hover:border-[var(--color-primary-light)] hover:bg-[var(--color-surface-elevated)] sm:p-7 ${focusRing}`}
                >
                  <div className="mb-5 flex w-full items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] transition-colors group-hover:border-[color-mix(in_srgb,var(--color-primary-light)_45%,transparent)] group-hover:text-[var(--color-primary-light)]">
                      <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--color-text-muted)] transition-colors group-hover:text-[var(--color-primary-light)]">
                      Direct Store
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" aria-hidden="true" />
                    </span>
                  </div>

                  <span className="mb-1.5 text-lg font-semibold tracking-[-0.01em] text-[var(--color-text-primary)] transition-colors group-hover:text-[var(--color-primary-light)] sm:text-xl">
                    Yes — take me to the store
                  </span>
                  <span className="text-xs leading-relaxed text-[var(--color-text-secondary)] sm:text-sm">
                    Browse active catalog, discover collections, and use Fast Cart for instant
                    checkout.
                  </span>
                </motion.button>

                <motion.button
                  type="button"
                  onClick={onInsiderSelect}
                  whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  aria-label="No, I am a store owner or employee — unlock product tour"
                  className={`group relative flex flex-col items-start overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-start transition-colors duration-200 hover:border-[var(--color-primary-light)] hover:bg-[var(--color-surface-elevated)] sm:p-7 ${focusRing}`}
                >
                  <div className="mb-5 flex w-full items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] transition-colors group-hover:border-[color-mix(in_srgb,var(--color-primary-light)_45%,transparent)] group-hover:text-[var(--color-primary-light)]">
                      <Store className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--color-text-muted)] transition-colors group-hover:text-[var(--color-primary-light)]">
                      Platform Tour
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" aria-hidden="true" />
                    </span>
                  </div>

                  <span className="mb-1.5 text-lg font-semibold tracking-[-0.01em] text-[var(--color-text-primary)] transition-colors group-hover:text-[var(--color-primary-light)] sm:text-xl">
                    No — I&rsquo;m a store owner or staff
                  </span>
                  <span className="text-xs leading-relaxed text-[var(--color-text-secondary)] sm:text-sm">
                    Explore inventory intelligence, POS terminals, team management, and launch your
                    store.
                  </span>
                </motion.button>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--color-text-muted)]">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-status-green)]" aria-hidden="true" />
                  Hardware-ready POS &amp; Online sync
                </span>
                <span className="hidden text-[var(--color-border-hover)] sm:inline-block">•</span>
                <span className="hidden items-center gap-1.5 sm:inline-flex">
                  Press
                  <kbd className="rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-text-secondary)]">
                    Tab
                  </kbd>
                  to navigate
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer meta */}
      <footer className="z-10 flex w-full max-w-6xl items-center justify-between pt-4 text-[11px] text-[var(--color-text-muted)]">
        <span>© {new Date().getFullYear()} Matager Technologies</span>
        <div className="flex items-center gap-4">
          <span className="hidden sm:inline">Zero telemetry on initial gate</span>
          <span className="hidden h-2 w-2 rounded-full bg-[var(--color-primary)] sm:inline-block" aria-hidden="true" />
          <span>Multi-tenant SaaS</span>
        </div>
      </footer>
    </section>
  );
};
