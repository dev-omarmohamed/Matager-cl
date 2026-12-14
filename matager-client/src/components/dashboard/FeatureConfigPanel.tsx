"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDash } from "@/lib/useDash";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { useFeatureConfig } from "@/context/FeatureConfigContext";
import {
  fetchStoreFeatureConfig,
  resetStoreFeatureConfig,
  updateStoreFeatureConfig,
  type FeatureConfigEmployee,
  type FeatureDefinition,
  type FeatureSurface,
  type RoleMetadata,
  type StoredFeatureConfig,
} from "@/lib/feature-config-service";
import { Switch } from "./ui/Switch";
import { btnGhost, btnPrimary, focusRing, inputCls, scrollNone } from "./ui/styles";

type ManagementMode = "surfaces" | "roles" | "users";

const SURFACE_META: Array<{
  id: FeatureSurface;
  icon: string;
  labelEn: string;
  labelAr: string;
  descEn: string;
  descAr: string;
}> = [
  {
    id: "dashboard",
    icon: "bi-speedometer2",
    labelEn: "Dashboard",
    labelAr: "لوحة التحكم",
    descEn: "Merchant console sections, financial tools & governance",
    descAr: "أقسام لوحة التاجر والأدوات المالية والحوكمة",
  },
  {
    id: "storefront",
    icon: "bi-globe2",
    labelEn: "Website / Storefront",
    labelAr: "المتجر الإلكتروني",
    descEn: "Customer-facing online store sections & checkout controls",
    descAr: "أقسام المتجر الإلكتروني الظاهرة للعملاء وضوابط الدفع",
  },
  {
    id: "pos",
    icon: "bi-pc-display",
    labelEn: "POS / Cashier",
    labelAr: "نقاط البيع (POS)",
    descEn: "Cashier register modules, payment methods & shift controls",
    descAr: "وحدات شاشة الكاشير وطرق الدفع وإدارة الورديات",
  },
];

