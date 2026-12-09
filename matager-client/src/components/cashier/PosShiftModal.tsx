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
  onShiftClosed: () => void;
  onClose: () => void;
}

export const PosShiftModal: React.FC<PosShiftModalProps> = ({
  storeId,
  shift,
  currency,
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
      if (!closingFloat) {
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

  return (
    <div dir={dir} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)] bg-[var(--color-canvas)]">
          <div>
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">{pt.shiftManagement}</h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              {shift.terminalName || shift.terminalId} · {shift.cashierName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={loadData} className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]">
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[var(--color-border)] bg-[var(--color-canvas)] px-4">
          {(
            [
              ["summary", pt.xReport],
              ["movements", pt.recordMovement],
              ["close", pt.zReport],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
                tab === id
                  ? "border-blue-500 text-blue-500"
                  : "border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs">
              {error}
            </div>
          )}

          {tab === "summary" && summary && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)]">
                  <div className="text-[11px] text-[var(--color-text-muted)]">{pt.openingFloat}</div>
                  <div className="text-sm font-bold mt-1">{fmt(summary.openingFloat)}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)]">
                  <div className="text-[11px] text-[var(--color-text-muted)]">{isAr ? "مبيعات كاش" : "Cash Sales"}</div>
                  <div className="text-sm font-bold text-emerald-500 mt-1">{fmt(summary.cashSales)}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)]">
                  <div className="text-[11px] text-[var(--color-text-muted)]">{isAr ? "غير نقدي" : "Non-Cash"}</div>
                  <div className="text-sm font-bold text-blue-500 mt-1">{fmt(summary.nonCashSales)}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-blue-600/10 border border-blue-500/30">
                  <div className="text-[11px] text-blue-400">{pt.expectedCash}</div>
                  <div className="text-sm font-bold text-blue-500 mt-1">{fmt(summary.expectedCash)}</div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">{pt.cashIn}</span>
                  <span className="text-emerald-500 font-medium">+{fmt(summary.cashIn)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">{pt.cashOut}</span>
                  <span className="text-red-500 font-medium">-{fmt(summary.cashOut)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">{pt.expense}</span>
                  <span className="text-red-500 font-medium">-{fmt(summary.cashExpenses)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">{pt.cashDrop}</span>
                  <span className="text-amber-500 font-medium">-{fmt(summary.cashDrops)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">{isAr ? "مرتجعات كاش" : "Cash Refunds"}</span>
                  <span className="text-red-500 font-medium">-{fmt(summary.cashRefunds)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[var(--color-border)] font-bold">
                  <span>{isAr ? "إجمالي المبيعات" : "Total Sales"} ({summary.transactionCount})</span>
                  <span>{fmt(summary.totalSales)}</span>
                </div>
              </div>
            </div>
          )}

          {tab === "movements" && (
            <div className="space-y-4">
              <form onSubmit={handleAddMovement} className="p-4 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                      onClick={() => setMovType(val)}
                      className={`py-2 px-2.5 rounded-lg text-xs font-semibold border ${
                        movType === val
                          ? "bg-blue-600 text-white border-blue-600"
                          : "border-[var(--color-border)] text-[var(--color-text-secondary)]"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={movAmount}
                    onChange={(e) => setMovAmount(e.target.value)}
                    placeholder={`${isAr ? "المبلغ" : "Amount"} (${currency})`}
                    className="px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm"
                  />
                  <select
                    value={movCategory}
                    onChange={(e) => setMovCategory(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm"
                  >
                    <option value="MISCELLANEOUS">{isAr ? "متنوعة" : "Miscellaneous"}</option>
                    <option value="TRANSPORTATION">{isAr ? "مواصلات ونقل" : "Transportation"}</option>
                    <option value="PACKAGING">{isAr ? "تغليف وأكياس" : "Packaging"}</option>
                    <option value="UTILITIES">{isAr ? "كهرباء ومرافق" : "Utilities"}</option>
                    <option value="MAINTENANCE">{isAr ? "صيانة" : "Maintenance"}</option>
                    <option value="CLEANING">{isAr ? "نظافة" : "Cleaning"}</option>
                  </select>
                </div>

                <input
                  type="text"
                  required
                  value={movReason}
                  onChange={(e) => setMovReason(e.target.value)}
                  placeholder={isAr ? "السبب / الوصف..." : "Reason / description..."}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm"
                />

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  {pt.recordMovement}
                </button>
              </form>

              <div className="space-y-2">
                {movements.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      {m.type === "CASH_IN" ? (
                        <ArrowDownCircle className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <ArrowUpCircle className="w-4 h-4 text-red-500" />
                      )}
                      <div>
                        <div className="font-semibold text-[var(--color-text-primary)]">{m.reason}</div>
                        <div className="text-[11px] text-[var(--color-text-muted)]">
                          {m.type} · {m.category} · {new Date(m.createdAt).toLocaleTimeString(isAr ? "ar-EG" : "en-US")}
                        </div>
                      </div>
                    </div>
                    <span className={`font-bold ${m.type === "CASH_IN" ? "text-emerald-500" : "text-red-500"}`}>
                      {m.type === "CASH_IN" ? "+" : "-"}
                      {fmt(m.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "close" && summary && (
            <form onSubmit={handleCloseShift} className="space-y-4">
              <div className="p-4 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] space-y-3">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--color-text-muted)]">{pt.expectedCash}</span>
                  <span className="font-bold text-blue-500">{fmt(summary.expectedCash)}</span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                    {pt.closingFloat} ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={closingFloat}
                    onChange={(e) => setClosingFloat(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-base font-bold"
                  />
                </div>

                <div className="flex justify-between items-center p-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs">
                  <span>{pt.variance}</span>
                  <span
                    className={`font-bold text-sm ${
                      Math.abs(liveVariance) < 0.01
                        ? "text-emerald-500"
                        : liveVariance < 0
                          ? "text-red-500"
                          : "text-amber-500"
                    }`}
                  >
                    {liveVariance > 0 ? "+" : ""}
                    {fmt(liveVariance)}
                  </span>
                </div>

                <textarea
                  rows={2}
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder={isAr ? "ملاحظات الإغلاق أو تفسير الفرق..." : "Closing notes or variance explanation..."}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs"
                />

                {Math.abs(liveVariance) > 0 && (
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={managerPin}
                    onChange={(e) => setManagerPin(e.target.value)}
                    placeholder={pt.managerPinPlaceholder}
                    className="w-full px-3 py-2 rounded-xl border border-amber-500/40 bg-[var(--color-surface)] text-xs"
                  />
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                {submitting ? (isAr ? "جاري إغلاق الوردية..." : "Closing Shift...") : pt.closeShift}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
