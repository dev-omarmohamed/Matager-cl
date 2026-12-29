"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useTheme } from "@/theme/useTheme";
import { useDashboardLanguage } from "@/lib/i18n";
import { useAuth } from "@/context/AuthContext";
import { getStorefrontDict } from "@/lib/storefront-i18n";
import { ProductDetailSheet } from "./ProductDetailSheet";
import { StorefrontHeader } from "./StorefrontHeader";
import { StorefrontCatalog } from "./StorefrontCatalog";
import { StorefrontCartDrawer } from "./StorefrontCartDrawer";
import { StorefrontCheckoutModal } from "./StorefrontCheckoutModal";
import { StorefrontOrdersModal } from "./StorefrontOrdersModal";
import { StorefrontSwitcherModal } from "./StorefrontSwitcherModal";
import { StoreRail, useStoreSwipe } from "./StoreSwipe";
import { StorefrontAnnouncementBar, StorefrontFooter } from "./StorefrontThemeShell";
import {
  fetchLiveStorefront,
  fetchPublicStoresDirectory,
  trackStorefrontEvent,
  validateStorefrontPromo,
} from "./storefront-service";
import type {
  StorefrontDirectoryItem,
  StorefrontOrder,
  StorefrontProduct,
  StorefrontSortOption,
  StorefrontStore,
  UniversalCart,
} from "./types";

const CART_STORAGE_KEY = "matager_universal_cart";
const FAVORITES_STORAGE_KEY = "matager_storefront_favorites";
const ORDERS_STORAGE_KEY = "matager_storefront_orders";
const RECENT_STORAGE_KEY = "matager_storefront_recent";

const EMPTY_STORE: StorefrontStore = {
  id: "",
  name: "Matager Store",
  currency: "EGP",
  products: [],
  isLiveBackend: false,
};

interface StorefrontWorkspaceProps {
  initialStore?: StorefrontStore | null;
  routeStoreSlug?: string;
}

