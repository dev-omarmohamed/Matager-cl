"use client";

import React, { useEffect, useState } from "react";
import { Ban, Camera, Printer, RotateCcw, Search, X } from "lucide-react";
import { UniversalScannerModal } from "@/components/barcode/UniversalScannerModal";
import { barcodeApi } from "@/lib/barcode-api";
import { useDashboardLanguage } from "@/lib/i18n";
import {
  generateIdempotencyKey,
  posApi,
  PosReceiptPayload,
  ReturnDisposition,
  ReturnReason,
} from "@/lib/pos-api";

interface PosTransactionsModalProps {
  storeId: string;
  terminalId?: string;
  shiftId?: string;
  currency: string;
  onOpenReceipt: (receipt: PosReceiptPayload) => void;
  onClose: () => void;
}

export const PosTransactionsModal: React.FC<PosTransactionsModalProps> = ({
  storeId,
  terminalId,
  shiftId,
  currency,
  onOpenReceipt,
  onClose,
}) => {
  const { locale, dir, t } = useDashboardLanguage();
  const pt = t.pos;
  const isAr = locale === "ar";

  const [transactions, setTransactions] = useState<Record<string, any>[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Record<string, any> | null>(null);
  const [mode, setMode] = useState<"list" | "return" | "void">("list");

  // Return form state
  const [returnQtys, setReturnQtys] = useState<Record<number, number>>({});
  const [disposition, setDisposition] = useState<ReturnDisposition>("RESTOCK");
  const [reason, setReason] = useState<ReturnReason>("CUSTOMER_CHANGED_MIND");
  const [refundMethod, setRefundMethod] = useState<"CASH" | "ORIGINAL_METHOD" | "STORE_CREDIT">("CASH");
  const [managerPin, setManagerPin] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const loadList = async (q = search) => {
    setLoading(true);
    setError(null);
    try {
      const list = await posApi.listTransactions(storeId, { search: q.trim() || undefined, limit: 60 });
      setTransactions(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadList("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  const fmt = (v: unknown) =>
    `${Number(v || 0).toLocaleString(isAr ? "ar-EG" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${currency}`;

  const handleOpenReceipt = async (txId: string) => {
    try {
      const receipt = await posApi.getReceipt(storeId, txId);
      onOpenReceipt(receipt);
    } catch (err: any) {
      setError(err?.message || "Failed to load receipt");
    }
  };

  const startReturn = (tx: Record<string, any>) => {
    setSelected(tx);
    const initial: Record<number, number> = {};
    (tx.items || []).forEach((it: any, idx: number) => {
      initial[idx] = Number(it.quantity || 1);
    });
    setReturnQtys(initial);
    setError(null);
    setMode("return");
  };

  const submitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const items = (selected.items || [])
      .map((it: any, idx: number) => ({
        productId: it.productId || undefined,
        variantId: it.variantId || undefined,
        skuSnapshot: it.skuSnapshot || undefined,
        quantity: Number(returnQtys[idx] || 0),
        disposition,
        reason,
      }))
      .filter((i: any) => i.quantity > 0);

    if (items.length === 0) {
      setError(isAr ? "اختر صنفاً واحداً على الأقل للاسترجاع" : "Select at least one item to return");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await posApi.createReturn(storeId, {
        originalTransactionId: selected.id,
        terminalId,
        shiftId,
        refundMethod,
        notes: notes.trim() || undefined,
        managerPin: managerPin.trim() || undefined,
        idempotencyKey: generateIdempotencyKey("ret"),
        items,
      });
      setMode("list");
      setSelected(null);
      setManagerPin("");
      setNotes("");
      await loadList();
    } catch (err: any) {
      setError(err?.message || "Return failed");
    } finally {
      setSubmitting(false);
    }
  };

  const submitVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !notes.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await posApi.voidTransaction(storeId, selected.id, {
        reason: notes.trim(),
        managerPin: managerPin.trim() || undefined,
      });
      setMode("list");
      setSelected(null);
      setManagerPin("");
      setNotes("");
      await loadList();
    } catch (err: any) {
      setError(err?.message || "Void failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir={dir} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-[var(--shadow-pop)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)] bg-[var(--color-canvas)]">
          <h2 className="text-base font-bold text-[var(--color-text-primary)]">{pt.transactions}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-[var(--color-text-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-xs">
              {error}
            </div>
          )}

          {mode === "list" && (
            <>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && loadList(search)}
                    placeholder={isAr ? "ابحث برقم الفاتورة أو العميل أو الهاتف..." : "Search receipt #, customer, phone..."}
                    className="w-full ps-9 pe-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] text-xs font-semibold"
                  title={isAr ? "مسح باركود الفاتورة أو المنتج" : "Scan Receipt QR or Product Barcode"}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isAr ? "مسح" : "Scan"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadList(search)}
                  className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white text-xs font-semibold"
                >
                  {isAr ? "بحث" : "Search"}
                </button>
              </div>

              <UniversalScannerModal
                open={scannerOpen}
                onClose={() => setScannerOpen(false)}
                title="Scan Receipt QR for Lookup / Return"
                titleAr="امسح رمز QR للفاتورة للبحث أو الاسترجاع"
                onScan={async (code, src) => {
                  try {
                    const res = await barcodeApi.processScan(storeId, {
                      rawValue: code,
                      source: src,
                      context: "RETURN",
                    });
                    const q = String(res.order?.orderNumber || res.order?.receiptNumber || res.normalizedValue || code);
                    setSearch(q);
                    await loadList(q);
                    return q;
                  } catch {
                    setSearch(code);
                    await loadList(code);
                    return code;
                  }
                }}
              />

              <div className="space-y-2">
                {loading ? (
                  <div className="text-center py-10 text-xs text-[var(--color-text-muted)]">
                    {isAr ? "جاري التحميل..." : "Loading..."}
                  </div>
                ) : transactions.length === 0 ? (
                  <div className="text-center py-10 text-xs text-[var(--color-text-muted)]">
                    {isAr ? "لا توجد معاملات" : "No POS transactions found"}
                  </div>
                ) : (
                  transactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)]"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-[var(--color-text-primary)]">
                            {tx.receiptNumber || tx.orderNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-primary)] text-white">
                            {tx.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                          {tx.customerName || pt.walkInGuest} · {tx.paymentMethod} ·{" "}
                          {new Date(tx.createdAt).toLocaleString(isAr ? "ar-EG" : "en-US")}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[var(--color-text-primary)] me-2">
                          {fmt(tx.totalAmount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenReceipt(tx.id)}
                          className="p-2 rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] text-xs"
                          title={pt.printReceipt}
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {["COMPLETED", "PARTIALLY_RETURNED", "PARTIALLY_PAID"].includes(
                          String(tx.status || "").toUpperCase(),
                        ) && (
                          <>
                            <button
                              type="button"
                              onClick={() => startReturn(tx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] text-xs font-semibold hover:bg-[var(--color-status-amber-bg)]"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              {pt.returnItems}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(tx);
                                setError(null);
                                setMode("void");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-status-red-bg)] text-[var(--color-status-red)] text-xs font-semibold hover:bg-[var(--color-status-red-bg)]"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              {pt.voidSale}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {mode === "return" && selected && (
            <form onSubmit={submitReturn} className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold">
                  {pt.returnItems}: {selected.receiptNumber || selected.orderNumber}
                </div>
                <button type="button" onClick={() => setMode("list")} className="text-xs text-[var(--color-primary-light)]">
                  {isAr ? "رجوع" : "Back"}
                </button>
              </div>

              <div className="space-y-2">
                {(selected.items || []).map((item: any, idx: number) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-xs"
                  >
                    <div>
                      <div className="font-semibold">{item.nameSnapshot}</div>
                      <div className="text-[11px] text-[var(--color-text-muted)]">
                        {fmt(item.unitPrice)} × {item.quantity}
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={item.quantity}
                      value={returnQtys[idx] ?? 0}
                      onChange={(e) =>
                        setReturnQtys((prev) => ({ ...prev, [idx]: Number(e.target.value || 0) }))
                      }
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-center font-bold"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
                    {pt.disposition}
                  </label>
                  <select
                    value={disposition}
                    onChange={(e) => setDisposition(e.target.value as ReturnDisposition)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)]"
                  >
                    <option value="RESTOCK">{pt.dispositions.RESTOCK}</option>
                    <option value="DAMAGED">{pt.dispositions.DAMAGED}</option>
                    <option value="QUARANTINE">{pt.dispositions.QUARANTINE}</option>
                    <option value="DO_NOT_RESTOCK">{pt.dispositions.DO_NOT_RESTOCK}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
                    {pt.refundMethod}
                  </label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)]"
                  >
                    <option value="CASH">{pt.paymentMethods.CASH}</option>
                    <option value="ORIGINAL_METHOD">{isAr ? "نفس طريقة الدفع" : "Original Method"}</option>
                    <option value="STORE_CREDIT">{pt.paymentMethods.STORE_CREDIT}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
                    {isAr ? "سبب المرتجع" : "Reason"}
                  </label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value as ReturnReason)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)]"
                  >
                    <option value="CUSTOMER_CHANGED_MIND">{isAr ? "رغبة العميل" : "Changed Mind"}</option>
                    <option value="DAMAGED">{isAr ? "منتج تالف" : "Damaged"}</option>
                    <option value="DEFECTIVE">{isAr ? "عيب صناعة" : "Defective"}</option>
                    <option value="WRONG_ITEM">{isAr ? "صنف خاطئ" : "Wrong Item"}</option>
                    <option value="WRONG_SIZE_COLOR">{isAr ? "مقاس أو لون مختلف" : "Wrong Size/Color"}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value)}
                  placeholder={pt.managerPinPlaceholder}
                  className="px-3 py-2 rounded-xl border border-[var(--color-status-amber-border)] bg-[var(--color-canvas)] text-xs"
                />
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isAr ? "ملاحظات إضافية..." : "Notes..."}
                  className="px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[var(--color-status-amber-solid)] hover:brightness-110 text-white text-xs font-bold"
              >
                {submitting ? (isAr ? "جاري التنفيذ..." : "Processing...") : pt.returnItems}
              </button>
            </form>
          )}

          {mode === "void" && selected && (
            <form onSubmit={submitVoid} className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold text-[var(--color-status-red)]">
                  {pt.voidSale}: {selected.receiptNumber || selected.orderNumber}
                </div>
                <button type="button" onClick={() => setMode("list")} className="text-xs text-[var(--color-primary-light)]">
                  {isAr ? "رجوع" : "Back"}
                </button>
              </div>
              <input
                type="text"
                required
                minLength={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isAr ? "سبب إلغاء الفاتورة (إلزامي)..." : "Void reason (required)..."}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-xs"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={managerPin}
                onChange={(e) => setManagerPin(e.target.value)}
                placeholder={pt.managerPinPlaceholder}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--color-status-amber-border)] bg-[var(--color-canvas)] text-xs"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[var(--color-status-red-solid)] hover:brightness-110 text-white text-xs font-bold"
              >
                {submitting ? (isAr ? "جاري الإلغاء..." : "Voiding...") : pt.voidSale}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
