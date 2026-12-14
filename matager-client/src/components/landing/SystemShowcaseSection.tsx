"use client";

import React from "react";
import { useLanguage } from "@/i18n";
import { Marquee } from "@/components/ui/Marquee";
import {
  SHOWCASE_ROW_1_SCREENS,
  SHOWCASE_ROW_2_MODALS,
  ShowcaseSlot,
} from "@/config/system-showcase.config";
import { ArrowUpRight, AppWindow, Monitor } from "lucide-react";

type PreviewKind = "grid" | "chart" | "table" | "ledger" | "form" | "tiers" | "payment" | "qr" | "chips";

const PREVIEW_BY_ID: Record<string, PreviewKind> = {
  screen_storefront: "grid",
  screen_dashboard: "chart",
  screen_pos: "table",
  screen_inventory: "table",
  screen_wholesaler: "tiers",
  screen_ledger: "ledger",
  modal_auth: "form",
  modal_wholesale_inquiry: "form",
  modal_plan_calculator: "tiers",
  modal_pos_payment: "payment",
  modal_download_app: "qr",
  modal_product_variants: "chips",
};

const bar = "rounded-[2px] bg-[var(--color-border-hover)]";
const accentBar = "rounded-[2px] bg-[var(--color-primary-light)]";

/* ── Compact, CSS-only product previews (no image assets required) ── */

const GridPreview: React.FC = () => (
  <div className="grid h-full grid-cols-3 gap-2">
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <div
        key={i}
        className="flex flex-col gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-1.5"
      >
        <div className="flex-1 rounded-[2px] bg-[var(--color-surface-hover)]" />
        <div className="h-1.5 w-4/5 rounded-[2px] bg-[var(--color-border-hover)]" />
        <div className="h-1.5 w-1/2 rounded-[2px] bg-[color-mix(in_srgb,var(--color-primary-light)_45%,transparent)]" />
      </div>
    ))}
  </div>
);

const ChartPreview: React.FC = () => (
  <div className="flex h-full flex-col gap-2">
    <div className="flex items-center justify-between">
      <div className="h-1.5 w-16 rounded-[2px] bg-[var(--color-border-hover)]" />
      <div className="h-1.5 w-8 rounded-[2px] bg-[color-mix(in_srgb,var(--color-status-green)_60%,transparent)]" />
    </div>
    <div className="flex flex-1 items-end gap-1.5">
      {[38, 55, 44, 68, 52, 82, 64, 92, 74, 88].map((h, i) => (
        <span
          key={i}
          className={`${i > 6 ? "bg-[var(--color-primary-light)]" : "bg-[var(--color-border-hover)]"} flex-1 rounded-[2px]`}
          style={{ height: `${h}%` }}
        />
      ))}
    </div>
  </div>
);

const TablePreview: React.FC = () => (
  <div className="flex h-full flex-col divide-y divide-[var(--color-border-subtle)]">
    {[0, 1, 2, 3].map((i) => (
      <div key={i} className="flex flex-1 items-center gap-2">
        <div className="h-3.5 w-3.5 shrink-0 rounded-[3px] bg-[var(--color-surface-hover)]" />
        <div className="h-1.5 flex-1 rounded-[2px] bg-[var(--color-border-hover)]" />
        <div className="h-1.5 w-8 rounded-[2px] bg-[var(--color-border-hover)]" />
        <div className={`h-1.5 w-6 rounded-[2px] ${i % 2 === 0 ? "bg-[color-mix(in_srgb,var(--color-status-green)_55%,transparent)]" : "bg-[color-mix(in_srgb,var(--color-status-amber)_55%,transparent)]"}`} />
      </div>
    ))}
  </div>
);

const LedgerPreview: React.FC = () => (
  <div className="flex h-full flex-col justify-between">
    {[0, 1, 2, 3].map((i) => (
      <div key={i} className="flex items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] py-1 last:border-0">
        <div className="h-1.5 w-14 rounded-[2px] bg-[var(--color-border-hover)]" />
        <div className={`h-1.5 w-10 rounded-[2px] ${i === 2 ? "bg-[color-mix(in_srgb,var(--color-status-red)_55%,transparent)]" : "bg-[color-mix(in_srgb,var(--color-text-muted)_40%,transparent)]"}`} />
      </div>
    ))}
    <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-1.5">
      <div className="h-1.5 w-8 rounded-[2px] bg-[var(--color-border-hover)]" />
      <div className="h-2 w-12 rounded-[2px] bg-[var(--color-primary-light)]" />
    </div>
  </div>
);

