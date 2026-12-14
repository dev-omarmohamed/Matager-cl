"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { apiClient, ApiError } from "@/lib/api-client";
import { barcodeApi, type ScannerSettings, type OneDBarcodeFormat } from "@/lib/barcode-api";
import { useDashboardModal } from "@/components/dashboard/DashboardModalContext";
import { useDash } from "@/lib/useDash";
import { SettingRow } from "../ui/Switch";
import { EmptyState } from "../ui/EmptyState";
import { TONES } from "../ui/tones";
import { btnGhost, btnPrimary, divider, eyebrow, inputCls } from "../ui/styles";

interface PosShiftRecord {
  id: string;
  terminalId?: string;
  teamMemberId?: string;
  openingFloat: number;
  closingFloat?: number;
  expectedCash?: number;
  variance?: number;
  status: "OPEN" | "CLOSED" | string;
  openedAt?: string;
  closedAt?: string;
}

export const CashierPolicyTab: React.FC = () => {
  const { tr } = useDash();
  const { storeRecord, storeConfig, storeId, posNodes, teamMembers, updateStoreProfile } =
    useStoreOwnerData();
  const { openCrudModal } = useDashboardModal();

  const currency = storeConfig.currency || "EGP";

  /* ─── Policy State (persisted to store.posConfig) ─── */
  const [posSync, setPosSync] = useState(true);
  const [autoReserve, setAutoReserve] = useState(true);
  const [primaryNode, setPrimaryNode] = useState("");
  const [requireOpenShift, setRequireOpenShift] = useState(true);
  const [allowCashierDiscounts, setAllowCashierDiscounts] = useState(false);
  const [autoPrintReceipt, setAutoPrintReceipt] = useState(true);
  const [showTaxOnReceipt, setShowTaxOnReceipt] = useState(true);
  const [receiptHeader, setReceiptHeader] = useState("");
  const [receiptFooter, setReceiptFooter] = useState("");
  const [tenders, setTenders] = useState({
    cash: true,
    card: true,
    wallet: true,
    qr: false,
  });

  /* ─── Live Shifts State ─── */
  const [shifts, setShifts] = useState<PosShiftRecord[]>([]);
  const [loadingShifts, setLoadingShifts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  /* ─── Centralized Barcode & Scanner Settings ─── */
  const [scannerCfg, setScannerCfg] = useState<ScannerSettings | null>(null);
  const [savingScanner, setSavingScanner] = useState(false);

  useEffect(() => {
    if (!storeId) return;
    barcodeApi
      .getScannerSettings(storeId)
      .then((cfg) => setScannerCfg(cfg))
      .catch(() => null);
  }, [storeId]);

  const handleSaveScannerSettings = async () => {
    if (!storeId || !scannerCfg) return;
    setSavingScanner(true);
    setFeedback(null);
    try {
      const updated = await barcodeApi.updateScannerSettings(storeId, scannerCfg);
      setScannerCfg(updated);
      setFeedback({
        type: "ok",
        text: tr("Barcode & scanner settings saved.", "تم حفظ إعدادات الباركود والماسح الضوئي."),
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: (err as Error).message || tr("Failed to save scanner settings.", "فشل حفظ إعدادات الماسح."),
      });
    } finally {
      setSavingScanner(false);
    }
  };

  useEffect(() => {
    const posCfg = (storeRecord?.posConfig || {}) as Record<string, any>;
    const sfCfg = (storeRecord?.storefrontConfig || {}) as Record<string, any>;

    setPosSync(
      typeof posCfg.posSync === "boolean"
        ? posCfg.posSync
        : typeof sfCfg.posSync === "boolean"
          ? sfCfg.posSync
          : true,
    );
    setAutoReserve(
      typeof posCfg.autoReserve === "boolean"
        ? posCfg.autoReserve
        : typeof sfCfg.autoReserve === "boolean"
          ? sfCfg.autoReserve
          : true,
    );
    setPrimaryNode(
      String(posCfg.primaryNode || sfCfg.primaryNode || posNodes[0]?.id || ""),
    );
    setRequireOpenShift(
      typeof posCfg.requireOpenShift === "boolean" ? posCfg.requireOpenShift : true,
    );
    setAllowCashierDiscounts(Boolean(posCfg.allowCashierDiscounts));
    setAutoPrintReceipt(
      typeof posCfg.autoPrintReceipt === "boolean" ? posCfg.autoPrintReceipt : true,
    );
    setShowTaxOnReceipt(
      typeof posCfg.showTaxOnReceipt === "boolean" ? posCfg.showTaxOnReceipt : true,
    );
    setReceiptHeader(String(posCfg.receiptHeader || ""));
    setReceiptFooter(
      String(
        posCfg.receiptFooter ||
          tr("Thank you for shopping with us. Returns accepted within 14 days with receipt.", "شكراً لتسوقكم معنا. الاستبدال والاسترجاع خلال 14 يوماً بالفاتورة."),
      ),
    );
    if (posCfg.tenders && typeof posCfg.tenders === "object") {
      setTenders({
        cash: posCfg.tenders.cash !== false,
        card: posCfg.tenders.card !== false,
        wallet: posCfg.tenders.wallet !== false,
        qr: Boolean(posCfg.tenders.qr),
      });
    }
  }, [storeRecord, posNodes, tr]);

  const loadShifts = useCallback(async () => {
    if (!storeId) return;
    setLoadingShifts(true);
    try {
      const res = await apiClient.get<PosShiftRecord[]>(
        `/stores/${encodeURIComponent(storeId)}/pos/shifts`,
      );
      const list = Array.isArray(res) ? res : [];
      list.sort((a, b) => String(b.openedAt || "").localeCompare(String(a.openedAt || "")));
      setShifts(list);
    } catch {
      setShifts([]);
    } finally {
      setLoadingShifts(false);
    }
  }, [storeId]);

  useEffect(() => {
    void loadShifts();
  }, [loadShifts]);

  const handleCloseShiftModal = (shift: PosShiftRecord) => {
    if (!storeId) return;
    openCrudModal({
      mode: "edit",
      entity: "pos_shift",
      title: tr("Close Cashier Shift & Reconcile Cash", "إغلاق وردية الكاشير ومطابقة النقدية"),
      description: tr(
        `Opening float: ${Number(shift.openingFloat || 0).toLocaleString()} ${currency}. Enter the counted cash in the drawer.`,
        `عهدة الفتح: ${Number(shift.openingFloat || 0).toLocaleString()} ${currency}. أدخل المبلغ الفعلي المعدود في الدرج.`,
      ),
      fields: [
        {
          name: "closingFloat",
          label: tr(`Counted Closing Cash (${currency})`, `النقدية المعدودة عند الإغلاق (${currency})`),
          type: "number",
          required: true,
          defaultValue: String(shift.openingFloat || 0),
        },
      ],
      onSubmit: async (d) => {
        await apiClient.post(
          `/stores/${encodeURIComponent(storeId)}/pos/shifts/${encodeURIComponent(shift.id)}/close`,
          { closingFloat: Number(d.closingFloat || 0) },
        );
        await loadShifts();
      },
    });
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const existingSf = (storeRecord?.storefrontConfig || {}) as Record<string, unknown>;
      await updateStoreProfile({
        posConfig: {
          posSync,
          autoReserve,
          primaryNode,
          requireOpenShift,
          allowCashierDiscounts,
          autoPrintReceipt,
          showTaxOnReceipt,
          receiptHeader: receiptHeader.trim(),
          receiptFooter: receiptFooter.trim(),
          tenders,
        },
        storefrontConfig: {
          ...existingSf,
          posSync,
          autoReserve,
          primaryNode,
        },
      });
      setFeedback({
        type: "ok",
        text: tr("Cashier operations and receipt policy saved.", "تم حفظ سياسات الكاشير والفواتير بنجاح."),
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : (err as Error)?.message || tr("Failed to save policy.", "تعذّر حفظ السياسات.");
      setFeedback({ type: "err", text: msg });
    } finally {
      setSaving(false);
    }
  };

  const resolveTerminalName = (id?: string) => {
    if (!id) return tr("Terminal", "جهاز");
    const found = posNodes.find((n) => n.id === id || n.device_serial === id);
    return found ? found.name : id;
  };

  const resolveCashierName = (id?: string) => {
    if (!id) return tr("Cashier", "كاشير");
    const found = teamMembers.find((m) => m.id === id || (m as any).employeeId === id);
    return found ? found.name : id;
  };

  const openShiftsCount = shifts.filter((s) => String(s.status).toUpperCase() === "OPEN").length;

  return (
    <div className="space-y-5">
      <form onSubmit={handleSavePolicy} className="space-y-5">
        <div className="grid gap-4 lg:grid-cols-2">
          {/* POS Operations & Sync */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-3">
            <p className={eyebrow}>{tr("Omnichannel POS Sync & Rules", "مزامنة الكاشير وقواعد التشغيل")}</p>

            <SettingRow
              title={tr("Real-time POS & Storefront sync", "مزامنة فورية بين الكاشير والمتجر")}
              desc={tr(
                "Online orders decrement stock immediately and alert active POS terminals.",
                "الطلبات الإلكترونية تخصم من المخزون فوراً وتنبّه أجهزة الكاشير.",
              )}
              checked={posSync}
              onChange={setPosSync}
            />
            <SettingRow
              title={tr("Auto-reserve stock during checkout", "حجز المخزون تلقائياً أثناء الدفع")}
              desc={tr(
                "Prevents overselling the last unit across online cart and in-store register.",
                "يمنع بيع نفس القطعة الأخيرة في المتجر والكاشير بنفس الوقت.",
              )}
              checked={autoReserve}
              onChange={setAutoReserve}
            />
            <SettingRow
              title={tr("Require open shift before checkout", "إلزام فتح وردية قبل البيع")}
              desc={tr(
                "Cashiers must record an opening cash float before ringing up orders.",
                "يجب على الكاشير تسجيل عهدة البداية قبل إتمام أي عملية بيع.",
              )}
              checked={requireOpenShift}
              onChange={setRequireOpenShift}
            />
            <SettingRow
              title={tr("Allow manual cashier discounts", "السماح للكاشير بخصومات يدوية")}
              desc={tr(
                "Permit cashiers to apply ad-hoc discounts beyond server promo codes.",
                "السماح بتطبيق خصم يدوي من شاشة الكاشير بجانب أكواد الخصم.",
              )}
              checked={allowCashierDiscounts}
              onChange={setAllowCashierDiscounts}
            />

            <label className="block pt-1">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Primary Online Fulfillment Terminal", "نقطة البيع الرئيسية لاستلام الطلبات الإلكترونية")}
              </span>
              <select
                value={primaryNode}
                onChange={(e) => setPrimaryNode(e.target.value)}
                className={inputCls}
              >
                {posNodes.length === 0 ? (
                  <option value="">{tr("No POS terminals configured yet", "لا توجد نقاط بيع مهيأة بعد")}</option>
                ) : (
                  posNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} · {n.branch}
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>

          {/* Thermal Receipt & In-Store Tenders */}
          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-3">
            <p className={eyebrow}>{tr("Thermal Receipt & Tender Methods", "الفاتورة الحرارية وطرق الدفع بالفرع")}</p>

            <SettingRow
              title={tr("Auto-print thermal receipt", "طباعة الفاتورة تلقائياً")}
              desc={tr("Trigger print dialog immediately after completing a POS sale.", "فتح الطباعة الحرارية مباشرة بعد إتمام البيع.")}
              checked={autoPrintReceipt}
              onChange={setAutoPrintReceipt}
            />
            <SettingRow
              title={tr("Show VAT / Tax breakdown on receipt", "إظهار تفاصيل الضريبة في الفاتورة")}
              desc={tr("Print subtotal, VAT percentage, and grand total on customer receipts.", "عرض المجموع الفرعي ونسبة الضريبة والإجمالي النهائي.")}
              checked={showTaxOnReceipt}
              onChange={setShowTaxOnReceipt}
            />

            <div className="grid gap-3">
              <label className="block">
                <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                  {tr("Receipt Header Note (Tax ID / CR)", "ترويسة الفاتورة (الرقم الضريبي / السجل)")}
                </span>
                <input
                  type="text"
                  value={receiptHeader}
                  onChange={(e) => setReceiptHeader(e.target.value)}
                  placeholder={tr("e.g. Tax Reg: 123-456-789", "مثال: رقم التسجيل الضريبي 123-456-789")}
                  className={inputCls}
                />
              </label>

              <label className="block">
                <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                  {tr("Receipt Footer & Return Policy", "تذييل الفاتورة وسياسة الاسترجاع")}
                </span>
                <textarea
                  rows={2}
                  value={receiptFooter}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  className={`${inputCls} resize-none`}
                />
              </label>
            </div>

            <div className={`pt-2 border-t ${divider} space-y-2`}>
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {tr("Accepted In-Store Tender Methods", "طرق الدفع المفعّلة على الكاشير")}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["cash", tr("Cash Drawer", "نقدي (كاش)"), "bi-cash-stack"],
                    ["card", tr("Card / Mada / Meeza", "بطاقة / مدى / ميزة"), "bi-credit-card"],
                    ["wallet", tr("Mobile Wallet / InstaPay", "محفظة إلكترونية / إنستاباي"), "bi-phone"],
                    ["qr", tr("QR Pay", "دفع عبر QR"), "bi-qr-code"],
                  ] as const
                ).map(([key, label, icon]) => {
                  const active = tenders[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTenders((prev) => ({ ...prev, [key]: !prev[key] }))}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                        active
                          ? "bg-[var(--color-status-blue-bg)] border-[var(--color-primary-light)] text-[var(--color-primary-light)]"
                          : "bg-[var(--color-surface-elevated)] border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
                      }`}
                    >
                      <i className={`bi ${icon}`} aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Save Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 py-3">
          <div className="min-w-0">
            {feedback ? (
              <p
                className={`text-xs font-semibold ${
                  feedback.type === "ok"
                    ? "text-[var(--color-status-green)]"
                    : "text-[var(--color-status-red)]"
                }`}
              >
                <i
                  className={`bi ${feedback.type === "ok" ? "bi-check-circle-fill" : "bi-exclamation-triangle-fill"} me-1.5`}
                  aria-hidden="true"
                />
                {feedback.text}
              </p>
            ) : (
              <p className="text-xs text-[var(--color-text-muted)]">
                {tr("Applies to all active POS cashier terminals.", "يُطبّق على جميع أجهزة الكاشير النشطة.")}
              </p>
            )}
          </div>
          <button type="submit" disabled={saving} className={btnPrimary}>
            <i className={`bi ${saving ? "bi-arrow-repeat animate-spin" : "bi-check2-circle"}`} aria-hidden="true" />
            <span>{saving ? tr("Saving...", "جاري الحفظ...") : tr("Save Cashier Policy", "حفظ سياسات الكاشير")}</span>
          </button>
        </div>
      </form>

      {/* Live Shift History & Cash Reconciliation */}
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] overflow-hidden">
        <div className={`px-4 py-3 border-b ${divider} flex flex-wrap items-center justify-between gap-2`}>
          <div>
            <p className={eyebrow}>{tr("Shift Audit & Cash Drawer Reconciliation", "سجل الورديات ومطابقة الخزينة")}</p>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {tr(
                `${openShiftsCount} open shift(s) · ${shifts.length} total recorded shifts`,
                `${openShiftsCount} وردية مفتوحة · ${shifts.length} إجمالي الورديات المسجلة`,
              )}
            </p>
          </div>
          <button type="button" onClick={() => void loadShifts()} className={btnGhost} disabled={loadingShifts}>
            <i className={`bi bi-arrow-clockwise ${loadingShifts ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>{tr("Refresh", "تحديث")}</span>
          </button>
        </div>

        {shifts.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon="bi-clock-history"
              title={tr("No POS shifts recorded yet", "لا توجد ورديات كاشير مسجلة بعد")}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[var(--color-surface-elevated)] text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-4 py-2.5 text-start">{tr("Terminal & Cashier", "الجهاز والكاشير")}</th>
                  <th className="px-4 py-2.5 text-start">{tr("Opening Float", "عهدة الفتح")}</th>
                  <th className="px-4 py-2.5 text-start">{tr("Expected / Counted", "المتوقع / الفعلي")}</th>
                  <th className="px-4 py-2.5 text-start">{tr("Variance", "العجز / الزيادة")}</th>
                  <th className="px-4 py-2.5 text-start">{tr("Status", "الحالة")}</th>
                  <th className="px-4 py-2.5 text-end">{tr("Action", "إجراء")}</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${divider}`}>
                {shifts.slice(0, 15).map((sh) => {
                  const isOpen = String(sh.status).toUpperCase() === "OPEN";
                  const variance = Number(sh.variance || 0);
                  return (
                    <tr key={sh.id} className="hover:bg-[color-mix(in_srgb,var(--color-surface-elevated)_50%,transparent)]">
                      <td className="px-4 py-2.5">
                        <p className="font-bold text-[var(--color-text-primary)]">
                          {resolveTerminalName(sh.terminalId)}
                        </p>
                        <p className="text-[10px] text-[var(--color-text-muted)]">
                          {resolveCashierName(sh.teamMemberId)} ·{" "}
                          {sh.openedAt ? new Date(sh.openedAt).toLocaleString() : ""}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 font-mono">
                        {Number(sh.openingFloat || 0).toLocaleString()} {currency}
                      </td>
                      <td className="px-4 py-2.5 font-mono">
                        {isOpen
                          ? "—"
                          : `${Number(sh.expectedCash || 0).toLocaleString()} / ${Number(sh.closingFloat || 0).toLocaleString()} ${currency}`}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-bold">
                        {isOpen ? (
                          <span className="text-[var(--color-text-muted)]">—</span>
                        ) : (
                          <span
                            className={
                              variance === 0
                                ? "text-[var(--color-status-green)]"
                                : variance < 0
                                  ? "text-[var(--color-status-red)]"
                                  : "text-[var(--color-primary-light)]"
                            }
                          >
                            {variance > 0 ? `+${variance.toLocaleString()}` : variance.toLocaleString()} {currency}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isOpen
                              ? `${TONES.green.box} ${TONES.green.text}`
                              : `${TONES.neutral.box} ${TONES.neutral.text}`
                          }`}
                        >
                          {isOpen ? tr("Open", "مفتوحة") : tr("Closed", "مغلقة")}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-end">
                        {isOpen ? (
                          <button
                            type="button"
                            onClick={() => handleCloseShiftModal(sh)}
                            className={btnGhost}
                          >
                            {tr("Close Shift", "إغلاق الوردية")}
                          </button>
                        ) : (
                          <span className="text-[10px] text-[var(--color-text-muted)]">
                            {sh.closedAt ? new Date(sh.closedAt).toLocaleTimeString() : tr("Reconciled", "تمت المطابقة")}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── Centralized Barcode & Scanner Settings ─── */}
      {scannerCfg && (
        <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className={eyebrow}>
                {tr("Barcode & Scanner Configuration", "إعدادات الباركود والماسح الضوئي")}
              </span>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                {tr(
                  "Applies across POS, Inventory, Receiving, Orders, and Wireless Smartphone Scanners.",
                  "تُطبّق على نقطة البيع والمخزون والاستلام والطلبات وماسح الهاتف اللاسلكي.",
                )}
              </p>
            </div>
            <button
              type="button"
              disabled={savingScanner}
              onClick={() => void handleSaveScannerSettings()}
              className={btnPrimary}
            >
              {savingScanner ? tr("Saving...", "جارٍ الحفظ...") : tr("Save Scanner Settings", "حفظ إعدادات الماسح")}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                {tr("Default Scanning Method", "طريقة المسح الافتراضية")}
              </label>
              <select
                value={scannerCfg.defaultMethod}
                onChange={(e) =>
                  setScannerCfg({
                    ...scannerCfg,
                    defaultMethod: e.target.value as ScannerSettings["defaultMethod"],
                  })
                }
                className={inputCls}
              >
                <option value="KEYBOARD_WEDGE">{tr("USB / Bluetooth Scanner", "قارئ USB / Bluetooth")}</option>
                <option value="PHONE_REMOTE">{tr("Wireless Smartphone Scanner", "ماسح الهاتف اللاسلكي")}</option>
                <option value="CAMERA">{tr("Device Camera", "كاميرا الجهاز")}</option>
                <option value="MANUAL">{tr("Manual Entry", "إدخال يدوي")}</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                {tr("Default Generated Barcode Format", "صيغة الباركود الافتراضية")}
              </label>
              <select
                value={scannerCfg.defaultBarcodeFormat}
                onChange={(e) =>
                  setScannerCfg({
                    ...scannerCfg,
                    defaultBarcodeFormat: e.target.value as OneDBarcodeFormat,
                  })
                }
                className={inputCls}
              >
                <option value="EAN13">EAN-13</option>
                <option value="CODE128">Code 128</option>
                <option value="EAN8">EAN-8</option>
                <option value="UPCA">UPC-A</option>
                <option value="CODE39">Code 39</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                {tr("HID Scanner Terminator Key", "مفتاح إنهاء قارئ USB/Bluetooth")}
              </label>
              <select
                value={scannerCfg.keyboardWedgeTerminator}
                onChange={(e) =>
                  setScannerCfg({
                    ...scannerCfg,
                    keyboardWedgeTerminator: e.target.value as ScannerSettings["keyboardWedgeTerminator"],
                  })
                }
                className={inputCls}
              >
                <option value="ENTER">Enter</option>
                <option value="TAB">Tab</option>
                <option value="BOTH">{tr("Enter or Tab", "Enter أو Tab")}</option>
              </select>
            </div>
          </div>

          <div className={divider} />

          <div className="space-y-2.5">
            <SettingRow
              title={tr("Enable USB / Bluetooth Keyboard-Wedge Scanner", "تفعيل قارئ الباركود USB / Bluetooth")}
              desc={tr("Automatically capture rapid hardware scanner input on POS and Inventory screens.", "التقاط قراءة أجهزة المسح تلقائياً في شاشات الكاشير والمخزون.")}
              checked={scannerCfg.keyboardWedgeEnabled}
              onChange={(v) => setScannerCfg({ ...scannerCfg, keyboardWedgeEnabled: v })}
            />
            <SettingRow
              title={tr("Sound Feedback on Scan", "صوت تنبيه عند المسح")}
              desc={tr("Play confirmation beep on valid scans and alert tone on errors.", "تشغيل نغمة تأكيد عند نجاح المسح ونغمة تنبيه عند الخطأ.")}
              checked={scannerCfg.soundFeedback}
              onChange={(v) => setScannerCfg({ ...scannerCfg, soundFeedback: v })}
            />
            <SettingRow
              title={tr("Vibration Feedback (Mobile)", "اهتزاز عند المسح (الهاتف)")}
              desc={tr("Haptic pulse on smartphone scanner when a code is detected.", "نبضة اهتزاز في الهاتف عند قراءة الباركود بنجاح.")}
              checked={scannerCfg.vibrationFeedback}
              onChange={(v) => setScannerCfg({ ...scannerCfg, vibrationFeedback: v })}
            />
            <SettingRow
              title={tr("Continuous Scanning Mode", "وضع المسح المستمر")}
              desc={tr("Keep camera open after each scan for rapid multi-item checkout or stock counting.", "إبقاء الكاميرا مفتوحة للمسح السريع لعدة منتجات متتالية.")}
              checked={scannerCfg.continuousScanning}
              onChange={(v) => setScannerCfg({ ...scannerCfg, continuousScanning: v })}
            />
          </div>
        </div>
      )}
    </div>
  );
};
