import type {
  LiveOrder,
  LiveProduct,
  LiveDiscount,
  LivePosNode,
  LiveTeamMember,
} from "./storeowner-service";

export type DashboardSectionId =
  | "overview"
  | "orders"
  | "catalog"
  | "finance"
  | "customers"
  | "builder"
  | "store"
  | "reports"
  | "features";

export type SearchCategory =
  | "all"
  | "orders"
  | "products"
  | "customers"
  | "discounts"
  | "operations"
  | "actions";

export interface DerivedCustomer {
  key: string;
  name: string;
  phone: string;
  email: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string;
}

export type SearchResultKind =
  | "order"
  | "product"
  | "customer"
  | "discount"
  | "pos"
  | "team"
  | "section"
  | "action";

export type SearchActionId =
  | "create-order"
  | "create-product"
  | "create-discount"
  | "open-storefront"
  | "open-cashier"
  | "toggle-theme"
  | "toggle-locale";

export interface SearchResultItem {
  id: string;
  kind: SearchResultKind;
  category: Exclude<SearchCategory, "all">;
  title: string;
  subtitle: string;
  meta?: string;
  badge?: {
    label: string;
    tone: "blue" | "green" | "amber" | "red" | "purple" | "neutral";
  };
  icon: string;
  thumbnail?: string;
  section: DashboardSectionId;
  filterText?: string;
  score: number;
  order?: LiveOrder;
  product?: LiveProduct;
  customer?: DerivedCustomer;
  discount?: LiveDiscount;
  posNode?: LivePosNode;
  teamMember?: LiveTeamMember;
  actionId?: SearchActionId;
}

export interface SearchDataset {
  orders: LiveOrder[];
  products: LiveProduct[];
  discounts: LiveDiscount[];
  posNodes: LivePosNode[];
  teamMembers: LiveTeamMember[];
  currency: string;
}

export interface SearchLocalization {
  tr: (en: string, ar: string) => string;
}

/* ─────────────────────────── Text Normalization ─────────────────────────── */

const ARABIC_DIACRITICS = /[\u064B-\u065F\u0670\u0640]/g;
const ARABIC_INDIC_DIGITS = /[\u0660-\u0669]/g;
const EXTENDED_ARABIC_DIGITS = /[\u06F0-\u06F9]/g;

/**
 * Normalizes English & Arabic text for resilient search matching:
 * - Lowercases Latin text
 * - Strips Arabic tashkeel / tatweel
 * - Unifies Alef variants (أ/إ/آ -> ا), Teh Marbuta (ة -> ه), Alef Maksura (ى -> ي)
 * - Converts Arabic-Indic digits (٠-٩ / ۰-۹) to ASCII 0-9
 */
