"use client";

import React, { useCallback, useState } from "react";
import {
  Camera,
  CheckCircle2,
  PackageCheck,
  Plus,
  Minus,
  Smartphone,
  Trash2,
  X,
  AlertTriangle,
} from "lucide-react";
import { useLanguage } from "../../i18n/LanguageContext";
import { barcodeApi, type ScanContext } from "../../lib/barcode-api";
import { useKeyboardWedgeScanner } from "../../hooks/useKeyboardWedgeScanner";
import { useRemotePhoneScanner } from "../../hooks/useRemotePhoneScanner";
import { UniversalScannerModal } from "./UniversalScannerModal";
import { PhoneScannerPairingModal } from "./PhoneScannerPairingModal";

type InventoryOp = "RECEIVING" | "STOCK_COUNT" | "ADJUSTMENT" | "DAMAGED" | "TRANSFER";

interface ScannedInventoryLine {
  key: string;
  productId: string;
  variantId: string | null;
  name: string;
  sku: string;
  barcode: string;
  currentStock: number;
  quantity: number;
  expectedQuantity?: number;
}

export interface InventoryScanOperationsModalProps {
  open: boolean;
  onClose: () => void;
  storeId: string | null;
  branches?: Array<{ id: string; name: string }>;
  onCompleted?: () => void;
}

