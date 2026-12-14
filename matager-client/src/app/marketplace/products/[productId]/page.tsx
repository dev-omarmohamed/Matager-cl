"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  ClipboardList,
  Heart,
  Layers,
  Package,
  ShoppingCart,
  Star,
} from "lucide-react";
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  formatEgp,
  marketplaceApi,
  MarketplaceProduct,
  SupplierSummary,
  WholesaleOfferDto,
} from "@/lib/marketplace-api";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

const monoLabel =
  "font-mono text-[9.5px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]";

export default function MarketplaceProductDetailPage() {
  const params = useParams<{ productId: string }>();
  const router = useRouter();
  const { activeStoreId, isAuthenticated } = useAuth();
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [product, setProduct] = useState<MarketplaceProduct | null>(null);
  const [supplier, setSupplier] = useState<SupplierSummary | null>(null);
  const [offers, setOffers] = useState<WholesaleOfferDto[]>([]);
  const [reviews, setReviews] = useState<
    Array<{ id: string; buyerStoreName: string; overallRating: number; comment: string; createdAt?: string }>
  >([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!params?.productId) return;
    let active = true;
    setLoading(true);
    marketplaceApi
      .getProductDetail(params.productId)
      .then((res) => {
        if (!active) return;
        setProduct(res.product);
        setSupplier(res.supplier);
        setOffers(res.activeOffers || []);
        setReviews(res.reviews || []);
        setQty(Math.max(1, Number(res.product.moq || 1)));
      })
      .catch(() => {
        if (active) setProduct(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params?.productId]);

  const activeVariant = useMemo(() => {
    if (!product?.variants?.length || !selectedVariantId) return null;
    return product.variants.find((v) => v.id === selectedVariantId) || null;
  }, [product, selectedVariantId]);

  const effectiveMoq = activeVariant ? activeVariant.moq : product?.moq || 1;
  const effectiveStock = activeVariant ? activeVariant.stock : product?.stock || 0;
  const effectiveBasePrice = activeVariant ? activeVariant.basePrice : product?.basePrice || 0;
  const effectiveTiers = (activeVariant?.tiers?.length ? activeVariant.tiers : product?.tiers) || [];

  const computedUnitPrice = useMemo(() => {
    let price = effectiveBasePrice;
    const sorted = [...effectiveTiers].sort((a, b) => a.minQty - b.minQty);
    for (const t of sorted) {
      if (qty >= t.minQty) price = t.price;
    }
    const activeOffer = offers[0];
    if (activeOffer?.promoPrice && qty >= (activeOffer.moq || effectiveMoq) && activeOffer.promoPrice < price) {
      price = activeOffer.promoPrice;
    }
    return price;
  }, [effectiveBasePrice, effectiveTiers, qty, offers, effectiveMoq]);

  const handleAddToCart = async () => {
    if (!product) return;
    if (!isAuthenticated || !activeStoreId) {
      setFeedback({
        type: "err",
        text: tr("Please sign in with your merchant store account to order wholesale.", "يرجى تسجيل الدخول بحساب متجرك للطلب من سوق الجملة."),
      });
      return;
    }
    setAdding(true);
    setFeedback(null);
    try {
      await marketplaceApi.upsertCartItem({
        storeId: activeStoreId,
        productId: product.id,
        variantId: selectedVariantId || undefined,
        quantity: qty,
        offerId: offers[0]?.id,
      });
      setFeedback({
        type: "ok",
        text: tr("Added to your wholesale cart!", "تمت الإضافة إلى سلة الجملة بنجاح!"),
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : tr("Failed to add to cart", "تعذر الإضافة للسلة"),
      });
    } finally {
      setAdding(false);
    }
  };

  const handleToggleFavorite = async () => {
    if (!product || !activeStoreId) return;
    const res = await marketplaceApi.toggleFavorite({
      storeId: activeStoreId,
      targetType: "PRODUCT",
      targetId: product.id,
    });
    setSaved(res.saved);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)]">
        <MarketplaceHeader />
        <div className="mx-auto max-w-[1280px] p-6">
          <div
            aria-busy="true"
            className="h-96 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-active)]"
          />
        </div>
      </div>
    );
  }

  if (!product || !supplier) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)]">
        <MarketplaceHeader />
        <div className="mx-auto max-w-3xl p-12 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)]">
            <Package className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-heading text-lg font-semibold tracking-[-0.01em]">
            {tr("Product not found", "المنتج غير موجود")}
          </h1>
          <Link href="/marketplace/products" className={`btn btn-secondary mt-4 inline-flex ${focusRing}`}>
            {tr("Back to Wholesale Catalog", "العودة لكتالوج الجملة")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <MarketplaceHeader />

      <main className="mx-auto max-w-[1280px] space-y-6 px-4 pb-16 pt-8 sm:px-6">
        <nav className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
          <Link href="/marketplace/products" className={`transition-colors hover:text-[var(--color-primary-light)] ${focusRing}`}>
            {tr("Wholesale Catalog", "كتالوج الجملة")}
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href={`/marketplace/suppliers/${supplier.id}`}
            className={`transition-colors hover:text-[var(--color-primary-light)] ${focusRing}`}
          >
            {isAr ? supplier.nameAr : supplier.name}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="truncate text-[var(--color-text-secondary)]">
            {isAr ? product.nameAr || product.name : product.name}
          </span>
        </nav>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Image & Details */}
          <div className="space-y-6 lg:col-span-7">
            <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
              <div className="aspect-[16/10] overflow-hidden border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]">
                {product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={product.imageUrl}
                    alt={isAr ? product.nameAr || product.name : product.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--color-text-muted)]">
                    <Package className="h-14 w-14" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="space-y-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-text-muted)]">
                  <span className="rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2 py-0.5 font-mono text-[10px] tracking-[0.04em]">
                    SKU {activeVariant?.sku || product.sku}
                  </span>
                  {product.brand && <span>{product.brand}</span>}
                  {product.originCountry && (
                    <span>
                      {tr("Origin:", "بلد المنشأ:")} {product.originCountry}
                    </span>
                  )}
                </div>
                <h1 className="font-heading text-[24px] font-bold leading-[1.15] tracking-[-0.03em] sm:text-[30px]">
                  {isAr ? product.nameAr || product.name : product.name}
                </h1>
                <p className="text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
                  {isAr
                    ? product.descriptionAr || product.description || product.shortDescriptionAr
                    : product.description || product.shortDescription}
                </p>

                {product.specifications && Object.keys(product.specifications).length > 0 && (
                  <div className="border-t border-[var(--color-border-subtle)] pt-4">
                    <h2 className="mb-2.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
                      {tr("Product Specifications", "مواصفات المنتج")}
                    </h2>
                    <dl className="grid gap-2 sm:grid-cols-2">
                      {Object.entries(product.specifications).map(([k, v]) => (
                        <div
                          key={k}
                          className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3 py-2 text-xs"
                        >
                          <dt className="text-[var(--color-text-muted)]">{k}</dt>
                          <dd className="font-medium text-[var(--color-text-primary)]">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            </div>

            {/* Verified Reviews */}
            <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
              <div className="mb-4 flex items-baseline justify-between border-b border-[var(--color-border-subtle)] pb-3">
                <h2 className="font-heading text-base font-semibold tracking-[-0.01em]">
                  {tr("Verified Buyer Reviews", "تقييمات المشترين الموثقين")}
                </h2>
                <span className="numeric text-xs text-[var(--color-text-muted)]">{reviews.length}</span>
              </div>
              {reviews.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">
                  {tr("No verified reviews yet for this product.", "لا توجد تقييمات موثقة بعد لهذا المنتج.")}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {reviews.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--color-text-primary)]">{r.buyerStoreName}</span>
                        <span className="inline-flex items-center gap-1 numeric font-semibold text-[var(--color-status-amber)]">
                          <Star className="h-3.5 w-3.5 fill-[var(--color-status-amber)]" aria-hidden="true" />
                          {r.overallRating}/5
                        </span>
                      </div>
                      <p className="mt-1.5 leading-relaxed text-[var(--color-text-secondary)]">{r.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Commercial Purchase Box & Supplier Card */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className={monoLabel}>{tr("Applied Wholesale Price", "سعر الجملة المطبق")}</div>
                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <span className="numeric text-[30px] font-semibold leading-none text-[var(--color-primary-light)]">
                      {formatEgp(computedUnitPrice, locale)}
                    </span>
                    <span className="text-xs text-[var(--color-text-muted)]">/ {product.unit}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleFavorite}
                  aria-pressed={saved}
                  aria-label={tr("Save product", "حفظ المنتج")}
                  className={`rounded-[var(--radius-sm)] border p-2.5 transition-colors duration-150 ${
                    saved
                      ? "border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"
                      : "border-[var(--color-border)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
                  } ${focusRing}`}
                >
                  <Heart className={`h-4 w-4 ${saved ? "fill-[var(--color-status-red)]" : ""}`} aria-hidden="true" />
                </button>
              </div>

              {/* Packaging & MOQ */}
              <dl className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-border)] text-center">
                {[
                  { label: tr("MOQ", "الحد الأدنى"), value: `${effectiveMoq} ${product.unit}`, tone: "" },
                  { label: tr("Packaging", "التعبئة"), value: `${product.unitsPerPack || 1} ${tr("pcs", "قطعة")}`, tone: "" },
                  {
                    label: tr("Stock", "المتوفر"),
                    value: String(effectiveStock),
                    tone: effectiveStock > 0 ? "text-[var(--color-status-green)]" : "text-[var(--color-status-red)]",
                  },
                ].map((m) => (
                  <div key={m.label} className="bg-[var(--color-surface)] px-2 py-2.5">
                    <dt className="text-[10px] text-[var(--color-text-muted)]">{m.label}</dt>
                    <dd className={`numeric mt-0.5 text-xs font-semibold text-[var(--color-text-primary)] ${m.tone}`}>
                      {m.value}
                    </dd>
                  </div>
                ))}
              </dl>

              {/* Volume Pricing Ladder */}
              {effectiveTiers.length > 0 && (
                <div className="mt-5">
                  <div className={`mb-2 flex items-center gap-1.5 ${monoLabel}`}>
                    <Layers className="h-3.5 w-3.5 text-[var(--color-primary-light)]" aria-hidden="true" />
                    {tr("Quantity-Based Wholesale Tiers", "شرائح أسعار الجملة حسب الكمية")}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {effectiveTiers.map((tier, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setQty(Math.max(effectiveMoq, tier.minQty))}
                        aria-pressed={qty >= tier.minQty}
                        className={`rounded-[var(--radius-sm)] border p-2.5 text-start text-xs transition-[border-color,background-color] duration-150 ${
                          qty >= tier.minQty
                            ? "border-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] bg-[var(--color-status-blue-bg)]"
                            : "border-[var(--color-border)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)]"
                        } ${focusRing}`}
                      >
                        <div className="numeric text-[10.5px] text-[var(--color-text-muted)]">
                          ≥ {tier.minQty} {product.unit}
                        </div>
                        <div className="numeric mt-0.5 font-semibold text-[var(--color-primary-light)]">
                          {formatEgp(tier.price, locale)}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Variants */}
              {product.variants && product.variants.length > 0 && (
                <div className="mt-5">
                  <div className={`mb-2 ${monoLabel}`}>{tr("Select Variant", "اختر المتغير")}</div>
                  <div className="flex flex-wrap gap-2">
                    {product.variants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setSelectedVariantId(v.id);
                          setQty(Math.max(1, v.moq));
                        }}
                        aria-pressed={selectedVariantId === v.id}
                        className={`rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                          selectedVariantId === v.id
                            ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                            : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-primary)]"
                        } ${focusRing}`}
                      >
                        {isAr ? v.nameAr || v.name : v.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quantity Input & Line Total */}
              <div className="mt-5 space-y-3 border-t border-[var(--color-border-subtle)] pt-4">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="mp-qty" className="text-xs font-semibold text-[var(--color-text-secondary)]">
                    {tr(`Order Quantity (${product.unit})`, `الكمية المطلوبة (${product.unit})`)}
                  </label>
                  <input
                    id="mp-qty"
                    type="number"
                    min={effectiveMoq}
                    step={product.stepMultiple || 1}
                    max={effectiveStock}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                    className="field numeric !w-28 text-center text-sm font-semibold"
                  />
                </div>
                <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3">
                  <span className="text-xs font-semibold text-[var(--color-text-secondary)]">
                    {tr("Estimated Line Subtotal", "الإجمالي الفرعي المتوقع")}
                  </span>
                  <span className="numeric text-lg font-semibold text-[var(--color-primary-light)]">
                    {formatEgp(computedUnitPrice * qty, locale)}
                  </span>
                </div>

                {feedback && (
                  <div
                    role="status"
                    className={`flex items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-xs font-medium ${
                      feedback.type === "ok"
                        ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                        : "border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"
                    }`}
                  >
                    {feedback.type === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />}
                    <span>{feedback.text}</span>
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={adding || effectiveStock <= 0}
                    onClick={handleAddToCart}
                    className={`btn btn-primary justify-center text-xs disabled:pointer-events-none disabled:opacity-50 ${focusRing}`}
                  >
                    <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                    {adding ? tr("Adding...", "جاري الإضافة...") : tr("Add to Wholesale Cart", "أضف لسلة الجملة")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        `/marketplace/rfq?productName=${encodeURIComponent(product.name)}&supplierId=${encodeURIComponent(supplier.id)}&category=${encodeURIComponent(product.category)}`,
                      )
                    }
                    className={`inline-flex items-center justify-center gap-2 rounded-[var(--radius-buttons)] border border-[var(--color-border)] px-4 py-2.5 text-xs font-semibold text-[var(--color-text-secondary)] transition-colors duration-150 hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
                  >
                    <ClipboardList className="h-4 w-4" aria-hidden="true" />
                    {tr("Request Custom Quote", "اطلب عرض سعر خاص")}
                  </button>
                </div>
              </div>
            </div>

            {/* Supplier Trust Card */}
            <Link
              href={`/marketplace/suppliers/${supplier.id}`}
              className={`group block rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 transition-[border-color,box-shadow] duration-200 hover:border-[var(--color-border-hover)] hover:shadow-[var(--shadow-xs)] ${focusRing}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-primary-light)_30%,transparent)] bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)]">
                    <Building2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      <span className="truncate">{isAr ? supplier.nameAr : supplier.name}</span>
                      {supplier.verified && (
                        <BadgeCheck
                          className="h-4 w-4 shrink-0 text-[var(--color-status-green)]"
                          aria-label={tr("Verified supplier", "مورد موثّق")}
                        />
                      )}
                    </div>
                    <div className="truncate text-[11px] text-[var(--color-text-muted)]">
                      {supplier.city || supplier.governorate}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-[var(--color-primary-light)] transition-colors group-hover:text-[var(--color-primary)]">
                  {tr("View Profile", "ملف المورد")}
                </span>
              </div>
              {supplier.trustMetrics && (
                <dl className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-border-subtle)] text-center text-[11px]">
                  <div className="bg-[var(--color-surface)] py-2.5">
                    <dd className="numeric font-semibold text-[var(--color-text-primary)]">
                      {supplier.trustMetrics.completedOrders}
                    </dd>
                    <dt className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">{tr("Completed", "طلب مكتمل")}</dt>
                  </div>
                  <div className="bg-[var(--color-surface)] py-2.5">
                    <dd className="numeric font-semibold text-[var(--color-text-primary)]">
                      {supplier.trustMetrics.fulfillmentRate !== null ? `${supplier.trustMetrics.fulfillmentRate}%` : "—"}
                    </dd>
                    <dt className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">{tr("Fulfillment", "الالتزام")}</dt>
                  </div>
                  <div className="bg-[var(--color-surface)] py-2.5">
                    <dd className="numeric font-semibold text-[var(--color-text-primary)]">
                      {supplier.trustMetrics.ratingAverage !== null ? `${supplier.trustMetrics.ratingAverage}/5` : "—"}
                    </dd>
                    <dt className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">{tr("Rating", "التقييم")}</dt>
                  </div>
                </dl>
              )}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
