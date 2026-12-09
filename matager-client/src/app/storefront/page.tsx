"use client";

import React, { useState, useEffect, useMemo, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useTheme } from "@/theme/useTheme";
import { useDashboardLanguage } from "@/lib/i18n";
import { useAuth } from "@/context/AuthContext";
import { ProductDetailSheet } from "@/components/storefront/ProductDetailSheet";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontCatalog } from "@/components/storefront/StorefrontCatalog";
import { StorefrontCartDrawer } from "@/components/storefront/StorefrontCartDrawer";
import { StorefrontCheckoutModal } from "@/components/storefront/StorefrontCheckoutModal";
import { StorefrontOrdersModal } from "@/components/storefront/StorefrontOrdersModal";
import { StorefrontSwitcherModal } from "@/components/storefront/StorefrontSwitcherModal";
import {
  fetchLiveStorefront,
  fetchPublicStoresDirectory,
  validateStorefrontPromo,
} from "@/components/storefront/storefront-service";
import type {
  StorefrontDirectoryItem,
  StorefrontOrder,
  StorefrontProduct,
  StorefrontSortOption,
  StorefrontStore,
  UniversalCart,
} from "@/components/storefront/types";

const CART_STORAGE_KEY = "matager_universal_cart";
const FAVORITES_STORAGE_KEY = "matager_storefront_favorites";
const ORDERS_STORAGE_KEY = "matager_storefront_orders";

const EMPTY_STORE: StorefrontStore = {
  id: "",
  name: "Matager Store",
  currency: "EGP",
  products: [],
  isLiveBackend: false,
};

