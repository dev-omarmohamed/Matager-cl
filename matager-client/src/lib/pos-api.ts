/**
 * Strictly typed API client & offline persistence layer for Matager EG Enterprise POS.
 * Communicates exclusively with NestJS `/api/v1/stores/:storeId/pos/*` endpoints.
 */

import { apiClient as api } from "./api-client";

export type PosPaymentMethod =
  | "CASH"
  | "CARD_TERMINAL"
  | "KASHIER_CARD"
  | "KASHIER_WALLET"
  | "WALLET_MANUAL"
  | "INSTAPAY"
  | "BANK_TRANSFER"
  | "STORE_CREDIT"
  | "LOYALTY"
  | "DEFERRED_CREDIT";

export type ReturnDisposition =
  | "RESTOCK"
  | "DAMAGED"
  | "QUARANTINE"
  | "RETURN_TO_SUPPLIER"
  | "DO_NOT_RESTOCK";

export type ReturnReason =
  | "CUSTOMER_CHANGED_MIND"
  | "DAMAGED"
  | "DEFECTIVE"
  | "WRONG_ITEM"
  | "WRONG_SIZE_COLOR"
  | "QUALITY_ISSUE"
  | "OTHER";

export type CashMovementType =
  | "CASH_IN"
  | "CASH_OUT"
  | "EXPENSE"
  | "CASH_DROP"
  | "SAFE_TRANSFER"
  | "ADJUSTMENT";

export interface PosUnitConversion {
  unit: string;
  factor: number;
  price?: number;
  barcode?: string;
}

export interface PosProductVariant {
  id?: string;
  sku?: string;
  barcode?: string;
  size?: string;
  color?: string;
  label?: string;
  price?: number;
  stockQty?: number;
}

export interface PosProduct {
  id: string;
  name: string;
  nameAr?: string | null;
  sku: string;
  barcode?: string | null;
  barcodes?: string[];
  brand?: string | null;
  category: string;
  price: number;
  originalPrice?: number | null;
  costPrice?: number | null;
  promoDiscountPercent?: number | null;
  stockQty: number;
  branchStock?: Record<string, number>;
  lowStockThreshold?: number;
  unitOfMeasure?: string;
  unitConversions?: PosUnitConversion[];
  variants?: PosProductVariant[] | null;
  primaryImage?: string | null;
  images?: string[];
  sellingChannel?: string;
  taxExempt?: boolean;
  taxRateOverride?: number | null;
  minSellingPrice?: number | null;
  isActive?: boolean;
}

export interface PosTerminal {
  id: string;
  legacyId?: string;
  storeId: string;
  branchId?: string | null;
  branchName?: string;
  name: string;
  staffName?: string;
  status: "ACTIVE" | "OFFLINE" | "SUSPENDED";
  todaySales: number;
  todayOrders: number;
  activeShiftId?: string | null;
  hasPin?: boolean;
  supportedPaymentMethods?: string[];
  hardwareConfig?: Record<string, unknown>;
}

export interface PosShift {
  id: string;
  storeId: string;
  branchId?: string | null;
  terminalId: string;
  terminalName?: string;
  teamMemberId: string;
  cashierId?: string;
  cashierName?: string;
  openingFloat: number;
  closingFloat?: number | null;
  expectedCash?: number | null;
  variance?: number | null;
  varianceThresholdExceeded?: boolean;
  status: "OPEN" | "CLOSED";
  openedAt: string;
  closedAt?: string | null;
  openingNotes?: string | null;
  closingNotes?: string | null;
  totalSales?: number;
  transactionCount?: number;
  paymentBreakdown?: Record<string, number>;
}

export interface PosShiftSummary {
  shiftId: string;
  terminalId: string;
  branchId: string | null;
  status: string;
  openedAt: string;
  closedAt: string | null;
  openingFloat: number;
  cashSales: number;
  cashRefunds: number;
  cashIn: number;
  cashOut: number;
  cashExpenses: number;
  cashDrops: number;
  expectedCash: number;
  closingFloat: number | null;
  variance: number | null;
  nonCashSales: number;
  totalSales: number;
  totalDiscounts: number;
  totalTax: number;
  totalRefunds: number;
  transactionCount: number;
  paymentBreakdown: Record<string, number>;
  cashMovementsCount: number;
}

