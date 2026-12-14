"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Banknote,
  CreditCard,
  Wallet,
  Building2,
  Smartphone,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  Package,
  Truck,
  Store,
  AlertTriangle,
} from "lucide-react";
import { validateStorefrontCheckout } from "@/lib/validation";
import {
  EGYPT_GOVERNORATES,
  formatStorefrontPrice,
  getStorefrontDict,
} from "@/lib/storefront-i18n";
import {
  fetchCheckoutQuote,
  getStorefrontVatRate,
  submitStorefrontOrder,
} from "./storefront-service";
import type {
  StorefrontCheckoutQuote,
  StorefrontOrder,
  StorefrontStore,
  UniversalCart,
} from "./types";

interface StorefrontCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  isAr: boolean;
  store: StorefrontStore;
  storeSlug?: string;
  cart: UniversalCart;
  promoCode: string;
  promoDiscount: number;
  onOrderComplete: (order: StorefrontOrder) => void;
  onOpenOrders: () => void;
}

type PaymentMethodId = "Cash on Delivery" | "Card" | "Mobile Wallet" | "InstaPay" | "Bank Transfer";

export function StorefrontCheckoutModal({
  isOpen,
  onClose,
  isDark,
  isAr,
  store,
  storeSlug,
  cart,
  promoCode,
  promoDiscount,
  onOrderComplete,
  onOpenOrders,
}: StorefrontCheckoutModalProps) {
  const dict = getStorefrontDict(isAr ? "ar" : "en");
  const locale = isAr ? "ar" : "en";

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [governorate, setGovernorate] = useState("Cairo");
  const [city, setCity] = useState("New Cairo");
  const [district, setDistrict] = useState("");
  const [street, setStreet] = useState("");
  const [building, setBuilding] = useState("");
  const [floor, setFloor] = useState("");
  const [apartment, setApartment] = useState("");
  const [landmark, setLandmark] = useState("");
  const [instructions, setInstructions] = useState("");
  const [deliveryZoneId, setDeliveryZoneId] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>("Cash on Delivery");
  const [manualTransferReference, setManualTransferReference] = useState("");
  const [quote, setQuote] = useState<StorefrontCheckoutQuote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<StorefrontOrder | null>(null);

  // Scope checkout STRICTLY to the active store's items (prevents cross-store item submission)
  const storeItems = useMemo(() => {
    const grp = cart[store.id];
    if (grp && grp.items.length > 0) return grp.items;
    return Object.values(cart).flatMap((g) => g.items);
  }, [cart, store.id]);

  const totalItems = storeItems.reduce((sum, i) => sum + i.qty, 0);
  const localSubtotal = storeItems.reduce((sum, i) => sum + i.price * i.qty, 0);

  const selectedGovObj = useMemo(
    () => EGYPT_GOVERNORATES.find((g) => g.en === governorate) || EGYPT_GOVERNORATES[0],
    [governorate],
  );

  // Escape-key close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isOpen && e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  // Fetch live server-authoritative checkout quote whenever items, governorate, zone, deliveryMethod, paymentMethod, or promo changes
  useEffect(() => {
    if (!isOpen || !store.id || storeItems.length === 0) return;
    let alive = true;
    setLoadingQuote(true);
    fetchCheckoutQuote(store.id, {
      items: storeItems.map((it) => ({
        productId: it.id,
        variantId: it.variantId,
        size: it.size,
        color: it.color,
        quantity: it.qty,
        clientUnitPrice: it.price,
      })),
      promoCode: promoCode || undefined,
      deliveryMethod,
      deliveryZoneId: deliveryZoneId || undefined,
      governorate,
      paymentMethod,
    })
      .then((q) => {
        if (!alive) return;
        setQuote(q);
        if (q?.shipping?.availablePaymentMethods) {
          const current = q.shipping.availablePaymentMethods.find((m) => m.id === paymentMethod);
          if (current && !current.enabled) {
            const firstEnabled = q.shipping.availablePaymentMethods.find((m) => m.enabled);
            if (firstEnabled) setPaymentMethod(firstEnabled.id);
          }
        }
      })
      .finally(() => {
        if (alive) setLoadingQuote(false);
      });
    return () => {
      alive = false;
    };
  }, [isOpen, store.id, storeItems, promoCode, deliveryMethod, deliveryZoneId, governorate, paymentMethod]);

  if (!isOpen) return null;

  const subtotal = quote?.subtotal ?? localSubtotal;
  const effectiveDiscount = quote?.discountAmount ?? Math.min(subtotal, promoDiscount);
  const shippingFee = quote?.shippingFee ?? 0;
  const codFee = quote?.codFee ?? 0;
  const vatAmount =
    quote?.taxAmount ??
    Math.round(Math.max(0, subtotal - effectiveDiscount) * getStorefrontVatRate(store.currency, store.taxRate));
  const grandTotal =
    quote?.totalAmount ?? Math.max(0, subtotal - effectiveDiscount) + vatAmount + shippingFee + codFee;

  const paymentOptions = (
    quote?.shipping?.availablePaymentMethods || [
      { id: "Cash on Delivery" as const, enabled: store.fulfillmentConfig?.onlinePayments?.cod !== false },
      { id: "Card" as const, enabled: store.fulfillmentConfig?.onlinePayments?.kashier !== false },
      { id: "Mobile Wallet" as const, enabled: store.fulfillmentConfig?.onlinePayments?.wallet !== false },
      { id: "InstaPay" as const, enabled: Boolean(store.fulfillmentConfig?.onlinePayments?.instapay) },
      { id: "Bank Transfer" as const, enabled: Boolean(store.fulfillmentConfig?.onlinePayments?.bankTransfer) },
    ]
  ).filter((m) => m.enabled);

  const isManualTransfer = paymentMethod === "InstaPay" || paymentMethod === "Bank Transfer";
  const selectedPaymentMeta = paymentOptions.find((m) => m.id === paymentMethod);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || totalItems === 0) return;

    const composedAddress =
      deliveryMethod === "PICKUP"
        ? `Store Pickup · ${store.name}`
        : [
            street.trim(),
            building.trim() ? `Bldg ${building.trim()}` : "",
            floor.trim() ? `Fl ${floor.trim()}` : "",
            apartment.trim() ? `Apt ${apartment.trim()}` : "",
            district.trim(),
            city.trim(),
            governorate,
            landmark.trim() ? `(${landmark.trim()})` : "",
          ]
            .filter(Boolean)
            .join(", ");

    const validation = validateStorefrontCheckout(
      {
        customerName,
        customerPhone,
        customerEmail: customerEmail.trim() || undefined,
        shippingAddress: composedAddress,
        itemsCount: totalItems,
      },
      locale,
    );
    if (!validation.valid) {
      const firstErr = Object.values(validation.errors).find(Boolean);
      setErrorMsg(firstErr || (isAr ? "يرجى استكمال بيانات التوصيل" : "Please complete delivery details."));
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await submitStorefrontOrder({
        storeKey: store.id,
        storeSlug,
        idempotencyKey,
        customerName,
        customerPhone,
        customerEmail: customerEmail.trim() || undefined,
        shippingAddress: composedAddress,
        shippingAddressDetails:
          deliveryMethod === "DELIVERY"
            ? {
                governorate,
                city: city.trim(),
                district: district.trim() || undefined,
                street: street.trim(),
                building: building.trim() || undefined,
                floor: floor.trim() || undefined,
                apartment: apartment.trim() || undefined,
                landmark: landmark.trim() || undefined,
                instructions: instructions.trim() || undefined,
              }
            : undefined,
        deliveryMethod,
        deliveryZoneId: deliveryZoneId || quote?.shipping?.zoneId || undefined,
        paymentMethod,
        promoCode: promoCode || undefined,
        manualTransferReference: isManualTransfer ? manualTransferReference.trim() || undefined : undefined,
        locale,
        items: storeItems.map((it) => ({
          productId: it.id,
          variantId: it.variantId,
          title: it.title,
          quantity: it.qty,
          unitPrice: it.price,
          size: it.size,
          color: it.color,
        })),
      });

      const orderRecord: StorefrontOrder = {
        id: result.orderId,
        orderNumber: result.orderNumber,
        date: new Date().toISOString(),
        status: "PENDING",
        paymentStatus: "PENDING",
        manualTransferStatus: result.manualTransferStatus,
        itemsCount: totalItems,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        shippingAddress: composedAddress,
        deliveryMethod,
        deliveryZoneName: result.deliveryZoneName,
        estimatedDelivery: result.estimatedDelivery,
        paymentMethod,
        subtotal: result.subtotal,
        discountAmount: result.discountAmount,
        shippingFee: result.shippingFee,
        codFee: result.codFee,
        taxAmount: result.taxAmount,
        totalAmount: result.totalAmount,
        currency: store.currency,
        storeId: store.id,
        storeName: store.name,
        guestAccessToken: result.guestAccessToken,
        items: storeItems.map((it) => ({
          id: it.id,
          title: it.title,
          qty: it.qty,
          price: it.price,
          size: it.size,
          color: it.color,
        })),
      };

      onOrderComplete(orderRecord);
      setIdempotencyKey(`chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl;
        return;
      }

      setConfirmedOrder(orderRecord);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isAr
            ? "تعذر إتمام الطلب. تم الاحتفاظ بسلتك لتجربة المحاولة مرة أخرى."
            : "Could not place your order. Your cart has been preserved so you can retry safely."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    "w-full h-10 px-3 rounded-[var(--radius-inputs)] text-xs bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--store-accent,var(--color-primary-light))]";

  const paymentMetaMap: Record<PaymentMethodId, { label: string; icon: React.ElementType }> = {
    "Cash on Delivery": { label: dict.checkout.cod, icon: Banknote },
    Card: { label: dict.checkout.card, icon: CreditCard },
    "Mobile Wallet": { label: dict.checkout.wallet, icon: Wallet },
    InstaPay: { label: dict.checkout.instapay, icon: Smartphone },
    "Bank Transfer": { label: dict.checkout.bankTransfer, icon: Building2 },
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dict.checkout.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
    >
      <div onClick={onClose} className="fixed inset-0 bg-[var(--color-overlay-wash)] backdrop-blur-sm" />
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="relative z-10 w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] p-5 sm:p-6 shadow-[var(--shadow-pop)]"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-heading text-base font-semibold">
              {confirmedOrder ? dict.checkout.confirmedTitle : dict.checkout.title}
            </h2>
            <p className="text-[11px] text-[var(--color-text-muted)]">{store.name}</p>
          </div>
          <button
            type="button"
            aria-label="Close checkout"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            className="p-2 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {confirmedOrder ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[var(--color-status-green-bg)] border border-[var(--color-status-green-border)] text-[var(--color-status-green)] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <p className="text-xs opacity-60">{dict.checkout.orderRef}</p>
              <p className="text-lg font-black text-[var(--store-accent,#2f5bff)]">{confirmedOrder.orderNumber}</p>
            </div>
            <p className="text-xs opacity-75 max-w-sm mx-auto">
              {formatStorefrontPrice(confirmedOrder.totalAmount, confirmedOrder.currency, locale)} ·{" "}
              {confirmedOrder.paymentMethod}
              {confirmedOrder.estimatedDelivery ? ` · ${confirmedOrder.estimatedDelivery}` : ""}
            </p>
            {confirmedOrder.manualTransferStatus === "PENDING_VERIFICATION" && (
              <p className="text-[11px] text-[var(--color-status-amber)] bg-[var(--color-status-amber-bg)] border border-[var(--color-status-amber-border)] rounded-xl p-3">
                {dict.checkout.manualTransferNotice}
              </p>
            )}
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onClose();
                  onOpenOrders();
                }}
                className="flex-1 h-10 rounded-xl bg-[var(--color-primary)] text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Package className="w-4 h-4" />
                {dict.checkout.trackOrder}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onClose();
                }}
                className={`flex-1 h-10 rounded-xl border text-xs font-bold ${
                  isDark ? "border-white/15 hover:bg-white/5" : "border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]"
                }`}
              >
                {dict.cart.continueShopping}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            {quote?.warnings && quote.warnings.length > 0 && (
              <div className="p-3 rounded-xl bg-[var(--color-status-amber-bg)] border border-[var(--color-status-amber-border)] text-[var(--color-status-amber)] text-xs space-y-1">
                {quote.warnings.map((w, idx) => (
                  <p key={idx} className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{w.message}</span>
                  </p>
                ))}
              </div>
            )}

            {/* Contact Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold opacity-70 mb-1">
                  {dict.checkout.fullName}
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={isAr ? "أحمد محمد" : "Ahmed Mohamed"}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold opacity-70 mb-1">
                  {dict.checkout.phone}
                </label>
                <input
                  type="tel"
                  required
                  dir="ltr"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0100 000 0000"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold opacity-70 mb-1">
                {dict.checkout.email}
              </label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="name@example.com"
                className={inputCls}
              />
            </div>

            {/* Delivery vs Pickup Toggle (if store enabled pickup) */}
            {store.fulfillmentConfig?.pickupEnabled && (
              <div className="grid grid-cols-2 gap-2">
                {(["DELIVERY", "PICKUP"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDeliveryMethod(mode)}
                    className={`h-10 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 ${
                      deliveryMethod === mode
                        ? "bg-[color-mix(in_srgb,var(--store-accent,#2f5bff)_15%,transparent)] border-[var(--store-accent,#2f5bff)] text-[var(--store-accent,#2f5bff)]"
                        : isDark
                          ? "border-white/10 bg-white/[0.03]"
                          : "border-[var(--color-border)] bg-[var(--color-canvas)]"
                    }`}
                  >
                    {mode === "DELIVERY" ? <Truck className="w-4 h-4" /> : <Store className="w-4 h-4" />}
                    <span>
                      {mode === "DELIVERY" ? dict.checkout.homeDelivery : dict.checkout.storePickup}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Structured Egyptian Address */}
            {deliveryMethod === "DELIVERY" && (
              <div className="space-y-3 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider opacity-60">
                  {dict.checkout.deliveryAddress}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold opacity-70 mb-1">
                      {dict.checkout.governorate}
                    </label>
                    <select
                      value={governorate}
                      onChange={(e) => {
                        const nextGov = e.target.value;
                        setGovernorate(nextGov);
                        const found = EGYPT_GOVERNORATES.find((g) => g.en === nextGov);
                        if (found?.cities[0]) setCity(found.cities[0].en);
                      }}
                      className={inputCls}
                    >
                      {EGYPT_GOVERNORATES.map((g) => (
                        <option key={g.id} value={g.en}>
                          {isAr ? g.ar : g.en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold opacity-70 mb-1">
                      {dict.checkout.city}
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className={inputCls}
                    >
                      {selectedGovObj.cities.map((c) => (
                        <option key={c.en} value={c.en}>
                          {isAr ? c.ar : c.en}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold opacity-70 mb-1">
                      {dict.checkout.street}
                    </label>
                    <input
                      type="text"
                      required
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      placeholder={isAr ? "شارع التسعين الشمالي" : "North 90th Street"}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold opacity-70 mb-1">
                      {dict.checkout.district}
                    </label>
                    <input
                      type="text"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder={isAr ? "التجمع الخامس" : "Fifth Settlement"}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={building}
                    onChange={(e) => setBuilding(e.target.value)}
                    placeholder={dict.checkout.building}
                    aria-label={dict.checkout.building}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    placeholder={dict.checkout.floor}
                    aria-label={dict.checkout.floor}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={apartment}
                    onChange={(e) => setApartment(e.target.value)}
                    placeholder={dict.checkout.apartment}
                    aria-label={dict.checkout.apartment}
                    className={inputCls}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder={dict.checkout.landmark}
                    aria-label={dict.checkout.landmark}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder={dict.checkout.instructions}
                    aria-label={dict.checkout.instructions}
                    className={inputCls}
                  />
                </div>

                {quote?.shipping?.deliveryZones && quote.shipping.deliveryZones.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-semibold opacity-70 mb-1">
                      {dict.checkout.deliveryZone}
                    </label>
                    <select
                      value={deliveryZoneId || quote.shipping.zoneId || ""}
                      onChange={(e) => setDeliveryZoneId(e.target.value)}
                      className={inputCls}
                    >
                      {quote.shipping.deliveryZones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {isAr && z.nameAr ? z.nameAr : z.name} ·{" "}
                          {formatStorefrontPrice(z.fee, store.currency, locale)} ({z.eta})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Merchant-Enabled Payment Methods */}
            <div className="space-y-2">
              <label className="block text-[11px] font-semibold opacity-70">
                {dict.checkout.paymentMethod}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {paymentOptions.map((m) => {
                  const meta = paymentMetaMap[m.id];
                  if (!meta) return null;
                  const Icon = meta.icon;
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`p-3 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-all ${
                        active
                          ? "bg-[color-mix(in_srgb,var(--store-accent,#2f5bff)_15%,transparent)] border-[var(--store-accent,#2f5bff)] text-[var(--store-accent,#2f5bff)]"
                          : isDark
                            ? "bg-white/[0.03] border-white/[0.08] opacity-80 hover:opacity-100"
                            : "bg-[var(--color-canvas)] border-[var(--color-border)] text-[var(--color-text-secondary)]"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[11px] font-bold">{meta.label}</span>
                    </button>
                  );
                })}
              </div>

              {isManualTransfer && (
                <div className="p-3 rounded-xl border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] space-y-2">
                  {selectedPaymentMeta?.instructions && (
                    <p className="text-xs font-bold text-[var(--color-status-amber)]">
                      {selectedPaymentMeta.instructions}
                    </p>
                  )}
                  <p className="text-[11px] opacity-80">{dict.checkout.manualTransferNotice}</p>
                  <input
                    type="text"
                    value={manualTransferReference}
                    onChange={(e) => setManualTransferReference(e.target.value)}
                    placeholder={dict.checkout.manualTransferRef}
                    className={inputCls}
                  />
                </div>
              )}
            </div>

            {/* Server-Validated Order Summary */}
            <div
              className={`rounded-2xl border p-4 space-y-1.5 text-xs ${
                isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-[var(--color-canvas)] border-[var(--color-border)]"
              }`}
            >
              {loadingQuote && (
                <p className="text-[11px] text-[var(--store-accent,#2f5bff)] flex items-center gap-1.5 pb-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>{dict.checkout.calculatingQuote}</span>
                </p>
              )}
              <div className="flex justify-between opacity-75">
                <span>
                  {dict.cart.subtotal} ({totalItems})
                </span>
                <span className="tabular-nums">
                  {formatStorefrontPrice(subtotal, store.currency, locale)}
                </span>
              </div>
              {effectiveDiscount > 0 && (
                <div className="flex justify-between text-[var(--color-status-green)] font-semibold">
                  <span>{dict.cart.discount}</span>
                  <span className="tabular-nums">
                    -{formatStorefrontPrice(effectiveDiscount, store.currency, locale)}
                  </span>
                </div>
              )}
              <div className="flex justify-between opacity-75">
                <span>
                  {dict.checkout.shippingFee}
                  {quote?.shipping?.eta ? ` (${quote.shipping.eta})` : ""}
                </span>
                <span className="tabular-nums font-semibold">
                  {shippingFee === 0
                    ? dict.checkout.free
                    : formatStorefrontPrice(shippingFee, store.currency, locale)}
                </span>
              </div>
              {codFee > 0 && (
                <div className="flex justify-between opacity-75">
                  <span>{dict.checkout.codFee}</span>
                  <span className="tabular-nums">
                    {formatStorefrontPrice(codFee, store.currency, locale)}
                  </span>
                </div>
              )}
              {vatAmount > 0 && (
                <div className="flex justify-between opacity-75">
                  <span>{dict.checkout.vat}</span>
                  <span className="tabular-nums">
                    {formatStorefrontPrice(vatAmount, store.currency, locale)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black pt-2 border-t border-white/10">
                <span>{dict.checkout.totalDue}</span>
                <span className="text-[var(--store-accent,#2f5bff)] tabular-nums">
                  {formatStorefrontPrice(grandTotal, store.currency, locale)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || totalItems === 0}
              className="w-full h-11 rounded-xl bg-[var(--color-primary)] hover:brightness-110 text-white text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? dict.checkout.placingOrder
                  : `${dict.checkout.placeOrder} · ${formatStorefrontPrice(grandTotal, store.currency, locale)}`}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
