"use client";

import React, { memo } from "react";
import { useLanguage } from "@/i18n";
import { Store, CreditCard, Truck, BarChart3 } from "lucide-react";

export const ValuePillars: React.FC = memo(() => {
  const { t, dir, locale } = useLanguage();
  const isAr = locale === "ar";

  const pillars = [
    {
      icon: Store,
      tag: isAr ? "المتاجر والقنوات" : "Omnichannel",
      title: t.pillars.card1Title,
      description: t.pillars.card1Description,
      metric: t.pillars.card1Metric,
      metricLabel: t.pillars.card1MetricLabel,
    },
    {
      icon: CreditCard,
      tag: isAr ? "المدفوعات والتسوية" : "Payments",
      title: t.pillars.card2Title,
      description: t.pillars.card2Description,
      metric: t.pillars.card2Metric,
      metricLabel: t.pillars.card2MetricLabel,
    },
    {
      icon: Truck,
      tag: isAr ? "الشحن واللوجستيات" : "Logistics",
      title: t.pillars.card3Title,
      description: t.pillars.card3Description,
      metric: t.pillars.card3Metric,
      metricLabel: t.pillars.card3MetricLabel,
    },
    {
      icon: BarChart3,
      tag: isAr ? "التحليلات المالية" : "Analytics",
      title: t.pillars.card4Title,
      description: t.pillars.card4Description,
      metric: t.pillars.card4Metric,
      metricLabel: t.pillars.card4MetricLabel,
    },
  ];

  return (
    <section id="pillars" dir={dir} className="w-full py-20 sm:py-24 relative">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div data-reveal className="text-center max-w-[740px] mx-auto mb-12 sm:mb-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary-light)] mb-3">
            {isAr ? "الركائز الأساسية" : "Core Capabilities"}
          </p>
          <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] mb-4 leading-[1.18]">
            {t.pillars.heading}
          </h2>
          <p className="text-sm sm:text-base text-[var(--color-text-secondary)] leading-relaxed max-w-[620px] mx-auto">
            {t.pillars.subhead}
          </p>
        </div>

        {/* Clean 2x2 / 4-Column Business Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {pillars.map((pillar, idx) => {
            const IconComponent = pillar.icon;
            return (
              <div
                key={idx}
                data-reveal
                className="carbon-card p-6 flex flex-col justify-between text-start hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <div className="w-10 h-10 rounded-xl bg-[var(--color-status-blue-bg)] border border-[var(--color-status-blue-border)] flex items-center justify-center text-[var(--color-primary-light)]">
                      <IconComponent className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]">
                      {pillar.tag}
                    </span>
                  </div>

                  <h3 className="font-heading text-[17px] font-semibold text-[var(--color-text-primary)] mb-2 leading-snug">
                    {pillar.title}
                  </h3>

                  <p className="text-[13.5px] text-[var(--color-text-secondary)] leading-relaxed">
                    {pillar.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-[var(--color-border-subtle)] flex items-baseline justify-between gap-2">
                  <span className="text-lg font-heading font-bold text-[var(--color-text-primary)] tabular-nums">
                    {pillar.metric}
                  </span>
                  <span className="text-[11px] text-[var(--color-text-muted)] text-end">
                    {pillar.metricLabel}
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

ValuePillars.displayName = "ValuePillars";
