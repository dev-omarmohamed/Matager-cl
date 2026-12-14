"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Minus, Plus, Printer, Settings2, X } from "lucide-react";
import { useLanguage } from "../../i18n/LanguageContext";
import { barcodeApi, type BarcodeFormat, type LabelTemplate } from "../../lib/barcode-api";
import { renderBarcodeToSvgString, renderQrToSvgString } from "../../lib/barcode-client-utils";

export interface PrintableLabelItem {
  id: string;
  productName: string;
  productNameAr?: string;
  variantName?: string;
  sku?: string;
  barcode: string;
  barcodeFormat?: BarcodeFormat;
  qrPayload?: string;
  price?: number;
  currency?: string;
  copies: number;
}

export interface LabelPrintModalProps {
  open: boolean;
  onClose: () => void;
  storeId: string | null;
  storeName?: string;
  storeLogoUrl?: string;
  items: PrintableLabelItem[];
}

const FALLBACK_TEMPLATES: LabelTemplate[] = [
  {
    id: "preset-standard-retail",
    storeId: "",
    name: "Standard Retail Label (50×30mm)",
    nameAr: "ملصق بيع بالتجزئة قياسي (50×30 مم)",
    widthMm: 50,
    heightMm: 30,
    pageFormat: "THERMAL",
    columns: 1,
    rows: 1,
    gapMm: 2,
    marginMm: 2.5,
    fontSizePt: 8,
    showStoreLogo: true,
    showProductName: true,
    showVariantName: true,
    showSku: true,
    showBarcode: true,
    showQrCode: false,
    showPrice: true,
    showCurrency: true,
    barcodeFormat: "CODE128",
    isDefault: true,
    isSystemPreset: true,
  },
  {
    id: "preset-a4-retail-24",
    storeId: "",
    name: "A4 Sheet — 24 Labels (3×8)",
    nameAr: "ورقة A4 — 24 ملصق (3×8)",
    widthMm: 63.5,
    heightMm: 33.9,
    pageFormat: "A4",
    columns: 3,
    rows: 8,
    gapMm: 2.5,
    marginMm: 8,
    fontSizePt: 8,
    showStoreLogo: true,
    showProductName: true,
    showVariantName: true,
    showSku: true,
    showBarcode: true,
    showQrCode: false,
    showPrice: true,
    showCurrency: true,
    barcodeFormat: "CODE128",
    isDefault: false,
    isSystemPreset: true,
  },
];

