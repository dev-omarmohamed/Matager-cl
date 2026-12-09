"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ref as rtdbRef, onValue, off } from "firebase/database";
import { onAuthStateChanged } from "firebase/auth";
import { rtdb, auth } from "./firebase";
import { apiClient, getAccessToken } from "./api-client";
import { useAuth } from "@/context/AuthContext";
import { useOptionalStoreOwnerDataContext } from "@/context/StoreOwnerDataContext";
import {
  getActiveStoreOwnerUid,
  isPlaceholderStoreUid,
  StoreOwnerState,
  LiveOrder,
  LiveOrderItem,
  LiveProduct,
  LiveDiscount,
  LivePosNode,
  LiveTeamMember,
  createLiveProduct,
  updateLiveProduct,
  deleteLiveProduct,
  createLiveOrder,
  updateLiveOrder,
  deleteLiveOrder,
  createLiveDiscount,
  deleteLiveDiscount,
  createLivePosNode,
  deleteLivePosNode,
  createLiveTeamMember,
  deleteLiveTeamMember,
} from "./storeowner-service";

/* ─────────────────────────── Normalization Helpers ─────────────────────────── */

type OrderStatusLabel = LiveOrder["status"];
type OrderVariant = LiveOrder["variant"];
type PosStatusLabel = LivePosNode["status"];

function normalizeOrderStatus(raw?: unknown): OrderStatusLabel {
  const upper = String(raw || "PENDING").trim().toUpperCase();
  switch (upper) {
    case "ACCEPTED":
    case "PROCESSING":
      return "Accepted";
    case "SHIPPED":
    case "IN_SHIPPING":
      return "Shipped";
    case "DELIVERED":
      return "Delivered";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
    case "CANCELED":
    case "RETURNED":
      return "Cancelled";
    case "PENDING":
    default:
      return "Pending";
  }
}

function orderStatusToVariant(status: OrderStatusLabel): OrderVariant {
  if (status === "Delivered" || status === "Completed") return "success";
  if (status === "Cancelled") return "danger";
  if (status === "Accepted" || status === "Shipped") return "info";
  return "pending";
}

function normalizePosStatus(raw?: unknown): PosStatusLabel {
  const upper = String(raw || "ACTIVE").trim().toUpperCase();
  if (upper === "OFFLINE" || upper === "INACTIVE" || upper === "SUSPENDED") return "Offline";
  if (upper === "BREAK" || upper === "PAUSED") return "Break";
  return "Active";
}

function normalizeOrderItems(rawItems: unknown, fallbackAmount: number): LiveOrderItem[] {
  const list = Array.isArray(rawItems)
    ? rawItems
    : rawItems && typeof rawItems === "object"
      ? Object.values(rawItems as Record<string, unknown>)
      : [];

  if (list.length === 0) {
    return [{ name: "Order Item", qty: 1, price: fallbackAmount }];
  }

  return list.map((item: any) => ({
    name: String(item?.nameSnapshot || item?.name || item?.title || "Item"),
    qty: Number(item?.quantity ?? item?.qty ?? 1) || 1,
    price: Number(item?.unitPrice ?? item?.price ?? item?.total ?? 0),
  }));
}

function normalizeBackendProduct(p: any, defaultCurrency = "EGP"): LiveProduct {
  const stockQty = Number(p.stockQty ?? p.stock ?? 0);
  const images: string[] = Array.isArray(p.images)
    ? p.images.filter((u: unknown) => typeof u === "string" && u.trim().length > 0)
    : [];
  const primaryImage =
    (typeof p.primaryImage === "string" && p.primaryImage.trim()) ||
    (typeof p.imageUrl === "string" && p.imageUrl.trim()) ||
    (typeof p.image === "string" && p.image.trim()) ||
    images[0] ||
    "";
  const currency = String(p.currency || defaultCurrency || "EGP");
  const statusVariant: LiveProduct["statusVariant"] =
    stockQty > 5 ? "success" : stockQty > 0 ? "pending" : "danger";

  return {
    ...p,
    id: String(p.id),
    name: String(p.name || p.title || "Product"),
    sku: String(p.sku || `SKU-${String(p.id).slice(-6)}`),
    category: String(p.category || p.subCategory || p.baseCategory || "General"),
    baseCategory: p.baseCategory || undefined,
    subCategory: p.subCategory || undefined,
    brand: p.brand || undefined,
    price: Number(p.price || 0),
    currency,
    stockQty,
    stock: stockQty,
    stockText: stockQty <= 0 ? "Out of Stock" : `${stockQty} in Stock`,
    statusVariant,
    image: primaryImage,
    imageUrl: primaryImage,
    images: images.length > 0 ? images : primaryImage ? [primaryImage] : [],
    variants: Array.isArray(p.variants) ? p.variants : undefined,
    bundlesEnabled: Boolean(p.bundlesEnabled),
    bundles: Array.isArray(p.bundles) ? p.bundles : undefined,
    promoCode: p.promoCode || undefined,
    promoDiscountPercent: p.promoDiscountPercent ? Number(p.promoDiscountPercent) : undefined,
    freeDelivery: Boolean(p.freeDelivery),
    attachedManual: p.attachedManual || undefined,
    hidePrice: Boolean(p.hidePrice),
    askForPrice: Boolean(p.askForPrice),
    notes: p.notes || p.description || undefined,
    sellingChannel: String(p.sellingChannel || p.channel || "both").toLowerCase(),
    status: p.isActive === false ? "inactive" : String(p.status || "active").toLowerCase(),
    created_at: p.createdAt || p.created_at || "",
  };
}

function normalizeBackendOrder(o: any, defaultCurrency = "EGP"): LiveOrder {
  const amount = Number(o.totalAmount ?? o.amount ?? o.total ?? 0) || 0;
  const currency = String(o.currency || defaultCurrency || "EGP");
  const status = normalizeOrderStatus(o.status);
  const items = normalizeOrderItems(o.items, amount);
  const createdAt = String(o.createdAt || o.created_at || new Date().toISOString());

  return {
    id: String(o.id),
    customer: String(o.customerName || o.customer || "Walk-in Customer"),
    email: String(o.customerEmail || o.email || ""),
    phone: String(o.customerPhone || o.phone || ""),
    address: String(o.shippingAddress || o.address || ""),
    status,
    variant: orderStatusToVariant(status),
    amount,
    total: `${currency} ${amount.toLocaleString()}`,
    items,
    created_at: createdAt,
    // Preserve extra operational metadata used by Finance, Customers, POS panels
    ...({
      orderNumber: String(o.orderNumber || o.id),
      paymentMethod: String(o.paymentMethod || "Cash"),
      channel: String(o.channel || "ONLINE").toUpperCase(),
      customerPhone: String(o.customerPhone || o.phone || ""),
      customerName: String(o.customerName || o.customer || "Walk-in Customer"),
    } as Record<string, unknown>),
  } as LiveOrder;
}

