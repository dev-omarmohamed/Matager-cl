"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BarChart3,
  Barcode,
  Camera,
  Clock,
  Globe,
  History,
  LayoutDashboard,
  LogOut,
  Minus,
  Moon,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Smartphone,
  Star,
  Sun,
  Tag,
  Trash2,
  User,
  Wallet,
  Wifi,
  WifiOff,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useDashboardLanguage } from "@/lib/i18n";
import { useTheme } from "@/theme/useTheme";
import {
  generateIdempotencyKey,
  isPosEligibleChannel,
  normalizePosProduct,
  posApi,
  PosCustomer,
  PosHeldCart,
  posOfflineStorage,
  PosPaymentAllocationInput,
  PosProduct,
  PosProductVariant,
  PosReceiptPayload,
  PosSettings,
  PosShift,
  PosTerminal,
  QueuedOfflineTransaction,
} from "@/lib/pos-api";
import { apiClient } from "@/lib/api-client";
import { studioApi, type StudioPosConfig, type StudioPosQuickTile } from "@/lib/studio-api";
import { fetchCashierStoreProducts } from "@/lib/cashier-service";
import { PosCheckoutModal } from "./PosCheckoutModal";
import { PosCustomerModal } from "./PosCustomerModal";
import { PosReceiptModal } from "./PosReceiptModal";
import { PosReportsModal } from "./PosReportsModal";
import { PosShiftModal } from "./PosShiftModal";
import { PosTransactionsModal } from "./PosTransactionsModal";
import { barcodeApi, type ScanSource } from "@/lib/barcode-api";
import { useKeyboardWedgeScanner } from "@/hooks/useKeyboardWedgeScanner";
import { useRemotePhoneScanner } from "@/hooks/useRemotePhoneScanner";
import { UniversalScannerModal } from "@/components/barcode/UniversalScannerModal";
import { PhoneScannerPairingModal } from "@/components/barcode/PhoneScannerPairingModal";

interface CartLine {
  key: string;
  product: PosProduct;
  variant: PosProductVariant | null;
  unitOfMeasure: string;
  conversionFactor: number;
  unitPrice: number;
  quantity: number;
  discountPercent: number;
  note: string;
}

interface ActiveCart {
  id: string;
  label: string;
  items: CartLine[];
  customer: PosCustomer | null;
  promoCode: string;
  promoDiscountAmount: number;
  cartDiscountPercent: number;
  notes: string;
}

const DEFAULT_SETTINGS: PosSettings = {
  enabled: true,
  defaultBranchId: null,
  defaultTerminalId: null,
  defaultCurrency: "EGP",
  defaultLanguage: "ar",
  taxInclusive: false,
  taxRate: 14,
  cashRounding: "NONE",
  requireOpenShift: true,
  requireCustomer: false,
  allowAnonymousSales: true,
  allowNegativeStock: false,
  allowSuspendedSales: true,
  allowSplitPayments: true,
  allowCustomerCredit: false,
  allowCashierDiscounts: true,
  maxCashierDiscountPercent: 10,
  allowPriceOverride: true,
  requireApprovalForPriceOverride: true,
  requireApprovalForReturns: true,
  returnApprovalThreshold: 500,
  allowNoReceiptReturns: false,
  enforceBranchInventory: false,
  allowOfflineCashCheckout: true,
  maxOfflineOrderTotal: 5000,
  cashVarianceThreshold: 50,
  requireApprovalOnVariance: true,
  loyaltyEnabled: true,
  loyaltyPointsPerCurrency: 0.1,
  loyaltyPointValue: 1,
  receiptPaperWidth: "80mm",
  autoPrintReceipt: false,
  showTaxOnReceipt: true,
  showQrOnReceipt: true,
  receiptHeader: "",
  receiptHeaderAr: "",
  receiptFooter: "Thank you for shopping with us!",
  receiptFooterAr: "شكراً لتسوقكم معنا!",
  returnPolicy: "",
  returnPolicyAr: "",
  taxRegistrationNumber: "",
  tenders: {
    cash: true,
    card: true,
    kashier: true,
    wallet: true,
    instapay: true,
    bankTransfer: true,
    storeCredit: true,
    deferredCredit: false,
  },
};

function mergeStudioConfigIntoPosSettings(
  base: PosSettings,
  studioCfg: StudioPosConfig | null,
): PosSettings {
  if (!studioCfg) return base;
  const methods = new Set(
    Array.isArray(studioCfg.enabledPaymentMethods) && studioCfg.enabledPaymentMethods.length > 0
      ? studioCfg.enabledPaymentMethods
      : ["CASH"],
  );
  const actions = studioCfg.enabledActions;
  const receipt = studioCfg.receipt;
  return {
    ...base,
    autoPrintReceipt: Boolean(studioCfg.autoPrintReceipt),
    maxCashierDiscountPercent: Number(
      studioCfg.maxCashierDiscountPercent ?? base.maxCashierDiscountPercent,
    ),
    allowCashierDiscounts: actions ? actions.applyDiscount !== false : base.allowCashierDiscounts,
    allowSplitPayments: actions
      ? actions.splitPayment !== false && (methods.has("SPLIT") || methods.size > 1)
      : base.allowSplitPayments,
    allowSuspendedSales: actions ? actions.holdCart !== false : base.allowSuspendedSales,
    allowPriceOverride: actions ? Boolean(actions.customPriceOverride) : base.allowPriceOverride,
    receiptPaperWidth: receipt?.paperWidth || base.receiptPaperWidth,
    showTaxOnReceipt: receipt ? receipt.showTaxBreakdown !== false : base.showTaxOnReceipt,
    showQrOnReceipt: receipt ? receipt.showQrCode !== false : base.showQrOnReceipt,
    receiptHeader: receipt?.headerEn ?? base.receiptHeader,
    receiptHeaderAr: receipt?.headerAr ?? base.receiptHeaderAr,
    receiptFooter: receipt?.footerEn ?? base.receiptFooter,
    receiptFooterAr: receipt?.footerAr ?? base.receiptFooterAr,
    returnPolicy: receipt?.legalNoticeEn ?? base.returnPolicy,
    returnPolicyAr: receipt?.legalNoticeAr ?? base.returnPolicyAr,
    tenders: {
      ...base.tenders,
      cash: methods.has("CASH"),
      card: methods.has("CARD"),
      kashier: methods.has("CARD") || methods.has("WALLET"),
      wallet: methods.has("WALLET"),
      instapay: methods.has("INSTAPAY"),
    },
  };
}

function playPosBeep() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.085);
    setTimeout(() => void ctx.close().catch(() => null), 150);
  } catch {
    // ignore audio errors
  }
}

const createBlankCart = (idx: number): ActiveCart => ({
  id: `cart_${Date.now()}_${idx}`,
  label: `#${idx}`,
  items: [],
  customer: null,
  promoCode: "",
  promoDiscountAmount: 0,
  cartDiscountPercent: 0,
  notes: "",
});