export function LabelPrintModal({
  open,
  onClose,
  storeId,
  storeName = "Matager Store",
  storeLogoUrl,
  items: initialItems,
}: LabelPrintModalProps) {
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [templates, setTemplates] = useState<LabelTemplate[]>(FALLBACK_TEMPLATES);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("preset-standard-retail");
  const [items, setItems] = useState<PrintableLabelItem[]>(initialItems);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [showCustomize, setShowCustomize] = useState(false);
  const [customOverrides, setCustomOverrides] = useState<Partial<LabelTemplate>>({});

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    if (!open || !storeId) return;
    barcodeApi
      .listLabelTemplates(storeId)
      .then((list) => {
        if (list.length > 0) {
          setTemplates(list);
          const def = list.find((t) => t.isDefault) || list[0];
          setSelectedTemplateId(def.id);
        }
      })
      .catch(() => null);
  }, [open, storeId]);

  const activeTemplate = useMemo<LabelTemplate>(() => {
    const base = templates.find((t) => t.id === selectedTemplateId) || templates[0] || FALLBACK_TEMPLATES[0];
    return { ...base, ...customOverrides };
  }, [templates, selectedTemplateId, customOverrides]);

  useEffect(() => {
    if (!open || !activeTemplate.showQrCode) return;
    let active = true;
    Promise.all(
      items.map(async (item) => {
        const val = item.qrPayload || item.barcode || item.sku || item.id;
        const svg = await renderQrToSvgString(val, { margin: 0, errorCorrectionLevel: "M" });
        return [item.id, svg] as const;
      }),
    )
      .then((entries) => {
        if (active) setQrMap(Object.fromEntries(entries));
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [open, activeTemplate.showQrCode, items]);

  const updateCopies = (id: string, delta: number) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, copies: Math.max(0, it.copies + delta) } : it)),
    );
  };

  const totalLabels = items.reduce((sum, i) => sum + Math.max(0, i.copies), 0);

  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const buildLabelHtml = (item: PrintableLabelItem, tpl: LabelTemplate): string => {
    const name = isAr && item.productNameAr ? item.productNameAr : item.productName;
    const barcodeSvg =
      tpl.showBarcode && item.barcode
        ? renderBarcodeToSvgString(item.barcode, item.barcodeFormat || tpl.barcodeFormat || "CODE128", {
            height: Math.max(22, Math.min(44, tpl.heightMm * 1.1)),
            width: tpl.widthMm <= 40 ? 1.1 : 1.4,
            displayValue: true,
            fontSize: Math.max(8, tpl.fontSizePt),
          })
        : "";
    const qrSvg = tpl.showQrCode ? qrMap[item.id] || "" : "";

    return `
      <div class="label-card">
        <div class="label-top">
          ${tpl.showStoreLogo ? `<div class="store-line">${storeLogoUrl ? `<img src="${escapeHtml(storeLogoUrl)}" class="logo" />` : ""}<span>${escapeHtml(storeName)}</span></div>` : ""}
          ${tpl.showProductName ? `<div class="prod-name">${escapeHtml(name)}</div>` : ""}
          ${tpl.showVariantName && item.variantName ? `<div class="variant-name">${escapeHtml(item.variantName)}</div>` : ""}
        </div>
        <div class="code-row">
          ${barcodeSvg ? `<div class="barcode-wrap">${barcodeSvg}</div>` : ""}
          ${qrSvg ? `<div class="qr-wrap">${qrSvg}</div>` : ""}
        </div>
        <div class="label-bottom">
          ${tpl.showSku && item.sku ? `<span class="sku">${escapeHtml(item.sku)}</span>` : "<span></span>"}
          ${tpl.showPrice && typeof item.price === "number" ? `<span class="price">${item.price.toFixed(2)} ${tpl.showCurrency ? escapeHtml(item.currency || "EGP") : ""}</span>` : ""}
        </div>
      </div>
    `;
  };

  const handlePrint = () => {
    if (totalLabels <= 0) return;
    const tpl = activeTemplate;
    const expanded: PrintableLabelItem[] = [];
    for (const it of items) {
      for (let c = 0; c < it.copies; c++) expanded.push(it);
    }

    const pageSizeCss =
      tpl.pageFormat === "THERMAL"
        ? `${tpl.widthMm}mm ${tpl.heightMm}mm`
        : tpl.pageFormat === "LETTER"
          ? "letter"
          : "A4";

    const cardsHtml = expanded.map((it) => buildLabelHtml(it, tpl)).join("");
    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) return;

    win.document.write(`<!DOCTYPE html>
<html dir="${isAr ? "rtl" : "ltr"}">
<head>
  <meta charset="utf-8" />
  <title>Matager Labels</title>
  <style>
    @page { size: ${pageSizeCss}; margin: ${tpl.pageFormat === "THERMAL" ? "0" : `${tpl.marginMm}mm`}; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif; background: #fff; color: #000; }
    .sheet {
      display: grid;
      grid-template-columns: repeat(${tpl.columns}, ${tpl.widthMm}mm);
      gap: ${tpl.gapMm}mm;
      padding: ${tpl.pageFormat === "THERMAL" ? "0" : "0"};
    }
    .label-card {
      width: ${tpl.widthMm}mm;
      height: ${tpl.heightMm}mm;
      padding: ${Math.min(tpl.marginMm, 3)}mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
      border: ${tpl.pageFormat === "THERMAL" ? "none" : "0.2mm dashed #d1d5db"};
      page-break-inside: avoid;
      break-inside: avoid;
      ${tpl.pageFormat === "THERMAL" ? "page-break-after: always; break-after: page;" : ""}
    }
    .store-line { display: flex; align-items: center; gap: 3px; font-size: ${Math.max(6, tpl.fontSizePt - 2)}pt; font-weight: 700; opacity: 0.85; }
    .logo { height: 10px; width: auto; object-fit: contain; }
    .prod-name { font-size: ${tpl.fontSizePt}pt; font-weight: 700; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .variant-name { font-size: ${Math.max(6, tpl.fontSizePt - 1)}pt; color: #374151; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .code-row { display: flex; align-items: center; justify-content: center; gap: 4px; flex: 1; min-height: 0; }
    .barcode-wrap { flex: 1; display: flex; justify-content: center; max-height: 100%; }
    .barcode-wrap svg { max-width: 100%; max-height: ${Math.max(12, tpl.heightMm * 0.52)}mm; height: auto; }
    .qr-wrap { width: ${Math.min(tpl.heightMm * 0.52, 24)}mm; height: ${Math.min(tpl.heightMm * 0.52, 24)}mm; flex-shrink: 0; }
    .qr-wrap svg { width: 100%; height: 100%; }
    .label-bottom { display: flex; align-items: center; justify-content: space-between; font-size: ${Math.max(6, tpl.fontSizePt - 1)}pt; }
    .sku { font-family: monospace; color: #374151; }
    .price { font-weight: 800; font-size: ${tpl.fontSizePt + 1}pt; }
    @media print { .label-card { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">${cardsHtml}</div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`);
    win.document.close();
  };

  if (!open) return null;

  const previewItem = items.find((i) => i.copies > 0) || items[0];

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      dir={isAr ? "rtl" : "ltr"}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 bg-[var(--color-surface-elevated)] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">{tr("Print Barcode & QR Labels", "طباعة ملصقات الباركود ورمز QR")}</h3>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                {tr("Thermal printers & A4 sheets with live preview", "طابعات حرارية وأوراق A4 مع معاينة مباشرة")}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Left: Template & Items */}
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[var(--color-text-dim)]">
                  {tr("Label Template", "قالب الملصق")}
                </label>
                <button
                  type="button"
                  onClick={() => setShowCustomize((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-indigo-300 hover:text-indigo-200"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  {tr("Customize fields", "تخصيص الحقول")}
                </button>
              </div>
              <select
                value={selectedTemplateId}
                onChange={(e) => {
                  setSelectedTemplateId(e.target.value);
                  setCustomOverrides({});
                }}
                className="w-full rounded-lg border border-white/15 bg-[var(--color-surface-elevated)] px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {isAr ? t.nameAr || t.name : t.name}
                  </option>
                ))}
              </select>
            </div>

            {showCustomize && (
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 grid grid-cols-2 gap-2 text-xs">
                {(
                  [
                    ["showStoreLogo", tr("Store Name/Logo", "اسم/شعار المتجر")],
                    ["showProductName", tr("Product Name", "اسم المنتج")],
                    ["showVariantName", tr("Variant", "المتغير")],
                    ["showSku", tr("SKU", "رمز SKU")],
                    ["showBarcode", tr("Barcode", "الباركود")],
                    ["showQrCode", tr("QR Code", "رمز QR")],
                    ["showPrice", tr("Price", "السعر")],
                    ["showCurrency", tr("Currency", "العملة")],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(activeTemplate[key])}
                      onChange={(e) =>
                        setCustomOverrides((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="accent-indigo-500"
                    />
                    <span className="text-[var(--color-text-dim)]">{label}</span>
                  </label>
                ))}
              </div>
            )}

            {/* Items & Copies */}
            <div>
              <div className="text-xs font-medium text-[var(--color-text-dim)] mb-2">
                {tr("Products & Label Quantities", "المنتجات وعدد الملصقات")} ({totalLabels})
              </div>
              <div className="space-y-2 max-h-[260px] overflow-y-auto pe-1">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {isAr && item.productNameAr ? item.productNameAr : item.productName}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)] font-mono truncate">
                        {item.variantName ? `${item.variantName} · ` : ""}
                        {item.barcode || item.sku || tr("No barcode", "بدون باركود")}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCopies(item.id, -1)}
                        className="h-7 w-7 rounded-lg border border-white/10 bg-white/5 flex items-center justify-center hover:bg-white/10"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-xs font-semibold">{item.copies}</span>
                      <button
                        type="button"
                        onClick={() => updateCopies(item.id, 1)}
                        className="h-7 w-7 rounded-lg border border-white/10 bg-white/5 flex items-center justify-center hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Live Label Preview */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-[var(--color-surface-elevated)] p-4 space-y-3">
            <div className="text-[11px] uppercase tracking-wider text-[var(--color-text-muted)]">
              {tr("Live Print Preview", "معاينة الطباعة المباشرة")} ({activeTemplate.widthMm}×
              {activeTemplate.heightMm}mm · {activeTemplate.pageFormat})
            </div>

            {previewItem ? (
              <div
                className="rounded-lg bg-white text-black shadow-lg border border-[var(--color-border)] flex flex-col justify-between p-2.5 overflow-hidden"
                style={{
                  width: `${Math.min(280, Math.max(170, activeTemplate.widthMm * 3.4))}px`,
                  minHeight: `${Math.min(190, Math.max(96, activeTemplate.heightMm * 3.4))}px`,
                }}
              >
                <div>
                  {activeTemplate.showStoreLogo && (
                    <div className="text-[10px] font-bold text-[var(--color-text-secondary)] truncate">{storeName}</div>
                  )}
                  {activeTemplate.showProductName && (
                    <div className="text-xs font-bold truncate">
                      {isAr && previewItem.productNameAr ? previewItem.productNameAr : previewItem.productName}
                    </div>
                  )}
                  {activeTemplate.showVariantName && previewItem.variantName && (
                    <div className="text-[10px] text-[var(--color-text-secondary)] truncate">{previewItem.variantName}</div>
                  )}
                </div>

                <div className="flex items-center justify-center gap-2 my-1">
                  {activeTemplate.showBarcode && previewItem.barcode && (
                    <div
                      className="flex-1 flex justify-center [&_svg]:max-w-full [&_svg]:max-h-[56px]"
                      dangerouslySetInnerHTML={{
                        __html: renderBarcodeToSvgString(
                          previewItem.barcode,
                          previewItem.barcodeFormat || activeTemplate.barcodeFormat || "CODE128",
                          { height: 36, width: 1.3, displayValue: true, fontSize: 10 },
                        ),
                      }}
                    />
                  )}
                  {activeTemplate.showQrCode && qrMap[previewItem.id] && (
                    <div
                      className="w-14 h-14 shrink-0 [&_svg]:w-full [&_svg]:h-full"
                      dangerouslySetInnerHTML={{ __html: qrMap[previewItem.id] }}
                    />
                  )}
                </div>

                <div className="flex items-center justify-between text-[10px] pt-0.5">
                  <span className="font-mono text-[var(--color-text-secondary)]">
                    {activeTemplate.showSku ? previewItem.sku || "" : ""}
                  </span>
                  {activeTemplate.showPrice && typeof previewItem.price === "number" && (
                    <span className="font-extrabold text-xs">
                      {previewItem.price.toFixed(2)}{" "}
                      {activeTemplate.showCurrency ? previewItem.currency || "EGP" : ""}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs text-[var(--color-text-muted)]">{tr("No labels selected", "لم يتم تحديد ملصقات")}</div>
            )}

            <div className="text-[11px] text-[var(--color-text-muted)] text-center">
              {activeTemplate.pageFormat === "THERMAL"
                ? tr("1 label per thermal feed", "ملصق واحد لكل تغذية حرارية")
                : tr(
                    `${activeTemplate.columns} × ${activeTemplate.rows} labels per ${activeTemplate.pageFormat} sheet`,
                    `${activeTemplate.columns} × ${activeTemplate.rows} ملصق لكل ورقة ${activeTemplate.pageFormat}`,
                  )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 px-5 py-3 bg-white/[0.02]">
          <span className="text-xs text-[var(--color-text-muted)]">
            {tr(`Total labels to print: ${totalLabels}`, `إجمالي الملصقات للطباعة: ${totalLabels}`)}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/15 px-3.5 py-2 text-xs font-medium text-[var(--color-text-dim)] hover:bg-white/10"
            >
              {tr("Cancel", "إلغاء")}
            </button>
            <button
              type="button"
              disabled={totalLabels <= 0}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 transition"
            >
              <Printer className="h-4 w-4" />
              {tr("Print Labels", "طباعة الملصقات")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