const FormPreview: React.FC = () => (
  <div className="flex h-full flex-col gap-2">
    <div className="h-2 w-24 rounded-[2px] bg-[var(--color-border-hover)]" />
    <div className="h-5 rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface)]" />
    <div className="h-5 rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface)]" />
    <div className="mt-auto flex items-center gap-2">
      <div className="h-5 flex-1 rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface)]" />
      <div className="h-5 w-14 rounded-[3px] bg-[var(--color-primary)]" />
    </div>
  </div>
);

const TiersPreview: React.FC = () => (
  <div className="flex h-full flex-col gap-1.5">
    {[
      { w: "w-10", accent: false },
      { w: "w-14", accent: true },
      { w: "w-12", accent: false },
    ].map((row, i) => (
      <div
        key={i}
        className={`flex flex-1 items-center justify-between rounded-[3px] border px-2 ${
          row.accent
            ? "border-[color-mix(in_srgb,var(--color-primary-light)_45%,transparent)] bg-[color-mix(in_srgb,var(--color-primary)_10%,transparent)]"
            : "border-[var(--color-border-subtle)] bg-[var(--color-surface)]"
        }`}
      >
        <div className={`h-1.5 ${row.w} rounded-[2px] bg-[var(--color-border-hover)]`} />
        <div className={`h-1.5 w-6 rounded-[2px] ${row.accent ? "bg-[var(--color-primary-light)]" : "bg-[var(--color-border-hover)]"}`} />
      </div>
    ))}
  </div>
);

const PaymentPreview: React.FC = () => (
  <div className="flex h-full flex-col gap-2">
    <div className="grid flex-1 grid-cols-2 gap-1.5">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className={`flex items-center justify-center rounded-[3px] border ${
            i === 0
              ? "border-[var(--color-primary)] bg-[var(--color-primary)]"
              : "border-[var(--color-border)] bg-[var(--color-surface)]"
          }`}
        >
          <div className={`h-1.5 w-6 rounded-[2px] ${i === 0 ? "bg-white/80" : "bg-[var(--color-border-hover)]"}`} />
        </div>
      ))}
    </div>
    <div className="flex items-center justify-between rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5">
      <div className="h-1.5 w-8 rounded-[2px] bg-[var(--color-border-hover)]" />
      <div className="h-2 w-10 rounded-[2px] bg-[color-mix(in_srgb,var(--color-status-green)_70%,transparent)]" />
    </div>
  </div>
);

