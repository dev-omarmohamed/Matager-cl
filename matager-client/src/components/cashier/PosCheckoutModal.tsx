"use client";

import React, { useMemo, useState } from "react";
import {
  Banknote,
  CreditCard,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wallet,
  WifiOff,
  X,
} from "lucide-react";
import { useDashboardLanguage } from "@/lib/i18n";
import {
  PosCustomer,
  PosPaymentAllocationInput,
  PosPaymentMethod,
  PosSettings,
} from "@/lib/pos-api";

interface PosCheckoutModalProps {
  totalAmount: number;
  currency: string;
  settings: PosSettings;
  quickCashDenominations?: number[];
  customer: PosCustomer | null;
  requiresManagerApproval: boolean;
  approvalReasons: string[];
  isOnline: boolean;
  submitting: boolean;
  error: string | null;
  onConfirm: (data: {
    payments: PosPaymentAllocationInput[];
    managerPin?: string;
    discountReason?: string;
  }) => void;
  onClose: () => void;
}

const EGYPT_QUICK_BILLS = [50, 100, 200, 500, 1000];

export const PosCheckoutModal: React.FC<PosCheckoutModalProps> = ({
  totalAmount,
  currency,
  settings,
  quickCashDenominations,
  customer,
  requiresManagerApproval,
  approvalReasons,
  isOnline,
  submitting,
  error,
  onConfirm,
  onClose,
}) => {
  const { locale, dir, t } = useDashboardLanguage();
  const pt = t.pos;
  const isAr = locale === "ar";

  const availableMethods = useMemo<PosPaymentMethod[]>(() => {
    const list: PosPaymentMethod[] = [];
    if (settings.tenders.cash) list.push("CASH");
    if (!isOnline) return list; // Offline safety policy: CASH ONLY
    if (settings.tenders.card) list.push("CARD_TERMINAL");
    if (settings.tenders.kashier) {
      list.push("KASHIER_CARD", "KASHIER_WALLET");
    }
    if (settings.tenders.instapay) list.push("INSTAPAY");
    if (settings.tenders.wallet) list.push("WALLET_MANUAL");
    if (settings.tenders.bankTransfer) list.push("BANK_TRANSFER");
    if (settings.tenders.storeCredit && customer && customer.storeCreditBalance > 0) {
      list.push("STORE_CREDIT");
    }
    if (settings.tenders.deferredCredit && settings.allowCustomerCredit && customer?.creditEnabled) {
      list.push("DEFERRED_CREDIT");
    }
    return list.length > 0 ? list : ["CASH"];
  }, [settings, isOnline, customer]);

  const [lines, setLines] = useState<PosPaymentAllocationInput[]>([
    { method: availableMethods[0] || "CASH", amount: totalAmount, amountTendered: totalAmount, reference: "" },
  ]);
  const [managerPin, setManagerPin] = useState("");
  const [discountReason, setDiscountReason] = useState("");

  const allocated = useMemo(
    () => Math.round(lines.reduce((acc, l) => acc + Number(l.amount || 0), 0) * 100) / 100,
    [lines],
  );
  const remaining = Math.round((totalAmount - allocated) * 100) / 100;

  const cashLine = lines.find((l) => l.method === "CASH");
  const changeDue = cashLine
    ? Math.max(0, Math.round((Number(cashLine.amountTendered || 0) - Number(cashLine.amount || 0)) * 100) / 100)
    : 0;

  const needsPin =
    requiresManagerApproval || lines.some((l) => l.method === "DEFERRED_CREDIT");

  const updateLine = (idx: number, patch: Partial<PosPaymentAllocationInput>) => {
    setLines((prev) =>
      prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)),
    );
  };

  const addSplitLine = () => {
    if (!settings.allowSplitPayments || !isOnline) return;
    const rem = Math.max(0, remaining);
    const nextMethod = availableMethods.find((m) => !lines.some((l) => l.method === m)) || "CARD_TERMINAL";
    setLines((prev) => [
      ...prev,
      { method: nextMethod, amount: rem, amountTendered: rem, reference: "" },
    ]);
  };

  const removeLine = (idx: number) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const fmt = (v: number) =>
    `${v.toLocaleString(isAr ? "ar-EG" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

  const canSubmit =
    !submitting &&
    Math.abs(remaining) <= 0.01 &&
    lines.every((l) => l.amount > 0 && (l.method !== "CASH" || Number(l.amountTendered ?? l.amount) >= l.amount));

  return (
    <div dir={dir} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden shadow-[var(--shadow-pop)]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)] bg-[var(--color-canvas)]">
          <div>
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">{pt.checkout}</h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              {pt.totalPayable}: <span className="font-bold text-[var(--color-primary-light)]">{fmt(totalAmount)}</span>
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!isOnline && (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[var(--color-status-amber-bg)] border border-[var(--color-status-amber-border)] text-[var(--color-status-amber)] text-xs">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>{pt.offlineQueuedNotice}</span>
            </div>
          )}

          {/* Payment Lines */}
          <div className="space-y-3">
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {availableMethods.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updateLine(idx, { method: m })}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                          line.method === m
                            ? "bg-[var(--color-primary)] text-white border-[var(--color-primary-light)]"
                            : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                        }`}
                      >
                        {m === "CASH" && <Banknote className="w-3.5 h-3.5" />}
                        {(m === "CARD_TERMINAL" || m === "KASHIER_CARD") && <CreditCard className="w-3.5 h-3.5" />}
                        {(m === "INSTAPAY" || m === "KASHIER_WALLET" || m === "WALLET_MANUAL") && (
                          <Smartphone className="w-3.5 h-3.5" />
                        )}
                        {(m === "STORE_CREDIT" || m === "DEFERRED_CREDIT") && <Wallet className="w-3.5 h-3.5" />}
                        {(pt.paymentMethods as Record<string, string>)[m] || m}
                      </button>
                    ))}
                  </div>
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      className="p-1.5 rounded-lg text-[var(--color-status-red)] hover:bg-[var(--color-status-red-bg)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-1">
                      {isAr ? "المبلغ المخصص" : "Allocated Amount"} ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={line.amount}
                      onChange={(e) => {
                        const val = Number(e.target.value || 0);
                        updateLine(idx, {
                          amount: val,
                          ...(line.method === "CASH" && Number(line.amountTendered || 0) < val
                            ? { amountTendered: val }
                            : {}),
                        });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm font-semibold text-[var(--color-text-primary)]"
                    />
                  </div>

                  {line.method === "CASH" ? (
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-1">
                        {pt.amountReceived} ({currency})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min={line.amount}
                        value={line.amountTendered ?? line.amount}
                        onChange={(e) => updateLine(idx, { amountTendered: Number(e.target.value || 0) })}
                        className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm font-semibold text-[var(--color-status-green)]"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-1">
                        {pt.referencePlaceholder}
                      </label>
                      <input
                        type="text"
                        value={line.reference || ""}
                        onChange={(e) => updateLine(idx, { reference: e.target.value })}
                        placeholder={pt.referencePlaceholder}
                        className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-text-primary)]"
                      />
                    </div>
                  )}
                </div>

                {/* Quick Egyptian Cash Bills */}
                {line.method === "CASH" && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateLine(idx, { amountTendered: line.amount })}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] hover:bg-[var(--color-status-green-bg)]"
                    >
                      {isAr ? "المبلغ بالضبط" : "Exact"}
                    </button>
                    {(Array.isArray(quickCashDenominations) && quickCashDenominations.length > 0
                      ? quickCashDenominations
                      : EGYPT_QUICK_BILLS
                    ).map((bill) => (
                      <button
                        key={bill}
                        type="button"
                        onClick={() => updateLine(idx, { amountTendered: bill })}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                      >
                        {bill} {currency}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {settings.allowSplitPayments && isOnline && (
            <button
              type="button"
              onClick={addSplitLine}
              className="w-full py-2.5 rounded-xl border border-dashed border-[var(--color-border)] text-xs font-semibold text-[var(--color-primary-light)] hover:border-[var(--color-primary-light)] inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              {pt.addPaymentLine}
            </button>
          )}

          {/* Manager PIN Approval Box */}
          {needsPin && (
            <div className="p-4 rounded-xl bg-[var(--color-status-amber-bg)] border border-[var(--color-status-amber-border)] space-y-2.5">
              <div className="flex items-center gap-2 text-[var(--color-status-amber)] text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {pt.managerPinRequired} ({approvalReasons.join(", ") || "OVERRIDE"})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value)}
                  placeholder={pt.managerPinPlaceholder}
                  className="px-3 py-2 rounded-lg border border-[var(--color-status-amber-border)] bg-[var(--color-surface)] text-sm"
                />
                <input
                  type="text"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  placeholder={isAr ? "سبب الخصم / التعديل" : "Reason (optional)"}
                  className="px-3 py-2 rounded-lg border border-[var(--color-status-amber-border)] bg-[var(--color-surface)] text-sm"
                />
              </div>
            </div>
          )}

          {/* Live Summary Banner */}
          <div className="grid grid-cols-3 gap-2 p-3.5 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] text-center">
            <div>
              <div className="text-[11px] text-[var(--color-text-muted)]">{pt.totalPayable}</div>
              <div className="text-sm font-bold text-[var(--color-text-primary)]">{fmt(totalAmount)}</div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--color-text-muted)]">{pt.remainingBalance}</div>
              <div className={`text-sm font-bold ${Math.abs(remaining) > 0.01 ? "text-[var(--color-status-red)]" : "text-[var(--color-status-green)]"}`}>
                {fmt(remaining)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--color-text-muted)]">{pt.changeDue}</div>
              <div className="text-sm font-bold text-[var(--color-primary-light)]">{fmt(changeDue)}</div>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-xs font-medium">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-[var(--color-border)] bg-[var(--color-canvas)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)]"
          >
            {isAr ? "إلغاء" : "Cancel"}
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() =>
              onConfirm({
                payments: lines,
                managerPin: managerPin.trim() || undefined,
                discountReason: discountReason.trim() || undefined,
              })
            }
            className="px-6 py-2.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] disabled:opacity-40 text-white text-xs font-bold shadow-sm"
          >
            {submitting ? (isAr ? "جاري التأكيد..." : "Processing...") : pt.payNow}
          </button>
        </div>
      </div>
    </div>
  );
};
