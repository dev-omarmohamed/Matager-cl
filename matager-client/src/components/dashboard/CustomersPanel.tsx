"use client";

import React, { useState, useEffect } from "react";
import { StatusPill } from "@/components/ui/StatusPill";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { useDash } from "@/lib/useDash";
import { normalizeSearchText } from "@/lib/dashboard-search";
import { Panel, PanelTabs, TabPane } from "./ui/Panel";
import { EmptyState } from "./ui/EmptyState";
import { eyebrow, divider, btnGhost } from "./ui/styles";

type Tab = "overview" | "reviews";

/** Customer base + product reviews in one card. */
export const CustomersPanel: React.FC<{ externalFilter?: string }> = ({
  externalFilter = "",
}) => {
  const { t, tr } = useDash();
  const { totalCustomers, orders } = useStoreOwnerData();
  const [tab, setTab] = useState<Tab>("overview");
  const [showDirectory, setShowDirectory] = useState(Boolean(externalFilter.trim()));

  useEffect(() => {
    if (externalFilter.trim()) {
      setTab("overview");
      setShowDirectory(true);
    }
  }, [externalFilter]);

  const reviews: unknown[] = [];
  const growth = totalCustomers > 0 ? "+0.0% MoM" : "0% MoM";

  const customerRows = React.useMemo(() => {
    const map = new Map<string, { name: string; phone: string; orders: number; spent: number }>();
    for (const o of orders || []) {
      const rec = o as unknown as Record<string, unknown>;
      const phone = String(rec.customerPhone || rec.phone || "—");
      const name = String(rec.customerName || o.customer || tr("Guest Customer", "عميل زائر"));
      const key = `${phone}:${name}`.toLowerCase();
      const prev = map.get(key) || {
        name,
        phone,
        orders: 0,
        spent: 0,
      };
      prev.orders += 1;
      const orderAmt =
        Number(o.amount) ||
        (typeof o.total === "number" ? o.total : Number(String(o.total || "").replace(/[^0-9.]/g, ""))) ||
        0;
      prev.spent += orderAmt;
      map.set(key, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.spent - a.spent);
  }, [orders, tr]);

  const filteredCustomerRows = React.useMemo(() => {
    const needle = normalizeSearchText(externalFilter);
    if (!needle) return customerRows;
    return customerRows.filter(
      (c) =>
        normalizeSearchText(c.name).includes(needle) ||
        normalizeSearchText(c.phone).includes(needle)
    );
  }, [customerRows, externalFilter]);

  return (
    <Panel title={t.customerBase.title} subtitle={t.customerBase.subtitle} icon="bi-people" collapsible={false}>
      <PanelTabs<Tab>
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: tr("Customers", "العملاء"), icon: "bi-person-lines-fill" },
          { id: "reviews", label: t.productReviews.title, icon: "bi-chat-square-text", badge: reviews.length },
        ]}
      />

      <TabPane id={tab} className="p-3 sm:p-4">
        {tab === "overview" ? (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className={eyebrow}>{t.customerBase.totalLabel}</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-3xl font-bold font-heading leading-none text-[var(--color-text-primary)]">{totalCustomers}</span>
                  <StatusPill variant="info">{t.customerBase.allTime}</StatusPill>
                </div>
                <p className="mt-1.5 text-xs text-[var(--color-text-muted)]">{growth}</p>
                <button
                  type="button"
                  onClick={() => setShowDirectory((v) => !v)}
                  className={`${btnGhost} mt-3`}
                >
                  {showDirectory
                    ? tr("Hide Customer Directory", "إخفاء قائمة العملاء")
                    : t.customerBase.viewAnalytics}
                </button>
              </div>

              <div className={`pt-4 md:pt-0 border-t md:border-t-0 md:border-s ${divider} md:ps-4`}>
                <div className="flex items-center justify-between">
                  <p className={eyebrow}>{t.customerBase.monthlyTitle}</p>
                  <span className="text-[11px] font-bold text-[var(--color-primary-light)]">{t.customerBase.currentMonth}</span>
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <span className="text-base font-bold font-heading text-[var(--color-text-primary)]">
                    {customerRows.length} {tr("Active customers", "عميل نشط")}
                  </span>
                  <span className="text-xs font-bold text-[var(--color-text-secondary)]">
                    {totalCustomers > 0 ? "100%" : "0%"}
                  </span>
                </div>
                <div className={`mt-2 h-2 rounded-full overflow-hidden bg-[var(--color-surface-elevated)] border ${divider}`}>
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[var(--color-primary-dark)] to-[var(--color-primary-light)] transition-[width] duration-500"
                    style={{ width: totalCustomers > 0 ? "100%" : "0%" }}
                  />
                </div>
                <p className="mt-2 text-xs font-bold text-[var(--color-text-muted)]">
                  {totalCustomers === 0
                    ? tr("No customer data yet", "لا توجد بيانات عملاء بعد")
                    : tr("Derived from live store orders", "محسوبة من طلبات المتجر المباشرة")}
                </p>
              </div>
            </div>

            {showDirectory && (
              <div className={`rounded-xl border ${divider} overflow-hidden`}>
                {filteredCustomerRows.length === 0 ? (
                  <EmptyState
                    icon="bi-people"
                    title={
                      externalFilter.trim()
                        ? tr(`No customers match "${externalFilter.trim()}"`, `لا يوجد عملاء يطابقون "${externalFilter.trim()}"`)
                        : tr("No customers yet", "لا يوجد عملاء بعد")
                    }
                    desc={
                      externalFilter.trim()
                        ? tr("Try clearing or adjusting your search query.", "جرّب مسح البحث أو تعديله.")
                        : tr("Customers will appear automatically once orders are placed.", "سيظهر العملاء تلقائياً بمجرد إنشاء الطلبات.")
                    }
                  />
                ) : (
                  <ul className={`divide-y ${divider}`}>
                    {filteredCustomerRows.slice(0, 25).map((c, idx) => (
                      <li key={idx} className="flex items-center justify-between px-3 py-2.5 text-xs">
                        <div>
                          <p className="font-bold text-[var(--color-text-primary)]">{c.name}</p>
                          <p dir="ltr" className="text-[10px] text-[var(--color-text-muted)]">{c.phone}</p>
                        </div>
                        <div className="text-end">
                          <p className="font-bold text-[var(--color-status-green)]">{c.spent.toLocaleString()} EGP</p>
                          <p className="text-[10px] text-[var(--color-text-muted)]">{c.orders} {tr("orders", "طلبات")}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className={`rounded-xl border ${divider}`}>
            <EmptyState
              icon="bi-chat-square-text"
              title={tr("No product reviews yet", "لا توجد تقييمات بعد")}
              desc={tr(
                "Customer ratings and reviews on your storefront items will appear here.",
                "آراء وتقييمات العملاء لمنتجاتك ستظهر هنا فور إرسالها."
              )}
            />
          </div>
        )}
      </TabPane>
    </Panel>
  );
};
