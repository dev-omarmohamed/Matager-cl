import type {
  LiveDiscount,
  LiveOrder,
  LivePosNode,
  LiveProduct,
  LiveTeamMember,
  StoreOwnerState,
} from "@/lib/storeowner-service";

export type OverviewTimeRange = "7d" | "30d" | "90d" | "all";
export type DashboardSectionId =
  | "overview"
  | "orders"
  | "catalog"
  | "finance"
  | "customers"
  | "store";

export interface DeltaMetric {
  label: string;
  direction: "up" | "down" | "flat";
  pct: number | null;
}

export interface TimeSeriesPoint {
  key: string;
  label: string;
  revenue: number;
  orders: number;
  posRevenue: number;
  onlineRevenue: number;
}

export interface ChannelSplit {
  onlineRevenue: number;
  onlineOrders: number;
  onlineSharePct: number;
  onlineAov: number;
  posRevenue: number;
  posOrders: number;
  posSharePct: number;
  posAov: number;
}

export interface PaymentBreakdownItem {
  method: string;
  orders: number;
  revenue: number;
  sharePct: number;
}

export interface FulfillmentPipeline {
  pending: number;
  accepted: number;
  shipped: number;
  delivered: number;
  cancelled: number;
  total: number;
  fulfillmentRate: number;
  cancellationRate: number;
}

export interface TopProductMetric {
  id: string;
  name: string;
  sku?: string;
  category?: string;
  image?: string;
  unitsSold: number;
  revenue: number;
  stockQty?: number;
  sharePct: number;
}

export interface CategoryMixItem {
  category: string;
  revenue: number;
  units: number;
  sharePct: number;
}

export interface InventoryHealth {
  totalProducts: number;
  healthyCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  inventoryValue: number;
  restockAlerts: LiveProduct[];
}

export interface ReadinessItem {
  id: string;
  done: boolean;
  targetSection: DashboardSectionId;
}