export function normalizeSearchText(input: unknown): string {
  if (input === null || input === undefined) return "";
  return String(input)
    .toLowerCase()
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(ARABIC_INDIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(EXTENDED_ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeQuery(rawQuery: string): string[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) return [];
  return normalized.split(" ").filter(Boolean);
}

/**
 * Checks whether all query tokens match across the provided searchable fields,
 * returning a relevance score (> 0) or 0 if no match.
 */
function scoreMatch(
  tokens: string[],
  primaryFields: string[],
  secondaryFields: string[] = []
): number {
  if (tokens.length === 0) return 0;

  const normPrimary = primaryFields.map(normalizeSearchText).filter(Boolean);
  const normSecondary = secondaryFields.map(normalizeSearchText).filter(Boolean);
  const allFields = [...normPrimary, ...normSecondary];
  if (allFields.length === 0) return 0;

  let totalScore = 0;

  for (const token of tokens) {
    let tokenBest = 0;

    for (const field of normPrimary) {
      if (field === token) {
        tokenBest = Math.max(tokenBest, 120);
      } else if (field.startsWith(token)) {
        tokenBest = Math.max(tokenBest, 90);
      } else if (field.includes(` ${token}`) || field.includes(`-${token}`) || field.includes(`#${token}`)) {
        tokenBest = Math.max(tokenBest, 75);
      } else if (field.includes(token)) {
        tokenBest = Math.max(tokenBest, 60);
      }
    }

    if (tokenBest < 60) {
      for (const field of normSecondary) {
        if (field === token) {
          tokenBest = Math.max(tokenBest, 55);
        } else if (field.startsWith(token)) {
          tokenBest = Math.max(tokenBest, 45);
        } else if (field.includes(token)) {
          tokenBest = Math.max(tokenBest, 30);
        }
      }
    }

    // All tokens must match somewhere (AND semantics)
    if (tokenBest === 0) return 0;
    totalScore += tokenBest;
  }

  // Exact full-phrase bonus on primary fields
  const fullPhrase = tokens.join(" ");
  if (normPrimary.some((f) => f === fullPhrase)) {
    totalScore += 80;
  } else if (normPrimary.some((f) => f.startsWith(fullPhrase))) {
    totalScore += 40;
  }

  return totalScore;
}

/**
 * Splits display text into normal and highlighted segments for rendering `<mark>`.
 * Works reliably with case-insensitive matching and normalized Arabic tokens.
 */
export function splitHighlightSegments(
  text: string,
  rawQuery: string
): Array<{ text: string; match: boolean }> {
  if (!text) return [];
  const tokens = tokenizeQuery(rawQuery);
  if (tokens.length === 0) return [{ text, match: false }];

  // Build normalized character mapping back to original string indices
  const normChars: string[] = [];
  const origIndices: number[] = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ARABIC_DIACRITICS.test(ch)) {
      ARABIC_DIACRITICS.lastIndex = 0;
      continue;
    }
    ARABIC_DIACRITICS.lastIndex = 0;
    const norm = normalizeSearchText(ch);
    // Keep spaces so index mapping stays aligned
    const mapped = ch === " " ? " " : norm;
    if (!mapped) continue;
    for (let k = 0; k < mapped.length; k++) {
      normChars.push(mapped[k]);
      origIndices.push(i);
    }
  }

  const normStr = normChars.join("");
  const mask = new Array<boolean>(text.length).fill(false);

  for (const token of tokens) {
    if (!token) continue;
    let start = 0;
    while (start < normStr.length) {
      const idx = normStr.indexOf(token, start);
      if (idx === -1) break;
      for (let j = idx; j < idx + token.length; j++) {
        const origIdx = origIndices[j];
        if (origIdx !== undefined) mask[origIdx] = true;
      }
      start = idx + token.length;
    }
  }

  const segments: Array<{ text: string; match: boolean }> = [];
  let currentText = "";
  let currentMatch = mask[0] || false;

  for (let i = 0; i < text.length; i++) {
    const m = mask[i];
    if (m === currentMatch) {
      currentText += text[i];
    } else {
      if (currentText) segments.push({ text: currentText, match: currentMatch });
      currentText = text[i];
      currentMatch = m;
    }
  }
  if (currentText) {
    segments.push({ text: currentText, match: currentMatch });
  }

  return segments;
}

/* ─────────────────────────── Derived Customers ─────────────────────────── */

export function deriveCustomersFromOrders(
  orders: LiveOrder[],
  fallbackName: string
): DerivedCustomer[] {
  const map = new Map<string, DerivedCustomer>();

  for (const o of orders || []) {
    const rec = o as unknown as Record<string, unknown>;
    const phone = String(rec.customerPhone || o.phone || "").trim();
    const email = String(rec.customerEmail || o.email || "").trim();
    const name = String(rec.customerName || o.customer || fallbackName).trim() || fallbackName;
    const key = `${phone || email || name}:${name}`.toLowerCase();

    const prev = map.get(key) || {
      key,
      name,
      phone,
      email,
      ordersCount: 0,
      totalSpent: 0,
      lastOrderAt: o.created_at || "",
    };

    prev.ordersCount += 1;
    const amt =
      Number(o.amount) ||
      (typeof o.total === "number"
        ? o.total
        : Number(String(o.total || "").replace(/[^0-9.]/g, ""))) ||
      0;
    prev.totalSpent += amt;
    if (o.created_at && o.created_at > prev.lastOrderAt) {
      prev.lastOrderAt = o.created_at;
    }
    if (!prev.phone && phone) prev.phone = phone;
    if (!prev.email && email) prev.email = email;

    map.set(key, prev);
  }

  return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
}

