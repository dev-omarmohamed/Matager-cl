import { apiClient } from "./api-client";

export type ReportType =
  | "EXECUTIVE_SUMMARY"
  | "SALES_ORDERS"
  | "INVENTORY_VALUATION"
  | "FINANCIAL_LEDGER"
  | "POS_SHIFTS"
  | "CUSTOMERS_CRM"
  | "DISCOUNTS_PROMOS"
  | "TEAM_ACTIVITY";

export type ReportColumnFormat = "text" | "currency" | "number" | "percent" | "date" | "badge";

export interface ReportColumnDef {
  key: string;
  label: string;
  labelAr: string;
  format: ReportColumnFormat;
  align?: "left" | "right" | "center";
  width?: number;
}

export interface ReportTemplateMeta {
  type: ReportType;
  title: string;
  titleAr: string;
  subtitle: string;
  subtitleAr: string;
  category: "operations" | "finance" | "catalog" | "crm" | "governance";
  defaultOrientation: "portrait" | "landscape";
  supportsDateRange: boolean;
  supportsChannelFilter: boolean;
  supportsStatusFilter: boolean;
  supportsCategoryFilter: boolean;
  columns: ReportColumnDef[];
}

export interface ReportSummaryCard {
  key: string;
  label: string;
  labelAr: string;
  value: string | number;
  format: "currency" | "number" | "percent" | "text";
  tone?: "neutral" | "positive" | "warning" | "danger";
}

export interface GenerateReportInput {
  reportType: ReportType;
  dateFrom?: string;
  dateTo?: string;
  channel?: "ALL" | "ONLINE" | "POS";
  status?: string;
  category?: string;
  locale?: "en" | "ar";
  orientation?: "portrait" | "landscape";
  paperSize?: "A4" | "LETTER";
  selectedColumns?: string[];
  includeSummary?: boolean;
  customTitle?: string;
  notes?: string;
}

export interface GeneratedReportPayload {
  reportRef: string;
  reportType: ReportType;
  title: string;
  titleAr: string;
  subtitle: string;
  subtitleAr: string;
  locale: "en" | "ar";
  orientation: "portrait" | "landscape";
  paperSize: "A4" | "LETTER";
  generatedAt: string;
  dateRange: { from: string | null; to: string | null };
  filtersApplied: {
    channel: string;
    status: string | null;
    category: string | null;
  };
  store: {
    id: string;
    name: string;
    legalName?: string;
    currency: string;
    taxRate: number;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    country?: string;
    logoUrl?: string;
    subdomain?: string;
  };
  summaryCards: ReportSummaryCard[];
  columns: ReportColumnDef[];
  allColumns: ReportColumnDef[];
  rows: Record<string, unknown>[];
  totals: Record<string, number> | null;
  rowCount: number;
  notes: string | null;
}

