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
    <div className="w-full overflow-auto rounded-xl bg-slate-900/10 dark:bg-black/40 p-4 sm:p-6 border border-[var(--color-border-subtle)]">
      <div
        dir={isAr ? "rtl" : "ltr"}
        style={{
          transform: `scale(${zoom / 100})`,
          transformOrigin: isAr ? "top right" : "top left",
          width: report.orientation === "landscape" ? "980px" : "740px",
        }}
        className="mx-auto bg-white text-slate-900 rounded-lg shadow-2xl border border-slate-200 p-6 sm:p-8 transition-transform duration-150"
      >
        {/* Brand Header */}
        <div className="rounded-xl bg-slate-900 text-white p-5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-tight">{report.store.name}</h2>
            <p className="text-sm font-semibold text-slate-200 mt-0.5">{title}</p>
            <p className="text-[11px] text-slate-400 mt-1">{subtitle}</p>
          </div>
          <div className={`text-[11px] text-slate-300 space-y-0.5 ${isAr ? "text-left" : "text-right"}`}>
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
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
          <span>
            <strong className="text-slate-900">{isAr ? "الفترة:" : "Period:"}</strong> {rangeText}
          </span>
          <span>
            <strong className="text-slate-900">{isAr ? "العملة:" : "Currency:"}</strong>{" "}
            {report.store.currency}
          </span>
          <span>
            <strong className="text-slate-900">{isAr ? "القناة:" : "Channel:"}</strong>{" "}
            {report.filtersApplied.channel}
          </span>
          <span>
            <strong className="text-slate-900">{isAr ? "السجلات:" : "Records:"}</strong>{" "}
            {report.rowCount}
          </span>
          <span>
            <strong className="text-slate-900">{isAr ? "التخطيط:" : "Layout:"}</strong>{" "}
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
                  ? "border-emerald-200 bg-emerald-50/50"
                  : card.tone === "warning"
                    ? "border-amber-200 bg-amber-50/50"
                    : card.tone === "danger"
                      ? "border-rose-200 bg-rose-50/50"
                      : "border-slate-200 bg-slate-50";
              return (
                <div key={card.key} className={`rounded-lg border p-3 ${accent}`}>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">
                    {isAr ? card.labelAr : card.label}
                  </p>
                  <p className="text-sm font-extrabold text-slate-900 mt-1 truncate">
                    {formatted}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Data Table */}
        <div className="mt-5 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-800 text-white">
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
            <tbody className="divide-y divide-slate-200">
              {report.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={report.columns.length}
                    className="py-10 text-center text-slate-500 text-xs"
                  >
                    {isAr
                      ? "لا توجد بيانات مطابقة للفلاتر المختارة."
                      : "No records match the selected filters."}
                  </td>
                </tr>
              ) : (
                report.rows.map((row, idx) => (
                  <tr key={idx} className={idx % 2 === 1 ? "bg-slate-50/80" : "bg-white"}>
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
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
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
                <tr className="bg-slate-200/80 font-extrabold text-slate-900 border-t-2 border-slate-400">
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
          <div className="mt-4 p-3 rounded-lg bg-slate-50 border-s-4 border-blue-600 text-[11px] text-slate-700">
            <strong className="text-slate-900">{isAr ? "ملاحظات:" : "Notes:"} </strong>
            {report.notes}
          </div>
        )}

        {/* Footer */}
        <div className="mt-6 pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
          <span>{report.store.name} · Matager EG Reporting Engine</span>
          <span>{isAr ? "مستند رسمي داخلي" : "Confidential Merchant Document"}</span>
        </div>
      </div>
    </div>
  );
};
