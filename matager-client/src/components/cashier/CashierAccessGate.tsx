"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  KeyRound,
  BadgeCheck,
  UserPlus,
  Store,
  ShieldCheck,
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
} from "lucide-react";
import { buildDashboardUrl } from "@/config/routes";
import { useAuth } from "@/context/AuthContext";
import { apiClient, ApiError } from "@/lib/api-client";
import { type PosNodeInfo } from "@/lib/firestore-service";
import {
  fetchCashierStoreTeam,
  hasCashierViewPermission,
  type CashierAccessResult,
  type CashierTeamAccount,
} from "@/lib/cashier-service";

interface CashierAccessGateProps {
  isDark: boolean;
  storeUid: string;
  storeName: string;
  nodes: PosNodeInfo[];
  hasExplicitStoreParam: boolean;
  onStoreUidChange: (nextStoreUid: string) => void;
  onAccessGranted: (result: CashierAccessResult, openingFloat: number) => void;
}

type GateTab = "signin" | "create";
type SignInMethod = "email" | "pin";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

const labelCls =
  "mb-1 block font-mono text-[9.5px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]";

const helperCls = "text-[10.5px] leading-relaxed text-[var(--color-text-muted)]";

export const CashierAccessGate: React.FC<CashierAccessGateProps> = ({
  storeUid,
  storeName,
  nodes,
  onStoreUidChange,
  onAccessGranted,
}) => {
  const [tab, setTab] = useState<GateTab>("signin");
  const [signInMethod, setSignInMethod] = useState<SignInMethod>("email");

  // Target Store ID field (pre-filled with current storeUid)
  const [storeIdField, setStoreIdField] = useState<string>(storeUid);
  useEffect(() => {
    setStoreIdField(storeUid);
  }, [storeUid]);

  // Store team preview & active auth detection
  const [teamCashiers, setTeamCashiers] = useState<CashierTeamAccount[]>([]);
  const [storeNodes, setStoreNodes] = useState<PosNodeInfo[]>(nodes);
  const [liveStoreName, setLiveStoreName] = useState<string>(storeName);
  const [loadingStoreInfo, setLoadingStoreInfo] = useState<boolean>(false);

  useEffect(() => {
    let alive = true;
    const clean = storeIdField.replace(/^store_/, "").trim();
    if (!clean || clean === "peacock_store") return;
    setLoadingStoreInfo(true);
    fetchCashierStoreTeam(clean)
      .then((info) => {
        if (!alive) return;
        setLiveStoreName(info.storeName);
        setTeamCashiers(info.members.filter((m) => hasCashierViewPermission(m)));
        if (info.posNodes.length > 0) setStoreNodes(info.posNodes);
      })
      .catch(() => null)
      .finally(() => {
        if (alive) setLoadingStoreInfo(false);
      });
    return () => {
      alive = false;
    };
  }, [storeIdField]);

  // Sign-In state
  const [emailInput, setEmailInput] = useState<string>("");
  const [passwordInput, setPasswordInput] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [employeeIdInput, setEmployeeIdInput] = useState<string>("");
  const [pinInput, setPinInput] = useState<string>("");
  const [openingFloatInput, setOpeningFloatInput] = useState<string>("1000");
  // Default false on POS terminals so shared cashier counters stay ephemeral unless explicitly trusted
  const [rememberTerminal, setRememberTerminal] = useState<boolean>(false);

  // Create Cashier Account state
  const [regName, setRegName] = useState<string>("");
  const [regEmail, setRegEmail] = useState<string>("");
  const [regPassword, setRegPassword] = useState<string>("");
  const [showRegPassword, setShowRegPassword] = useState<boolean>(false);
  const [regPin, setRegPin] = useState<string>("");
  const [regPosScope, setRegPosScope] = useState<"all" | "dedicated">("all");
  const [regPosNodeId, setRegPosNodeId] = useState<string>(nodes[0]?.id || "pos_term_1");
  const [regShiftStart, setRegShiftStart] = useState<string>("09:00");
  const [regShiftEnd, setRegShiftEnd] = useState<string>("17:00");

  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const { user: authUser, verifyCashier } = useAuth();
  const activeUser = authUser;
  const canProvisionCashier =
    authUser?.role === "STORE_OWNER" ||
    authUser?.role === "MANAGER" ||
    authUser?.role === "SUPER_ADMIN";

  const handleContinueSignedIn = async () => {
    if (!authUser) return;
    setBusy(true);
    setError("");
    try {
      const resolvedStoreId = (storeIdField || authUser.storeId || "").trim();
      if (!resolvedStoreId) {
        setError("Please enter a valid Store ID.");
        return;
      }
      const cleanUid = resolvedStoreId.replace(/^store_/, "");
      if (cleanUid !== storeUid) {
        onStoreUidChange(cleanUid);
      }
      onAccessGranted(
        {
          granted: true,
          storeUid: cleanUid,
          storeName: liveStoreName || storeName,
          isOwner: authUser.role === "STORE_OWNER" || authUser.role === "SUPER_ADMIN",
          member: {
            id: authUser.id,
            storeId: resolvedStoreId,
            storeUid: cleanUid,
            employeeId: authUser.role === "STORE_OWNER" ? "OWNER" : authUser.id,
            name: authUser.name,
            initials: (authUser.name || "ST").slice(0, 2).toUpperCase(),
            email: authUser.email,
            role: authUser.role,
            permissions: ["POS Register"],
            posNodeScope: "all",
            posNodeId: "ALL",
            status: "active",
          },
        },
        Number(openingFloatInput) || 0,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to verify store permission.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payload =
        signInMethod === "email"
          ? {
              storeId: storeIdField.trim(),
              email: emailInput.trim().toLowerCase(),
              password: passwordInput,
              pin: pinInput.trim() || undefined,
              rememberDevice: rememberTerminal,
            }
          : {
              storeId: storeIdField.trim(),
              employeeIdOrEmail: employeeIdInput.trim(),
              pin: pinInput.trim(),
              rememberDevice: rememberTerminal,
            };

      const session = await verifyCashier(payload);
      const resolvedStoreId = String((session.store as any)?.id || session.user.storeId || storeIdField);
      const cleanUid = resolvedStoreId.replace(/^store_/, "");
      if (cleanUid && cleanUid !== storeUid) {
        onStoreUidChange(cleanUid);
      }
      const m = session.member;
      onAccessGranted(
        {
          granted: true,
          storeUid: cleanUid,
          storeName: String((session.store as any)?.name || liveStoreName || storeName),
          isOwner: session.user.role === "STORE_OWNER" || session.user.role === "SUPER_ADMIN",
          member: {
            id: m?.id || session.user.id,
            storeId: resolvedStoreId,
            storeUid: cleanUid,
            employeeId: m?.employeeId || session.user.id,
            name: m?.name || session.user.name,
            initials: (m?.name || session.user.name || "CA").slice(0, 2).toUpperCase(),
            email: m?.email || session.user.email,
            role: m?.role || session.user.role,
            permissions: m?.permissions || ["POS Register"],
            posNodeScope: (m?.posNodeScope as "all" | "dedicated") || "all",
            posNodeId: m?.posNodeId || "ALL",
            status: "active",
          },
        },
        Number(openingFloatInput) || 0,
      );
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError(apiErr?.message || "Invalid credentials or insufficient store permission.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canProvisionCashier) {
      setError("Only an authenticated Store Owner or Manager can provision new cashier accounts.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const session = await apiClient.post<any>("/auth/register/cashier", {
        storeId: storeIdField.trim(),
        name: regName.trim(),
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
        pin: regPin.trim(),
        posNodeScope: regPosScope,
        posNodeId: regPosScope === "dedicated" ? regPosNodeId : "ALL",
        shiftStart: regShiftStart,
        shiftEnd: regShiftEnd,
      });
      const resolvedStoreId = String(session.store?.id || storeIdField);
      const cleanUid = resolvedStoreId.replace(/^store_/, "");
      if (cleanUid && cleanUid !== storeUid) {
        onStoreUidChange(cleanUid);
      }
      onAccessGranted(
        {
          granted: true,
          storeUid: cleanUid,
          storeName: String(session.store?.name || liveStoreName || storeName),
          isOwner: false,
          member: session.member,
        },
        Number(openingFloatInput) || 0,
      );
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      setError(apiErr?.message || "Failed to register cashier account.");
    } finally {
      setBusy(false);
    }
  };

  const scopeBtn = (active: boolean) =>
    `rounded-[var(--radius-sm)] border px-2.5 py-2 text-[11px] font-semibold transition-colors duration-150 ${
      active
        ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
        : "border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-primary)]"
    } ${focusRing}`;

  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center overflow-y-auto bg-[var(--color-canvas)] p-4 font-sans text-[var(--color-text-primary)]">
      <div className="w-full max-w-[440px] space-y-4">
        {/* Terminal identity */}
        <div className="flex items-end justify-between gap-3 px-0.5">
          <div className="min-w-0">
            <div className="mb-1.5 flex items-center gap-2">
              <span className="h-px w-5 bg-[var(--color-primary-light)]" aria-hidden="true" />
              <span className="font-mono text-[9.5px] font-medium uppercase tracking-[0.1em] text-[var(--color-text-muted)]">
                POS Terminal
              </span>
            </div>
            <h1 className="truncate font-heading text-lg font-bold tracking-[-0.02em]">Cashier Access</h1>
          </div>
          <span className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2 py-1 font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--color-text-muted)]">
            {storeIdField.replace(/^store_/, "").slice(0, 14) || "no-store"}
          </span>
        </div>

        <div className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-md)]">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--color-primary-light)_30%,transparent)] bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)]">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold leading-tight">{liveStoreName}</p>
                <p className="mt-0.5 truncate font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--color-text-muted)]">
                  Verify team membership
                </p>
              </div>
            </div>
            <Link
              href={buildDashboardUrl(storeIdField.replace(/^store_/, ""))}
              className={`shrink-0 rounded-[var(--radius-sm)] px-2 py-1 text-[11px] font-semibold text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
            >
              Dashboard
            </Link>
          </div>

          <div className="space-y-4 p-4 sm:p-5">
            {/* Mode Tabs: Sign In vs Create Cashier Account */}
            <div
              role="tablist"
              aria-label="Cashier portal mode"
              className="grid grid-cols-2 gap-1 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "signin"}
                onClick={() => {
                  setTab("signin");
                  setError("");
                }}
                className={`flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-2 text-[11px] font-semibold transition-colors duration-150 ${
                  tab === "signin"
                    ? "bg-[var(--color-primary)] text-white"
                    : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                } ${focusRing}`}
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Enter Cashier View</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "create"}
                onClick={() => {
                  setTab("create");
                  setError("");
                }}
                className={`flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-2 text-[11px] font-semibold transition-colors duration-150 ${
                  tab === "create"
                    ? "bg-[var(--color-primary)] text-white"
                    : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                } ${focusRing}`}
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Create Cashier Account</span>
              </button>
            </div>

            {/* Active Store ID Link Input */}
            <div>
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <label htmlFor="gate-store-id" className={labelCls + " !mb-0"}>
                  <span className="inline-flex items-center gap-1">
                    <Store className="h-3 w-3 text-[var(--color-primary-light)]" aria-hidden="true" />
                    Target Store ID
                  </span>
                </label>
                <span className={helperCls}>
                  {loadingStoreInfo ? "Checking team…" : `${teamCashiers.length} permitted cashier(s)`}
                </span>
              </div>
              <input
                id="gate-store-id"
                type="text"
                value={storeIdField}
                onChange={(e) => {
                  setStoreIdField(e.target.value);
                  setError("");
                }}
                onBlur={() => {
                  const clean = storeIdField.replace(/^store_/, "").trim();
                  if (clean && clean !== storeUid) onStoreUidChange(clean);
                }}
                placeholder="Store UID or store_<uid>"
                className="field font-mono text-[11.5px]"
              />
            </div>

            {/* Quick entry card when an authorized user is already signed into Firebase */}
            {tab === "signin" && activeUser && (
              <div className="flex items-center justify-between gap-2.5 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--color-primary-light)_35%,transparent)] bg-[var(--color-status-blue-bg)] p-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1 text-[11px] font-semibold text-[var(--color-primary-light)]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      Signed in: {activeUser.email || activeUser.name || activeUser.id}
                    </span>
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-[var(--color-text-secondary)]">
                    Verify membership in store team & enter register
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleContinueSignedIn}
                  className={`btn btn-primary shrink-0 text-[11px] disabled:pointer-events-none disabled:opacity-50 ${focusRing}`}
                >
                  {busy ? "Checking…" : "Enter POS"}
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] p-2.5 text-[11px] font-medium text-[var(--color-status-red)]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {tab === "signin" ? (
              <form onSubmit={handleSignInSubmit} className="space-y-3">
                {/* Credential method selector */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={labelCls + " !mb-0"}>Authentication Method</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-pressed={signInMethod === "email"}
                      onClick={() => {
                        setSignInMethod("email");
                        setError("");
                      }}
                      className={`rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px] font-semibold transition-colors duration-150 ${
                        signInMethod === "email"
                          ? "bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)]"
                          : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                      } ${focusRing}`}
                    >
                      Email & Password
                    </button>
                    <span className="h-3 w-px bg-[var(--color-border)]" aria-hidden="true" />
                    <button
                      type="button"
                      aria-pressed={signInMethod === "pin"}
                      onClick={() => {
                        setSignInMethod("pin");
                        setError("");
                      }}
                      className={`rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px] font-semibold transition-colors duration-150 ${
                        signInMethod === "pin"
                          ? "bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)]"
                          : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                      } ${focusRing}`}
                    >
                      Employee ID & PIN
                    </button>
                  </div>
                </div>

                {signInMethod === "email" ? (
                  <>
                    <div>
                      <label htmlFor="gate-email" className={labelCls}>
                        Cashier Email
                      </label>
                      <input
                        id="gate-email"
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => {
                          setEmailInput(e.target.value);
                          setError("");
                        }}
                        placeholder="cashier@store.com"
                        className="field"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="gate-password" className={labelCls}>
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="gate-password"
                            type={showPassword ? "text" : "password"}
                            required
                            value={passwordInput}
                            onChange={(e) => {
                              setPasswordInput(e.target.value);
                              setError("");
                            }}
                            placeholder="••••••"
                            className="field pe-9"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            className={`absolute end-1.5 top-1/2 -translate-y-1/2 rounded-[3px] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                          >
                            {showPassword ? (
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label htmlFor="gate-pin-opt" className={labelCls}>
                          Shift PIN (Optional)
                        </label>
                        <input
                          id="gate-pin-opt"
                          type="password"
                          inputMode="numeric"
                          maxLength={8}
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                          placeholder="1234"
                          className="field numeric tracking-[0.2em]"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label htmlFor="gate-employee" className={labelCls}>
                        Employee ID or Cashier Email
                      </label>
                      <input
                        id="gate-employee"
                        type="text"
                        required
                        value={employeeIdInput}
                        onChange={(e) => {
                          setEmployeeIdInput(e.target.value);
                          setError("");
                        }}
                        placeholder={teamCashiers[0]?.employeeId || "EMP-1001 or cashier@store.com"}
                        className="field"
                      />
                    </div>
                    <div>
                      <label htmlFor="gate-pin" className={labelCls}>
                        Shift PIN
                      </label>
                      <input
                        id="gate-pin"
                        type="password"
                        inputMode="numeric"
                        required
                        maxLength={8}
                        value={pinInput}
                        onChange={(e) => {
                          setPinInput(e.target.value.replace(/\D/g, ""));
                          setError("");
                        }}
                        placeholder="Enter 4–6 digit PIN"
                        className="field numeric tracking-[0.2em]"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="gate-float" className={labelCls}>
                    Opening Cash Float (EGP)
                  </label>
                  <input
                    id="gate-float"
                    type="number"
                    min={0}
                    value={openingFloatInput}
                    onChange={(e) => setOpeningFloatInput(e.target.value)}
                    className="field numeric"
                  />
                </div>

                <div className="space-y-1">
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[var(--color-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={rememberTerminal}
                      onChange={(e) => setRememberTerminal(e.target.checked)}
                      className="h-3.5 w-3.5 rounded-[3px] border-[var(--color-border)] accent-[var(--color-primary)]"
                    />
                    <span>Remember this POS terminal for 30 days</span>
                  </label>
                  <p className="ps-5 text-[10px] leading-relaxed text-[var(--color-text-muted)]">
                    {rememberTerminal
                      ? "Dedicated register mode — stays signed in for 30 days."
                      : "Shared terminal mode — session ends when browser closes (max 12h)."}
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className={`btn btn-primary w-full justify-center text-xs disabled:pointer-events-none disabled:opacity-50 ${focusRing}`}
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{busy ? "Verifying Store Team…" : "Verify Team Access & Enter POS"}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleCreateAccountSubmit} className="space-y-2.5">
                <div>
                  <label htmlFor="reg-name" className={labelCls}>
                    Full Name *
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Sara Khaled"
                    className="field"
                  />
                </div>

                <div>
                  <label htmlFor="reg-email" className={labelCls}>
                    Cashier Email *
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="cashier@store.com"
                    className="field"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="reg-password" className={labelCls}>
                      Password *
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showRegPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min 6 chars"
                        className="field pe-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((v) => !v)}
                        className={`absolute end-1.5 top-1/2 -translate-y-1/2 rounded-[3px] p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
                        aria-label={showRegPassword ? "Hide registration password" : "Show registration password"}
                      >
                        {showRegPassword ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-pin" className={labelCls}>
                      Shift PIN *
                    </label>
                    <input
                      id="reg-pin"
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={8}
                      value={regPin}
                      onChange={(e) => setRegPin(e.target.value.replace(/\D/g, ""))}
                      placeholder="1234"
                      className="field numeric tracking-[0.2em]"
                    />
                  </div>
                </div>

                <div>
                  <div className={labelCls + " mt-1"}>POS Node Scope</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setRegPosScope("all")} className={scopeBtn(regPosScope === "all")}>
                      All POS Nodes
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegPosScope("dedicated")}
                      className={scopeBtn(regPosScope === "dedicated")}
                    >
                      Dedicated POS Node
                    </button>
                  </div>
                </div>

                {regPosScope === "dedicated" && (
                  <div>
                    <label htmlFor="reg-node" className={labelCls}>
                      Assigned POS Node
                    </label>
                    {storeNodes.length > 0 ? (
                      <select
                        id="reg-node"
                        value={regPosNodeId}
                        onChange={(e) => setRegPosNodeId(e.target.value)}
                        className="field"
                      >
                        {storeNodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.name} ({n.id})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id="reg-node"
                        type="text"
                        value={regPosNodeId}
                        onChange={(e) => setRegPosNodeId(e.target.value)}
                        placeholder="TERM-01"
                        className="field font-mono"
                      />
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="reg-shift-start" className={labelCls}>
                      Shift Start
                    </label>
                    <input
                      id="reg-shift-start"
                      type="time"
                      value={regShiftStart}
                      onChange={(e) => setRegShiftStart(e.target.value)}
                      className="field numeric"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-shift-end" className={labelCls}>
                      Shift End
                    </label>
                    <input
                      id="reg-shift-end"
                      type="time"
                      value={regShiftEnd}
                      onChange={(e) => setRegShiftEnd(e.target.value)}
                      className="field numeric"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className={`btn btn-primary w-full justify-center text-xs disabled:pointer-events-none disabled:opacity-50 ${focusRing}`}
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{busy ? "Creating Store Cashier…" : "Create Cashier Account & Enter POS"}</span>
                </button>
              </form>
            )}
          </div>
        </div>

        <p className="px-0.5 text-center font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
          Matager POS · shift access control
        </p>
      </div>
    </div>
  );
};