export interface PosCashMovement {
  id: string;
  shiftId: string;
  type: CashMovementType;
  category: string;
  amount: number;
  reason: string;
  reference?: string | null;
  employeeName?: string;
  approvedByName?: string | null;
  createdAt: string;
}

export interface PosSettings {
  enabled: boolean;
  defaultBranchId: string | null;
  defaultTerminalId: string | null;
  defaultCurrency: string;
  defaultLanguage: "ar" | "en";
  taxInclusive: boolean;
  taxRate: number;
  cashRounding: "NONE" | "NEAREST_0_25" | "NEAREST_0_50" | "NEAREST_1_00";
  requireOpenShift: boolean;
  requireCustomer: boolean;
  allowAnonymousSales: boolean;
  allowNegativeStock: boolean;
  allowSuspendedSales: boolean;
  allowSplitPayments: boolean;
  allowCustomerCredit: boolean;
  allowCashierDiscounts: boolean;
  maxCashierDiscountPercent: number;
  allowPriceOverride: boolean;
  requireApprovalForPriceOverride: boolean;
  requireApprovalForReturns: boolean;
  returnApprovalThreshold: number;
  allowNoReceiptReturns: boolean;
  enforceBranchInventory: boolean;
  allowOfflineCashCheckout: boolean;
  maxOfflineOrderTotal: number;
  cashVarianceThreshold: number;
  requireApprovalOnVariance: boolean;
  loyaltyEnabled: boolean;
  loyaltyPointsPerCurrency: number;
  loyaltyPointValue: number;
  receiptPaperWidth: "58mm" | "80mm" | "A4";
  autoPrintReceipt: boolean;
  showTaxOnReceipt: boolean;
  showQrOnReceipt: boolean;
  receiptHeader: string;
  receiptHeaderAr: string;
  receiptFooter: string;
  receiptFooterAr: string;
  returnPolicy: string;
  returnPolicyAr: string;
  taxRegistrationNumber: string;
  tenders: {
    cash: boolean;
    card: boolean;
    kashier: boolean;
    wallet: boolean;
    instapay: boolean;
    bankTransfer: boolean;
    storeCredit: boolean;
    deferredCredit: boolean;
  };
}

export interface PosCustomer {
  id: string;
  customerCode?: string;
  name: string;
  nameAr?: string | null;
  phone: string;
  normalizedPhone: string;
  email?: string | null;
  address?: string | null;
  tier: "REGULAR" | "SILVER" | "GOLD" | "VIP";
  notes?: string | null;
  loyaltyPoints: number;
  storeCreditBalance: number;
  creditEnabled: boolean;
  creditLimit: number;
  outstandingBalance: number;
  totalSpent: number;
  ordersCount: number;
  returnsCount: number;
  lastPurchaseAt?: string | null;
}

export interface PosCartItemInput {
  productId: string;
  variantId?: string;
  barcode?: string;
  title?: string;
  sku?: string;
  quantity: number;
  unitOfMeasure?: string;
  size?: string;
  color?: string;
  priceOverride?: number;
  discountAmount?: number;
  discountPercent?: number;
  note?: string;
}

export interface PosPaymentAllocationInput {
  method: PosPaymentMethod;
  amount: number;
  amountTendered?: number;
  reference?: string;
  dueDate?: string;
  redirectUrl?: string;
}

export interface PosCheckoutPayload {
  terminalId: string;
  branchId?: string;
  shiftId?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  promoCode?: string;
  cartDiscountAmount?: number;
  cartDiscountPercent?: number;
  serviceCharge?: number;
  deliveryCharge?: number;
  redeemLoyaltyPoints?: number;
  notes?: string;
  discountReason?: string;
  managerPin?: string;
  idempotencyKey: string;
  offlineClientId?: string;
  offlineCreatedAt?: string;
  locale?: "ar" | "en";
  items: PosCartItemInput[];
  payments: PosPaymentAllocationInput[];
}

