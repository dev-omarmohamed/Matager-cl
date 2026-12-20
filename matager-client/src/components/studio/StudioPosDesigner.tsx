"use client";

import React, { useState } from "react";
import {
  Barcode,
  CreditCard,
  MonitorSmartphone,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Zap,
} from "lucide-react";
import { studioApi, type StudioPosConfig, type StudioPosQuickTile } from "@/lib/studio-api";
import type { StudioDict, StudioLocale } from "@/lib/studio-i18n";

interface StudioPosDesignerProps {
  storeId: string;
  config: StudioPosConfig;
  locale: StudioLocale;
  t: StudioDict;
  onConfigChange: (config: StudioPosConfig) => void;
  onNotify: (msg: string, tone?: "ok" | "err") => void;
}

const PAYMENT_METHODS: Array<{ id: StudioPosConfig["enabledPaymentMethods"][number]; en: string; ar: string }> = [
  { id: "CASH", en: "Cash", ar: "نقدي" },
  { id: "CARD", en: "Card / POS", ar: "بطاقة بنكية" },
  { id: "WALLET", en: "Mobile Wallet", ar: "محفظة إلكترونية" },
  { id: "INSTAPAY", en: "InstaPay", ar: "إنستاباي" },
  { id: "SPLIT", en: "Split Pay", ar: "دفع مقسّم" },
];

const ACTION_KEYS: Array<{ key: keyof StudioPosConfig["enabledActions"]; en: string; ar: string }> = [
  { key: "holdCart", en: "Hold / Park Cart", ar: "تعليق السلة" },
  { key: "splitPayment", en: "Split Payment", ar: "دفع مقسّم" },
  { key: "applyDiscount", en: "Apply Discounts", ar: "تطبيق خصم" },
  { key: "customerLookup", en: "Customer Lookup", ar: "بحث العملاء" },
  { key: "returnsExchange", en: "Returns & Exchange", ar: "مرتجع واستبدال" },
  { key: "cashDrawer", en: "Cash Drawer Kick", ar: "فتح درج النقد" },
  { key: "customPriceOverride", en: "Custom Price Override", ar: "تعديل السعر يدوياً" },
  { key: "shiftSummary", en: "Live Shift Summary", ar: "ملخص الوردية" },
];

