"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Boxes,
  ChartNoAxesCombined,
  Monitor,
  ShoppingBag,
  Store,
} from "lucide-react";
import { useLanguage } from "@/i18n";

const icons = [ChartNoAxesCombined, Monitor, Store, ShoppingBag];
const routes = ["/dashboard", "/cashier", "/storefront", "/marketplace"];

export function PlatformExplorer() {
  const { t, dir } = useLanguage();
  const [active, setActive] = useState(0);
  const selected = t.platform.modules[active];
  const Icon = icons[active] || Boxes;

  return (
    <section
      id="platform"
      dir={dir}
      className="relative overflow-hidden px-4 text-[var(--color-text-primary)] sm:px-6 py-12 sm:py-16 max-w-[1320px] mx-auto" // relative px-4 sm:px-6 py-12 sm:py-16 max-w-[1320px] mx-auto
    >
      <div className="">
        <div className="mb-10 max-w-2xl">
          <p className="eyebrow mb-3 text-[var(--color-primary-light)]">
            {t.nav.ecosystem}
          </p>
          <h2 className="font-heading text-3xl font-semibold leading-tight sm:text-4xl">
            {t.platform.heading}
          </h2>
          <p className="mt-4 leading-relaxed text-[var(--color-text-secondary)]">
            {t.platform.description}
          </p>
        </div>

        <div className="grid overflow-hidden rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] lg:grid-cols-[0.8fr_1.2fr]">
          <div
            role="tablist"
            aria-label={t.platform.heading}
            className="flex flex-col border-b border-[var(--color-border)] lg:border-b-0 lg:border-e"
          >
            {t.platform.modules.map((module, index) => {
              const ItemIcon = icons[index] || Boxes;
              return (
                <button
                  key={module.title}
                  id={`platform-tab-${index}`}
                  type="button"
                  role="tab"
                  aria-selected={active === index}
                  aria-controls="platform-panel"
                  onClick={() => setActive(index)}
                  className={`flex min-h-16 items-center gap-3 border-b border-[var(--color-border-subtle)] px-5 py-4 text-start transition-colors last:border-0 hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary-light)] ${active === index ? "bg-[var(--color-surface-elevated)]" : ""}`}
                >
                  <ItemIcon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 ${active === index ? "text-[var(--color-primary-light)]" : "text-[var(--color-text-muted)]"}`}
                  />
                  <span className="font-medium">{module.title}</span>
                </button>
              );
            })}
          </div>

          <div
            id="platform-panel"
            role="tabpanel"
            aria-labelledby={`platform-tab-${active}`}
            className="flex min-h-[310px] flex-col justify-between p-6 sm:p-9"
          >
            <div>
              <div className="mb-8 flex h-12 w-12 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-primary-light)]">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </div>
              <h3 className="font-heading text-2xl font-semibold">
                {selected.title}
              </h3>
              <p className="mt-3 max-w-xl leading-relaxed text-[var(--color-text-secondary)]">
                {selected.description}
              </p>
            </div>
            <Link
              href={routes[active]}
              className="mt-8 inline-flex w-fit items-center gap-2 rounded-md bg-[var(--color-btn-primary-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--color-btn-primary-text)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-light)]"
            >
              {selected.action}
              <ArrowUpRight
                aria-hidden="true"
                className="h-4 w-4 rtl:rotate-[-90deg]"
              />
            </Link>
          </div>
        </div>
        <p className="mt-3 text-xs text-[var(--color-text-muted)]">
          {t.platform.demoNotice}
        </p>
      </div>
    </section>
  );
}
