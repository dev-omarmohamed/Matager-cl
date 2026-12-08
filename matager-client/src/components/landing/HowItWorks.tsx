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
      className="w-full py-20 sm:py-24 relative border-y border-[var(--color-border-subtle)] bg-[var(--color-surface)]/40"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div data-reveal className="text-center max-w-[720px] mx-auto mb-12 sm:mb-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary-light)] mb-3">
            {isAr ? "آلية التشغيل" : "Onboarding & Operations"}
          </p>
          <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] mb-4 leading-[1.18]">
            {t.howItWorks.heading}
          </h2>
          <p className="text-sm sm:text-base text-[var(--color-text-secondary)] leading-relaxed max-w-[620px] mx-auto">
            {t.howItWorks.subhead}
          </p>
        </div>

        {/* Structured 3-Step Business Progression */}
        <div className="relative grid grid-cols-1 md:grid-cols-3 gap-6">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            return (
              <div
                key={idx}
                data-reveal
                className="carbon-card p-6 sm:p-7 flex flex-col justify-between text-start"
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--color-primary-light)] text-white text-sm font-heading font-bold tabular-nums">
                      {step.num}
                    </span>
                    <div className="w-10 h-10 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex items-center justify-center text-[var(--color-primary-light)]">
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>

                  <h3 className="font-heading text-lg font-semibold text-[var(--color-text-primary)] mb-2.5">
                    {step.title}
                  </h3>

                  <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                    {step.desc}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-[var(--color-border-subtle)] flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                  <span>{isAr ? `المرحلة ${idx + 1} من 3` : `Step ${idx + 1} of 3`}</span>
                  <span className="text-[var(--color-status-green)] font-medium">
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