function RiskBadge({ risk, isAr }: { risk: "low" | "medium" | "high"; isAr: boolean }) {
  const cls =
    risk === "high"
      ? "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)] border-[var(--color-status-red-border)]"
      : risk === "medium"
        ? "bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] border-[var(--color-status-amber-border)]"
        : "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] border-[var(--color-status-green-border)]";
  const label =
    risk === "high"
      ? isAr
        ? "حساس"
        : "High Impact"
      : risk === "medium"
        ? isAr
          ? "متوسط"
          : "Operational"
        : isAr
          ? "أساسي"
          : "Standard";
  return (
    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${cls}`}>
      {label}
    </span>
  );
}

export const FeatureConfigPanel: React.FC = () => {
  const { tr, locale } = useDash();
  const isAr = locale === "ar";
  const { storeId, uid, teamMembers } = useStoreOwnerData();
  const { reload: reloadEffective } = useFeatureConfig();

  const resolvedStoreId = storeId || (uid ? `store_${uid.replace(/^store_/, "")}` : "");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: "ok" | "err"; msg: string } | null>(null);

  const [registry, setRegistry] = useState<FeatureDefinition[]>([]);
  const [roles, setRoles] = useState<RoleMetadata[]>([]);
  const [employees, setEmployees] = useState<FeatureConfigEmployee[]>([]);
  const [savedConfig, setSavedConfig] = useState<StoredFeatureConfig | null>(null);

  // Local editable drafts
  const [draftGlobal, setDraftGlobal] = useState<Record<string, boolean>>({});
  const [draftRoles, setDraftRoles] = useState<Record<string, Record<string, boolean>>>({});
  const [draftUsers, setDraftUsers] = useState<
    Record<string, { displayName?: string; role?: string; features: Record<string, boolean> }>
  >({});

  // UI view states
  const [mode, setMode] = useState<ManagementMode>("surfaces");
  const [activeSurface, setActiveSurface] = useState<FeatureSurface>("dashboard");
  const [selectedRole, setSelectedRole] = useState<string>("MANAGER");
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [dirty, setDirty] = useState(false);

  const notify = useCallback((tone: "ok" | "err", msg: string) => {
    setToast({ tone, msg });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadConfig = useCallback(async () => {
    if (!resolvedStoreId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStoreFeatureConfig(resolvedStoreId);
      setRegistry(res.registry || []);
      setRoles(res.roles || []);
      const empList: FeatureConfigEmployee[] =
        res.employees && res.employees.length > 0
          ? res.employees
          : teamMembers.map((m) => ({
              id: m.id,
              userId: null,
              employeeId: m.employeeId || null,
              name: m.name,
              email: m.email || "",
              initials: m.initials || m.name.slice(0, 2).toUpperCase(),
              role: String(m.role || "CASHIER").toUpperCase().replace(/\s+/g, "_"),
              rawRole: m.role || "Cashier",
              status: m.status || "ACTIVE",
              posNodeScope: m.posNodeScope || "all",
              posNodeId: m.posNodeId || null,
            }));
      setEmployees(empList);
      if (empList.length > 0 && !selectedMemberId) {
        setSelectedMemberId(empList[0].id);
      }

      setSavedConfig(res.config);
      setDraftGlobal({ ...(res.config.globalFeatures || {}) });
      setDraftRoles(
        Object.fromEntries(
          Object.entries(res.config.rolePermissions || {}).map(([r, perms]) => [r, { ...perms }]),
        ),
      );
      setDraftUsers(
        Object.fromEntries(
          Object.entries(res.config.userOverrides || {}).map(([id, rec]) => [
            id,
            { displayName: rec.displayName, role: rec.role, features: { ...(rec.features || {}) } },
          ]),
        ),
      );
      setDirty(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr("Could not load feature configuration.", "تعذر تحميل إعدادات الميزات والصلاحيات."),
      );
    } finally {
      setLoading(false);
    }
  }, [resolvedStoreId, teamMembers, selectedMemberId, tr]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  // Filtered features by surface and search query
  const filteredFeatures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registry.filter((f) => {
      if (f.surface !== activeSurface) return false;
      if (!q) return true;
      return (
        f.label.toLowerCase().includes(q) ||
        f.labelAr.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.descriptionAr.toLowerCase().includes(q) ||
        f.key.toLowerCase().includes(q) ||
        f.group.toLowerCase().includes(q)
      );
    });
  }, [registry, activeSurface, searchQuery]);

  // Group features by group label
  const groupedFeatures = useMemo(() => {
    const map = new Map<string, { group: string; groupAr: string; items: FeatureDefinition[] }>();
    for (const f of filteredFeatures) {
      const existing = map.get(f.group);
      if (existing) existing.items.push(f);
      else map.set(f.group, { group: f.group, groupAr: f.groupAr, items: [f] });
    }
    return Array.from(map.values());
  }, [filteredFeatures]);

  // Oversight KPI counts
  const kpis = useMemo(() => {
    const countSurface = (surf: FeatureSurface) => {
      const list = registry.filter((f) => f.surface === surf);
      const on = list.filter((f) => draftGlobal[f.key] !== false).length;
      return { on, total: list.length };
    };
    const userOverrideCount = Object.values(draftUsers).filter(
      (u) => Object.keys(u.features || {}).length > 0,
    ).length;
    return {
      dashboard: countSurface("dashboard"),
      storefront: countSurface("storefront"),
      pos: countSurface("pos"),
      userOverrideCount,
    };
  }, [registry, draftGlobal, draftUsers]);

  // Toggle handlers
  const toggleGlobalFeature = (key: string, value: boolean) => {
    if (key === "dashboard.feature_config" && !value) return;
    setDraftGlobal((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const bulkToggleSurfaceGlobal = (surface: FeatureSurface, value: boolean) => {
    setDraftGlobal((prev) => {
      const next = { ...prev };
      for (const f of registry) {
        if (f.surface !== surface) continue;
        if (f.ownerLocked && !value) continue;
        next[f.key] = value;
      }
      return next;
    });
    setDirty(true);
  };

  const toggleRoleFeature = (role: string, key: string, value: boolean) => {
    if (role === "STORE_OWNER" && key === "dashboard.feature_config" && !value) return;
    setDraftRoles((prev) => ({
      ...prev,
      [role]: {
        ...(prev[role] || {}),
        [key]: value,
      },
    }));
    setDirty(true);
  };

  const bulkToggleRoleSurface = (role: string, surface: FeatureSurface, value: boolean) => {
    setDraftRoles((prev) => {
      const nextRole = { ...(prev[role] || {}) };
      for (const f of registry) {
        if (f.surface !== surface) continue;
        if (role === "STORE_OWNER" && f.ownerLocked && !value) continue;
        nextRole[f.key] = value;
      }
      return { ...prev, [role]: nextRole };
    });
    setDirty(true);
  };

  const setUserOverride = (
    emp: FeatureConfigEmployee,
    key: string,
    state: "inherit" | "allow" | "deny",
  ) => {
    setDraftUsers((prev) => {
      const cur = prev[emp.id] || {
        displayName: emp.name,
        role: emp.role,
        features: {},
      };
      const nextFeatures = { ...cur.features };
      if (state === "inherit") {
        delete nextFeatures[key];
      } else {
        nextFeatures[key] = state === "allow";
      }
      return {
        ...prev,
        [emp.id]: {
          displayName: emp.name,
          role: emp.role,
          features: nextFeatures,
        },
      };
    });
    setDirty(true);
  };

  const clearUserOverrides = (memberId: string) => {
    setDraftUsers((prev) => {
      const next = { ...prev };
      delete next[memberId];
      return next;
    });
    setDirty(true);
  };

  const handleSave = async () => {
    if (!resolvedStoreId) return;
    setSaving(true);
    try {
      // Build full userOverrides payload including explicit nulls for cleared overrides
      const userOverridesPayload: Record<
        string,
        { displayName?: string; role?: string; features: Record<string, boolean | null> }
      > = {};

      const allUserIds = Array.from(
        new Set([
          ...Object.keys(savedConfig?.userOverrides || {}),
          ...Object.keys(draftUsers),
        ]),
      );
      for (const uidKey of allUserIds) {
        const prevFeats = savedConfig?.userOverrides?.[uidKey]?.features || {};
        const nextRec = draftUsers[uidKey];
        const nextFeats = nextRec?.features || {};
        const merged: Record<string, boolean | null> = {};
        for (const k of Object.keys(prevFeats)) {
          if (!(k in nextFeats)) merged[k] = null;
        }
        for (const [k, v] of Object.entries(nextFeats)) {
          merged[k] = v;
        }
        if (Object.keys(merged).length > 0) {
          userOverridesPayload[uidKey] = {
            displayName: nextRec?.displayName,
            role: nextRec?.role,
            features: merged,
          };
        }
      }

      const updated = await updateStoreFeatureConfig(resolvedStoreId, {
        globalFeatures: draftGlobal,
        rolePermissions: draftRoles,
        userOverrides: userOverridesPayload,
      });
      setSavedConfig(updated);
      setDirty(false);
      await reloadEffective();
      notify(
        "ok",
        tr(
          "Feature permissions saved and applied across Dashboard, Storefront, and POS.",
          "تم حفظ وتطبيق الصلاحيات على لوحة التحكم والمتجر الإلكتروني ونقاط البيع.",
        ),
      );
    } catch (err) {
      notify(
        "err",
        err instanceof Error
          ? err.message
          : tr("Failed to save configuration.", "فشل حفظ إعدادات الصلاحيات."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    if (!savedConfig) return;
    setDraftGlobal({ ...(savedConfig.globalFeatures || {}) });
    setDraftRoles(
      Object.fromEntries(
        Object.entries(savedConfig.rolePermissions || {}).map(([r, perms]) => [r, { ...perms }]),
      ),
    );
    setDraftUsers(
      Object.fromEntries(
        Object.entries(savedConfig.userOverrides || {}).map(([id, rec]) => [
          id,
          { displayName: rec.displayName, role: rec.role, features: { ...(rec.features || {}) } },
        ]),
      ),
    );
    setDirty(false);
  };

  const handleReset = async () => {
    if (!resolvedStoreId) return;
    if (
      !window.confirm(
        tr(
          "Reset all feature permissions, role matrices, and user overrides back to recommended defaults?",
          "هل تريد إعادة تعيين جميع الميزات ومصفوفة الأدوار واستثناءات الموظفين إلى الإعدادات الافتراضية؟",
        ),
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      await resetStoreFeatureConfig(resolvedStoreId, "all");
      await loadConfig();
      await reloadEffective();
      notify(
        "ok",
        tr("Permissions restored to default configuration.", "تمت استعادة الإعدادات الافتراضية بنجاح."),
      );
    } catch (err) {
      notify(
        "err",
        err instanceof Error
          ? err.message
          : tr("Failed to reset configuration.", "تعذر إعادة تعيين الإعدادات."),
      );
    } finally {
      setSaving(false);
    }
  };

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedMemberId) || employees[0] || null,
    [employees, selectedMemberId],
  );

  if (loading) {
    return (
      <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center text-xs text-[var(--color-text-muted)]">
        <i className="bi bi-shield-lock text-2xl block mb-2 text-[var(--color-primary-light)] animate-pulse" />
        {tr("Loading Feature Configuration & Access Matrix...", "جاري تحميل إعدادات الميزات ومصفوفة الصلاحيات...")}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-[var(--radius-cards)] border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] p-6 text-center space-y-3">
        <p className="text-sm font-bold text-[var(--color-status-red)]">{error}</p>
        <button type="button" onClick={() => void loadConfig()} className={btnGhost}>
          <i className="bi bi-arrow-clockwise" />
          <span>{tr("Retry", "إعادة المحاولة")}</span>
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label={tr("Feature Configuration", "إعدادات الميزات والصلاحيات")}
      className="space-y-4 sm:space-y-5"
    >
      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold shadow-sm ${
            toast.tone === "ok"
              ? "bg-[var(--color-status-green-bg)] text-[var(--color-status-green)] border-[var(--color-status-green-border)]"
              : "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)] border-[var(--color-status-red-border)]"
          }`}
        >
          <span className="flex items-center gap-2">
            <i className={`bi ${toast.tone === "ok" ? "bi-check-circle-fill" : "bi-exclamation-triangle-fill"}`} />
            {toast.msg}
          </span>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
            <i className="bi bi-x-lg" />
          </button>
        </div>
      )}

      {/* Executive Header */}
      <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-11 h-11 rounded-xl shrink-0 flex items-center justify-center bg-[var(--color-status-blue-bg)] border border-[var(--color-status-blue-border)] text-[var(--color-primary-light)]">
              <i className="bi bi-shield-lock-fill text-xl" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-[var(--color-text-primary)]">
                  {tr("Feature Configuration & Access Control", "إعدادات الميزات والتحكم في الصلاحيات")}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)] border border-[var(--color-status-blue-border)]">
                  v{savedConfig?.version || 1}
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                {tr(
                  "Manage every operational module across Dashboard, Website Storefront, and POS Terminals — by surface, by role, or per individual staff member.",
                  "تحكم في كل وحدة تشغيلية عبر لوحة التحكم والمتجر الإلكتروني ونقاط البيع — حسب المنصة أو الدور أو لكل موظف بشكل فردي.",
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className={btnGhost}
            >
              <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
              <span>{tr("Reset Defaults", "استعادة الافتراضي")}</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!dirty || saving}
              className={btnPrimary}
            >
              <i className={`bi ${saving ? "bi-hourglass-split" : "bi-check2-circle"}`} aria-hidden="true" />
              <span>
                {saving
                  ? tr("Saving...", "جاري الحفظ...")
                  : tr("Save Changes", "حفظ التغييرات")}
              </span>
            </button>
          </div>
        </div>

        {/* Oversight KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[var(--color-border-subtle)]">
          <div className="rounded-xl p-3 bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]">
            <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
              <span>{tr("Dashboard Modules", "وحدات لوحة التحكم")}</span>
              <i className="bi bi-speedometer2 text-[var(--color-primary-light)]" />
            </div>
            <p className="text-lg font-bold text-[var(--color-text-primary)] mt-1">
              {kpis.dashboard.on}
              <span className="text-xs font-medium text-[var(--color-text-muted)]"> / {kpis.dashboard.total}</span>
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]">
            <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
              <span>{tr("Website Sections", "أقسام المتجر")}</span>
              <i className="bi bi-globe2 text-[var(--color-status-green)]" />
            </div>
            <p className="text-lg font-bold text-[var(--color-text-primary)] mt-1">
              {kpis.storefront.on}
              <span className="text-xs font-medium text-[var(--color-text-muted)]"> / {kpis.storefront.total}</span>
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]">
            <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
              <span>{tr("POS Capabilities", "ميزات نقاط البيع")}</span>
              <i className="bi bi-pc-display text-[var(--color-status-amber)]" />
            </div>
            <p className="text-lg font-bold text-[var(--color-text-primary)] mt-1">
              {kpis.pos.on}
              <span className="text-xs font-medium text-[var(--color-text-muted)]"> / {kpis.pos.total}</span>
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]">
            <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
              <span>{tr("Custom User Rules", "صلاحيات مخصصة للأفراد")}</span>
              <i className="bi bi-person-gear text-[var(--color-status-purple)]" />
            </div>
            <p className="text-lg font-bold text-[var(--color-text-primary)] mt-1">
              {kpis.userOverrideCount}
              <span className="text-xs font-medium text-[var(--color-text-muted)]">
                {" "}
                {tr("staff", "موظف")}
              </span>
            </p>
          </div>
        </div>

        {/* Mode Tabs */}
        <div
          role="tablist"
          className={`flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-[var(--color-border-subtle)] ${scrollNone}`}
        >
          {(
            [
              {
                id: "surfaces",
                icon: "bi-toggles",
                label: tr("Global Surface Controls", "التحكم العام بالمنصات"),
              },
              {
                id: "roles",
                icon: "bi-diagram-3",
                label: tr("Role Permission Matrix", "مصفوفة صلاحيات الأدوار"),
              },
              {
                id: "users",
                icon: "bi-person-check",
                label: tr("Individual User Overrides", "استثناءات الموظفين الفردية"),
              },
            ] as const
          ).map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(tab.id)}
                className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${focusRing} ${
                  active
                    ? "bg-[var(--color-primary-light)] text-white shadow-sm"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-elevated)]"
                }`}
              >
                <i className={`bi ${tab.icon}`} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Surface Selector + Search Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          {SURFACE_META.map((surf) => {
            const active = activeSurface === surf.id;
            return (
              <button
                key={surf.id}
                type="button"
                onClick={() => setActiveSurface(surf.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${focusRing} ${
                  active
                    ? "bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)] border-[var(--color-status-blue-border)]"
                    : "bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] border-[var(--color-border-subtle)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                <i className={`bi ${surf.icon}`} aria-hidden="true" />
                <span>{isAr ? surf.labelAr : surf.labelEn}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <i className="bi bi-search absolute start-3 top-1/2 -translate-y-1/2 text-xs text-[var(--color-text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr("Filter features or sections...", "ابحث في الميزات والأقسام...")}
            className={`${inputCls} ps-8 py-2`}
          />
        </div>
      </div>

      {/* MODE 1: GLOBAL SURFACE CONTROLS */}
      {mode === "surfaces" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-xs text-[var(--color-text-muted)]">
              {tr(
                "Master switches apply store-wide. Turning off a parent section automatically hides its sub-features.",
                "المفاتيح الرئيسية تطبق على مستوى المتجر بالكامل. تعطيل أي قسم رئيسي يخفي ميزاته الفرعية تلقائياً.",
              )}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => bulkToggleSurfaceGlobal(activeSurface, true)}
                className={btnGhost}
              >
                <i className="bi bi-check-all text-[var(--color-status-green)]" />
                <span>{tr("Enable All", "تفعيل الكل")}</span>
              </button>
              <button
                type="button"
                onClick={() => bulkToggleSurfaceGlobal(activeSurface, false)}
                className={btnGhost}
              >
                <i className="bi bi-slash-circle text-[var(--color-status-red)]" />
                <span>{tr("Disable All", "تعطيل الكل")}</span>
              </button>
            </div>
          </div>

          {groupedFeatures.map((grp) => (
            <div
              key={grp.group}
              className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden"
            >
              <div className="px-4 py-3 bg-[var(--color-surface-elevated)] border-b border-[var(--color-border-subtle)] flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                  {isAr ? grp.groupAr : grp.group}
                </h3>
                <span className="text-[11px] font-semibold text-[var(--color-text-muted)]">
                  {grp.items.filter((i) => draftGlobal[i.key] !== false).length} / {grp.items.length}{" "}
                  {tr("active", "نشط")}
                </span>
              </div>
              <div className="divide-y divide-[var(--color-border-subtle)]">
                {grp.items.map((feat) => {
                  const parentDisabled = Boolean(
                    feat.parentKey && draftGlobal[feat.parentKey] === false,
                  );
                  const checked = !parentDisabled && draftGlobal[feat.key] !== false;
                  return (
                    <div
                      key={feat.key}
                      className={`flex items-center justify-between gap-4 px-4 py-3.5 transition-colors ${
                        feat.parentKey ? "ps-8 bg-[color-mix(in_srgb,var(--color-surface)_60%,transparent)]" : ""
                      } ${parentDisabled ? "opacity-55" : ""}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {feat.parentKey && (
                            <i className="bi bi-arrow-return-right text-[11px] text-[var(--color-text-muted)]" />
                          )}
                          <span className="text-xs sm:text-[13px] font-semibold text-[var(--color-text-primary)]">
                            {isAr ? feat.labelAr : feat.label}
                          </span>
                          <RiskBadge risk={feat.risk} isAr={isAr} />
                          {feat.ownerLocked && (
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)] border border-[var(--color-status-blue-border)]">
                              <i className="bi bi-lock-fill me-1" />
                              {tr("Protected", "محمي")}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                          {isAr ? feat.descriptionAr : feat.description}
                        </p>
                      </div>
                      <Switch
                        checked={checked}
                        disabled={Boolean(feat.ownerLocked) || parentDisabled}
                        onChange={(val) => toggleGlobalFeature(feat.key, val)}
                        label={isAr ? feat.labelAr : feat.label}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODE 2: ROLE PERMISSION MATRIX */}
      {mode === "roles" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Role Selector Rail */}
          <div className="lg:col-span-4 rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-1.5 h-fit">
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              {tr("Select Role to Configure", "اختر الدور الوظيفي")}
            </p>
            {roles.map((r) => {
              const active = selectedRole === r.role;
              const roleMap = draftRoles[r.role] || {};
              const surfaceFeats = registry.filter((f) => f.surface === activeSurface);
              const enabledInSurface = surfaceFeats.filter(
                (f) => draftGlobal[f.key] !== false && roleMap[f.key] === true,
              ).length;
              return (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => setSelectedRole(r.role)}
                  className={`w-full text-start p-3 rounded-xl border transition-all ${focusRing} ${
                    active
                      ? "bg-[var(--color-status-blue-bg)] border-[var(--color-status-blue-border)]"
                      : "bg-[color-mix(in_srgb,var(--color-surface-elevated)_60%,transparent)] border-[var(--color-border-subtle)] hover:border-[var(--color-border)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--color-text-primary)]">
                      {isAr ? r.labelAr : r.label}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--color-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]">
                      {enabledInSurface}/{surfaceFeats.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--color-text-muted)] mt-1 line-clamp-2">
                    {isAr ? r.descriptionAr : r.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Selected Role Permissions */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {isAr
                    ? roles.find((r) => r.role === selectedRole)?.labelAr || selectedRole
                    : roles.find((r) => r.role === selectedRole)?.label || selectedRole}
                </h3>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {tr(
                    "Toggle visibility & access for this role on the selected surface.",
                    "تحكم في إظهار وإخفاء الأقسام والصلاحيات لهذا الدور.",
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => bulkToggleRoleSurface(selectedRole, activeSurface, true)}
                  className={btnGhost}
                >
                  {tr("Grant Surface", "منح الكل")}
                </button>
                <button
                  type="button"
                  onClick={() => bulkToggleRoleSurface(selectedRole, activeSurface, false)}
                  className={btnGhost}
                >
                  {tr("Hide Surface", "إخفاء الكل")}
                </button>
              </div>
            </div>

            {groupedFeatures.map((grp) => (
              <div
                key={grp.group}
                className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-[var(--color-surface-elevated)] border-b border-[var(--color-border-subtle)]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                    {isAr ? grp.groupAr : grp.group}
                  </h4>
                </div>
                <div className="divide-y divide-[var(--color-border-subtle)]">
                  {grp.items.map((feat) => {
                    const globalOff = draftGlobal[feat.key] === false;
                    const locked = selectedRole === "STORE_OWNER" && Boolean(feat.ownerLocked);
                    const allowed = !globalOff && (draftRoles[selectedRole]?.[feat.key] ?? false);
                    return (
                      <div
                        key={feat.key}
                        className={`flex items-center justify-between gap-4 px-4 py-3 ${
                          feat.parentKey ? "ps-8" : ""
                        } ${globalOff ? "opacity-55" : ""}`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                              {isAr ? feat.labelAr : feat.label}
                            </span>
                            {globalOff && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]">
                                {tr("Disabled Globally", "معطل عاماً")}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--color-text-muted)]">
                            {isAr ? feat.descriptionAr : feat.description}
                          </p>
                        </div>
                        <Switch
                          checked={allowed}
                          disabled={globalOff || locked}
                          onChange={(val) => toggleRoleFeature(selectedRole, feat.key, val)}
                          label={isAr ? feat.labelAr : feat.label}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODE 3: INDIVIDUAL USER OVERRIDES */}
      {mode === "users" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Team Member Rail */}
          <div className="lg:col-span-4 rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-1.5 h-fit">
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              {tr("Select Team Member", "اختر الموظف")} ({employees.length})
            </p>
            {employees.length === 0 ? (
              <div className="p-4 text-center text-xs text-[var(--color-text-muted)]">
                <i className="bi bi-people text-xl block mb-1.5 opacity-60" />
                {tr(
                  "No staff members added yet. Add team members under Store & Cashier → Team & RBAC to configure individual user overrides.",
                  "لا يوجد موظفون بعد. أضف أعضاء الفريق من إعدادات المتجر ← الفريق والصلاحيات لتخصيص صلاحياتهم الفردية.",
                )}
              </div>
            ) : (
              employees.map((emp) => {
                const active = selectedEmployee?.id === emp.id;
                const overrideCount = Object.keys(draftUsers[emp.id]?.features || {}).length;
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => setSelectedMemberId(emp.id)}
                    className={`w-full text-start p-3 rounded-xl border transition-all ${focusRing} ${
                      active
                        ? "bg-[var(--color-status-blue-bg)] border-[var(--color-status-blue-border)]"
                        : "bg-[color-mix(in_srgb,var(--color-surface-elevated)_60%,transparent)] border-[var(--color-border-subtle)] hover:border-[var(--color-border)]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-xs font-bold bg-[color-mix(in_srgb,var(--color-primary-light)_15%,transparent)] text-[var(--color-primary-light)]">
                        {emp.initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                            {emp.name}
                          </span>
                          {overrideCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-status-purple-bg)] text-[var(--color-status-purple)] border border-[var(--color-status-purple-border)]">
                              {overrideCount} {tr("custom", "مخصص")}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                          {emp.rawRole} {emp.email ? `· ${emp.email}` : ""}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Individual Override Matrix */}
          <div className="lg:col-span-8 space-y-4">
            {selectedEmployee ? (
              <>
                <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                      {selectedEmployee.name}
                      <span className="ms-2 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]">
                        {selectedEmployee.rawRole}
                      </span>
                    </h3>
                    <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                      {tr(
                        "Override individual sections to explicitly Allow or Hide them regardless of the user's role.",
                        "يمكنك السماح أو الإخفاء الصريح لأي قسم لهذا الموظف بشكل مستقل عن دوره الوظيفي.",
                      )}
                    </p>
                  </div>
                  {Object.keys(draftUsers[selectedEmployee.id]?.features || {}).length > 0 && (
                    <button
                      type="button"
                      onClick={() => clearUserOverrides(selectedEmployee.id)}
                      className={btnGhost}
                    >
                      <i className="bi bi-eraser" />
                      <span>{tr("Clear Overrides", "مسح الاستثناءات")}</span>
                    </button>
                  )}
                </div>

                {groupedFeatures.map((grp) => (
                  <div
                    key={grp.group}
                    className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden"
                  >
                    <div className="px-4 py-2.5 bg-[var(--color-surface-elevated)] border-b border-[var(--color-border-subtle)]">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                        {isAr ? grp.groupAr : grp.group}
                      </h4>
                    </div>
                    <div className="divide-y divide-[var(--color-border-subtle)]">
                      {grp.items.map((feat) => {
                        const globalOff = draftGlobal[feat.key] === false;
                        const roleAllowed =
                          draftRoles[selectedEmployee.role]?.[feat.key] ?? false;
                        const userVal = draftUsers[selectedEmployee.id]?.features?.[feat.key];
                        const state: "inherit" | "allow" | "deny" =
                          typeof userVal === "boolean"
                            ? userVal
                              ? "allow"
                              : "deny"
                            : "inherit";

                        return (
                          <div
                            key={feat.key}
                            className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                              feat.parentKey ? "ps-8" : ""
                            } ${globalOff ? "opacity-55" : ""}`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                                  {isAr ? feat.labelAr : feat.label}
                                </span>
                                <span className="text-[10px] font-medium text-[var(--color-text-muted)]">
                                  ({tr("Role:", "الدور:")}{" "}
                                  {roleAllowed ? tr("Visible", "ظاهر") : tr("Hidden", "مخفي")})
                                </span>
                              </div>
                              <p className="text-[11px] text-[var(--color-text-muted)]">
                                {isAr ? feat.descriptionAr : feat.description}
                              </p>
                            </div>

                            <div className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-0.5 shrink-0">
                              {(
                                [
                                  { id: "inherit", label: tr("Inherit", "وراثة") },
                                  { id: "allow", label: tr("Show", "إظهار") },
                                  { id: "deny", label: tr("Hide", "إخفاء") },
                                ] as const
                              ).map((opt) => {
                                const on = state === opt.id;
                                const activeCls =
                                  opt.id === "allow"
                                    ? "bg-[var(--color-status-green)] text-white"
                                    : opt.id === "deny"
                                      ? "bg-[var(--color-status-red)] text-white"
                                      : "bg-[var(--color-primary-light)] text-white";
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    disabled={globalOff}
                                    onClick={() =>
                                      setUserOverride(selectedEmployee, feat.key, opt.id)
                                    }
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                                      on
                                        ? activeCls
                                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <div className="rounded-[var(--radius-cards)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center text-xs text-[var(--color-text-muted)]">
                {tr(
                  "Select a team member from the left panel to customize their individual section permissions.",
                  "اختر موظفاً من القائمة لتخصيص صلاحيات الأقسام الفردية الخاصة به.",
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sticky Unsaved Changes Bar */}
      {dirty && (
        <div className="sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[var(--radius-cards)] border border-[var(--color-primary-light)] bg-[var(--color-surface)] shadow-xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
            <span className="w-2 h-2 rounded-full bg-[var(--color-status-amber)] animate-pulse" />
            <span>
              {tr(
                "You have unsaved permission changes.",
                "لديك تغييرات غير محفوظة في إعدادات الصلاحيات.",
              )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleDiscard} disabled={saving} className={btnGhost}>
              {tr("Discard", "تجاهل")}
            </button>
            <button type="button" onClick={handleSave} disabled={saving} className={btnPrimary}>
              <i className="bi bi-check2-circle" />
              <span>{saving ? tr("Saving...", "جاري الحفظ...") : tr("Save & Apply", "حفظ وتطبيق")}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