export interface OverviewAnalytics {
  range: OverviewTimeRange;
  revenue: number;
  todayRevenue: number;
  ordersCount: number;
  todayOrders: number;
  customersCount: number;
  repeatCustomersCount: number;
  repeatRatePct: number;
  aov: number;
  avgItemsPerOrder: number;
  deltas: {
    revenue: DeltaMetric;
    orders: DeltaMetric;
    customers: DeltaMetric;
    aov: DeltaMetric;
  };
  series: TimeSeriesPoint[];
  channelSplit: ChannelSplit;
  paymentBreakdown: PaymentBreakdownItem[];
  fulfillment: FulfillmentPipeline;
  topProducts: TopProductMetric[];
  categoryMix: CategoryMixItem[];
  inventory: InventoryHealth;
  readiness: {
    items: ReadinessItem[];
    completedCount: number;
    totalCount: number;
    pct: number;
  };
  activeDiscountsCount: number;
  totalDiscountRedemptions: number;
  activePosCount: number;
  totalPosCount: number;
  activeTeamCount: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDateMs(raw?: string): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function getOrderChannel(order: LiveOrder): "POS" | "ONLINE" {
  const raw = String((order as any).channel || "").toUpperCase();
  if (raw === "POS" || String(order.id || "").toUpperCase().startsWith("POS")) {
    return "POS";
  }
  return "ONLINE";
}

function getOrderPaymentMethod(order: LiveOrder): string {
  const raw = String((order as any).paymentMethod || (order as any).payment_method || "Cash").trim();
  if (!raw) return "Cash";
  const lower = raw.toLowerCase();
  if (lower.includes("cash") || lower.includes("cod")) return "Cash / COD";
  if (lower.includes("card") || lower.includes("kashier") || lower.includes("visa") || lower.includes("master"))
    return "Card / Online";
  if (lower.includes("wallet") || lower.includes("vodafone") || lower.includes("instapay"))
    return "Digital Wallet";
  if (lower.includes("mada")) return "Mada";
  return raw;
}

function getCustomerKey(order: LiveOrder): string {
  return (order.phone || order.email || order.customer || "").trim().toLowerCase();
}

function computeDelta(current: number, previous: number, range: OverviewTimeRange): DeltaMetric {
  if (range === "all") {
    return {
      label: current > 0 ? "All time" : "0%",
      direction: current > 0 ? "up" : "flat",
      pct: null,
    };
  }
  if (previous <= 0 && current <= 0) {
    return { label: "0%", direction: "flat", pct: 0 };
  }
  if (previous <= 0 && current > 0) {
    return { label: "New", direction: "up", pct: 100 };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { label: "0%", direction: "flat", pct: 0 };
  return {
    label: `${pct > 0 ? "+" : ""}${pct}%`,
    direction: pct > 0 ? "up" : "down",
    pct,
  };
}

function formatDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildOverviewAnalytics(params: {
  orders: LiveOrder[];
  products: LiveProduct[];
  discounts: LiveDiscount[];
  posNodes: LivePosNode[];
  teamMembers: LiveTeamMember[];
  storeConfig: StoreOwnerState["storeConfig"];
  range: OverviewTimeRange;
  locale: "en" | "ar";
  now?: Date;
}): OverviewAnalytics {
  const { orders, products, discounts, posNodes, teamMembers, storeConfig, range, locale } = params;
  const now = params.now || new Date();
  const nowMs = now.getTime();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const windowDays = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : null;
  const currentStartMs = windowDays ? startOfToday - (windowDays - 1) * DAY_MS : 0;
  const prevStartMs = windowDays ? currentStartMs - windowDays * DAY_MS : 0;

  const isNonCancelled = (o: LiveOrder) => o.status !== "Cancelled";

  const inCurrentWindow: LiveOrder[] = [];
  const inPrevWindow: LiveOrder[] = [];

  for (const order of orders) {
    const ms = parseDateMs(order.created_at);
    if (!windowDays) {
      inCurrentWindow.push(order);
      continue;
    }
    // Orders with missing/invalid timestamps are treated as current window so no data disappears
    if (ms === null || ms >= currentStartMs) {
      inCurrentWindow.push(order);
    } else if (ms >= prevStartMs && ms < currentStartMs) {
      inPrevWindow.push(order);
    }
  }

  const curValid = inCurrentWindow.filter(isNonCancelled);
  const prevValid = inPrevWindow.filter(isNonCancelled);

  const revenue = curValid.reduce((s, o) => s + (Number(o.amount) || 0), 0);
  const prevRevenue = prevValid.reduce((s, o) => s + (Number(o.amount) || 0), 0);

  const ordersCount = curValid.length;
  const prevOrdersCount = prevValid.length;

  const todayValid = curValid.filter((o) => {
    const ms = parseDateMs(o.created_at);
    return ms !== null && ms >= startOfToday && ms <= nowMs + DAY_MS;
  });
  const todayRevenue = todayValid.reduce((s, o) => s + (Number(o.amount) || 0), 0);
  const todayOrders = todayValid.length;

  const curCustomerCounts = new Map<string, number>();
  for (const o of inCurrentWindow) {
    const k = getCustomerKey(o);
    if (k) curCustomerCounts.set(k, (curCustomerCounts.get(k) || 0) + 1);
  }
  const prevCustomers = new Set(inPrevWindow.map(getCustomerKey).filter(Boolean)).size;
  const customersCount = curCustomerCounts.size;
  const repeatCustomersCount = Array.from(curCustomerCounts.values()).filter((c) => c > 1).length;
  const repeatRatePct =
    customersCount > 0 ? Math.round((repeatCustomersCount / customersCount) * 100) : 0;

  const aov = ordersCount > 0 ? Math.round(revenue / ordersCount) : 0;
  const prevAov = prevOrdersCount > 0 ? Math.round(prevRevenue / prevOrdersCount) : 0;

  const totalItemsSold = curValid.reduce(
    (sum, o) => sum + (Array.isArray(o.items) ? o.items.reduce((s, it) => s + (Number(it.qty) || 1), 0) : 1),
    0,
  );
  const avgItemsPerOrder =
    ordersCount > 0 ? Math.round((totalItemsSold / ordersCount) * 10) / 10 : 0;

  /* ── Time Series Buckets ── */
  const dateFmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", {
    month: "short",
    day: "numeric",
  });
  const monthFmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", {
    month: "short",
    year: "2-digit",
  });

  const series: TimeSeriesPoint[] = [];

  if (range === "7d" || range === "30d") {
    const days = range === "7d" ? 7 : 30;
    const bucketMap = new Map<string, TimeSeriesPoint>();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(startOfToday - i * DAY_MS);
      const key = formatDayKey(d);
      const pt: TimeSeriesPoint = {
        key,
        label: dateFmt.format(d),
        revenue: 0,
        orders: 0,
        posRevenue: 0,
        onlineRevenue: 0,
      };
      bucketMap.set(key, pt);
      series.push(pt);
    }
    for (const o of curValid) {
      const ms = parseDateMs(o.created_at);
      const d = ms ? new Date(ms) : now;
      const key = formatDayKey(d);
      const pt = bucketMap.get(key);
      if (pt) {
        const amt = Number(o.amount) || 0;
        pt.revenue += amt;
        pt.orders += 1;
        if (getOrderChannel(o) === "POS") pt.posRevenue += amt;
        else pt.onlineRevenue += amt;
      }
    }
  } else if (range === "90d") {
    // 13 weekly buckets
    const weeks = 13;
    for (let i = weeks - 1; i >= 0; i--) {
      const bucketEnd = startOfToday - i * 7 * DAY_MS + DAY_MS;
      const bucketStart = bucketEnd - 7 * DAY_MS;
      const labelDate = new Date(bucketStart);
      series.push({
        key: `w-${i}`,
        label: dateFmt.format(labelDate),
        revenue: 0,
        orders: 0,
        posRevenue: 0,
        onlineRevenue: 0,
      });
    }
    for (const o of curValid) {
      const ms = parseDateMs(o.created_at) ?? nowMs;
      const daysAgo = Math.max(0, Math.floor((startOfToday + DAY_MS - 1 - ms) / DAY_MS));
      const weekFromEnd = Math.min(weeks - 1, Math.floor(daysAgo / 7));
      const idx = weeks - 1 - weekFromEnd;
      const pt = series[idx];
      if (pt) {
        const amt = Number(o.amount) || 0;
        pt.revenue += amt;
        pt.orders += 1;
        if (getOrderChannel(o) === "POS") pt.posRevenue += amt;
        else pt.onlineRevenue += amt;
      }
    }
  } else {
    // "all": last 6 months (or months present in orders, up to 12)
    const monthMap = new Map<string, TimeSeriesPoint>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      monthMap.set(key, {
        key,
        label: monthFmt.format(d),
        revenue: 0,
        orders: 0,
        posRevenue: 0,
        onlineRevenue: 0,
      });
    }
    for (const o of curValid) {
      const ms = parseDateMs(o.created_at);
      const d = ms ? new Date(ms) : now;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!monthMap.has(key)) {
        monthMap.set(key, {
          key,
          label: monthFmt.format(new Date(d.getFullYear(), d.getMonth(), 1)),
          revenue: 0,
          orders: 0,
          posRevenue: 0,
          onlineRevenue: 0,
        });
      }
      const pt = monthMap.get(key)!;
      const amt = Number(o.amount) || 0;
      pt.revenue += amt;
      pt.orders += 1;
      if (getOrderChannel(o) === "POS") pt.posRevenue += amt;
      else pt.onlineRevenue += amt;
    }
    series.push(
      ...Array.from(monthMap.values())
        .sort((a, b) => a.key.localeCompare(b.key))
        .slice(-12),
    );
  }

  /* ── Omnichannel Split ── */
  let posRevenue = 0;
  let posOrders = 0;
  let onlineRevenue = 0;
  let onlineOrders = 0;
  for (const o of curValid) {
    const amt = Number(o.amount) || 0;
    if (getOrderChannel(o) === "POS") {
      posRevenue += amt;
      posOrders += 1;
    } else {
      onlineRevenue += amt;
      onlineOrders += 1;
    }
  }
  const channelTotalRev = posRevenue + onlineRevenue;
  const channelSplit: ChannelSplit = {
    onlineRevenue,
    onlineOrders,
    onlineSharePct: channelTotalRev > 0 ? Math.round((onlineRevenue / channelTotalRev) * 100) : 0,
    onlineAov: onlineOrders > 0 ? Math.round(onlineRevenue / onlineOrders) : 0,
    posRevenue,
    posOrders,
    posSharePct: channelTotalRev > 0 ? Math.round((posRevenue / channelTotalRev) * 100) : 0,
    posAov: posOrders > 0 ? Math.round(posRevenue / posOrders) : 0,
  };

  /* ── Payment Method Breakdown ── */
  const payMap = new Map<string, { orders: number; revenue: number }>();
  for (const o of curValid) {
    const m = getOrderPaymentMethod(o);
    const cur = payMap.get(m) || { orders: 0, revenue: 0 };
    cur.orders += 1;
    cur.revenue += Number(o.amount) || 0;
    payMap.set(m, cur);
  }
  const paymentBreakdown: PaymentBreakdownItem[] = Array.from(payMap.entries())
    .map(([method, data]) => ({
      method,
      orders: data.orders,
      revenue: data.revenue,
      sharePct: revenue > 0 ? Math.round((data.revenue / revenue) * 100) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 4);

  /* ── Fulfillment Pipeline ── */
  const fulfillment: FulfillmentPipeline = {
    pending: 0,
    accepted: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
    total: inCurrentWindow.length,
    fulfillmentRate: 0,
    cancellationRate: 0,
  };
  for (const o of inCurrentWindow) {
    switch (o.status) {
      case "Pending":
        fulfillment.pending += 1;
        break;
      case "Accepted":
        fulfillment.accepted += 1;
        break;
      case "Shipped":
        fulfillment.shipped += 1;
        break;
      case "Delivered":
      case "Completed":
        fulfillment.delivered += 1;
        break;
      case "Cancelled":
        fulfillment.cancelled += 1;
        break;
    }
  }
  const nonCancelTotal = fulfillment.total - fulfillment.cancelled;
  fulfillment.fulfillmentRate =
    nonCancelTotal > 0 ? Math.round((fulfillment.delivered / nonCancelTotal) * 100) : 0;
  fulfillment.cancellationRate =
    fulfillment.total > 0 ? Math.round((fulfillment.cancelled / fulfillment.total) * 100) : 0;

  /* ── Top Products & Category Mix ── */
  const productLookupByName = new Map<string, LiveProduct>();
  for (const p of products) {
    productLookupByName.set(p.name.trim().toLowerCase(), p);
  }

  const salesByProduct = new Map<
    string,
    {
      id: string;
      name: string;
      sku?: string;
      category?: string;
      image?: string;
      unitsSold: number;
      revenue: number;
      stockQty?: number;
    }
  >();
  const salesByCategory = new Map<string, { revenue: number; units: number }>();

  for (const o of curValid) {
    for (const item of o.items || []) {
      const name = String(item.name || "Item").trim();
      const key = name.toLowerCase();
      const qty = Number(item.qty) || 1;
      const unitPrice = Number(item.price) || 0;
      const lineRev = unitPrice * qty;
      const catalogMatch = productLookupByName.get(key);
      const cat = catalogMatch?.category || "General";

      const prev = salesByProduct.get(key);
      if (prev) {
        prev.unitsSold += qty;
        prev.revenue += lineRev;
      } else {
        salesByProduct.set(key, {
          id: catalogMatch?.id || key,
          name: catalogMatch?.name || name,
          sku: catalogMatch?.sku,
          category: cat,
          image: catalogMatch?.image,
          unitsSold: qty,
          revenue: lineRev,
          stockQty: catalogMatch?.stockQty,
        });
      }

      const prevCat = salesByCategory.get(cat) || { revenue: 0, units: 0 };
      prevCat.revenue += lineRev;
      prevCat.units += qty;
      salesByCategory.set(cat, prevCat);
    }
  }

  const totalProdRev = Array.from(salesByProduct.values()).reduce((s, p) => s + p.revenue, 0);
  const topProducts: TopProductMetric[] = Array.from(salesByProduct.values())
    .sort((a, b) => b.revenue - a.revenue || b.unitsSold - a.unitsSold)
    .slice(0, 5)
    .map((p) => ({
      ...p,
      sharePct: totalProdRev > 0 ? Math.round((p.revenue / totalProdRev) * 100) : 0,
    }));

  const categoryMix: CategoryMixItem[] = Array.from(salesByCategory.entries())
    .map(([category, d]) => ({
      category,
      revenue: d.revenue,
      units: d.units,
      sharePct: totalProdRev > 0 ? Math.round((d.revenue / totalProdRev) * 100) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 4);

  /* ── Inventory Health ── */
  const outOfStock = products.filter((p) => Number(p.stockQty ?? 0) <= 0);
  const lowStock = products.filter((p) => {
    const q = Number(p.stockQty ?? 0);
    return q > 0 && q <= 5;
  });
  const healthyCount = Math.max(0, products.length - outOfStock.length - lowStock.length);
  const inventoryValue = products.reduce(
    (sum, p) => sum + Math.max(0, Number(p.price) || 0) * Math.max(0, Number(p.stockQty) || 0),
    0,
  );
  const restockAlerts = [...outOfStock, ...lowStock]
    .sort((a, b) => Number(a.stockQty ?? 0) - Number(b.stockQty ?? 0))
    .slice(0, 5);

  const inventory: InventoryHealth = {
    totalProducts: products.length,
    healthyCount,
    lowStockCount: lowStock.length,
    outOfStockCount: outOfStock.length,
    inventoryValue: Math.round(inventoryValue),
    restockAlerts,
  };

  /* ── Store Readiness Checklist ── */
  const activePosCount = posNodes.filter((n) => n.status === "Active").length;
  const activeDiscounts = discounts.filter((d) => String(d.status).toLowerCase() === "active");
  const totalDiscountRedemptions = discounts.reduce((s, d) => s + (Number(d.usageCount) || 0), 0);
  const activeTeamCount = teamMembers.filter(
    (m) => String(m.status || "Active").toLowerCase() === "active",
  ).length;

  const readinessItems: ReadinessItem[] = [
    {
      id: "profile",
      done: Boolean(storeConfig?.store_name && storeConfig.store_name !== "My Store"),
      targetSection: "store",
    },
    {
      id: "catalog",
      done: products.length > 0,
      targetSection: "catalog",
    },
    {
      id: "pos",
      done: posNodes.length > 0,
      targetSection: "store",
    },
    {
      id: "discount",
      done: discounts.length > 0,
      targetSection: "catalog",
    },
    {
      id: "team",
      done: teamMembers.length > 0,
      targetSection: "store",
    },
  ];
  const completedCount = readinessItems.filter((i) => i.done).length;

  return {
    range,
    revenue,
    todayRevenue,
    ordersCount,
    todayOrders,
    customersCount,
    repeatCustomersCount,
    repeatRatePct,
    aov,
    avgItemsPerOrder,
    deltas: {
      revenue: computeDelta(revenue, prevRevenue, range),
      orders: computeDelta(ordersCount, prevOrdersCount, range),
      customers: computeDelta(customersCount, prevCustomers, range),
      aov: computeDelta(aov, prevAov, range),
    },
    series,
    channelSplit,
    paymentBreakdown,
    fulfillment,
    topProducts,
    categoryMix,
    inventory,
    readiness: {
      items: readinessItems,
      completedCount,
      totalCount: readinessItems.length,
      pct: Math.round((completedCount / readinessItems.length) * 100),
    },
    activeDiscountsCount: activeDiscounts.length,
    totalDiscountRedemptions,
    activePosCount,
    totalPosCount: posNodes.length,
    activeTeamCount,
  };
}
