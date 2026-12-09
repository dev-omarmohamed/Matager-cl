"use client";

import { ref as rtdbRef, get as rtdbGet, update as rtdbUpdate } from "firebase/database";
import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    updateProfile,
    type User as FirebaseUser,
} from "firebase/auth";
import { auth, rtdb } from "@/lib/firebase";
import { apiClient, getAccessToken } from "@/lib/api-client";
import { createPosTransaction, getStorePosNodes, type PosNodeInfo } from "@/lib/firestore-service";
import { getStoreProfile, type StoreProfile } from "@/lib/store-registry";
import {
    createLiveTeamMember,
    isPlaceholderStoreUid,
    resolveRealStoreOwnerUid,
} from "@/lib/storeowner-service";
import {
    normalizeStoreUid,
    hasCashierViewPermission,
} from "@/lib/cashier-permissions";

export { normalizeStoreUid, hasCashierViewPermission };

export const DEFAULT_CASHIER_STORE_UID = "A3ireYsqqIMJ5ORmeRxuWeg1EqM2";
export const FIREBASE_RTDB_BASE_URL =
    "https://matager-egv01-default-rtdb.europe-west1.firebasedatabase.app";

export const DEFAULT_PRODUCT_PLACEHOLDER_IMAGE =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect width="400" height="400" fill="#0f172a"/><g fill="none" stroke="#334155" stroke-width="6"><rect x="130" y="130" width="140" height="140" rx="18"/><path d="M155 235l34-38 26 28 24-28 31 38"/><circle cx="176" cy="172" r="10"/></g></svg>`
    );

export type SellingChannelType = "both" | "pos" | "storefront" | string;

export interface CashierProduct {
    id: string;
    name: string;
    sku: string;
    category: string;
    baseCategory?: string;
    subCategory?: string;
    brand?: string;
    price: number;
    originalPrice?: number;
    discountPercent?: number;
    promoCode?: string;
    promoDiscountPercent?: number;
    currency: string;
    stock: number;
    stockText?: string;
    image: string;
    images?: string[];
    size?: string;
    color?: string;
    sellingChannel: SellingChannelType;
    isBestSeller?: boolean;
    isNew?: boolean;
    variants?: any[];
    bundlesEnabled?: boolean;
    bundles?: any[];
}

export interface CartLine {
    product: CashierProduct;
    quantity: number;
    selectedSize?: string;
}

export interface CashierTeamAccount {
    id: string;
    employeeId: string;
    authUid?: string;
    uid?: string;
    storeId: string;
    storeUid: string;
    name: string;
    email: string;
    initials: string;
    role: string;
    permissions: string[];
    pin?: string;
    posNodeScope: "all" | "dedicated";
    posNodeId: string;
    shiftStart?: string;
    shiftEnd?: string;
    status: string;
}

export interface CashierAccessResult {
    granted: boolean;
    storeUid: string;
    storeName: string;
    currency?: string;
    member?: CashierTeamAccount;
    isOwner?: boolean;
    authUid?: string;
    error?: string;
}

export interface PosShiftSession {
    id: string;
    terminalId: string;
    teamMemberId: string;
    openingFloat: number;
    openedAt: string;
    status: "OPEN" | "CLOSED";
    closingFloat?: number;
    expectedCash?: number;
    variance?: number;
    closedAt?: string;
}

export interface PosOnlineOrder {
    id: string;
    orderNumber: string;
    customerName: string;
    customerPhone: string;
    shippingAddress: string;
    status: string;
    paymentMethod: string;
    totalAmount: number;
    currency: string;
    items: Array<{ name: string; quantity: number; unitPrice: number }>;
    createdAt: string;
}

export type CashierViewTab = "catalog" | "import_storefront" | "held_orders" | "online_orders";
export type RightPanelStep = 1 | 2 | 3;
export type RightSubView = "checkout" | "customer" | "receipt" | "close_shift" | "online_orders";

export function getVatRateForCurrency(currency = "EGP"): number {
    const cur = String(currency || "EGP").toUpperCase();
    if (cur === "SAR") return 0.15;
    if (cur === "AED" || cur === "OMR" || cur === "BHD") return 0.05;
    if (cur === "KWD" || cur === "QAR") return 0;
    return 0.14;
}

function toBackendStoreId(storeUid: string): string {
    const trimmed = String(storeUid || "").trim();
    if (!trimmed) return "";
    return trimmed.startsWith("store_") ? trimmed : trimmed;
}

export function resolveCashierStoreUid(paramStoreId?: string | null): string {
    const cleanParam = normalizeStoreUid(paramStoreId);
    if (!isPlaceholderStoreUid(cleanParam)) {
        return cleanParam;
    }

    if (typeof window !== "undefined") {
        const cashierStore = normalizeStoreUid(localStorage.getItem("matager_cashier_store_id"));
        if (!isPlaceholderStoreUid(cashierStore)) {
            return cashierStore;
        }
    }

    const resolved = resolveRealStoreOwnerUid(undefined, DEFAULT_CASHIER_STORE_UID);
    return isPlaceholderStoreUid(resolved) ? DEFAULT_CASHIER_STORE_UID : resolved;
}

export function getCashierStoreProfile(storeUid: string, liveStoreName?: string): StoreProfile {
    const cleanUid = normalizeStoreUid(storeUid) || DEFAULT_CASHIER_STORE_UID;
    const profile = getStoreProfile(cleanUid);
    if (!profile.name || profile.id === "peacock_store" || liveStoreName) {
        return {
            ...profile,
            id: cleanUid,
            name: liveStoreName || (profile.id === "peacock_store" ? "Matager Store" : profile.name) || "Matager Store",
        };
    }
    return profile;
}

async function fetchStoreSubnode(cleanUid: string, subPath: string): Promise<any> {
    try {
        const snap = await rtdbGet(rtdbRef(rtdb, `stores/${cleanUid}/${subPath}`));
        if (snap.exists()) {
            return snap.val();
        }
    } catch {
        // Fallback to REST JSON endpoint
    }

    try {
        const endpoint = `${FIREBASE_RTDB_BASE_URL}/stores/${encodeURIComponent(cleanUid)}/${subPath}.json`;
        const res = await fetch(endpoint, { cache: "no-store" });
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    }
}

async function fetchClientNode(uid: string): Promise<any> {
    if (!uid) return null;
    try {
        const snap = await rtdbGet(rtdbRef(rtdb, `client/${uid}`));
        if (snap.exists()) {
            return snap.val();
        }
    } catch {
        // Fallback to REST JSON endpoint
    }

    try {
        const endpoint = `${FIREBASE_RTDB_BASE_URL}/client/${encodeURIComponent(uid)}.json`;
        const res = await fetch(endpoint, { cache: "no-store" });
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    }
}

function normalizeProductRecord(key: string, raw: any): CashierProduct | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    if (
        key === "_initialized" ||
        key === "category" ||
        key === "categories" ||
        key === "total" ||
        key === "max-products" ||
        raw.isDraft === true ||
        raw.deletedAt
    ) {
        return null;
    }

    const images: string[] = Array.isArray(raw.images)
        ? raw.images.filter((u: any) => typeof u === "string" && u.trim().length > 0)
        : [];

    const firstVariant = Array.isArray(raw.variants) && raw.variants[0] ? raw.variants[0] : null;
    const primaryImage =
        (typeof raw.primaryImage === "string" && raw.primaryImage.trim()) ||
        (typeof raw.image === "string" && raw.image.trim()) ||
        (typeof raw.imageUrl === "string" && raw.imageUrl.trim()) ||
        images[0] ||
        (firstVariant && (firstVariant.mainImage || firstVariant.imageUrl)) ||
        DEFAULT_PRODUCT_PLACEHOLDER_IMAGE;

    const basePrice = Number(raw.price) || 0;
    const promoPercent = Number(raw.promoDiscountPercent) || 0;
    const discountedPrice =
        promoPercent > 0 ? Math.round(basePrice * (1 - promoPercent / 100)) : basePrice;

    const stockQty =
        typeof raw.stockQty === "number"
            ? raw.stockQty
            : Array.isArray(raw.variants) && raw.variants.length > 0
                ? raw.variants.reduce((acc: number, v: any) => acc + (Number(v?.stockQty) || 0), 0)
                : Number(raw.stock) || 0;

    const rawChannel = String(raw.sellingChannel || raw.channel || "both").toLowerCase().trim();
    const sellingChannel: SellingChannelType =
        rawChannel === "pos" || rawChannel === "storefront" || rawChannel === "both"
            ? rawChannel
            : "both";

    const sizeAttr =
        typeof firstVariant?.attribute === "string"
            ? firstVariant.attribute.split("-")[0].trim()
            : raw.size || "";

    return {
        id: String(raw.id || key),
        name: String(raw.name || raw.title || "Untitled Product"),
        sku: String(raw.sku || `SKU-${String(key).slice(-6)}`),
        category: String(raw.category || raw.subCategory || raw.baseCategory || "General"),
        baseCategory: raw.baseCategory,
        subCategory: raw.subCategory,
        brand: raw.brand,
        price: discountedPrice,
        originalPrice: promoPercent > 0 ? basePrice : raw.originalPrice ? Number(raw.originalPrice) : undefined,
        discountPercent: promoPercent > 0 ? promoPercent : raw.discountPercent,
        promoCode: raw.promoCode,
        promoDiscountPercent: promoPercent,
        currency: String(raw.currency || "EGP"),
        stock: stockQty,
        stockText: raw.stockText || `${stockQty} in Stock`,
        image: primaryImage,
        images,
        size: sizeAttr || undefined,
        color: firstVariant?.color || raw.color,
        sellingChannel,
        isBestSeller: Boolean(raw.isBestSeller || raw.bundlesEnabled),
        isNew: Boolean(raw.isNew),
        variants: raw.variants,
        bundlesEnabled: Boolean(raw.bundlesEnabled),
        bundles: raw.bundles,
    };
}

function normalizeTeamMember(key: string, val: any, cleanUid: string): CashierTeamAccount {
    const name = String(val?.name || "Staff Member").trim();
    const initials =
        val?.initials ||
        name
            .split(" ")
            .filter(Boolean)
            .map((w: string) => w[0])
            .join("")
            .slice(0, 2)
            .toUpperCase() ||
        "SM";

    return {
        id: String(val?.id || key),
        employeeId: String(val?.employeeId || val?.employee_id || val?.id || key),
        authUid: val?.authUid || val?.uid || undefined,
        uid: val?.uid || val?.authUid || undefined,
        storeId: String(val?.storeId || val?.store_id || `store_${cleanUid}`),
        storeUid: normalizeStoreUid(val?.storeUid || val?.store_uid || cleanUid) || cleanUid,
        name,
        email: String(val?.email || "").trim(),
        initials,
        role: String(val?.role || "Cashier"),
        permissions: Array.isArray(val?.permissions) ? val.permissions.map(String) : ["POS Register"],
        pin: val?.pin !== undefined && val?.pin !== null ? String(val.pin).trim() : "",
        posNodeScope: val?.posNodeScope === "dedicated" ? "dedicated" : "all",
        posNodeId: String(val?.posNodeId || "ALL"),
        shiftStart: val?.shiftStart ? String(val.shiftStart) : "09:00",
        shiftEnd: val?.shiftEnd ? String(val.shiftEnd) : "17:00",
        status: String(val?.status || "Active"),
    };
}

function parseBranchesPosNodes(branchesRaw: any): PosNodeInfo[] {
    if (!branchesRaw || typeof branchesRaw !== "object") return [];
    const list: PosNodeInfo[] = [];

    for (const [bKey, branch] of Object.entries(branchesRaw)) {
        if (bKey === "_initialized" || !branch || typeof branch !== "object") continue;
        const posSystems = (branch as any).pos_systems;
        if (!posSystems || typeof posSystems !== "object") continue;
        const branchName = String((branch as any).name || "Flagship Branch");

        for (const [pKey, node] of Object.entries(posSystems)) {
            if (pKey === "_initialized" || !node || typeof node !== "object") continue;
            const n = node as any;
            list.push({
                id: String(n.id || pKey),
                name: String(n.name || "POS Register"),
                branch: String(n.branch || branchName),
                staffName: String(n.staffName || "Cashier"),
                pin: String(n.pin || "1234"),
                status: (n.status as PosNodeInfo["status"]) || "Active",
                todaySales: Number(n.todaySales) || 0,
                todayOrders: Number(n.todayOrders) || 0,
                lastActive: String(n.lastActive || "Active"),
            });
        }
    }
    return list;
}

export async function fetchCashierStoreTeam(storeUid: string): Promise<{
    storeExists: boolean;
    storeUid: string;
    storeName: string;
    currency: string;
    ownerUid: string;
    ownerEmail: string;
    members: CashierTeamAccount[];
    posNodes: PosNodeInfo[];
}> {
    const cleanUid = resolveCashierStoreUid(storeUid);

    // 1. Try Backend API first when authenticated
    if (getAccessToken() && cleanUid) {
        try {
            const sid = encodeURIComponent(toBackendStoreId(storeUid || cleanUid));
            const [overview, teamRes, terminalsRes] = await Promise.all([
                apiClient.get<any>(`/stores/${sid}`).catch(() => null),
                apiClient.get<any[]>(`/stores/${sid}/team`).catch(() => null),
                apiClient.get<any[]>(`/stores/${sid}/pos/terminals`).catch(() => null),
            ]);
            if (overview?.store) {
                const s = overview.store;
                const members = (Array.isArray(teamRes) ? teamRes : []).map((m) =>
                    normalizeTeamMember(m.id, m, cleanUid)
                );
                const posNodes: PosNodeInfo[] = (Array.isArray(terminalsRes) ? terminalsRes : []).map((t) => ({
                    id: String(t.id),
                    name: String(t.name || "POS Register"),
                    branch: String(t.branchName || "Main Branch"),
                    staffName: String(t.staffName || "Cashier"),
                    pin: "••••",
                    status: (String(t.status || "Active").toUpperCase() === "OFFLINE" ? "Offline" : "Active") as PosNodeInfo["status"],
                    todaySales: Number(t.todaySales || 0),
                    todayOrders: Number(t.todayOrders || 0),
                    lastActive: String(t.lastActiveAt || "Active"),
                }));
                return {
                    storeExists: true,
                    storeUid: cleanUid,
                    storeName: String(s.name || "Matager Store"),
                    currency: String(s.currency || "EGP"),
                    ownerUid: String(s.ownerId || cleanUid),
                    ownerEmail: String(s.email || "").toLowerCase(),
                    members,
                    posNodes,
                };
            }
        } catch {
            // Fall through to legacy RTDB lookup
        }
    }

    // 2. Fallback to legacy RTDB
    const [storeConfig, teamRaw, branchesRaw, productsRaw] = await Promise.all([
        fetchStoreSubnode(cleanUid, "storeconfig"),
        fetchStoreSubnode(cleanUid, "team"),
        fetchStoreSubnode(cleanUid, "branches"),
        fetchStoreSubnode(cleanUid, "products"),
    ]);

    const storeExists = Boolean(storeConfig || teamRaw || branchesRaw || productsRaw);
    const storeName = String(
        storeConfig?.store_name || getStoreProfile(cleanUid).name || "Matager Store"
    );
    const currency = String(storeConfig?.currency || "EGP");
    const ownerUid = String(storeConfig?.uid || cleanUid);
    const ownerEmail = String(storeConfig?.email || "").trim().toLowerCase();

    const members: CashierTeamAccount[] = [];
    if (teamRaw && typeof teamRaw === "object") {
        for (const [key, val] of Object.entries(teamRaw)) {
            if (key === "_initialized" || !val || typeof val !== "object") continue;
            members.push(normalizeTeamMember(key, val, cleanUid));
        }
    }

    const posNodes = parseBranchesPosNodes(branchesRaw);
    return { storeExists, storeUid: cleanUid, storeName, currency, ownerUid, ownerEmail, members, posNodes };
}

function persistCashierSession(
    storeUid: string,
    member: CashierTeamAccount,
    isOwner: boolean,
    authUid?: string
) {
    if (typeof window === "undefined") return;
    const storeIdFull = `store_${storeUid}`;
    localStorage.setItem("matager_user_role", isOwner ? "merchant" : "cashier");
    localStorage.setItem("matager_cashier_store_id", storeUid);
    localStorage.setItem("matager_cashier_member_id", member.id);
    localStorage.setItem("matager_current_store_id", storeIdFull);
    localStorage.setItem("matager_active_store_id", storeIdFull);
    if (authUid) {
        localStorage.setItem("matager_active_user_id", authUid);
    }
    try {
        localStorage.setItem(
            "matager_cashier_session",
            JSON.stringify({
                storeUid,
                memberId: member.id,
                employeeId: member.employeeId,
                name: member.name,
                role: member.role,
                permissions: member.permissions,
                posNodeScope: member.posNodeScope,
                posNodeId: member.posNodeId,
                isOwner,
            })
        );
    } catch {
        // Ignore storage quota issues
    }
}

export function clearCashierSession(): void {
    if (typeof window === "undefined") return;
    localStorage.removeItem("matager_cashier_session");
    localStorage.removeItem("matager_cashier_member_id");
    localStorage.removeItem("matager_cashier_store_id");
}

export async function verifyCashierStoreAccess(params: {
    storeUid: string;
    email?: string;
    password?: string;
    employeeIdOrEmail?: string;
    pin?: string;
    allowStoreAutoDetect?: boolean;
}): Promise<CashierAccessResult> {
    let targetStoreUid = normalizeStoreUid(params.storeUid);
    const cleanEmail = String(params.email || "").trim();
    const password = String(params.password || "");
    const cleanEmpOrEmail = String(params.employeeIdOrEmail || "").trim();
    const cleanPin = String(params.pin || "").trim();

    let activeAuthUser: FirebaseUser | null = auth.currentUser;

    if (cleanEmail && password) {
        try {
            const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
            activeAuthUser = cred.user;
        } catch (err: any) {
            return {
                granted: false,
                storeUid: targetStoreUid,
                storeName: "Matager Store",
                error: err?.message || "Invalid cashier email or password.",
            };
        }
    }

    let clientRecord: any = null;
    if (activeAuthUser && !activeAuthUser.isAnonymous) {
        clientRecord = await fetchClientNode(activeAuthUser.uid);
        if (params.allowStoreAutoDetect && clientRecord) {
            const clientStoreUid = normalizeStoreUid(
                clientRecord.store_uid || clientRecord.store_id
            );
            if (!isPlaceholderStoreUid(clientStoreUid)) {
                targetStoreUid = clientStoreUid;
            }
        }
    }

    if (!targetStoreUid || isPlaceholderStoreUid(targetStoreUid)) {
        return {
            granted: false,
            storeUid: "",
            storeName: "Matager Store",
            error: "Enter a valid Store ID associated with your store team.",
        };
    }

    const storeInfo = await fetchCashierStoreTeam(targetStoreUid);
    if (!storeInfo.storeExists) {
        return {
            granted: false,
            storeUid: targetStoreUid,
            storeName: "Matager Store",
            error: `Store "${targetStoreUid}" was not found. Check the Store ID.`,
        };
    }

    const authEmailLower = String(activeAuthUser?.email || cleanEmail || "").toLowerCase();
    const isOwnerByUid =
        Boolean(activeAuthUser && !activeAuthUser.isAnonymous) &&
        (activeAuthUser?.uid === targetStoreUid || activeAuthUser?.uid === storeInfo.ownerUid);
    const isOwnerByEmail =
        Boolean(authEmailLower && storeInfo.ownerEmail && authEmailLower === storeInfo.ownerEmail) &&
        Boolean(activeAuthUser && !activeAuthUser.isAnonymous);

    if (isOwnerByUid || isOwnerByEmail) {
        const ownerMember: CashierTeamAccount = {
            id: "owner",
            employeeId: "OWNER",
            authUid: activeAuthUser?.uid || targetStoreUid,
            uid: activeAuthUser?.uid || targetStoreUid,
            storeId: `store_${targetStoreUid}`,
            storeUid: targetStoreUid,
            name: activeAuthUser?.displayName || storeInfo.storeName || "Store Owner",
            email: activeAuthUser?.email || storeInfo.ownerEmail || "",
            initials: "SO",
            role: "Store Owner",
            permissions: ["POS Register", "All"],
            posNodeScope: "all",
            posNodeId: "ALL",
            status: "Active",
        };
        persistCashierSession(targetStoreUid, ownerMember, true, activeAuthUser?.uid);
        return {
            granted: true,
            storeUid: targetStoreUid,
            storeName: storeInfo.storeName,
            currency: storeInfo.currency,
            member: ownerMember,
            isOwner: true,
            authUid: activeAuthUser?.uid,
        };
    }

    const matchedMember = storeInfo.members.find((m) => {
        if (
            activeAuthUser &&
            !activeAuthUser.isAnonymous &&
            (m.authUid === activeAuthUser.uid || m.uid === activeAuthUser.uid)
        ) {
            return true;
        }
        const lookup = (cleanEmail || cleanEmpOrEmail).toLowerCase();
        if (!lookup) return false;
        return (
            m.email.toLowerCase() === lookup ||
            m.employeeId.toUpperCase() === lookup.toUpperCase() ||
            m.id.toUpperCase() === lookup.toUpperCase()
        );
    });

    if (!matchedMember || !hasCashierViewPermission(matchedMember, targetStoreUid)) {
        return {
            granted: false,
            storeUid: targetStoreUid,
            storeName: storeInfo.storeName,
            error: `Access denied for store "${targetStoreUid}".`,
        };
    }

    if (!password && matchedMember.pin && matchedMember.pin !== cleanPin) {
        return {
            granted: false,
            storeUid: targetStoreUid,
            storeName: storeInfo.storeName,
            error: "Incorrect Shift PIN for this cashier account.",
        };
    }

    persistCashierSession(targetStoreUid, matchedMember, false, matchedMember.authUid || activeAuthUser?.uid);
    return {
        granted: true,
        storeUid: targetStoreUid,
        storeName: storeInfo.storeName,
        currency: storeInfo.currency,
        member: matchedMember,
        isOwner: false,
        authUid: matchedMember.authUid || activeAuthUser?.uid,
    };
}

export async function registerCashierAccountForStore(params: {
    storeIdInput: string;
    name: string;
    email: string;
    password: string;
    pin: string;
    posNodeScope: "all" | "dedicated";
    posNodeId?: string;
    shiftStart?: string;
    shiftEnd?: string;
}): Promise<CashierAccessResult> {
    const cleanStoreUid = normalizeStoreUid(params.storeIdInput);
    const cleanName = params.name.trim();
    const cleanEmail = params.email.trim();
    const cleanPin = params.pin.trim();

    if (!cleanStoreUid || isPlaceholderStoreUid(cleanStoreUid)) {
        return { granted: false, storeUid: "", storeName: "Matager Store", error: "Please enter a valid Store ID." };
    }
    if (!cleanName || !cleanEmail || params.password.length < 6) {
        return {
            granted: false,
            storeUid: cleanStoreUid,
            storeName: "Matager Store",
            error: "Enter full name, valid email, and password (min 6 characters).",
        };
    }
    if (!/^\d{4,8}$/.test(cleanPin)) {
        return {
            granted: false,
            storeUid: cleanStoreUid,
            storeName: "Matager Store",
            error: "Enter a 4 to 8 digit numeric PIN code.",
        };
    }

    const storeInfo = await fetchCashierStoreTeam(cleanStoreUid);
    if (!storeInfo.storeExists) {
        return {
            granted: false,
            storeUid: cleanStoreUid,
            storeName: "Matager Store",
            error: `Store "${cleanStoreUid}" does not exist.`,
        };
    }

    let cashierUid = "";
    try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
        cashierUid = cred.user.uid;
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => null);
    } catch (err: any) {
        if (err?.code === "auth/email-already-in-use") {
            const existing = await signInWithEmailAndPassword(auth, cleanEmail, params.password);
            cashierUid = existing.user.uid;
        } else {
            return {
                granted: false,
                storeUid: cleanStoreUid,
                storeName: storeInfo.storeName,
                error: err?.message || "Failed to create cashier account.",
            };
        }
    }

    const employeeId = `EMP-${String(Date.now()).slice(-4)}`;
    const resolvedPosNodeId =
        params.posNodeScope === "dedicated"
            ? String(params.posNodeId || storeInfo.posNodes[0]?.id || "TERM-01").trim()
            : "ALL";

    const memId = await createLiveTeamMember(cleanStoreUid, {
        authUid: cashierUid,
        uid: cashierUid,
        employeeId,
        name: cleanName,
        email: cleanEmail,
        pin: cleanPin,
        role: "Cashier",
        permissions: ["POS Register"],
        posNodeScope: params.posNodeScope,
        posNodeId: resolvedPosNodeId,
        shiftStart: params.shiftStart || "09:00",
        shiftEnd: params.shiftEnd || "17:00",
    });

    const member: CashierTeamAccount = {
        id: memId,
        employeeId,
        authUid: cashierUid,
        uid: cashierUid,
        storeId: `store_${cleanStoreUid}`,
        storeUid: cleanStoreUid,
        name: cleanName,
        email: cleanEmail,
        initials: cleanName.slice(0, 2).toUpperCase(),
        role: "Cashier",
        permissions: ["POS Register"],
        pin: cleanPin,
        posNodeScope: params.posNodeScope,
        posNodeId: resolvedPosNodeId,
        shiftStart: params.shiftStart || "09:00",
        shiftEnd: params.shiftEnd || "17:00",
        status: "Active",
    };

    persistCashierSession(cleanStoreUid, member, false, cashierUid);
    return {
        granted: true,
        storeUid: cleanStoreUid,
        storeName: storeInfo.storeName,
        currency: storeInfo.currency,
        member,
        isOwner: false,
        authUid: cashierUid,
    };
}

export async function signOutCashierSession(): Promise<void> {
    clearCashierSession();
    await signOut(auth).catch(() => null);
}

/**
 * Fetches live store products from NestJS Backend API first, merged with any
 * legacy Firebase RTDB store products so no merchant catalog item is ever missed.
 */
export async function fetchCashierStoreProducts(storeUid: string): Promise<{
    posProducts: CashierProduct[];
    storefrontOnlyProducts: CashierProduct[];
    allProducts: CashierProduct[];
}> {
    const cleanUid = resolveCashierStoreUid(storeUid);
    const byId = new Map<string, CashierProduct>();
    const bySku = new Set<string>();

    // 1. Authoritative Backend API
    let loadedFromBackend = false;
    if (cleanUid) {
        const sid = encodeURIComponent(toBackendStoreId(storeUid || cleanUid));
        if (getAccessToken()) {
            try {
                const res = await apiClient.get<any>(`/stores/${sid}/products?limit=1000`);
                const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
                for (const raw of items) {
                    const parsed = normalizeProductRecord(String(raw.id || ""), raw);
                    if (parsed) {
                        byId.set(parsed.id, parsed);
                        if (parsed.sku) bySku.add(parsed.sku.toLowerCase());
                    }
                }
                loadedFromBackend = true;
            } catch {
                // Fall through to public storefront / RTDB merge
            }
        }

        // Fallback to public store catalog if no JWT access token yet (or authenticated call failed)
        if (!loadedFromBackend) {
            try {
                const pub = await apiClient.get<any>(`/stores/public/${sid}`, { skipAuth: true });
                const items = Array.isArray(pub?.products) ? pub.products : [];
                for (const raw of items) {
                    const parsed = normalizeProductRecord(String(raw.id || ""), raw);
                    if (parsed) {
                        byId.set(parsed.id, parsed);
                        if (parsed.sku) bySku.add(parsed.sku.toLowerCase());
                    }
                }
            } catch {
                // Fall through to RTDB merge
            }
        }
    }

    // 2. Merge legacy RTDB store products
    const rawData = await fetchStoreSubnode(cleanUid, "products");
    if (rawData && typeof rawData === "object") {
        for (const [key, value] of Object.entries(rawData)) {
            const parsed = normalizeProductRecord(key, value);
            if (!parsed) continue;
            if (byId.has(parsed.id) || (parsed.sku && bySku.has(parsed.sku.toLowerCase()))) {
                continue;
            }
            byId.set(parsed.id, parsed);
            if (parsed.sku) bySku.add(parsed.sku.toLowerCase());
        }
    }

    const allProducts = Array.from(byId.values());
    const posProducts = allProducts.filter((p) => {
        const ch = String(p.sellingChannel || "both").toLowerCase();
        return ch === "both" || ch === "pos";
    });
    const storefrontOnlyProducts = allProducts.filter((p) => {
        const ch = String(p.sellingChannel || "").toLowerCase();
        return ch === "storefront";
    });

    return { posProducts, storefrontOnlyProducts, allProducts };
}

/**
 * Imports a storefront-only product into POS by updating `sellingChannel` to `"BOTH"`
 * via the Backend API (with RTDB sync fallback).
 */
export async function importStorefrontProductToPos(
    storeUid: string,
    productId: string
): Promise<void> {
    const cleanUid = resolveCashierStoreUid(storeUid);
    let backendDone = false;

    if (getAccessToken() && cleanUid) {
        try {
            const sid = encodeURIComponent(toBackendStoreId(storeUid || cleanUid));
            await apiClient.post(
                `/stores/${sid}/products/${encodeURIComponent(productId)}/import-pos`,
                {}
            );
            backendDone = true;
        } catch {
            // Fall through to RTDB update
        }
    }

    try {
        await rtdbUpdate(rtdbRef(rtdb), {
            [`stores/${cleanUid}/products/${productId}/sellingChannel`]: "both",
            [`stores/${cleanUid}/products/${productId}/updated_at`]: new Date().toISOString(),
        });
    } catch (err) {
        if (!backendDone) throw err;
    }
}

export async function loadCashierNodes(storeUid?: string): Promise<PosNodeInfo[]> {
    const cleanUid = resolveCashierStoreUid(storeUid);

    if (getAccessToken() && cleanUid) {
        try {
            const sid = encodeURIComponent(toBackendStoreId(storeUid || cleanUid));
            const terminals = await apiClient.get<any[]>(`/stores/${sid}/pos/terminals`);
            if (Array.isArray(terminals) && terminals.length > 0) {
                return terminals.map((t) => ({
                    id: String(t.id),
                    name: String(t.name || "POS Register"),
                    branch: String(t.branchName || "Main Branch"),
                    staffName: String(t.staffName || "Cashier"),
                    pin: "••••",
                    status: (String(t.status || "Active").toUpperCase() === "OFFLINE" ? "Offline" : "Active") as PosNodeInfo["status"],
                    todaySales: Number(t.todaySales || 0),
                    todayOrders: Number(t.todayOrders || 0),
                    lastActive: String(t.lastActiveAt || "Active"),
                }));
            }
        } catch {
            // Fall back to RTDB
        }
    }

    const branchesRaw = await fetchStoreSubnode(cleanUid, "branches");
    const liveNodes = parseBranchesPosNodes(branchesRaw);
    if (liveNodes.length > 0) {
        return liveNodes;
    }
    return getStorePosNodes(cleanUid);
}

/**
 * Opens a cashier shift on the NestJS backend (returns shiftId for cash drawer tracking).
 */
export async function openPosShift(
    storeUid: string,
    payload: { terminalId: string; teamMemberId: string; openingFloat: number }
): Promise<PosShiftSession> {
    const fallback: PosShiftSession = {
        id: `local_shift_${Date.now()}`,
        terminalId: payload.terminalId,
        teamMemberId: payload.teamMemberId,
        openingFloat: Number(payload.openingFloat) || 0,
        openedAt: new Date().toISOString(),
        status: "OPEN",
    };

    if (!getAccessToken() || !storeUid) return fallback;
    try {
        const sid = encodeURIComponent(toBackendStoreId(storeUid));
        const res = await apiClient.post<any>(`/stores/${sid}/pos/shifts/open`, {
            terminalId: payload.terminalId,
            teamMemberId: payload.teamMemberId,
            openingFloat: Math.max(0, Number(payload.openingFloat) || 0),
        });
        return {
            id: String(res?.id || fallback.id),
            terminalId: String(res?.terminalId || payload.terminalId),
            teamMemberId: String(res?.teamMemberId || payload.teamMemberId),
            openingFloat: Number(res?.openingFloat ?? payload.openingFloat),
            openedAt: String(res?.openedAt || fallback.openedAt),
            status: "OPEN",
        };
    } catch {
        return fallback;
    }
}

/**
 * Closes an active cashier shift and computes expected cash vs counted drawer cash variance.
 */
export async function closePosShift(
    storeUid: string,
    shiftId: string,
    closingFloat: number,
    fallbackExpectedCash = 0
): Promise<PosShiftSession> {
    if (getAccessToken() && storeUid && shiftId && !shiftId.startsWith("local_shift_")) {
        try {
            const sid = encodeURIComponent(toBackendStoreId(storeUid));
            const res = await apiClient.post<any>(
                `/stores/${sid}/pos/shifts/${encodeURIComponent(shiftId)}/close`,
                { closingFloat: Math.max(0, Number(closingFloat) || 0) }
            );
            return {
                id: String(res?.id || shiftId),
                terminalId: String(res?.terminalId || ""),
                teamMemberId: String(res?.teamMemberId || ""),
                openingFloat: Number(res?.openingFloat || 0),
                openedAt: String(res?.openedAt || ""),
                status: "CLOSED",
                closingFloat: Number(res?.closingFloat ?? closingFloat),
                expectedCash: Number(res?.expectedCash ?? fallbackExpectedCash),
                variance: Number(res?.variance ?? (closingFloat - fallbackExpectedCash)),
                closedAt: String(res?.closedAt || new Date().toISOString()),
            };
        } catch {
            // Fall through to local reconciliation
        }
    }

    return {
        id: shiftId,
        terminalId: "",
        teamMemberId: "",
        openingFloat: 0,
        openedAt: "",
        status: "CLOSED",
        closingFloat,
        expectedCash: fallbackExpectedCash,
        variance: closingFloat - fallbackExpectedCash,
        closedAt: new Date().toISOString(),
    };
}

/**
 * Validates a promo code against the store's live backend discounts catalog.
 */
export async function validatePosPromoCode(
    storeUid: string,
    code: string,
    subtotal: number
): Promise<{ valid: boolean; discountAmount: number; code: string; message?: string }> {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
        return { valid: false, discountAmount: 0, code: "", message: "Enter a promo code." };
    }

    try {
        const sid = encodeURIComponent(toBackendStoreId(storeUid));
        const res = await apiClient.post<any>(
            `/stores/${sid}/discounts/validate`,
            { code: cleanCode, subtotal: Math.max(0, Number(subtotal) || 0) },
            { skipAuth: true }
        );
        return {
            valid: true,
            discountAmount: Number(res?.discountAmount || 0),
            code: String(res?.code || cleanCode),
            message: `Promo ${cleanCode} applied (-${Number(res?.discountAmount || 0).toLocaleString()})`,
        };
    } catch (err: any) {
        return {
            valid: false,
            discountAmount: 0,
            code: cleanCode,
            message: err?.message || "Invalid or expired promo code.",
        };
    }
}

/**
 * Fetches live online storefront orders for fulfillment inside the POS FastCart Queue.
 */
export async function fetchOnlineOrdersForPos(storeUid: string): Promise<PosOnlineOrder[]> {
    if (!getAccessToken() || !storeUid) return [];
    try {
        const sid = encodeURIComponent(toBackendStoreId(storeUid));
        const res = await apiClient.get<any>(`/stores/${sid}/orders?channel=ONLINE&limit=50`);
        const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
        return items.map((o: any) => ({
            id: String(o.id),
            orderNumber: String(o.orderNumber || o.id),
            customerName: String(o.customerName || "Online Customer"),
            customerPhone: String(o.customerPhone || ""),
            shippingAddress: String(o.shippingAddress || ""),
            status: String(o.status || "PENDING").toUpperCase(),
            paymentMethod: String(o.paymentMethod || "COD"),
            totalAmount: Number(o.totalAmount ?? o.amount ?? 0),
            currency: String(o.currency || "EGP"),
            items: Array.isArray(o.items)
                ? o.items.map((it: any) => ({
                      name: String(it.nameSnapshot || it.name || it.title || "Item"),
                      quantity: Number(it.quantity ?? it.qty ?? 1),
                      unitPrice: Number(it.unitPrice ?? it.price ?? 0),
                  }))
                : [],
            createdAt: String(o.createdAt || new Date().toISOString()),
        }));
    } catch {
        return [];
    }
}

export async function updateOnlineOrderStatusFromPos(
    storeUid: string,
    orderId: string,
    status: "ACCEPTED" | "SHIPPED" | "DELIVERED" | "COMPLETED" | "CANCELLED"
): Promise<void> {
    if (!getAccessToken() || !storeUid) return;
    const sid = encodeURIComponent(toBackendStoreId(storeUid));
    await apiClient.patch(`/stores/${sid}/orders/${encodeURIComponent(orderId)}/status`, {
        status,
    });
}

/**
 * Submits a POS transaction through the authoritative NestJS backend (`POST /stores/:id/orders/pos`)
 * with atomic stock decrements, shift linkage, and fallback to legacy RTDB when offline.
 */
export async function submitCashierOrder(payload: {
    storeUid: string;
    terminalId: string;
    terminalName: string;
    shiftId?: string;
    cashierName: string;
    cashierId?: string;
    customerName: string;
    customerPhone: string;
    cart: CartLine[];
    subtotal: number;
    discountAmount: number;
    promoCode?: string;
    manualDiscount?: number;
    vatAmount: number;
    totalDue: number;
    currency?: string;
    paymentMethod: "Cash" | "Card" | "Wallet" | "Mada";
    tenderedAmount: number;
    changeDue: number;
}) {
    const cleanUid = resolveCashierStoreUid(payload.storeUid);
    const currency = payload.currency || "EGP";

    // 1. Primary: Backend API (`POST /stores/:storeId/orders/pos`)
    if (getAccessToken() && cleanUid) {
        try {
            const sid = encodeURIComponent(toBackendStoreId(payload.storeUid || cleanUid));
            const created = await apiClient.post<any>(`/stores/${sid}/orders/pos`, {
                terminalId: payload.terminalId,
                terminalName: payload.terminalName || payload.terminalId,
                ...(payload.shiftId && !payload.shiftId.startsWith("local_shift_")
                    ? { shiftId: payload.shiftId }
                    : {}),
                cashierName: payload.cashierName || "Cashier",
                customerName: payload.customerName || "Walk-in Guest",
                customerPhone: payload.customerPhone || "N/A",
                paymentMethod: payload.paymentMethod,
                ...(payload.promoCode ? { promoCode: payload.promoCode } : {}),
                ...(payload.manualDiscount && payload.manualDiscount > 0
                    ? { manualDiscount: payload.manualDiscount }
                    : {}),
                amountTendered: payload.tenderedAmount || payload.totalDue,
                items: payload.cart.map((line) => ({
                    productId: line.product.id,
                    title: line.product.name,
                    sku: line.product.sku,
                    quantity: line.quantity,
                    unitPrice: line.product.price,
                    size: line.selectedSize || undefined,
                    color: line.product.color || undefined,
                })),
            });

            return {
                id: String(created?.orderNumber || created?.id || `POS-${Date.now()}`),
                storeId: cleanUid,
                terminalId: payload.terminalId,
                terminalName: payload.terminalName,
                cashierName: payload.cashierName,
                customerName: payload.customerName || "Walk-in Guest",
                customerPhone: payload.customerPhone || "N/A",
                items: payload.cart.map((line) => ({
                    productId: line.product.id,
                    title: line.product.name,
                    sku: line.product.sku,
                    price: line.product.price,
                    quantity: line.quantity,
                    size: line.selectedSize,
                    color: line.product.color,
                })),
                subtotal: Number(created?.subtotal ?? payload.subtotal),
                discountAmount: Number(created?.discountAmount ?? payload.discountAmount),
                taxAmount: Number(created?.taxAmount ?? payload.vatAmount),
                totalAmount: Number(created?.totalAmount ?? payload.totalDue),
                currency,
                paymentMethod: payload.paymentMethod,
                amountTendered: payload.tenderedAmount || Number(created?.totalAmount ?? payload.totalDue),
                changeDue: payload.changeDue,
                created_at: String(created?.createdAt || new Date().toISOString()),
            };
        } catch (backendErr) {
            console.warn("Backend POS checkout failed, falling back to local transaction:", backendErr);
        }
    }

    // 2. Fallback: Legacy RTDB / Firestore client transaction
    const transaction = await createPosTransaction({
        storeId: cleanUid,
        terminalId: payload.terminalId,
        terminalName: payload.terminalName,
        cashierName: payload.cashierName,
        customerName: payload.customerName || "Walk-in Guest",
        customerPhone: payload.customerPhone || "N/A",
        items: payload.cart.map((line) => ({
            productId: line.product.id,
            title: line.product.name,
            sku: line.product.sku,
            price: line.product.price,
            quantity: line.quantity,
            size: line.selectedSize,
            color: line.product.color,
        })),
        subtotal: payload.subtotal,
        discountAmount: payload.discountAmount,
        taxAmount: payload.vatAmount,
        totalAmount: payload.totalDue,
        paymentMethod: payload.paymentMethod,
        amountTendered: payload.tenderedAmount || payload.totalDue,
        changeDue: payload.changeDue,
    });

    try {
        const orderKey = transaction.id.replace(/#/g, "");
        const storeOrderRecord = {
            id: transaction.id,
            customer: payload.customerName || "Walk-in Guest",
            customer_name: payload.customerName || "Walk-in Guest",
            phone: payload.customerPhone || "N/A",
            address: `In-Store POS · ${payload.terminalName || payload.terminalId}`,
            status: "Completed",
            channel: "POS",
            payment_method: payload.paymentMethod,
            terminal_id: payload.terminalId,
            cashier_name: payload.cashierName,
            cashier_id: payload.cashierId || "cashier",
            total: `${currency} ${Number(payload.totalDue || 0).toLocaleString()}`,
            amount: Number(payload.totalDue) || 0,
            items: payload.cart.map((line) => ({
                name: line.product.name,
                qty: line.quantity,
                price: line.product.price,
            })),
            created_at: transaction.created_at,
        };

        const stockUpdates: Record<string, any> = {
            [`stores/${cleanUid}/orders/${orderKey}`]: storeOrderRecord,
        };

        for (const line of payload.cart) {
            const nextQty = Math.max(0, Number(line.product.stock || 0) - Number(line.quantity || 0));
            stockUpdates[`stores/${cleanUid}/products/${line.product.id}/stockQty`] = nextQty;
            stockUpdates[`stores/${cleanUid}/products/${line.product.id}/stockText`] = `${nextQty} in Stock`;
        }

        await rtdbUpdate(rtdbRef(rtdb), stockUpdates);
    } catch (rtdbSyncErr) {
        console.warn("Store RTDB POS order/stock sync warning:", rtdbSyncErr);
    }

    return transaction;
}