function normalizeBackendDiscount(d: any, defaultCurrency = "EGP"): LiveDiscount {
  const usedCount = Number(d.usedCount ?? d.usageCount ?? 0);
  const maxUsage = Number(d.usageLimit ?? d.maxUsage ?? 100);
  const isActive =
    d.isActive !== undefined
      ? Boolean(d.isActive)
      : String(d.status || "active").toLowerCase() === "active";
  const type = (d.type === "fixed" ? "fixed" : "percentage") as "percentage" | "fixed";
  const value = Number(d.value || 0);

  return {
    id: String(d.id),
    code: String(d.code || ""),
    type,
    value,
    discount: type === "fixed" ? `${value} ${defaultCurrency}` : `${value}% Off`,
    usage: `${usedCount}/${maxUsage}`,
    usageCount: usedCount,
    maxUsage,
    expires: d.expiresAt ? String(d.expiresAt).slice(0, 10) : "No expiry",
    status: isActive ? "Active" : "Paused",
    variant: isActive ? "success" : "pending",
  };
}

function normalizeBackendPosNode(n: any): LivePosNode {
  return {
    id: String(n.id),
    name: String(n.name || "POS Terminal"),
    branch: String(n.branchName || n.branch || "Main Branch"),
    staffName: String(n.staffName || "Cashier"),
    pin: "••••",
    status: normalizePosStatus(n.status),
    todaySales: Number(n.todaySales || 0),
    todayOrders: Number(n.todayOrders || 0),
    device_serial: String(n.deviceSerial || n.device_serial || n.legacyId || n.id),
    terminal_number: Number(n.terminalNumber || n.terminal_number || 1),
    lastActive: String(n.lastActiveAt || n.lastActive || "Active"),
  };
}

