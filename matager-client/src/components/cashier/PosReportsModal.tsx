"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, BarChart3, TrendingUp, X } from "lucide-react";
import { useDashboardLanguage } from "@/lib/i18n";
import { posApi, PosBiReport } from "@/lib/pos-api";

interface PosReportsModalProps {
  storeId: string;
  currency: string;
  onClose: () => void;
}

export const PosReportsModal: React.FC<PosReportsModalProps> = ({ storeId, currency, onClose }) => {
  const { locale, dir, t } = useDashboardLanguage();
  const pt = t.pos;
  const isAr = locale === "ar";

  const [report, setReport] = useState<PosBiReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    posApi
      .getBiDashboard(storeId)
      .then((res) => {
        if (active) setReport(res);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || "Failed to load POS analytics");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [storeId]);

  const fmt = (v: unknown) =>
    `${Number(v || 0).toLocaleString(isAr ? "ar-EG" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${currency}`;

  return (
    <div dir={dir} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-[var(--shadow-pop)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)] bg-[var(--color-canvas)]">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[var(--color-primary-light)]" />
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">{pt.reports}</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-[var(--color-text-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading && (
            <div className="text-center py-12 text-xs text-[var(--color-text-muted)]">
              {isAr ? "جاري تحميل التقارير..." : "Loading analytics..."}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-xs">
              {error}
            </div>
          )}

          {report && (
            <>
              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)]">
                  <div className="text-[11px] text-[var(--color-text-muted)]">{isAr ? "صافي المبيعات" : "Net Sales"}</div>
                  <div className="text-base font-bold text-[var(--color-status-green)] mt-1">{fmt(report.kpis.netSales)}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)]">
                  <div className="text-[11px] text-[var(--color-text-muted)]">{isAr ? "عدد العمليات" : "Transactions"}</div>
                  <div className="text-base font-bold mt-1">{report.kpis.transactionCount}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)]">
                  <div className="text-[11px] text-[var(--color-text-muted)]">{pt.vat}</div>
                  <div className="text-base font-bold text-[var(--color-primary-light)] mt-1">{fmt(report.kpis.totalTax)}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)]">
                  <div className="text-[11px] text-[var(--color-text-muted)]">{isAr ? "المرتجعات" : "Refunds"}</div>
                  <div className="text-base font-bold text-[var(--color-status-amber)] mt-1">{fmt(report.kpis.totalRefunds)}</div>
                </div>
              </div>

              {/* Smart Insights */}
              {report.insights.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--color-text-secondary)] flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[var(--color-primary-light)]" />
                    {isAr ? "رؤى وتنبيهات تشغيلية" : "Operational Insights"}
                  </div>
                  {report.insights.map((ins, i) => (
                    <div
                      key={i}
                      className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                        ins.severity === "warning"
                          ? "bg-[var(--color-status-amber-bg)] border-[var(--color-status-amber-border)] text-[var(--color-status-amber)]"
                          : "bg-[var(--color-primary)] border-[var(--color-primary)] text-white"
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{isAr ? ins.messageAr : ins.message}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Payment Mix & Top Products */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] space-y-2.5">
                  <div className="text-xs font-bold">{isAr ? "توزيع طرق الدفع" : "Payment Method Mix"}</div>
                  {Object.entries(report.paymentBreakdown).map(([method, data]) => (
                    <div key={method} className="flex justify-between text-xs">
                      <span className="text-[var(--color-text-secondary)]">
                        {(pt.paymentMethods as Record<string, string>)[method] || method} ({data.count})
                      </span>
                      <span className="font-semibold">{fmt(data.amount)}</span>
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] space-y-2.5">
                  <div className="text-xs font-bold">{isAr ? "الأكثر مبيعاً" : "Top Selling Products"}</div>
                  {report.topProducts.slice(0, 6).map((p) => (
                    <div key={p.productId} className="flex justify-between text-xs">
                      <span className="truncate pe-2">
                        {p.name} <span className="text-[var(--color-text-muted)]">×{p.qtySold}</span>
                      </span>
                      <span className="font-semibold shrink-0">{fmt(p.revenue)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
