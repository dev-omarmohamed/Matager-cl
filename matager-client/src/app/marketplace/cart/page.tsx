"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, BadgeCheck, Building2, CheckCircle2, CreditCard, ShoppingCart, Trash2, Truck } from "lucide-react";
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  EgyptGovernorate,
  EnrichedCart,
  formatEgp,
  marketplaceApi,
} from "@/lib/marketplace-api";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

const money = "numeric text-[var(--color-text-primary)]";

export default function MarketplaceCartPage() {
  const router = useRouter();
  const { activeStoreId, user, isAuthenticated } = useAuth();
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [cart, setCart] = useState<EnrichedCart | null>(null);
  const [governorates, setGovernorates] = useState<EgyptGovernorate[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deliveryModel, setDeliveryModel] = useState("SUPPLIER_DELIVERY");
  const [paymentMethod, setPaymentMethod] = useState("COD");
  const [address, setAddress] = useState({
    recipientName: user?.name || "",
    phone: "",
    governorate: "Cairo",
    city: "",
    district: "",
    addressLine: "",
    notes: "",
  });

  const loadCart = async (gov = address.governorate, model = deliveryModel) => {
    if (!activeStoreId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await marketplaceApi.getCart(activeStoreId, gov, model);
      setCart(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load cart");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    marketplaceApi.getPublicConfig().then((c) => setGovernorates(c.governorates || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (isAuthenticated && activeStoreId) {
      loadCart(address.governorate, deliveryModel);
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, activeStoreId, address.governorate, deliveryModel]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStoreId || !cart?.summary.canCheckout) return;
    if (!address.recipientName || !address.phone || !address.city || !address.addressLine) {
      setError(tr("Please complete all required delivery address fields.", "يرجى استكمال جميع بيانات عنوان التوصيل المطلوبة."));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const idempotencyKey = `chk_${activeStoreId}_${Date.now()}`;
      const res = await marketplaceApi.checkout({
        storeId: activeStoreId,
        paymentMethod,
        deliveryModel,
        deliveryAddress: address,
        idempotencyKey,
      });

      if (res.paymentSession?.checkoutUrl) {
        window.location.href = res.paymentSession.checkoutUrl;
        return;
      }
      router.push("/marketplace/orders?placed=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Checkout failed", "فشل إتمام الطلب"));
    } finally {
      setSubmitting(false);
    }
  };

  const panel = "surface-card p-5 sm:p-6";

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <MarketplaceHeader />
      <main className="mx-auto max-w-[1280px] px-4 pb-16 pt-8 sm:px-6">
        <header className="mb-8 border-b border-[var(--color-border)] pb-6">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="h-px w-7 bg-[var(--color-primary-light)]" aria-hidden="true" />
            <span className="eyebrow !text-[var(--color-text-muted)]">
              {tr("Wholesale / Checkout", "الجملة / إتمام الطلب")}
            </span>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-heading text-[24px] font-bold leading-[1.1] tracking-[-0.03em] sm:text-[32px]">
                {tr("Wholesale Cart & Checkout", "سلة الجملة وإتمام الطلب")}
              </h1>
              <p className="mt-2 max-w-[62ch] text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
                {tr(
                  "Review per-supplier suborders, set your Egyptian delivery address, then confirm the purchase.",
                  "راجع طلبات كل مورد، حدّد عنوان التوصيل المصري، ثم أكّد الطلب.",
                )}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.09em] text-[var(--color-text-muted)]">
              <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
              {tr("Multi-supplier", "متعدد الموردين")}
            </span>
          </div>
        </header>

        {!isAuthenticated || !activeStoreId ? (
          <div className={`${panel} mx-auto max-w-xl text-center`}>
            <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-primary-light)]">
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-heading text-base font-semibold tracking-[-0.01em]">
              {tr("Sign in to manage your wholesale cart", "سجل الدخول لإدارة سلة الجملة")}
            </h2>
            <p className="mx-auto mt-1.5 max-w-[46ch] text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {tr(
                "Use your merchant store account to build, edit, and submit wholesale orders.",
                "استخدم حساب متجرك لإنشاء وتعديل وإرسال طلبات الجملة.",
              )}
            </p>
            <Link
              href="/dashboard"
              className={`btn btn-primary mt-5 inline-flex ${focusRing}`}
            >
              {tr("Go to Merchant Dashboard", "الانتقال للوحة التاجر")}
            </Link>
          </div>
        ) : loading ? (
          <div className="grid gap-6 lg:grid-cols-12" aria-busy="true">
            <div className="space-y-4 lg:col-span-7">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-48 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-active)]"
                />
              ))}
            </div>
            <div className="lg:col-span-5">
              <div className="h-96 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-active)]" />
            </div>
          </div>
        ) : !cart || cart.groups.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center sm:p-10">
            <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]">
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-heading text-base font-semibold tracking-[-0.01em]">
              {tr("Your wholesale cart is empty", "سلة الجملة فارغة حالياً")}
            </h2>
            <p className="mx-auto mt-1.5 max-w-[46ch] text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {tr(
                "Browse the supplier catalog and add tiered-priced products to start an order.",
                "تصفح كتالوج الموردين وأضف منتجات بأسعار الشرائح لبدء طلب.",
              )}
            </p>
            <Link
              href="/marketplace/products"
              className={`btn btn-primary mt-5 inline-flex ${focusRing}`}
            >
              {tr("Browse Wholesale Products", "تصفح منتجات الجملة")}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="grid items-start gap-6 lg:grid-cols-12">
            {/* Supplier-Grouped Items */}
            <div className="space-y-4 lg:col-span-7">
              {cart.groups.map((group) => (
                <section key={group.supplier.id} className={panel}>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-3.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <Building2 className="h-4 w-4 shrink-0 text-[var(--color-primary-light)]" aria-hidden="true" />
                      <span className="truncate font-heading text-sm font-semibold tracking-[-0.01em]">
                        {isAr ? group.supplier.nameAr : group.supplier.name}
                      </span>
                      {group.supplier.verified && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] text-[var(--color-status-green)]">
                          <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                          {tr("Verified", "موثّق")}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[var(--color-text-muted)]">
                      {tr("Suborder subtotal", "إجمالي المورد")}{" "}
                      <strong className={`${money} ms-1 font-semibold`}>{formatEgp(group.subtotal, locale)}</strong>
                    </span>
                  </div>

                  {group.issues.length > 0 && (
                    <div className="mb-3 space-y-1 rounded-[var(--radius-md)] border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] p-3 text-xs text-[var(--color-status-amber)]">
                      {group.issues.map((iss, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{iss}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="divide-y divide-[var(--color-border-subtle)]">
                    {group.items.map((item) => (
                      <div key={item.itemKey} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                            {isAr ? item.nameAr : item.name}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] text-[var(--color-text-muted)]">
                            <span>SKU {item.sku}</span>
                            <span aria-hidden="true">·</span>
                            <span className="numeric">{formatEgp(item.appliedUnitPrice, locale)}</span>
                            <span aria-hidden="true">/</span>
                            <span>{item.unit}</span>
                            <span aria-hidden="true">·</span>
                            <span className="uppercase tracking-[0.05em]">{item.pricingSource}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="sr-only" htmlFor={`qty-${item.itemKey}`}>
                            {tr("Quantity", "الكمية")}
                          </label>
                          <input
                            id={`qty-${item.itemKey}`}
                            type="number"
                            min={item.moq}
                            step={item.stepMultiple}
                            value={item.quantity}
                            onChange={async (e) => {
                              const nextQty = Math.max(item.moq, Number(e.target.value));
                              const updated = await marketplaceApi.upsertCartItem({
                                storeId: activeStoreId,
                                productId: item.productId,
                                variantId: item.variantId || undefined,
                                quantity: nextQty,
                              });
                              setCart(updated);
                            }}
                            className={`w-20 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-canvas)] px-2 py-1.5 text-center numeric text-xs font-semibold text-[var(--color-text-primary)] transition-[border-color,box-shadow] hover:border-[var(--color-border-hover)] focus:border-[var(--color-primary-light)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)] ${focusRing}`}
                          />
                          <div className="w-24 text-end numeric text-xs font-semibold text-[var(--color-primary-light)]">
                            {formatEgp(item.lineSubtotal, locale)}
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const updated = await marketplaceApi.removeCartItem(activeStoreId, item.itemKey);
                              setCart(updated);
                            }}
                            aria-label={tr("Remove item", "إزالة المنتج")}
                            className={`rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-status-red-bg)] hover:text-[var(--color-status-red)] ${focusRing}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3 text-[11px] text-[var(--color-text-muted)]">
                    <span>
                      {tr("Shipping", "الشحن")}{" "}
                      <span className="numeric ms-1 text-[var(--color-text-secondary)]">{formatEgp(group.shippingFee, locale)}</span>
                      <span className="ms-1.5">({group.etaDays})</span>
                    </span>
                    <span>
                      {tr("Supplier total", "إجمالي الطلب الفرعي")}{" "}
                      <strong className={`${money} ms-1 font-semibold`}>{formatEgp(group.totalAmount, locale)}</strong>
                    </span>
                  </div>
                </section>
              ))}
            </div>

            {/* Delivery, Payment & Order Summary */}
            <div className="lg:col-span-5 lg:sticky lg:top-24">
              <div className={panel}>
                <div className="mb-4 flex items-center gap-2">
                  <Truck className="h-4 w-4 text-[var(--color-primary-light)]" aria-hidden="true" />
                  <h2 className="font-heading text-sm font-semibold tracking-[-0.01em]">
                    {tr("Delivery & Egyptian Address", "طريقة التوصيل وعنوان الاستلام")}
                  </h2>
                </div>

                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={tr("Delivery model", "طريقة التوصيل")}>
                  {[
                    { id: "SUPPLIER_DELIVERY", label: tr("Supplier Delivery", "توصيل المورد") },
                    { id: "BUYER_PICKUP", label: tr("Warehouse Pickup", "استلام من المخزن") },
                    { id: "NEGOTIATED", label: tr("Negotiated", "شحن بالاتفاق") },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={deliveryModel === m.id}
                      onClick={() => setDeliveryModel(m.id)}
                      className={`rounded-[var(--radius-sm)] border px-2 py-2 text-[11px] font-semibold leading-tight transition-[background-color,border-color,color] duration-150 ${
                        deliveryModel === m.id
                          ? "border-[var(--color-primary-light)] bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)]"
                          : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
                      } ${focusRing}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="field-label">{tr("Recipient name", "اسم المستلم")}</span>
                    <input
                      required
                      placeholder={tr("Full name", "الاسم بالكامل")}
                      value={address.recipientName}
                      onChange={(e) => setAddress({ ...address, recipientName: e.target.value })}
                      className="field"
                    />
                  </label>
                  <label className="block">
                    <span className="field-label">{tr("Phone", "الهاتف")}</span>
                    <input
                      required
                      placeholder={tr("01...", "01...")}
                      value={address.phone}
                      onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                      className="field numeric"
                    />
                  </label>
                  <label className="block">
                    <span className="field-label">{tr("Governorate", "المحافظة")}</span>
                    <select
                      value={address.governorate}
                      onChange={(e) => setAddress({ ...address, governorate: e.target.value })}
                      className="field"
                    >
                      {governorates.map((g) => (
                        <option key={g.id} value={g.name}>
                          {isAr ? g.nameAr : g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="field-label">{tr("City / Area", "المدينة / المنطقة")}</span>
                    <input
                      required
                      placeholder={tr("City or area", "المدينة أو المنطقة")}
                      value={address.city}
                      onChange={(e) => setAddress({ ...address, city: e.target.value })}
                      className="field"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="field-label">{tr("Detailed address", "العنوان التفصيلي")}</span>
                    <input
                      required
                      placeholder={tr("Warehouse or store address", "عنوان المخزن أو المحل")}
                      value={address.addressLine}
                      onChange={(e) => setAddress({ ...address, addressLine: e.target.value })}
                      className="field"
                    />
                  </label>
                </div>

                <div className="mb-3 mt-6 flex items-center gap-2 border-t border-[var(--color-border-subtle)] pt-5">
                  <CreditCard className="h-4 w-4 text-[var(--color-primary-light)]" aria-hidden="true" />
                  <h2 className="font-heading text-sm font-semibold tracking-[-0.01em]">
                    {tr("Payment Method", "طريقة الدفع")}
                  </h2>
                </div>
                <div className="grid gap-2">
                  {cart.summary.enabledPaymentMethods.map((pm) => {
                    const disabled = pm === "KASHIER" && !cart.summary.kashierConfigured;
                    const active = paymentMethod === pm;
                    return (
                      <label
                        key={pm}
                        className={`flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-md)] border px-3 py-2.5 text-xs transition-[background-color,border-color] duration-150 ${
                          active
                            ? "border-[var(--color-primary-light)] bg-[var(--color-status-blue-bg)]"
                            : "border-[var(--color-border)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)]"
                        } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value={pm}
                            disabled={disabled}
                            checked={active}
                            onChange={(e) => setPaymentMethod(e.target.value)}
                            className="accent-[var(--color-primary)]"
                          />
                          <span className={`font-semibold ${active ? "text-[var(--color-text-primary)]" : "text-[var(--color-text-secondary)]"}`}>
                            {pm === "KASHIER"
                              ? tr("Kashier Online Payment (Card / Wallet)", "الدفع الإلكتروني عبر كاشير (بطاقة / محفظة)")
                              : pm === "BANK_TRANSFER"
                                ? tr("Bank Transfer / InstaPay", "تحويل بنكي / إنستا باي")
                                : tr("Cash on Delivery (COD)", "الدفع عند الاستلام")}
                          </span>
                        </div>
                        {disabled && (
                          <span className="shrink-0 font-mono text-[9px] font-semibold uppercase tracking-[0.06em] text-[var(--color-status-amber)]">
                            {tr("Awaiting credentials", "بانتظار التفعيل")}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>

                {/* Totals */}
                <div className="mt-5 space-y-2 border-t border-[var(--color-border-subtle)] pt-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--color-text-muted)]">{tr("Suppliers in checkout", "عدد الموردين")}</span>
                    <span className="numeric font-semibold">{cart.summary.supplierCount}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--color-text-muted)]">{tr("Products subtotal", "إجمالي المنتجات")}</span>
                    <span className={`${money} font-semibold`}>{formatEgp(cart.summary.subtotal, locale)}</span>
                  </div>
                  {cart.summary.discountAmount > 0 && (
                    <div className="flex items-center justify-between text-[var(--color-status-green)]">
                      <span>{tr("Volume / offer savings", "توفير الشرائح والعروض")}</span>
                      <span className="numeric font-semibold">-{formatEgp(cart.summary.discountAmount, locale)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--color-text-muted)]">{tr("Estimated shipping", "الشحن التقديري")}</span>
                    <span className={`${money} font-semibold`}>{formatEgp(cart.summary.shippingFee, locale)}</span>
                  </div>
                  {cart.summary.taxAmount > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--color-text-muted)]">{tr("VAT", "ضريبة القيمة المضافة")}</span>
                      <span className={`${money} font-semibold`}>{formatEgp(cart.summary.taxAmount, locale)}</span>
                    </div>
                  )}
                  <div className="mt-3 flex items-baseline justify-between border-t border-[var(--color-border)] pt-3">
                    <span className="font-heading text-sm font-semibold tracking-[-0.01em]">
                      {tr("Grand Total", "الإجمالي النهائي")}
                    </span>
                    <span className="numeric text-lg font-semibold text-[var(--color-text-primary)]">
                      {formatEgp(cart.summary.grandTotal, locale)}
                    </span>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mt-4 rounded-[var(--radius-md)] border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] p-3 text-xs font-medium text-[var(--color-status-red)]"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!cart.summary.canCheckout || submitting}
                  className={`btn btn-primary mt-5 w-full py-3 text-sm ${focusRing}`}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {submitting
                    ? tr("Creating Wholesale Orders...", "جاري إنشاء طلبات الجملة...")
                    : tr("Confirm & Place Wholesale Order", "تأكيد وإرسال طلب الجملة")}
                </button>
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
