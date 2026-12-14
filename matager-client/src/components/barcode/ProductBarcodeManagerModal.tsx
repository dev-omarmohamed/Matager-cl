"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  History,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ScanBarcode,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { useLanguage } from "../../i18n/LanguageContext";
import {
  barcodeApi,
  type BarcodeIdentifier,
  type OneDBarcodeFormat,
} from "../../lib/barcode-api";
import { BarcodeQrPreview } from "./BarcodeQrPreview";
import type { PrintableLabelItem } from "./LabelPrintModal";

export interface ManagedProductVariant {
  id: string;
  name?: string;
  label?: string;
  sku?: string;
  barcode?: string;
  price?: number;
}

export interface ManagedProduct {
  id: string;
  name: string;
  nameAr?: string;
  sku?: string;
  barcode?: string;
  barcodes?: string[];
  price?: number;
  currency?: string;
  variants?: ManagedProductVariant[];
}

export interface ProductBarcodeManagerModalProps {
  open: boolean;
  onClose: () => void;
  storeId: string | null;
  product: ManagedProduct | null;
  onOpenPrintLabels: (items: PrintableLabelItem[]) => void;
  onChanged?: () => void;
}

const FORMAT_OPTIONS: Array<{ value: OneDBarcodeFormat; label: string }> = [
  { value: "EAN13", label: "EAN-13 (Standard Retail)" },
  { value: "CODE128", label: "Code 128 (Internal / Alphanumeric)" },
  { value: "EAN8", label: "EAN-8 (Compact Retail)" },
  { value: "UPCA", label: "UPC-A (12-digit)" },
  { value: "UPCE", label: "UPC-E (8-digit Compact)" },
  { value: "CODE39", label: "Code 39 (Industrial)" },
  { value: "ITF14", label: "ITF-14 (Carton / Case)" },
  { value: "GS1_128", label: "GS1-128 (Supply Chain / Batch)" },
];

