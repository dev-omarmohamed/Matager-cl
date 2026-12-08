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
    { title: t.ecosystem.mod1Title, desc: t.ecosystem.mod1Desc, icon: Users },
    { title: t.ecosystem.mod2Title, desc: t.ecosystem.mod2Desc, icon: Store },
    { title: t.ecosystem.mod3Title, desc: t.ecosystem.mod3Desc, icon: Layers },
    { title: t.ecosystem.mod4Title, desc: t.ecosystem.mod4Desc, icon: FileCheck2 },
    { title: t.ecosystem.mod5Title, desc: t.ecosystem.mod5Desc, icon: Navigation },
    { title: t.ecosystem.mod6Title, desc: t.ecosystem.mod6Desc, icon: BrainCircuit },
  ];

  return (
    <section id="ecosystem" dir={dir} className="w-full py-20 sm:py-24 relative">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div data-reveal className="text-center max-w-[740px] mx-auto mb-12 sm:mb-16">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary-light)] mb-3">
            {isAr ? "منظومة الأعمال المتكاملة" : "Complete Commerce Suite"}
          </p>
          <h2 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] mb-4 leading-[1.18]">
            {t.ecosystem.heading}
          </h2>
          <p className="text-sm sm:text-base text-[var(--color-text-secondary)] leading-relaxed max-w-[640px] mx-auto">
            {t.ecosystem.subhead}
          </p>
        </div>

        {/* Scannable 3x2 Enterprise Module Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {modules.map((mod, idx) => {
            const Icon = mod.icon;
            return (
              <div
                key={idx}
                data-reveal
                className="carbon-card p-6 flex flex-col justify-between text-start hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-10 h-10 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex items-center justify-center text-[var(--color-primary-light)]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-status-green)]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isAr ? "مدمج" : "Included"}</span>
                    </span>
                  </div>

                  <h3 className="font-heading text-[17px] font-semibold text-[var(--color-text-primary)] mb-2">
                    {mod.title}
                  </h3>

                  <p className="text-[13.5px] text-[var(--color-text-secondary)] leading-relaxed">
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
