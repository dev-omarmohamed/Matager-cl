"use client";

import React from "react";
import {
  formatReportCell,
  type GeneratedReportPayload,
} from "@/lib/report-service";

export const ReportPrintPreview: React.FC<{
  report: GeneratedReportPayload;
  zoom: number;
}> = ({ report, zoom }) => {
  const isAr = report.locale === "ar";
  const title = isAr ? report.titleAr : report.title;
  const subtitle = isAr ? report.subtitleAr : report.subtitle;

  const rangeText =
    report.dateRange.from || report.dateRange.to
      ? `${report.dateRange.from || (isAr ? "البداية" : "Start")} — ${report.dateRange.to || (isAr ? "الآن" : "Present")}`
      : isAr
        ? "كل الفترات"
        : "All Time";

  return (
    <div className="w-full overflow-auto rounded-xl bg-[var(--color-surface-elevated)] dark:bg-black/40 p-4 sm:p-6 border border-[var(--color-border-subtle)]">
      <div
        dir={isAr ? "rtl" : "ltr"}
        style={{
          transform: `scale(${zoom / 100})`,
          transformOrigin: isAr ? "top right" : "top left",
          width: report.orientation === "landscape" ? "980px" : "740px",
        }}
        className="mx-auto bg-white text-[var(--color-text-primary)] rounded-lg shadow-2xl border border-[var(--color-border)] p-6 sm:p-8 transition-transform duration-150"
      >
        {/* Brand Header */}
        <div className="rounded-xl bg-[var(--color-surface-elevated)] text-white p-5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-tight">{report.store.name}</h2>
            <p className="text-sm font-semibold text-[var(--color-text-dim)] mt-0.5">{title}</p>
            <p className="text-[11px] text-[var(--color-text-muted)] mt-1">{subtitle}</p>
          </div>
          <div className={`text-[11px] text-[var(--color-text-dim)] space-y-0.5 ${isAr ? "text-left" : "text-right"}`}>
            <p className="font-mono font-bold text-white text-xs">{report.reportRef}</p>
            <p>
              {isAr ? "تاريخ الإصدار:" : "Generated:"}{" "}
              {new Date(report.generatedAt).toLocaleString(isAr ? "ar-EG" : "en-US")}
            </p>
            {report.store.phone && <p>{report.store.phone}</p>}
            {report.store.email && <p>{report.store.email}</p>}
          </div>
        </div>

        {/* Metadata Strip */}
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 px-3.5 py-2.5 rounded-lg bg-[var(--color-canvas)] border border-[var(--color-border)] text-[11px] text-[var(--color-text-secondary)]">
          <span>
            <strong className="text-[var(--color-text-primary)]">{isAr ? "الفترة:" : "Period:"}</strong> {rangeText}
          </span>
          <span>
            <strong className="text-[var(--color-text-primary)]">{isAr ? "العملة:" : "Currency:"}</strong>{" "}
            {report.store.currency}
          </span>
          <span>
            <strong className="text-[var(--color-text-primary)]">{isAr ? "القناة:" : "Channel:"}</strong>{" "}
            {report.filtersApplied.channel}
          </span>
          <span>
            <strong className="text-[var(--color-text-primary)]">{isAr ? "السجلات:" : "Records:"}</strong>{" "}
            {report.rowCount}
          </span>
          <span>
            <strong className="text-[var(--color-text-primary)]">{isAr ? "التخطيط:" : "Layout:"}</strong>{" "}
            {report.paperSize} · {report.orientation}
          </span>
        </div>

        {/* KPI Summary Strip */}
        {report.summaryCards.length > 0 && (
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {report.summaryCards.map((card) => {
              const formatted = formatReportCell(
                card.value,
                card.format,
                report.store.currency,
                report.locale,
              );
              const accent =
                card.tone === "positive"
                  ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)]"
                  : card.tone === "warning"
                    ? "border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)]"
                    : card.tone === "danger"
                      ? "border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)]"
                      : "border-[var(--color-border)] bg-[var(--color-canvas)]";
              return (
                <div key={card.key} className={`rounded-lg border p-3 ${accent}`}>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                    {isAr ? card.labelAr : card.label}
                  </p>
                  <p className="text-sm font-extrabold text-[var(--color-text-primary)] mt-1 truncate">
                    {formatted}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Data Table */}
        <div className="mt-5 overflow-x-auto rounded-lg border border-[var(--color-border)]">
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-[var(--color-surface-elevated)] text-white">
                {report.columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-2.5 py-2.5 font-bold whitespace-nowrap ${
                      col.align === "right"
                        ? "text-end"
                        : col.align === "center"
                          ? "text-center"
                          : "text-start"
                    }`}
                  >
                    {isAr ? col.labelAr : col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {report.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={report.columns.length}
                    className="py-10 text-center text-[var(--color-text-muted)] text-xs"
                  >
                    {isAr
                      ? "لا توجد بيانات مطابقة للفلاتر المختارة."
                      : "No records match the selected filters."}
                  </td>
                </tr>
              ) : (
                report.rows.map((row, idx) => (
                  <tr key={idx} className={idx % 2 === 1 ? "bg-[var(--color-canvas)]" : "bg-white"}>
                    {report.columns.map((col) => {
                      const val = formatReportCell(
                        row[col.key],
                        col.format,
                        report.store.currency,
                        report.locale,
                      );
                      return (
                        <td
                          key={col.key}
                          className={`px-2.5 py-2 whitespace-nowrap ${
                            col.align === "right"
                              ? "text-end font-mono"
                              : col.align === "center"
                                ? "text-center"
                                : "text-start"
                          }`}
                        >
                          {col.format === "badge" ? (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)] border border-[var(--color-border)]">
                              {val}
                            </span>
                          ) : (
                            val
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}

              {report.totals && (
                <tr className="bg-[var(--color-surface-active)] font-extrabold text-[var(--color-text-primary)] border-t-2 border-[var(--color-border-hover)]">
                  {report.columns.map((col, idx) => {
                    let txt = "";
                    if (idx === 0) txt = isAr ? "الإجمالي" : "TOTAL";
                    else if (col.key in report.totals!) {
                      txt = formatReportCell(
                        report.totals![col.key],
                        col.format,
                        report.store.currency,
                        report.locale,
                      );
                    }
                    return (
                      <td
                        key={col.key}
                        className={`px-2.5 py-2.5 whitespace-nowrap ${
                          col.align === "right"
                            ? "text-end font-mono"
                            : col.align === "center"
                              ? "text-center"
                              : "text-start"
                        }`}
                      >
                        {txt}
                      </td>
                    );
                  })}
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Notes */}
        {report.notes && (
          <div className="mt-4 p-3 rounded-lg bg-[var(--color-canvas)] border-s-4 border-[var(--color-primary-light)] text-[11px] text-[var(--color-text-secondary)]">
            <strong className="text-[var(--color-text-primary)]">{isAr ? "ملاحظات:" : "Notes:"} </strong>
            {report.notes}
          </div>
        )}

        {/* Footer */}
        <div className="mt-6 pt-3 border-t border-[var(--color-border)] flex items-center justify-between text-[10px] text-[var(--color-text-muted)]">
          <span>{report.store.name} · Matager EG Reporting Engine</span>
          <span>{isAr ? "مستند رسمي داخلي" : "Confidential Merchant Document"}</span>
        </div>
      </div>
    </div>
  );
};
