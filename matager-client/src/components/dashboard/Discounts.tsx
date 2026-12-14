"use client";

import React, { useState } from "react";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { useDashboardModal } from "@/components/dashboard/DashboardModalContext";
import { useDash } from "@/lib/useDash";
import { normalizeSearchText } from "@/lib/dashboard-search";
import { btnPrimary, btnIcon, btnIconDanger } from "./ui/styles";

export const Discounts: React.FC<{ externalFilter?: string }> = ({
  externalFilter = "",
}) => {
  const { t, tr } = useDash();
  const { discounts, addDiscount, removeDiscount } = useStoreOwnerData();
  const { openCrudModal } = useDashboardModal();
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const matchesNeedle = (d: (typeof discounts)[number], raw: string) => {
    const n = normalizeSearchText(raw);
    if (!n) return true;
    return (
      normalizeSearchText(d.code).includes(n) ||
      normalizeSearchText(d.discount).includes(n) ||
      normalizeSearchText(d.status).includes(n)
    );
  };

  const list = discounts.filter(
    (d) => matchesNeedle(d, externalFilter) && matchesNeedle(d, search)
  );

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      /* ignore clipboard errors */
    }
  };

  const openCreate = () =>
    openCrudModal({
      mode: "create",
      entity: "discount",
      title: tr("Create New Discount Code", "إنشاء كود خصم جديد"),
      fields: [
        { name: "code", label: tr("Promo Code", "كود الخصم (البروموكود)"), required: true, placeholder: "e.g. SUMMER25" },
        {
          name: "type",
          label: tr("Discount Type", "نوع الخصم"),
          type: "select",
          defaultValue: "percentage",
          options: [
            { label: tr("Percentage (%)", "نسبة مئوية (%)"), value: "percentage" },
            { label: tr("Fixed Amount (EGP)", "مبلغ ثابت (ج.م)"), value: "fixed" },
          ],
        },
        { name: "value", label: tr("Discount Value", "قيمة الخصم"), type: "number", required: true, placeholder: "25" },
        { name: "maxUsage", label: tr("Max Usage Limit", "الحد الأقصى للاستخدام"), type: "number", defaultValue: 100, placeholder: "100" },
        { name: "expires", label: tr("Expiration Date", "تاريخ الانتهاء"), placeholder: "YYYY-MM-DD" },
      ],
      onSubmit: async (d) => {
        const val = Number(d.value) || 10;
        await addDiscount({
          code: d.code.toUpperCase(),
          discount: d.type === "fixed" ? `${val} EGP Off` : `${val}% Off`,
          type: d.type || "percentage",
          value: val,
          maxUsage: Number(d.maxUsage) || 100,
          expires: d.expires || "2026-12-31",
          status: "Active",
        });
      },
    });

  const openDelete = (d: any) =>
    openCrudModal({
      mode: "delete",
      entity: "discount",
      title: tr(`Confirm Deleting Discount ${d.code}`, `تأكيد حذف كود الخصم ${d.code}`),
      initialData: { id: d.id, name: `${d.code} (${d.discount})` },
      onDelete: async () => {
        await removeDiscount(d.id);
      },
    });

  return (
    <section className="rounded-[var(--radius-cards)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-glass-card)] overflow-hidden">
      {/* Header */}
      <header className="px-4 sm:px-5 py-4 border-b border-[var(--color-border-subtle)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center bg-[color-mix(in_srgb,var(--color-primary-light)_10%,transparent)] text-[var(--color-primary-light)]">
            <i className="bi bi-percent text-base" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold font-heading text-[var(--color-text-primary)] truncate">
                {t.discounts.title}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]">
                {discounts.length}
              </span>
            </div>
            <p className="text-xs text-[var(--color-text-muted)] truncate mt-0.5">
              {t.discounts.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {discounts.length > 3 && (
            <div className="relative hidden sm:block w-52">
              <i
                className="bi bi-search absolute start-3 top-1/2 -translate-y-1/2 text-xs text-[var(--color-text-muted)] pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.discounts.searchPlaceholder}
                className="w-full rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border)] py-1.5 ps-8 pe-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-primary-light)]"
              />
            </div>
          )}
          <button
            type="button"
            onClick={openCreate}
            className={btnPrimary}
            aria-label={t.discounts.createNew}
          >
            <i className="bi bi-plus-lg" aria-hidden="true" />
            <span className="hidden sm:inline">{t.discounts.createNew}</span>
          </button>
        </div>
      </header>

      {/* Body */}
      {list.length === 0 ? (
        <div className="px-6 py-10 flex flex-col items-center justify-center text-center gap-2">
          <span className="w-11 h-11 rounded-[var(--radius-cards)] flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)]">
            <i className="bi bi-percent text-lg" aria-hidden="true" />
          </span>
          <p className="text-sm font-bold text-[var(--color-text-primary)]">
            {tr("No discount codes yet", "لا توجد أكواد خصم بعد")}
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">
            {tr("Create promo codes to boost conversions and reward loyal customers.", "أنشئ أكواد خصم لزيادة المبيعات ومكافأة عملائك.")}
          </p>
        </div>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-surface-elevated)_50%,transparent)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="py-2.5 px-4 text-start font-semibold">{tr("Promo Code", "كود الخصم")}</th>
                  <th className="py-2.5 px-4 text-start font-semibold">{tr("Benefit", "قيمة الخصم")}</th>
                  <th className="py-2.5 px-4 text-start font-semibold">{tr("Redemptions", "الاستخدام")}</th>
                  <th className="py-2.5 px-4 text-start font-semibold">{tr("Expires", "تاريخ الانتهاء")}</th>
                  <th className="py-2.5 px-4 text-start font-semibold">{tr("Status", "الحالة")}</th>
                  <th className="py-2.5 px-4 text-end font-semibold w-[96px]">{tr("Actions", "إجراءات")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {list.map((d) => {
                  const used = Number(d.usageCount) || 0;
                  const max = Math.max(1, Number(d.maxUsage) || 100);
                  const pct = Math.min(100, Math.round((used / max) * 100));
                  const active = String(d.status).toLowerCase() === "active";

                  return (
                    <tr key={d.id} className="hover:bg-[color-mix(in_srgb,var(--color-surface-elevated)_40%,transparent)] transition-colors">
                      <td className="py-3 px-4 align-middle whitespace-nowrap">
                        <span
                          dir="ltr"
                          className="inline-flex items-center px-2.5 py-1 rounded-lg font-mono text-xs font-bold bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[var(--color-text-primary)]"
                        >
                          {d.code}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-middle text-xs font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                        {d.discount}
                      </td>
                      <td className="py-3 px-4 align-middle whitespace-nowrap">
                        <div className="flex flex-col gap-1 w-32">
                          <span className="text-[11px] font-medium text-[var(--color-text-secondary)] tabular-nums">
                            {d.usage} ({pct}%)
                          </span>
                          <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--color-surface-elevated)]">
                            <div
                              className="h-full rounded-full bg-[var(--color-primary-light)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 align-middle text-xs text-[var(--color-text-secondary)] tabular-nums whitespace-nowrap">
                        {d.expires}
                      </td>
                      <td className="py-3 px-4 align-middle whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                            active
                              ? "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)]"
                              : "text-[var(--color-status-amber)] bg-[var(--color-status-amber-bg)] border-[var(--color-status-amber-border)]"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              active ? "bg-[var(--color-status-green)]" : "bg-[var(--color-status-amber)]"
                            }`}
                          />
                          {d.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-middle text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void copyCode(d.id, d.code)}
                            className={btnIcon}
                            title={tr("Copy code", "نسخ الكود")}
                            aria-label={tr("Copy code", "نسخ الكود")}
                          >
                            <i
                              className={`bi ${copiedId === d.id ? "bi-check2 text-[var(--color-status-green)]" : "bi-copy"}`}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDelete(d)}
                            className={btnIconDanger}
                            title={tr("Delete discount", "حذف الخصم")}
                            aria-label={tr("Delete", "حذف")}
                          >
                            <i className="bi bi-trash3" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="md:hidden divide-y divide-[var(--color-border-subtle)]">
            {list.map((d) => {
              const active = String(d.status).toLowerCase() === "active";
              return (
                <li key={d.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span dir="ltr" className="font-mono text-xs font-bold text-[var(--color-text-primary)]">
                        {d.code}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          active
                            ? "text-[var(--color-status-green)] bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)]"
                            : "text-[var(--color-status-amber)] bg-[var(--color-status-amber-bg)] border-[var(--color-status-amber-border)]"
                        }`}
                      >
                        {d.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                      {d.discount} · {d.usage} {tr("used", "استخدام")} · {d.expires}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void copyCode(d.id, d.code)}
                      className={btnIcon}
                      aria-label={tr("Copy code", "نسخ الكود")}
                    >
                      <i className={`bi ${copiedId === d.id ? "bi-check2 text-[var(--color-status-green)]" : "bi-copy"}`} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDelete(d)}
                      className={btnIconDanger}
                      aria-label={tr("Delete", "حذف")}
                    >
                      <i className="bi bi-trash3" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
};