export const StudioPosDesigner: React.FC<StudioPosDesignerProps> = ({
  storeId,
  config,
  locale,
  t,
  onConfigChange,
  onNotify,
}) => {
  const isAr = locale === "ar";
  const [saving, setSaving] = useState(false);
  const [previewTab, setPreviewTab] = useState<"terminal" | "receipt">("terminal");
  const quickTiles = Array.isArray(config.quickTiles) ? config.quickTiles : [];
  const enabledPaymentMethods = Array.isArray(config.enabledPaymentMethods)
    ? config.enabledPaymentMethods
    : [];

  const patch = (partial: Partial<StudioPosConfig>) => {
    onConfigChange({ ...config, ...partial });
  };

  const togglePayment = (method: StudioPosConfig["enabledPaymentMethods"][number]) => {
    const exists = enabledPaymentMethods.includes(method);
    if (exists && enabledPaymentMethods.length === 1) return;
    patch({
      enabledPaymentMethods: exists
        ? enabledPaymentMethods.filter((m) => m !== method)
        : [...enabledPaymentMethods, method],
    });
  };

  const addQuickTile = () => {
    const tile: StudioPosQuickTile = {
      id: `qt_${Date.now().toString(36)}`,
      labelEn: "Express Item",
      labelAr: "اختصار سريع",
      color: "#2563eb",
      actionType: "discount",
      value: "5",
    };
    patch({ quickTiles: [...quickTiles, tile] });
  };

  const updateQuickTile = (id: string, updates: Partial<StudioPosQuickTile>) => {
    patch({
      quickTiles: quickTiles.map((qt) => (qt.id === id ? { ...qt, ...updates } : qt)),
    });
  };

  const removeQuickTile = (id: string) => {
    patch({ quickTiles: quickTiles.filter((qt) => qt.id !== id) });
  };

  const broadcastPosConfigUpdate = (nextConfig: StudioPosConfig) => {
    if (typeof window === "undefined") return;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel("matager_pos_config_sync");
        ch.postMessage({ type: "POS_CONFIG_UPDATED", storeId, config: nextConfig, at: Date.now() });
        ch.close();
      }
    } catch {
      // ignore broadcast errors
    }
    try {
      localStorage.setItem(
        `matager_pos_studio_cfg_${storeId}`,
        JSON.stringify({ config: nextConfig, at: Date.now() }),
      );
    } catch {
      // ignore storage errors
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await studioApi.updatePosConfig(storeId, config);
      onConfigChange(saved);
      broadcastPosConfigUpdate(saved);
      onNotify(t.pos.savedToast, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save POS config", "err");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const reset = await studioApi.resetPosConfig(storeId);
      onConfigChange(reset);
      broadcastPosConfigUpdate(reset);
      onNotify(t.pos.savedToast, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to reset POS config", "err");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* LEFT: Configuration Controls */}
      <div className="space-y-5 lg:col-span-7">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div>
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">{t.pos.title}</h2>
            <p className="text-xs text-[var(--color-text-secondary)]">{t.pos.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.pos.resetDefaults}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? t.saving : t.pos.saveConfig}
            </button>
          </div>
        </div>

        {/* Layout & Ergonomics */}
        <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
            <SlidersHorizontal className="h-4 w-4 text-[var(--color-accent)]" />
            {t.pos.layoutSection}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                {t.pos.layoutMode}
              </label>
              <select
                value={config.layoutMode}
                onChange={(e) => patch({ layoutMode: e.target.value as any })}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-2 text-xs text-[var(--color-text-primary)]"
              >
                <option value="grid_left">Grid Left / Cart Right</option>
                <option value="cart_left">Cart Left / Grid Right</option>
                <option value="compact_kiosk">Compact Touch Kiosk</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                {t.pos.gridColumns} ({config.gridColumns})
              </label>
              <input
                type="range"
                min={2}
                max={6}
                value={config.gridColumns}
                onChange={(e) => patch({ gridColumns: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--color-accent)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                {t.pos.tileSize}
              </label>
              <select
                value={config.tileSize}
                onChange={(e) => patch({ tileSize: e.target.value as any })}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-2 text-xs text-[var(--color-text-primary)]"
              >
                <option value="compact">Compact</option>
                <option value="comfortable">Comfortable</option>
                <option value="touch_xl">Touch XL</option>
              </select>
            </div>
          </div>

          <div className="grid gap-2.5 pt-2 sm:grid-cols-2">
            {(
              [
                ["showProductImages", isAr ? "إظهار صور المنتجات" : "Show Product Images"],
                ["showStockBadges", isAr ? "إظهار شارات المخزون" : "Show Stock Badges"],
                ["enableBarcodeFocusLock", isAr ? "تثبيت التركيز لقارئ الباركود" : "Barcode Wedge Focus Lock"],
                ["enableSoundFeedback", isAr ? "تنبيهات صوتية عند المسح" : "Audio Scan Feedback"],
                ["autoPrintReceipt", isAr ? "طباعة الإيصال تلقائياً" : "Auto-Print Thermal Receipt"],
                ["blindShiftClose", isAr ? "إغلاق وردية أعمى (للمراجعة)" : "Blind Shift Cash Close"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(config[key])}
                  onChange={(e) => patch({ [key]: e.target.checked } as any)}
                  className="accent-[var(--color-accent)]"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Checkout, Payments & Security Rules */}
        <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
            <ShieldCheck className="h-4 w-4 text-[var(--color-accent)]" />
            {t.pos.rulesSection}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                {t.pos.maxDiscount}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={config.maxCashierDiscountPercent}
                onChange={(e) => patch({ maxCashierDiscountPercent: Number(e.target.value) })}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-xs tabular-nums text-[var(--color-text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                {t.pos.managerPinThreshold}
              </label>
              <input
                type="number"
                min={0}
                max={config.maxCashierDiscountPercent}
                value={config.requireManagerPinAboveDiscountPercent}
                onChange={(e) =>
                  patch({ requireManagerPinAboveDiscountPercent: Number(e.target.value) })
                }
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-xs tabular-nums text-[var(--color-text-primary)]"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <div className="text-xs font-semibold text-[var(--color-text-secondary)]">
              {t.pos.paymentsSection}
            </div>
            <div className="flex flex-wrap gap-2">
              {PAYMENT_METHODS.map((pm) => {
                const active = enabledPaymentMethods.includes(pm.id);
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => togglePayment(pm.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "border-[var(--color-accent)] bg-[var(--color-accent)]/15 text-[var(--color-accent)]"
                        : "border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-secondary)]"
                    }`}
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    {isAr ? pm.ar : pm.en}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <div className="text-xs font-semibold text-[var(--color-text-secondary)]">
              {t.pos.actionsSection}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {ACTION_KEYS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
                >
                  <span>{isAr ? item.ar : item.en}</span>
                  <input
                    type="checkbox"
                    checked={config.enabledActions[item.key]}
                    onChange={(e) =>
                      patch({
                        enabledActions: {
                          ...config.enabledActions,
                          [item.key]: e.target.checked,
                        },
                      })
                    }
                    className="accent-[var(--color-accent)]"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Quick Hotkey Tiles */}
        <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
              <Zap className="h-4 w-4 text-[var(--color-accent)]" />
              {t.pos.quickTilesSection}
            </div>
            <button
              type="button"
              onClick={addQuickTile}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.pos.addQuickTile}
            </button>
          </div>
          <div className="space-y-2">
            {quickTiles.map((qt) => (
              <div
                key={qt.id}
                className="grid items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-2.5 sm:grid-cols-12"
              >
                <input
                  type="color"
                  value={qt.color}
                  onChange={(e) => updateQuickTile(qt.id, { color: e.target.value })}
                  className="h-7 w-full cursor-pointer rounded border border-[var(--color-border)] bg-transparent sm:col-span-1"
                />
                <input
                  type="text"
                  value={qt.labelEn}
                  onChange={(e) => updateQuickTile(qt.id, { labelEn: e.target.value })}
                  placeholder="Label EN"
                  className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-text-primary)] sm:col-span-3"
                />
                <input
                  type="text"
                  value={qt.labelAr}
                  dir="rtl"
                  onChange={(e) => updateQuickTile(qt.id, { labelAr: e.target.value })}
                  placeholder="الاسم بالعربية"
                  className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-text-primary)] sm:col-span-3"
                />
                <select
                  value={qt.actionType}
                  onChange={(e) => updateQuickTile(qt.id, { actionType: e.target.value as any })}
                  className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-text-primary)] sm:col-span-2"
                >
                  <option value="discount">Discount %</option>
                  <option value="note">Order Note</option>
                  <option value="category">Category</option>
                  <option value="product">Product</option>
                </select>
                <input
                  type="text"
                  value={qt.value || ""}
                  onChange={(e) => updateQuickTile(qt.id, { value: e.target.value })}
                  placeholder="Value"
                  className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-text-primary)] sm:col-span-2"
                />
                <button
                  type="button"
                  onClick={() => removeQuickTile(qt.id)}
                  className="flex justify-center rounded p-1 text-rose-400 hover:bg-rose-500/15 sm:col-span-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Thermal Receipt Designer */}
        <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
              <Printer className="h-4 w-4 text-[var(--color-accent)]" />
              {t.pos.receiptSection}
            </div>
            <select
              value={config.receipt.paperWidth}
              onChange={(e) =>
                patch({ receipt: { ...config.receipt, paperWidth: e.target.value as "80mm" | "58mm" } })
              }
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1 text-xs text-[var(--color-text-primary)]"
            >
              <option value="80mm">80mm Thermal</option>
              <option value="58mm">58mm Compact</option>
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">
                {t.pos.headerEn}
              </label>
              <input
                type="text"
                value={config.receipt.headerEn}
                onChange={(e) => patch({ receipt: { ...config.receipt, headerEn: e.target.value } })}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">
                {t.pos.headerAr}
              </label>
              <input
                type="text"
                dir="rtl"
                value={config.receipt.headerAr}
                onChange={(e) => patch({ receipt: { ...config.receipt, headerAr: e.target.value } })}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">
                {t.pos.footerEn}
              </label>
              <input
                type="text"
                value={config.receipt.footerEn}
                onChange={(e) => patch({ receipt: { ...config.receipt, footerEn: e.target.value } })}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--color-text-secondary)]">
                {t.pos.footerAr}
              </label>
              <input
                type="text"
                dir="rtl"
                value={config.receipt.footerAr}
                onChange={(e) => patch({ receipt: { ...config.receipt, footerAr: e.target.value } })}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pt-1 text-xs">
            {(
              [
                ["showTaxBreakdown", isAr ? "تفصيل الضريبة" : "Tax Breakdown"],
                ["showCashierName", isAr ? "اسم الكاشير" : "Cashier Name"],
                ["showBarcode", isAr ? "باركود الفاتورة" : "Invoice Barcode"],
                ["showQrCode", isAr ? "رمز QR" : "QR Verification"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--color-text-secondary)]">
                <input
                  type="checkbox"
                  checked={config.receipt[k]}
                  onChange={(e) =>
                    patch({ receipt: { ...config.receipt, [k]: e.target.checked } })
                  }
                  className="accent-[var(--color-accent)]"
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* RIGHT: Live POS Terminal & Thermal Receipt Simulator */}
      <div className="lg:col-span-5">
        <div className="sticky top-20 space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-primary)]">
              <MonitorSmartphone className="h-4 w-4 text-[var(--color-accent)]" />
              {t.pos.livePreview}
            </span>
            <div className="flex rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setPreviewTab("terminal")}
                className={`rounded px-2.5 py-1 font-medium ${
                  previewTab === "terminal"
                    ? "bg-[var(--color-accent)] text-white"
                    : "text-[var(--color-text-secondary)]"
                }`}
              >
                {isAr ? "شاشة الكاشير" : "Terminal"}
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab("receipt")}
                className={`rounded px-2.5 py-1 font-medium ${
                  previewTab === "receipt"
                    ? "bg-[var(--color-accent)] text-white"
                    : "text-[var(--color-text-secondary)]"
                }`}
              >
                {isAr ? "الإيصال" : "Receipt"}
              </button>
            </div>
          </div>

          {previewTab === "terminal" ? (
            <div className="space-y-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-3">
              {/* Quick Hotkey Strip */}
              {quickTiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {quickTiles.map((qt) => (
                    <span
                      key={qt.id}
                      style={{ backgroundColor: qt.color }}
                      className="rounded-md px-2.5 py-1 text-[10px] font-semibold text-white"
                    >
                      {isAr ? qt.labelAr : qt.labelEn}
                    </span>
                  ))}
                </div>
              )}

              <div
                className={`grid gap-3 ${
                  config.layoutMode === "compact_kiosk" ? "grid-cols-1" : "grid-cols-12"
                }`}
              >
                {/* Product Grid */}
                <div
                  className={`${
                    config.layoutMode === "compact_kiosk"
                      ? ""
                      : config.layoutMode === "cart_left"
                        ? "order-2 col-span-7"
                        : "order-1 col-span-7"
                  }`}
                >
                  <div
                    style={{
                      gridTemplateColumns: `repeat(${Math.min(config.gridColumns, 4)}, minmax(0, 1fr))`,
                    }}
                    className="grid gap-1.5"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <div
                        key={n}
                        className={`rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-2 ${
                          config.tileSize === "touch_xl" ? "py-3.5" : "py-2"
                        }`}
                      >
                        {config.showProductImages && (
                          <div className="mb-1.5 h-8 rounded bg-white/5" />
                        )}
                        <div className="truncate text-[10px] font-semibold text-[var(--color-text-primary)]">
                          {isAr ? `صنف #${n}` : `Item #${n}`}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[9px] text-[var(--color-text-secondary)] tabular-nums">
                          <span>{120 * n} EGP</span>
                          {config.showStockBadges && (
                            <span className="rounded bg-emerald-500/15 px-1 text-emerald-400">
                              18
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Cart Panel */}
                <div
                  className={`flex flex-col justify-between rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5 ${
                    config.layoutMode === "compact_kiosk"
                      ? ""
                      : config.layoutMode === "cart_left"
                        ? "order-1 col-span-5"
                        : "order-2 col-span-5"
                  }`}
                >
                  <div className="space-y-1.5 text-[10px]">
                    <div className="flex justify-between font-semibold text-[var(--color-text-primary)]">
                      <span>{isAr ? "السلة النشطة" : "Active Cart"}</span>
                      <span className="tabular-nums">2 items</span>
                    </div>
                    <div className="flex justify-between text-[var(--color-text-secondary)]">
                      <span>Item #1 × 2</span>
                      <span className="tabular-nums">240 EGP</span>
                    </div>
                    <div className="flex justify-between border-t border-[var(--color-border)] pt-1.5 font-bold text-[var(--color-text-primary)]">
                      <span>{isAr ? "الإجمالي" : "Total"}</span>
                      <span className="tabular-nums">273.60 EGP</span>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    <div className="flex flex-wrap gap-1">
                      {enabledPaymentMethods.map((m) => (
                        <span
                          key={m}
                          className="rounded bg-[var(--color-accent)]/15 px-1.5 py-0.5 text-[9px] font-bold text-[var(--color-accent)]"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                    <div className="rounded-md bg-[var(--color-accent)] py-1.5 text-center text-[11px] font-bold text-white">
                      {isAr ? "تحصيل الدفع" : "Charge 273.60 EGP"}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Live Thermal Receipt Preview */
            <div className="flex justify-center rounded-lg bg-[var(--color-canvas)] p-4">
              <div
                className={`space-y-2.5 rounded-md bg-white p-4 font-mono text-[11px] text-slate-900 shadow-lg ${
                  config.receipt.paperWidth === "58mm" ? "w-56" : "w-72"
                }`}
              >
                <div className="border-b border-dashed border-slate-300 pb-2 text-center">
                  <div className="text-xs font-bold">
                    {isAr ? config.receipt.headerAr : config.receipt.headerEn}
                  </div>
                  <div className="text-[10px] text-slate-500">INV-2026-00481</div>
                  {config.receipt.showCashierName && (
                    <div className="text-[10px] text-slate-500">
                      {isAr ? "الكاشير: أحمد" : "Cashier: Ahmed"} · POS-01
                    </div>
                  )}
                </div>

                <div className="space-y-1 border-b border-dashed border-slate-300 pb-2">
                  <div className="flex justify-between">
                    <span>2× Classic Tote</span>
                    <span className="tabular-nums">240.00</span>
                  </div>
                  {config.receipt.showTaxBreakdown && (
                    <div className="flex justify-between text-slate-500">
                      <span>VAT (14%)</span>
                      <span className="tabular-nums">33.60</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold">
                    <span>TOTAL</span>
                    <span className="tabular-nums">273.60 EGP</span>
                  </div>
                </div>

                <div className="space-y-1 text-center text-[10px] text-slate-600">
                  <p>{isAr ? config.receipt.footerAr : config.receipt.footerEn}</p>
                  <p className="text-[9px] text-slate-400">
                    {isAr ? config.receipt.legalNoticeAr : config.receipt.legalNoticeEn}
                  </p>
                </div>

                {(config.receipt.showBarcode || config.receipt.showQrCode) && (
                  <div className="flex items-center justify-center gap-4 pt-1 text-slate-700">
                    {config.receipt.showBarcode && <Barcode className="h-7 w-16" />}
                    {config.receipt.showQrCode && <QrCode className="h-7 w-7" />}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
