"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Minus,
  Plus,
  ShoppingBag,
  Star,
  Truck,
  ShieldCheck,
  MessageSquare,
  Bell,
  QrCode,
  X,
} from "lucide-react";
import { BarcodeQrPreview } from "@/components/barcode/BarcodeQrPreview";
import { useTheme } from "@/theme/useTheme";
import { useDashboardLanguage } from "@/lib/i18n";
import { formatStorefrontPrice, getStorefrontDict } from "@/lib/storefront-i18n";
import {
  submitProductQuestion,
  submitProductReview,
  subscribeBackInStock,
} from "./storefront-service";
import { StorefrontAnnouncementBar, StorefrontFooter } from "./StorefrontThemeShell";
import type {
  ProductQuestionItem,
  ProductReviewItem,
  StorefrontProduct,
  StorefrontStore,
  UniversalCart,
} from "./types";

interface ProductDetailPageClientProps {
  store: StorefrontStore;
  storeSlug: string;
  product: StorefrontProduct;
  initialReviews: ProductReviewItem[];
  initialQuestions: ProductQuestionItem[];
  relatedProducts: StorefrontProduct[];
}

const CART_STORAGE_KEY = "matager_universal_cart";

export function ProductDetailPageClient({
  store,
  storeSlug,
  product,
  initialReviews,
  initialQuestions,
  relatedProducts,
}: ProductDetailPageClientProps) {
  const { theme } = useTheme();
  const isDark = theme !== "light";
  const { locale } = useDashboardLanguage();
  const isAr = locale === "ar";
  const dict = getStorefrontDict(isAr ? "ar" : "en");

  const [selectedColor, setSelectedColor] = useState(product.colors?.[0]?.name || "");
  const [selectedSize, setSelectedSize] = useState(product.sizes?.[0] || "");
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [addedToast, setAddedToast] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // Reviews & Q&A state
  const [reviews, setReviews] = useState<ProductReviewItem[]>(initialReviews || []);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewAuthor, setReviewAuthor] = useState("");
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewBody, setReviewBody] = useState("");
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);

  const [questions, setQuestions] = useState<ProductQuestionItem[]>(initialQuestions || []);
  const [questionAuthor, setQuestionAuthor] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [questionMsg, setQuestionMsg] = useState<string | null>(null);

  const [alertContact, setAlertContact] = useState("");
  const [alertSent, setAlertSent] = useState(false);

  const activeVariant = useMemo(() => {
    if (!product.variants?.length) return null;
    return (
      product.variants.find((v) => {
        const sMatch =
          !selectedSize ||
          String(v.size || v.attribute || "").toLowerCase() === selectedSize.toLowerCase();
        const cMatch =
          !selectedColor || String(v.color || "").toLowerCase() === selectedColor.toLowerCase();
        return sMatch && cMatch;
      }) || null
    );
  }, [product.variants, selectedSize, selectedColor]);

  const gallery = useMemo(() => {
    const imgs: string[] = [];
    if (activeVariant?.mainImage) imgs.push(activeVariant.mainImage);
    if (activeVariant?.imageUrl) imgs.push(activeVariant.imageUrl);
    if (product.gallery?.length) imgs.push(...product.gallery);
    return Array.from(new Set(imgs.filter(Boolean)));
  }, [activeVariant, product.gallery]);

  const effectiveStock =
    activeVariant && activeVariant.stockQty !== undefined
      ? Math.min(product.stock, Math.max(0, Number(activeVariant.stockQty)))
      : product.stock;
  const isOutOfStock = effectiveStock <= 0;

  const effectivePrice =
    activeVariant && activeVariant.price !== undefined && activeVariant.price !== ""
      ? product.discountPercent && product.discountPercent > 0
        ? Math.round(Number(activeVariant.price) * (1 - product.discountPercent / 100))
        : Number(activeVariant.price)
      : product.price;

  const displayTitle = isAr && product.nameAr ? product.nameAr : product.title;
  const accent = store.storefrontConfig?.brandColor || "var(--color-primary)";

  const handleAddToCart = () => {
    if (isOutOfStock || product.hidePrice || product.askForPrice) return;
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      const cart: UniversalCart = raw ? JSON.parse(raw) : {};
      if (!cart[store.id]) {
        cart[store.id] = { name: store.name, currency: store.currency, items: [], subtotal: 0 };
      }
      const sku = `${product.id}_${activeVariant?.id || ""}_${selectedSize}_${selectedColor}`;
      const items = [...cart[store.id].items];
      const idx = items.findIndex((i) => i.sku === sku);
      if (idx >= 0) {
        items[idx] = { ...items[idx], qty: Math.min(effectiveStock, items[idx].qty + quantity) };
      } else {
        items.push({
          id: product.id,
          sku,
          variantId: activeVariant?.id,
          title: product.title,
          nameAr: product.nameAr,
          price: effectivePrice,
          image: gallery[0] || product.image,
          qty: quantity,
          maxStock: effectiveStock,
          size: selectedSize || undefined,
          color: selectedColor || undefined,
          currency: product.currency,
        });
      }
      cart[store.id] = {
        ...cart[store.id],
        items,
        subtotal: items.reduce((s, it) => s + it.price * it.qty, 0),
      };
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
      setAddedToast(true);
      setTimeout(() => setAddedToast(false), 2500);
    } catch {}
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBody.trim()) return;
    try {
      const created = await submitProductReview(store.id, product.id, {
        rating: reviewRating,
        authorName: reviewAuthor.trim() || undefined,
        title: reviewTitle.trim() || undefined,
        body: reviewBody.trim(),
      });
      if ((created as any)?.status === "APPROVED") {
        setReviews((prev) => [created, ...prev]);
      }
      setReviewTitle("");
      setReviewBody("");
      setReviewMsg(
        isAr
          ? "شكراً لك! تم استلام تقييمك."
          : "Thank you! Your review has been submitted.",
      );
    } catch (err: any) {
      setReviewMsg(err?.message || "Failed to submit review");
    }
  };

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim()) return;
    try {
      const created = await submitProductQuestion(store.id, product.id, {
        question: questionText.trim(),
        authorName: questionAuthor.trim() || undefined,
      });
      setQuestions((prev) => [created, ...prev]);
      setQuestionText("");
      setQuestionMsg(isAr ? "تم إرسال سؤالك للتاجر." : "Your question has been posted.");
    } catch (err: any) {
      setQuestionMsg(err?.message || "Failed to post question");
    }
  };

  const merchantPhone = (store.storefrontConfig?.whatsappNumber || store.phone || "").replace(
    /\D+/g,
    "",
  );

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={
        {
          "--store-accent": accent,
        } as React.CSSProperties
      }
      className="min-h-screen flex flex-col bg-[var(--color-canvas)] text-[var(--color-text-primary)]"
    >
      <StorefrontAnnouncementBar store={store} isAr={isAr} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-12">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
          <Link
            href={`/store/${encodeURIComponent(storeSlug)}`}
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-text-secondary)] hover:text-[var(--store-accent,var(--color-primary-light))] transition-colors"
          >
            <ArrowLeft className={`w-3.5 h-3.5 ${isAr ? "rotate-180" : ""}`} />
            <span>{store.name}</span>
          </Link>
          <span>/</span>
          <span>{product.category}</span>
          <span>/</span>
          <span className="truncate font-semibold text-[var(--color-text-primary)]">{displayTitle}</span>
        </nav>

        {/* Main 2-Column PDP */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Gallery */}
          <div className="space-y-3">
            <div className="aspect-square rounded-[var(--radius-panel)] overflow-hidden border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
              <img
                src={gallery[activeImage] || product.image}
                alt={displayTitle}
                className="w-full h-full object-cover"
              />
            </div>
            {gallery.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {gallery.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImage(idx)}
                    className={`w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 ${
                      activeImage === idx ? "border-[var(--store-accent,#0877da)]" : "border-transparent opacity-65"
                    }`}
                  >
                    <img src={img} alt={`${displayTitle} ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info & Purchase Box */}
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {product.brand && <span className="font-bold text-[var(--store-accent,#0877da)]">{product.brand}</span>}
                <span className="opacity-60">{product.category}</span>
                {product.sku && (
                  <span className="opacity-50">
                    · {dict.product.sku}: {activeVariant?.sku || product.sku}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-black leading-tight">{displayTitle}</h1>

              {product.ratingAverage && product.reviewCount && (
                <div className="flex items-center gap-1.5 text-xs">
                  <Star className="w-4 h-4 fill-[var(--color-status-amber)] text-[var(--color-status-amber)]" />
                  <span className="font-bold">{product.ratingAverage}</span>
                  <span className="opacity-60">
                    ({product.reviewCount} {dict.product.reviews})
                  </span>
                </div>
              )}

              <div className="flex items-baseline gap-3 pt-2">
                {product.hidePrice || product.askForPrice ? (
                  <span className="text-lg font-black text-[var(--store-accent,#0877da)]">{dict.product.askForPrice}</span>
                ) : (
                  <>
                    <span className="text-3xl font-black tabular-nums">
                      {formatStorefrontPrice(effectivePrice, product.currency, isAr ? "ar" : "en")}
                    </span>
                    {product.originalPrice && product.originalPrice > effectivePrice && (
                      <span className="text-base line-through opacity-45 tabular-nums">
                        {formatStorefrontPrice(product.originalPrice, product.currency, isAr ? "ar" : "en")}
                      </span>
                    )}
                    {product.discountPercent && (
                      <span className="px-2 py-0.5 rounded-md bg-[var(--color-status-red-solid)] text-white text-xs font-black">
                        -{product.discountPercent}%
                      </span>
                    )}
                  </>
                )}
              </div>

              <p
                className={`text-xs font-bold ${
                  isOutOfStock ? "text-[var(--color-status-red)]" : "text-[var(--color-status-green)]"
                }`}
              >
                {isOutOfStock
                  ? dict.product.outOfStock
                  : `${dict.product.inStock} (${effectiveStock})`}
              </p>
            </div>

            {product.description && (
              <p className={`text-sm leading-relaxed ${isDark ? "text-white/75" : "text-[var(--color-text-secondary)]"}`}>
                {product.description}
              </p>
            )}

            {/* Real Variants */}
            {product.colors && product.colors.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold">
                  {dict.product.selectColor}: <span className="text-[var(--store-accent,#0877da)]">{selectedColor}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.colors.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedColor(c.name)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                        selectedColor === c.name
                          ? "border-[var(--store-accent,#0877da)] bg-[color-mix(in_srgb,var(--store-accent,#0877da)_15%,transparent)] text-[var(--store-accent,#0877da)]"
                          : isDark
                            ? "border-white/10 bg-white/5"
                            : "border-[var(--color-border)] bg-white"
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: c.hex }} />
                      <span>{c.name}</span>
                      {selectedColor === c.name && <Check className="w-3 h-3" />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {product.sizes && product.sizes.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold">
                  {dict.product.selectOption}: <span className="text-[var(--store-accent,#0877da)]">{selectedSize}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedSize(s)}
                      className={`min-w-[48px] px-3 py-2 rounded-xl text-xs font-bold border ${
                        selectedSize === s
                          ? "bg-[var(--store-accent,#0877da)] text-white border-[var(--store-accent,#0877da)]"
                          : isDark
                            ? "border-white/10 bg-white/5"
                            : "border-[var(--color-border)] bg-white"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity & CTA */}
            {!isOutOfStock ? (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <div className="flex items-center gap-2 border rounded-xl px-2 py-1 border-white/15">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-8 text-center text-sm font-black tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(effectiveStock, q + 1))}
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={product.hidePrice || product.askForPrice}
                  onClick={handleAddToCart}
                  style={{ backgroundColor: accent }}
                  className="flex-1 h-12 px-6 rounded-xl hover:brightness-110 text-white text-sm font-black flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{dict.product.addToCart}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowQrModal(true)}
                  className={`h-12 px-3.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold transition ${
                    isDark
                      ? "border-white/15 bg-white/5 hover:bg-white/10 text-white"
                      : "border-[var(--color-border)] bg-white hover:bg-[var(--color-canvas)] text-[var(--color-text-primary)]"
                  }`}
                  title={isAr ? "مشاركة رمز QR للمنتج" : "Share Product QR"}
                >
                  <QrCode className="w-4 h-4" />
                  <span className="hidden sm:inline">{isAr ? "رمز QR" : "QR"}</span>
                </button>
                {showQrModal && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay-wash)] backdrop-blur-sm p-4">
                    <div className="w-full max-w-xs rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] p-5 space-y-4 text-center shadow-[var(--shadow-pop)]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">{isAr ? "رمز QR للمنتج" : "Share Product QR"}</span>
                        <button
                          type="button"
                          onClick={() => setShowQrModal(false)}
                          className="p-1 rounded-md text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <BarcodeQrPreview
                        code={
                          typeof window !== "undefined"
                            ? window.location.href
                            : `https://matager.eg/store/${storeSlug}/products/${product.id}`
                        }
                        format="QR"
                        qrSize={180}
                        showDownload
                      />
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {isAr
                          ? "امسح الرمز لفتح صفحة هذا المنتج مباشرة في المتجر."
                          : "Scan this code to open this product directly in the store."}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!alertContact.trim()) return;
                  const isEmail = alertContact.includes("@");
                  await subscribeBackInStock(store.id, {
                    productId: product.id,
                    variantId: activeVariant?.id,
                    ...(isEmail ? { email: alertContact.trim() } : { phone: alertContact.trim() }),
                  }).catch(() => null);
                  setAlertSent(true);
                }}
                className="p-4 rounded-2xl border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] space-y-2.5"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-status-amber)]">
                  <Bell className="w-4 h-4" />
                  <span>{dict.product.backInStockTitle}</span>
                </div>
                {alertSent ? (
                  <p className="text-xs text-[var(--color-status-green)] font-semibold">{dict.product.backInStockDone}</p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={alertContact}
                      onChange={(e) => setAlertContact(e.target.value)}
                      placeholder={isAr ? "البريد الإلكتروني أو رقم الهاتف" : "Email or phone"}
                      className="flex-1 h-9 px-3 rounded-xl text-xs bg-black/25 border border-white/15"
                    />
                    <button type="submit" className="h-9 px-4 rounded-xl bg-[var(--color-status-amber-solid)] text-black text-xs font-black">
                      {dict.product.backInStockCta}
                    </button>
                  </div>
                )}
              </form>
            )}

            {addedToast && (
              <div
                role="status"
                className="p-3 rounded-xl bg-[var(--color-status-green-bg)] border border-[var(--color-status-green-border)] text-[var(--color-status-green)] text-xs font-bold flex items-center justify-between"
              >
                <span>{isAr ? "تمت الإضافة للسلة!" : "Added to your cart!"}</span>
                <Link href={`/store/${encodeURIComponent(storeSlug)}`} className="underline">
                  {dict.cart.checkout}
                </Link>
              </div>
            )}

            {/* Real Store Trust & WhatsApp */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 text-xs">
              <div className={`p-3 rounded-xl border flex items-center gap-2 ${isDark ? "border-white/10 bg-white/[0.02]" : "border-[var(--color-border)] bg-white"}`}>
                <Truck className="w-4 h-4 text-[var(--store-accent,#0877da)]" />
                <span>{dict.hero.fastDelivery}</span>
              </div>
              <div className={`p-3 rounded-xl border flex items-center gap-2 ${isDark ? "border-white/10 bg-white/[0.02]" : "border-[var(--color-border)] bg-white"}`}>
                <ShieldCheck className="w-4 h-4 text-[var(--color-status-green)]" />
                <span>{dict.hero.secureCheckout}</span>
              </div>
            </div>

            {merchantPhone.length >= 9 && (
              <a
                href={`https://wa.me/${merchantPhone}?text=${encodeURIComponent(
                  isAr
                    ? `مرحباً ${store.name}، أستفسر عن ${displayTitle}`
                    : `Hello ${store.name}, I have a question about ${displayTitle}`,
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-11 rounded-xl bg-[#25D366] text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <span>{dict.product.whatsappAsk}</span>
              </a>
            )}
          </div>
        </section>

        {/* Reviews & Q&A */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-6 border-t border-white/10">
          {/* Reviews */}
          <div className="space-y-4">
            <h2 className="text-lg font-black">{dict.product.reviews}</h2>
            {reviews.length === 0 ? (
              <p className="text-xs opacity-60">{dict.product.noReviews}</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((r) => (
                  <div
                    key={r.id}
                    className={`p-4 rounded-2xl border space-y-1.5 ${
                      isDark ? "bg-white/[0.03] border-white/10" : "bg-white border-[var(--color-border)]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold">{r.authorName}</span>
                      <span className="flex items-center gap-1 text-[var(--color-status-amber)] font-bold">
                        <Star className="w-3.5 h-3.5 fill-[var(--color-status-amber)]" /> {r.rating}/5
                      </span>
                    </div>
                    {r.verifiedPurchase && (
                      <span className="inline-block px-2 py-0.5 rounded bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] text-[10px] font-bold">
                        {dict.product.verifiedPurchase}
                      </span>
                    )}
                    {r.title && <p className="text-xs font-bold">{r.title}</p>}
                    <p className="text-xs opacity-80">{r.body}</p>
                    {r.merchantReply && (
                      <p className="text-[11px] text-[var(--store-accent,#0877da)] pt-1 border-t border-white/10">
                        {store.name}: {r.merchantReply}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleSubmitReview}
              className={`p-4 rounded-2xl border space-y-2.5 ${
                isDark ? "bg-white/[0.02] border-white/10" : "bg-white border-[var(--color-border)]"
              }`}
            >
              <p className="text-xs font-bold">{dict.product.writeReview}</p>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setReviewRating(n)}
                    aria-label={`${n} stars`}
                    className="p-1"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        n <= reviewRating ? "fill-[var(--color-status-amber)] text-[var(--color-status-amber)]" : "opacity-35"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={reviewAuthor}
                onChange={(e) => setReviewAuthor(e.target.value)}
                placeholder={isAr ? "اسمك" : "Your name"}
                className={`w-full h-9 px-3 rounded-xl text-xs border ${
                  isDark ? "bg-white/[0.04] border-white/10" : "bg-[var(--color-canvas)] border-[var(--color-border)]"
                }`}
              />
              <input
                type="text"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder={isAr ? "عنوان التقييم (اختياري)" : "Review title (optional)"}
                className={`w-full h-9 px-3 rounded-xl text-xs border ${
                  isDark ? "bg-white/[0.04] border-white/10" : "bg-[var(--color-canvas)] border-[var(--color-border)]"
                }`}
              />
              <textarea
                required
                minLength={4}
                value={reviewBody}
                onChange={(e) => setReviewBody(e.target.value)}
                placeholder={isAr ? "شاركنا تجربتك مع المنتج..." : "Share your experience..."}
                className={`w-full p-3 rounded-xl text-xs border min-h-[72px] ${
                  isDark ? "bg-white/[0.04] border-white/10" : "bg-[var(--color-canvas)] border-[var(--color-border)]"
                }`}
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-xl bg-[var(--store-accent,#0877da)] text-white text-xs font-bold"
              >
                {dict.product.writeReview}
              </button>
              {reviewMsg && <p className="text-xs text-[var(--color-status-green)]">{reviewMsg}</p>}
            </form>
          </div>

          {/* Q&A */}
          <div className="space-y-4">
            <h2 className="text-lg font-black flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[var(--store-accent,#0877da)]" />
              <span>{dict.product.questions}</span>
            </h2>
            {questions.length === 0 ? (
              <p className="text-xs opacity-60">{dict.product.noQuestions}</p>
            ) : (
              <div className="space-y-3">
                {questions.map((q) => (
                  <div
                    key={q.id}
                    className={`p-4 rounded-2xl border space-y-1.5 ${
                      isDark ? "bg-white/[0.03] border-white/10" : "bg-white border-[var(--color-border)]"
                    }`}
                  >
                    <p className="text-xs font-bold">Q: {q.question}</p>
                    <p className="text-[11px] opacity-55">{q.authorName}</p>
                    {q.answer && (
                      <p className="text-xs text-[var(--color-status-green)] pt-1 border-t border-white/10">
                        A ({store.name}): {q.answer}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleSubmitQuestion}
              className={`p-4 rounded-2xl border space-y-2.5 ${
                isDark ? "bg-white/[0.02] border-white/10" : "bg-white border-[var(--color-border)]"
              }`}
            >
              <p className="text-xs font-bold">{dict.product.askQuestion}</p>
              <input
                type="text"
                value={questionAuthor}
                onChange={(e) => setQuestionAuthor(e.target.value)}
                placeholder={isAr ? "اسمك" : "Your name"}
                className={`w-full h-9 px-3 rounded-xl text-xs border ${
                  isDark ? "bg-white/[0.04] border-white/10" : "bg-[var(--color-canvas)] border-[var(--color-border)]"
                }`}
              />
              <input
                type="text"
                required
                minLength={5}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder={isAr ? "اكتب سؤالك هنا..." : "Type your question..."}
                className={`w-full h-9 px-3 rounded-xl text-xs border ${
                  isDark ? "bg-white/[0.04] border-white/10" : "bg-[var(--color-canvas)] border-[var(--color-border)]"
                }`}
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-xl bg-[var(--store-accent,#0877da)] text-white text-xs font-bold"
              >
                {dict.product.askQuestion}
              </button>
              {questionMsg && <p className="text-xs text-[var(--color-status-green)]">{questionMsg}</p>}
            </form>
          </div>
        </section>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="space-y-4 pt-6 border-t border-[var(--color-border)]">
            <h2 className="font-heading text-lg font-semibold text-[var(--color-text-primary)]">{dict.product.relatedProducts}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {relatedProducts.slice(0, 4).map((rp) => (
                <Link
                  key={rp.id}
                  href={`/store/${encodeURIComponent(storeSlug)}/products/${encodeURIComponent(rp.slug || rp.id)}`}
                  className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-hover)] overflow-hidden transition-colors"
                >
                  <div className="aspect-square bg-[var(--color-surface-elevated)] border-b border-[var(--color-border-subtle)]">
                    <img src={rp.image} alt={rp.title} loading="lazy" className="w-full h-full object-cover" />
                  </div>
                  <div className="p-3 space-y-1">
                    <p className="text-xs font-semibold text-[var(--color-text-primary)] line-clamp-1">
                      {isAr && rp.nameAr ? rp.nameAr : rp.title}
                    </p>
                    <p className="numeric text-xs font-semibold text-[var(--store-accent,var(--color-primary-light))]">
                      {formatStorefrontPrice(rp.price, rp.currency, isAr ? "ar" : "en")}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <StorefrontFooter store={store} storeSlug={storeSlug} isDark={isDark} isAr={isAr} />
    </div>
  );
}