function normalizeBackendTeamMember(m: any, fallbackStoreId: string): LiveTeamMember {
  const name = String(m.name || "Staff Member");
  const initials =
    m.initials ||
    name
      .split(" ")
      .filter(Boolean)
      .map((w: string) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() ||
    "ST";
  const rawStatus = String(m.status || "Active").toUpperCase();
  const status = rawStatus === "SUSPENDED" || rawStatus === "INACTIVE" ? "Suspended" : "Active";

  return {
    id: String(m.id),
    employeeId: String(m.employeeId || m.id),
    name,
    initials,
    email: String(m.email || ""),
    role: String(m.role || "Cashier"),
    permissions: Array.isArray(m.permissions) ? m.permissions : ["POS Register"],
    storeId: String(m.storeId || fallbackStoreId),
    posNodeScope: m.posNodeScope === "dedicated" ? "dedicated" : "all",
    posNodeId: String(m.posNodeId || "ALL"),
    status,
    shiftStart: String(m.shiftStart || "09:00"),
    shiftEnd: String(m.shiftEnd || "17:00"),
    created_at: String(m.createdAt || m.created_at || ""),
  };
}

function mergeUniqueById<T extends { id: string }>(
  primary: T[],
  secondary: T[],
  altKey?: (item: T) => string | undefined,
): T[] {
  const seenIds = new Set<string>();
  const seenAlt = new Set<string>();
  const merged: T[] = [];

  for (const item of primary) {
    seenIds.add(item.id);
    const ak = altKey?.(item);
    if (ak) seenAlt.add(ak.toLowerCase());
    merged.push(item);
  }

  for (const item of secondary) {
    if (seenIds.has(item.id)) continue;
    const ak = altKey?.(item);
    if (ak && seenAlt.has(ak.toLowerCase())) continue;
    seenIds.add(item.id);
    if (ak) seenAlt.add(ak.toLowerCase());
    merged.push(item);
  }

  return merged;
}

export interface StoreBranch {
  id: string;
  storeId?: string;
  name: string;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  phone?: string | null;
  isDefault?: boolean;
  isActive?: boolean;
  createdAt?: string;
}

interface DataSlice {
  storeId?: string;
  storeRecord?: Record<string, any> | null;
  branches?: StoreBranch[];
  storeConfig?: Partial<StoreOwnerState["storeConfig"]>;
  subscription?: Partial<StoreOwnerState["subscription"]>;
  products: LiveProduct[];
  orders: LiveOrder[];
  discounts: LiveDiscount[];
  posNodes: LivePosNode[];
  teamMembers: LiveTeamMember[];
  loaded: boolean;
}

const EMPTY_SLICE: DataSlice = {
  products: [],
  orders: [],
  discounts: [],
  posNodes: [],
  teamMembers: [],
  loaded: false,
};

/* ─────────────────────────── Main Internal Hook ─────────────────────────── */

export function useStoreOwnerDataInternal(customUid?: string, enabled = true) {
  const { user, ownedStores, activeStoreId, isAuthenticated, refreshSession } = useAuth();
  const [uid, setUid] = useState<string>(customUid || activeStoreId || "");
  const [storeRecord, setStoreRecord] = useState<Record<string, any> | null>(null);
  const [branches, setBranches] = useState<StoreBranch[]>([]);
  const inFlightFetchRef = useRef<Promise<boolean> | null>(null);
  const backendSliceRef = useRef<DataSlice>({ ...EMPTY_SLICE });
  const rtdbSliceRef = useRef<DataSlice>({ ...EMPTY_SLICE });

  const [state, setState] = useState<StoreOwnerState>({
    uid: customUid || "",
    storeId: "",
    loading: true,
    error: null,
    storeConfig: {
      store_name: "My Store",
      currency: "EGP",
      status: "Active",
    },
    subscription: {
      plan_id: "starter",
      status: "Active",
      price: 0,
      currency: "EGP",
      end_date: "",
    },
    orders: [],
    products: [],
    discounts: [],
    posNodes: [],
    teamMembers: [],
    totalRevenue: 0,
    totalOrders: 0,
    totalProducts: 0,
    totalCustomers: 0,
    averageCartValue: 0,
    totalPosRevenue: 0,
    totalPosOrders: 0,
  });

  // Sync customUid or authenticated activeStoreId when URL/prop/session changes
  useEffect(() => {
    if (!enabled) return;
    if (customUid) {
      const normalized = customUid.replace(/^store_/, "").trim();
      setUid((prev) => (prev === normalized ? prev : normalized));
    } else if (activeStoreId) {
      const normalized = activeStoreId.replace(/^store_/, "").trim();
      setUid((prev) => (prev === normalized ? prev : normalized));
    }
  }, [customUid, activeStoreId, enabled]);

  const backendStoreId =
    activeStoreId || (uid ? (uid.startsWith("store_") ? uid : `store_${uid}`) : "");

  // Collect all candidate RTDB keys (active store uid, owner Firebase UID, store legacyId)
  const rtdbCandidateKeys = useMemo(() => {
    const keys = new Set<string>();
    const addKey = (raw?: string | null) => {
      if (!raw) return;
      const trimmed = String(raw).trim();
      const clean = trimmed.replace(/^store_/, "").trim();
      if (clean && !isPlaceholderStoreUid(clean)) {
        keys.add(clean);
      }
    };
    addKey(uid);
    addKey(customUid);
    addKey(activeStoreId);
    addKey(user?.id);
    addKey(user?.storeId);
    if (ownedStores.length > 0) {
      addKey(ownedStores[0]?.id);
      addKey(ownedStores[0]?.legacyId);
    }
    return Array.from(keys);
  }, [uid, customUid, activeStoreId, user?.id, user?.storeId, ownedStores]);

  /**
   * Recomputes the unified dashboard state by merging authoritative Backend API data
   * with any existing legacy RTDB store data (deduplicated by ID / SKU / orderNumber).
   */
  const commitMergedState = useCallback(() => {
    const be = backendSliceRef.current;
    const rt = rtdbSliceRef.current;

    const mergedProducts = mergeUniqueById(be.products, rt.products, (p) => p.sku);
    const mergedOrders = mergeUniqueById(
      be.orders,
      rt.orders,
      (o) => String((o as any).orderNumber || o.id),
    ).sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));

    const mergedDiscounts = mergeUniqueById(be.discounts, rt.discounts, (d) => d.code);
    const mergedPosNodes = mergeUniqueById(be.posNodes, rt.posNodes);
    const mergedTeam = mergeUniqueById(be.teamMembers, rt.teamMembers, (m) => m.email || m.employeeId);

    const nonCancelledOrders = mergedOrders.filter((o) => o.status !== "Cancelled");
    const totalRev = nonCancelledOrders.reduce((s, o) => s + (Number(o.amount) || 0), 0);
    const posOrders = nonCancelledOrders.filter(
      (o) => String((o as any).channel || "").toUpperCase() === "POS",
    );
    const posOrderRev = posOrders.reduce((s, o) => s + (Number(o.amount) || 0), 0);
    const posNodeRev = mergedPosNodes.reduce((s, p) => s + (Number(p.todaySales) || 0), 0);
    const posNodeOrders = mergedPosNodes.reduce((s, p) => s + (Number(p.todayOrders) || 0), 0);

    const uniqueCustomers = new Set(
      mergedOrders
        .map((o) => (o.phone || o.email || o.customer || "").trim().toLowerCase())
        .filter(Boolean),
    ).size;

    const beCfg = be.storeConfig || {};
    const rtCfg = rt.storeConfig || {};
    const storeName =
      (beCfg.store_name && beCfg.store_name !== "My Store" ? beCfg.store_name : null) ||
      (rtCfg.store_name && rtCfg.store_name !== "My Store" ? rtCfg.store_name : null) ||
      beCfg.store_name ||
      rtCfg.store_name ||
      "My Store";

    const beSub = be.subscription || {};
    const rtSub = rt.subscription || {};

    setState((prev) => ({
      ...prev,
      uid: uid || user?.id || backendStoreId.replace(/^store_/, ""),
      storeId: be.storeId || rt.storeId || backendStoreId || prev.storeId,
      loading: !(be.loaded || rt.loaded),
      error: null,
      storeConfig: {
        ...prev.storeConfig,
        ...rtCfg,
        ...beCfg,
        store_name: storeName,
        currency: beCfg.currency || rtCfg.currency || prev.storeConfig.currency || "EGP",
        status: beCfg.status || rtCfg.status || prev.storeConfig.status || "Active",
      },
      subscription: {
        ...prev.subscription,
        ...rtSub,
        ...beSub,
      },
      orders: mergedOrders,
      products: mergedProducts,
      discounts: mergedDiscounts,
      posNodes: mergedPosNodes,
      teamMembers: mergedTeam,
      totalRevenue: totalRev,
      totalOrders: nonCancelledOrders.length,
      totalProducts: mergedProducts.length,
      totalCustomers: uniqueCustomers,
      averageCartValue:
        nonCancelledOrders.length > 0 ? Math.round(totalRev / nonCancelledOrders.length) : 0,
      totalPosRevenue: posOrderRev > 0 ? posOrderRev : posNodeRev,
      totalPosOrders: posOrders.length > 0 ? posOrders.length : posNodeOrders,
    }));
  }, [uid, user?.id, backendStoreId]);

  /* ─── 1. Authoritative Backend API Fetch ─── */
  const fetchFromBackend = useCallback(async () => {
    if (!enabled || !isAuthenticated || !getAccessToken() || !backendStoreId) return false;
    if (inFlightFetchRef.current) return inFlightFetchRef.current;

    const run = (async () => {
      try {
        const sid = encodeURIComponent(backendStoreId);
        const [overview, prodRes, ordRes, discRes, posRes, teamRes] = await Promise.all([
          apiClient.get<any>(`/stores/${sid}`).catch(() => null),
          apiClient.get<any>(`/stores/${sid}/products?limit=500`).catch(() => null),
          apiClient.get<any>(`/stores/${sid}/orders?limit=500`).catch(() => null),
          apiClient.get<any>(`/stores/${sid}/discounts`).catch(() => null),
          apiClient.get<any>(`/stores/${sid}/pos/terminals`).catch(() => null),
          apiClient.get<any>(`/stores/${sid}/team`).catch(() => null),
        ]);

        if (!overview && !prodRes && !ordRes && !discRes && !posRes && !teamRes) {
          backendSliceRef.current = { ...backendSliceRef.current, loaded: true };
          commitMergedState();
          return false;
        }

        const storeDoc = overview?.store || overview || {};
        const subDoc = overview?.subscription || null;
        const rawBranches = Array.isArray(overview?.branches) ? overview.branches : [];
        const currency = String(storeDoc.currency || "EGP");

        const rawProdList = Array.isArray(prodRes?.items)
          ? prodRes.items
          : Array.isArray(prodRes)
            ? prodRes
            : [];
        const prodItems = rawProdList.map((p: any) => normalizeBackendProduct(p, currency));

        const rawOrdList = Array.isArray(ordRes?.items)
          ? ordRes.items
          : Array.isArray(ordRes)
            ? ordRes
            : [];
        const ordItems = rawOrdList.map((o: any) => normalizeBackendOrder(o, currency));

        const discItems = (Array.isArray(discRes) ? discRes : []).map((d: any) =>
          normalizeBackendDiscount(d, currency),
        );
        const posItems = (Array.isArray(posRes) ? posRes : []).map(normalizeBackendPosNode);
        const teamItems = (Array.isArray(teamRes) ? teamRes : []).map((m: any) =>
          normalizeBackendTeamMember(m, storeDoc.id || backendStoreId),
        );

        setStoreRecord(storeDoc && storeDoc.id ? storeDoc : null);
        setBranches(
          rawBranches.map((b: any) => ({
            id: String(b.id),
            storeId: b.storeId ? String(b.storeId) : undefined,
            name: String(b.name || "Main Branch"),
            address: b.address ?? null,
            city: b.city ?? null,
            country: b.country ?? null,
            phone: b.phone ?? null,
            isDefault: Boolean(b.isDefault),
            isActive: b.isActive !== false,
            createdAt: b.createdAt || undefined,
          })),
        );

        backendSliceRef.current = {
          storeId: storeDoc.id || backendStoreId,
          storeRecord: storeDoc && storeDoc.id ? storeDoc : null,
          branches: rawBranches,
          storeConfig: {
            ...(storeDoc.name ? { store_name: storeDoc.name } : {}),
            ...(storeDoc.legalName ? { legal_name: storeDoc.legalName } : {}),
            ...(storeDoc.subdomain ? { subdomain: storeDoc.subdomain } : {}),
            ...(storeDoc.currency ? { currency: storeDoc.currency } : {}),
            ...(storeDoc.phone ? { phone: storeDoc.phone } : {}),
            ...(storeDoc.email ? { email: storeDoc.email } : {}),
            ...(storeDoc.category ? { category: storeDoc.category } : {}),
            ...(storeDoc.plan ? { plan: storeDoc.plan } : {}),
            ...(storeDoc.status ? { status: storeDoc.status } : {}),
          },
          subscription: subDoc
            ? {
                plan_id: subDoc.planId || subDoc.plan_id || "starter",
                status: subDoc.status || "Active",
                price: Number(subDoc.price || 0),
                currency: subDoc.currency || currency,
                end_date: subDoc.endDate || subDoc.end_date || "",
                volume_tier: subDoc.volumeTier || subDoc.volume_tier || "",
              }
            : undefined,
          products: prodItems,
          orders: ordItems,
          discounts: discItems,
          posNodes: posItems,
          teamMembers: teamItems,
          loaded: true,
        };

        commitMergedState();
        return true;
      } catch {
        backendSliceRef.current = { ...backendSliceRef.current, loaded: true };
        commitMergedState();
        return false;
      } finally {
        inFlightFetchRef.current = null;
      }
    })();

    inFlightFetchRef.current = run;
    return run;
  }, [enabled, isAuthenticated, backendStoreId, commitMergedState]);

  useEffect(() => {
    if (!enabled) return;
    if (isAuthenticated && backendStoreId) {
      void fetchFromBackend();
    }
  }, [enabled, isAuthenticated, backendStoreId, fetchFromBackend]);

  /* ─── 2. Resolve UID from URL / Firebase Auth / localStorage ─── */
  useEffect(() => {
    if (!enabled || customUid || typeof window === "undefined") return;

    const resolveNow = () => {
      const resolved = getActiveStoreOwnerUid();
      if (resolved) {
        setUid((prev) => (prev === resolved ? prev : resolved));
      }
    };

    resolveNow();

    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlExplicit =
          params.get("storeId") ||
          params.get("store") ||
          params.get("uid") ||
          params.get("userId");
        if (urlExplicit && !isPlaceholderStoreUid(urlExplicit)) {
          return;
        }
      } catch (_) {}

      if (firebaseUser && !firebaseUser.isAnonymous && firebaseUser.uid) {
        const cleanAuthUid = firebaseUser.uid;
        setUid((prev) => (prev || cleanAuthUid));
      } else {
        resolveNow();
      }
    });

    return () => unsubAuth();
  }, [customUid, enabled]);

  /* ─── 3. Real-time RTDB Listeners (merged with backend so existing store data always shows) ─── */
  useEffect(() => {
    if (!enabled || rtdbCandidateKeys.length === 0 || !rtdb) return;

    const activeDataByKey: Record<string, any> = {};
    const refsToClean: ReturnType<typeof rtdbRef>[] = [];

    const rebuildRtdbSlice = () => {
      const mergedRaw: any = {
        products: {},
        orders: {},
        discounts: {},
        team: {},
        branches: {},
        pos_systems: {},
        storeconfig: {},
        subscription: {},
      };

      for (const snapVal of Object.values(activeDataByKey)) {
        if (!snapVal || typeof snapVal !== "object") continue;
        if (snapVal.products && typeof snapVal.products === "object") {
          Object.assign(mergedRaw.products, snapVal.products);
        }
        if (snapVal.orders && typeof snapVal.orders === "object") {
          Object.assign(mergedRaw.orders, snapVal.orders);
        }
        if (snapVal.discounts && typeof snapVal.discounts === "object") {
          Object.assign(mergedRaw.discounts, snapVal.discounts);
        }
        if (snapVal.team && typeof snapVal.team === "object") {
          Object.assign(mergedRaw.team, snapVal.team);
        }
        if (snapVal.branches && typeof snapVal.branches === "object") {
          Object.assign(mergedRaw.branches, snapVal.branches);
        }
        if (snapVal.pos_systems && typeof snapVal.pos_systems === "object") {
          Object.assign(mergedRaw.pos_systems, snapVal.pos_systems);
        }
        if (snapVal.storeconfig && typeof snapVal.storeconfig === "object") {
          Object.assign(mergedRaw.storeconfig, snapVal.storeconfig);
        }
        if (snapVal.subscription && typeof snapVal.subscription === "object") {
          Object.assign(mergedRaw.subscription, snapVal.subscription);
        }
        // Handle client/<uid> top-level profile fields
        if (snapVal.store_name && !mergedRaw.storeconfig.store_name) {
          mergedRaw.storeconfig.store_name = snapVal.store_name;
        }
        if (snapVal.name && snapVal.store_id && !mergedRaw.storeconfig.store_name) {
          mergedRaw.storeconfig.store_name = snapVal.name;
        }
        if (snapVal.email && !mergedRaw.storeconfig.email) {
          mergedRaw.storeconfig.email = snapVal.email;
        }
        if (snapVal.phone && !mergedRaw.storeconfig.phone) {
          mergedRaw.storeconfig.phone = snapVal.phone;
        }
      }

      const cfg = mergedRaw.storeconfig || {};
      const sub = mergedRaw.subscription || {};
      const currency = String(cfg.currency || "EGP");
      const primaryKey = rtdbCandidateKeys[0] || uid;

      // 1. Orders
      const parsedOrders: LiveOrder[] = Object.entries(mergedRaw.orders || {})
        .filter(([k, v]) => k !== "_initialized" && k !== "total" && v && typeof v === "object")
        .map(([key, val]: [string, any]) => {
          const amt =
            Number(val.amount) ||
            Number(val.totalAmount) ||
            Number(val.total?.toString().replace(/[^0-9.]/g, "")) ||
            0;
          const status = normalizeOrderStatus(val.status);
          return {
            id: String(val.id || `#ORD-${key}`),
            customer: String(val.customer || val.customer_name || val.customerName || "Guest Customer"),
            email: String(val.email || val.customerEmail || ""),
            phone: String(val.phone || val.customerPhone || ""),
            address: String(val.address || val.shippingAddress || ""),
            status,
            variant: orderStatusToVariant(status),
            total: typeof val.total === "string" ? val.total : `${currency} ${amt.toLocaleString()}`,
            amount: amt,
            items: normalizeOrderItems(val.items, amt),
            created_at: String(val.created_at || val.createdAt || new Date().toISOString()),
            ...({
              orderNumber: String(val.orderNumber || val.id || `#ORD-${key}`),
              paymentMethod: String(val.paymentMethod || val.payment_method || "Cash"),
              channel: String(val.channel || (String(val.id || "").startsWith("POS") ? "POS" : "ONLINE")).toUpperCase(),
            } as Record<string, unknown>),
          } as LiveOrder;
        });

      // 2. Products
      const ignoredProductKeys = new Set([
        "_initialized",
        "total",
        "max-products",
        "category",
        "categories",
      ]);
      const categoryIndexMap =
        mergedRaw.products.category && typeof mergedRaw.products.category === "object"
          ? mergedRaw.products.category
          : {};
      const parsedProducts: LiveProduct[] = Object.entries(mergedRaw.products || {})
        .filter(
          ([k, val]: [string, any]) =>
            !ignoredProductKeys.has(k) &&
            val &&
            typeof val === "object" &&
            !val.isDraft,
        )
        .map(([key, val]: [string, any]) => {
          const qty = Number(val.stockQty ?? val.stock ?? 0);
          const firstImg = Array.isArray(val.images) ? val.images[0] : "";
          const resolvedCategory =
            val.category ||
            categoryIndexMap[key] ||
            val.baseCategory ||
            val.subCategory ||
            "General";
          const img = val.image || val.primaryImage || val.imageUrl || firstImg || "";
          return {
            ...val,
            id: String(val.id || key),
            name: String(val.name || val.title || "Product"),
            sku: String(val.sku || `SKU-${key.slice(-4)}`),
            category: String(resolvedCategory),
            price: val.price !== undefined ? Number(val.price) : 0,
            currency: String(val.currency || currency),
            stockQty: qty,
            stockText: val.stockText || (qty <= 0 ? "Out of Stock" : `${qty} in Stock`),
            statusVariant: (qty > 5 ? "success" : qty > 0 ? "pending" : "danger") as LiveProduct["statusVariant"],
            image: img,
            images: Array.isArray(val.images) ? val.images : img ? [img] : [],
            sellingChannel: String(val.sellingChannel || val.channel || "both").toLowerCase(),
            created_at: String(val.created_at || val.createdAt || ""),
          };
        });

      // 3. POS Nodes
      const rawPos =
        mergedRaw.branches?.default?.pos_systems ||
        mergedRaw.pos_systems ||
        (Object.values(mergedRaw.branches || {})[0] as any)?.pos_systems ||
        {};
      const parsedPosNodes: LivePosNode[] = Object.entries(rawPos)
        .filter(([k, v]) => k !== "_initialized" && v && typeof v === "object")
        .map(([key, val]: [string, any]) => ({
          id: String(val.id || key),
          name: String(val.name || "POS Register"),
          branch: String(val.branch || val.branchName || "Flagship Branch"),
          staffName: String(val.staffName || "Staff Member"),
          pin: String(val.pin || "1234"),
          status: normalizePosStatus(val.status),
          todaySales: Number(val.todaySales) || 0,
          todayOrders: Number(val.todayOrders) || 0,
          device_serial: String(val.device_serial || `POS-${key.slice(-4)}`),
          lastActive: String(val.lastActive || "Just now"),
        }));

      // 4. Discounts
      const parsedDiscounts: LiveDiscount[] = Object.entries(mergedRaw.discounts || {})
        .filter(([k, v]) => k !== "_initialized" && v && typeof v === "object")
        .map(([key, val]: [string, any]) => {
          const isActive = String(val.status || "Active").toLowerCase() === "active";
          return {
            id: String(val.id || key),
            code: String(val.code || key),
            discount: String(val.discount || `${val.value || 10}% Off`),
            type: val.type === "fixed" ? "fixed" : "percentage",
            value: Number(val.value) || 10,
            usage: String(val.usage || `${val.usageCount || 0}/${val.maxUsage || 100}`),
            usageCount: Number(val.usageCount) || 0,
            maxUsage: Number(val.maxUsage) || 100,
            expires: String(val.expires || "No expiry"),
            status: isActive ? "Active" : "Paused",
            variant: isActive ? "success" : "danger",
          };
        });

      // 5. Team
      const parsedTeam: LiveTeamMember[] = Object.entries(mergedRaw.team || {})
        .filter(([k, val]: [string, any]) => k !== "_initialized" && val && typeof val === "object")
        .map(([key, val]: [string, any]) => ({
          id: String(val.id || key),
          employeeId: String(val.employeeId || val.employee_id || val.id || key),
          authUid: val.authUid || val.uid || "",
          uid: val.uid || val.authUid || "",
          storeId: String(val.storeId || val.store_id || `store_${primaryKey}`),
          storeUid: String(val.storeUid || val.store_uid || primaryKey),
          name: String(val.name || "Staff Member"),
          email: String(val.email || ""),
          initials:
            val.initials ||
            String(val.name || "SM")
              .split(" ")
              .filter(Boolean)
              .map((w: string) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase(),
          role: String(val.role || "Manager"),
          permissions: Array.isArray(val.permissions) ? val.permissions : ["Orders"],
          pin: val.pin ? String(val.pin) : "",
          posNodeScope: val.posNodeScope === "dedicated" ? "dedicated" : "all",
          posNodeId: String(val.posNodeId || "ALL"),
          shiftStart: String(val.shiftStart || "09:00"),
          shiftEnd: String(val.shiftEnd || "17:00"),
          status: String(val.status || "Active"),
          created_at: String(val.created_at || ""),
        }));

      rtdbSliceRef.current = {
        storeId: cfg.store_id || `store_${primaryKey}`,
        storeConfig: {
          ...(cfg.store_name ? { store_name: cfg.store_name } : {}),
          ...(cfg.legal_name ? { legal_name: cfg.legal_name } : {}),
          ...(cfg.subdomain ? { subdomain: cfg.subdomain } : {}),
          ...(cfg.currency ? { currency: cfg.currency } : {}),
          ...(cfg.phone ? { phone: cfg.phone } : {}),
          ...(cfg.email ? { email: cfg.email } : {}),
          ...(cfg.category ? { category: cfg.category } : {}),
          ...(cfg.role || sub.plan_id ? { plan: cfg.role || sub.plan_id } : {}),
          ...(cfg.status ? { status: cfg.status } : {}),
        },
        subscription: sub.plan_id
          ? {
              plan_id: sub.plan_id,
              status: sub.status || "Active",
              price: Number(sub.price) || 0,
              currency: sub.currency || currency,
              end_date: sub.end_date || "",
              volume_tier: sub.volume_tier || "",
            }
          : undefined,
        products: parsedProducts,
        orders: parsedOrders,
        discounts: parsedDiscounts,
        posNodes: parsedPosNodes,
        teamMembers: parsedTeam,
        loaded: true,
      };

      commitMergedState();
    };

    const attachPath = (path: string) => {
      const ref = rtdbRef(rtdb, path);
      refsToClean.push(ref);
      onValue(
        ref,
        (snap) => {
          if (snap.exists()) {
            activeDataByKey[path] = snap.val();
          } else {
            delete activeDataByKey[path];
          }
          rebuildRtdbSlice();
        },
        () => {
          // Silently mark RTDB slice as loaded when rules deny unauthenticated client reads
          if (!rtdbSliceRef.current.loaded) {
            rtdbSliceRef.current = { ...rtdbSliceRef.current, loaded: true };
            commitMergedState();
          }
        },
      );
    };

    for (const key of rtdbCandidateKeys) {
      attachPath(`stores/${key}`);
      attachPath(`stores/store_${key}`);
      attachPath(`store/${key}`);
      attachPath(`storeowner/${key}`);
      attachPath(`client/${key}`);
    }

    return () => {
      for (const ref of refsToClean) {
        off(ref);
      }
    };
  }, [enabled, rtdbCandidateKeys, uid, commitMergedState]);

  /* ─── 4. Mutation Wrappers (DTO-compliant backend-first with RTDB fallback) ─── */

  const addProduct = useCallback(
    async (product: Partial<LiveProduct>) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        const res = await apiClient.post(`/stores/${encodeURIComponent(backendStoreId)}/products`, {
          name: product.name || "New Product",
          sku: product.sku || undefined,
          brand: product.brand || undefined,
          category: product.category || "General",
          baseCategory: product.baseCategory || undefined,
          subCategory: product.subCategory || undefined,
          notes: product.notes || undefined,
          price: Number(product.price || 0),
          currency: product.currency || state.storeConfig.currency || "EGP",
          stockQty: Math.max(0, Math.round(Number(product.stockQty ?? (product as any).stock ?? 0))),
          sellingChannel: (["both", "pos", "storefront"].includes(
            String(product.sellingChannel || "both").toLowerCase(),
          )
            ? String(product.sellingChannel || "both").toLowerCase()
            : "both") as "both" | "pos" | "storefront",
          primaryImage: product.image || product.images?.[0] || undefined,
          images: Array.isArray(product.images) ? product.images : product.image ? [product.image] : [],
          variants: product.variants || undefined,
          bundlesEnabled: Boolean(product.bundlesEnabled),
          bundles: product.bundles || undefined,
          promoCode: product.promoCode || undefined,
          promoDiscountPercent: product.promoDiscountPercent
            ? Number(product.promoDiscountPercent)
            : undefined,
          freeDelivery: Boolean(product.freeDelivery),
          hidePrice: Boolean(product.hidePrice),
          askForPrice: Boolean(product.askForPrice),
        });
        await fetchFromBackend();
        return res;
      }
      if (!uid) return;
      return createLiveProduct(uid, product);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid, state.storeConfig.currency],
  );

  const editProduct = useCallback(
    async (productId: string, updates: Partial<LiveProduct>) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        const dto: Record<string, unknown> = {};
        if (updates.name !== undefined) dto.name = updates.name;
        if (updates.sku !== undefined) dto.sku = updates.sku;
        if (updates.brand !== undefined) dto.brand = updates.brand;
        if (updates.category !== undefined) dto.category = updates.category;
        if (updates.baseCategory !== undefined) dto.baseCategory = updates.baseCategory;
        if (updates.subCategory !== undefined) dto.subCategory = updates.subCategory;
        if (updates.notes !== undefined) dto.notes = updates.notes;
        if (updates.price !== undefined) dto.price = Number(updates.price);
        if (updates.stockQty !== undefined) dto.stockQty = Math.max(0, Math.round(Number(updates.stockQty)));
        if (updates.sellingChannel !== undefined) {
          dto.sellingChannel = String(updates.sellingChannel).toLowerCase();
        }
        if (updates.image !== undefined) dto.primaryImage = updates.image;
        if (updates.images !== undefined) dto.images = updates.images;
        if (updates.variants !== undefined) dto.variants = updates.variants;
        if (updates.bundlesEnabled !== undefined) dto.bundlesEnabled = updates.bundlesEnabled;
        if (updates.bundles !== undefined) dto.bundles = updates.bundles;
        if (updates.promoCode !== undefined) dto.promoCode = updates.promoCode;
        if (updates.promoDiscountPercent !== undefined) {
          dto.promoDiscountPercent = Number(updates.promoDiscountPercent);
        }
        if (updates.freeDelivery !== undefined) dto.freeDelivery = updates.freeDelivery;
        if (updates.hidePrice !== undefined) dto.hidePrice = updates.hidePrice;
        if (updates.askForPrice !== undefined) dto.askForPrice = updates.askForPrice;

        const res = await apiClient.patch(
          `/stores/${encodeURIComponent(backendStoreId)}/products/${encodeURIComponent(productId)}`,
          dto,
        );
        await fetchFromBackend();
        return res;
      }
      if (!uid) return;
      return updateLiveProduct(uid, productId, updates);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid],
  );

  const removeProduct = useCallback(
    async (productId: string) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        await apiClient
          .delete(
            `/stores/${encodeURIComponent(backendStoreId)}/products/${encodeURIComponent(productId)}`,
          )
          .catch(() => null);
        // Also clean legacy RTDB copy if it exists
        if (uid) {
          await deleteLiveProduct(uid, productId).catch(() => null);
        }
        await fetchFromBackend();
        return;
      }
      if (!uid) return;
      return deleteLiveProduct(uid, productId);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid],
  );

  const addOrder = useCallback(
    async (order: Partial<LiveOrder>) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        const amount = Number(order.amount || 0);
        const items =
          Array.isArray(order.items) && order.items.length > 0
            ? order.items.map((it) => ({
                title: it.name || "Manual Order Item",
                quantity: Math.max(1, Math.round(Number(it.qty || 1))),
                unitPrice: Number(it.price || 0),
              }))
            : [{ title: "Manual Order", quantity: 1, unitPrice: amount }];

        const res = await apiClient.post(
          `/stores/${encodeURIComponent(backendStoreId)}/orders/pos`,
          {
            terminalId: "DASHBOARD",
            terminalName: "Merchant Dashboard",
            cashierName: user?.name || "Store Owner",
            customerName: order.customer || "Walk-in Customer",
            customerPhone: order.phone || "N/A",
            paymentMethod: "Cash",
            notes: order.address || undefined,
            items,
          },
        );
        await fetchFromBackend();
        return res;
      }
      if (!uid) return;
      return createLiveOrder(uid, order);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid, user?.name],
  );

  const editOrder = useCallback(
    async (orderId: string, updates: Partial<LiveOrder>): Promise<void> => {
      if (isAuthenticated && getAccessToken() && backendStoreId && updates.status) {
        await apiClient
          .patch(
            `/stores/${encodeURIComponent(backendStoreId)}/orders/${encodeURIComponent(orderId)}/status`,
            { status: String(updates.status).toUpperCase() },
          )
          .catch(() => null);
        if (uid) {
          await updateLiveOrder(uid, orderId, updates).catch(() => null);
        }
        await fetchFromBackend();
        return;
      }
      if (!uid) return;
      await updateLiveOrder(uid, orderId, updates);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid],
  );

  const removeOrder = useCallback(
    async (orderId: string) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        await apiClient
          .delete(
            `/stores/${encodeURIComponent(backendStoreId)}/orders/${encodeURIComponent(orderId)}`,
          )
          .catch(() => null);
        if (uid) {
          await deleteLiveOrder(uid, orderId).catch(() => null);
        }
        await fetchFromBackend();
        return;
      }
      if (!uid) return;
      return deleteLiveOrder(uid, orderId);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid],
  );

  const addDiscount = useCallback(
    async (discount: Partial<LiveDiscount>) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        const res = await apiClient.post(
          `/stores/${encodeURIComponent(backendStoreId)}/discounts`,
          {
            code: discount.code,
            title: (discount as any).title || discount.code,
            type: discount.type || "percentage",
            value: Number(discount.value || 0),
            maxUsage: Math.max(1, Math.round(Number(discount.maxUsage || 100))),
            expiresAt: discount.expires && discount.expires !== "No expiry" ? discount.expires : undefined,
          },
        );
        await fetchFromBackend();
        return res;
      }
      if (!uid) return;
      return createLiveDiscount(uid, discount);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid],
  );

  const removeDiscount = useCallback(
    async (discountId: string) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        await apiClient
          .delete(
            `/stores/${encodeURIComponent(backendStoreId)}/discounts/${encodeURIComponent(discountId)}`,
          )
          .catch(() => null);
        if (uid) {
          await deleteLiveDiscount(uid, discountId).catch(() => null);
        }
        await fetchFromBackend();
        return;
      }
      if (!uid) return;
      return deleteLiveDiscount(uid, discountId);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid],
  );

  const updateStoreProfile = useCallback(
    async (patch: Record<string, unknown>) => {
      if (!isAuthenticated || !getAccessToken() || !backendStoreId) {
        throw new Error("Sign in to update store settings.");
      }
      const res = await apiClient.patch<any>(
        `/stores/${encodeURIComponent(backendStoreId)}`,
        patch,
      );
      await fetchFromBackend();
      await refreshSession().catch(() => null);
      return res;
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, refreshSession],
  );

  const addBranch = useCallback(
    async (branch: { name: string; address?: string; city?: string; country?: string; phone?: string }) => {
      if (!isAuthenticated || !getAccessToken() || !backendStoreId) {
        throw new Error("Sign in to add a branch.");
      }
      const res = await apiClient.post(
        `/stores/${encodeURIComponent(backendStoreId)}/branches`,
        branch,
      );
      await fetchFromBackend();
      return res;
    },
    [isAuthenticated, backendStoreId, fetchFromBackend],
  );

  const editBranch = useCallback(
    async (
      branchId: string,
      patch: { name?: string; address?: string; city?: string; country?: string; phone?: string; isActive?: boolean },
    ) => {
      if (!isAuthenticated || !getAccessToken() || !backendStoreId) {
        throw new Error("Sign in to update a branch.");
      }
      const res = await apiClient.patch(
        `/stores/${encodeURIComponent(backendStoreId)}/branches/${encodeURIComponent(branchId)}`,
        patch,
      );
      await fetchFromBackend();
      return res;
    },
    [isAuthenticated, backendStoreId, fetchFromBackend],
  );

  const removeBranch = useCallback(
    async (branchId: string) => {
      if (!isAuthenticated || !getAccessToken() || !backendStoreId) {
        throw new Error("Sign in to delete a branch.");
      }
      await apiClient.delete(
        `/stores/${encodeURIComponent(backendStoreId)}/branches/${encodeURIComponent(branchId)}`,
      );
      await fetchFromBackend();
    },
    [isAuthenticated, backendStoreId, fetchFromBackend],
  );

  const addPosNode = useCallback(
    async (node: Partial<LivePosNode> & { branchId?: string }) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        const cleanPin = String(node.pin || "").trim();
        const res = await apiClient.post(
          `/stores/${encodeURIComponent(backendStoreId)}/pos/terminals`,
          {
            name: node.name || "POS Register",
            ...(node.branchId ? { branchId: node.branchId } : {}),
            branchName: node.branch || "Main Branch",
            staffName: node.staffName || (node as any).staff || "Cashier",
            ...(/^\d{4,8}$/.test(cleanPin) ? { pin: cleanPin } : {}),
          },
        );
        await fetchFromBackend();
        return res;
      }
      if (!uid) return;
      return createLivePosNode(uid, node);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid],
  );

  const editPosNode = useCallback(
    async (
      nodeId: string,
      patch: { name?: string; branchId?: string; branchName?: string; staffName?: string; status?: "ACTIVE" | "OFFLINE" | "SUSPENDED"; pin?: string },
    ) => {
      if (!isAuthenticated || !getAccessToken() || !backendStoreId) {
        throw new Error("Sign in to update a POS terminal.");
      }
      const cleanPin = patch.pin ? String(patch.pin).trim() : "";
      const body: Record<string, unknown> = {};
      if (patch.name !== undefined) body.name = patch.name;
      if (patch.branchId !== undefined) body.branchId = patch.branchId;
      if (patch.branchName !== undefined) body.branchName = patch.branchName;
      if (patch.staffName !== undefined) body.staffName = patch.staffName;
      if (patch.status !== undefined) body.status = patch.status;
      if (/^\d{4,8}$/.test(cleanPin)) body.pin = cleanPin;
      const res = await apiClient.patch(
        `/stores/${encodeURIComponent(backendStoreId)}/pos/terminals/${encodeURIComponent(nodeId)}`,
        body,
      );
      await fetchFromBackend();
      return res;
    },
    [isAuthenticated, backendStoreId, fetchFromBackend],
  );

  const removePosNode = useCallback(
    async (nodeId: string) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        await apiClient
          .delete(
            `/stores/${encodeURIComponent(backendStoreId)}/pos/terminals/${encodeURIComponent(nodeId)}`,
          )
          .catch(() => null);
        if (uid) {
          await deleteLivePosNode(uid, nodeId).catch(() => null);
        }
        await fetchFromBackend();
        return;
      }
      if (!uid) return;
      return deleteLivePosNode(uid, nodeId);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid],
  );

  const addTeamMember = useCallback(
    async (member: Partial<LiveTeamMember>) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        const cleanPin = String(member.pin || "").trim();
        const res = await apiClient.post(
          `/stores/${encodeURIComponent(backendStoreId)}/team`,
          {
            name: member.name,
            email: member.email,
            ...(member.password && member.password.length >= 6 ? { password: member.password } : {}),
            role: member.role || "CASHIER",
            permissions: member.permissions || ["POS Register"],
            ...(/^\d{4,8}$/.test(cleanPin) ? { pin: cleanPin } : {}),
            posNodeScope: member.posNodeScope || "all",
            posNodeId: member.posNodeId || "ALL",
            shiftStart: member.shiftStart || "09:00",
            shiftEnd: member.shiftEnd || "17:00",
          },
        );
        await fetchFromBackend();
        return res;
      }
      if (!uid) return;
      return createLiveTeamMember(uid, member);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid],
  );

  const editTeamMember = useCallback(
    async (
      memberId: string,
      patch: {
        name?: string;
        role?: string;
        permissions?: string[];
        pin?: string;
        posNodeScope?: "all" | "dedicated";
        posNodeId?: string;
        shiftStart?: string;
        shiftEnd?: string;
        status?: "ACTIVE" | "INACTIVE" | "SUSPENDED";
      },
    ) => {
      if (!isAuthenticated || !getAccessToken() || !backendStoreId) {
        throw new Error("Sign in to update a team member.");
      }
      const cleanPin = patch.pin ? String(patch.pin).trim() : "";
      const body: Record<string, unknown> = { ...patch };
      if (!/^\d{4,8}$/.test(cleanPin)) {
        delete body.pin;
      } else {
        body.pin = cleanPin;
      }
      const res = await apiClient.patch(
        `/stores/${encodeURIComponent(backendStoreId)}/team/${encodeURIComponent(memberId)}`,
        body,
      );
      await fetchFromBackend();
      return res;
    },
    [isAuthenticated, backendStoreId, fetchFromBackend],
  );

  const removeTeamMember = useCallback(
    async (memberId: string) => {
      if (isAuthenticated && getAccessToken() && backendStoreId) {
        await apiClient
          .delete(
            `/stores/${encodeURIComponent(backendStoreId)}/team/${encodeURIComponent(memberId)}`,
          )
          .catch(() => null);
        if (uid) {
          await deleteLiveTeamMember(uid, memberId).catch(() => null);
        }
        await fetchFromBackend();
        return;
      }
      if (!uid) return;
      return deleteLiveTeamMember(uid, memberId);
    },
    [isAuthenticated, backendStoreId, fetchFromBackend, uid],
  );

  return useMemo(
    () => ({
      ...state,
      storeRecord,
      branches,
      refresh: fetchFromBackend,
      updateStoreProfile,
      addBranch,
      editBranch,
      removeBranch,
      addProduct,
      editProduct,
      removeProduct,
      addOrder,
      editOrder,
      removeOrder,
      addDiscount,
      removeDiscount,
      addPosNode,
      editPosNode,
      removePosNode,
      addTeamMember,
      editTeamMember,
      removeTeamMember,
    }),
    [
      state,
      storeRecord,
      branches,
      fetchFromBackend,
      updateStoreProfile,
      addBranch,
      editBranch,
      removeBranch,
      addProduct,
      editProduct,
      removeProduct,
      addOrder,
      editOrder,
      removeOrder,
      addDiscount,
      removeDiscount,
      addPosNode,
      editPosNode,
      removePosNode,
      addTeamMember,
      editTeamMember,
      removeTeamMember,
    ],
  );
}

export type UseStoreOwnerDataResult = ReturnType<typeof useStoreOwnerDataInternal>;

/**
 * Consumes the shared `<StoreOwnerDataProvider />` context when inside the dashboard
 * (zero duplicate network requests or RTDB listeners), with a standalone fallback
 * if used outside the provider.
 */
export function useStoreOwnerData(customUid?: string): UseStoreOwnerDataResult {
  const sharedContext = useOptionalStoreOwnerDataContext();
  const normalizedCustom = customUid ? customUid.replace(/^store_/, "").trim() : "";
  const canReuseShared = Boolean(
    sharedContext && (!normalizedCustom || sharedContext.uid === normalizedCustom),
  );
  const fallback = useStoreOwnerDataInternal(customUid, !canReuseShared);
  return canReuseShared && sharedContext ? sharedContext : fallback;
}