export function InventoryScanOperationsModal({
  open,
  onClose,
  storeId,
  branches = [],
  onCompleted,
}: InventoryScanOperationsModalProps) {
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [operation, setOperation] = useState<InventoryOp>("RECEIVING");
  const [branchId, setBranchId] = useState<string>(branches[0]?.id || "");
  const [destinationBranchId, setDestinationBranchId] = useState<string>(branches[1]?.id || "");
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<ScannedInventoryLine[]>([]);
  const [manualCode, setManualCode] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const scanContext: ScanContext =
    operation === "RECEIVING"
      ? "RECEIVING"
      : operation === "STOCK_COUNT"
        ? "STOCK_COUNT"
        : operation === "TRANSFER"
          ? "TRANSFER"
          : "INVENTORY";

  const addResolvedProduct = useCallback(
    (preview: {
      productId: string;
      variantId: string | null;
      name: string;
      sku: string;
      barcode: string;
      availableQty: number;
    }) => {
      const key = `${preview.productId}::${preview.variantId || ""}`;
      setLines((prev) => {
        const idx = prev.findIndex((l) => l.key === key);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
          return copy;
        }
        return [
          {
            key,
            productId: preview.productId,
            variantId: preview.variantId,
            name: preview.name,
            sku: preview.sku,
            barcode: preview.barcode,
            currentStock: preview.availableQty,
            quantity: 1,
          },
          ...prev,
        ];
      });
    },
    [],
  );

  const handleScanCode = useCallback(
    async (rawCode: string, source: "CAMERA" | "MANUAL" | "KEYBOARD_WEDGE") => {
      if (!storeId) return;
      const res = await barcodeApi.processScan(storeId, {
        rawValue: rawCode,
        source,
        context: scanContext,
        branchId: branchId || undefined,
      });
      if (!res.found || !res.posCartPreview) {
        setFeedback({ ok: false, msg: res.error || tr("Product not found", "المنتج غير موجود") });
        throw new Error(res.error || tr("Product not found", "المنتج غير موجود"));
      }
      addResolvedProduct(res.posCartPreview);
      const msg = `${res.posCartPreview.name} (+1)`;
      setFeedback({ ok: true, msg });
      return msg;
    },
    [storeId, scanContext, branchId, addResolvedProduct, tr],
  );

  // USB / Bluetooth HID keyboard-wedge scanner
  useKeyboardWedgeScanner({
    enabled: open && !cameraOpen,
    onScan: (code) => {
      void handleScanCode(code, "KEYBOARD_WEDGE").catch(() => null);
    },
  });

  // Smartphone wireless scanner
  const phoneScanner = useRemotePhoneScanner({
    storeId: open ? storeId : null,
    context: scanContext,
    branchId: branchId || null,
    onRemoteScan: (scan) => {
      if (scan.found && scan.posCartPreview) {
        addResolvedProduct(scan.posCartPreview);
        setFeedback({ ok: true, msg: `${scan.posCartPreview.name} (${tr("via Phone", "عبر الهاتف")})` });
      } else {
        setFeedback({ ok: false, msg: scan.error || tr("Unknown barcode from phone", "باركود غير معروف من الهاتف") });
      }
    },
  });

  const handleCommit = async () => {
    if (!storeId || lines.length === 0) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await barcodeApi.executeInventoryOperation(storeId, {
        operation,
        items: lines.map((l) => ({
          productId: l.productId,
          variantId: l.variantId,
          quantity: l.quantity,
          ...(typeof l.expectedQuantity === "number" ? { expectedQuantity: l.expectedQuantity } : {}),
        })),
        branchId: branchId || null,
        destinationBranchId: operation === "TRANSFER" ? destinationBranchId || null : null,
        reason: reason.trim() || `${operation} via Matager Barcode Scanner`,
      });
      setFeedback({
        ok: true,
        msg: tr("Inventory operation committed successfully!", "تم تنفيذ عملية المخزون بنجاح!"),
      });
      setLines([]);
      onCompleted?.();
    } catch (err) {
      setFeedback({ ok: false, msg: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      dir={isAr ? "rtl" : "ltr"}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 bg-[var(--color-surface-elevated)] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]">
              <PackageCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">
                {tr("Scan-Driven Inventory & Receiving", "عمليات المخزون والاستلام بالباركود")}
              </h3>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                {tr("Supports USB/Bluetooth scanner, camera, smartphone & manual entry", "يدعم قارئ USB/Bluetooth والكاميرا والهاتف والإدخال اليدوي")}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Operation Mode Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(
              [
                ["RECEIVING", tr("Receiving", "استلام بضاعة")],
                ["STOCK_COUNT", tr("Stock Count", "جرد المخزون")],
                ["ADJUSTMENT", tr("Adjustment", "تعديل رصيد")],
                ["DAMAGED", tr("Damaged", "تالف")],
                ["TRANSFER", tr("Transfer", "تحويل فرع")],
              ] as const
            ).map(([op, label]) => (
              <button
                key={op}
                type="button"
                onClick={() => setOperation(op)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  operation === op
                    ? "border-indigo-500 bg-indigo-500/20 text-indigo-200"
                    : "border-white/10 bg-white/[0.03] text-[var(--color-text-dim)] hover:bg-white/10"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Branch Selectors for Transfer / Branch Tracking */}
          {branches.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
                  {operation === "TRANSFER" ? tr("Source Branch", "الفرع المصدر") : tr("Branch (Optional)", "الفرع (اختياري)")}
                </label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-white"
                >
                  <option value="">{tr("Main Warehouse", "المخزن الرئيسي")}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              {operation === "TRANSFER" && (
                <div>
                  <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
                    {tr("Destination Branch", "الفرع المستلم")}
                  </label>
                  <select
                    value={destinationBranchId}
                    onChange={(e) => setDestinationBranchId(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-white"
                  >
                    <option value="">{tr("Select destination...", "اختر الفرع المستلم...")}</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Scanner Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Camera className="h-3.5 w-3.5" />
              {tr("Camera Scan", "مسح بالكاميرا")}
            </button>
            <button
              type="button"
              onClick={() => setPhoneModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                phoneScanner.isPaired
                  ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                  : "border-white/15 bg-white/5 text-[var(--color-text-dim)] hover:bg-white/10"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              {phoneScanner.isPaired
                ? `${tr("Phone Connected", "الهاتف متصل")} (${phoneScanner.deviceName})`
                : tr("Connect Phone Scanner", "ربط ماسح الهاتف")}
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualCode.trim()) return;
                const code = manualCode.trim();
                setManualCode("");
                void handleScanCode(code, "MANUAL").catch(() => null);
              }}
              className="flex-1 min-w-[200px] flex gap-1.5"
            >
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={tr("Scan or type barcode / SKU...", "امسح أو أدخل الباركود...")}
                className="flex-1 rounded-lg border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium hover:bg-white/15 disabled:opacity-40"
              >
                {tr("Add", "إضافة")}
              </button>
            </form>
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                feedback.ok
                  ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                  : "border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"
              }`}
            >
              {feedback.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
              <span>{feedback.msg}</span>
            </div>
          )}

          {/* Scanned Items Table */}
          {lines.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 py-10 text-center text-xs text-[var(--color-text-muted)]">
              {tr(
                "Scan items using a USB scanner, camera, or paired smartphone to build your batch.",
                "امسح المنتجات باستخدام قارئ USB أو الكاميرا أو الهاتف المقترن لإضافتها هنا.",
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {lines.map((line) => (
                <div
                  key={line.key}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">{line.name}</div>
                    <div className="text-[11px] text-[var(--color-text-muted)] font-mono">
                      {line.barcode || line.sku} · {tr("Current Stock:", "المخزون الحالي:")}{" "}
                      <strong className="text-[var(--color-text-dim)]">{line.currentStock}</strong>
                    </div>
                  </div>

                  {operation === "RECEIVING" && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
                      <span>{tr("Expected:", "المتوقع:")}</span>
                      <input
                        type="number"
                        min={0}
                        value={line.expectedQuantity ?? ""}
                        onChange={(e) => {
                          const val = e.target.value === "" ? undefined : Number(e.target.value);
                          setLines((prev) =>
                            prev.map((l) => (l.key === line.key ? { ...l, expectedQuantity: val } : l)),
                          );
                        }}
                        className="w-16 rounded border border-white/15 bg-[var(--color-surface-elevated)] px-2 py-1 text-xs text-white text-center"
                      />
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) =>
                          prev.map((l) =>
                            l.key === line.key
                              ? { ...l, quantity: operation === "ADJUSTMENT" ? l.quantity - 1 : Math.max(0, l.quantity - 1) }
                              : l,
                          ),
                        )
                      }
                      className="h-7 w-7 rounded-lg border border-white/10 bg-white/5 flex items-center justify-center"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      value={line.quantity}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setLines((prev) =>
                          prev.map((l) => (l.key === line.key ? { ...l, quantity: val } : l)),
                        );
                      }}
                      className="w-14 rounded-lg border border-white/15 bg-[var(--color-surface-elevated)] py-1 text-center text-xs font-bold text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) =>
                          prev.map((l) => (l.key === line.key ? { ...l, quantity: l.quantity + 1 } : l)),
                        )
                      }
                      className="h-7 w-7 rounded-lg border border-white/10 bg-white/5 flex items-center justify-center"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                      className="p-1.5 text-[var(--color-status-red)] hover:text-[var(--color-status-red)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}

              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={tr("Optional reference / supplier note / reason...", "ملاحظة اختيارية / رقم فاتورة المورد / السبب...")}
                className="w-full rounded-lg border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-white"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 px-5 py-3 bg-white/[0.02]">
          <span className="text-xs text-[var(--color-text-muted)]">
            {tr(`${lines.length} product(s) scanned`, `تم مسح ${lines.length} منتج`)}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/15 px-3.5 py-2 text-xs font-medium text-[var(--color-text-dim)] hover:bg-white/10"
            >
              {tr("Close", "إغلاق")}
            </button>
            <button
              type="button"
              disabled={submitting || lines.length === 0}
              onClick={() => void handleCommit()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-status-green-solid)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-status-green-solid)] disabled:opacity-40"
            >
              <PackageCheck className="h-4 w-4" />
              {submitting ? tr("Saving...", "جارٍ الحفظ...") : tr("Commit Stock Update", "تأكيد تحديث المخزون")}
            </button>
          </div>
        </div>
      </div>

      <UniversalScannerModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        continuous
        onScan={(code, src) => handleScanCode(code, src)}
      />

      <PhoneScannerPairingModal
        open={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        phoneScanner={phoneScanner}
      />
    </div>
  );
}
