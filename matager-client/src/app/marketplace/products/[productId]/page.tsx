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
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <MarketplaceHeader />
        <div className="mx-auto max-w-7xl p-6">
          <div className="h-96 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  if (!product || !supplier) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <MarketplaceHeader />
        <div className="mx-auto max-w-3xl p-12 text-center">
          <h1 className="text-lg font-bold">{tr("Product not found", "المنتج غير موجود")}</h1>
          <Link href="/marketplace/products" className="mt-4 inline-block text-sm text-blue-600 hover:underline">
            {tr("Back to Wholesale Catalog", "العودة لكتالوج الجملة")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <MarketplaceHeader />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Image & Details */}
          <div className="space-y-6 lg:col-span-7">
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800">
                {product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-400">
                    <Package className="h-16 w-16" />
                  </div>
                )}
              </div>
              <div className="space-y-4 p-6">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono dark:bg-slate-800">
                    SKU: {activeVariant?.sku || product.sku}
                  </span>
                  {product.brand && <span>• {product.brand}</span>}
                  {product.originCountry && <span>• {tr("Origin:", "بلد المنشأ:")} {product.originCountry}</span>}
                </div>
                <h1 className="text-2xl font-extrabold">{isAr ? product.nameAr || product.name : product.name}</h1>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {isAr ? product.descriptionAr || product.description || product.shortDescriptionAr : product.description || product.shortDescription}
                </p>

                {product.specifications && Object.keys(product.specifications).length > 0 && (
                  <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                    <h2 className="mb-2 text-sm font-bold">{tr("Product Specifications", "مواصفات المنتج")}</h2>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {Object.entries(product.specifications).map(([k, v]) => (
                        <div key={k} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60">
                          <span className="font-semibold text-slate-500">{k}</span>
                          <span className="font-medium">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Verified Reviews */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 text-base font-bold">{tr("Verified Buyer Reviews", "تقييمات المشترين الموثقين")}</h2>
              {reviews.length === 0 ? (
                <p className="text-xs text-slate-500">{tr("No verified reviews yet for this product.", "لا توجد تقييمات موثقة بعد لهذا المنتج.")}</p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((r) => (
                    <div key={r.id} className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{r.buyerStoreName}</span>
                        <span className="inline-flex items-center gap-1 font-bold text-amber-500">
                          <Star className="h-3.5 w-3.5 fill-amber-500" /> {r.overallRating}/5
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600 dark:text-slate-300">{r.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Commercial Purchase Box & Supplier Card */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-500">{tr("Applied Wholesale Price", "سعر الجملة المطبق")}</div>
                  <div className="mt-1 text-3xl font-extrabold text-blue-600 dark:text-blue-400">
                    {formatEgp(computedUnitPrice, locale)}
                    <span className="ms-1 text-xs font-normal text-slate-500">/ {product.unit}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleFavorite}
                  className={`rounded-xl border p-2.5 ${saved ? "border-red-300 bg-red-50 text-red-600" : "border-slate-200 text-slate-500 dark:border-slate-700"}`}
                >
                  <Heart className={`h-4 w-4 ${saved ? "fill-red-600" : ""}`} />
                </button>
              </div>

              {/* Packaging & MOQ */}
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
                  <div className="text-[11px] text-slate-500">{tr("MOQ", "الحد الأدنى")}</div>
                  <div className="font-bold">{effectiveMoq} {product.unit}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
                  <div className="text-[11px] text-slate-500">{tr("Packaging", "التعبئة")}</div>
                  <div className="font-bold">{product.unitsPerPack || 1} {tr("pcs", "قطعة")}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800">
                  <div className="text-[11px] text-slate-500">{tr("Stock", "المتوفر")}</div>
                  <div className="font-bold text-emerald-600">{effectiveStock}</div>
                </div>
              </div>

              {/* Volume Pricing Ladder */}
              {effectiveTiers.length > 0 && (
                <div className="mt-5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold">
                    <Layers className="h-4 w-4 text-blue-600" />
                    {tr("Quantity-Based Wholesale Tiers", "شرائح أسعار الجملة حسب الكمية")}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {effectiveTiers.map((tier, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setQty(Math.max(effectiveMoq, tier.minQty))}
                        className={`rounded-xl border p-2.5 text-start text-xs transition ${
                          qty >= tier.minQty
                            ? "border-blue-500 bg-blue-50 dark:bg-blue-950/40"
                            : "border-slate-200 hover:border-blue-300 dark:border-slate-700"
                        }`}
                      >
                        <div className="text-[11px] text-slate-500">≥ {tier.minQty} {product.unit}</div>
                        <div className="font-extrabold text-blue-700 dark:text-blue-400">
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
                  <label className="mb-2 block text-xs font-bold">{tr("Select Variant", "اختر المتغير")}</label>
                  <div className="flex flex-wrap gap-2">
                    {product.variants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setSelectedVariantId(v.id);
                          setQty(Math.max(1, v.moq));
                        }}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          selectedVariantId === v.id
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {isAr ? v.nameAr || v.name : v.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quantity Input & Line Total */}
              <div className="mt-5 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-xs font-bold">
                    {tr(`Order Quantity (${product.unit})`, `الكمية المطلوبة (${product.unit})`)}
                  </label>
                  <input
                    type="number"
                    min={effectiveMoq}
                    step={product.stepMultiple || 1}
                    max={effectiveStock}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                    className="w-28 rounded-xl border border-slate-200 px-3 py-2 text-center text-sm font-bold dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800">
                  <span className="font-semibold">{tr("Estimated Line Subtotal", "الإجمالي الفرعي المتوقع")}</span>
                  <span className="text-lg font-extrabold text-blue-700 dark:text-blue-400">
                    {formatEgp(computedUnitPrice * qty, locale)}
                  </span>
                </div>

                {feedback && (
                  <div
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                      feedback.type === "ok"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                    }`}
                  >
                    {feedback.type === "ok" && <CheckCircle2 className="h-4 w-4" />}
                    <span>{feedback.text}</span>
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={adding || effectiveStock <= 0}
                    onClick={handleAddToCart}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-xs font-bold text-white shadow hover:bg-blue-700 disabled:opacity-50"
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {adding ? tr("Adding...", "جاري الإضافة...") : tr("Add to Wholesale Cart", "أضف لسلة الجملة")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        `/marketplace/rfq?productName=${encodeURIComponent(product.name)}&supplierId=${encodeURIComponent(supplier.id)}&category=${encodeURIComponent(product.category)}`,
                      )
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-3 text-xs font-bold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <ClipboardList className="h-4 w-4" />
                    {tr("Request Custom Quote", "اطلب عرض سعر خاص")}
                  </button>
                </div>
              </div>
            </div>

            {/* Supplier Trust Card */}
            <Link
              href={`/marketplace/suppliers/${supplier.id}`}
              className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold">
                      <span>{isAr ? supplier.nameAr : supplier.name}</span>
                      {supplier.verified && <BadgeCheck className="h-4 w-4 text-emerald-500" />}
                    </div>
                    <div className="text-xs text-slate-500">{supplier.city || supplier.governorate}</div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-blue-600">{tr("View Profile", "ملف المورد")}</span>
              </div>
              {supplier.trustMetrics && (
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-[11px] dark:border-slate-800">
                  <div>
                    <div className="font-bold">{supplier.trustMetrics.completedOrders}</div>
                    <div className="text-slate-500">{tr("Completed", "طلب مكتمل")}</div>
                  </div>
                  <div>
                    <div className="font-bold">
                      {supplier.trustMetrics.fulfillmentRate !== null ? `${supplier.trustMetrics.fulfillmentRate}%` : "—"}
                    </div>
                    <div className="text-slate-500">{tr("Fulfillment", "الالتزام")}</div>
                  </div>
                  <div>
                    <div className="font-bold">
                      {supplier.trustMetrics.ratingAverage !== null ? `${supplier.trustMetrics.ratingAverage}/5` : "—"}
                    </div>
                    <div className="text-slate-500">{tr("Rating", "التقييم")}</div>
                  </div>
                </div>
              )}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