export interface PosHeldCart {
  id: string;
  label: string;
  terminalId?: string | null;
  cashierName?: string;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  promoCode?: string | null;
  cartDiscountAmount?: number;
  cartDiscountPercent?: number;
  notes?: string | null;
  items: PosCartItemInput[];
  createdAt: string;
}

export interface PosReceiptPayload {
  transaction: Record<string, any>;
  store: {
    id: string;
    name: string;
    nameAr: string;
    logoUrl: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    currency: string;
    taxRegistrationNumber: string | null;
  };
  receiptSettings: {
    paperWidth: "58mm" | "80mm" | "A4";
    showLogo?: boolean;
    showStoreAddress?: boolean;
    showCashierName?: boolean;
    showTerminalCode?: boolean;
    showBarcode?: boolean;
    showTaxOnReceipt: boolean;
    showQrOnReceipt: boolean;
    header: string;
    headerAr: string;
    footer: string;
    footerAr: string;
    returnPolicy: string;
    returnPolicyAr: string;
  };
}

export interface PosBiReport {
  kpis: {
    grossSales: number;
    netSales: number;
    totalCollected: number;
    totalDiscounts: number;
    totalTax: number;
    totalRefunds: number;
    totalExpenses: number;
    totalCashVariance: number;
    transactionCount: number;
    voidedCount: number;
    returnCount: number;
    avgTransactionValue: number;
    grossProfit: number | null;
    costDataComplete: boolean;
  };
  paymentBreakdown: Record<string, { amount: number; count: number }>;
  hourlySales: Array<{ hour: number; sales: number; count: number }>;
  cashierPerformance: Array<{
    cashierId: string;
    cashierName: string;
    sales: number;
    count: number;
    discounts: number;
    items: number;
  }>;
  branchPerformance: Array<{ branchId: string; sales: number; count: number }>;
  topProducts: Array<{
    productId: string;
    name: string;
    sku: string;
    qtySold: number;
    revenue: number;
  }>;
  lowStockProducts: Array<{
    id: string;
    name: string;
    sku: string;
    stockQty: number;
    lowStockThreshold: number;
  }>;
  insights: Array<{
    type: string;
    severity: "info" | "warning" | "critical";
    message: string;
    messageAr: string;
  }>;
}

export function isPosEligibleChannel(rawChannel?: unknown): boolean {
  const ch = String(rawChannel || "both").trim().toLowerCase();
  if (!ch || ch === "both" || ch === "pos" || ch === "cashier" || ch === "all") return true;
  if (ch.includes("pos") || ch.includes("cashier")) return true;
  return false;
}

export function normalizePosProduct(raw: Record<string, any>): PosProduct {
  const images: string[] = Array.isArray(raw.images)
    ? raw.images.filter((u: unknown): u is string => typeof u === "string" && u.trim().length > 0)
    : [];
  const primaryImage =
    (typeof raw.primaryImage === "string" && raw.primaryImage.trim()) ||
    (typeof raw.imageUrl === "string" && raw.imageUrl.trim()) ||
    (typeof raw.image === "string" && raw.image.trim()) ||
    images[0] ||
    null;

  return {
    id: String(raw.id || ""),
    name: String(raw.name || raw.title || "Product"),
    nameAr: raw.nameAr || null,
    sku: String(raw.sku || `SKU-${String(raw.id || "").slice(-6)}`),
    barcode: raw.barcode || null,
    barcodes: Array.isArray(raw.barcodes) ? raw.barcodes : [],
    brand: raw.brand || null,
    category: String(raw.category || raw.subCategory || raw.baseCategory || "General"),
    price: Number(raw.price ?? 0),
    originalPrice: raw.originalPrice != null ? Number(raw.originalPrice) : null,
    costPrice: raw.costPrice != null ? Number(raw.costPrice) : null,
    promoDiscountPercent: raw.promoDiscountPercent != null ? Number(raw.promoDiscountPercent) : null,
    stockQty: Number(raw.stockQty ?? raw.stock ?? 0),
    branchStock: raw.branchStock && typeof raw.branchStock === "object" ? raw.branchStock : undefined,
    lowStockThreshold: raw.lowStockThreshold != null ? Number(raw.lowStockThreshold) : 5,
    unitOfMeasure: raw.unitOfMeasure || "piece",
    unitConversions: Array.isArray(raw.unitConversions) ? raw.unitConversions : [],
    variants: Array.isArray(raw.variants) ? raw.variants : null,
    primaryImage,
    images,
    sellingChannel: String(raw.sellingChannel || raw.channel || "both").trim().toLowerCase(),
    taxExempt: Boolean(raw.taxExempt),
    taxRateOverride: raw.taxRateOverride != null ? Number(raw.taxRateOverride) : null,
    minSellingPrice: raw.minSellingPrice != null ? Number(raw.minSellingPrice) : null,
    isActive: raw.isActive !== false,
  };
}