function StorefrontWorkspace() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme !== "light";
  const { locale, toggleLocale } = useDashboardLanguage();
  const isAr = locale === "ar";
  const { activeStoreId, isLoading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();

  const urlStoreKey = searchParams.get("storeId") || searchParams.get("store") || "";

  // Store directory & active store state
  const [directory, setDirectory] = useState<StorefrontDirectoryItem[]>([]);
  const [store, setStore] = useState<StorefrontStore>(EMPTY_STORE);
  const [loadingStore, setLoadingStore] = useState(true);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [sortBy, setSortBy] = useState<StorefrontSortOption>("featured");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);

  // Shopping & modal state
  const [cart, setCart] = useState<UniversalCart>({});
  const [favorites, setFavorites] = useState<string[]>([]);
  const [orders, setOrders] = useState<StorefrontOrder[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<StorefrontProduct | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isOrdersOpen, setIsOrdersOpen] = useState(false);
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  // Promo state
  const [promoCode, setPromoCode] = useState("");
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoMessage, setPromoMessage] = useState("");

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  // Load persisted cart, favorites, orders on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedCart = localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) setCart(JSON.parse(savedCart));
    } catch {}
    try {
      const savedFavs = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (savedFavs) setFavorites(JSON.parse(savedFavs));
    } catch {}
    try {
      const savedOrders = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (savedOrders) setOrders(JSON.parse(savedOrders));
    } catch {}
  }, []);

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

  // Determine effective store key (URL param -> authenticated merchant's active store -> first public store)
  const resolvedStoreKey = useMemo(() => {
    if (urlStoreKey) return urlStoreKey;
    if (authLoading) return "";
    if (activeStoreId) return activeStoreId;
    if (directory.length > 0) return directory[0].id;
    return "peacock_store";
  }, [urlStoreKey, authLoading, activeStoreId, directory]);

  // Fetch live storefront whenever resolvedStoreKey changes
  useEffect(() => {
    if (!resolvedStoreKey) return;
    let alive = true;
    setLoadingStore(true);
    setActiveCategory("All");

    fetchLiveStorefront(resolvedStoreKey)
      .then((loaded) => {
        if (!alive) return;
        setStore(loaded);
        if (typeof window !== "undefined") {
          localStorage.setItem("matager_active_store_id", loaded.id);
        }
      })
      .catch(() => null)
      .finally(() => {
        if (alive) setLoadingStore(false);
      });

    return () => {
      alive = false;
    };
  }, [resolvedStoreKey]);

  // Persist cart & broadcast sync
  const persistCart = useCallback((nextCart: UniversalCart) => {
    setCart(nextCart);
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(nextCart));
    } catch {}
    try {
      if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        const bc = new BroadcastChannel("matager_pos_sync");
        bc.postMessage({ type: "CART_UPDATED" });
        bc.close();
      }
    } catch {}
  }, []);

  const sfCan = useCallback(
    (key: string) => {
      if (!store.storefrontFeatures) return true;
      return store.storefrontFeatures[key] !== false;
    },
    [store.storefrontFeatures],
  );

  // Derived categories & filtered products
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
    let list = effectiveProducts.filter((p) => {
      if (activeCategory !== "All" && p.category !== activeCategory) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (showFavoritesOnly && !favorites.includes(p.id)) return false;
      if (q) {
        const hay = `${p.title} ${p.category} ${p.brand || ""} ${p.sku || ""}`.toLowerCase();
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
    }

    return list;
  }, [store.products, activeCategory, inStockOnly, showFavoritesOnly, favorites, searchQuery, sortBy]);

  // Cart totals
  const cartCount = useMemo(
    () =>
      Object.values(cart).reduce(
        (sum, grp) => sum + grp.items.reduce((s, it) => s + it.qty, 0),
        0,
      ),
    [cart],
  );
  const cartSubtotal = useMemo(
    () => Object.values(cart).reduce((sum, grp) => sum + grp.subtotal, 0),
    [cart],
  );

  // Cart & favorite handlers
  const handleToggleFavorite = useCallback(
    (productId: string) => {
      setFavorites((prev) => {
        const exists = prev.includes(productId);
        const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
        try {
          localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
        } catch {}
        showToast(
          exists
            ? isAr
              ? "تمت الإزالة من المفضلة"
              : "Removed from favorites"
            : isAr
              ? "تمت الإضافة للمفضلة"
              : "Added to favorites",
        );
        return next;
      });
    },
    [isAr, showToast],
  );

  const handleAddToCart = useCallback(
    (product: StorefrontProduct, variant?: { size?: string; color?: string }) => {
      if (product.stock <= 0) return;
      const targetStoreId = product.storeId || store.id;
      const targetStoreName = product.storeName || store.name;
      const itemCurrency = product.currency || store.currency;
      const itemSku =
        variant?.size || variant?.color
          ? `${product.id}_${variant?.size || ""}_${variant?.color || ""}`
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
        const nextQty = Math.min(product.stock, existing.qty + 1);
        items[existingIdx] = { ...existing, qty: nextQty };
      } else {
        items.push({
          id: product.id,
          sku: itemSku,
          title: product.title,
          price: product.price,
          image: product.image,
          qty: 1,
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
      showToast(isAr ? `تمت إضافة "${product.title}" للسلة` : `"${product.title}" added to cart`);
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
      if (res.valid && res.discountAmount > 0) {
        setPromoCode(res.code);
        setPromoDiscount(res.discountAmount);
        setPromoMessage(
          isAr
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
      } catch {}
      persistCart({});
      setPromoCode("");
      setPromoDiscount(0);
      setPromoMessage("");

      // Notify any open POS terminal tabs in real time
      try {
        if (typeof window !== "undefined" && "BroadcastChannel" in window) {
          const bc = new BroadcastChannel("matager_pos_sync");
          bc.postMessage({
            type: "ONLINE_FASTCART_ORDER",
            order: {
              id: order.orderNumber,
              orderNumber: order.orderNumber,
              customerName: order.customerName,
              customer_name: order.customerName,
              customerPhone: order.customerPhone,
              totalAmount: order.totalAmount,
              amount: order.totalAmount,
              currency: order.currency,
              status: "PENDING",
            },
          });
          bc.close();
        }
      } catch {}
    },
    [orders, persistCart],
  );

  const handleCancelOrder = useCallback(
    (orderId: string) => {
      const next = orders.map((o) => (o.id === orderId ? { ...o, status: "Cancelled" } : o));
      setOrders(next);
      try {
        localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      showToast(isAr ? "تم إلغاء الطلب" : "Order cancelled");
    },
    [orders, isAr, showToast],
  );

  const handleSwitchStore = useCallback(
    (targetId: string) => {
      const params = new URLSearchParams(window.location.search);
      params.set("storeId", targetId);
      router.push(`/storefront?${params.toString()}`);
    },
    [router],
  );

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className={`min-h-screen transition-colors duration-200 ${
        isDark ? "bg-[#040507] text-white" : "bg-slate-50 text-slate-900"
      }`}
    >
      <StorefrontHeader
        store={store}
        isDark={isDark}
        isAr={isAr}
        searchQuery={sfCan("storefront.search") ? searchQuery : ""}
        onSearchChange={(q) => {
          if (sfCan("storefront.search")) setSearchQuery(q);
        }}
        cartCount={sfCan("storefront.cart_checkout") ? cartCount : 0}
        favoritesCount={sfCan("storefront.favorites") ? favorites.length : 0}
        ordersCount={sfCan("storefront.order_tracking") ? orders.length : 0}
        showFavoritesOnly={sfCan("storefront.favorites") ? showFavoritesOnly : false}
        onToggleFavoritesOnly={() => {
          if (sfCan("storefront.favorites")) setShowFavoritesOnly((v) => !v);
        }}
        onOpenCart={() => {
          if (sfCan("storefront.cart_checkout")) setIsCartOpen(true);
        }}
        onOpenOrders={() => {
          if (sfCan("storefront.order_tracking")) setIsOrdersOpen(true);
        }}
        onOpenStoreSwitcher={() => {
          if (sfCan("storefront.store_switcher")) setIsSwitcherOpen(true);
        }}
        onToggleTheme={toggleTheme}
        onToggleLocale={toggleLocale}
      />

      {!sfCan("storefront.enabled") ? (
        <div className="max-w-lg mx-auto my-20 p-8 rounded-2xl border border-white/10 bg-white/[0.03] text-center space-y-3">
          <h2 className="text-lg font-bold">
            {isAr ? "المتجر غير متاح مؤقتاً" : "Storefront Temporarily Unavailable"}
          </h2>
          <p className="text-xs opacity-70">
            {isAr
              ? "قام مالك المتجر بتعطيل عرض المتجر الإلكتروني مؤقتاً."
              : "The merchant has temporarily paused public storefront access."}
          </p>
        </div>
      ) : (
        <StorefrontCatalog
          store={store}
          loading={loadingStore}
          isDark={isDark}
          isAr={isAr}
          categories={categories}
          activeCategory={activeCategory}
          onSelectCategory={setActiveCategory}
          sortBy={sortBy}
          onSortChange={setSortBy}
          inStockOnly={inStockOnly}
          onToggleInStockOnly={() => setInStockOnly((v) => !v)}
          showFavoritesOnly={showFavoritesOnly}
          onResetFilters={() => {
            setSearchQuery("");
            setActiveCategory("All");
            setSortBy("featured");
            setInStockOnly(false);
            setShowFavoritesOnly(false);
          }}
          products={filteredProducts}
          favorites={favorites}
          onToggleFavorite={(id) => {
            if (sfCan("storefront.favorites")) handleToggleFavorite(id);
          }}
          onOpenProduct={(p) => setSelectedProduct(p)}
          onAddToCart={(p) => {
            if (sfCan("storefront.cart_checkout")) handleAddToCart(p);
          }}
        />
      )}

      {/* Product Detail Sheet */}
      <ProductDetailSheet
        isOpen={Boolean(selectedProduct)}
        onClose={() => setSelectedProduct(null)}
        product={selectedProduct}
        currency={store.currency}
        isAr={isAr}
        onAddToCart={(prod, variant) => {
          handleAddToCart(prod as unknown as StorefrontProduct, variant);
          setSelectedProduct(null);
          setIsCartOpen(true);
        }}
        onQuickBuy={(prod, variant) => {
          handleAddToCart(prod as unknown as StorefrontProduct, variant);
          setSelectedProduct(null);
          setIsCheckoutOpen(true);
        }}
      />

      {/* Cart Slide-Over Drawer */}
      <StorefrontCartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        isDark={isDark}
        isAr={isAr}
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
          setIsCheckoutOpen(true);
        }}
      />

      {/* Checkout Modal */}
      <StorefrontCheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        isDark={isDark}
        isAr={isAr}
        store={store}
        cart={cart}
        promoCode={promoCode}
        promoDiscount={promoDiscount}
        onOrderComplete={handleOrderComplete}
        onOpenOrders={() => setIsOrdersOpen(true)}
      />

      {/* Orders & Tracking Modal */}
      <StorefrontOrdersModal
        isOpen={isOrdersOpen}
        onClose={() => setIsOrdersOpen(false)}
        isDark={isDark}
        isAr={isAr}
        orders={orders}
        onCancelOrder={handleCancelOrder}
      />

      {/* Store Switcher Modal */}
      <StorefrontSwitcherModal
        isOpen={isSwitcherOpen}
        onClose={() => setIsSwitcherOpen(false)}
        isDark={isDark}
        isAr={isAr}
        stores={directory}
        currentStoreId={store.id}
        onSelectStore={handleSwitchStore}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0083FE] text-white text-xs font-bold shadow-xl shadow-blue-500/30">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function StorefrontPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#040507] text-white flex items-center justify-center text-xs">
          Loading Matager Storefront...
        </div>
      }
    >
      <StorefrontWorkspace />
    </Suspense>
  );
}