export function formatReportCell(
  value: unknown,
  format: ReportColumnFormat,
  currency: string,
  locale: "en" | "ar" = "en",
): string {
  if (value === null || value === undefined || value === "") return "—";
  const numLocale = "en-US";
  if (format === "currency") {
    const num = Number(value);
    if (!Number.isFinite(num)) return "—";
    return `${num.toLocaleString(numLocale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${currency}`;
  }
  if (format === "number") {
    const num = Number(value);
    return Number.isFinite(num) ? num.toLocaleString(numLocale) : String(value);
  }
  if (format === "percent") {
    const num = Number(value);
    return Number.isFinite(num) ? `${num.toFixed(1)}%` : String(value);
  }
  if (format === "date") {
    const raw = String(value);
    const ts = Date.parse(raw);
    if (Number.isNaN(ts)) return raw;
    return new Date(ts).toLocaleString(locale === "ar" ? "ar-EG" : "en-US", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return String(value);
}

export async function fetchReportTemplates(storeId: string): Promise<ReportTemplateMeta[]> {
  return apiClient.get<ReportTemplateMeta[]>(
    `/stores/${encodeURIComponent(storeId)}/reports/templates`,
  );
}

export async function generateReportData(
  storeId: string,
  dto: GenerateReportInput,
): Promise<GeneratedReportPayload> {
  return apiClient.post<GeneratedReportPayload>(
    `/stores/${encodeURIComponent(storeId)}/reports/generate`,
    dto,
  );
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadReportExcel(
  storeId: string,
  dto: GenerateReportInput,
): Promise<void> {
  const { blob, filename } = await apiClient.downloadBlob(
    `/stores/${encodeURIComponent(storeId)}/reports/export/excel`,
    dto,
  );
  triggerBlobDownload(
    blob,
    filename || `matager_${dto.reportType.toLowerCase()}_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );
}

export async function downloadReportPdf(
  storeId: string,
  dto: GenerateReportInput,
): Promise<void> {
  const { blob, filename } = await apiClient.downloadBlob(
    `/stores/${encodeURIComponent(storeId)}/reports/export/pdf`,
    dto,
  );
  triggerBlobDownload(
    blob,
    filename || `matager_${dto.reportType.toLowerCase()}_${new Date().toISOString().slice(0, 10)}.pdf`,
  );
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Prints a publication-grade, RTL/LTR-aware report document via an isolated iframe
 * so dark-mode dashboard chrome is never printed and Arabic typography renders crisply.
 */
export function printReportDocument(report: GeneratedReportPayload): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const isAr = report.locale === "ar";
  const dir = isAr ? "rtl" : "ltr";
  const pageSize = report.paperSize === "LETTER" ? "letter" : "A4";
  const title = isAr ? report.titleAr : report.title;
  const subtitle = isAr ? report.subtitleAr : report.subtitle;

  const rangeText =
    report.dateRange.from || report.dateRange.to
      ? `${report.dateRange.from || (isAr ? "البداية" : "Start")} — ${report.dateRange.to || (isAr ? "الآن" : "Present")}`
      : isAr
        ? "كل الفترات"
        : "All Time";

  const kpiHtml =
    report.summaryCards.length > 0
      ? `<div class="kpi-grid">${report.summaryCards
          .map((c) => {
            const val = formatReportCell(c.value, c.format, report.store.currency, report.locale);
            return `<div class="kpi-card">
              <div class="kpi-label">${escapeHtml(isAr ? c.labelAr : c.label)}</div>
              <div class="kpi-value">${escapeHtml(val)}</div>
            </div>`;
          })
          .join("")}</div>`
      : "";

  const headerCells = report.columns
    .map(
      (col) =>
        `<th style="text-align:${col.align || (isAr ? "right" : "left")}">${escapeHtml(
          isAr ? col.labelAr : col.label,
        )}</th>`,
    )
    .join("");

  const bodyRows =
    report.rows.length > 0
      ? report.rows
          .map(
            (row) =>
              `<tr>${report.columns
                .map((col) => {
                  const val = formatReportCell(
                    row[col.key],
                    col.format,
                    report.store.currency,
                    report.locale,
                  );
                  return `<td style="text-align:${col.align || (isAr ? "right" : "left")}">${escapeHtml(val)}</td>`;
                })
                .join("")}</tr>`,
          )
          .join("")
      : `<tr><td colspan="${report.columns.length}" style="text-align:center;padding:24px;color:#64748b">${
          isAr ? "لا توجد سجلات مطابقة للفلاتر المحددة" : "No records match the selected filters."
        }</td></tr>`;

  const totalsRow = report.totals
    ? `<tr class="totals-row">${report.columns
        .map((col, idx) => {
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
          return `<td style="text-align:${col.align || (isAr ? "right" : "left")}">${escapeHtml(txt)}</td>`;
        })
        .join("")}</tr>`
    : "";

  const html = `<!doctype html>
<html lang="${report.locale}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.store.name)} — ${escapeHtml(title)}</title>
  <style>
    @page { size: ${pageSize} ${report.orientation}; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ${isAr ? "'Segoe UI', Tahoma, Arial, sans-serif" : "'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif"};
      color: #0f172a;
      background: #ffffff;
      font-size: 11px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      background: #0f172a;
      color: #ffffff;
      padding: 18px 20px;
      border-radius: 10px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 14px;
    }
    .store-name { font-size: 18px; font-weight: 800; margin: 0 0 4px; }
    .report-title { font-size: 13px; font-weight: 600; color: #cbd5e1; margin: 0; }
    .report-sub { font-size: 10px; color: #94a3b8; margin: 3px 0 0; }
    .meta-box { text-align: ${isAr ? "left" : "right"}; font-size: 10px; color: #cbd5e1; }
    .meta-box strong { color: #ffffff; display: block; font-size: 11px; margin-bottom: 3px; }
    .meta-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      padding: 8px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      font-size: 10px;
      color: #475569;
      margin-bottom: 14px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi-card {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
    }
    .kpi-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; font-weight: 700; }
    .kpi-value { font-size: 15px; font-weight: 800; color: #0f172a; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    thead { display: table-header-group; }
    th {
      background: #1e293b;
      color: #ffffff;
      padding: 8px 7px;
      font-weight: 700;
      border-bottom: 2px solid #0f172a;
      white-space: nowrap;
    }
    td { padding: 7px; border-bottom: 1px solid #e2e8f0; color: #0f172a; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    .totals-row td {
      background: #e2e8f0 !important;
      font-weight: 800;
      border-top: 2px solid #94a3b8;
    }
    .notes {
      margin-top: 16px;
      padding: 10px 12px;
      background: #f8fafc;
      border-inline-start: 3px solid #0052ff;
      border-radius: 4px;
      font-size: 10px;
      color: #334155;
    }
    .footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="store-name">${escapeHtml(report.store.name)}</h1>
      <p class="report-title">${escapeHtml(title)}</p>
      <p class="report-sub">${escapeHtml(subtitle)}</p>
    </div>
    <div class="meta-box">
      <strong>${escapeHtml(report.reportRef)}</strong>
      <div>${isAr ? "تاريخ الإصدار:" : "Generated:"} ${escapeHtml(new Date(report.generatedAt).toLocaleString(isAr ? "ar-EG" : "en-US"))}</div>
      ${report.store.phone ? `<div>${escapeHtml(report.store.phone)}</div>` : ""}
      ${report.store.email ? `<div>${escapeHtml(report.store.email)}</div>` : ""}
    </div>
  </div>

  <div class="meta-strip">
    <span><strong>${isAr ? "الفترة:" : "Period:"}</strong> ${escapeHtml(rangeText)}</span>
    <span><strong>${isAr ? "العملة:" : "Currency:"}</strong> ${escapeHtml(report.store.currency)}</span>
    <span><strong>${isAr ? "القناة:" : "Channel:"}</strong> ${escapeHtml(report.filtersApplied.channel)}</span>
    <span><strong>${isAr ? "عدد السجلات:" : "Records:"}</strong> ${report.rowCount}</span>
  </div>

  ${kpiHtml}

  <table>
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}${totalsRow}</tbody>
  </table>

  ${
    report.notes
      ? `<div class="notes"><strong>${isAr ? "ملاحظات:" : "Notes:"}</strong> ${escapeHtml(report.notes)}</div>`
      : ""
  }

  <div class="footer">
    <span>${escapeHtml(report.store.name)} • Matager EG Reporting Engine</span>
    <span>${isAr ? "مستند رسمي داخلي" : "Confidential Merchant Document"}</span>
  </div>
</body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 1500);
  }, 250);
}
