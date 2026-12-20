"use client";

import React, { useEffect, useRef, useState } from "react";
import { Printer, RefreshCw, X, CheckCircle2 } from "lucide-react";
import { BarcodeQrPreview } from "@/components/barcode/BarcodeQrPreview";
import { useDashboardLanguage } from "@/lib/i18n";
import { PosReceiptPayload, posApi } from "@/lib/pos-api";

interface PosReceiptModalProps {
  storeId: string;
  receipt: PosReceiptPayload;
  autoPrint?: boolean;
  onClose: () => void;
  onNewSale?: () => void;
}

export const PosReceiptModal: React.FC<PosReceiptModalProps> = ({
  storeId,
  receipt,
  autoPrint = false,
  onClose,
  onNewSale,
}) => {
  const { locale, dir, t } = useDashboardLanguage();
  const pt = t.pos;
  const [paperWidth, setPaperWidth] = useState<"58mm" | "80mm" | "A4">(
    receipt.receiptSettings.paperWidth || "80mm",
  );
  const [reprinting, setReprinting] = useState(false);
  const [reprintCount, setReprintCount] = useState<number>(
    Number(receipt.transaction?.receiptReprintCount || 0),
  );
  const autoPrintedRef = useRef(false);

  useEffect(() => {
    if (!autoPrint || autoPrintedRef.current || typeof window === "undefined") return;
    autoPrintedRef.current = true;
    const timer = setTimeout(() => {
      window.print();
    }, 350);
    return () => clearTimeout(timer);
  }, [autoPrint]);

  const tx = receipt.transaction;
  const store = receipt.store;
  const cfg = receipt.receiptSettings;
  const isAr = locale === "ar";
  const cur = tx.currency || store.currency || "EGP";

  const fmt = (val: unknown) =>
    `${Number(val || 0).toLocaleString(isAr ? "ar-EG" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${cur}`;

  const handlePrint = async (isReprint = false) => {
    if (isReprint && tx.id) {
      setReprinting(true);
      try {
        const updated = await posApi.reprintReceipt(storeId, tx.id);
        setReprintCount(Number(updated.transaction?.receiptReprintCount || reprintCount + 1));
      } catch {
        // Still allow local print
      } finally {
        setReprinting(false);
      }
    }
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
    >
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-[var(--shadow-pop)]">
        {/* Top Action Bar (hidden during print) */}
        <div className="pos-no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--color-border)] bg-[var(--color-canvas)]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-[var(--color-status-green)]" />
            <span className="font-semibold text-sm text-[var(--color-text-primary)]">
              {pt.receiptTitle} · {tx.receiptNumber || tx.orderNumber}
            </span>
            {reprintCount > 0 && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] font-medium">
                {pt.reprintReceipt} #{reprintCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {(["58mm", "80mm", "A4"] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaperWidth(w)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                  paperWidth === w
                    ? "bg-[var(--color-primary)] text-white border-[var(--color-primary-light)]"
                    : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                }`}
              >
                {w === "58mm" ? pt.paper58 : w === "80mm" ? pt.paper80 : pt.paperA4}
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Receipt Area */}
        <div className="flex-1 overflow-y-auto p-6 flex justify-center bg-[var(--color-surface-active)] dark:bg-[color-mix(in_srgb,var(--color-canvas)_70%,transparent)]">
          <div
            id="pos-receipt-print-area"
            data-paper-width={paperWidth}
            dir={dir}
            className={`bg-white text-black rounded-lg shadow-md p-5 font-sans ${
              paperWidth === "58mm"
                ? "w-[260px] text-[11px]"
                : paperWidth === "80mm"
                  ? "w-[340px] text-xs"
                  : "w-full max-w-[600px] text-sm"
            }`}
          >
            {/* Header */}
            <div className="text-center border-b border-dashed border-[var(--color-border-hover)] pb-3 mb-3">
              {cfg.showLogo !== false && store.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={store.logoUrl}
                  alt={store.name}
                  className="h-10 mx-auto mb-1.5 object-contain"
                />
              )}
              <div className="font-bold text-base leading-tight">
                {isAr ? store.nameAr || store.name : store.name}
              </div>
              {store.nameAr && store.name && store.nameAr !== store.name && (
                <div className="text-[11px] text-[var(--color-text-secondary)]">
                  {isAr ? store.name : store.nameAr}
                </div>
              )}
              {cfg.showStoreAddress !== false && store.address && (
                <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">{store.address}</div>
              )}
              {store.phone && <div className="text-[11px] text-[var(--color-text-secondary)]">{store.phone}</div>}
              {store.taxRegistrationNumber && (
                <div className="text-[11px] font-medium mt-0.5">
                  {isAr ? "الرقم الضريبي:" : "Tax Reg #:"} {store.taxRegistrationNumber}
                </div>
              )}
              {(isAr ? cfg.headerAr || cfg.header : cfg.header || cfg.headerAr) && (
                <div className="text-[11px] text-[var(--color-text-secondary)] mt-1">
                  {isAr ? cfg.headerAr || cfg.header : cfg.header || cfg.headerAr}
                </div>
              )}
            </div>

            {/* Metadata */}
            <div className="grid grid-cols-2 gap-y-1 text-[11px] border-b border-dashed border-[var(--color-border-hover)] pb-2.5 mb-2.5">
              <div>
                <span className="text-[var(--color-text-muted)]">{pt.receiptNumber}: </span>
                <span className="font-semibold">{tx.receiptNumber || tx.orderNumber}</span>
              </div>
              <div className="text-end">
                {new Date(tx.createdAt || Date.now()).toLocaleString(isAr ? "ar-EG" : "en-US")}
              </div>
              {cfg.showCashierName !== false && (
                <div>
                  <span className="text-[var(--color-text-muted)]">{pt.cashier}: </span>
                  <span>{tx.cashierName || "—"}</span>
                </div>
              )}
              {cfg.showTerminalCode !== false && (
                <div className="text-end">
                  <span className="text-[var(--color-text-muted)]">{pt.terminal}: </span>
                  <span>{tx.terminalName || tx.terminalId || "—"}</span>
                </div>
              )}
              {tx.customerName && (
                <div className="col-span-2">
                  <span className="text-[var(--color-text-muted)]">{pt.customers}: </span>
                  <span className="font-medium">{tx.customerName}</span>
                  {tx.customerPhone ? ` (${tx.customerPhone})` : ""}
                </div>
              )}
            </div>

            {/* Line Items */}
            <table className="w-full text-[11px] border-b border-dashed border-[var(--color-border-hover)] pb-2 mb-2.5">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-[var(--color-text-secondary)]">
                  <th className="py-1 text-start font-semibold">{isAr ? "الصنف" : "Item"}</th>
                  <th className="py-1 text-center font-semibold">{isAr ? "الكمية" : "Qty"}</th>
                  <th className="py-1 text-end font-semibold">{isAr ? "الإجمالي" : "Total"}</th>
                </tr>
              </thead>
              <tbody>
                {(tx.items || []).map((item: any, idx: number) => (
                  <tr key={idx} className="border-b border-[var(--color-border-subtle)]">
                    <td className="py-1.5 pe-1">
                      <div className="font-medium leading-tight">
                        {isAr ? item.nameArSnapshot || item.nameSnapshot : item.nameSnapshot}
                      </div>
                      <div className="text-[10px] text-[var(--color-text-muted)]">
                        {fmt(item.unitPrice)}
                        {item.unitOfMeasure && item.unitOfMeasure !== "piece"
                          ? ` / ${item.unitOfMeasure}`
                          : ""}
                        {item.discountAmount > 0 ? ` (-${fmt(item.discountAmount)})` : ""}
                      </div>
                    </td>
                    <td className="py-1.5 text-center align-top">{item.quantity}</td>
                    <td className="py-1.5 text-end align-top font-medium">{fmt(item.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Financial Summary */}
            <div className="space-y-1 text-[11px] border-b border-dashed border-[var(--color-border-hover)] pb-2.5 mb-2.5">
              <div className="flex justify-between">
                <span>{pt.subtotal}</span>
                <span>{fmt(tx.subtotal)}</span>
              </div>
              {Number(tx.discountAmount || 0) > 0 && (
                <div className="flex justify-between text-[var(--color-status-green)]">
                  <span>{pt.cartDiscount}</span>
                  <span>-{fmt(tx.discountAmount)}</span>
                </div>
              )}
              {cfg.showTaxOnReceipt && (
                <div className="flex justify-between">
                  <span>
                    {pt.vat} ({Math.round(Number(tx.taxRateApplied || 0.14) * 100)}%)
                    {tx.taxInclusive ? ` · ${pt.vatInclusive}` : ""}
                  </span>
                  <span>{fmt(tx.taxAmount)}</span>
                </div>
              )}
              {Number(tx.roundingAdjustment || 0) !== 0 && (
                <div className="flex justify-between">
                  <span>{pt.rounding}</span>
                  <span>{fmt(tx.roundingAdjustment)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-[var(--color-border)]">
                <span>{pt.totalPayable}</span>
                <span>{fmt(tx.totalAmount)}</span>
              </div>
            </div>

            {/* Payments */}
            <div className="space-y-1 text-[11px] border-b border-dashed border-[var(--color-border-hover)] pb-2.5 mb-2.5">
              {(tx.paymentAllocations || [{ method: tx.paymentMethod, amount: tx.totalAmount }]).map(
                (p: any, i: number) => (
                  <div key={i} className="flex justify-between">
                    <span>
                      {(pt.paymentMethods as Record<string, string>)[p.method] || p.method}
                      {p.reference ? ` (#${p.reference})` : ""}
                    </span>
                    <span className="font-medium">{fmt(p.amount)}</span>
                  </div>
                ),
              )}
              {Number(tx.amountTendered || 0) > 0 && (
                <div className="flex justify-between text-[var(--color-text-secondary)]">
                  <span>{pt.amountReceived}</span>
                  <span>{fmt(tx.amountTendered)}</span>
                </div>
              )}
              {Number(tx.changeDue || 0) > 0 && (
                <div className="flex justify-between font-semibold">
                  <span>{pt.changeDue}</span>
                  <span>{fmt(tx.changeDue)}</span>
                </div>
              )}
            </div>

            {/* Footer & Return Policy */}
            <div className="text-center space-y-1.5 text-[10px] text-[var(--color-text-secondary)]">
              {(isAr ? cfg.returnPolicyAr || cfg.returnPolicy : cfg.returnPolicy || cfg.returnPolicyAr) && (
                <p className="leading-snug">
                  {isAr ? cfg.returnPolicyAr || cfg.returnPolicy : cfg.returnPolicy || cfg.returnPolicyAr}
                </p>
              )}
              <p className="font-semibold text-[var(--color-text-primary)]">
                {isAr ? cfg.footerAr || cfg.footer : cfg.footer || cfg.footerAr}
              </p>
              {cfg.showBarcode !== false && (
                <div className="pt-1.5 flex flex-col items-center">
                  <BarcodeQrPreview
                    code={String(tx.orderNumber || tx.receiptNumber || tx.id)}
                    format="CODE128"
                  />
                </div>
              )}
              {cfg.showQrOnReceipt && (
                <div className="pt-2 flex flex-col items-center gap-1">
                  <BarcodeQrPreview
                    code={String(tx.orderNumber || tx.receiptNumber || tx.id)}
                    format="QR"
                    qrSize={92}
                  />
                  <div className="font-mono text-[9px] text-[var(--color-text-muted)]">
                    REF: {tx.orderNumber || tx.id} · MATAGER POS
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="pos-no-print flex items-center justify-between gap-3 px-5 py-3.5 border-t border-[var(--color-border)] bg-[var(--color-canvas)]">
          <button
            type="button"
            onClick={() => handlePrint(true)}
            disabled={reprinting}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--color-border)] text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reprinting ? "animate-spin" : ""}`} />
            {pt.reprintReceipt}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handlePrint(false)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] text-white text-xs font-semibold shadow-sm"
            >
              <Printer className="w-4 h-4" />
              {pt.printReceipt}
            </button>
            {onNewSale && (
              <button
                type="button"
                onClick={onNewSale}
                className="px-4 py-2 rounded-xl bg-[var(--color-status-green-solid)] hover:brightness-110 text-white text-xs font-semibold"
              >
                {pt.newSale}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