export function generateIdempotencyKey(prefix = "pos"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const enc = (s: string) => encodeURIComponent(s);

export const posApi = {
  // Settings
  getSettings: (storeId: string) =>
    api.get<PosSettings>(`/stores/${enc(storeId)}/pos/settings`),
  updateSettings: (storeId: string, patch: Partial<PosSettings>) =>
    api.patch<PosSettings>(`/stores/${enc(storeId)}/pos/settings`, patch),

  // Terminals & Branches
  listTerminals: (storeId: string, branchId?: string) =>
    api.get<PosTerminal[]>(
      `/stores/${enc(storeId)}/pos/terminals${branchId ? `?branchId=${enc(branchId)}` : ""}`,
    ),
  listBranches: (storeId: string) =>
    api.get<Array<{ id: string; name: string; address?: string; phone?: string }>>(
      `/stores/${enc(storeId)}/branches`,
    ),
  verifyTerminalPin: (storeId: string, terminalId: string, pin: string) =>
    api.post<{ verified: boolean }>(`/stores/${enc(storeId)}/pos/terminals/${enc(terminalId)}/verify-pin`, { pin }),

  // Products & Barcode
  listProducts: (storeId: string, opts?: { search?: string; category?: string; channel?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    qs.set("limit", String(opts?.limit || 1000));
    if (opts?.channel) qs.set("channel", opts.channel);
    if (opts?.search) qs.set("search", opts.search);
    if (opts?.category && opts.category !== "All") qs.set("category", opts.category);
    return api.get<PosProduct[] | { items: PosProduct[] }>(`/stores/${enc(storeId)}/products?${qs.toString()}`);
  },
  lookupBarcode: (storeId: string, code: string) =>
    api.get<{ product: PosProduct; matchedVariant: PosProductVariant | null; matchedUnit: string }>(
      `/stores/${enc(storeId)}/pos/barcode/${enc(code)}`,
    ),
  registerBarcode: (storeId: string, productId: string, barcode: string, variantId?: string) =>
    api.post<PosProduct>(`/stores/${enc(storeId)}/pos/products/${enc(productId)}/barcode`, {
      barcode,
      variantId,
      setPrimary: true,
    }),

  // Shifts & Cash Movements
  listShifts: (storeId: string, terminalId?: string) =>
    api.get<PosShift[]>(
      `/stores/${enc(storeId)}/pos/shifts${terminalId ? `?terminalId=${enc(terminalId)}` : ""}`,
    ),
  getActiveShift: (storeId: string, terminalId: string) =>
    api.get<PosShift | null>(`/stores/${enc(storeId)}/pos/shifts/active/${enc(terminalId)}`),
  openShift: (
    storeId: string,
    payload: { terminalId: string; branchId?: string; teamMemberId?: string; openingFloat: number; openingNotes?: string },
  ) => api.post<PosShift>(`/stores/${enc(storeId)}/pos/shifts/open`, payload),
  getShiftSummary: (storeId: string, shiftId: string) =>
    api.get<PosShiftSummary>(`/stores/${enc(storeId)}/pos/shifts/${enc(shiftId)}/summary`),
  closeShift: (
    storeId: string,
    shiftId: string,
    payload: { closingFloat: number; closingNotes?: string; managerPin?: string },
  ) => api.post<PosShift>(`/stores/${enc(storeId)}/pos/shifts/${enc(shiftId)}/close`, payload),
  listCashMovements: (storeId: string, shiftId: string) =>
    api.get<PosCashMovement[]>(`/stores/${enc(storeId)}/pos/shifts/${enc(shiftId)}/cash-movements`),
  addCashMovement: (
    storeId: string,
    shiftId: string,
    payload: {
      type: CashMovementType;
      amount: number;
      reason: string;
      category?: string;
      reference?: string;
      managerPin?: string;
    },
  ) => api.post<PosCashMovement>(`/stores/${enc(storeId)}/pos/shifts/${enc(shiftId)}/cash-movements`, payload),

  // Checkout, Preview, Held Carts, Offline Sync, Receipts
  previewCheckout: (storeId: string, payload: Omit<PosCheckoutPayload, "payments" | "idempotencyKey">) =>
    api.post<Record<string, any>>(`/stores/${enc(storeId)}/pos/checkout/preview`, payload),
  checkout: (storeId: string, payload: PosCheckoutPayload) =>
    api.post<{
      transaction: Record<string, any>;
      kashierSessions: Array<{ paymentId: string; checkoutUrl: string; amount: number; method: string }>;
      idempotentReplay?: boolean;
    }>(`/stores/${enc(storeId)}/pos/checkout`, payload, {
      headers: { "Idempotency-Key": payload.idempotencyKey },
    }),
  syncOfflineBatch: (
    storeId: string,
    payload: { terminalId: string; shiftId?: string; transactions: PosCheckoutPayload[] },
  ) =>
    api.post<{
      synced: Array<{ offlineClientId: string; transactionId: string; orderNumber: string }>;
      conflicts: Array<{ offlineClientId: string | null; reason: string }>;
    }>(`/stores/${enc(storeId)}/pos/offline-sync`, payload),

  listHeldCarts: (storeId: string, terminalId?: string) =>
    api.get<PosHeldCart[]>(
      `/stores/${enc(storeId)}/pos/held-carts${terminalId ? `?terminalId=${enc(terminalId)}` : ""}`,
    ),
  holdCart: (storeId: string, payload: Record<string, unknown>) =>
    api.post<PosHeldCart>(`/stores/${enc(storeId)}/pos/held-carts`, payload),
  resumeHeldCart: (storeId: string, heldId: string) =>
    api.post<PosHeldCart>(`/stores/${enc(storeId)}/pos/held-carts/${enc(heldId)}/resume`, {}),
  discardHeldCart: (storeId: string, heldId: string) =>
    api.delete<{ discarded: boolean }>(`/stores/${enc(storeId)}/pos/held-carts/${enc(heldId)}`),

  getReceipt: (storeId: string, transactionId: string) =>
    api.get<PosReceiptPayload>(`/stores/${enc(storeId)}/pos/transactions/${enc(transactionId)}/receipt`),
  reprintReceipt: (storeId: string, transactionId: string) =>
    api.post<PosReceiptPayload>(`/stores/${enc(storeId)}/pos/transactions/${enc(transactionId)}/receipt/reprint`, {}),

  // Transactions & Returns / Exchanges / Voids
  listTransactions: (storeId: string, opts?: { search?: string; status?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    qs.set("channel", "POS");
    qs.set("limit", String(opts?.limit || 50));
    if (opts?.search) qs.set("search", opts.search);
    if (opts?.status && opts.status !== "all") qs.set("status", opts.status);
    return api.get<Record<string, any>[]>(`/stores/${enc(storeId)}/orders?${qs.toString()}`);
  },
  listReturns: (storeId: string) =>
    api.get<Record<string, any>[]>(`/stores/${enc(storeId)}/pos/returns`),
  createReturn: (
    storeId: string,
    payload: {
      originalTransactionId: string;
      terminalId?: string;
      shiftId?: string;
      refundMethod: "CASH" | "ORIGINAL_METHOD" | "STORE_CREDIT" | "BANK_TRANSFER";
      notes?: string;
      managerPin?: string;
      idempotencyKey: string;
      items: Array<{
        productId?: string;
        variantId?: string;
        skuSnapshot?: string;
        quantity: number;
        disposition: ReturnDisposition;
        reason: ReturnReason;
        note?: string;
      }>;
    },
  ) =>
    api.post<Record<string, any>>(`/stores/${enc(storeId)}/pos/returns`, payload, {
      headers: { "Idempotency-Key": payload.idempotencyKey },
    }),
  createExchange: (storeId: string, payload: Record<string, unknown>) =>
    api.post<Record<string, any>>(`/stores/${enc(storeId)}/pos/exchanges`, payload),
  voidTransaction: (
    storeId: string,
    transactionId: string,
    payload: { reason: string; managerPin?: string },
  ) => api.post<Record<string, any>>(`/stores/${enc(storeId)}/pos/transactions/${enc(transactionId)}/void`, payload),

  // Customers CRM
  searchCustomers: (storeId: string, q?: string) =>
    api.get<PosCustomer[]>(
      `/stores/${enc(storeId)}/pos/customers${q ? `?q=${enc(q)}` : ""}`,
    ),
  createCustomer: (
    storeId: string,
    payload: { name: string; nameAr?: string; phone: string; email?: string; address?: string; notes?: string },
  ) => api.post<PosCustomer>(`/stores/${enc(storeId)}/pos/customers`, payload),
  recordCreditRepayment: (
    storeId: string,
    customerId: string,
    payload: { amount: number; method: "CASH" | "CARD_TERMINAL" | "INSTAPAY" | "BANK_TRANSFER"; shiftId?: string; terminalId?: string; reference?: string },
  ) => api.post<Record<string, any>>(`/stores/${enc(storeId)}/pos/customers/${enc(customerId)}/repayments`, payload),

  // Discounts
  validatePromo: (storeId: string, code: string, subtotal: number) =>
    api.post<{ valid: boolean; discountAmount: number; code: string; discountType: string; discountValue: number }>(
      `/stores/${enc(storeId)}/discounts/validate`,
      { code, subtotal },
    ),

  // Reports
  getBiDashboard: (storeId: string, opts?: { from?: string; to?: string; branchId?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.from) qs.set("from", opts.from);
    if (opts?.to) qs.set("to", opts.to);
    if (opts?.branchId) qs.set("branchId", opts.branchId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return api.get<PosBiReport>(`/stores/${enc(storeId)}/pos/reports/dashboard${suffix}`);
  },
};

// ==================== SAFE LOCAL STORAGE / OFFLINE PERSISTENCE ====================

export interface QueuedOfflineTransaction {
  id: string;
  createdAt: string;
  totalAmount: number;
  payload: PosCheckoutPayload;
  lastError?: string | null;
}

const keyFor = (storeId: string, suffix: string) => `matager_pos_v2_${storeId}_${suffix}`;

export const posOfflineStorage = {
  saveCatalog(storeId: string, products: PosProduct[]) {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(keyFor(storeId, "catalog"), JSON.stringify({ updatedAt: Date.now(), products }));
    } catch {
      // Ignore quota errors
    }
  },
  loadCatalog(storeId: string): PosProduct[] {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(keyFor(storeId, "catalog"));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed?.products) ? parsed.products : [];
    } catch {
      return [];
    }
  },
  saveCarts(storeId: string, carts: unknown) {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(keyFor(storeId, "carts"), JSON.stringify(carts));
    } catch {
      // Ignore
    }
  },
  loadCarts<T>(storeId: string, fallback: T): T {
    if (typeof window === "undefined") return fallback;
    try {
      const raw = localStorage.getItem(keyFor(storeId, "carts"));
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  loadOfflineQueue(storeId: string): QueuedOfflineTransaction[] {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(keyFor(storeId, "offline_queue"));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },
  saveOfflineQueue(storeId: string, queue: QueuedOfflineTransaction[]) {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(keyFor(storeId, "offline_queue"), JSON.stringify(queue));
    } catch {
      // Ignore
    }
  },
};
