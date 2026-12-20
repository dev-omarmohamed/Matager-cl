"use client";

import React, { useEffect, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, Lock, RefreshCw, X } from "lucide-react";
import { useDashboardLanguage } from "@/lib/i18n";
import {
  CashMovementType,
  PosCashMovement,
  PosShift,
  PosShiftSummary,
  posApi,
} from "@/lib/pos-api";

interface PosShiftModalProps {
  storeId: string;
  shift: PosShift;
  currency: string;
  blindShiftClose?: boolean;
  onShiftClosed: () => void;
  onClose: () => void;
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-surface)]";

const monoLabel = "font-mono text-[9.5px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]";

export const PosShiftModal: React.FC<PosShiftModalProps> = ({
  storeId,
  shift,
  currency,
  blindShiftClose = false,
  onShiftClosed,
  onClose,
}) => {
  const { locale, dir, t } = useDashboardLanguage();
  const pt = t.pos;
  const isAr = locale === "ar";

  const [tab, setTab] = useState<"summary" | "movements" | "close">("summary");
  const [summary, setSummary] = useState<PosShiftSummary | null>(null);
  const [movements, setMovements] = useState<PosCashMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Movement form
  const [movType, setMovType] = useState<CashMovementType>("EXPENSE");
  const [movAmount, setMovAmount] = useState("");
  const [movReason, setMovReason] = useState("");
  const [movCategory, setMovCategory] = useState("MISCELLANEOUS");
  const [submitting, setSubmitting] = useState(false);

  // Close form
  const [closingFloat, setClosingFloat] = useState("");
  const [closingNotes, setClosingNotes] = useState("");
  const [managerPin, setManagerPin] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sum, movs] = await Promise.all([
        posApi.getShiftSummary(storeId, shift.id),
        posApi.listCashMovements(storeId, shift.id),
      ]);
      setSummary(sum);
      setMovements(movs);
      if (!closingFloat && !blindShiftClose) {
        setClosingFloat(String(sum.expectedCash));
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load shift reconciliation");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, shift.id]);

  const fmt = (v: unknown) =>
    `${Number(v || 0).toLocaleString(isAr ? "ar-EG" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${currency}`;

  const handleAddMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number(movAmount) || !movReason.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await posApi.addCashMovement(storeId, shift.id, {
        type: movType,
        amount: Number(movAmount),
        reason: movReason.trim(),
        category: movCategory,
        managerPin: managerPin.trim() || undefined,
      });
      setMovAmount("");
      setMovReason("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to record cash movement");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await posApi.closeShift(storeId, shift.id, {
        closingFloat: Number(closingFloat || 0),
        closingNotes: closingNotes.trim() || undefined,
        managerPin: managerPin.trim() || undefined,
      });
      onShiftClosed();
    } catch (err: any) {
      setError(err?.message || "Failed to close shift");
    } finally {
      setSubmitting(false);
    }
  };

  const liveVariance = summary ? Number(closingFloat || 0) - summary.expectedCash : 0;

  const tabs = [
    ["summary", pt.xReport],
    ["movements", pt.recordMovement],
    ["close", pt.zReport],
  ] as const;

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={pt.shiftManagement}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-pop)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="font-heading text-base font-semibold tracking-[-0.01em] text-[var(--color-text-primary)]">
              {pt.shiftManagement}
            </h2>
            <p className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--color-text-muted)]">
              {shift.terminalName || shift.terminalId} · {shift.cashierName}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={loadData}
              aria-label={isAr ? "تحديث البيانات" : "Refresh data"}
              className={`rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? "إغلاق" : "Close"}
              className={`rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div role="tablist" aria-label={pt.shiftManagement} className="flex border-b border-[var(--color-border)] bg-[var(--color-surface)] px-3">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`-mb-px border-b-2 px-3.5 py-2.5 text-[11px] font-semibold transition-colors duration-150 ${
                tab === id
                  ? "border-[var(--color-primary-light)] text-[var(--color-primary-light)]"
                  : "border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              } ${focusRing}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div
              role="alert"
              className="rounded-[var(--radius-sm)] border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] p-3 text-xs font-medium text-[var(--color-status-red)]"
            >
              {error}
            </div>
          )}

          {tab === "summary" && summary && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-4">
                <div className="bg-[var(--color-surface)] p-3.5">
                  <div className={monoLabel}>{pt.openingFloat}</div>
                  <div className="numeric mt-1 text-sm font-semibold">{fmt(summary.openingFloat)}</div>
                </div>
                <div className="bg-[var(--color-surface)] p-3.5">
                  <div className={monoLabel}>{isAr ? "مبيعات كاش" : "Cash Sales"}</div>
                  <div className="numeric mt-1 text-sm font-semibold text-[var(--color-status-green)]">
                    {fmt(summary.cashSales)}
                  </div>
                </div>
                <div className="bg-[var(--color-surface)] p-3.5">
                  <div className={monoLabel}>{isAr ? "غير نقدي" : "Non-Cash"}</div>
                  <div className="numeric mt-1 text-sm font-semibold text-[var(--color-primary-light)]">
                    {fmt(summary.nonCashSales)}
                  </div>
                </div>
                <div className="bg-[var(--color-surface-elevated)] p-3.5">
                  <div className={monoLabel}>{pt.expectedCash}</div>
                  <div className="numeric mt-1 text-sm font-semibold text-[var(--color-primary-light)]">
                    {fmt(summary.expectedCash)}
                  </div>
                </div>
              </div>

              <dl className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-muted)]">{pt.cashIn}</dt>
                  <dd className="numeric font-medium text-[var(--color-status-green)]">+{fmt(summary.cashIn)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-muted)]">{pt.cashOut}</dt>
                  <dd className="numeric font-medium text-[var(--color-status-red)]">-{fmt(summary.cashOut)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-muted)]">{pt.expense}</dt>
                  <dd className="numeric font-medium text-[var(--color-status-red)]">-{fmt(summary.cashExpenses)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-muted)]">{pt.cashDrop}</dt>
                  <dd className="numeric font-medium text-[var(--color-status-amber)]">-{fmt(summary.cashDrops)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-muted)]">{isAr ? "مرتجعات كاش" : "Cash Refunds"}</dt>
                  <dd className="numeric font-medium text-[var(--color-status-red)]">-{fmt(summary.cashRefunds)}</dd>
                </div>
                <div className="flex justify-between border-t border-[var(--color-border)] pt-2 font-semibold">
                  <dt>
                    {isAr ? "إجمالي المبيعات" : "Total Sales"}{" "}
                    <span className="numeric font-normal text-[var(--color-text-muted)]">
                      ({summary.transactionCount})
                    </span>
                  </dt>
                  <dd className="numeric">{fmt(summary.totalSales)}</dd>
                </div>
              </dl>
            </div>
          )}

          {tab === "movements" && (
            <div className="space-y-4">
              <form
                onSubmit={handleAddMovement}
                className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4"
              >
                <div>
                  <div className={monoLabel + " mb-1.5"}>{isAr ? "نوع الحركة" : "Movement Type"}</div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        ["CASH_IN", pt.cashIn],
                        ["CASH_OUT", pt.cashOut],
                        ["EXPENSE", pt.expense],
                        ["CASH_DROP", pt.cashDrop],
                      ] as const
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        aria-pressed={movType === val}
                        onClick={() => setMovType(val)}
                        className={`rounded-[var(--radius-sm)] border px-2.5 py-2 text-xs font-semibold transition-colors duration-150 ${
                          movType === val
                            ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                            : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-primary)]"
                        } ${focusRing}`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="mov-amount" className={monoLabel}>
                      {isAr ? "المبلغ" : "Amount"} ({currency})
                    </label>
                    <input
                      id="mov-amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={movAmount}
                      onChange={(e) => setMovAmount(e.target.value)}
                      placeholder="0.00"
                      className="field numeric mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="mov-category" className={monoLabel}>
                      {isAr ? "التصنيف" : "Category"}
                    </label>
                    <select
                      id="mov-category"
                      value={movCategory}
                      onChange={(e) => setMovCategory(e.target.value)}
                      className="field mt-1"
                    >
                      <option value="MISCELLANEOUS">{isAr ? "متنوعة" : "Miscellaneous"}</option>
                      <option value="TRANSPORTATION">{isAr ? "مواصلات ونقل" : "Transportation"}</option>
                      <option value="PACKAGING">{isAr ? "تغليف وأكياس" : "Packaging"}</option>
                      <option value="UTILITIES">{isAr ? "كهرباء ومرافق" : "Utilities"}</option>
                      <option value="MAINTENANCE">{isAr ? "صيانة" : "Maintenance"}</option>
                      <option value="CLEANING">{isAr ? "نظافة" : "Cleaning"}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="mov-reason" className={monoLabel}>
                    {isAr ? "السبب / الوصف" : "Reason / Description"}
                  </label>
                  <input
                    id="mov-reason"
                    type="text"
                    required
                    value={movReason}
                    onChange={(e) => setMovReason(e.target.value)}
                    placeholder={isAr ? "السبب / الوصف..." : "Reason / description..."}
                    className="field mt-1"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className={`btn btn-primary text-xs disabled:pointer-events-none disabled:opacity-50 ${focusRing}`}
                >
                  {pt.recordMovement}
                </button>
              </form>

              {movements.length === 0 ? (
                <p className="rounded-[var(--radius-sm)] border border-dashed border-[var(--color-border)] p-6 text-center text-xs text-[var(--color-text-muted)]">
                  {isAr ? "لا توجد حركات نقدية مسجلة في هذه الوردية." : "No cash movements recorded for this shift."}
                </p>
              ) : (
                <div className="space-y-2">
                  {movements.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {m.type === "CASH_IN" ? (
                          <ArrowDownCircle
                            className="h-4 w-4 shrink-0 text-[var(--color-status-green)]"
                            aria-hidden="true"
                          />
                        ) : (
                          <ArrowUpCircle
                            className="h-4 w-4 shrink-0 text-[var(--color-status-red)]"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[var(--color-text-primary)]">{m.reason}</div>
                          <div className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--color-text-muted)]">
                            {m.type} · {m.category} ·{" "}
                            {new Date(m.createdAt).toLocaleTimeString(isAr ? "ar-EG" : "en-US")}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`numeric shrink-0 font-semibold ${
                          m.type === "CASH_IN" ? "text-[var(--color-status-green)]" : "text-[var(--color-status-red)]"
                        }`}
                      >
                        {m.type === "CASH_IN" ? "+" : "-"}
                        {fmt(m.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "close" && summary && (
            <form onSubmit={handleCloseShift} className="space-y-4">
              <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4">
                {blindShiftClose ? (
                  <div className="rounded-[var(--radius-sm)] border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] px-3 py-2 text-[11px] font-medium text-[var(--color-status-amber)]">
                    {isAr
                      ? "وضع الإغلاق الأعمى مفعل — يرجى عد النقدية الفعلية بالدرج وإدخالها بدقة دون عرض الرصيد المتوقع."
                      : "Blind shift close enabled — count the physical drawer cash and enter the exact amount."}
                  </div>
                ) : (
                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="text-[var(--color-text-muted)]">{pt.expectedCash}</span>
                    <span className="numeric font-semibold text-[var(--color-primary-light)]">
                      {fmt(summary.expectedCash)}
                    </span>
                  </div>
                )}

                <div>
                  <label htmlFor="closing-float" className={monoLabel}>
                    {pt.closingFloat} ({currency})
                  </label>
                  <input
                    id="closing-float"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={closingFloat}
                    onChange={(e) => setClosingFloat(e.target.value)}
                    className="field numeric mt-1 text-base font-semibold"
                  />
                </div>

                {!blindShiftClose && (
                  <div className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-xs">
                    <span className="text-[var(--color-text-secondary)]">{pt.variance}</span>
                    <span
                      className={`numeric text-sm font-semibold ${
                        Math.abs(liveVariance) < 0.01
                          ? "text-[var(--color-status-green)]"
                          : liveVariance < 0
                            ? "text-[var(--color-status-red)]"
                            : "text-[var(--color-status-amber)]"
                      }`}
                    >
                      {liveVariance > 0 ? "+" : ""}
                      {fmt(liveVariance)}
                    </span>
                  </div>
                )}

                <div>
                  <label htmlFor="closing-notes" className={monoLabel}>
                    {isAr ? "ملاحظات الإغلاق" : "Closing Notes"}
                  </label>
                  <textarea
                    id="closing-notes"
                    rows={2}
                    value={closingNotes}
                    onChange={(e) => setClosingNotes(e.target.value)}
                    placeholder={isAr ? "ملاحظات الإغلاق أو تفسير الفرق..." : "Closing notes or variance explanation..."}
                    className="field mt-1 resize-none text-xs"
                  />
                </div>

                {Math.abs(liveVariance) > 0 && (
                  <div>
                    <label htmlFor="manager-pin" className={monoLabel}>
                      {isAr ? "رقم مدير الوردية" : "Manager PIN"}
                    </label>
                    <input
                      id="manager-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      value={managerPin}
                      onChange={(e) => setManagerPin(e.target.value)}
                      placeholder={pt.managerPinPlaceholder}
                      className="field numeric mt-1 tracking-[0.2em]"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-[var(--radius-buttons)] bg-[var(--color-status-red-solid)] py-3 text-xs font-semibold text-white transition-[filter] duration-150 hover:brightness-110 disabled:pointer-events-none disabled:opacity-50 ${focusRing}`}
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {submitting ? (isAr ? "جاري إغلاق الوردية..." : "Closing Shift...") : pt.closeShift}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
