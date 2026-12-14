"use client";

import React from "react";
import {
  Trash2,
  X,
  ArrowLeft,
  ArrowRight,
  Receipt,
  Minus,
  Plus,
  UserPlus,
  Banknote,
  CreditCard,
  QrCode,
  Smartphone,
  CheckCircle2,
  Printer,
  Zap,
} from "lucide-react";
import type { CartLine, RightPanelStep, RightSubView } from "@/lib/cashier-service";

interface CashierOrderPanelProps {
  isDark: boolean;
  isDrawer?: boolean;
  onCloseDrawer?: () => void;
  rightStep: RightPanelStep;
  onChangeStep: (step: RightPanelStep) => void;
  rightSubView: RightSubView;
  onChangeSubView: (view: RightSubView) => void;
  orderNumber: string;
  cart: CartLine[];
  totalCartItems: number;
  subtotal: number;
  discountAmount: number;
  appliedDiscountRate: number;
  vatAmount: number;
  totalDue: number;
  tenderedAmount: number;
  changeDue: number;
  onSelectTendered: (amt: number) => void;
  paymentMethod: "Cash" | "Card" | "Wallet" | "Mada";
  onSelectPaymentMethod: (method: "Cash" | "Card" | "Wallet" | "Mada") => void;
  customerName: string;
  customerPhone: string;
  onCustomerNameChange: (v: string) => void;
  onCustomerPhoneChange: (v: string) => void;
  onClearCustomer: () => void;
  discountCode: string;
  discountFeedback: string;
  onDiscountCodeChange: (v: string) => void;
  onApplyDiscount: () => void;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveLine: (productId: string) => void;
  onClearCart: () => void;
  onCompletePayment: () => void;
  isProcessing: boolean;
  completedOrder: any;
  storeName: string;
  currency?: string;
  terminalNodeId: string;
  cashierName: string;
  shiftOpenTime: string;
  shiftOpeningFloat?: number;
  shiftCashSales?: number;
  shiftDigitalSales?: number;
  shiftOrderCount?: number;
  onLockShift: (closingFloat?: number) => void;
  onlineFastCartOrders: any[];
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-surface)]";

const monoLabel = "font-mono text-[9.5px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]";

const surfaceClass = "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)]";
const cardClass = "border-[var(--color-border)] bg-[var(--color-surface-elevated)]";
const ghostBtn = `inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2.5 text-xs font-semibold text-[var(--color-text-secondary)] transition-colors duration-150 hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`;
const primaryBtn = `inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-primary)] bg-[var(--color-primary)] px-3 py-2.5 text-xs font-semibold text-white transition-[filter] duration-150 hover:brightness-110 disabled:pointer-events-none disabled:opacity-40 ${focusRing}`;

