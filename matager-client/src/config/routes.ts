/**
 * Application Navigation & Route Configuration
 *
 * Centralized source of truth for routing between Landing, Multi-Tenant Storefront,
 * Merchant Dashboard, POS Cashier, and Super Admin Governance.
 */

export const APP_ROUTES = {
  landing: process.env.NEXT_PUBLIC_LANDING_URL || "/",
  login: "/login",
  register: "/register",
  dashboard: process.env.NEXT_PUBLIC_DASHBOARD_URL || "/dashboard",
  studio: process.env.NEXT_PUBLIC_STUDIO_URL || "/studio",
  cashier: process.env.NEXT_PUBLIC_CASHIER_URL || "/cashier",
  superAdmin: process.env.NEXT_PUBLIC_SUPER_ADMIN_URL || "/admin",
  developer: "/developer",
  marketplace: "/marketplace",
  wholesaler: "/wholesaler",
  storefront: process.env.NEXT_PUBLIC_STOREFRONT_URL || "/storefront",
  staticStorefront: process.env.NEXT_PUBLIC_STOREFRONT_URL || "/storefront",
  verifyEmail: "/verify-email",
  home: "/",
} as const;

export const ROUTES = APP_ROUTES;
export const NAVIGATION_ROUTES = APP_ROUTES;

export type AppRoutes = typeof APP_ROUTES;

/**
 * Builds a dynamic URL for the customer-facing storefront scoped to a store and viewer ID.
 */
export function buildStorefrontUrl(storeId?: string, viewerId?: string): string {
  const base = APP_ROUTES.storefront;
  const params = new URLSearchParams();
  if (storeId) params.set("storeId", storeId);
  if (viewerId) params.set("viewerId", viewerId);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/**
 * Builds a dynamic URL for the merchant dashboard scoped to a specific store ID.
 */
export function buildDashboardUrl(storeId?: string): string {
  const base = APP_ROUTES.dashboard;
  if (!storeId) return base;
  return `${base}?storeId=${encodeURIComponent(storeId)}`;
}

/**
 * Builds a dynamic URL for the POS Cashier scoped to a specific store ID.
 */
export function buildCashierUrl(storeId?: string): string {
  const base = APP_ROUTES.cashier;
  if (!storeId) return base;
  return `${base}?storeId=${encodeURIComponent(storeId)}`;
}

/**
 * Builds a dynamic URL for the standalone Matager Studio scoped to a specific store ID.
 */
export function buildStudioUrl(storeId?: string, tab?: "ui" | "pos" | "data" | "workflows"): string {
  const base = APP_ROUTES.studio;
  const params = new URLSearchParams();
  if (storeId) params.set("storeId", storeId);
  if (tab) params.set("tab", tab);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

/**
 * Builds the Super Admin platform URL (single privileged governance console).
 */
export function buildSuperAdminUrl(): string {
  return APP_ROUTES.superAdmin;
}

/**
 * Builds a dynamic URL for the B2B Wholesaler portal.
 */
export function buildWholesalerUrl(wholesalerId?: string): string {
  const base = APP_ROUTES.wholesaler;
  if (!wholesalerId) return base;
  return `${base}?wholesalerId=${encodeURIComponent(wholesalerId)}`;
}

const PLATFORM_ADMIN_ROLE_SET = new Set([
  "SUPER_ADMIN",
  "PLATFORM_OPS",
  "FINANCE",
  "SUPPORT",
  "MARKETPLACE_ADMIN",
  "SECURITY_ADMIN",
]);

export type WorkspaceKind =
  | "admin"
  | "wholesaler"
  | "cashier"
  | "storefront"
  | "dashboard";

export function getWorkspaceKind(role?: string | null): WorkspaceKind {
  const normalized = (role || "").toUpperCase();
  if (PLATFORM_ADMIN_ROLE_SET.has(normalized)) return "admin";
  if (normalized === "WHOLESALER") return "wholesaler";
  if (normalized === "CASHIER") return "cashier";
  if (normalized === "CUSTOMER") return "storefront";
  return "dashboard";
}

/**
 * Resolves the canonical default landing workspace URL for any authenticated user role.
 */
export function resolveDefaultWorkspaceUrl(
  user?: {
    role?: string | null;
    storeId?: string | null;
    wholesalerId?: string | null;
  } | null,
  opts?: {
    activeStoreId?: string | null;
    wholesalerId?: string | null;
  },
): string {
  const kind = getWorkspaceKind(user?.role);
  const storeId = opts?.activeStoreId || user?.storeId || undefined;
  const wholesalerId = opts?.wholesalerId || user?.wholesalerId || undefined;

  switch (kind) {
    case "admin":
      return buildSuperAdminUrl();
    case "wholesaler":
      return buildWholesalerUrl(wholesalerId);
    case "cashier":
      return buildCashierUrl(storeId);
    case "storefront":
      return buildStorefrontUrl(storeId);
    case "dashboard":
    default:
      return buildDashboardUrl(storeId);
  }
}

/**
 * Validates a `?next=` redirect target so we only follow safe internal paths
 * and never loop back onto `/login` or `/register`.
 */
export function resolveSafeNextUrl(nextParam?: string | null): string | null {
  if (!nextParam) return null;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (
    trimmed === "/login" ||
    trimmed.startsWith("/login?") ||
    trimmed === "/register" ||
    trimmed.startsWith("/register?")
  ) {
    return null;
  }
  return trimmed;
}
