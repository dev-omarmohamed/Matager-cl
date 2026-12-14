"use client";

import React, { memo } from "react";
import { useLanguage } from "@/i18n";
import { Database, Split, Gauge } from "lucide-react";

export const HowItWorks: React.FC = memo(() => {
  const { t, dir, locale } = useLanguage();
  const isAr = locale === "ar";

  const steps = [
    {
      num: t.howItWorks.step1Num,
      title: t.howItWorks.step1Title,
      desc: t.howItWorks.step1Desc,
      icon: Database,
    },
    {
      num: t.howItWorks.step2Num,
      title: t.howItWorks.step2Title,
      desc: t.howItWorks.step2Desc,
      icon: Split,
    },
    {
      num: t.howItWorks.step3Num,
      title: t.howItWorks.step3Title,
      desc: t.howItWorks.step3Desc,
      icon: Gauge,
    },
  ];

  return (
    <section
      id="how-it-works"
      dir={dir}
      className="w-full py-20 sm:py-24 relative border-y border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-surface)_55%,transparent)]"
    >
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6">
        <div
          data-reveal
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 mb-10 border-b border-[var(--color-border)]"
        >
          <div className="max-w-xl">
            <p className="eyebrow !text-[var(--color-primary-light)] mb-3">
              {isAr ? "آلية التشغيل" : "Onboarding & Operations"}
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--color-text-primary)] leading-[1.12]">
              {t.howItWorks.heading}
            </h2>
          </div>
          <p className="text-sm sm:text-base text-[var(--color-text-secondary)] leading-relaxed max-w-[46ch]">
            {t.howItWorks.subhead}
          </p>
        </div>

        {/* Connected 3-Column Architectural Ledger Rail */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-border)]">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            return (
              <div
                key={idx}
                data-reveal
                className="bg-[var(--color-surface)] p-6 sm:p-8 flex flex-col justify-between text-start transition-colors duration-200 hover:bg-[var(--color-surface-elevated)]"
              >
                <div>
                  <div className="flex items-center justify-between mb-8">
                    <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[var(--color-primary-light)] tabular-nums">
                      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-[4px] border border-[var(--color-badge-border)] bg-[var(--color-badge-bg)]">
                        {step.num}
                      </span>
                    </span>
                    <div className="w-9 h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex items-center justify-center text-[var(--color-text-secondary)]">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                  </div>

                  <h3 className="font-heading text-lg font-semibold text-[var(--color-text-primary)] mb-2.5">
                    {step.title}
                  </h3>

                  <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                    {step.desc}
                  </p>
                </div>

                <div className="mt-8 pt-4 border-t border-[var(--color-border-subtle)] flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
                  <span className="font-mono tabular-nums">
                    {isAr ? `المرحلة ${idx + 1} / 3` : `PHASE 0${idx + 1} / 03`}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--color-status-green)] font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />
                    {isAr ? "تفعيل فوري" : "Ready in minutes"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
});

HowItWorks.displayName = "HowItWorks";
