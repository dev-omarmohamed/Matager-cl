"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  apiClient,
  setAccessToken,
  setAuthExpiredHandler,
  setSessionMetaHandler,
  type RefreshSessionMeta,
} from "@/lib/api-client";

export type UserRole =
  | "SUPER_ADMIN"
  | "PLATFORM_OPS"
  | "SUPPORT"
  | "FINANCE"
  | "MARKETPLACE_ADMIN"
  | "SECURITY_ADMIN"
  | "STORE_OWNER"
  | "MANAGER"
  | "CASHIER"
  | "STOCK_KEEPER"
  | "WHOLESALER"
  | "CUSTOMER";

export const PLATFORM_ADMIN_ROLES: readonly UserRole[] = [
  "SUPER_ADMIN",
  "PLATFORM_OPS",
  "FINANCE",
  "SUPPORT",
  "MARKETPLACE_ADMIN",
  "SECURITY_ADMIN",
] as const;

export function isPlatformAdminRole(role?: string | null): boolean {
  if (!role) return false;
  return PLATFORM_ADMIN_ROLES.includes(role.toUpperCase() as UserRole);
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  role: UserRole;
  status?: string;
  emailVerified?: boolean;
  storeId?: string | null;
  wholesalerId?: string | null;
}

export interface OwnedStoreSummary {
  id: string;
  legacyId?: string;
  name: string;
  subdomain?: string;
  category?: string;
  currency?: string;
  status?: string;
  [key: string]: unknown;
}

export interface TeamMembershipSummary {
  id: string;
  storeId: string;
  employeeId?: string;
  name: string;
  email?: string;
  role: string;
  permissions?: string[];
  posNodeScope?: string;
  posNodeId?: string;
  status?: string;
}

export type AuthSurface = "dashboard" | "cashier" | "wholesaler" | "admin" | "storefront";

export interface AuthSessionMeta {
  familyId: string;
  rememberDevice: boolean;
  expiresAt: string;
  deviceSummary?: string;
  deviceLabel?: string | null;
  surface?: AuthSurface | string;
}

export interface ActiveDeviceSession {
  familyId: string;
  isCurrent: boolean;
  rememberDevice: boolean;
  deviceType: string;
  browser: string;
  os: string;
  deviceSummary: string;
  deviceLabel: string | null;
  ipAddress: string | null;
  surface: AuthSurface;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

export interface LoginOptions {
  rememberDevice?: boolean;
  deviceLabel?: string;
  surface?: AuthSurface;
}

export interface AuthSessionPayload {
  accessToken: string;
  session?: AuthSessionMeta;
  user: AuthUser;
  store?: OwnedStoreSummary;
  wholesaler?: Record<string, unknown>;
  member?: TeamMembershipSummary;
}

interface AuthMeResponse {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  role: UserRole;
  status?: string;
  emailVerified?: boolean;
  ownedStores?: OwnedStoreSummary[];
  teamMemberships?: TeamMembershipSummary[];
  wholesalerId?: string | null;
}

export interface ResendVerificationResult {
  sent: boolean;
  alreadyVerified?: boolean;
  retryAfterSeconds?: number;
  message: string;
}

export interface ConfirmEmailVerificationResult {
  verified: true;
  alreadyVerified: boolean;
  email: string;
  role?: UserRole;
  message: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  sessionMeta: AuthSessionMeta | null;
  ownedStores: OwnedStoreSummary[];
  teamMemberships: TeamMembershipSummary[];
  wholesalerId: string | null;
  activeStoreId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, options?: LoginOptions) => Promise<AuthSessionPayload>;
  registerStoreOwner: (payload: Record<string, unknown>) => Promise<AuthSessionPayload>;
  registerWholesaler: (payload: Record<string, unknown>) => Promise<AuthSessionPayload>;
  verifyCashier: (payload: Record<string, unknown>) => Promise<AuthSessionPayload>;
  logout: () => Promise<void>;
  revokeAllSessions: () => Promise<{ revokedCount: number }>;
  revokeOtherSessions: () => Promise<{ revokedCount: number }>;
  refreshSession: () => Promise<AuthUser | null>;
  resendVerification: (locale?: "en" | "ar") => Promise<ResendVerificationResult>;
  syncEmailVerification: () => Promise<{ verified: boolean; message: string }>;
  confirmEmailVerification: (params: {
    token?: string;
    oobCode?: string;
  }) => Promise<ConfirmEmailVerificationResult>;
  requestPublicVerificationResend: (
    email: string,
    locale?: "en" | "ar",
  ) => Promise<{ sent: true; message: string }>;
  setActiveStoreId: (storeId: string | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function clearLegacyClientAuthStorage() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem("matager_superadmin_auth");
    localStorage.removeItem("matager_active_user_id");
    localStorage.removeItem("matager_active_store_id");
    localStorage.removeItem("matager_current_store_id");
    localStorage.removeItem("matager_cashier_store_id");
    localStorage.removeItem("matager_user_role");
    localStorage.removeItem("matager_active_wholesaler_id");
    localStorage.removeItem("matager_wholesaler_id");
  } catch {
    // ignore storage errors
  }
}