/* ─────────────────────────── Static Sections & Actions ─────────────────────────── */

interface StaticCommandDef {
  id: string;
  kind: "section" | "action";
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  keywords: string[];
  icon: string;
  section: DashboardSectionId;
  actionId?: SearchActionId;
}

const STATIC_COMMANDS: StaticCommandDef[] = [
  {
    id: "sec-overview",
    kind: "section",
    titleEn: "Overview",
    titleAr: "نظرة عامة",
    subtitleEn: "KPIs, revenue summary & merchant pulse",
    subtitleAr: "مؤشرات الأداء وملخص الإيرادات",
    keywords: ["overview", "home", "kpi", "dashboard", "analytics", "نظرة عامة", "الرئيسية", "ملخص"],
    icon: "bi-speedometer2",
    section: "overview",
  },
  {
    id: "sec-orders",
    kind: "section",
    titleEn: "Orders",
    titleAr: "الطلبات",
    subtitleEn: "Track, fulfill, and manage store & POS orders",
    subtitleAr: "متابعة وتنفيذ طلبات المتجر والكاشير",
    keywords: ["orders", "fulfillment", "shipping", "pending", "delivered", "الطلبات", "الشحن", "التوصيل"],
    icon: "bi-bag-check",
    section: "orders",
  },
  {
    id: "sec-catalog",
    kind: "section",
    titleEn: "Catalog & Stock",
    titleAr: "الكتالوج والمخزون",
    subtitleEn: "Products, inventory levels, discounts & wholesalers",
    subtitleAr: "المنتجات والمخزون وأكواد الخصم وتجار الجملة",
    keywords: ["catalog", "inventory", "products", "stock", "sku", "discounts", "الكتالوج", "المخزون", "المنتجات", "الخصومات"],
    icon: "bi-box-seam",
    section: "catalog",
  },
  {
    id: "sec-finance",
    kind: "section",
    titleEn: "Finance & Settlements",
    titleAr: "المالية والتسويات",
    subtitleEn: "Revenue breakdown, payouts & financial analytics",
    subtitleAr: "تحليلات الإيرادات والمدفوعات والتسويات",
    keywords: ["finance", "revenue", "payout", "settlement", "money", "earnings", "المالية", "الإيرادات", "الأرباح"],
    icon: "bi-cash-stack",
    section: "finance",
  },
  {
    id: "sec-customers",
    kind: "section",
    titleEn: "Customers",
    titleAr: "العملاء",
    subtitleEn: "Customer directory, spend history & reviews",
    subtitleAr: "دليل العملاء وسجل المشتريات والتقييمات",
    keywords: ["customers", "crm", "buyers", "clients", "reviews", "العملاء", "المشترين", "التقييمات"],
    icon: "bi-people",
    section: "customers",
  },
  {
    id: "sec-store",
    kind: "section",
    titleEn: "Store & POS Settings",
    titleAr: "إعدادات المتجر والكاشير",
    subtitleEn: "Storefront config, POS terminals, team & ad tracking",
    subtitleAr: "إعدادات المتجر ونقاط البيع والفريق وتتبع الإعلانات",
    keywords: ["store", "settings", "pos", "terminals", "team", "staff", "pixels", "المتجر", "الإعدادات", "الكاشير", "الفريق"],
    icon: "bi-shop",
    section: "store",
  },
  {
    id: "act-create-order",
    kind: "action",
    titleEn: "Create New Order",
    titleAr: "إنشاء طلب جديد",
    subtitleEn: "Quickly record a manual customer order",
    subtitleAr: "تسجيل طلب جديد لعميل بشكل سريع",
    keywords: ["new order", "add order", "create order", "manual order", "طلب جديد", "إنشاء طلب", "اضافة طلب"],
    icon: "bi-plus-circle",
    section: "orders",
    actionId: "create-order",
  },
  {
    id: "act-create-product",
    kind: "action",
    titleEn: "Add New Product",
    titleAr: "إضافة منتج جديد",
    subtitleEn: "Launch the 4-step product creation wizard",
    subtitleAr: "فتح معالج إضافة منتج جديد",
    keywords: ["new product", "add product", "create product", "inventory", "منتج جديد", "إضافة منتج"],
    icon: "bi-box-seam-fill",
    section: "catalog",
    actionId: "create-product",
  },
  {
    id: "act-create-discount",
    kind: "action",
    titleEn: "Create Discount Code",
    titleAr: "إنشاء كود خصم",
    subtitleEn: "Add a percentage or fixed promo code",
    subtitleAr: "إضافة كود خصم بنسبة مئوية أو مبلغ ثابت",
    keywords: ["new discount", "promo", "coupon", "voucher", "كود خصم", "كوبون", "خصم جديد"],
    icon: "bi-percent",
    section: "catalog",
    actionId: "create-discount",
  },
  {
    id: "act-open-cashier",
    kind: "action",
    titleEn: "Open POS Cashier Terminal",
    titleAr: "فتح نقطة بيع الكاشير",
    subtitleEn: "Launch the live point-of-sale register in a new tab",
    subtitleAr: "فتح شاشة الكاشير المباشرة في تبويب جديد",
    keywords: ["pos", "cashier", "register", "terminal", "كاشير", "نقطة بيع"],
    icon: "bi-pc-display",
    section: "store",
    actionId: "open-cashier",
  },
  {
    id: "act-open-storefront",
    kind: "action",
    titleEn: "Open Live Storefront",
    titleAr: "فتح المتجر الإلكتروني",
    subtitleEn: "Preview your live customer-facing store",
    subtitleAr: "معاينة متجرك الإلكتروني المباشر",
    keywords: ["storefront", "website", "live store", "preview", "المتجر الإلكتروني", "معاينة المتجر"],
    icon: "bi-globe2",
    section: "store",
    actionId: "open-storefront",
  },
  {
    id: "act-toggle-theme",
    kind: "action",
    titleEn: "Toggle Light / Dark Theme",
    titleAr: "تبديل المظهر الفاتح / الداكن",
    subtitleEn: "Switch dashboard color appearance",
    subtitleAr: "تغيير ألوان واجهة لوحة التحكم",
    keywords: ["theme", "dark", "light", "mode", "appearance", "المظهر", "الوضع الداكن", "الوضع الفاتح"],
    icon: "bi-circle-half",
    section: "overview",
    actionId: "toggle-theme",
  },
  {
    id: "act-toggle-locale",
    kind: "action",
    titleEn: "Switch Language (EN / العربية)",
    titleAr: "تبديل اللغة (العربية / EN)",
    subtitleEn: "Toggle between English and Arabic interface",
    subtitleAr: "التبديل بين الواجهة العربية والإنجليزية",
    keywords: ["language", "arabic", "english", "locale", "translate", "اللغة", "عربي", "انجليزي"],
    icon: "bi-translate",
    section: "overview",
    actionId: "toggle-locale",
  },
];