export const PosCashierWorkspace: React.FC = () => {
  const searchParams = useSearchParams();
  const { user, ownedStores, teamMemberships, activeStoreId, isLoading: authLoading, verifyCashier, logout } = useAuth();
  const { locale, dir, toggleLocale, t } = useDashboardLanguage();
  const { resolvedTheme, toggleTheme } = useTheme();
  const pt = t.pos;
  const isAr = locale === "ar";

  // Resolved storeId
  const queryStoreId = searchParams.get("storeId") || searchParams.get("store") || "";
  const storeId = useMemo(
    () =>
      queryStoreId ||
      activeStoreId ||
      ownedStores[0]?.id ||
      teamMemberships[0]?.storeId ||
      user?.storeId ||
      "",
    [queryStoreId, activeStoreId, ownedStores, teamMemberships, user],
  );

  // Auth / Gate State
  const [authMode, setAuthMode] = useState<"pin" | "password">("pin");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginSecret, setLoginSecret] = useState("");
  const [loginStoreInput, setLoginStoreInput] = useState(queryStoreId);
  const [rememberTerminal, setRememberTerminal] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Operational Context State
  const [settings, setSettings] = useState<PosSettings>(DEFAULT_SETTINGS);
  const [studioPosConfig, setStudioPosConfig] = useState<StudioPosConfig | null>(null);
  const [terminals, setTerminals] = useState<PosTerminal[]>([]);
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [selectedTerminalId, setSelectedTerminalId] = useState<string>("");
  const [activeShift, setActiveShift] = useState<PosShift | null>(null);
  const [openingFloatInput, setOpeningFloatInput] = useState("500");
  const [openingNotesInput, setOpeningNotesInput] = useState("");
  const [shiftReady, setShiftReady] = useState(false);

  // Catalog & Discovery
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [catalogTab, setCatalogTab] = useState<"all" | "favorites" | "recent" | "held">("all");
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [variantModalProduct, setVariantModalProduct] = useState<PosProduct | null>(null);

  // Multi-Cart State
  const [carts, setCarts] = useState<ActiveCart[]>([createBlankCart(1)]);
  const [activeCartIndex, setActiveCartIndex] = useState(0);
  const [heldCarts, setHeldCarts] = useState<PosHeldCart[]>([]);
  const [promoInput, setPromoInput] = useState("");
  const [promoError, setPromoError] = useState<string | null>(null);

  // Offline & Sync State
  const [isOnline, setIsOnline] = useState(true);
  const [offlineQueue, setOfflineQueue] = useState<QueuedOfflineTransaction[]>([]);
  const [syncingOffline, setSyncingOffline] = useState(false);

  // Modals & Toast
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [receiptModal, setReceiptModal] = useState<PosReceiptPayload | null>(null);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showTransactionsModal, setShowTransactionsModal] = useState(false);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [showReportsModal, setShowReportsModal] = useState(false);
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [showPhoneScannerModal, setShowPhoneScannerModal] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scanBufferRef = useRef<{ chars: string; lastTime: number }>({ chars: "", lastTime: 0 });

  const showToast = useCallback((type: "success" | "error" | "info", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  const hasValidPosRole = useMemo(() => {
    if (!user) return false;
    const allowed = new Set(["SUPER_ADMIN", "STORE_OWNER", "MANAGER", "CASHIER"]);
    if (allowed.has(String(user.role || "").toUpperCase())) return true;
    return teamMemberships.some(
      (m) => m.storeId === storeId && allowed.has(String(m.role || "").toUpperCase()),
    );
  }, [user, teamMemberships, storeId]);

  const isManagerOrAbove = useMemo(() => {
    if (!user) return false;
    const r = String(user.role || "").toUpperCase();
    if (r === "SUPER_ADMIN" || r === "STORE_OWNER" || r === "MANAGER" || r === "FINANCE") return true;
    return teamMemberships.some(
      (m) => m.storeId === storeId && ["MANAGER", "STORE_OWNER", "FINANCE"].includes(String(m.role || "").toUpperCase()),
    );
  }, [user, teamMemberships, storeId]);

  // Monitor Online/Offline connectivity
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    const onOnline = () => {
      setIsOnline(true);
      showToast("info", isAr ? "عاد الاتصال بالإنترنت" : "Back online");
    };
    const onOffline = () => {
      setIsOnline(false);
      showToast("error", isAr ? "انقطع الاتصال — وضع العمل المحلي مفعل" : "Offline mode enabled");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [isAr, showToast]);

  // Load persisted carts & offline queue when storeId is ready
  useEffect(() => {
    if (!storeId) return;
    const savedCarts = posOfflineStorage.loadCarts<ActiveCart[]>(storeId, []);
    if (Array.isArray(savedCarts) && savedCarts.length > 0) {
      setCarts(savedCarts);
    }
    setOfflineQueue(posOfflineStorage.loadOfflineQueue(storeId));
  }, [storeId]);

  // Persist active carts on change
  useEffect(() => {
    if (!storeId) return;
    posOfflineStorage.saveCarts(storeId, carts);
  }, [storeId, carts]);

  // Bootstrap store POS settings, terminals, branches, catalog (Backend + legacy RTDB merge)
  const bootstrapStore = useCallback(async () => {
    if (!storeId || !hasValidPosRole) return;
    setCatalogLoading(true);
    try {
      const matchedStore =
        ownedStores.find((s) => s.id === storeId || s.legacyId === storeId) || ownedStores[0];

      const [storeRecord, cfg, studioCfg, terms, brs, rawBackendProds, held] = await Promise.all([
        apiClient.get<Record<string, any>>(`/stores/${encodeURIComponent(storeId)}`).catch(() => null),
        posApi.getSettings(storeId).catch(() => DEFAULT_SETTINGS),
        studioApi.getPosConfig(storeId).catch(() => null),
        posApi.listTerminals(storeId).catch(() => []),
        posApi.listBranches(storeId).catch(() => []),
        posApi.listProducts(storeId, { limit: 1000 }).catch(() => []),
        posApi.listHeldCarts(storeId).catch(() => []),
      ]);

      const rtdbUid = String(
        storeRecord?.ownerId ||
          storeRecord?.owner_id ||
          storeRecord?.legacyId ||
          matchedStore?.ownerId ||
          matchedStore?.legacyId ||
          user?.id ||
          storeId,
      );
      const legacyBundle = await fetchCashierStoreProducts(rtdbUid).catch(() => ({
        posProducts: [],
        storefrontOnlyProducts: [],
        allProducts: [],
      }));

      setStudioPosConfig(studioCfg);
      setSettings(mergeStudioConfigIntoPosSettings(cfg, studioCfg));
      setTerminals(Array.isArray(terms) ? terms : []);
      setBranches(Array.isArray(brs) ? brs : []);
      setHeldCarts(Array.isArray(held) ? held : []);

      // Unwrap array or { items } shape from backend and merge with legacy RTDB products (matching Dashboard)
      const backendArr = Array.isArray(rawBackendProds)
        ? rawBackendProds
        : Array.isArray((rawBackendProds as any)?.items)
          ? (rawBackendProds as any).items
          : [];

      const byId = new Map<string, PosProduct>();
      const bySku = new Set<string>();

      for (const raw of backendArr) {
        if (!raw || raw.deletedAt || raw.isDraft || raw.isActive === false) continue;
        const norm = normalizePosProduct(raw);
        if (!isPosEligibleChannel(norm.sellingChannel)) continue;
        byId.set(norm.id, norm);
        if (norm.sku) bySku.add(norm.sku.toLowerCase());
      }

      for (const legacy of legacyBundle.allProducts || []) {
        const norm = normalizePosProduct(legacy as unknown as Record<string, any>);
        if (!norm.id || !isPosEligibleChannel(norm.sellingChannel)) continue;
        if (byId.has(norm.id) || (norm.sku && bySku.has(norm.sku.toLowerCase()))) continue;
        byId.set(norm.id, norm);
        if (norm.sku) bySku.add(norm.sku.toLowerCase());
      }

      const prodList = Array.from(byId.values());
      if (prodList.length > 0) {
        setProducts(prodList);
        posOfflineStorage.saveCatalog(storeId, prodList);
      } else {
        setProducts(posOfflineStorage.loadCatalog(storeId));
      }

      const defaultTerm =
        terms.find((tm) => tm.id === cfg.defaultTerminalId) ||
        terms.find((tm) => tm.status === "ACTIVE") ||
        terms[0];
      if (defaultTerm && !selectedTerminalId) {
        setSelectedTerminalId(defaultTerm.id);
        setSelectedBranchId(defaultTerm.branchId || brs[0]?.id || "");
        const existingOpen = await posApi.getActiveShift(storeId, defaultTerm.id).catch(() => null);
        if (existingOpen && existingOpen.status === "OPEN") {
          setActiveShift(existingOpen);
          setShiftReady(true);
        } else if (!cfg.requireOpenShift) {
          setShiftReady(true);
        }
      } else if (!cfg.requireOpenShift) {
        setShiftReady(true);
      }
    } catch {
      const cached = posOfflineStorage.loadCatalog(storeId);
      if (cached.length > 0) setProducts(cached);
    } finally {
      setCatalogLoading(false);
    }
  }, [storeId, hasValidPosRole, selectedTerminalId, ownedStores, user]);

  useEffect(() => {
    void bootstrapStore();
  }, [bootstrapStore]);

  // Live propagation of Studio POS Designer changes via BroadcastChannel, localStorage, and window focus
  useEffect(() => {
    if (!storeId || !hasValidPosRole || typeof window === "undefined") return;

    const applyIncoming = (nextCfg: StudioPosConfig, notify = false) => {
      setStudioPosConfig(nextCfg);
      setSettings((prev) => mergeStudioConfigIntoPosSettings(prev, nextCfg));
      if (notify) {
        showToast(
          "info",
          isAr ? "تم تحديث إعدادات نقطة البيع من الاستوديو" : "POS configuration updated from Studio",
        );
      }
    };

    const refreshPosConfigFromServer = async () => {
      try {
        const [freshSettings, freshStudio] = await Promise.all([
          posApi.getSettings(storeId).catch(() => null),
          studioApi.getPosConfig(storeId).catch(() => null),
        ]);
        if (freshStudio) {
          setStudioPosConfig(freshStudio);
        }
        if (freshSettings || freshStudio) {
          setSettings((prev) =>
            mergeStudioConfigIntoPosSettings(freshSettings || prev, freshStudio),
          );
        }
      } catch {
        // ignore transient refresh errors
      }
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel("matager_pos_config_sync");
        channel.onmessage = (event) => {
          const data = event.data as { type?: string; storeId?: string; config?: StudioPosConfig } | null;
          if (data?.type === "POS_CONFIG_UPDATED" && data.storeId === storeId && data.config) {
            applyIncoming(data.config, true);
          }
        };
      } catch {
        channel = null;
      }
    }

    const storageKey = `matager_pos_studio_cfg_${storeId}`;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== storageKey || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as { config?: StudioPosConfig };
        if (parsed?.config) {
          applyIncoming(parsed.config, true);
        }
      } catch {
        // ignore malformed storage payloads
      }
    };

    const onFocus = () => {
      void refreshPosConfigFromServer();
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
      try {
        channel?.close();
      } catch {
        // ignore
      }
    };
  }, [storeId, hasValidPosRole, isAr, showToast]);

  // Sync offline queue automatically when returning online
  const handleSyncOfflineQueue = useCallback(async () => {
    if (!storeId || !selectedTerminalId || offlineQueue.length === 0 || !isOnline) return;
    setSyncingOffline(true);
    try {
      const res = await posApi.syncOfflineBatch(storeId, {
        terminalId: selectedTerminalId,
        shiftId: activeShift?.id,
        transactions: offlineQueue.map((q) => q.payload),
      });
      const syncedIds = new Set(res.synced.map((s) => s.offlineClientId));
      const remaining = offlineQueue
        .filter((q) => !syncedIds.has(q.id))
        .map((q) => {
          const conflict = res.conflicts.find((c) => c.offlineClientId === q.id);
          return conflict ? { ...q, lastError: conflict.reason } : q;
        });
      setOfflineQueue(remaining);
      posOfflineStorage.saveOfflineQueue(storeId, remaining);
      if (res.synced.length > 0) {
        showToast(
          "success",
          isAr
            ? `تمت مزامنة ${res.synced.length} فاتورة بنجاح`
            : `Synced ${res.synced.length} offline transaction(s)`,
        );
        void bootstrapStore();
      }
      if (res.conflicts.length > 0) {
        showToast(
          "error",
          isAr
            ? `يوجد ${res.conflicts.length} فاتورة بها تعارض في المخزون`
            : `${res.conflicts.length} transaction(s) had sync conflicts`,
        );
      }
    } catch (err: any) {
      showToast("error", err?.message || "Offline sync failed");
    } finally {
      setSyncingOffline(false);
    }
  }, [storeId, selectedTerminalId, activeShift?.id, offlineQueue, isOnline, isAr, showToast, bootstrapStore]);

  useEffect(() => {
    if (isOnline && offlineQueue.length > 0 && shiftReady) {
      void handleSyncOfflineQueue();
    }
  }, [isOnline, offlineQueue.length, shiftReady, handleSyncOfflineQueue]);

  // Active cart helpers
  const activeCart = carts[activeCartIndex] || carts[0] || createBlankCart(1);
  const updateActiveCart = useCallback(
    (updater: (cart: ActiveCart) => ActiveCart) => {
      setCarts((prev) =>
        prev.map((c, idx) => (idx === activeCartIndex ? updater(c) : c)),
      );
    },
    [activeCartIndex],
  );

  // Add product to cart (supports variants & unit conversions)
  const addLineToCart = useCallback(
    (
      product: PosProduct,
      variant: PosProductVariant | null = null,
      unitOfMeasure = product.unitOfMeasure || "piece",
    ) => {
      const uc = Array.isArray(product.unitConversions)
        ? product.unitConversions.find((u) => u.unit.toLowerCase() === unitOfMeasure.toLowerCase())
        : undefined;
      const factor = uc?.factor || 1;
      const basePrice =
        variant && typeof variant.price === "number" ? variant.price : Number(product.price || 0);
      const promoPct = Number(product.promoDiscountPercent || 0);
      const effBase = promoPct > 0 ? Math.round(basePrice * (1 - promoPct / 100) * 100) / 100 : basePrice;
      const unitPrice =
        typeof uc?.price === "number" ? uc.price : Math.round(effBase * factor * 100) / 100;

      const key = `${product.id}::${variant?.id || variant?.sku || ""}::${unitOfMeasure}`;

      updateActiveCart((cart) => {
        const idx = cart.items.findIndex((i) => i.key === key);
        if (idx >= 0) {
          const next = [...cart.items];
          next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
          return { ...cart, items: next };
        }
        return {
          ...cart,
          items: [
            ...cart.items,
            {
              key,
              product,
              variant,
              unitOfMeasure,
              conversionFactor: factor,
              unitPrice,
              quantity: 1,
              discountPercent: 0,
              note: "",
            },
          ],
        };
      });

      setRecentIds((prev) => [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 12));
      if (studioPosConfig?.enableSoundFeedback) {
        playPosBeep();
      }
      if (studioPosConfig?.enableBarcodeFocusLock) {
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    },
    [updateActiveCart, studioPosConfig?.enableSoundFeedback, studioPosConfig?.enableBarcodeFocusLock],
  );

  const handleProductClick = (product: PosProduct) => {
    const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
    const hasUnits = Array.isArray(product.unitConversions) && product.unitConversions.length > 0;
    if (hasVariants || hasUnits) {
      setVariantModalProduct(product);
      return;
    }
    addLineToCart(product, null, product.unitOfMeasure || "piece");
  };

  // Unified Barcode & QR scan handler (local fast-path + centralized backend scan processor)
  const handleBarcodeScan = useCallback(
    async (rawCode: string, source: ScanSource = "KEYBOARD_WEDGE") => {
      const code = rawCode.trim();
      if (!code || !storeId) return;
      const lower = code.toLowerCase();

      // Local fast-path (supports product barcode/SKU, variant barcode/SKU, and unitConversions barcode)
      if (!code.startsWith("MTG1.") && !/^https?:\/\//i.test(code)) {
        for (const p of products) {
          if (
            String(p.barcode || "").toLowerCase() === lower ||
            String(p.sku || "").toLowerCase() === lower ||
            (Array.isArray(p.barcodes) && p.barcodes.some((b) => String(b).toLowerCase() === lower))
          ) {
            addLineToCart(p);
            const msg = `${isAr ? "تمت الإضافة:" : "Added:"} ${isAr ? p.nameAr || p.name : p.name}`;
            showToast("success", msg);
            return msg;
          }
          if (Array.isArray(p.variants)) {
            const vMatch = p.variants.find(
              (v) =>
                String(v?.barcode || "").toLowerCase() === lower ||
                String(v?.sku || "").toLowerCase() === lower,
            );
            if (vMatch) {
              addLineToCart(p, vMatch);
              const msg = `${isAr ? "تمت الإضافة:" : "Added:"} ${isAr ? p.nameAr || p.name : p.name} (${vMatch.label || vMatch.sku || ""})`;
              showToast("success", msg);
              return msg;
            }
          }
          if (Array.isArray(p.unitConversions)) {
            const ucMatch = p.unitConversions.find(
              (uc) => uc?.barcode && String(uc.barcode).toLowerCase() === lower,
            );
            if (ucMatch) {
              addLineToCart(p, null, ucMatch.unit);
              const msg = `${isAr ? "تمت الإضافة:" : "Added:"} ${isAr ? p.nameAr || p.name : p.name} (${ucMatch.unit})`;
              showToast("success", msg);
              return msg;
            }
          }
        }
      }

      if (isOnline) {
        try {
          const res = await barcodeApi.processScan(storeId, {
            rawValue: code,
            source,
            context: "POS",
            branchId: selectedBranchId || undefined,
          });
          if (res.found && res.product) {
            const normalized = normalizePosProduct(res.product as Record<string, unknown>);
            addLineToCart(
              normalized,
              (res.matchedVariant as PosProductVariant | null) || null,
              res.matchedUnit || normalized.unitOfMeasure || "piece",
            );
            const msg = `${isAr ? "تمت الإضافة:" : "Added:"} ${isAr ? normalized.nameAr || normalized.name : normalized.name}`;
            showToast(res.warnings.length > 0 ? "info" : "success", res.warnings.length > 0 ? `${msg} — ${res.warnings[0]}` : msg);
            return msg;
          }
        } catch {
          // Fall back to legacy lookup endpoint if needed
          try {
            const found = await posApi.lookupBarcode(storeId, code);
            addLineToCart(found.product, found.matchedVariant, found.matchedUnit);
            const msg = `${isAr ? "تمت الإضافة:" : "Added:"} ${found.product.name}`;
            showToast("success", msg);
            return msg;
          } catch {
            // Fall through to error toast
          }
        }
      }
      const errMsg = `${pt.barcodeNotFound}: ${code}`;
      showToast("error", errMsg);
      throw new Error(errMsg);
    },
    [storeId, products, isOnline, selectedBranchId, addLineToCart, showToast, isAr, pt.barcodeNotFound],
  );

  // Centralized USB/Bluetooth HID keyboard-wedge scanner hook
  useKeyboardWedgeScanner({
    enabled: shiftReady && !showCameraScanner,
    terminator: "BOTH",
    onScan: (code) => {
      void handleBarcodeScan(code, "KEYBOARD_WEDGE").catch(() => null);
    },
  });

  // Centralized Wireless Smartphone Scanner hook
  const phoneScanner = useRemotePhoneScanner({
    storeId: shiftReady ? storeId : null,
    context: "POS",
    branchId: selectedBranchId || null,
    terminalId: selectedTerminalId || null,
    onRemoteScan: (scan) => {
      if (scan.normalizedValue) {
        void handleBarcodeScan(scan.normalizedValue, "PHONE_REMOTE").catch(() => null);
      }
    },
  });

  // Global Keyboard Shortcuts
  useEffect(() => {
    if (!shiftReady) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");

      if (e.key === "Escape") {
        setShowCheckout(false);
        setShowShiftModal(false);
        setShowTransactionsModal(false);
        setShowCustomerModal(false);
        setShowReportsModal(false);
        setShowCameraScanner(false);
        setShowPhoneScannerModal(false);
        setVariantModalProduct(null);
        return;
      }
      if (e.key === "/" && !inInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.key === "F2") {
        e.preventDefault();
        if (activeCart.items.length > 0) void handleHoldCurrentCart();
        return;
      }
      if (e.key === "F4") {
        e.preventDefault();
        setShowCustomerModal(true);
        return;
      }
      if (e.key === "F9") {
        e.preventDefault();
        if (activeCart.items.length > 0) setShowCheckout(true);
        return;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shiftReady, activeCart.items.length]);

  // Local Financial Preview (mirrors backend money.util.ts; backend remains authoritative)
  const cartSummary = useMemo(() => {
    let subtotal = 0;
    let itemDiscounts = 0;
    for (const line of activeCart.items) {
      const gross = Math.round(line.unitPrice * line.quantity * 100) / 100;
      const disc = Math.round(((gross * Math.min(100, line.discountPercent || 0)) / 100) * 100) / 100;
      subtotal = Math.round((subtotal + gross) * 100) / 100;
      itemDiscounts = Math.round((itemDiscounts + disc) * 100) / 100;
    }
    const afterItems = Math.max(0, Math.round((subtotal - itemDiscounts) * 100) / 100);
    const cartDisc = Math.round(((afterItems * Math.min(100, activeCart.cartDiscountPercent || 0)) / 100) * 100) / 100;
    const promoDisc = Math.min(afterItems - cartDisc, Number(activeCart.promoDiscountAmount || 0));
    const totalDisc = Math.min(subtotal, Math.round((itemDiscounts + cartDisc + promoDisc) * 100) / 100);
    const taxableBase = Math.max(0, Math.round((subtotal - totalDisc) * 100) / 100);
    const rate = settings.taxRate > 1 ? settings.taxRate / 100 : settings.taxRate;

    let taxAmount = 0;
    let totalAmount = taxableBase;
    if (settings.taxInclusive) {
      const net = Math.round((taxableBase / (1 + rate)) * 100) / 100;
      taxAmount = Math.round((taxableBase - net) * 100) / 100;
      totalAmount = taxableBase;
    } else {
      taxAmount = Math.round(taxableBase * rate * 100) / 100;
      totalAmount = Math.round((taxableBase + taxAmount) * 100) / 100;
    }

    const manualDisc = itemDiscounts + cartDisc;
    const manualDiscPct = subtotal > 0 ? (manualDisc / subtotal) * 100 : 0;
    const pinThreshold =
      studioPosConfig?.requireManagerPinAboveDiscountPercent !== undefined
        ? Number(studioPosConfig.requireManagerPinAboveDiscountPercent)
        : Number(settings.maxCashierDiscountPercent);
    const effectiveApprovalLimit = Math.min(
      Number(settings.maxCashierDiscountPercent),
      pinThreshold,
    );
    const requiresApproval =
      manualDisc > 0 &&
      !isManagerOrAbove &&
      (!settings.allowCashierDiscounts || manualDiscPct > effectiveApprovalLimit);

    return {
      subtotal,
      itemDiscounts,
      cartDisc,
      promoDisc,
      totalDisc,
      taxAmount,
      totalAmount,
      requiresApproval,
      approvalReasons: requiresApproval ? ["DISCOUNT_LIMIT_EXCEEDED"] : [],
    };
  }, [activeCart, settings, isManagerOrAbove, studioPosConfig?.requireManagerPinAboveDiscountPercent]);

  const handleQuickTileClick = useCallback(
    (tile: StudioPosQuickTile) => {
      const label = isAr ? tile.labelAr || tile.labelEn : tile.labelEn || tile.labelAr;
      if (tile.actionType === "discount") {
        if (!settings.allowCashierDiscounts) {
          showToast("error", isAr ? "الخصومات معطلة في إعدادات نقطة البيع" : "Discounts are disabled in POS settings");
          return;
        }
        const pct = Math.max(0, Math.min(100, Number(tile.value || 0)));
        updateActiveCart((c) => ({ ...c, cartDiscountPercent: pct }));
        showToast("success", `${label} (${pct}%)`);
      } else if (tile.actionType === "note") {
        const noteText = (tile.value || label || "").trim();
        if (!noteText) return;
        updateActiveCart((c) => ({
          ...c,
          notes: c.notes ? `${c.notes} | ${noteText}` : noteText,
        }));
        showToast("info", `${isAr ? "تمت إضافة ملاحظة:" : "Note added:"} ${noteText}`);
      } else if (tile.actionType === "category") {
        const target = (tile.categoryId || tile.value || "All").trim();
        setActiveCategory(target || "All");
        setCatalogTab("all");
      } else if (tile.actionType === "product") {
        const target = (tile.productId || tile.value || "").trim().toLowerCase();
        const found = products.find(
          (p) =>
            p.id.toLowerCase() === target ||
            String(p.sku || "").toLowerCase() === target ||
            String(p.barcode || "").toLowerCase() === target,
        );
        if (found) {
          addLineToCart(found, null, found.unitOfMeasure || "piece");
          showToast("success", `${isAr ? "تمت الإضافة:" : "Added:"} ${isAr ? found.nameAr || found.name : found.name}`);
        } else {
          showToast("error", isAr ? "لم يتم العثور على المنتج المرتبط" : "Linked product not found");
        }
      }
    },
    [addLineToCart, isAr, products, settings.allowCashierDiscounts, showToast, updateActiveCart],
  );

  // Derived Studio layout & visibility controls
  const posLayoutMode = studioPosConfig?.layoutMode || "grid_left";
  const posGridCols = Math.max(2, Math.min(6, Number(studioPosConfig?.gridColumns || 4)));
  const posTileSize = studioPosConfig?.tileSize || "comfortable";
  const posShowImages = studioPosConfig?.showProductImages !== false;
  const posShowStock = studioPosConfig?.showStockBadges !== false;
  const posQuickTiles = Array.isArray(studioPosConfig?.quickTiles) ? studioPosConfig.quickTiles : [];
  const posActions = studioPosConfig?.enabledActions;
  const canHoldCart = posActions ? posActions.holdCart !== false : settings.allowSuspendedSales;
  const canLookupCustomer = posActions ? posActions.customerLookup !== false : true;
  const canReturnsExchange = posActions ? posActions.returnsExchange !== false : true;
  const canShiftSummary = posActions ? posActions.shiftSummary !== false : true;
  const gridColsClass =
    posGridCols === 2
      ? "grid-cols-2"
      : posGridCols === 3
        ? "grid-cols-2 sm:grid-cols-3"
        : posGridCols === 5
          ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
          : posGridCols === 6
            ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
            : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4";
  const tilePaddingClass =
    posTileSize === "compact" ? "p-2" : posTileSize === "touch_xl" ? "p-3.5" : "p-2.5";
  const tileImageAspectClass =
    posTileSize === "compact" ? "aspect-[16/10]" : posTileSize === "touch_xl" ? "aspect-square" : "aspect-[4/3]";

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    let list = products;
    if (catalogTab === "favorites") {
      list = list.filter((p) => favoriteIds.includes(p.id));
    } else if (catalogTab === "recent") {
      list = recentIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is PosProduct => Boolean(p));
    }
    if (activeCategory !== "All") {
      list = list.filter((p) => p.category === activeCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          String(p.name || "").toLowerCase().includes(q) ||
          String(p.nameAr || "").toLowerCase().includes(q) ||
          String(p.sku || "").toLowerCase().includes(q) ||
          String(p.barcode || "").toLowerCase().includes(q) ||
          (Array.isArray(p.barcodes) && p.barcodes.some((b) => String(b).toLowerCase().includes(q))),
      );
    }
    return list;
  }, [products, catalogTab, favoriteIds, recentIds, activeCategory, searchQuery]);

  // Actions
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const payload: Record<string, unknown> = {
        storeId: loginStoreInput.trim() || storeId || undefined,
        rememberDevice: rememberTerminal,
      };
      if (authMode === "pin") {
        payload.employeeIdOrEmail = loginIdentifier.trim();
        payload.pin = loginSecret.trim();
      } else {
        payload.email = loginIdentifier.trim();
        payload.password = loginSecret;
      }
      await verifyCashier(payload);
    } catch (err: any) {
      setAuthError(err?.message || (isAr ? "فشل تسجيل الدخول" : "Authentication failed"));
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId || !selectedTerminalId) return;
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const shift = await posApi.openShift(storeId, {
        terminalId: selectedTerminalId,
        branchId: selectedBranchId || undefined,
        openingFloat: Number(openingFloatInput || 0),
        openingNotes: openingNotesInput.trim() || undefined,
      });
      setActiveShift(shift);
      setShiftReady(true);
    } catch (err: any) {
      setAuthError(err?.message || "Failed to open shift");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleApplyPromo = async () => {
    if (!promoInput.trim() || !storeId) return;
    setPromoError(null);
    try {
      const res = await posApi.validatePromo(storeId, promoInput.trim(), cartSummary.subtotal);
      updateActiveCart((c) => ({
        ...c,
        promoCode: res.code,
        promoDiscountAmount: res.discountAmount,
      }));
      showToast("success", `${isAr ? "تم تطبيق الكود:" : "Promo applied:"} ${res.code}`);
    } catch (err: any) {
      setPromoError(err?.message || (isAr ? "كود خصم غير صالح" : "Invalid promo code"));
    }
  };

  const handleHoldCurrentCart = async () => {
    if (!storeId || activeCart.items.length === 0) return;
    try {
      const held = await posApi.holdCart(storeId, {
        terminalId: selectedTerminalId || undefined,
        branchId: selectedBranchId || undefined,
        label: activeCart.customer?.name || `Cart ${activeCart.label}`,
        customerId: activeCart.customer?.id,
        customerName: activeCart.customer?.name,
        customerPhone: activeCart.customer?.phone,
        promoCode: activeCart.promoCode || undefined,
        cartDiscountPercent: activeCart.cartDiscountPercent || 0,
        notes: activeCart.notes || undefined,
        items: activeCart.items.map((l) => ({
          productId: l.product.id,
          variantId: l.variant?.id,
          quantity: l.quantity,
          unitOfMeasure: l.unitOfMeasure,
          discountPercent: l.discountPercent || undefined,
          note: l.note || undefined,
        })),
      });
      setHeldCarts((prev) => [held, ...prev]);
      updateActiveCart(() => createBlankCart(activeCartIndex + 1));
      showToast("info", isAr ? "تم تعليق الفاتورة" : "Cart held");
    } catch (err: any) {
      showToast("error", err?.message || "Failed to hold cart");
    }
  };

  const handleResumeHeldCart = async (held: PosHeldCart) => {
    if (!storeId) return;
    try {
      await posApi.resumeHeldCart(storeId, held.id);
      setHeldCarts((prev) => prev.filter((h) => h.id !== held.id));
      const rebuiltItems: CartLine[] = [];
      for (const it of held.items) {
        const prod = products.find((p) => p.id === it.productId);
        if (!prod) continue;
        rebuiltItems.push({
          key: `${prod.id}::${it.variantId || ""}::${it.unitOfMeasure || "piece"}`,
          product: prod,
          variant: null,
          unitOfMeasure: it.unitOfMeasure || prod.unitOfMeasure || "piece",
          conversionFactor: 1,
          unitPrice: Number(prod.price || 0),
          quantity: it.quantity,
          discountPercent: it.discountPercent || 0,
          note: it.note || "",
        });
      }
      updateActiveCart((c) => ({
        ...c,
        items: rebuiltItems,
        promoCode: held.promoCode || "",
        cartDiscountPercent: held.cartDiscountPercent || 0,
        notes: held.notes || "",
      }));
      setCatalogTab("all");
    } catch (err: any) {
      showToast("error", err?.message || "Failed to resume cart");
    }
  };

  const handleConfirmCheckout = async (data: {
    payments: PosPaymentAllocationInput[];
    managerPin?: string;
    discountReason?: string;
  }) => {
    if (!storeId || !selectedTerminalId) return;
    setCheckoutSubmitting(true);
    setCheckoutError(null);

    const idemKey = generateIdempotencyKey("pos");
    const payload = {
      terminalId: selectedTerminalId,
      branchId: selectedBranchId || undefined,
      shiftId: activeShift?.id,
      customerId: activeCart.customer?.id,
      customerName: activeCart.customer?.name,
      customerPhone: activeCart.customer?.phone,
      promoCode: activeCart.promoCode || undefined,
      cartDiscountPercent: activeCart.cartDiscountPercent || undefined,
      notes: activeCart.notes || undefined,
      discountReason: data.discountReason,
      managerPin: data.managerPin,
      idempotencyKey: idemKey,
      locale,
      items: activeCart.items.map((l) => ({
        productId: l.product.id,
        variantId: l.variant?.id,
        quantity: l.quantity,
        unitOfMeasure: l.unitOfMeasure,
        discountPercent: l.discountPercent || undefined,
        note: l.note || undefined,
      })),
      payments: data.payments,
    };

    // Offline Cash-Only Safe Queueing
    if (!isOnline) {
      if (!settings.allowOfflineCashCheckout) {
        setCheckoutError(isAr ? "البيع بدون إنترنت معطل في إعدادات المتجر" : "Offline checkout is disabled");
        setCheckoutSubmitting(false);
        return;
      }
      if (cartSummary.totalAmount > settings.maxOfflineOrderTotal) {
        setCheckoutError(
          isAr
            ? `تجاوزت الفاتورة الحد الأقصى للبيع بدون إنترنت (${settings.maxOfflineOrderTotal})`
            : `Order exceeds max offline total (${settings.maxOfflineOrderTotal})`,
        );
        setCheckoutSubmitting(false);
        return;
      }
      const queued: QueuedOfflineTransaction = {
        id: idemKey,
        createdAt: new Date().toISOString(),
        totalAmount: cartSummary.totalAmount,
        payload: { ...payload, offlineClientId: idemKey, offlineCreatedAt: new Date().toISOString() },
      };
      const nextQueue = [...offlineQueue, queued];
      setOfflineQueue(nextQueue);
      posOfflineStorage.saveOfflineQueue(storeId, nextQueue);
      setShowCheckout(false);
      setCheckoutSubmitting(false);
      updateActiveCart(() => createBlankCart(activeCartIndex + 1));
      showToast("info", pt.offlineQueuedNotice);
      return;
    }

    try {
      const res = await posApi.checkout(storeId, payload);
      setShowCheckout(false);

      // If Kashier checkout session was initiated, open checkout URL in a new tab
      if (res.kashierSessions && res.kashierSessions.length > 0) {
        window.open(res.kashierSessions[0].checkoutUrl, "_blank", "noopener,noreferrer");
      }

      // Fetch authoritative bilingual receipt
      const receipt = await posApi.getReceipt(storeId, res.transaction.id).catch(() => null);
      if (receipt) {
        setReceiptModal(receipt);
      }

      updateActiveCart(() => createBlankCart(activeCartIndex + 1));
      setPromoInput("");
      void bootstrapStore();
      showToast(
        "success",
        `${isAr ? "تمت العملية بنجاح" : "Sale completed"} · ${res.transaction.receiptNumber || res.transaction.orderNumber}`,
      );
    } catch (err: any) {
      setCheckoutError(err?.message || "Checkout failed");
    } finally {
      setCheckoutSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setActiveShift(null);
    setShiftReady(false);
  };

  const currency = settings.defaultCurrency || "EGP";
  const fmt = (v: number) =>
    `${v.toLocaleString(isAr ? "ar-EG" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${currency}`;

  // ==================== LOADING & ACCESS / SHIFT GATE ====================
  if (authLoading) {
    return (
      <div dir={dir} className="h-[100dvh] flex items-center justify-center bg-[var(--color-canvas)] text-[var(--color-text-secondary)] text-sm">
        {isAr ? "جاري تحميل نقطة البيع..." : "Loading Matager POS Terminal..."}
      </div>
    );
  }

  if (!user || !hasValidPosRole || !shiftReady) {
    return (
      <div dir={dir} className="min-h-[100dvh] bg-[var(--color-canvas)] text-[var(--color-text-primary)] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-6 shadow-[var(--shadow-pop)] space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold">{pt.title}</h1>
              <p className="text-xs text-[var(--color-text-muted)]">{pt.subtitle}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleLocale}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] text-xs font-semibold"
              >
                {isAr ? "EN" : "العربية"}
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="p-1.5 rounded-lg border border-[var(--color-border)]"
              >
                {resolvedTheme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-xs">
              {authError}
            </div>
          )}

          {!user || !hasValidPosRole ? (
            <form onSubmit={handleLoginSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setAuthMode("pin")}
                  className={`py-2 rounded-lg text-xs font-semibold ${
                    authMode === "pin" ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)]"
                  }`}
                >
                  {isAr ? "دخول برقم الكاشير (PIN)" : "Employee PIN"}
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("password")}
                  className={`py-2 rounded-lg text-xs font-semibold ${
                    authMode === "password" ? "bg-[var(--color-primary)] text-white" : "text-[var(--color-text-muted)]"
                  }`}
                >
                  {isAr ? "البريد وكلمة المرور" : "Email & Password"}
                </button>
              </div>

              {!storeId && (
                <input
                  type="text"
                  value={loginStoreInput}
                  onChange={(e) => setLoginStoreInput(e.target.value)}
                  placeholder={isAr ? "معرّف المتجر (اختياري)" : "Store ID or slug (optional)"}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-sm"
                />
              )}

              <input
                type="text"
                required
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                placeholder={authMode === "pin" ? (isAr ? "رقم الموظف أو البريد" : "Employee ID or Email") : (isAr ? "البريد الإلكتروني" : "Email address")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-sm"
              />

              <input
                type="password"
                required
                inputMode={authMode === "pin" ? "numeric" : "text"}
                value={loginSecret}
                onChange={(e) => setLoginSecret(e.target.value)}
                placeholder={authMode === "pin" ? (isAr ? "الرقم السري (4-8 أرقام)" : "Cashier PIN (4-8 digits)") : (isAr ? "كلمة المرور" : "Password")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-sm"
              />

              <label className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
                <input
                  type="checkbox"
                  checked={rememberTerminal}
                  onChange={(e) => setRememberTerminal(e.target.checked)}
                />
                <span>{isAr ? "تذكر هذا الجهاز كنقطة بيع مخصصة (30 يوم)" : "Remember this dedicated terminal (30 days)"}</span>
              </label>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] text-white text-sm font-bold"
              >
                {authSubmitting ? (isAr ? "جاري التحقق..." : "Verifying...") : (isAr ? "دخول إلى نقطة البيع" : "Sign In to POS")}
              </button>
            </form>
          ) : (
            <form onSubmit={handleOpenShift} className="space-y-4">
              <div className="p-3 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border)] text-xs flex items-center justify-between">
                <span>
                  {pt.cashier}: <strong>{user.name || user.email}</strong>
                </span>
                <button type="button" onClick={handleSignOut} className="text-[var(--color-status-red)] font-semibold">
                  {pt.signOut}
                </button>
              </div>

              {branches.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    {pt.selectBranch}
                  </label>
                  <select
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-sm"
                  >
                    <option value="">{isAr ? "الفرع الرئيسي" : "Main Branch"}</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  {pt.selectTerminal}
                </label>
                <select
                  required
                  value={selectedTerminalId}
                  onChange={(e) => setSelectedTerminalId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-sm"
                >
                  {terminals.map((tm) => (
                    <option key={tm.id} value={tm.id}>
                      {tm.name} ({tm.branchName || "Main"}) · {tm.status}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  {pt.openingFloat} ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={openingFloatInput}
                  onChange={(e) => setOpeningFloatInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-base font-bold"
                />
              </div>

              <input
                type="text"
                value={openingNotesInput}
                onChange={(e) => setOpeningNotesInput(e.target.value)}
                placeholder={pt.openingNotes}
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-xs"
              />

              <button
                type="submit"
                disabled={authSubmitting || !selectedTerminalId}
                className="w-full py-3 rounded-xl bg-[var(--color-status-green-solid)] hover:brightness-110 text-white text-sm font-bold"
              >
                {authSubmitting ? (isAr ? "جاري الفتح..." : "Opening...") : pt.openShift}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ==================== MAIN POS CASHIER WORKSPACE ====================
  const activeTerminal = terminals.find((tm) => tm.id === selectedTerminalId);

  return (
    <div dir={dir} className="h-[100dvh] flex flex-col bg-[var(--color-canvas)] text-[var(--color-text-primary)] overflow-hidden">
      {/* Top Bar */}
      <header className="pos-no-print shrink-0 h-14 px-3 sm:px-4 border-b border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--color-primary)] text-white flex items-center justify-center font-heading font-bold text-sm shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
            M
          </div>
          <div className="min-w-0">
            <div className="font-bold text-xs sm:text-sm truncate">
              {activeTerminal?.name || pt.title}
            </div>
            <div className="text-[10px] text-[var(--color-text-muted)] truncate flex items-center gap-1.5">
              <span>{activeTerminal?.branchName || (isAr ? "الفرع الرئيسي" : "Main Branch")}</span>
              <span>·</span>
              <span className={isOnline ? "text-[var(--color-status-green)] inline-flex items-center gap-0.5" : "text-[var(--color-status-amber)] inline-flex items-center gap-0.5"}>
                {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {isOnline ? pt.online : pt.offline}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {offlineQueue.length > 0 && (
            <button
              type="button"
              onClick={handleSyncOfflineQueue}
              disabled={!isOnline || syncingOffline}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] text-xs font-semibold shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? "animate-spin" : ""}`} />
              {pt.syncPending} ({offlineQueue.length})
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowCameraScanner(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] text-xs font-semibold shrink-0 transition-colors hover:border-[var(--color-primary-light)] hover:text-[var(--color-primary-light)]"
            title={isAr ? "مسح باركود بالكاميرا" : "Scan with Camera"}
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{isAr ? "الكاميرا" : "Scan"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPhoneScannerModal(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold shrink-0 transition ${
              phoneScanner.isPaired
                ? "border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                : "border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]"
            }`}
            title={isAr ? "ربط الهاتف كماسح لاسلكي" : "Connect Phone Scanner"}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">
              {phoneScanner.isPaired
                ? `${phoneScanner.deviceName || (isAr ? "الهاتف" : "Phone")} ●`
                : isAr
                  ? "ماسح الهاتف"
                  : "Phone Scanner"}
            </span>
          </button>

          {canReturnsExchange && (
            <button
              type="button"
              onClick={() => setShowTransactionsModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] text-xs font-medium shrink-0"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{pt.transactions}</span>
            </button>
          )}

          {activeShift && canShiftSummary && (
            <button
              type="button"
              onClick={() => setShowShiftModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] text-xs font-medium shrink-0"
            >
              <Wallet className="w-3.5 h-3.5 text-[var(--color-status-green)]" />
              <span className="hidden lg:inline">{pt.shiftManagement}</span>
            </button>
          )}

          {isManagerOrAbove && (
            <button
              type="button"
              onClick={() => setShowReportsModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] text-xs font-medium shrink-0"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[var(--color-primary-light)]" />
              <span className="hidden xl:inline">{pt.reports}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void bootstrapStore()}
            className="p-2 rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] shrink-0"
            title={pt.syncCatalog}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${catalogLoading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={toggleLocale}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] text-xs font-semibold shrink-0"
          >
            <Globe className="w-3.5 h-3.5" />
            {isAr ? "EN" : "عربي"}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-[var(--color-border)] shrink-0"
          >
            {resolvedTheme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <Link
            href="/dashboard"
            className="p-2 rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] shrink-0"
            title={pt.dashboard}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={handleSignOut}
            className="p-2 rounded-lg border border-[var(--color-status-red-border)] text-[var(--color-status-red)] hover:bg-[var(--color-status-red-bg)] shrink-0"
            title={pt.signOut}
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Two-Column Retail Layout */}
      <div
        className={`flex-1 min-h-0 flex flex-col overflow-hidden ${
          posLayoutMode === "cart_left" ? "md:flex-row-reverse" : "md:flex-row"
        }`}
      >
        {/* Product Discovery Area */}
        <section
          className={`flex-1 min-w-0 flex flex-col overflow-hidden ${
            posLayoutMode === "cart_left"
              ? "border-s border-[var(--color-border)]"
              : "border-e border-[var(--color-border)]"
          }`}
        >
          {/* Search + Barcode + Quick Tabs */}
          <div className="p-3 border-b border-[var(--color-border)] bg-[var(--color-surface)] space-y-2.5">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && searchQuery.trim()) {
                      e.preventDefault();
                      void handleBarcodeScan(searchQuery);
                      setSearchQuery("");
                    }
                  }}
                  placeholder={pt.searchPlaceholder}
                  className="w-full ps-9 pe-10 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-sm focus:outline-none focus:border-[var(--color-primary-light)]"
                />
                <Barcode className="w-4 h-4 absolute end-3 top-1/2 -translate-y-1/2 text-[var(--color-primary-light)] opacity-75" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 overflow-x-auto">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ["all", pt.allCategories, null],
                    ["favorites", pt.favorites, <Star key="s" className="w-3.5 h-3.5" />],
                    ["recent", pt.recent, <Clock key="c" className="w-3.5 h-3.5" />],
                    ["held", `${pt.heldCarts} (${heldCarts.length})`, <PauseCircle key="h" className="w-3.5 h-3.5" />],
                  ] as const
                ).map(([id, lbl, icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCatalogTab(id)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition ${
                      catalogTab === id
                        ? "bg-[var(--color-primary)] text-white"
                        : "bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-secondary)]"
                    }`}
                  >
                    {icon}
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {categories.slice(0, 8).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setActiveCategory(cat);
                      setCatalogTab("all");
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs shrink-0 transition ${
                      activeCategory === cat && catalogTab === "all"
                        ? "bg-[var(--color-primary)] text-white font-semibold"
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {cat === "All" ? pt.allCategories : cat}
                  </button>
                ))}
              </div>
            </div>
            {/* Studio Quick Hotkey Tiles Strip */}
            {posQuickTiles.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
                <Zap className="w-3.5 h-3.5 text-[var(--color-primary-light)] shrink-0" aria-hidden="true" />
                {posQuickTiles.map((qt) => (
                  <button
                    key={qt.id}
                    type="button"
                    onClick={() => handleQuickTileClick(qt)}
                    style={{ backgroundColor: qt.color || "#2563eb" }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white shrink-0 shadow-xs hover:brightness-110 active:scale-95 transition"
                  >
                    {isAr ? qt.labelAr || qt.labelEn : qt.labelEn || qt.labelAr}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Grid OR Held Carts View */}
          <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
            {catalogTab === "held" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {heldCarts.length === 0 ? (
                  <div className="col-span-full text-center py-16 text-xs text-[var(--color-text-muted)]">
                    {isAr ? "لا توجد فواتير معلقة حالياً" : "No held carts"}
                  </div>
                ) : (
                  heldCarts.map((h) => (
                    <div
                      key={h.id}
                      className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs">{h.label}</span>
                        <span className="text-[11px] text-[var(--color-text-muted)]">
                          {h.items.length} {isAr ? "أصناف" : "items"}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)]">
                        {h.customerName || pt.walkInGuest} ·{" "}
                        {new Date(h.createdAt).toLocaleTimeString(isAr ? "ar-EG" : "en-US")}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleResumeHeldCart(h)}
                          className="flex-1 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          {isAr ? "استئناف" : "Resume"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await posApi.discardHeldCart(storeId, h.id);
                            setHeldCarts((prev) => prev.filter((x) => x.id !== h.id));
                          }}
                          className="p-1.5 rounded-lg border border-[var(--color-status-red-border)] text-[var(--color-status-red)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className={`grid ${gridColsClass} gap-2.5`}>
                {filteredProducts.map((p) => {
                  const low = p.stockQty <= (p.lowStockThreshold ?? 5);
                  const out = p.stockQty <= 0;
                  const isFav = favoriteIds.includes(p.id);
                  const promoPct = Number(p.promoDiscountPercent || 0);
                  const displayPrice =
                    promoPct > 0 ? Math.round(p.price * (1 - promoPct / 100) * 100) / 100 : p.price;

                  return (
                    <div
                      key={p.id}
                      onClick={() => (!out || settings.allowNegativeStock) && handleProductClick(p)}
                      className={`group relative rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] ${tilePaddingClass} flex flex-col justify-between transition cursor-pointer ${
                        out && !settings.allowNegativeStock
                          ? "opacity-50 cursor-not-allowed"
                          : "hover:border-[var(--color-primary-light)] hover:shadow-md active:scale-[0.98]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFavoriteIds((prev) =>
                            prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                          );
                        }}
                        className="absolute top-2 end-2 z-10 p-1 rounded-full bg-black/30 text-white hover:bg-black/50"
                      >
                        <Star className={`w-3 h-3 ${isFav ? "fill-[var(--color-status-amber)] text-[var(--color-status-amber)]" : ""}`} />
                      </button>

                      {posShowImages && (
                        <div className={`${tileImageAspectClass} rounded-lg bg-[var(--color-canvas)] mb-2 overflow-hidden flex items-center justify-center`}>
                          {p.primaryImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.primaryImage} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            <ShoppingCart className="w-6 h-6 text-[var(--color-text-muted)] opacity-40" />
                          )}
                        </div>
                      )}

                      <div>
                        <div
                          className={`font-semibold leading-snug line-clamp-2 ${
                            posTileSize === "touch_xl" ? "text-sm" : "text-xs"
                          }`}
                        >
                          {isAr ? p.nameAr || p.name : p.name}
                        </div>
                        <div className="text-[10px] text-[var(--color-text-muted)] truncate mt-0.5">
                          {p.sku}
                          {p.barcode ? ` · ${p.barcode}` : ""}
                        </div>
                      </div>

                      <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-[var(--color-border)]">
                        <span
                          className={`font-bold text-[var(--color-primary-light)] ${
                            posTileSize === "touch_xl" ? "text-sm" : "text-xs"
                          }`}
                        >
                          {fmt(displayPrice)}
                        </span>
                        {posShowStock && (
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                              out
                                ? "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]"
                                : low
                                  ? "bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)]"
                                  : "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)]"
                            }`}
                          >
                            {out ? pt.outOfStock : p.stockQty}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Keyboard Shortcuts Footer */}
          <div className="hidden lg:block px-3 py-1.5 border-t border-[var(--color-border)] bg-[var(--color-surface)] text-[10px] text-[var(--color-text-muted)]">
            {pt.shortcutsHint}
          </div>
        </section>

        {/* Shopping Cart & Checkout Rail */}
        <aside
          className={`w-full shrink-0 flex flex-col bg-[var(--color-surface)] overflow-hidden ${
            posLayoutMode === "compact_kiosk" ? "md:w-[320px] lg:w-[350px]" : "md:w-[380px] lg:w-[420px]"
          }`}
        >
          {/* Multi-Cart Tabs + Customer */}
          <div className="p-3 border-b border-[var(--color-border)] space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 overflow-x-auto">
                {carts.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveCartIndex(idx)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold shrink-0 ${
                      idx === activeCartIndex
                        ? "bg-[var(--color-primary)] text-white"
                        : "bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-muted)]"
                    }`}
                  >
                    {pt.cart} {c.label} ({c.items.reduce((a, i) => a + i.quantity, 0)})
                  </button>
                ))}
                {carts.length < 4 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCarts((prev) => [...prev, createBlankCart(prev.length + 1)]);
                      setActiveCartIndex(carts.length);
                    }}
                    className="p-1 rounded-lg border border-dashed border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-primary-light)]"
                    title={pt.newCart}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {activeCart.items.length > 0 && (
                <div className="flex items-center gap-1">
                  {canHoldCart && (
                    <button
                      type="button"
                      onClick={handleHoldCurrentCart}
                      className="p-1.5 rounded-lg border border-[var(--color-border)] text-[var(--color-status-amber)] hover:bg-[var(--color-status-amber-bg)]"
                      title={pt.holdCart}
                    >
                      <PauseCircle className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(pt.confirmClearCart)) {
                        updateActiveCart(() => createBlankCart(activeCartIndex + 1));
                      }
                    }}
                    className="p-1.5 rounded-lg border border-[var(--color-border)] text-[var(--color-status-red)] hover:bg-[var(--color-status-red-bg)]"
                    title={pt.clearCart}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Customer Pill */}
            {canLookupCustomer && (
              <button
                type="button"
                onClick={() => setShowCustomerModal(true)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] hover:border-[var(--color-primary-light)] text-xs"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <User className="w-3.5 h-3.5 text-[var(--color-primary-light)]" />
                  {activeCart.customer ? activeCart.customer.name : pt.walkInGuest}
                </span>
                <span className="text-[11px] text-[var(--color-primary-light)] font-semibold">
                  {activeCart.customer ? `${activeCart.customer.loyaltyPoints} pts` : pt.attachCustomer}
                </span>
              </button>
            )}
          </div>

          {/* Cart Items */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
            {activeCart.items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-xs text-[var(--color-text-muted)] py-10">
                <ShoppingCart className="w-10 h-10 mb-2 opacity-25" />
                <p>{pt.emptyCart}</p>
              </div>
            ) : (
              activeCart.items.map((line, idx) => (
                <div
                  key={line.key}
                  className="p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-xs truncate">
                        {isAr ? line.product.nameAr || line.product.name : line.product.name}
                      </div>
                      <div className="text-[10px] text-[var(--color-text-muted)]">
                        {fmt(line.unitPrice)}
                        {line.variant?.label ? ` · ${line.variant.label}` : ""}
                        {line.unitOfMeasure !== "piece" ? ` · ${line.unitOfMeasure}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveCart((c) => ({
                          ...c,
                          items: c.items.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-[var(--color-text-muted)] hover:text-[var(--color-status-red)] p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveCart((c) => ({
                            ...c,
                            items:
                              line.quantity <= 1
                                ? c.items.filter((_, i) => i !== idx)
                                : c.items.map((it, i) =>
                                    i === idx ? { ...it, quantity: it.quantity - 1 } : it,
                                  ),
                          }))
                        }
                        className="w-7 h-7 rounded-lg border border-[var(--color-border)] flex items-center justify-center hover:bg-[var(--color-surface-hover)]"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={line.quantity}
                        onChange={(e) => {
                          const q = Math.max(1, Number(e.target.value || 1));
                          updateActiveCart((c) => ({
                            ...c,
                            items: c.items.map((it, i) => (i === idx ? { ...it, quantity: q } : it)),
                          }));
                        }}
                        className="w-12 text-center py-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveCart((c) => ({
                            ...c,
                            items: c.items.map((it, i) =>
                              i === idx ? { ...it, quantity: it.quantity + 1 } : it,
                            ),
                          }))
                        }
                        className="w-7 h-7 rounded-lg border border-[var(--color-border)] flex items-center justify-center hover:bg-[var(--color-surface-hover)]"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {settings.allowCashierDiscounts && (
                      <div className="flex items-center gap-1">
                        <Tag className="w-3 h-3 text-[var(--color-status-green)]" />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={line.discountPercent || ""}
                          placeholder="0%"
                          onChange={(e) => {
                            const pct = Math.max(0, Math.min(100, Number(e.target.value || 0)));
                            updateActiveCart((c) => ({
                              ...c,
                              items: c.items.map((it, i) =>
                                i === idx ? { ...it, discountPercent: pct } : it,
                              ),
                            }));
                          }}
                          className="w-14 px-1.5 py-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[11px] text-center"
                        />
                      </div>
                    )}

                    <span className="font-bold text-xs">
                      {fmt(
                        line.unitPrice * line.quantity * (1 - (line.discountPercent || 0) / 100),
                      )}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Discounts + Financial Summary + Pay CTA */}
          <div className="p-3 border-t border-[var(--color-border)] bg-[var(--color-canvas)] space-y-2.5">
            {/* Promo & Cart Discount Row */}
            <div className="grid grid-cols-2 gap-2">
              <div className="flex gap-1">
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder={pt.promoCode}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs uppercase"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold shrink-0 transition-[filter] hover:brightness-110"
                >
                  {pt.apply}
                </button>
              </div>

              {settings.allowCashierDiscounts && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <span className="text-[11px] text-[var(--color-text-muted)] shrink-0">
                    {pt.cartDiscount} %
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={activeCart.cartDiscountPercent || ""}
                    onChange={(e) =>
                      updateActiveCart((c) => ({
                        ...c,
                        cartDiscountPercent: Math.max(0, Math.min(100, Number(e.target.value || 0))),
                      }))
                    }
                    className="w-full text-end bg-transparent text-xs font-bold focus:outline-none"
                  />
                </div>
              )}
            </div>
            {promoError && <div className="text-[11px] text-[var(--color-status-red)]">{promoError}</div>}

            {/* Totals */}
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-[var(--color-text-muted)]">
                <span>{pt.subtotal}</span>
                <span>{fmt(cartSummary.subtotal)}</span>
              </div>
              {cartSummary.totalDisc > 0 && (
                <div className="flex justify-between text-[var(--color-status-green)] font-medium">
                  <span>{pt.cartDiscount}</span>
                  <span>-{fmt(cartSummary.totalDisc)}</span>
                </div>
              )}
              <div className="flex justify-between text-[var(--color-text-muted)]">
                <span>
                  {pt.vat} ({settings.taxRate}%)
                  {settings.taxInclusive ? ` · ${pt.vatInclusive}` : ""}
                </span>
                <span>{fmt(cartSummary.taxAmount)}</span>
              </div>
              <div className="flex justify-between text-base font-extrabold pt-1.5 border-t border-[var(--color-border)]">
                <span>{pt.totalPayable}</span>
                <span className="text-[var(--color-primary-light)]">{fmt(cartSummary.totalAmount)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={activeCart.items.length === 0}
              onClick={() => {
                setCheckoutError(null);
                setShowCheckout(true);
              }}
              className="w-full py-3.5 rounded-xl bg-[var(--color-primary)] hover:brightness-110 disabled:opacity-40 text-white text-sm font-bold shadow-[var(--shadow-xs)] transition"
            >
              {pt.checkout} · {fmt(cartSummary.totalAmount)}
            </button>
          </div>
        </aside>
      </div>

      {/* Variant & Unit Picker Modal */}
      {variantModalProduct && (
        <div dir={dir} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">{pt.selectVariant}</h3>
              <button type="button" onClick={() => setVariantModalProduct(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs font-medium text-[var(--color-text-secondary)]">
              {isAr ? variantModalProduct.nameAr || variantModalProduct.name : variantModalProduct.name}
            </div>
            {Array.isArray(variantModalProduct.variants) && variantModalProduct.variants.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {variantModalProduct.variants.map((v, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      addLineToCart(variantModalProduct, v, variantModalProduct.unitOfMeasure || "piece");
                      setVariantModalProduct(null);
                    }}
                    className="p-2.5 rounded-xl border border-[var(--color-border)] hover:border-[var(--color-primary-light)] text-start text-xs"
                  >
                    <div className="font-semibold">{v.label || [v.size, v.color].filter(Boolean).join(" / ") || v.sku}</div>
                    <div className="text-[var(--color-primary-light)] font-bold mt-0.5">
                      {fmt(v.price ?? variantModalProduct.price)}
                    </div>
                  </button>
                ))}
              </div>
            )}
            {Array.isArray(variantModalProduct.unitConversions) && variantModalProduct.unitConversions.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--color-text-muted)]">{pt.unitOfMeasure}</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      addLineToCart(variantModalProduct, null, variantModalProduct.unitOfMeasure || "piece");
                      setVariantModalProduct(null);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary-light)]"
                  >
                    {variantModalProduct.unitOfMeasure || "piece"} ({fmt(variantModalProduct.price)})
                  </button>
                  {variantModalProduct.unitConversions.map((u, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        addLineToCart(variantModalProduct, null, u.unit);
                        setVariantModalProduct(null);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-xs font-semibold hover:border-[var(--color-primary-light)]"
                    >
                      {u.unit} (×{u.factor}) · {fmt(u.price ?? variantModalProduct.price * u.factor)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Operational Modals */}
      {showCheckout && (
        <PosCheckoutModal
          totalAmount={cartSummary.totalAmount}
          currency={currency}
          settings={settings}
          quickCashDenominations={studioPosConfig?.quickCashDenominations}
          customer={activeCart.customer}
          requiresManagerApproval={cartSummary.requiresApproval}
          approvalReasons={cartSummary.approvalReasons}
          isOnline={isOnline}
          submitting={checkoutSubmitting}
          error={checkoutError}
          onConfirm={handleConfirmCheckout}
          onClose={() => setShowCheckout(false)}
        />
      )}

      {receiptModal && (
        <PosReceiptModal
          storeId={storeId}
          receipt={receiptModal}
          autoPrint={Boolean(studioPosConfig?.autoPrintReceipt || settings.autoPrintReceipt)}
          onClose={() => setReceiptModal(null)}
          onNewSale={() => setReceiptModal(null)}
        />
      )}

      {showShiftModal && activeShift && (
        <PosShiftModal
          storeId={storeId}
          shift={activeShift}
          currency={currency}
          blindShiftClose={Boolean(studioPosConfig?.blindShiftClose)}
          onShiftClosed={() => {
            setShowShiftModal(false);
            setActiveShift(null);
            setShiftReady(false);
          }}
          onClose={() => setShowShiftModal(false)}
        />
      )}

      {showTransactionsModal && (
        <PosTransactionsModal
          storeId={storeId}
          terminalId={selectedTerminalId}
          shiftId={activeShift?.id}
          currency={currency}
          onOpenReceipt={(r) => {
            setShowTransactionsModal(false);
            setReceiptModal(r);
          }}
          onClose={() => setShowTransactionsModal(false)}
        />
      )}

      {showCustomerModal && (
        <PosCustomerModal
          storeId={storeId}
          currency={currency}
          selectedCustomer={activeCart.customer}
          onSelect={(c) => updateActiveCart((cart) => ({ ...cart, customer: c }))}
          onClose={() => setShowCustomerModal(false)}
        />
      )}

      {showReportsModal && (
        <PosReportsModal
          storeId={storeId}
          currency={currency}
          onClose={() => setShowReportsModal(false)}
        />
      )}

      <UniversalScannerModal
        open={showCameraScanner}
        onClose={() => setShowCameraScanner(false)}
        continuous
        onScan={(code, src) => handleBarcodeScan(code, src)}
      />

      <PhoneScannerPairingModal
        open={showPhoneScannerModal}
        onClose={() => setShowPhoneScannerModal(false)}
        phoneScanner={phoneScanner}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`pos-no-print fixed bottom-5 start-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xl border ${
            toast.type === "error"
              ? "bg-[var(--color-status-red-solid)] text-white border-[var(--color-status-red)]"
              : toast.type === "success"
                ? "bg-[var(--color-status-green-solid)] text-white border-[var(--color-status-green)]"
                : "bg-[var(--color-surface-elevated)] text-white border-[var(--color-border-hover)]"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};
