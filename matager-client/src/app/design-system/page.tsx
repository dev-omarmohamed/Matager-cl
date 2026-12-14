"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleHelp,
  Command,
  Copy,
  Download,
  PackageSearch,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Store,
  Sun,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { LanguageSwitcher, useLanguage } from "@/i18n";
import { ThemeToggle } from "@/theme";

const palette = [
  ["Canvas", "--color-canvas"],
  ["Surface", "--color-surface"],
  ["Elevated", "--color-surface-elevated"],
  ["Primary", "--color-primary"],
  ["Accent", "--color-accent-brass"],
  ["Text", "--color-text-primary"],
  ["Secondary text", "--color-text-secondary"],
  ["Border", "--color-border"],
  ["Success", "--color-status-green"],
  ["Warning", "--color-status-amber"],
  ["Error", "--color-status-red"],
  ["Information", "--color-status-blue"],
] as const;

const sampleRows = [
  { en: "Everyday tote", ar: "حقيبة يومية", code: "BAG-042", stock: 24, state: "success" },
  { en: "Linen overshirt", ar: "قميص كتان", code: "APP-118", stock: 4, state: "warning" },
  { en: "Ceramic bottle", ar: "زجاجة سيراميك", code: "HOM-076", stock: 0, state: "error" },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-b border-[var(--color-border)] py-10 first:pt-0 last:border-0">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 className="font-heading text-xl font-semibold sm:text-2xl">{title}</h2>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-text-muted)]">{id}</span>
      </div>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  const { t, locale, dir } = useLanguage();
  const copy = t.designSystem;
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState("products");
  const [message, setMessage] = useState("");
  const rows = useMemo(() => sampleRows.filter((row) => `${row.en} ${row.ar} ${row.code}`.toLowerCase().includes(query.toLowerCase())), [query]);

  const previewAction = (label: string) => {
    setMessage(`${label} · ${copy.previewAction}`);
    window.setTimeout(() => setMessage(""), 2400);
  };

  return (
    <main dir={dir} className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-canvas)_90%,transparent)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8">
          <Link href="/" className="flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-light)]">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)] font-heading text-sm font-bold text-white">M</span>
            <span className="font-heading text-sm font-semibold">Matager <span className="font-normal text-[var(--color-text-muted)]">/ {copy.title}</span></span>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-8 sm:px-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14 lg:py-12">
        <aside className="hidden lg:block">
          <nav aria-label={copy.title} className="sticky top-24 space-y-1">
            {[copy.colorTokens, copy.typography, copy.controls, copy.fields, copy.patterns, copy.surfaces].map((label, index) => {
              const ids = ["colors", "type", "controls", "fields", "patterns", "surfaces"];
              return <a key={ids[index]} href={`#${ids[index]}`} className="block rounded-md px-3 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]">{label}</a>;
            })}
            <p className="mt-6 border-t border-[var(--color-border)] px-3 pt-4 text-[11px] leading-relaxed text-[var(--color-text-muted)]">{copy.themeInstruction}</p>
          </nav>
        </aside>

        <div className="min-w-0">
          <div className="mb-10 flex flex-col justify-between gap-5 border-b border-[var(--color-border)] pb-8 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-[var(--color-primary-light)]">{copy.foundationVersion}</p>
              <h1 className="font-heading text-3xl font-semibold leading-tight sm:text-5xl">{copy.title}</h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-base">{copy.subtitle}</p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-full border border-[var(--color-border)] px-3 py-1.5 text-[var(--color-text-secondary)]">{copy.english}</span>
              <span className="rounded-full border border-[var(--color-border)] px-3 py-1.5 text-[var(--color-text-secondary)]">{copy.arabic}</span>
            </div>
          </div>

          <Section id="colors" title={copy.colorTokens}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {palette.map(([label, token]) => (
                <button key={token} type="button" onClick={() => { void navigator.clipboard.writeText(token).then(() => { setMessage(`${token} · ${copy.copied}`); window.setTimeout(() => setMessage(""), 2400); }).catch(() => setMessage(token)); }} className="group overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-start transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-light)]">
                  <span className="block h-14 border-b border-[var(--color-border-subtle)]" style={{ background: `var(${token})` }} />
                  <span className="flex items-center justify-between gap-2 p-3">
                <span><span className="block text-xs font-semibold">{label}</span><span className="mt-1 block font-mono text-[9px] text-[var(--color-text-muted)]">{token}</span></span>
                    <Copy className="h-3.5 w-3.5 text-[var(--color-text-muted)] opacity-0 transition-opacity group-hover:opacity-100" />
                  </span>
                </button>
              ))}
            </div>
          </Section>

          <Section id="type" title={copy.typography}>
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-7">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-text-muted)]">Latin · Inter / Plus Jakarta Sans</p>
                <p className="font-heading text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">Commerce, in focus.</p>
                <p className="font-heading text-2xl font-semibold">Section heading</p>
                <p className="text-base leading-relaxed text-[var(--color-text-secondary)]">Readable body copy for operational details, helpful guidance and customer-facing content.</p>
                <p className="font-mono text-sm tabular-nums">EGP 128,450.00 <span className="text-[var(--color-text-muted)]">· ORD-2048</span></p>
              </div>
              <div dir="rtl" className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-start sm:p-7">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-text-muted)]">العربية · IBM Plex Sans Arabic</p>
                <p className="font-heading text-4xl font-semibold leading-[1.3] sm:text-5xl">التجارة بوضوح.</p>
                <p className="font-heading text-2xl font-semibold leading-[1.4]">عنوان القسم</p>
                <p className="text-base leading-[1.8] text-[var(--color-text-secondary)]">نص واضح للتفاصيل التشغيلية والإرشادات والمحتوى الموجه للعملاء.</p>
                <p dir="ltr" className="text-start font-mono text-sm tabular-nums">EGP 128,450.00 <span className="text-[var(--color-text-muted)]">· ORD-2048</span></p>
              </div>
            </div>
          </Section>

          <Section id="controls" title={copy.controls}>
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
              <button type="button" onClick={() => previewAction(copy.primaryAction)} className="inline-flex h-10 items-center gap-2 rounded-md bg-[var(--color-btn-primary-bg)] px-4 text-sm font-semibold text-[var(--color-btn-primary-text)] shadow-[var(--shadow-xs)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-light)]"><Plus className="h-4 w-4" />{copy.primaryAction}</button>
              <button type="button" onClick={() => previewAction(copy.secondaryAction)} className="inline-flex h-10 items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 text-sm font-semibold transition-colors hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-light)]"><Download className="h-4 w-4" />{copy.secondaryAction}</button>
              <button type="button" onClick={() => previewAction(copy.destructiveAction)} className="inline-flex h-10 items-center gap-2 rounded-md border border-[var(--color-status-red-border)] px-4 text-sm font-semibold text-[var(--color-status-red)] transition-colors hover:bg-[var(--color-status-red-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-status-red)]"><X className="h-4 w-4" />{copy.destructiveAction}</button>
              <button type="button" disabled className="inline-flex h-10 items-center gap-2 rounded-md border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-text-muted)] opacity-60"><Settings2 className="h-4 w-4" />{copy.disabledAction}</button>
              {message && <span role="status" className="text-xs text-[var(--color-text-secondary)]">{message}</span>}
            </div>
          </Section>

          <Section id="fields" title={copy.fields}>
            <div className="grid gap-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:grid-cols-2 sm:p-7">
              <label className="block text-xs font-semibold">{copy.searchPlaceholder}
                <span className="relative mt-2 block"><Search aria-hidden="true" className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={copy.searchPlaceholder} className="h-11 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] ps-10 pe-3 text-sm font-normal placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary-light)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_22%,transparent)]" /></span>
              </label>
              <label className="block text-xs font-semibold">{copy.sampleNavigation}
                <span className="relative mt-2 block"><select defaultValue="products" className="h-11 w-full appearance-none rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 text-sm font-normal focus:border-[var(--color-primary-light)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_22%,transparent)]"><option value="products">{copy.productsTab}</option><option value="orders">{copy.ordersTab}</option><option value="customers">{copy.customers}</option></select><ChevronDown aria-hidden="true" className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" /></span>
              </label>
            </div>
          </Section>

          <Section id="patterns" title={copy.patterns}>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(260px,0.6fr)]">
              <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] p-4 sm:px-5">
                  <div><h3 className="text-sm font-semibold">{copy.sampleNavigation}</h3><p className="mt-1 text-xs text-[var(--color-text-muted)]">{copy.sampleNavigationBody}</p></div>
                  <div role="tablist" aria-label={copy.patterns} className="flex rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] p-1">
                    {[{ id: "products", label: copy.productsTab }, { id: "orders", label: copy.ordersTab }].map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)} className={`rounded px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${activeTab === tab.id ? "bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] shadow-[var(--shadow-xs)]" : "text-[var(--color-text-muted)]"}`}>{tab.label}</button>)}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-[500px] text-start text-xs">
                    <thead className="bg-[var(--color-surface-elevated)] text-[10px] uppercase tracking-[0.08em] text-[var(--color-text-muted)]"><tr><th className="px-5 py-3">{activeTab === "products" ? copy.product : copy.order}</th><th className="px-4 py-3">{copy.sku}</th><th className="px-4 py-3 text-end">{copy.stock}</th><th className="px-5 py-3">{copy.status}</th></tr></thead>
                    <tbody className="divide-y divide-[var(--color-border-subtle)]">{rows.map((row) => <tr key={row.code} className="transition-colors hover:bg-[var(--color-surface-hover)]"><td className="px-5 py-3.5 font-semibold">{activeTab === "products" ? locale === "ar" ? row.ar : row.en : `ORD-${row.code.slice(-3)}`}</td><td dir="ltr" className="px-4 py-3.5 text-start font-mono text-[var(--color-text-muted)]">{row.code}</td><td className="px-4 py-3.5 text-end font-mono tabular-nums">{row.stock}</td><td className="px-5 py-3.5"><span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-semibold ${row.state === "success" ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]" : row.state === "warning" ? "border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)]" : "border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{row.state === "success" ? copy.inStock : row.state === "warning" ? copy.lowStock : copy.outOfStock}</span></td></tr>)}</tbody>
                  </table>
                  {rows.length === 0 && <div className="p-8 text-center text-xs text-[var(--color-text-muted)]">{copy.noMatches}</div>}
                </div>
              </div>

              <div className="space-y-3">
                <div role="status" className="flex gap-3 rounded-lg border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] p-4"><ShieldCheck className="h-4 w-4 shrink-0 text-[var(--color-status-green)]" /><span className="text-xs font-medium">{copy.success}</span></div>
                <div role="status" className="flex gap-3 rounded-lg border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] p-4"><CircleHelp className="h-4 w-4 shrink-0 text-[var(--color-status-amber)]" /><span className="text-xs font-medium">{copy.attention}</span></div>
                <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-5"><div className="mb-4 flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--color-status-blue-bg)] text-[var(--color-status-blue)]"><PackageSearch className="h-4 w-4" /></span><h3 className="text-sm font-semibold">{copy.emptyState}</h3></div><p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">{copy.emptyStateBody}</p><button type="button" onClick={() => setQuery("")} className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary-light)]">{copy.retry}<ArrowUpRight className="h-3.5 w-3.5" /></button></div>
              </div>
            </div>
          </Section>

          <Section id="surfaces" title={copy.surfaces}>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {["canvas", "surface", "elevated", "active"].map((surface, index) => <div key={surface} className={`rounded-xl border border-[var(--color-border)] p-3 ${index === 0 ? "bg-[var(--color-canvas)]" : index === 1 ? "bg-[var(--color-surface)]" : index === 2 ? "bg-[var(--color-surface-elevated)]" : "bg-[var(--color-surface-hover)]"}`}><div className="mb-5 flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-text-muted)]">{surface}</span><span className="h-2 w-2 rounded-full bg-[var(--color-primary-light)]" /></div><div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3"><div className="flex items-center gap-2"><span className="h-7 w-7 rounded-md bg-[var(--color-status-blue-bg)]" /><div><div className="h-2 w-20 rounded bg-[var(--color-text-secondary)] opacity-60" /><div className="mt-1.5 h-1.5 w-14 rounded bg-[var(--color-text-muted)] opacity-40" /></div></div></div></div>)}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-xs text-[var(--color-text-secondary)]">
              <span className="flex items-center gap-2"><Store className="h-4 w-4 text-[var(--color-primary-light)]" />{copy.sampleNavigation}</span><span className="text-[var(--color-border-hover)]">/</span><span className="flex items-center gap-2"><Users className="h-4 w-4" />{copy.customers}</span><span className="ms-auto flex items-center gap-1.5 font-mono text-[10px] text-[var(--color-status-green)]"><TrendingUp className="h-3.5 w-3.5" />{copy.connected}</span><Wallet className="h-4 w-4 text-[var(--color-text-muted)]" /><Command className="h-4 w-4 text-[var(--color-text-muted)]" />
            </div>
          </Section>
          <footer className="flex items-center justify-between py-8 text-[11px] text-[var(--color-text-muted)]"><span>Matager EG · {copy.title}</span><button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="rounded px-2 py-1 hover:text-[var(--color-text-primary)]">↑</button></footer>
        </div>
      </div>
    </main>
  );
}
