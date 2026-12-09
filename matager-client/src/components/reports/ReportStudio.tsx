"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDash } from "@/lib/useDash";
import { useFeatureConfig } from "@/context/FeatureConfigContext";
import {
  downloadReportExcel,
  downloadReportPdf,
  fetchReportTemplates,
  generateReportData,
  printReportDocument,
  type GeneratedReportPayload,
  type GenerateReportInput,
  type ReportTemplateMeta,
  type ReportType,
} from "@/lib/report-service";
import { ReportPrintPreview } from "./ReportPrintPreview";
import { btnGhost, btnPrimary, focusRing, inputCls, scrollNone } from "../dashboard/ui/styles";

export interface ReportStudioPreset {
  reportType?: ReportType;
  channel?: "ALL" | "ONLINE" | "POS";
  status?: string;
  customTitle?: string;
}

const TEMPLATE_ICONS: Record<ReportType, string> = {
  EXECUTIVE_SUMMARY: "bi-bar-chart-line",
  SALES_ORDERS: "bi-receipt-cutoff",
  INVENTORY_VALUATION: "bi-box-seam",
  FINANCIAL_LEDGER: "bi-bank",
  POS_SHIFTS: "bi-pc-display",
  CUSTOMERS_CRM: "bi-people",
  DISCOUNTS_PROMOS: "bi-tag",
  TEAM_ACTIVITY: "bi-shield-check",
};

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export const ReportStudio: React.FC<{
  storeId: string;
  preset?: ReportStudioPreset;
  compactModal?: boolean;
  onClose?: () => void;
}> = ({ storeId, preset, compactModal = false, onClose }) => {
  const { tr, locale } = useDash();
  const isAr = locale === "ar";
  const { can } = useFeatureConfig();
  const canExport = can("dashboard.reports.export");

  const [templates, setTemplates] = useState<ReportTemplateMeta[]>([]);
  const [reportType, setReportType] = useState<ReportType>(
    preset?.reportType || "EXECUTIVE_SUMMARY",
  );
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [channel, setChannel] = useState<"ALL" | "ONLINE" | "POS">(preset?.channel || "ALL");
  const [status, setStatus] = useState<string>(preset?.status || "ALL");
  const [reportLocale, setReportLocale] = useState<"en" | "ar">(locale === "ar" ? "ar" : "en");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("landscape");
  const [paperSize, setPaperSize] = useState<"A4" | "LETTER">("A4");
  const [includeSummary, setIncludeSummary] = useState(true);
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [customTitle, setCustomTitle] = useState(preset?.customTitle || "");
  const [notes, setNotes] = useState("");
  const [zoom, setZoom] = useState<number>(100);
  const [showCustomize, setShowCustomize] = useState(false);

  const [preview, setPreview] = useState<GeneratedReportPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<"excel" | "pdf" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (preset?.reportType) setReportType(preset.reportType);
    if (preset?.channel) setChannel(preset.channel);
    if (preset?.status) setStatus(preset.status);
    if (preset?.customTitle !== undefined) setCustomTitle(preset.customTitle);
  }, [preset]);

  useEffect(() => {
    if (!storeId) return;
    fetchReportTemplates(storeId)
      .then((list) => {
        setTemplates(list || []);
      })
      .catch(() => {
        setTemplates([]);
      });
  }, [storeId]);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.type === reportType) || null,
    [templates, reportType],
  );

  // Sync default orientation and all columns when switching template
  useEffect(() => {
    if (!activeTemplate) return;
    setOrientation(activeTemplate.defaultOrientation);
    setSelectedColumns(activeTemplate.columns.map((c) => c.key));
  }, [activeTemplate]);

  const buildPayload = useCallback((): GenerateReportInput => {
    const validColKeys = activeTemplate
      ? selectedColumns.filter((k) => activeTemplate.columns.some((c) => c.key === k))
      : selectedColumns;
    return {
      reportType,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      channel,
      status: status && status !== "ALL" ? status : undefined,
      locale: reportLocale,
      orientation,
      paperSize,
      selectedColumns: validColKeys.length > 0 ? validColKeys : undefined,
      includeSummary,
      customTitle: customTitle.trim() || undefined,
      notes: notes.trim() || undefined,
    };
  }, [
    activeTemplate,
    reportType,
    dateFrom,
    dateTo,
    channel,
    status,
    reportLocale,
    orientation,
    paperSize,
    selectedColumns,
    includeSummary,
    customTitle,
    notes,
  ]);

  const loadPreview = useCallback(async () => {
    if (!storeId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await generateReportData(storeId, buildPayload());
      setPreview(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr("Failed to generate report preview.", "تعذر إنشاء معاينة التقرير."),
      );
    } finally {
      setLoading(false);
    }
  }, [storeId, buildPayload, tr]);

  // Keep live preview strictly in sync with every filter, column, title, and note change
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPreview();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadPreview]);

  const handleExportExcel = async () => {
    if (!storeId || !canExport) return;
    setExporting("excel");
    setError(null);
    try {
      await downloadReportExcel(storeId, buildPayload());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr("Failed to export Excel file.", "فشل تصدير ملف إكسل."),
      );
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    if (!storeId || !canExport) return;
    setExporting("pdf");
    setError(null);
    try {
      await downloadReportPdf(storeId, buildPayload());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr("Failed to export PDF file.", "فشل تصدير ملف PDF."),
      );
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = () => {
    if (!preview) return;
    printReportDocument(preview);
  };

  const applyDatePreset = (presetKey: "today" | "7d" | "30d" | "90d" | "all") => {
    const today = new Date().toISOString().slice(0, 10);
    if (presetKey === "all") {
      setDateFrom("");
      setDateTo("");
    } else if (presetKey === "today") {
      setDateFrom(today);
      setDateTo(today);
    } else if (presetKey === "7d") {
      setDateFrom(isoDateDaysAgo(7));
      setDateTo(today);
    } else if (presetKey === "30d") {
      setDateFrom(isoDateDaysAgo(30));
      setDateTo(today);
    } else if (presetKey === "90d") {
      setDateFrom(isoDateDaysAgo(90));
      setDateTo(today);
    }
  };

  const toggleColumn = (key: string) => {
    setSelectedColumns((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 1) return prev; // Keep at least 1 column
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  return (
    <div className="space-y-4">
      {/* Studio Header & Primary Export Bar */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-11 h-11 rounded-xl shrink-0 flex items-center justify-center bg-[var(--color-status-blue-bg)] border border-[var(--color-status-blue-border)] text-[var(--color-primary-light)]">
              <i className="bi bi-printer-fill text-xl" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[var(--color-text-primary)]">
                {tr("Report Printing & Export Studio", "مركز طباعة وتصدير التقارير")}
              </h2>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                {tr(
                  "Preview tailored business reports live in-system, print directly, or export to formatted Excel (.xlsx) and PDF.",
                  "عاين تقارير عملك المخصصة مباشرة داخل النظام، واطبعها أو صدّرها إلى ملفات إكسل (Excel) وPDF احترافية.",
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              disabled={!preview || loading}
              className={btnPrimary}
            >
              <i className="bi bi-printer" aria-hidden="true" />
              <span>{tr("Print Report", "طباعة التقرير")}</span>
            </button>
            {canExport && (
              <>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={loading || exporting !== null}
                  className={btnGhost}
                >
                  <i className="bi bi-file-earmark-excel text-[var(--color-status-green)]" />
                  <span>
                    {exporting === "excel"
                      ? tr("Exporting...", "جاري التصدير...")
                      : tr("Export Excel", "تصدير إكسل")}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={loading || exporting !== null}
                  className={btnGhost}
                >
                  <i className="bi bi-file-earmark-pdf text-[var(--color-status-red)]" />
                  <span>
                    {exporting === "pdf"
                      ? tr("Exporting...", "جاري التصدير...")
                      : tr("Export PDF", "تصدير PDF")}
                  </span>
                </button>
              </>
            )}
            {compactModal && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={tr("Close", "إغلاق")}
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                <i className="bi bi-x-lg text-xs" />
              </button>
            )}
          </div>
        </div>

        {/* Report Template Selector Strip */}
        <div
          role="tablist"
          aria-label={tr("Report types", "أنواع التقارير")}
          className={`flex items-center gap-2 overflow-x-auto pt-2 border-t border-[var(--color-border-subtle)] ${scrollNone}`}
        >
          {(templates.length > 0
            ? templates
            : ([
                { type: "EXECUTIVE_SUMMARY", title: "Executive Summary", titleAr: "الملخص التنفيذي" },
                { type: "SALES_ORDERS", title: "Sales & Orders", titleAr: "المبيعات والطلبات" },
                { type: "INVENTORY_VALUATION", title: "Inventory Valuation", titleAr: "تقييم المخزون" },
                { type: "FINANCIAL_LEDGER", title: "Financial & Tax", titleAr: "المالية والضرائب" },
                { type: "POS_SHIFTS", title: "POS & Cash Shifts", titleAr: "نقاط البيع والورديات" },
                { type: "CUSTOMERS_CRM", title: "Customers CRM", titleAr: "تحليل العملاء" },
                { type: "DISCOUNTS_PROMOS", title: "Discounts & Promos", titleAr: "العروض والخصومات" },
                { type: "TEAM_ACTIVITY", title: "Team & Permissions", titleAr: "الفريق والصلاحيات" },
              ] as Array<{ type: ReportType; title: string; titleAr: string }>)
          ).map((tpl) => {
            const active = reportType === tpl.type;
            return (
              <button
                key={tpl.type}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setReportType(tpl.type);
                  setStatus("ALL");
                }}
                className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${focusRing} ${
                  active
                    ? "bg-[var(--color-primary-light)] text-white border-[var(--color-primary-light)] shadow-sm"
                    : "bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] border-[var(--color-border-subtle)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                <i className={`bi ${TEMPLATE_ICONS[tpl.type] || "bi-file-text"}`} />
                <span>{isAr ? tpl.titleAr : tpl.title}</span>
              </button>
            );
          })}
        </div>

        {/* Filters & Layout Bar */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2 border-t border-[var(--color-border-subtle)]">
          {/* Date Presets */}
          <div className="lg:col-span-2 flex flex-wrap items-center gap-1">
            {(
              [
                { id: "today", label: tr("Today", "اليوم") },
                { id: "7d", label: tr("7D", "٧ أيام") },
                { id: "30d", label: tr("30D", "٣٠ يوم") },
                { id: "90d", label: tr("90D", "٩٠ يوم") },
                { id: "all", label: tr("All", "الكل") },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyDatePreset(p.id)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border)]"
              >
                {p.label}
              </button>
            ))}
          </div>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label={tr("From date", "من تاريخ")}
            className={`${inputCls} py-1.5`}
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label={tr("To date", "إلى تاريخ")}
            className={`${inputCls} py-1.5`}
          />

          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value as "ALL" | "ONLINE" | "POS")}
            aria-label={tr("Channel filter", "تصفية القناة")}
            className={`${inputCls} py-1.5`}
          >
            <option value="ALL">{tr("All Channels", "كل القنوات")}</option>
            <option value="ONLINE">{tr("Online Storefront", "المتجر الإلكتروني")}</option>
            <option value="POS">{tr("POS Terminals", "نقاط البيع POS")}</option>
          </select>

          <button
            type="button"
            onClick={() => setShowCustomize((v) => !v)}
            className={`${btnGhost} justify-center py-2`}
          >
            <i className="bi bi-sliders" />
            <span>{tr("Customize Layout", "تخصيص التصميم")}</span>
          </button>
        </div>

        {/* Advanced Customization Drawer */}
        {showCustomize && (
          <div className="p-4 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                  {tr("Paper Size", "حجم الورق")}
                </label>
                <select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as "A4" | "LETTER")}
                  className={`${inputCls} py-1.5`}
                >
                  <option value="A4">A4 (210 × 297 mm)</option>
                  <option value="LETTER">US Letter (8.5 × 11 in)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                  {tr("Orientation", "الاتجاه")}
                </label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as "portrait" | "landscape")}
                  className={`${inputCls} py-1.5`}
                >
                  <option value="landscape">{tr("Landscape", "أفقي (عرضي)")}</option>
                  <option value="portrait">{tr("Portrait", "عمودي (طولي)")}</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                  {tr("Report Language", "لغة التقرير")}
                </label>
                <select
                  value={reportLocale}
                  onChange={(e) => setReportLocale(e.target.value as "en" | "ar")}
                  className={`${inputCls} py-1.5`}
                >
                  <option value="en">English (LTR)</option>
                  <option value="ar">العربية (RTL)</option>
                </select>
              </div>

              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer pb-2">
                  <input
                    type="checkbox"
                    checked={includeSummary}
                    onChange={(e) => setIncludeSummary(e.target.checked)}
                    className="rounded accent-[var(--color-primary-light)]"
                  />
                  <span>{tr("Include KPI Summary", "تضمين بطاقات المؤشرات")}</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                  {tr("Custom Document Title", "عنوان مخصص للتقرير")}
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={tr("Leave empty for default title", "اتركه فارغاً للعنوان الافتراضي")}
                  className={`${inputCls} py-1.5`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                  {tr("Footer / Preparer Notes", "ملاحظات التقرير / التذييل")}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={tr("e.g. Prepared for monthly accounting review", "مثال: مُعد للمراجعة المحاسبية الشهرية")}
                  className={`${inputCls} py-1.5`}
                />
              </div>
            </div>

            {/* Column Customizer */}
            {activeTemplate && activeTemplate.columns.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1.5">
                  {tr("Visible Columns", "الأعمدة المعروضة")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeTemplate.columns.map((col) => {
                    const checked = selectedColumns.includes(col.key);
                    return (
                      <button
                        key={col.key}
                        type="button"
                        onClick={() => toggleColumn(col.key)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                          checked
                            ? "bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)] border-[var(--color-status-blue-border)]"
                            : "bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border-subtle)]"
                        }`}
                      >
                        <i className={`bi ${checked ? "bi-check-square-fill" : "bi-square"} me-1`} />
                        {isAr ? col.labelAr : col.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button type="button" onClick={() => void loadPreview()} className={btnPrimary}>
                <i className="bi bi-arrow-clockwise" />
                <span>{tr("Apply & Refresh Preview", "تطبيق وتحديث المعاينة")}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] px-4 py-3 text-xs font-semibold text-[var(--color-status-red)]">
          {error}
        </div>
      )}

      {/* Live Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
          <i className="bi bi-eye text-[var(--color-primary-light)]" />
          <span className="font-semibold">
            {tr("Live Print Preview", "معاينة الطباعة المباشرة")}
          </span>
          {preview && (
            <span className="text-[11px] text-[var(--color-text-muted)]">
              · {preview.rowCount} {tr("rows", "سجل")}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {[75, 100, 125].map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZoom(z)}
              className={`px-2 py-1 rounded-md text-[11px] font-bold border ${
                zoom === z
                  ? "bg-[var(--color-primary-light)] text-white border-[var(--color-primary-light)]"
                  : "bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border-subtle)]"
              }`}
            >
              {z}%
            </button>
          ))}
          <button
            type="button"
            onClick={() => void loadPreview()}
            disabled={loading}
            className={btnGhost}
          >
            <i className={`bi bi-arrow-clockwise ${loading ? "animate-spin" : ""}`} />
            <span>{tr("Refresh", "تحديث")}</span>
          </button>
        </div>
      </div>

      {/* Live Paper Preview */}
      {loading && !preview ? (
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-12 text-center text-xs text-[var(--color-text-muted)]">
          <i className="bi bi-file-earmark-bar-graph text-2xl block mb-2 text-[var(--color-primary-light)] animate-pulse" />
          {tr("Compiling live report data...", "جاري تجهيز بيانات التقرير...")}
        </div>
      ) : preview ? (
        <ReportPrintPreview report={preview} zoom={zoom} />
      ) : null}
    </div>
  );
};