const QrPreview: React.FC = () => (
  <div className="flex h-full flex-col items-center justify-center gap-2">
    <div className="grid grid-cols-5 gap-0.5 rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5">
      {Array.from({ length: 25 }).map((_, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-[1px] ${
            [0, 1, 2, 5, 6, 10, 12, 14, 18, 20, 21, 24].includes(i)
              ? "bg-[var(--color-text-primary)]"
              : "bg-transparent"
          }`}
        />
      ))}
    </div>
    <div className="h-1.5 w-16 rounded-[2px] bg-[var(--color-border-hover)]" />
  </div>
);

const ChipsPreview: React.FC = () => (
  <div className="flex h-full flex-col gap-2">
    <div className="h-1.5 w-20 rounded-[2px] bg-[var(--color-border-hover)]" />
    <div className="flex flex-wrap gap-1.5">
      {["w-10", "w-12", "w-8", "w-11", "w-9"].map((w, i) => (
        <div
          key={i}
          className={`h-5 ${w} rounded-[3px] border ${
            i === 1
              ? "border-[var(--color-primary-light)] bg-[color-mix(in_srgb,var(--color-primary)_12%,transparent)]"
              : "border-[var(--color-border)] bg-[var(--color-surface)]"
          }`}
        />
      ))}
    </div>
    <div className="mt-auto flex items-center justify-between rounded-[3px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5">
      <div className="h-1.5 w-10 rounded-[2px] bg-[var(--color-border-hover)]" />
      <div className="h-1.5 w-6 rounded-[2px] bg-[color-mix(in_srgb,var(--color-primary-light)_70%,transparent)]" />
    </div>
  </div>
);

const PREVIEWS: Record<PreviewKind, React.FC> = {
  grid: GridPreview,
  chart: ChartPreview,
  table: TablePreview,
  ledger: LedgerPreview,
  form: FormPreview,
  tiers: TiersPreview,
  payment: PaymentPreview,
  qr: QrPreview,
  chips: ChipsPreview,
};

export const SystemShowcaseSection: React.FC = () => {
  const { locale, dir } = useLanguage();
  const isAr = locale === "ar";

  const renderSlotCard = (slot: ShowcaseSlot, isModalTrack: boolean = false) => {
    const title = isAr ? slot.titleAr : slot.titleEn;
    const category = isAr ? slot.categoryAr : slot.categoryEn;
    const Preview = PREVIEWS[PREVIEW_BY_ID[slot.id] ?? "table"];

    return (
      <div
        key={slot.id}
        dir={dir}
        className="group flex h-[220px] w-[340px] shrink-0 select-none flex-col justify-between overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-start transition-colors duration-200 hover:border-[var(--color-border-hover)] sm:h-[270px] sm:w-[440px] md:h-[290px] md:w-[480px]"
      >
        {/* Window chrome */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[color-mix(in_srgb,var(--color-status-red)_55%,transparent)]" aria-hidden="true" />
            <span className="h-2 w-2 rounded-full bg-[color-mix(in_srgb,var(--color-status-amber)_55%,transparent)]" aria-hidden="true" />
            <span className="h-2 w-2 rounded-full bg-[color-mix(in_srgb,var(--color-status-green)_55%,transparent)]" aria-hidden="true" />
            <span className="ms-2 max-w-[190px] truncate text-[10px] font-semibold text-[var(--color-text-secondary)] sm:max-w-[220px] sm:text-[11px]">
              {title}
            </span>
          </div>
          <span className="shrink-0 font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-[var(--color-text-muted)]">
            {slot.tag}
          </span>
        </div>

        {/* Preview body */}
        <div className="relative flex min-h-0 flex-1 flex-col bg-[var(--color-canvas)] p-3 sm:p-4">
          <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-primary-light)]">
                {isModalTrack ? (
                  <AppWindow className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </span>
              <span className="truncate text-[10px] text-[var(--color-text-muted)] sm:text-[11px]">
                {category}
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.08em] text-[var(--color-status-green)]">
              {isAr ? "معاينة" : "Preview"}
            </span>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            <Preview />
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      id="system-showcase"
      dir={dir}
      aria-label={isAr ? "معرض شاشات وتطبيقات المنظومة" : "Matager System Screenshots Gallery"}
      className="relative w-full overflow-hidden py-16 sm:py-24"
    >
      <div className="mx-auto mb-10 max-w-[1240px] px-4 text-center sm:mb-14 sm:px-6">
        <p className="eyebrow mb-3 !text-[var(--color-primary-light)]">
          {isAr ? "سطح واحد لكل عملية" : "One surface, every operation"}
        </p>
        <h2 className="mb-3 font-heading text-3xl font-semibold leading-[1.12] tracking-[-0.03em] text-[var(--color-text-primary)] sm:text-4xl md:text-5xl">
          {isAr ? "منظومة واحدة. كل الشاشات." : "One unified system. Every screen."}
        </h2>
        <p className="mx-auto max-w-[680px] text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-base">
          {isAr
            ? "واجهات المتجر ولوحة تحكم التاجر ونظام الكاشير ونوافذ العمليات اللحظية — مبنية على نفس دفتر البيانات."
            : "Illustrative views of storefront, merchant operations, POS checkout and wholesale workflows."}
        </p>
      </div>

      <div className="space-y-5 sm:space-y-6">
        <Marquee speed={30} direction="left" gap={20} pauseOnHover={true} ariaLabel="System core screens scrolling gallery">
          {SHOWCASE_ROW_1_SCREENS.map((slot) => renderSlotCard(slot, false))}
        </Marquee>

        <Marquee speed={30} direction="right" gap={20} pauseOnHover={true} ariaLabel="Modals and control surfaces scrolling gallery">
          {SHOWCASE_ROW_2_MODALS.map((slot) => renderSlotCard(slot, true))}
        </Marquee>
      </div>

      <div className="mx-auto mt-10 flex max-w-[1240px] items-center justify-center gap-2 px-4 text-[11px] text-[var(--color-text-muted)]">
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{isAr ? "معاينات توضيحية ببيانات تجريبية، وليست جلسات فعلية من المنصة." : "Illustrative previews with sample data, not live application sessions."}</span>
      </div>
    </section>
  );
};

