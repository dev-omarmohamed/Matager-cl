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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <MarketplaceHeader />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold">
          <ShoppingCart className="h-6 w-6 text-blue-600" />
          {tr("Multi-Supplier Wholesale Cart & Checkout", "سلة الجملة متعددة الموردين وإتمام الطلب")}
        </h1>

        {!isAuthenticated || !activeStoreId ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-semibold">{tr("Sign in with your merchant store account to manage your wholesale cart.", "سجل الدخول بحساب متجرك لإدارة سلة الجملة.")}</p>
            <Link href="/dashboard" className="mt-4 inline-block rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white">
              {tr("Go to Merchant Dashboard", "الانتقال للوحة التاجر")}
            </Link>
          </div>
        ) : loading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        ) : !cart || cart.groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              {tr("Your wholesale cart is empty.", "سلة الجملة فارغة حالياً.")}
            </p>
            <Link href="/marketplace/products" className="mt-4 inline-block rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white">
              {tr("Browse Wholesale Products", "تصفح منتجات الجملة")}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="grid gap-6 lg:grid-cols-12">
            {/* Supplier-Grouped Items */}
            <div className="space-y-4 lg:col-span-7">
              {cart.groups.map((group) => (
                <div key={group.supplier.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-blue-600" />
                      <span className="text-sm font-bold">{isAr ? group.supplier.nameAr : group.supplier.name}</span>
                      {group.supplier.verified && <BadgeCheck className="h-4 w-4 text-emerald-500" />}
                    </div>
                    <span className="text-xs text-slate-500">
                      {tr("Suborder Subtotal:", "إجمالي المورد:")} <strong>{formatEgp(group.subtotal, locale)}</strong>
                    </span>
                  </div>

                  {group.issues.length > 0 && (
                    <div className="mb-3 space-y-1 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      {group.issues.map((iss, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>{iss}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-3">
                    {group.items.map((item) => (
                      <div key={item.itemKey} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold">{isAr ? item.nameAr : item.name}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            SKU: {item.sku} • {formatEgp(item.appliedUnitPrice, locale)} / {item.unit} ({item.pricingSource})
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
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
                            className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-center text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                          />
                          <div className="w-24 text-end text-xs font-extrabold text-blue-600">
                            {formatEgp(item.lineSubtotal, locale)}
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const updated = await marketplaceApi.removeCartItem(activeStoreId, item.itemKey);
                              setCart(updated);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                    <span>{tr("Shipping:", "الشحن:")} {formatEgp(group.shippingFee, locale)} ({group.etaDays})</span>
                    <span>{tr("Supplier Total:", "إجمالي الطلب الفرعي:")} <strong className="text-slate-900 dark:text-white">{formatEgp(group.totalAmount, locale)}</strong></span>
                  </div>
                </div>
              ))}
            </div>

            {/* Delivery, Payment & Order Summary */}
            <div className="space-y-4 lg:col-span-5">
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <Truck className="h-4 w-4 text-blue-600" />
                  {tr("Delivery Model & Egyptian Address", "طريقة التوصيل وعنوان الاستلام")}
                </h2>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    { id: "SUPPLIER_DELIVERY", label: tr("Supplier Delivery", "توصيل المورد") },
                    { id: "BUYER_PICKUP", label: tr("Warehouse Pickup", "استلام من المخزن") },
                    { id: "NEGOTIATED", label: tr("Negotiated", "شحن بالاتفاق") },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setDeliveryModel(m.id)}
                      className={`rounded-xl border px-2 py-2 font-semibold ${
                        deliveryModel === m.id
                          ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                          : "border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 text-xs sm:grid-cols-2">
                  <input
                    required
                    placeholder={tr("Recipient Name", "اسم المستلم")}
                    value={address.recipientName}
                    onChange={(e) => setAddress({ ...address, recipientName: e.target.value })}
                    className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    required
                    placeholder={tr("Egyptian Phone (01...)", "رقم الهاتف المصري")}
                    value={address.phone}
                    onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                    className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950"
                  />
                  <select
                    value={address.governorate}
                    onChange={(e) => setAddress({ ...address, governorate: e.target.value })}
                    className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950"
                  >
                    {governorates.map((g) => (
                      <option key={g.id} value={g.name}>
                        {isAr ? g.nameAr : g.name}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    placeholder={tr("City / Area", "المدينة / المنطقة")}
                    value={address.city}
                    onChange={(e) => setAddress({ ...address, city: e.target.value })}
                    className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    required
                    placeholder={tr("Detailed Warehouse / Store Address", "العنوان التفصيلي للمخزن أو المحل")}
                    value={address.addressLine}
                    onChange={(e) => setAddress({ ...address, addressLine: e.target.value })}
                    className="rounded-xl border border-slate-200 p-2.5 sm:col-span-2 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>

                <h2 className="flex items-center gap-2 pt-2 text-sm font-bold">
                  <CreditCard className="h-4 w-4 text-blue-600" />
                  {tr("Payment Method", "طريقة الدفع")}
                </h2>
                <div className="grid gap-2 text-xs">
                  {cart.summary.enabledPaymentMethods.map((pm) => {
                    const disabled = pm === "KASHIER" && !cart.summary.kashierConfigured;
                    return (
                      <label
                        key={pm}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 ${
                          paymentMethod === pm
                            ? "border-blue-600 bg-blue-50 dark:bg-blue-950/40"
                            : "border-slate-200 dark:border-slate-700"
                        } ${disabled ? "opacity-50" : ""}`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value={pm}
                            disabled={disabled}
                            checked={paymentMethod === pm}
                            onChange={(e) => setPaymentMethod(e.target.value)}
                          />
                          <span className="font-semibold">
                            {pm === "KASHIER"
                              ? tr("Kashier Online Payment (Card / Wallet)", "الدفع الإلكتروني عبر كاشير (بطاقة / محفظة)")
                              : pm === "BANK_TRANSFER"
                                ? tr("Bank Transfer / InstaPay", "تحويل بنكي / إنستا باي")
                                : tr("Cash on Delivery (COD)", "الدفع عند الاستلام")}
                          </span>
                        </div>
                        {disabled && (
                          <span className="text-[10px] text-amber-600">
                            {tr("Awaiting credentials", "بانتظار التفعيل")}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>

                {/* Totals */}
                <div className="space-y-2 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tr("Suppliers in Checkout", "عدد الموردين")}</span>
                    <span className="font-semibold">{cart.summary.supplierCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tr("Products Subtotal", "إجمالي المنتجات")}</span>
                    <span className="font-semibold">{formatEgp(cart.summary.subtotal, locale)}</span>
                  </div>
                  {cart.summary.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>{tr("Volume / Offer Savings", "توفير الشرائح والعروض")}</span>
                      <span className="font-bold">-{formatEgp(cart.summary.discountAmount, locale)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">{tr("Estimated Shipping", "الشحن التقديري")}</span>
                    <span className="font-semibold">{formatEgp(cart.summary.shippingFee, locale)}</span>
                  </div>
                  {cart.summary.taxAmount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">{tr("VAT", "ضريبة القيمة المضافة")}</span>
                      <span className="font-semibold">{formatEgp(cart.summary.taxAmount, locale)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold dark:border-slate-700">
                    <span>{tr("Grand Total", "الإجمالي النهائي")}</span>
                    <span className="text-blue-600">{formatEgp(cart.summary.grandTotal, locale)}</span>
                  </div>
                </div>

                {error && (
                  <div className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!cart.summary.canCheckout || submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow hover:bg-blue-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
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