/* ─────────────────────────── Unified Search Execution ─────────────────────────── */

function orderStatusTone(status: string): "amber" | "blue" | "purple" | "green" | "red" {
  switch (status) {
    case "Accepted":
      return "blue";
    case "Shipped":
      return "purple";
    case "Delivered":
    case "Completed":
      return "green";
    case "Cancelled":
      return "red";
    default:
      return "amber";
  }
}

export function getDefaultCommands(loc: SearchLocalization): SearchResultItem[] {
  return STATIC_COMMANDS.map((cmd) => ({
    id: cmd.id,
    kind: cmd.kind,
    category: "actions",
    title: loc.tr(cmd.titleEn, cmd.titleAr),
    subtitle: loc.tr(cmd.subtitleEn, cmd.subtitleAr),
    icon: cmd.icon,
    section: cmd.section,
    actionId: cmd.actionId,
    score: cmd.kind === "section" ? 20 : 10,
  }));
}

export function searchDashboardData(
  rawQuery: string,
  data: SearchDataset,
  loc: SearchLocalization
): SearchResultItem[] {
  const tokens = tokenizeQuery(rawQuery);
  if (tokens.length === 0) {
    return getDefaultCommands(loc);
  }

  const results: SearchResultItem[] = [];
  const { tr } = loc;
  const currency = data.currency || "EGP";

  // 1. Orders
  for (const o of data.orders || []) {
    const rec = o as unknown as Record<string, unknown>;
    const orderNum = String(rec.orderNumber || o.id);
    const channel = String(rec.channel || "ONLINE").toUpperCase();
    const paymentMethod = String(rec.paymentMethod || "");
    const itemNames = (o.items || []).map((i) => i.name).join(" ");

    const score = scoreMatch(
      tokens,
      [o.id, orderNum, o.customer, o.phone],
      [o.email, o.status, o.address, paymentMethod, channel, itemNames, String(o.amount), o.total]
    );

    if (score > 0) {
      results.push({
        id: `order-${o.id}`,
        kind: "order",
        category: "orders",
        title: orderNum,
        subtitle: [o.customer, o.phone || o.email].filter(Boolean).join(" · "),
        meta: o.total || `${currency} ${Number(o.amount || 0).toLocaleString()}`,
        badge: {
          label: `${o.status}${channel === "POS" ? " · POS" : ""}`,
          tone: orderStatusTone(o.status),
        },
        icon: "bi-bag-check",
        section: "orders",
        filterText: orderNum,
        score: score + 5,
        order: o,
      });
    }
  }

  // 2. Products
  for (const p of data.products || []) {
    const stockState =
      p.stockQty <= 0
        ? "out of stock depleted نفذ من المخزون"
        : p.stockQty < 5
          ? "low stock مخزون منخفض"
          : "in stock متوفر";

    const score = scoreMatch(
      tokens,
      [p.name, p.sku],
      [
        p.category,
        p.brand || "",
        p.baseCategory || "",
        p.subCategory || "",
        p.promoCode || "",
        p.notes || "",
        stockState,
        String(p.price),
      ]
    );

    if (score > 0) {
      const priceNum = Number(p.price || 0);
      const stockTone: "green" | "amber" | "red" =
        p.stockQty <= 0 ? "red" : p.stockQty < 5 ? "amber" : "green";
      const stockLabel =
        p.stockQty <= 0
          ? tr("Out of stock", "نفذ المخزون")
          : p.stockQty < 5
            ? tr(`Low (${p.stockQty})`, `منخفض (${p.stockQty})`)
            : tr(`${p.stockQty} in stock`, `${p.stockQty} متوفر`);

      results.push({
        id: `product-${p.id}`,
        kind: "product",
        category: "products",
        title: p.name,
        subtitle: [p.sku, p.category, p.brand].filter(Boolean).join(" · "),
        meta: `${p.currency || currency} ${priceNum.toLocaleString()}`,
        badge: {
          label: stockLabel,
          tone: stockTone,
        },
        icon: "bi-box-seam",
        thumbnail: p.image || p.images?.[0],
        section: "catalog",
        filterText: p.sku || p.name,
        score: score + 4,
        product: p,
      });
    }
  }

  // 3. Customers (derived from orders)
  const customers = deriveCustomersFromOrders(
    data.orders,
    tr("Guest Customer", "عميل زائر")
  );
  for (const c of customers) {
    const score = scoreMatch(
      tokens,
      [c.name, c.phone, c.email],
      [String(c.ordersCount), String(c.totalSpent)]
    );

    if (score > 0) {
      results.push({
        id: `customer-${c.key}`,
        kind: "customer",
        category: "customers",
        title: c.name,
        subtitle: [c.phone, c.email].filter(Boolean).join(" · ") || tr("Store Customer", "عميل المتجر"),
        meta: `${currency} ${c.totalSpent.toLocaleString()}`,
        badge: {
          label: `${c.ordersCount} ${tr("orders", "طلبات")}`,
          tone: "blue",
        },
        icon: "bi-person",
        section: "customers",
        filterText: c.name,
        score: score + 2,
        customer: c,
      });
    }
  }

  // 4. Discounts
  for (const d of data.discounts || []) {
    const score = scoreMatch(
      tokens,
      [d.code],
      [d.discount, d.status, d.type, d.expires, "discount promo coupon خصم كوبون"]
    );

    if (score > 0) {
      const active = String(d.status).toLowerCase() === "active";
      results.push({
        id: `discount-${d.id}`,
        kind: "discount",
        category: "discounts",
        title: d.code,
        subtitle: `${d.discount} · ${d.usage} ${tr("used", "استخدام")}`,
        meta: d.expires,
        badge: {
          label: active ? tr("Active", "نشط") : tr("Paused", "متوقف"),
          tone: active ? "green" : "amber",
        },
        icon: "bi-percent",
        section: "catalog",
        filterText: d.code,
        score: score + 2,
        discount: d,
      });
    }
  }

  // 5. POS Terminals
  for (const pos of data.posNodes || []) {
    const score = scoreMatch(
      tokens,
      [pos.name, pos.branch, pos.device_serial || ""],
      [pos.staffName, pos.status, "pos terminal cashier كاشير نقطة بيع"]
    );

    if (score > 0) {
      const tone =
        pos.status === "Active" ? "green" : pos.status === "Break" ? "amber" : "red";
      results.push({
        id: `pos-${pos.id}`,
        kind: "pos",
        category: "operations",
        title: pos.name,
        subtitle: [pos.branch, pos.staffName].filter(Boolean).join(" · "),
        meta: pos.device_serial,
        badge: {
          label: pos.status,
          tone,
        },
        icon: "bi-pc-display",
        section: "store",
        score: score + 1,
        posNode: pos,
      });
    }
  }

  // 6. Team Members
  for (const member of data.teamMembers || []) {
    const score = scoreMatch(
      tokens,
      [member.name, member.email, member.employeeId || ""],
      [member.role, ...(member.permissions || []), member.status || "", "team staff فريق موظف"]
    );

    if (score > 0) {
      results.push({
        id: `team-${member.id}`,
        kind: "team",
        category: "operations",
        title: member.name,
        subtitle: [member.role, member.email].filter(Boolean).join(" · "),
        badge: {
          label: member.status || tr("Active", "نشط"),
          tone: String(member.status || "Active").toLowerCase() === "active" ? "green" : "red",
        },
        icon: "bi-person-badge",
        section: "store",
        score: score + 1,
        teamMember: member,
      });
    }
  }

  // 7. Sections & Quick Actions
  for (const cmd of STATIC_COMMANDS) {
    const score = scoreMatch(
      tokens,
      [cmd.titleEn, cmd.titleAr],
      [cmd.subtitleEn, cmd.subtitleAr, ...cmd.keywords]
    );

    if (score > 0) {
      results.push({
        id: cmd.id,
        kind: cmd.kind,
        category: "actions",
        title: tr(cmd.titleEn, cmd.titleAr),
        subtitle: tr(cmd.subtitleEn, cmd.subtitleAr),
        icon: cmd.icon,
        section: cmd.section,
        actionId: cmd.actionId,
        score,
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

/* ─────────────────────────── Recent Searches Storage ─────────────────────────── */

const MAX_RECENT = 6;

function recentKey(storeId: string): string {
  return `matager_dash_recent_search:${storeId || "default"}`;
}

export function loadRecentSearches(storeId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(recentKey(storeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(storeId: string, query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed || typeof window === "undefined") return loadRecentSearches(storeId);
  const existing = loadRecentSearches(storeId).filter(
    (q) => normalizeSearchText(q) !== normalizeSearchText(trimmed)
  );
  const next = [trimmed, ...existing].slice(0, MAX_RECENT);
  try {
    window.localStorage.setItem(recentKey(storeId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearRecentSearches(storeId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(recentKey(storeId));
  } catch {
    // Ignore
  }
}