export function StorefrontWorkspace({ initialStore, routeStoreSlug }: StorefrontWorkspaceProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme !== "light";
  const { locale, toggleLocale } = useDashboardLanguage();
  const isAr = locale === "ar";
  const dict = getStorefrontDict(isAr ? "ar" : "en");
  const { activeStoreId, isLoading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();

  const urlStoreKey =
    routeStoreSlug || searchParams.get("storeId") || searchParams.get("store") || "";
  const urlTrackOrder = searchParams.get("track") || searchParams.get("order") || "";

  const [directory, setDirectory] = useState<StorefrontDirectoryItem[]>([]);
  const [store, setStore] = useState<StorefrontStore>(initialStore || EMPTY_STORE);
  const [loadingStore, setLoadingStore] = useState(!initialStore);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [selectedBrand, setSelectedBrand] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortBy, setSortBy] = useState<StorefrontSortOption>("featured");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);

  // Shopping & modal state
  const [cart, setCart] = useState<UniversalCart>({});
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [orders, setOrders] = useState<StorefrontOrder[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<StorefrontProduct | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isOrdersOpen, setIsOrdersOpen] = useState(Boolean(urlTrackOrder));
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  // Promo state
  const [promoCode, setPromoCode] = useState("");
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoMessage, setPromoMessage] = useState("");

  // Accessible toast
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  // Load persisted client state
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedCart = localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) setCart(JSON.parse(savedCart));
    } catch { }
    try {
      const savedFavs = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (savedFavs) setFavorites(JSON.parse(savedFavs));
    } catch { }
    try {
      const savedOrders = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (savedOrders) setOrders(JSON.parse(savedOrders));
    } catch { }
    try {
      const savedRecent = localStorage.getItem(RECENT_STORAGE_KEY);
      if (savedRecent) setRecentIds(JSON.parse(savedRecent));
    } catch { }
  }, []);

  // Open orders modal automatically when returning from Kashier with ?track=
  useEffect(() => {
    if (urlTrackOrder) {
      setIsOrdersOpen(true);
    }
  }, [urlTrackOrder]);

  // Load public stores directory once
  useEffect(() => {
    let alive = true;
    fetchPublicStoresDirectory()
      .then((list) => {
        if (alive) setDirectory(list);
      })
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, []);

  const resolvedStoreKey = useMemo(() => {
    if (urlStoreKey) return urlStoreKey;
    if (authLoading) return "";
    if (activeStoreId) return activeStoreId;
    if (directory.length > 0) return directory[0].id;
    return "peacock_store";
  }, [urlStoreKey, authLoading, activeStoreId, directory]);

  useEffect(() => {
    if (!resolvedStoreKey) return;
    if (initialStore && (initialStore.id === resolvedStoreKey || routeStoreSlug === resolvedStoreKey)) {
      setStore(initialStore);
      setLoadingStore(false);
      trackStorefrontEvent(initialStore.id, { eventType: "store_view" });
      return;
    }
    let alive = true;
    setLoadingStore(true);
    setActiveCategory("All");
    setSelectedBrand("");

    fetchLiveStorefront(resolvedStoreKey)
      .then((loaded) => {
        if (!alive) return;
        setStore(loaded);
        if (typeof window !== "undefined") {
          localStorage.setItem("matager_active_store_id", loaded.id);
        }
        trackStorefrontEvent(loaded.id, { eventType: "store_view" });
      })
      .catch(() => null)
      .finally(() => {
        if (alive) setLoadingStore(false);
      });

    return () => {
      alive = false;
    };
  }, [resolvedStoreKey, initialStore, routeStoreSlug]);

  const persistCart = useCallback((nextCart: UniversalCart) => {
    setCart(nextCart);
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(nextCart));
    } catch { }
    try {
      if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        const bc = new BroadcastChannel("matager_pos_sync");
        bc.postMessage({ type: "CART_UPDATED" });
        bc.close();
      }
    } catch { }
  }, []);

  const sfCan = useCallback(
    (key: string) => {
      if (!store.storefrontFeatures) return true;
      return store.storefrontFeatures[key] !== false;
    },
    [store.storefrontFeatures],
  );

  const categories = useMemo(() => {
    if (!sfCan("storefront.categories")) return ["All"];
    const set = new Set<string>(["All"]);
    for (const p of store.products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [store.products, sfCan]);

  const effectiveProducts = useMemo(() => {
    if (sfCan("storefront.prices")) return store.products;
    return store.products.map((p) => ({ ...p, hidePrice: true }));
  }, [store.products, sfCan]);

  const filteredProducts = useMemo(() => {
    const q = sfCan("storefront.search") ? searchQuery.trim().toLowerCase() : "";
    const minP = minPrice ? Number(minPrice) : null;
    const maxP = maxPrice ? Number(maxPrice) : null;

    let list = effectiveProducts.filter((p) => {
      if (activeCategory !== "All" && p.category !== activeCategory) return false;
      if (selectedBrand && p.brand !== selectedBrand) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (onSaleOnly && !((p.discountPercent || 0) > 0 || (p.originalPrice || 0) > p.price)) {
        return false;
      }
      if (showFavoritesOnly && !favorites.includes(p.id)) return false;
      if (minP !== null && Number.isFinite(minP) && p.price < minP) return false;
      if (maxP !== null && Number.isFinite(maxP) && p.price > maxP) return false;
      if (q) {
        const hay = `${p.title} ${p.nameAr || ""} ${p.category} ${p.brand || ""} ${p.sku || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "price_asc") {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sortBy === "price_desc") {
      list = [...list].sort((a, b) => b.price - a.price);
    } else if (sortBy === "sale") {
      list = [...list].sort((a, b) => (b.discountPercent || 0) - (a.discountPercent || 0));
    } else if (sortBy === "newest") {
      list = [...list].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    } else if (sortBy === "highest_rated") {
      list = [...list].sort((a, b) => (b.ratingAverage || 0) - (a.ratingAverage || 0));
    }

    return list;
  }, [
    effectiveProducts,
    sfCan,
    activeCategory,
    selectedBrand,
    inStockOnly,
    onSaleOnly,
    showFavoritesOnly,
    favorites,
    searchQuery,
    minPrice,
    maxPrice,
    sortBy,
  ]);

  const recentlyViewedProducts = useMemo(() => {
    if (recentIds.length === 0) return [];
    const byId = new Map(effectiveProducts.map((p) => [p.id, p]));
    return recentIds.map((id) => byId.get(id)).filter((p): p is StorefrontProduct => Boolean(p));
  }, [recentIds, effectiveProducts]);

  const cartCount = useMemo(
    () => cart[store.id]?.items.reduce((s, it) => s + it.qty, 0) ?? 0,
    [cart, store.id],
  );
  const cartSubtotal = useMemo(() => {
    return cart[store.id]?.subtotal ?? 0;
  }, [cart, store.id]);

  const handleOpenProduct = useCallback(
    (product: StorefrontProduct) => {
      setSelectedProduct(product);
      trackStorefrontEvent(store.id, { eventType: "product_view", productId: product.id });
      setRecentIds((prev) => {
        const next = [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 8);
        try {
          localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
        } catch { }
        return next;
      });
    },
    [store.id],
  );

  const handleToggleFavorite = useCallback(
    (productId: string) => {
      setFavorites((prev) => {
        const exists = prev.includes(productId);
        const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
        try {
          localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
        } catch { }
        if (!exists) {
          trackStorefrontEvent(store.id, { eventType: "add_to_wishlist", productId });
        }
        showToast(
          exists
            ? isAr
              ? "تمت الإزالة من المفضلة"
              : "Removed from wishlist"
            : isAr
              ? "تمت الإضافة للمفضلة"
              : "Added to wishlist",
        );
        return next;
      });
    },
    [isAr, showToast, store.id],
  );

  const handleAddToCart = useCallback(
    (
      product: StorefrontProduct,
      variant?: { variantId?: string; size?: string; color?: string; price?: number; quantity?: number },
    ) => {
      if (product.stock <= 0 || product.hidePrice || product.askForPrice) return;
      const targetStoreId = product.storeId || store.id;
      const targetStoreName = product.storeName || store.name;
      const itemCurrency = product.currency || store.currency;
      const qtyToAdd = Math.max(1, variant?.quantity || 1);
      const unitPrice = variant?.price !== undefined ? variant.price : product.price;
      const itemSku =
        variant?.variantId || variant?.size || variant?.color
          ? `${product.id}_${variant?.variantId || ""}_${variant?.size || ""}_${variant?.color || ""}`
          : product.id;

      const nextCart: UniversalCart = { ...cart };
      if (!nextCart[targetStoreId]) {
        nextCart[targetStoreId] = {
          name: targetStoreName,
          currency: itemCurrency,
          items: [],
          subtotal: 0,
        };
      }

      const items = [...nextCart[targetStoreId].items];
      const existingIdx = items.findIndex((i) => i.sku === itemSku);
      if (existingIdx >= 0) {
        const existing = items[existingIdx];
        const nextQty = Math.min(product.stock, existing.qty + qtyToAdd);
        items[existingIdx] = { ...existing, qty: nextQty, price: unitPrice };
      } else {
        items.push({
          id: product.id,
          sku: itemSku,
          variantId: variant?.variantId,
          title: product.title,
          nameAr: product.nameAr,
          price: unitPrice,
          originalPrice: product.originalPrice,
          image: product.image,
          qty: Math.min(product.stock, qtyToAdd),
          maxStock: product.stock,
          size: variant?.size,
          color: variant?.color,
          currency: itemCurrency,
        });
      }

      nextCart[targetStoreId] = {
        ...nextCart[targetStoreId],
        items,
        subtotal: items.reduce((s, it) => s + it.price * it.qty, 0),
      };

      persistCart(nextCart);
      trackStorefrontEvent(targetStoreId, { eventType: "add_to_cart", productId: product.id });
      const title = isAr && product.nameAr ? product.nameAr : product.title;
      showToast(isAr ? `تمت إضافة "${title}" للسلة` : `"${title}" added to cart`);
    },
    [cart, store, persistCart, showToast, isAr],
  );

  const handleUpdateQty = useCallback(
    (targetStoreId: string, itemSku: string, delta: number) => {
      const group = cart[targetStoreId];
      if (!group) return;
      const nextCart: UniversalCart = { ...cart };
      const nextItems = group.items
        .map((it) => {
          if (it.sku !== itemSku) return it;
          const nextQty = Math.min(it.maxStock || 999, it.qty + delta);
          return nextQty > 0 ? { ...it, qty: nextQty } : null;
        })
        .filter(Boolean) as typeof group.items;

      if (nextItems.length === 0) {
        delete nextCart[targetStoreId];
      } else {
        nextCart[targetStoreId] = {
          ...group,
          items: nextItems,
          subtotal: nextItems.reduce((s, it) => s + it.price * it.qty, 0),
        };
      }
      persistCart(nextCart);
    },
    [cart, persistCart],
  );

  const handleRemoveItem = useCallback(
    (targetStoreId: string, itemSku: string) => {
      const group = cart[targetStoreId];
      if (!group) return;
      const nextCart: UniversalCart = { ...cart };
      const nextItems = group.items.filter((it) => it.sku !== itemSku);
      if (nextItems.length === 0) {
        delete nextCart[targetStoreId];
      } else {
        nextCart[targetStoreId] = {
          ...group,
          items: nextItems,
          subtotal: nextItems.reduce((s, it) => s + it.price * it.qty, 0),
        };
      }
      persistCart(nextCart);
    },
    [cart, persistCart],
  );

  const handleApplyPromo = useCallback(
    async (code: string) => {
      const res = await validateStorefrontPromo(store.id, code, cartSubtotal);
      if (res.valid) {
        setPromoCode(res.code);
        setPromoDiscount(res.discountAmount);
        setPromoMessage(
          res.discountType === "FREE_SHIPPING"
            ? isAr
              ? `تم تطبيق كود الشحن المجاني ${res.code}`
              : `Free shipping code ${res.code} applied`
            : isAr
              ? `تم تطبيق الكود ${res.code} (-${res.discountAmount.toLocaleString()} ${store.currency})`
              : `Code ${res.code} applied (-${res.discountAmount.toLocaleString()} ${store.currency})`,
        );
      } else {
        setPromoCode("");
        setPromoDiscount(0);
        setPromoMessage(res.message || (isAr ? "كود الخصم غير صالح" : "Invalid promo code"));
      }
    },
    [store.id, store.currency, cartSubtotal, isAr],
  );

  const handleOrderComplete = useCallback(
    (order: StorefrontOrder) => {
      const nextOrders = [order, ...orders];
      setOrders(nextOrders);
      try {
        localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(nextOrders));
      } catch { }
      // Clear only the checked-out store's cart items
      const nextCart: UniversalCart = { ...cart };
      delete nextCart[order.storeId];
      persistCart(nextCart);
      setPromoCode("");
      setPromoDiscount(0);
      setPromoMessage("");
      trackStorefrontEvent(order.storeId, { eventType: "checkout_complete" });

      try {
        if (typeof window !== "undefined" && "BroadcastChannel" in window) {
          const bc = new BroadcastChannel("matager_pos_sync");
          bc.postMessage({
            type: "ONLINE_FASTCART_ORDER",
            order: {
              id: order.orderNumber,
              orderNumber: order.orderNumber,
              customerName: order.customerName,
              customerPhone: order.customerPhone,
              totalAmount: order.totalAmount,
              currency: order.currency,
              status: "PENDING",
            },
          });
          bc.close();
        }
      } catch { }
    },
    [orders, cart, persistCart],
  );

  const handleUpdateOrderStatus = useCallback(
    (orderNumber: string, status: string, paymentStatus?: string) => {
      setOrders((prev) => {
        const next = prev.map((o) =>
          o.orderNumber === orderNumber
            ? { ...o, status, ...(paymentStatus ? { paymentStatus } : {}) }
            : o,
        );
        try {
          localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
        } catch { }
        return next;
      });
    },
    [],
  );

  const handleCancelOrderLocal = useCallback(
    (orderId: string) => {
      setOrders((prev) => {
        const next = prev.map((o) => (o.id === orderId ? { ...o, status: "CANCELLED" } : o));
        try {
          localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
        } catch { }
        return next;
      });
    },
    [],
  );

  const handleSwitchStore = useCallback(
    (targetId: string) => {
      if (routeStoreSlug) {
        router.push(`/store/${encodeURIComponent(targetId)}`);
      } else {
        const params = new URLSearchParams(window.location.search);
        params.set("storeId", targetId);
        router.push(`/storefront?${params.toString()}`);
      }
    },
    [router, routeStoreSlug],
  );

  // Filters, open product and promo belong to one store only.
  useEffect(() => {
    setSearchQuery("");
    setActiveCategory("All");
    setSelectedBrand("");
    setMinPrice("");
    setMaxPrice("");
    setShowFavoritesOnly(false);
    setSelectedProduct(null);
    setPromoCode("");
    setPromoDiscount(0);
    setPromoMessage("");
  }, [store.id]);

  const canSwitch = sfCan("storefront.store_switcher");
  const swipeHandlers = useStoreSwipe({
    stores: directory,
    currentStoreId: store.id,
    isAr,
    enabled: canSwitch && !loadingStore,
    onSelectStore: handleSwitchStore,
  });

  const effectiveSlug =
    routeStoreSlug ||
    store.subdomain?.split(".")[0] ||
    store.id ||
    resolvedStoreKey ||
    "store";

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={
        {
          "--store-accent": store.storefrontConfig?.brandColor || "var(--color-primary)",
        } as React.CSSProperties
      }
      className="min-h-screen flex flex-col bg-[var(--color-canvas)] text-[var(--color-text-primary)] transition-colors duration-200"
    >
      <StorefrontAnnouncementBar store={store} isAr={isAr} />

      <StorefrontHeader
        store={store}
        storeSlug={effectiveSlug}
        isDark={isDark}
        isAr={isAr}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectCategory={setActiveCategory}
        onSelectProduct={handleOpenProduct}
        cartCount={cartCount}
        favoritesCount={favorites.length}
        ordersCount={orders.length}
        showFavoritesOnly={showFavoritesOnly}
        showSearch={sfCan("storefront.search")}
        showFavorites={sfCan("storefront.favorites")}
        showOrders={sfCan("storefront.order_tracking")}
        showCart={sfCan("storefront.cart_checkout")}
        showStoreSwitcher={sfCan("storefront.store_switcher")}
        onToggleFavoritesOnly={() => setShowFavoritesOnly((v) => !v)}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenOrders={() => setIsOrdersOpen(true)}
        onOpenStoreSwitcher={() => setIsSwitcherOpen(true)}
        onToggleTheme={toggleTheme}
        onToggleLocale={toggleLocale}
      />

      {canSwitch && (
        <StoreRail
          stores={directory}
          currentStoreId={store.id}
          isAr={isAr}
          onSelectStore={handleSwitchStore}
        />
      )}

      <div className="flex-1" {...swipeHandlers}>
        {!sfCan("storefront.enabled") ? (
          <div className="max-w-lg mx-auto my-20 p-8 rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] text-center space-y-3 shadow-[var(--shadow-glass-card)]">
            <h2 className="text-lg font-heading font-semibold">{dict.states.storePausedTitle}</h2>
            <p className="text-xs text-[var(--color-text-secondary)]">{dict.states.storePausedDesc}</p>
          </div>
        ) : (
          <StorefrontCatalog
            store={store}
            storeSlug={effectiveSlug}
            loading={loadingStore}
            isDark={isDark}
            isAr={isAr}
            categories={categories}
            activeCategory={activeCategory}
            onSelectCategory={setActiveCategory}
            selectedBrand={selectedBrand}
            onSelectBrand={setSelectedBrand}
            minPrice={minPrice}
            maxPrice={maxPrice}
            onMinPriceChange={setMinPrice}
            onMaxPriceChange={setMaxPrice}
            sortBy={sortBy}
            onSortChange={setSortBy}
            inStockOnly={inStockOnly}
            onToggleInStockOnly={() => setInStockOnly((v) => !v)}
            onSaleOnly={onSaleOnly}
            onToggleOnSaleOnly={() => setOnSaleOnly((v) => !v)}
            showFavoritesOnly={showFavoritesOnly}
            onResetFilters={() => {
              setSearchQuery("");
              setActiveCategory("All");
              setSelectedBrand("");
              setMinPrice("");
              setMaxPrice("");
              setSortBy("featured");
              setInStockOnly(false);
              setOnSaleOnly(false);
              setShowFavoritesOnly(false);
            }}
            products={filteredProducts}
            recentlyViewed={recentlyViewedProducts}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onOpenProduct={handleOpenProduct}
            onAddToCart={(p) => handleAddToCart(p)}
            showHeroBanner={sfCan("storefront.hero_banner")}
            showFavorites={sfCan("storefront.favorites")}
            showCart={sfCan("storefront.cart_checkout")}
          />
        )}
      </div>

      <StorefrontFooter store={store} storeSlug={effectiveSlug} isDark={isDark} isAr={isAr} />

      <ProductDetailSheet
        isOpen={Boolean(selectedProduct)}
        onClose={() => setSelectedProduct(null)}
        product={selectedProduct}
        store={store}
        storeSlug={effectiveSlug}
        currency={store.currency}
        isDark={isDark}
        isAr={isAr}
        isFavorite={Boolean(selectedProduct && favorites.includes(selectedProduct.id))}
        onToggleFavorite={sfCan("storefront.favorites") ? handleToggleFavorite : undefined}
        onAddToCart={(prod, variant) => {
          handleAddToCart(prod, variant);
          setSelectedProduct(null);
          setIsCartOpen(true);
        }}
        onQuickBuy={(prod, variant) => {
          handleAddToCart(prod, variant);
          setSelectedProduct(null);
          trackStorefrontEvent(store.id, { eventType: "checkout_start" });
          setIsCheckoutOpen(true);
        }}
      />

      <StorefrontCartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        isDark={isDark}
        isAr={isAr}
        store={store}
        cart={cart}
        currency={store.currency}
        promoCode={promoCode}
        promoDiscount={promoDiscount}
        promoMessage={promoMessage}
        onApplyPromo={handleApplyPromo}
        onClearPromo={() => {
          setPromoCode("");
          setPromoDiscount(0);
          setPromoMessage("");
        }}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          trackStorefrontEvent(store.id, { eventType: "checkout_start" });
          setIsCheckoutOpen(true);
        }}
      />

      <StorefrontCheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        isDark={isDark}
        isAr={isAr}
        store={store}
        storeSlug={effectiveSlug}
        cart={cart}
        promoCode={promoCode}
        promoDiscount={promoDiscount}
        onOrderComplete={handleOrderComplete}
        onOpenOrders={() => setIsOrdersOpen(true)}
      />

      <StorefrontOrdersModal
        isOpen={isOrdersOpen}
        onClose={() => setIsOrdersOpen(false)}
        isDark={isDark}
        isAr={isAr}
        storeId={store.id}
        initialTrackNumber={urlTrackOrder}
        orders={orders}
        onCancelOrder={handleCancelOrderLocal}
        onUpdateOrderStatus={handleUpdateOrderStatus}
      />

      <StorefrontSwitcherModal
        isOpen={isSwitcherOpen}
        onClose={() => setIsSwitcherOpen(false)}
        isDark={isDark}
        isAr={isAr}
        stores={directory}
        currentStoreId={store.id}
        onSelectStore={handleSwitchStore}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-[var(--radius-md)] bg-[var(--store-accent,var(--color-primary))] text-white text-xs font-semibold shadow-[var(--shadow-pop)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}