/**
 * Centralized Frontend Authentication Context (`AuthProvider` / `useAuth`)
 *
 * - Restores sessions silently on mount via HTTP-only refresh cookie (`POST /auth/refresh` -> `GET /auth/me`).
 * - Keeps the short-lived JWT access token strictly in memory inside `api-client.ts` (never `localStorage`).
 * - Exposes unified `login`, `registerStoreOwner`, `registerWholesaler`, `verifyCashier`, `logout`,
 *   and email verification helpers across all 6 Next.js surfaces.
 */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionMeta, setSessionMeta] = useState<AuthSessionMeta | null>(null);
  const [ownedStores, setOwnedStores] = useState<OwnedStoreSummary[]>([]);
  const [teamMemberships, setTeamMemberships] = useState<TeamMembershipSummary[]>([]);
  const [wholesalerId, setWholesalerId] = useState<string | null>(null);
  const [activeStoreId, setActiveStoreId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const authChannelRef = useRef<BroadcastChannel | null>(null);

  const clearLocalSessionState = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setSessionMeta(null);
    setOwnedStores([]);
    setTeamMemberships([]);
    setWholesalerId(null);
    setActiveStoreId(null);
    clearLegacyClientAuthStorage();
  }, []);

  const broadcastAuthEvent = useCallback((type: "LOGOUT" | "SESSION_UPDATED", payload?: unknown) => {
    try {
      authChannelRef.current?.postMessage({ type, payload, at: Date.now() });
    } catch {
      // ignore broadcast errors
    }
  }, []);

  const hydrateFromMe = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const me = await apiClient.get<AuthMeResponse>("/auth/me");
      const stores = Array.isArray(me.ownedStores) ? me.ownedStores : [];
      const memberships = Array.isArray(me.teamMemberships) ? me.teamMemberships : [];
      const resolvedStoreId = stores[0]?.id || memberships[0]?.storeId || null;

      const nextUser: AuthUser = {
        id: me.id,
        email: me.email,
        name: me.name,
        phone: me.phone ?? null,
        role: me.role,
        status: me.status,
        emailVerified: Boolean(me.emailVerified),
        storeId: resolvedStoreId,
        wholesalerId: me.wholesalerId ?? null,
      };
      setUser(nextUser);
      setOwnedStores(stores);
      setTeamMemberships(memberships);
      setWholesalerId(me.wholesalerId ?? null);
      setActiveStoreId((prev) => prev || resolvedStoreId);
      return nextUser;
    } catch {
      setUser(null);
      setOwnedStores([]);
      setTeamMemberships([]);
      setWholesalerId(null);
      setActiveStoreId(null);
      return null;
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<AuthUser | null> => {
    const token = await apiClient.refreshAccessToken();
    if (!token) {
      setUser(null);
      setOwnedStores([]);
      setTeamMemberships([]);
      setWholesalerId(null);
      setActiveStoreId(null);
      return null;
    }
    return hydrateFromMe();
  }, [hydrateFromMe]);

  useEffect(() => {
    setAuthExpiredHandler(() => {
      clearLocalSessionState();
      broadcastAuthEvent("LOGOUT");
    });
    setSessionMetaHandler((meta: RefreshSessionMeta | null) => {
      if (meta) setSessionMeta(meta);
    });

    if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
      try {
        const channel = new BroadcastChannel("matager_auth_sync");
        authChannelRef.current = channel;
        channel.onmessage = (event) => {
          const data = event.data as { type?: string; payload?: AuthSessionMeta } | null;
          if (data?.type === "LOGOUT") {
            clearLocalSessionState();
          } else if (data?.type === "SESSION_UPDATED") {
            if (data.payload) {
              setSessionMeta(data.payload);
            }
            void refreshSession();
          }
        };
      } catch {
        authChannelRef.current = null;
      }
    }

    return () => {
      setAuthExpiredHandler(null);
      setSessionMetaHandler(null);
      try {
        authChannelRef.current?.close();
      } catch {
        // ignore
      }
      authChannelRef.current = null;
    };
  }, [clearLocalSessionState, broadcastAuthEvent, refreshSession]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await apiClient.refreshAccessToken();
        if (active && token) {
          await hydrateFromMe();
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [hydrateFromMe]);

  const applySessionPayload = useCallback(
    async (session: AuthSessionPayload): Promise<AuthSessionPayload> => {
      setAccessToken(session.accessToken);
      setUser(session.user);
      if (session.session) {
        setSessionMeta(session.session);
        broadcastAuthEvent("SESSION_UPDATED", session.session);
      }
      if (session.store?.id) {
        setOwnedStores([session.store]);
        setActiveStoreId(session.store.id);
      } else if (session.user.storeId) {
        setActiveStoreId(session.user.storeId);
      }
      if (session.user.wholesalerId) {
        setWholesalerId(session.user.wholesalerId);
      }
      if (session.member) {
        setTeamMemberships([session.member]);
      }
      // Best-effort full hydration
      void hydrateFromMe();
      return session;
    },
    [hydrateFromMe, broadcastAuthEvent],
  );

  const login = useCallback(
    async (email: string, password: string, options?: LoginOptions) => {
      const body: Record<string, unknown> = {
        email: email.trim().toLowerCase(),
        password,
      };
      if (options?.rememberDevice !== undefined) {
        body.rememberDevice = Boolean(options.rememberDevice);
      }
      if (options?.deviceLabel?.trim()) {
        body.deviceLabel = options.deviceLabel.trim();
      }
      if (options?.surface) {
        body.surface = options.surface;
      }
      const session = await apiClient.post<AuthSessionPayload>(
        "/auth/login",
        body,
        { skipAuth: true },
      );
      return applySessionPayload(session);
    },
    [applySessionPayload],
  );

  const registerStoreOwner = useCallback(
    async (payload: Record<string, unknown>) => {
      const session = await apiClient.post<AuthSessionPayload>(
        "/auth/register/store-owner",
        payload,
        { skipAuth: true },
      );
      return applySessionPayload(session);
    },
    [applySessionPayload],
  );

  const registerWholesaler = useCallback(
    async (payload: Record<string, unknown>) => {
      const session = await apiClient.post<AuthSessionPayload>(
        "/auth/register/wholesaler",
        payload,
        { skipAuth: true },
      );
      return applySessionPayload(session);
    },
    [applySessionPayload],
  );

  const verifyCashier = useCallback(
    async (payload: Record<string, unknown>) => {
      const session = await apiClient.post<AuthSessionPayload>(
        "/auth/cashier/verify",
        payload,
        { skipAuth: true },
      );
      return applySessionPayload(session);
    },
    [applySessionPayload],
  );

  const logout = useCallback(async () => {
    try {
      await apiClient.post("/auth/logout", {}, { skipRefreshRetry: true });
    } catch {
      // Clear local state regardless of network failure
    } finally {
      clearLocalSessionState();
      broadcastAuthEvent("LOGOUT");
    }
  }, [clearLocalSessionState, broadcastAuthEvent]);

  const revokeAllSessions = useCallback(async () => {
    const res = await apiClient.post<{ revokedCount: number }>("/auth/revoke-sessions", {});
    clearLocalSessionState();
    broadcastAuthEvent("LOGOUT");
    return res;
  }, [clearLocalSessionState, broadcastAuthEvent]);

  const revokeOtherSessions = useCallback(async () => {
    return apiClient.post<{ revokedCount: number }>("/auth/sessions/revoke-others", {});
  }, []);

  const resendVerification = useCallback(async (locale?: "en" | "ar") => {
    const res = await apiClient.post<ResendVerificationResult>(
      "/auth/resend-verification",
      {},
      locale ? { headers: { "Accept-Language": locale } } : undefined,
    );
    if (res.alreadyVerified) {
      setUser((prev) => (prev ? { ...prev, emailVerified: true } : prev));
    }
    return res;
  }, []);

  const syncEmailVerification = useCallback(async () => {
    const res = await apiClient.post<{ verified: boolean; message: string }>("/auth/verify-email", {});
    if (res.verified) {
      setUser((prev) => (prev ? { ...prev, emailVerified: true } : prev));
    }
    return res;
  }, []);

  const confirmEmailVerification = useCallback(
    async (params: { token?: string; oobCode?: string }) => {
      const res = await apiClient.post<ConfirmEmailVerificationResult>(
        "/auth/verify-email/confirm",
        params,
        { skipAuth: true },
      );
      if (res.verified) {
        setUser((prev) => {
          if (!prev) return prev;
          if (!res.email || prev.email.toLowerCase() === res.email.toLowerCase()) {
            return { ...prev, emailVerified: true };
          }
          return prev;
        });
      }
      return res;
    },
    [],
  );

  const requestPublicVerificationResend = useCallback(
    async (email: string, locale?: "en" | "ar") => {
      return apiClient.post<{ sent: true; message: string }>(
        "/auth/resend-verification/public",
        { email: email.trim().toLowerCase() },
        {
          skipAuth: true,
          ...(locale ? { headers: { "Accept-Language": locale } } : {}),
        },
      );
    },
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      sessionMeta,
      ownedStores,
      teamMemberships,
      wholesalerId,
      activeStoreId,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      registerStoreOwner,
      registerWholesaler,
      verifyCashier,
      logout,
      revokeAllSessions,
      revokeOtherSessions,
      refreshSession,
      resendVerification,
      syncEmailVerification,
      confirmEmailVerification,
      requestPublicVerificationResend,
      setActiveStoreId,
    }),
    [
      user,
      sessionMeta,
      ownedStores,
      teamMemberships,
      wholesalerId,
      activeStoreId,
      isLoading,
      login,
      registerStoreOwner,
      registerWholesaler,
      verifyCashier,
      logout,
      revokeAllSessions,
      revokeOtherSessions,
      refreshSession,
      resendVerification,
      syncEmailVerification,
      confirmEmailVerification,
      requestPublicVerificationResend,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an <AuthProvider />");
  }
  return ctx;
}