export function CashierOrderPanel({
  isDrawer = false,
  onCloseDrawer,
  rightStep,
  onChangeStep,
  rightSubView,
  onChangeSubView,
  orderNumber,
  cart,
  totalCartItems,
  subtotal,
  discountAmount,
  appliedDiscountRate,
  vatAmount,
  totalDue,
  tenderedAmount,
  changeDue,
  onSelectTendered,
  paymentMethod,
  onSelectPaymentMethod,
  customerName,
  customerPhone,
  onCustomerNameChange,
  onCustomerPhoneChange,
  onClearCustomer,
  discountCode,
  discountFeedback,
  onDiscountCodeChange,
  onApplyDiscount,
  onUpdateQty,
  onRemoveLine,
  onClearCart,
  onCompletePayment,
  isProcessing,
  completedOrder,
  storeName,
  currency = "EGP",
  terminalNodeId,
  cashierName,
  shiftOpenTime,
  shiftOpeningFloat = 0,
  shiftCashSales = 0,
  shiftDigitalSales = 0,
  shiftOrderCount = 0,
  onLockShift,
  onlineFastCartOrders,
}: CashierOrderPanelProps) {
  const [closingFloatInput, setClosingFloatInput] = React.useState<string>("");

  if (rightSubView === "customer") {
    return (
      <div className={`flex h-full min-h-0 flex-col border-s ${surfaceClass}`}>
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border)] px-3.5 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeSubView("checkout")}
              aria-label="Back to checkout"
              className={`rounded-[var(--radius-sm)] border border-[var(--color-border)] p-1.5 text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <span className={`${monoLabel} block text-[var(--color-primary-light)]`}>Customer Profile</span>
              <p className="truncate text-xs font-semibold">Attach Customer</p>
            </div>
          </div>
          {isDrawer && onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Close panel"
              className={`rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
          <div>
            <label htmlFor="pos-customer-name" className={monoLabel}>
              Customer Name
            </label>
            <input
              id="pos-customer-name"
              type="text"
              value={customerName}
              onChange={(e) => onCustomerNameChange(e.target.value)}
              placeholder="e.g. Tamer Hosny"
              className="field mt-1"
            />
          </div>
          <div>
            <label htmlFor="pos-customer-phone" className={monoLabel}>
              Phone Number
            </label>
            <input
              id="pos-customer-phone"
              type="tel"
              value={customerPhone}
              onChange={(e) => onCustomerPhoneChange(e.target.value)}
              placeholder="e.g. +20 100 000 0000"
              className="field numeric mt-1"
            />
          </div>
        </div>

        <div className="flex shrink-0 gap-2 border-t border-[var(--color-border)] p-3">
          <button type="button" onClick={() => onChangeSubView("checkout")} className={`${ghostBtn} flex-1`}>
            Cancel
          </button>
          <button type="button" onClick={() => onChangeSubView("checkout")} className={`${primaryBtn} flex-1`}>
            Save
          </button>
        </div>
      </div>
    );
  }

  if (rightSubView === "receipt" && completedOrder) {
    return (
      <div className={`flex h-full min-h-0 flex-col border-s ${surfaceClass}`}>
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border)] px-3.5 py-3">
          <div className="min-w-0">
            <span className={`${monoLabel} block text-[var(--color-status-green)]`}>
              Paid · <span className="numeric">{completedOrder.id}</span>
            </span>
            <p className="text-xs font-semibold">Receipt Summary</p>
          </div>
          <button
            type="button"
            onClick={() => {
              onChangeSubView("checkout");
              onChangeStep(1);
            }}
            aria-label="Close receipt"
            className={`rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
          <div className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white p-3.5 text-xs text-[#101114]">
            <div className="border-b border-dashed border-[#d6d4cd] pb-2.5 text-center">
              <p className="text-sm font-bold uppercase tracking-[-0.01em] text-black">{storeName}</p>
              <p className="mt-0.5 font-mono text-[10px] text-[#6b6d75]">
                Node {terminalNodeId} · {completedOrder.timeString}
              </p>
            </div>
            <div className="space-y-1.5 text-[11px]">
              {completedOrder.items.map((line: CartLine, i: number) => (
                <div key={i} className="flex justify-between gap-2">
                  <span className="truncate pe-2 font-semibold">
                    <span className="numeric">{line.quantity}</span>× {line.product.name}
                  </span>
                  <span className="numeric shrink-0 font-semibold">
                    {(line.product.price * line.quantity).toLocaleString()} EGP
                  </span>
                </div>
              ))}
            </div>
            <div className="space-y-1 border-t border-dashed border-[#d6d4cd] pt-2 text-[11px]">
              <div className="flex justify-between border-t border-[#d6d4cd] pt-1.5 text-sm font-bold text-black">
                <span className="font-mono text-[10px] uppercase tracking-[0.08em]">Total</span>
                <span className="numeric">{completedOrder.totalDue.toLocaleString()} EGP</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 gap-2 border-t border-[var(--color-border)] p-3">
          <button type="button" onClick={() => window.print()} className={`${ghostBtn} flex-1`}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeSubView("checkout");
              onChangeStep(1);
              onCloseDrawer?.();
            }}
            className={`${primaryBtn} flex-1`}
          >
            Next Order
          </button>
        </div>
      </div>
    );
  }

  if (rightSubView === "close_shift") {
    const expectedCash = shiftOpeningFloat + shiftCashSales;
    const countedCash = closingFloatInput.trim() === "" ? expectedCash : Number(closingFloatInput) || 0;
    const variance = countedCash - expectedCash;

    return (
      <div className={`flex h-full min-h-0 flex-col border-s ${surfaceClass}`}>
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border)] px-3.5 py-3">
          <div className="min-w-0">
            <span className={`${monoLabel} block text-[var(--color-status-red)]`}>Node {terminalNodeId}</span>
            <p className="truncate text-xs font-semibold">Close Register Shift & Reconcile</p>
          </div>
          <button
            type="button"
            onClick={() => onChangeSubView("checkout")}
            aria-label="Close shift panel"
            className={`rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
          <dl className={`space-y-1.5 rounded-[var(--radius-sm)] border p-3 ${cardClass}`}>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--color-text-muted)]">Cashier</dt>
              <dd className="truncate font-semibold">{cashierName}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--color-text-muted)]">Shift Opened</dt>
              <dd className="numeric">{shiftOpenTime}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--color-text-muted)]">Completed Orders</dt>
              <dd className="numeric font-semibold">{shiftOrderCount}</dd>
            </div>
          </dl>

          <dl className={`space-y-1.5 rounded-[var(--radius-sm)] border p-3 ${cardClass}`}>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--color-text-muted)]">Opening Float</dt>
              <dd className="numeric font-semibold">
                {shiftOpeningFloat.toLocaleString()} {currency}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--color-text-muted)]">Cash Sales</dt>
              <dd className="numeric font-semibold text-[var(--color-status-green)]">
                +{shiftCashSales.toLocaleString()} {currency}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--color-text-muted)]">Card / Wallet / Mada</dt>
              <dd className="numeric font-semibold text-[var(--color-primary-light)]">
                {shiftDigitalSales.toLocaleString()} {currency}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-t border-[var(--color-border)] pt-1.5 font-semibold">
              <dt>Expected Cash in Drawer</dt>
              <dd className="numeric">
                {expectedCash.toLocaleString()} {currency}
              </dd>
            </div>
          </dl>

          <div>
            <label htmlFor="pos-closing-float" className={monoLabel}>
              Counted Closing Cash ({currency})
            </label>
            <input
              id="pos-closing-float"
              type="number"
              min={0}
              value={closingFloatInput}
              onChange={(e) => setClosingFloatInput(e.target.value)}
              placeholder={String(expectedCash)}
              className="field numeric mt-1 text-base font-semibold"
            />
            <div className="mt-1.5 flex justify-between text-[11px]">
              <span className="text-[var(--color-text-muted)]">Drawer Variance</span>
              <span
                className={`numeric font-semibold ${
                  variance === 0
                    ? "text-[var(--color-status-green)]"
                    : variance > 0
                      ? "text-[var(--color-primary-light)]"
                      : "text-[var(--color-status-red)]"
                }`}
              >
                {variance > 0 ? `+${variance.toLocaleString()}` : variance.toLocaleString()} {currency}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 gap-2 border-t border-[var(--color-border)] p-3">
          <button type="button" onClick={() => onChangeSubView("checkout")} className={`${ghostBtn} flex-1`}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onLockShift(countedCash)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--color-status-red-solid)] px-3 py-2.5 text-xs font-semibold text-white transition-[filter] duration-150 hover:brightness-110 ${focusRing}`}
          >
            Close & Lock Shift
          </button>
        </div>
      </div>
    );
  }

  if (rightSubView === "online_orders") {
    return (
      <div className={`flex h-full min-h-0 flex-col border-s ${surfaceClass}`}>
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border)] px-3.5 py-3">
          <div className="min-w-0">
            <span className={`${monoLabel} block text-[var(--color-primary-light)]`}>Live Storefront Sync</span>
            <p className="truncate text-xs font-semibold">
              FastCart Orders <span className="numeric">({onlineFastCartOrders.length})</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeSubView("checkout")}
            aria-label="Close online orders panel"
            className={`rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
          {onlineFastCartOrders.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <Zap className="mb-2 h-7 w-7 text-[var(--color-primary-light)]" aria-hidden="true" />
              <p className="text-xs font-semibold text-[var(--color-text-secondary)]">No incoming online orders</p>
            </div>
          ) : (
            onlineFastCartOrders.map((ord, idx) => (
              <div key={ord.id || idx} className={`space-y-1 rounded-[var(--radius-sm)] border p-3 ${cardClass}`}>
                <div className="flex justify-between gap-2">
                  <span className="numeric truncate font-semibold text-[var(--color-primary-light)]">{ord.id}</span>
                  <span className="numeric shrink-0 font-semibold text-[var(--color-status-green)]">
                    {Number(ord.amount || 0).toLocaleString()} EGP
                  </span>
                </div>
                <p className="truncate text-[var(--color-text-secondary)]">{ord.customer_name}</p>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  const stepTabs: Array<{ step: RightPanelStep; label: string }> = [
    { step: 1, label: `Items (${totalCartItems})` },
    { step: 2, label: "Details" },
    { step: 3, label: "Pay" },
  ];

  return (
    <div className={`flex h-full min-h-0 flex-col border-s ${surfaceClass}`}>
      <div className="shrink-0 space-y-2 border-b border-[var(--color-border)] px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className={monoLabel}>
            Step {rightStep} of 3 · <span className="numeric">{orderNumber}</span>
          </span>
          <div className="flex items-center gap-1">
            {cart.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                title="Clear cart"
                aria-label="Clear cart"
                className={`rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-status-red-bg)] hover:text-[var(--color-status-red)] ${focusRing}`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {isDrawer && onCloseDrawer && (
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label="Close order panel"
                className={`rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className={`grid grid-cols-3 gap-1 rounded-[var(--radius-sm)] border p-1 ${cardClass}`}>
          {stepTabs.map((tab) => {
            const active = rightStep === tab.step;
            return (
              <button
                key={tab.step}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeStep(tab.step)}
                className={`truncate rounded-[3px] px-2 py-1.5 text-[11px] font-semibold transition-colors duration-150 ${
                  active
                    ? "bg-[var(--color-primary)] text-white"
                    : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                } ${focusRing}`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {rightStep === 1 && (
        <>
          <div data-lenis-prevent className="custom-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
                <Receipt className="mb-2 h-6 w-6 text-[var(--color-text-muted)]" aria-hidden="true" />
                <p className="text-xs font-semibold text-[var(--color-text-secondary)]">Cart is empty</p>
                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">Tap any POS product to add</p>
              </div>
            ) : (
              cart.map((line) => (
                <div key={line.product.id} className={`flex gap-2.5 rounded-[var(--radius-sm)] border p-2.5 ${cardClass}`}>
                  <img
                    src={line.product.image}
                    alt={line.product.name}
                    className="h-11 w-11 shrink-0 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-xs font-semibold">{line.product.name}</p>
                      <button
                        type="button"
                        onClick={() => onRemoveLine(line.product.id)}
                        aria-label={`Remove ${line.product.name}`}
                        className={`shrink-0 rounded-[3px] p-0.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-status-red-bg)] hover:text-[var(--color-status-red)] ${focusRing}`}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="truncate font-mono text-[10px] text-[var(--color-text-muted)]">{line.product.sku}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--color-border)]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(line.product.id, -1)}
                          aria-label="Decrease quantity"
                          className={`flex h-6 w-6 items-center justify-center rounded-s-[3px] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] ${focusRing}`}
                        >
                          <Minus className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <span className="numeric w-6 text-center text-xs font-semibold">{line.quantity}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(line.product.id, 1)}
                          aria-label="Increase quantity"
                          className={`flex h-6 w-6 items-center justify-center rounded-e-[3px] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] ${focusRing}`}
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="numeric text-xs font-semibold">
                        {(line.product.price * line.quantity).toLocaleString()}{" "}
                        <span className="font-mono text-[9px] font-normal text-[var(--color-text-muted)]">
                          {line.product.currency}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="shrink-0 space-y-2.5 border-t border-[var(--color-border)] p-3">
            <div className="flex items-baseline justify-between px-1">
              <span className="text-[11px] text-[var(--color-text-muted)]">Total (incl. VAT)</span>
              <span className="numeric text-base font-semibold">{totalDue.toLocaleString()} EGP</span>
            </div>
            <button
              type="button"
              onClick={() => onChangeStep(2)}
              disabled={cart.length === 0}
              className={`${primaryBtn} w-full`}
            >
              <span>Next: Details</span>
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {rightStep === 2 && (
        <>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            <div className={`space-y-2 rounded-[var(--radius-sm)] border p-3 ${cardClass}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold">Customer (Optional)</span>
                {customerName && (
                  <button
                    type="button"
                    onClick={onClearCustomer}
                    className={`rounded-[3px] text-[10px] font-medium text-[var(--color-status-red)] hover:underline ${focusRing}`}
                  >
                    Remove
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => onChangeSubView("customer")}
                className={`flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-dashed border-[var(--color-border-hover)] px-2.5 py-2.5 text-start transition-colors hover:border-[var(--color-primary-light)] hover:bg-[var(--color-surface)] ${focusRing}`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <UserPlus className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary-light)]" aria-hidden="true" />
                  <span className="truncate">
                    {customerName
                      ? `${customerName}${customerPhone ? ` · ${customerPhone}` : ""}`
                      : "Attach Customer Name & Phone"}
                  </span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)] rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>

            <div className={`space-y-2 rounded-[var(--radius-sm)] border p-3 ${cardClass}`}>
              <label htmlFor="pos-discount-code" className="block text-[11px] font-semibold">
                Promo Code
              </label>
              <div className="flex gap-1.5">
                <input
                  id="pos-discount-code"
                  type="text"
                  value={discountCode}
                  onChange={(e) => onDiscountCodeChange(e.target.value)}
                  placeholder="e.g. SAVE20"
                  className="field flex-1 font-mono uppercase"
                />
                <button type="button" onClick={onApplyDiscount} className="shrink-0 px-3 text-xs font-semibold">
                  <span className={`inline-flex items-center rounded-[var(--radius-sm)] border ${cardClass} px-3 py-2 transition-colors hover:border-[var(--color-border-hover)] ${focusRing}`}>
                    Apply
                  </span>
                </button>
              </div>
              {discountFeedback && (
                <p
                  role="status"
                  className={`text-[10px] font-medium ${
                    appliedDiscountRate > 0 ? "text-[var(--color-status-green)]" : "text-[var(--color-status-red)]"
                  }`}
                >
                  {discountFeedback}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 gap-2 border-t border-[var(--color-border)] p-3">
            <button type="button" onClick={() => onChangeStep(1)} className={ghostBtn}>
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              <span>Items</span>
            </button>
            <button type="button" onClick={() => onChangeStep(3)} className={`${primaryBtn} flex-1`}>
              <span>Next: Payment</span>
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {rightStep === 3 && (
        <>
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
            <dl className={`space-y-1 rounded-[var(--radius-sm)] border p-2.5 ${cardClass}`}>
              <div className="flex justify-between gap-2 text-[var(--color-text-muted)]">
                <dt>Subtotal</dt>
                <dd className="numeric">{subtotal.toLocaleString()} EGP</dd>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between gap-2 font-semibold text-[var(--color-status-green)]">
                  <dt>Discount ({appliedDiscountRate * 100}%)</dt>
                  <dd className="numeric">-{discountAmount.toLocaleString()} EGP</dd>
                </div>
              )}
              <div className="flex justify-between gap-2 text-[var(--color-text-muted)]">
                <dt>VAT (14%)</dt>
                <dd className="numeric">{vatAmount.toLocaleString()} EGP</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 border-t border-[var(--color-border)] pt-1.5">
                <dt className={monoLabel}>Total Due</dt>
                <dd className="numeric text-xl font-semibold">
                  {totalDue.toLocaleString()}{" "}
                  <span className="font-mono text-[10px] font-normal text-[var(--color-text-muted)]">EGP</span>
                </dd>
              </div>
            </dl>

            <div className="space-y-1.5">
              <span className={`${monoLabel} block`}>Payment Method</span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: "Cash", label: "Cash", icon: Banknote },
                  { id: "Card", label: "Visa / MC", icon: CreditCard },
                  { id: "Mada", label: "Mada / Meeza", icon: QrCode },
                  { id: "Wallet", label: "Wallet", icon: Smartphone },
                ].map((m) => {
                  const Icon = m.icon;
                  const isSelected = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectPaymentMethod(m.id as any)}
                      className={`flex items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-2 transition-colors duration-150 ${
                        isSelected
                          ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                          : "border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-primary)]"
                      } ${focusRing}`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate text-[11px] font-semibold">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {paymentMethod === "Cash" && totalDue > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--color-text-muted)]">Quick Cash</span>
                  {tenderedAmount > 0 && (
                    <span className="numeric text-[var(--color-status-green)]">
                      Change: {changeDue.toLocaleString()} EGP
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  {[totalDue, totalDue + 50, totalDue + 100, Math.ceil(totalDue / 100) * 100].map((amt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-pressed={tenderedAmount === amt}
                      onClick={() => onSelectTendered(amt)}
                      className={`numeric flex-1 rounded-[var(--radius-sm)] border py-1.5 text-[10px] font-semibold transition-colors duration-150 ${
                        tenderedAmount === amt
                          ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                          : "border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-hover)]"
                      } ${focusRing}`}
                    >
                      {amt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex shrink-0 gap-2 border-t border-[var(--color-border)] p-3">
            <button type="button" onClick={() => onChangeStep(2)} className={ghostBtn}>
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={onCompletePayment}
              disabled={cart.length === 0 || isProcessing}
              className={`${primaryBtn} flex-1`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {isProcessing ? "Processing…" : `Pay ${totalDue.toLocaleString()} EGP`}
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
