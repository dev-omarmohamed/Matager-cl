"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Zap,
  ShoppingBag,
  Heart,
  ChevronLeft,
  ChevronRight,
  Check,
  ExternalLink,
  Minus,
  Plus,
  Bell,
  Share2,
  Star,
  Store,
} from "lucide-react";
import { formatStorefrontPrice, getStorefrontDict } from "@/lib/storefront-i18n";
import { subscribeBackInStock } from "./storefront-service";
import type { StorefrontProduct, StorefrontStore } from "./types";

interface ProductDetailSheetProps {
  isOpen: boolean;
  onClose: () => void;
  product: StorefrontProduct | null;
  store?: StorefrontStore;
  storeSlug?: string;
  currency?: string;
  isDark?: boolean;
  isAr?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (productId: string) => void;
  onAddToCart: (
    product: StorefrontProduct,
    variant: { variantId?: string; size?: string; color?: string; price?: number; quantity?: number },
  ) => void;
  onQuickBuy: (
    product: StorefrontProduct,
    variant: { variantId?: string; size?: string; color?: string; price?: number; quantity?: number },
  ) => void;
}

export function ProductDetailSheet({
  isOpen,
  onClose,
  product,
  store,
  storeSlug,
  currency = "EGP",
  isDark = true,
  isAr = false,
  isFavorite = false,
  onToggleFavorite,
  onAddToCart,
  onQuickBuy,
}: ProductDetailSheetProps) {
  const dict = getStorefrontDict(isAr ? "ar" : "en");
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);
  const [alertContact, setAlertContact] = useState("");
  const [alertSent, setAlertSent] = useState(false);
  const [copied, setCopied] = useState(false);

  const realColors = useMemo(() => product?.colors || [], [product]);
  const realSizes = useMemo(() => product?.sizes || [], [product]);

  useEffect(() => {
    if (product) {
      setActiveImageIndex(0);
      setSelectedColor(realColors[0]?.name || "");
      setSelectedSize(realSizes[0] || "");
      setQuantity(1);
      setAlertSent(false);
      setAlertContact("");
    }
  }, [product, realColors, realSizes]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isOpen && e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const activeVariant = useMemo(() => {
    if (!product?.variants || product.variants.length === 0) return null;
    return (
      product.variants.find((v) => {
        const sizeMatch =
          !selectedSize ||
          String(v.size || v.attribute || "").toLowerCase() === selectedSize.toLowerCase();
        const colorMatch =
          !selectedColor || String(v.color || "").toLowerCase() === selectedColor.toLowerCase();
        return sizeMatch && colorMatch;
      }) || null
    );
  }, [product, selectedSize, selectedColor]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const list: string[] = [];
    if (activeVariant?.mainImage) list.push(activeVariant.mainImage);
    if (activeVariant?.imageUrl) list.push(activeVariant.imageUrl);
    if (Array.isArray(activeVariant?.imageUrls)) list.push(...activeVariant.imageUrls);
    if (product.gallery?.length) list.push(...product.gallery);
    else if (product.image) list.push(product.image);
    return Array.from(new Set(list.filter(Boolean)));
  }, [product, activeVariant]);

  if (!product) return null;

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
  const activeCurrency = product.currency || currency;
  const merchantPhone = (store?.storefrontConfig?.whatsappNumber || store?.phone || "").replace(
    /\D+/g,
    "",
  );
  const canWhatsApp = merchantPhone.length >= 9;

  const handleWhatsAppChat = () => {
    if (!canWhatsApp) return;
    const variantDetails = [selectedSize, selectedColor].filter(Boolean).join(" / ");
    const msg = isAr
      ? `مرحباً ${product.storeName}، أود الاستفسار عن "${displayTitle}"${variantDetails ? ` (${variantDetails})` : ""}.`
      : `Hello ${product.storeName}, I would like to ask about "${displayTitle}"${variantDetails ? ` (${variantDetails})` : ""}.`;
    window.open(
      `https://wa.me/${merchantPhone}?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const handleShare = async () => {
    const url =
      storeSlug && typeof window !== "undefined"
        ? `${window.location.origin}/store/${encodeURIComponent(storeSlug)}/products/${encodeURIComponent(product.slug || product.id)}`
        : typeof window !== "undefined"
          ? window.location.href
          : "";
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleBackInStock = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = alertContact.trim();
    if (!val) return;
    const isEmail = val.includes("@");
    try {
      await subscribeBackInStock(product.storeId, {
        productId: product.id,
        variantId: activeVariant?.id,
        ...(isEmail ? { email: val } : { phone: val }),
      });
      setAlertSent(true);
    } catch {
      // keep form visible
    }
  };

  const variantSelection = {
    variantId: activeVariant?.id,
    size: selectedSize || undefined,
    color: selectedColor || undefined,
    price: effectivePrice,
    quantity,
  };

  const currentImage = gallery[activeImageIndex] || product.image;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={displayTitle}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[var(--color-overlay-wash)] backdrop-blur-sm"
          />

          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            dir={isAr ? "rtl" : "ltr"}
            className="relative z-10 w-full max-w-2xl max-h-[92vh] rounded-t-[var(--radius-panel)] sm:rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-pop)] flex flex-col overflow-hidden"
          >
            {/* Top Bar */}
            <div className="px-5 py-3.5 flex items-center justify-between border-b border-[var(--color-border)] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Store className="w-4 h-4 text-[var(--store-accent,var(--color-primary-light))] shrink-0" />
                <span className="text-xs font-semibold truncate">{product.storeName}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]">
                  }`}
                >
                  {product.category}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label={dict.product.share}
                  className={`p-2 rounded-xl text-xs flex items-center gap-1 ${
                    isDark ? "hover:bg-white/10" : "hover:bg-[var(--color-surface-hover)]"
                  }`}
                >
                  <Share2 className="w-4 h-4" />
                  {copied && <span className="text-[10px] font-bold text-[var(--color-status-green)]">{dict.product.copied}</span>}
                </button>
                {storeSlug && (
                  <Link
                    href={`/store/${encodeURIComponent(storeSlug)}/products/${encodeURIComponent(product.slug || product.id)}`}
                    onClick={onClose}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 ${
                      isDark ? "bg-white/10 hover:bg-white/15" : "bg-[var(--color-surface-hover)] hover:bg-[var(--color-surface-active)]"
                    }`}
                  >
                    <span>{dict.product.viewDetails}</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className={`p-2 rounded-xl ${isDark ? "hover:bg-white/10" : "hover:bg-[var(--color-surface-hover)]"}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Image Gallery */}
              <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[var(--color-surface-elevated)] border border-white/10">
                <img src={currentImage} alt={displayTitle} className="w-full h-full object-cover" />
                {product.discountPercent && product.discountPercent > 0 && (
                  <span className="absolute top-3 start-3 px-2.5 py-1 rounded-lg bg-[var(--color-status-red-solid)] text-white text-[11px] font-black">
                    -{product.discountPercent}%
                  </span>
                )}
                {gallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous image"
                      onClick={() => setActiveImageIndex((i) => (i === 0 ? gallery.length - 1 : i - 1))}
                      className="absolute start-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <ChevronLeft className={`w-4 h-4 ${isAr ? "rotate-180" : ""}`} />
                    </button>
                    <button
                      type="button"
                      aria-label="Next image"
                      onClick={() => setActiveImageIndex((i) => (i === gallery.length - 1 ? 0 : i + 1))}
                      className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <ChevronRight className={`w-4 h-4 ${isAr ? "rotate-180" : ""}`} />
                    </button>
                  </>
                )}
              </div>

              {/* Title, Genuine Rating & Stock Badge */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--store-accent,#2f5bff)]">
                    {product.brand || product.category}
                    {product.sku ? ` · ${dict.product.sku}: ${activeVariant?.sku || product.sku}` : ""}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      isOutOfStock
                        ? "bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)] text-[var(--color-status-red)]"
                        : "bg-[var(--color-status-green-bg)] border-[var(--color-status-green-border)] text-[var(--color-status-green)]"
                    }`}
                  >
                    {isOutOfStock
                      ? dict.product.outOfStock
                      : `${dict.product.inStock} (${effectiveStock})`}
                  </span>
                </div>

                <h2 className="text-xl font-black leading-snug">{displayTitle}</h2>

                {product.ratingAverage && product.reviewCount && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <Star className="w-4 h-4 fill-[var(--color-status-amber)] text-[var(--color-status-amber)]" />
                    <span className="font-bold">{product.ratingAverage}</span>
                    <span className="opacity-60">({product.reviewCount})</span>
                  </div>
                )}

                {/* Price */}
                <div className="flex items-baseline gap-2.5 pt-1">
                  {product.hidePrice || product.askForPrice ? (
                    <span className="text-sm font-black text-[var(--store-accent,#2f5bff)]">
                      {dict.product.askForPrice}
                    </span>
                  ) : (
                    <>
                      <span className="text-2xl font-black tabular-nums">
                        {formatStorefrontPrice(effectivePrice, activeCurrency, isAr ? "ar" : "en")}
                      </span>
                      {product.originalPrice && product.originalPrice > effectivePrice && (
                        <span className="text-sm line-through opacity-45 tabular-nums">
                          {formatStorefrontPrice(product.originalPrice, activeCurrency, isAr ? "ar" : "en")}
                        </span>
                      )}
                    </>
                  )}
                </div>

                {product.description && (
                  <p className={`text-xs leading-relaxed pt-1 ${isDark ? "text-white/70" : "text-[var(--color-text-secondary)]"}`}>
                    {product.description}
                  </p>
                )}
              </div>

              {/* Real Colors Only */}
              {realColors.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <p className="text-xs font-bold">
                    {dict.product.selectColor}: <span className="text-[var(--store-accent,#2f5bff)]">{selectedColor}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {realColors.map((c) => {
                      const active = selectedColor === c.name;
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => setSelectedColor(c.name)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                            active
                              ? "border-[var(--store-accent,#2f5bff)] bg-[color-mix(in_srgb,var(--store-accent,#2f5bff)_15%,transparent)] text-[var(--store-accent,#2f5bff)]"
                              : isDark
                                ? "border-white/10 bg-white/5"
                                : "border-[var(--color-border)] bg-[var(--color-canvas)]"
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/20"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span>{c.name}</span>
                          {active && <Check className="w-3 h-3" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Real Sizes / Options Only */}
              {realSizes.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <p className="text-xs font-bold">
                    {dict.product.selectOption}: <span className="text-[var(--store-accent,#2f5bff)]">{selectedSize}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {realSizes.map((s) => {
                      const active = selectedSize === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSelectedSize(s)}
                          className={`min-w-[48px] px-3 py-2 rounded-xl text-xs font-bold border ${
                            active
                              ? "bg-[var(--store-accent,#2f5bff)] text-white border-[var(--store-accent,#2f5bff)]"
                              : isDark
                                ? "border-white/10 bg-white/5"
                                : "border-[var(--color-border)] bg-[var(--color-canvas)]"
                          }`}
                        >
                          {s}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quantity Selector (only when in stock) */}
              {!isOutOfStock && (
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-xs font-bold">{dict.product.quantity}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center ${
                        isDark ? "border-white/15 hover:bg-white/10" : "border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]"
                      }`}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-black tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => setQuantity((q) => Math.min(effectiveStock, q + 1))}
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center ${
                        isDark ? "border-white/15 hover:bg-white/10" : "border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]"
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Back-in-Stock Subscription when Out of Stock */}
              {isOutOfStock && (
                <form onSubmit={handleBackInStock} className="p-4 rounded-2xl border border-[var(--color-status-amber-border)] bg-[var(--color-status-amber-bg)] space-y-2.5">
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
                        placeholder={isAr ? "البريد الإلكتروني أو رقم الموبايل" : "Email or phone number"}
                        className={`flex-1 h-9 px-3 rounded-xl text-xs border ${
                          isDark
                            ? "bg-black/30 border-white/15 text-white"
                            : "bg-white border-[var(--color-border)] text-[var(--color-text-primary)]"
                        }`}
                      />
                      <button
                        type="submit"
                        className="h-9 px-4 rounded-xl bg-[var(--color-status-amber-solid)] text-black text-xs font-black"
                      >
                        {dict.product.backInStockCta}
                      </button>
                    </div>
                  )}
                </form>
              )}

              {/* Real Merchant WhatsApp CTA (only if merchant configured a valid phone) */}
              {canWhatsApp && (
                <button
                  type="button"
                  onClick={handleWhatsAppChat}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#25D366] hover:brightness-105 text-white text-xs font-bold flex items-center justify-center gap-2"
                >
                  <span>{dict.product.whatsappAsk}</span>
                </button>
              )}
            </div>

            {/* Sticky Purchase Footer */}
            <div className="px-5 py-3.5 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] flex items-center gap-2.5 shrink-0">
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(product.id)}
                  aria-label={dict.header.favorites}
                  className={`w-11 h-11 rounded-[var(--radius-buttons)] border flex items-center justify-center shrink-0 transition-colors ${
                    isFavorite
                      ? "bg-[var(--color-status-red-bg)] border-[var(--color-status-red-border)] text-[var(--color-status-red)]"
                      : "border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]"
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isFavorite ? "fill-[var(--color-status-red)]" : ""}`} />
                </button>
              )}
              <button
                type="button"
                disabled={isOutOfStock || product.hidePrice || product.askForPrice}
                onClick={() => onAddToCart(product, variantSelection)}
                className="flex-1 h-11 rounded-[var(--radius-buttons)] border border-[var(--store-accent,var(--color-primary-light))] text-[var(--store-accent,var(--color-primary-light))] hover:bg-[color-mix(in_srgb,var(--store-accent,var(--color-primary-light))_10%,transparent)] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{isOutOfStock ? dict.product.soldOut : dict.product.addToCart}</span>
              </button>
              <button
                type="button"
                disabled={isOutOfStock || product.hidePrice || product.askForPrice}
                onClick={() => onQuickBuy(product, variantSelection)}
                className="flex-1 h-11 rounded-[var(--radius-buttons)] bg-[var(--color-btn-primary-bg)] hover:bg-[var(--color-primary-dark)] text-[var(--color-btn-primary-text)] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Zap className="w-4 h-4" />
                <span>{dict.product.buyNow}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
