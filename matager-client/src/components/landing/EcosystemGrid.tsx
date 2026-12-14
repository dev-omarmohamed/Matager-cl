"use client";

import React, { memo } from "react";
import { useLanguage } from "@/i18n";
import {
  Users,
  Store,
  Layers,
  FileCheck2,
  Navigation,
  BrainCircuit,
  CheckCircle2,
} from "lucide-react";

export const EcosystemGrid: React.FC = memo(() => {
  const { t, dir, locale } = useLanguage();
  const isAr = locale === "ar";

  const modules = [
    { title: t.ecosystem.mod1Title, desc: t.ecosystem.mod1Desc, icon: Users, span: "lg:col-span-2" },
    { title: t.ecosystem.mod2Title, desc: t.ecosystem.mod2Desc, icon: Store, span: "lg:col-span-1" },
    { title: t.ecosystem.mod3Title, desc: t.ecosystem.mod3Desc, icon: Layers, span: "lg:col-span-1" },
    { title: t.ecosystem.mod4Title, desc: t.ecosystem.mod4Desc, icon: FileCheck2, span: "lg:col-span-2" },
    { title: t.ecosystem.mod5Title, desc: t.ecosystem.mod5Desc, icon: Navigation, span: "lg:col-span-1" },
    { title: t.ecosystem.mod6Title, desc: t.ecosystem.mod6Desc, icon: BrainCircuit, span: "lg:col-span-2" },
  ];

  return (
    <section id="ecosystem" dir={dir} className="w-full py-20 sm:py-28 relative">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6">
        <div
          data-reveal
          className="grid gap-6 md:grid-cols-[1fr_0.85fr] md:items-end border-b border-[var(--color-border)] pb-8 mb-10"
        >
          <div>
            <p className="eyebrow !text-[var(--color-primary-light)] mb-3">
              {isAr ? "منظومة الأعمال المتكاملة" : "Complete Commerce Suite"}
            </p>
            <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--color-text-primary)] leading-[1.12]">
              {t.ecosystem.heading}
            </h2>
          </div>
          <p className="text-sm sm:text-base text-[var(--color-text-secondary)] leading-relaxed max-w-[54ch]">
            {t.ecosystem.subhead}
          </p>
        </div>

        {/* Asymmetric 3-Column Bento Ledger Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-border)]">
          {modules.map((mod, idx) => {
            const Icon = mod.icon;
            return (
              <div
                key={idx}
                data-reveal
                className={`bg-[var(--color-surface)] p-6 sm:p-7 flex flex-col justify-between text-start transition-colors duration-200 hover:bg-[var(--color-surface-elevated)] ${mod.span}`}
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="w-9 h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex items-center justify-center text-[var(--color-primary-light)]">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold text-[var(--color-status-green)]">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isAr ? "مدمج" : "Included"}</span>
                    </span>
                  </div>

                  <h3 className="font-heading text-[17px] font-semibold text-[var(--color-text-primary)] mb-2">
                    {mod.title}
                  </h3>

                  <p className="text-[13.5px] text-[var(--color-text-secondary)] leading-relaxed max-w-[54ch]">
                    {mod.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
});

EcosystemGrid.displayName = "EcosystemGrid";