export function ProductBarcodeManagerModal({
  open,
  onClose,
  storeId,
  product,
  onOpenPrintLabels,
  onChanged,
}: ProductBarcodeManagerModalProps) {
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [tab, setTab] = useState<"BARCODES" | "QR" | "HISTORY">("BARCODES");
  const [identifiers, setIdentifiers] = useState<BarcodeIdentifier[]>([]);
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [format, setFormat] = useState<OneDBarcodeFormat>("EAN13");
  const [manualCode, setManualCode] = useState("");
  const [qrMode, setQrMode] = useState<"STOREFRONT_URL" | "SIGNED_TOKEN">("STOREFRONT_URL");

  const loadData = useCallback(async () => {
    if (!storeId || !product?.id) return;
    setLoading(true);
    setError(null);
    try {
      const [list, hist] = await Promise.all([
        barcodeApi.listIdentifiers(storeId, { productId: product.id }),
        barcodeApi.getHistory(storeId, product.id),
      ]);
      setIdentifiers(list);
      setHistory(hist.history || []);
    } catch (err) {
      setError((err as Error).message || "Failed to load barcode identifiers.");
    } finally {
      setLoading(false);
    }
  }, [storeId, product?.id]);

  useEffect(() => {
    if (open && product?.id) {
      setSelectedVariantId("");
      setManualCode("");
      void loadData();
    }
  }, [open, product?.id, loadData]);

  if (!open || !product) return null;

  const activeBarcodes = identifiers.filter((i) => i.kind === "BARCODE" && i.status === "ACTIVE");
  const activeQrs = identifiers.filter((i) => i.kind === "QR" && i.status === "ACTIVE");
  const variants = Array.isArray(product.variants) ? product.variants : [];

  const handleGenerateBarcode = async () => {
    if (!storeId) return;
    setBusy(true);
    setError(null);
    try {
      await barcodeApi.generateBarcode(storeId, {
        format,
        entityType: selectedVariantId ? "VARIANT" : "PRODUCT",
        entityId: selectedVariantId || product.id,
        productId: product.id,
        variantId: selectedVariantId || undefined,
        setPrimary: true,
      });
      await loadData();
      onChanged?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAssignManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId || !manualCode.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await barcodeApi.assignBarcode(storeId, {
        code: manualCode.trim(),
        format,
        entityType: selectedVariantId ? "VARIANT" : "PRODUCT",
        entityId: selectedVariantId || product.id,
        productId: product.id,
        variantId: selectedVariantId || undefined,
        source: "MANUAL",
        setPrimary: true,
      });
      setManualCode("");
      await loadData();
      onChanged?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateQr = async (forceRegenerate = false) => {
    if (!storeId) return;
    setBusy(true);
    setError(null);
    try {
      await barcodeApi.generateQr(storeId, {
        entityType: selectedVariantId ? "VARIANT" : "PRODUCT",
        entityId: selectedVariantId || product.id,
        productId: product.id,
        variantId: selectedVariantId || undefined,
        mode: qrMode,
        forceRegenerate,
      });
      await loadData();
      onChanged?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate = async (id: string) => {
    if (!storeId) return;
    setBusy(true);
    setError(null);
    try {
      await barcodeApi.deactivateIdentifier(storeId, id, "Deactivated by merchant");
      await loadData();
      onChanged?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const buildPrintableItems = (): PrintableLabelItem[] => {
    const out: PrintableLabelItem[] = [];
    const primaryQr = activeQrs[0]?.qrPayload || undefined;

    if (activeBarcodes.length > 0) {
      for (const b of activeBarcodes) {
        const v = b.variantId ? variants.find((x) => String(x.id || x.sku) === b.variantId) : null;
        out.push({
          id: b.id,
          productName: product.name,
          productNameAr: product.nameAr,
          variantName: v ? v.name || v.label || v.sku : undefined,
          sku: v?.sku || product.sku,
          barcode: b.code,
          barcodeFormat: b.format,
          qrPayload: primaryQr,
          price: typeof v?.price === "number" ? v.price : product.price,
          currency: product.currency || "EGP",
          copies: 1,
        });
      }
    } else if (product.barcode || product.sku) {
      out.push({
        id: product.id,
        productName: product.name,
        productNameAr: product.nameAr,
        sku: product.sku,
        barcode: product.barcode || product.sku || product.id,
        barcodeFormat: "CODE128",
        qrPayload: primaryQr,
        price: product.price,
        currency: product.currency || "EGP",
        copies: 1,
      });
    }
    return out;
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      dir={isAr ? "rtl" : "ltr"}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 bg-[var(--color-surface-elevated)] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
              <ScanBarcode className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold truncate">
                {tr("Barcodes & QR Codes", "الباركود ورموز QR")} — {isAr && product.nameAr ? product.nameAr : product.name}
              </h3>
              <p className="text-[11px] text-[var(--color-text-muted)] font-mono">
                SKU: {product.sku || "—"} · {variants.length} {tr("variants", "متغيرات")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenPrintLabels(buildPrintableItems())}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition"
            >
              <Printer className="h-3.5 w-3.5" />
              {tr("Print Labels", "طباعة الملصقات")}
            </button>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-white/10">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/10 px-5 gap-4 text-xs">
          {(
            [
              ["BARCODES", tr("Barcodes", "الباركود"), ScanBarcode],
              ["QR", tr("QR Codes", "رموز QR"), QrCode],
              ["HISTORY", tr("History", "السجل"), History],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 py-2.5 border-b-2 font-medium transition ${
                tab === key
                  ? "border-indigo-500 text-indigo-300"
                  : "border-transparent text-[var(--color-text-muted)] hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] px-3 py-2 text-xs text-[var(--color-status-red)]">
              {error}
            </div>
          )}

          {/* Target selector (Product vs Specific Variant) */}
          {tab !== "HISTORY" && variants.length > 0 && (
            <div>
              <label className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-1">
                {tr("Assign target (Product or specific Variant)", "الهدف (المنتج أو متغير محدد)")}
              </label>
              <select
                value={selectedVariantId}
                onChange={(e) => setSelectedVariantId(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-white"
              >
                <option value="">{tr("Main Product", "المنتج الرئيسي")}</option>
                {variants.map((v) => {
                  const vid = String(v.id || v.sku || "");
                  return (
                    <option key={vid} value={vid}>
                      {tr("Variant:", "متغير:")} {v.name || v.label || v.sku || vid}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {tab === "BARCODES" && (
            <>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
                      {tr("Barcode Format", "صيغة الباركود")}
                    </label>
                    <select
                      value={format}
                      onChange={(e) => setFormat(e.target.value as OneDBarcodeFormat)}
                      className="w-full rounded-lg border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-white"
                    >
                      {FORMAT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleGenerateBarcode()}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--color-status-green-solid)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-status-green-solid)] disabled:opacity-40 transition"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      {tr("Auto-Generate Valid Barcode", "توليد باركود تلقائي")}
                    </button>
                  </div>
                </div>

                <form onSubmit={handleAssignManual} className="flex gap-2 pt-2 border-t border-white/10">
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder={tr("Or type existing manufacturer barcode...", "أو أدخل باركود المصنع يدوياً...")}
                    className="flex-1 rounded-lg border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={busy || !manualCode.trim()}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/20 px-3 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/30 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {tr("Assign", "تعيين")}
                  </button>
                </form>
              </div>

              {loading ? (
                <div className="py-8 text-center text-xs text-[var(--color-text-muted)]">{tr("Loading...", "جارٍ التحميل...")}</div>
              ) : activeBarcodes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 py-8 text-center text-xs text-[var(--color-text-muted)]">
                  {tr(
                    "No registered barcodes yet. Click Auto-Generate or assign an existing barcode above.",
                    "لا يوجد باركود مسجل بعد. اضغط على توليد تلقائي أو أدخل باركود يدوياً أعلاه.",
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {activeBarcodes.map((item) => {
                    const variantObj = item.variantId
                      ? variants.find((v) => String(v.id || v.sku) === item.variantId)
                      : null;
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3"
                      >
                        <div className="space-y-1 text-center sm:text-start">
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                            <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-300">
                              {item.format}
                            </span>
                            <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-[var(--color-text-dim)]">
                              {item.source}
                            </span>
                            {variantObj && (
                              <span className="rounded bg-[var(--color-status-amber-bg)] px-2 py-0.5 text-[10px] text-[var(--color-status-amber)]">
                                {variantObj.name || variantObj.label || variantObj.sku}
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-sm font-semibold">{item.code}</div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeactivate(item.id)}
                            className="inline-flex items-center gap-1 text-[11px] text-[var(--color-status-red)] hover:text-[var(--color-status-red)] pt-1"
                          >
                            <Trash2 className="h-3 w-3" />
                            {tr("Deactivate", "إلغاء التفعيل")}
                          </button>
                        </div>

                        <BarcodeQrPreview
                          code={item.code}
                          format={item.format}
                          storeId={storeId}
                          height={44}
                          showDownload
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === "QR" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <select
                  value={qrMode}
                  onChange={(e) => setQrMode(e.target.value as "STOREFRONT_URL" | "SIGNED_TOKEN")}
                  className="flex-1 rounded-lg border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-white"
                >
                  <option value="STOREFRONT_URL">
                    {tr("Customer Storefront URL QR (Public Shareable)", "رمز QR لصفحة المنتج بالمتجر (عام للمشاركة)")}
                  </option>
                  <option value="SIGNED_TOKEN">
                    {tr("Internal Signed QR (POS / Inventory / Tamper-Proof)", "رمز QR داخلي موقع (لنقطة البيع والمخزون)")}
                  </option>
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGenerateQr(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  {tr("Generate QR", "توليد رمز QR")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGenerateQr(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-[var(--color-text-dim)] hover:bg-white/10"
                  title={tr("Regenerate QR", "إعادة توليد")}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeQrs.map((qr) => (
                  <div
                    key={qr.id}
                    className="rounded-xl border border-white/10 bg-white/[0.02] p-4 flex flex-col items-center text-center gap-2"
                  >
                    <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-300">
                      {qr.qrMode === "STOREFRONT_URL"
                        ? tr("Storefront Share QR", "رمز المتجر")
                        : tr("Internal Signed QR", "رمز داخلي موقع")}
                    </span>
                    <BarcodeQrPreview
                      code={qr.qrPayload || qr.code}
                      format="QR"
                      storeId={storeId}
                      qrSize={140}
                      showDownload
                    />
                    <div className="text-[10px] font-mono text-[var(--color-text-muted)] break-all max-w-full line-clamp-2">
                      {qr.qrPayload || qr.code}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "HISTORY" && (
            <div className="space-y-2">
              {history.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--color-text-muted)]">
                  {tr("No barcode audit events recorded yet.", "لا توجد أحداث مسجلة بعد.")}
                </div>
              ) : (
                history.map((h, idx) => (
                  <div
                    key={String(h.id || idx)}
                    className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold text-indigo-300">{String(h.action || "")}</div>
                      <div className="text-[11px] text-[var(--color-text-muted)]">
                        {String(h.actorName || "")}
                        {h.reason ? ` · ${String(h.reason)}` : ""}
                      </div>
                    </div>
                    <span className="text-[10px] text-[var(--color-text-muted)] font-mono">
                      {h.createdAt ? new Date(String(h.createdAt)).toLocaleString() : ""}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
