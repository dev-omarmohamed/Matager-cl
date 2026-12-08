"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiClient, setAccessToken, setAuthExpiredHandler } from "@/lib/api-client";

export type UserRole =
  | "SUPER_ADMIN"
  | "STORE_OWNER"
  | "MANAGER"
  | "CASHIER"
  | "STOCK_KEEPER"
  | "FINANCE"
  | "WHOLESALER"
  | "CUSTOMER";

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

export interface AuthSessionPayload {
  accessToken: string;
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

interface AuthContextValue {
  user: AuthUser | null;
  ownedStores: OwnedStoreSummary[];
  teamMemberships: TeamMembershipSummary[];
  wholesalerId: string | null;
  activeStoreId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthSessionPayload>;
  registerStoreOwner: (payload: Record<string, unknown>) => Promise<AuthSessionPayload>;
  registerWholesaler: (payload: Record<string, unknown>) => Promise<AuthSessionPayload>;
  verifyCashier: (payload: Record<string, unknown>) => Promise<AuthSessionPayload>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<AuthUser | null>;
  resendVerification: () => Promise<{ sent: boolean; message: string }>;
  syncEmailVerification: () => Promise<{ verified: boolean; message: string }>;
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
  const [ownedStores, setOwnedStores] = useState<OwnedStoreSummary[]>([]);
  const [teamMemberships, setTeamMemberships] = useState<TeamMembershipSummary[]>([]);
  const [wholesalerId, setWholesalerId] = useState<string | null>(null);
  const [activeStoreId, setActiveStoreId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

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
      setAccessToken(null);
      setUser(null);
      setOwnedStores([]);
      setTeamMemberships([]);
      setWholesalerId(null);
      setActiveStoreId(null);
      clearLegacyClientAuthStorage();
    });
    return () => {
      setAuthExpiredHandler(null);
    };
  }, []);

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
    [hydrateFromMe],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await apiClient.post<AuthSessionPayload>(
        "/auth/login",
        { email: email.trim().toLowerCase(), password },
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
      setAccessToken(null);
      setUser(null);
      setOwnedStores([]);
      setTeamMemberships([]);
      setWholesalerId(null);
      setActiveStoreId(null);
      clearLegacyClientAuthStorage();
    }
  }, []);

  const resendVerification = useCallback(async () => {
    return apiClient.post<{ sent: boolean; message: string }>("/auth/resend-verification", {});
  }, []);

  const syncEmailVerification = useCallback(async () => {
    const res = await apiClient.post<{ verified: boolean; message: string }>("/auth/verify-email", {});
    if (res.verified) {
      setUser((prev) => (prev ? { ...prev, emailVerified: true } : prev));
    }
    return res;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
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
      refreshSession,
      resendVerification,
      syncEmailVerification,
      setActiveStoreId,
    }),
    [
      user,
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
      refreshSession,
      resendVerification,
      syncEmailVerification,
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
