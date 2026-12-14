"use client";

import React, { memo } from "react";
import { useLanguage } from "@/i18n";
import { Store, CreditCard, Truck, BarChart3 } from "lucide-react";

export const ValuePillars: React.FC = memo(() => {
  const { t, dir, locale } = useLanguage();
  const isAr = locale === "ar";

  const pillars = [
    {
      index: "01",
      icon: Store,
      tag: isAr ? "المتاجر والقنوات" : "Omnichannel",
      title: t.pillars.card1Title,
      description: t.pillars.card1Description,
      metric: t.pillars.card1Metric,
      metricLabel: t.pillars.card1MetricLabel,
    },
    {
      index: "02",
      icon: CreditCard,
      tag: isAr ? "المدفوعات والتسوية" : "Payments",
      title: t.pillars.card2Title,
      description: t.pillars.card2Description,
      metric: t.pillars.card2Metric,
      metricLabel: t.pillars.card2MetricLabel,
    },
    {
      index: "03",
      icon: Truck,
      tag: isAr ? "الشحن واللوجستيات" : "Logistics",
      title: t.pillars.card3Title,
      description: t.pillars.card3Description,
      metric: t.pillars.card3Metric,
      metricLabel: t.pillars.card3MetricLabel,
    },
    {
      index: "04",
      icon: BarChart3,
      tag: isAr ? "التحليلات المالية" : "Analytics",
      title: t.pillars.card4Title,
      description: t.pillars.card4Description,
      metric: t.pillars.card4Metric,
      metricLabel: t.pillars.card4MetricLabel,
    },
  ];

  return (
    <section id="pillars" dir={dir} className="w-full py-20 sm:py-28 relative border-t border-[var(--color-border-subtle)]">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-[0.78fr_1.22fr] gap-10 lg:gap-16 items-start">
          {/* Editorial Sticky Summary */}
          <div data-reveal className="lg:sticky lg:top-24 space-y-5 text-start">
            <div className="flex items-center gap-2.5">
              <span className="h-px w-7 bg-[var(--color-primary-light)]" aria-hidden="true" />
              <p className="eyebrow !text-[var(--color-primary-light)]">
                {isAr ? "القدرات التشغيلية" : "Core architecture"}
              </p>
            </div>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--color-text-primary)] leading-[1.1]">
              {t.pillars.heading}
            </h2>
            <p className="text-sm sm:text-base text-[var(--color-text-secondary)] leading-relaxed max-w-[44ch]">
              {t.pillars.subhead}
            </p>
            <div className="pt-4 border-t border-[var(--color-border-subtle)] flex items-center gap-6 text-xs text-[var(--color-text-muted)]">
              <span className="font-mono tabular-nums">
                <strong className="text-[var(--color-text-primary)] font-semibold">4</strong>{" "}
                {isAr ? "محاور تشغيل" : "operational pillars"}
              </span>
              <span className="h-3 w-px bg-[var(--color-border)]" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                <strong className="text-[var(--color-status-green)] font-semibold">1</strong>{" "}
                {isAr ? "دفتر موحد" : "unified ledger"}
              </span>
            </div>
          </div>

          {/* Hairline-Divided 2x2 Architectural Matrix */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-border)]">
            {pillars.map((pillar) => {
              const IconComponent = pillar.icon;
              return (
                <article
                  key={pillar.index}
                  data-reveal
                  className="bg-[var(--color-surface)] p-6 sm:p-7 flex flex-col justify-between text-start transition-colors duration-200 hover:bg-[var(--color-surface-elevated)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-6">
                      <span className="inline-flex items-center gap-2">
                        <span className="font-mono text-[10px] text-[var(--color-text-dim)] tabular-nums">
                          {pillar.index}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                          / {pillar.tag}
                        </span>
                      </span>
                      <span className="w-8 h-8 rounded-md bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] flex items-center justify-center text-[var(--color-primary-light)]">
                        <IconComponent className="w-4 h-4" aria-hidden="true" />
                      </span>
                    </div>

                    <h3 className="font-heading text-[17px] font-semibold text-[var(--color-text-primary)] mb-2 leading-snug">
                      {pillar.title}
                    </h3>

                    <p className="text-[13.5px] text-[var(--color-text-secondary)] leading-relaxed">
                      {pillar.description}
                    </p>
                  </div>

                  <div className="mt-7 pt-4 border-t border-[var(--color-border-subtle)] flex items-baseline justify-between gap-3">
                    <span className="numeric text-xl font-semibold text-[var(--color-text-primary)]">
                      {pillar.metric}
                    </span>
                    <span className="text-[11px] text-[var(--color-text-muted)] text-end">
                      {pillar.metricLabel}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
});

ValuePillars.displayName = "ValuePillars";
