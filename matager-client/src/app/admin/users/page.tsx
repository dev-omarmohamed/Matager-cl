"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, Search, Shield, Trash2, UserCheck, UserX } from "lucide-react";
import { adminApi, type AdminRoleItem, type AdminUserItem } from "@/lib/admin-api";
import { useAdminI18n } from "@/lib/admin-i18n";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminModal,
  AdminPageHeader,
  StatusBadge,
} from "@/components/admin/AdminUi";

export default function AdminUsersAndRolesPage() {
  const { tr, fmtDate } = useAdminI18n();
  const [tab, setTab] = useState<"users" | "admins" | "roles">("users");
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [allPermissions, setAllPermissions] = useState<string[]>([]);
  const [builtInRoles, setBuiltInRoles] = useState<AdminRoleItem[]>([]);
  const [customRoles, setCustomRoles] = useState<AdminRoleItem[]>([]);

  // Create Admin Modal
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminForm, setAdminForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "PLATFORM_OPS",
    adminRoleId: "",
  });

  // Create Custom Role Modal
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [roleForm, setRoleForm] = useState({
    nameEn: "",
    nameAr: "",
    descriptionEn: "",
    permissions: ["overview:view", "merchants:view"] as string[],
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "roles") {
        const res = await adminApi.listRoles();
        setAllPermissions(res.allPermissions || []);
        setBuiltInRoles(res.builtInRoles || []);
        setCustomRoles(res.customRoles || []);
      } else {
        const res = await adminApi.listUsers({
          scope: tab === "admins" ? "admins" : "all",
          search: search || undefined,
          limit: 50,
        });
        setUsers(res.items || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to load user/role data", "فشل تحميل البيانات"));
    } finally {
      setLoading(false);
    }
  }, [tab, search, tr]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleUserStatus = async (user: AdminUserItem) => {
    const nextStatus = user.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    try {
      await adminApi.updateUserAccess(user.id, {
        status: nextStatus,
        reason: `Administrative status toggle to ${nextStatus}`,
      });
      setNotice(tr(`User ${user.email} is now ${nextStatus}.`, `تم تغيير حالة ${user.email} إلى ${nextStatus}.`));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Action failed", "فشل الإجراء"));
    }
  };

  const handleRevokeSessions = async (user: AdminUserItem) => {
    try {
      await adminApi.revokeUserSessions(user.id, "Administrative force session revocation");
      setNotice(tr(`All active sessions revoked for ${user.email}.`, `تم إنهاء جميع الجلسات النشطة لـ ${user.email}.`));
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to revoke sessions", "تعذر إنهاء الجلسات"));
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createAdminUser({
        name: adminForm.name,
        email: adminForm.email,
        phone: adminForm.phone || undefined,
        role: adminForm.role,
        adminRoleId: adminForm.adminRoleId || undefined,
      });
      setAdminModalOpen(false);
      setAdminForm({ name: "", email: "", phone: "", role: "PLATFORM_OPS", adminRoleId: "" });
      setNotice(tr("Administrator account created and audited.", "تم إنشاء حساب المدير وتسجيله في التدقيق."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to create admin", "تعذر إنشاء المدير"));
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createRole({
        nameEn: roleForm.nameEn,
        nameAr: roleForm.nameAr,
        descriptionEn: roleForm.descriptionEn,
        permissions: roleForm.permissions,
      });
      setRoleModalOpen(false);
      setRoleForm({ nameEn: "", nameAr: "", descriptionEn: "", permissions: ["overview:view"] });
      setNotice(tr("Custom administrative role created.", "تم إنشاء الدور الإداري المخصص."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Failed to create role", "تعذر إنشاء الدور"));
    }
  };

  const togglePerm = (perm: string) => {
    setRoleForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm],
    }));
  };

  return (
    <div>
      <AdminPageHeader
        title={tr("Users, Administrators & RBAC Roles", "المستخدمون وفريق الإدارة والأدوار والصلاحيات")}
        subtitle={tr(
          "Separate governance for merchant accounts and Matager platform administrators with granular backend permissions.",
          "إدارة منفصلة لحسابات التجار ومديري المنصة مع صلاحيات دقيقة مفروضة على الخادم.",
        )}
        actions={
          <>
            <button
              type="button"
              onClick={() => setAdminModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary)] text-white px-3.5 py-2 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              {tr("Add Administrator", "إضافة مدير")}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("roles");
                setRoleModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] px-3.5 py-2 text-xs font-semibold"
            >
              <Shield className="w-3.5 h-3.5" />
              {tr("New Custom Role", "دور مخصص جديد")}
            </button>
          </>
        }
      />

      {notice ? (
        <div className="mb-4 rounded-xl border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-4 py-3 text-xs font-semibold text-[var(--color-status-green)]">
          {notice}
        </div>
      ) : null}
      {error ? <AdminErrorBanner message={error} onRetry={() => void load()} /> : null}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex gap-2">
          {[
            { id: "users", en: "All Platform Users", ar: "جميع المستخدمين" },
            { id: "admins", en: "Matager Admin Staff", ar: "فريق إدارة المنصة" },
            { id: "roles", en: "Roles & Permissions Matrix", ar: "الأدوار ومصفوفة الصلاحيات" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${
                tab === t.id
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-white dark:bg-[var(--color-surface)] border border-[var(--color-border)] dark:border-white/10 text-[var(--color-text-secondary)]"
              }`}
            >
              {tr(t.en, t.ar)}
            </button>
          ))}
        </div>

        {tab !== "roles" ? (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute start-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search name, email, phone...", "بحث بالاسم، البريد، الهاتف...")}
              className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-white dark:bg-[var(--color-surface)] ps-9 pe-3 py-2 text-xs"
            />
          </div>
        ) : null}
      </div>

      {loading ? (
        <AdminLoadingState />
      ) : tab === "roles" ? (
        <div className="space-y-6">
          <AdminCard title={tr("Built-in Platform Roles", "الأدوار الأساسية للمنصة")}>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {builtInRoles.map((r) => (
                <div key={r.id} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 p-4">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-sm">{tr(r.nameEn, r.nameAr)}</span>
                    <StatusBadge status={r.role} />
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)] dark:text-[var(--color-text-secondary)] mb-3">
                    {tr(r.descriptionEn || "", r.descriptionAr || "")}
                  </p>
                  <div className="text-[11px] font-semibold text-[var(--color-primary-light)] dark:text-[var(--color-primary-light)]">
                    {r.permissions.length} {tr("permissions granted", "صلاحية مفعلة")}
                  </div>
                </div>
              ))}
            </div>
          </AdminCard>

          <AdminCard title={tr(`Custom Administrative Roles (${customRoles.length})`, `الأدوار الإدارية المخصصة (${customRoles.length})`)}>
            {customRoles.length === 0 ? (
              <AdminEmptyState title={tr("No custom roles created yet", "لا توجد أدوار مخصصة بعد")} />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {customRoles.map((r) => (
                  <div key={r.id} className="rounded-xl border border-[var(--color-border)] dark:border-white/10 p-4 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm">{tr(r.nameEn, r.nameAr)}</div>
                      <p className="text-xs text-[var(--color-text-muted)] mt-0.5">{r.descriptionEn}</p>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {r.permissions.slice(0, 8).map((p) => (
                          <span key={p} className="px-1.5 py-0.5 rounded bg-[var(--color-surface-hover)] dark:bg-white/10 text-[10px] font-mono">
                            {p}
                          </span>
                        ))}
                        {r.permissions.length > 8 ? (
                          <span className="text-[10px] text-[var(--color-text-muted)]">+{r.permissions.length - 8}</span>
                        ) : null}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.deleteRole(r.id);
                        await load();
                      }}
                      className="p-1.5 rounded-lg text-[var(--color-status-red)] hover:bg-[var(--color-status-red-bg)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </AdminCard>
        </div>
      ) : (
        <AdminCard>
          {users.length === 0 ? (
            <AdminEmptyState title={tr("No users found", "لا يوجد مستخدمون")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-[var(--color-border)] dark:border-white/10 text-[var(--color-text-muted)]">
                    <th className="py-3 pe-3 text-start">{tr("User", "المستخدم")}</th>
                    <th className="py-3 px-3 text-start">{tr("Role", "الدور")}</th>
                    <th className="py-3 px-3 text-start">{tr("Status", "الحالة")}</th>
                    <th className="py-3 px-3 text-start">{tr("Effective Permissions", "الصلاحيات الفعالة")}</th>
                    <th className="py-3 px-3 text-start">{tr("Created", "تاريخ الإنشاء")}</th>
                    <th className="py-3 ps-3 text-end">{tr("Actions", "الإجراءات")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)] dark:divide-white/5">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pe-3">
                        <div className="font-bold">{u.name}</div>
                        <div className="text-[11px] text-[var(--color-text-muted)]">{u.email}</div>
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={u.role} />
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="py-3 px-3 text-[var(--color-text-muted)]">
                        {u.effectivePermissions.length > 0
                          ? `${u.effectivePermissions.length} ${tr("admin perms", "صلاحية إدارية")}`
                          : "—"}
                      </td>
                      <td className="py-3 px-3 text-[var(--color-text-muted)]">{fmtDate(u.createdAt)}</td>
                      <td className="py-3 ps-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleUserStatus(u)}
                            className="p-1.5 rounded-lg text-[var(--color-status-amber)] hover:bg-[var(--color-status-amber-bg)]"
                            title={u.status === "ACTIVE" ? tr("Suspend", "إيقاف") : tr("Activate", "تفعيل")}
                          >
                            {u.status === "ACTIVE" ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRevokeSessions(u)}
                            className="p-1.5 rounded-lg text-[var(--color-status-red)] hover:bg-[var(--color-status-red-bg)]"
                            title={tr("Revoke all sessions", "إنهاء جميع الجلسات")}
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      )}

      {/* Create Admin User Modal */}
      <AdminModal open={adminModalOpen} onClose={() => setAdminModalOpen(false)} title={tr("Create Platform Administrator", "إنشاء حساب مدير منصة")}>
        <form onSubmit={handleCreateAdmin} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">{tr("Full Name", "الاسم الكامل")} *</label>
            <input required value={adminForm.name} onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <div>
            <label className="block font-semibold mb-1">{tr("Email", "البريد الإلكتروني")} *</label>
            <input required type="email" value={adminForm.email} onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
          </div>
          <div>
            <label className="block font-semibold mb-1">{tr("Administrative Role", "الدور الإداري")}</label>
            <select value={adminForm.role} onChange={(e) => setAdminForm({ ...adminForm, role: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2">
              <option value="PLATFORM_OPS">Platform Operations Manager</option>
              <option value="FINANCE">Finance Administrator</option>
              <option value="SUPPORT">Support Administrator</option>
              <option value="MARKETPLACE_ADMIN">Marketplace Administrator</option>
              <option value="SECURITY_ADMIN">Security & Technical Administrator</option>
              <option value="SUPER_ADMIN">Super Admin (Platform Owner)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAdminModalOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">{tr("Create Administrator", "إنشاء المدير")}</button>
          </div>
        </form>
      </AdminModal>

      {/* Create Custom Role Modal */}
      <AdminModal open={roleModalOpen} onClose={() => setRoleModalOpen(false)} title={tr("Create Custom Administrative Role", "إنشاء دور إداري مخصص")} maxWidth="max-w-2xl">
        <form onSubmit={handleCreateRole} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">{tr("Role Name (EN)", "اسم الدور (إنجليزي)")} *</label>
              <input required value={roleForm.nameEn} onChange={(e) => setRoleForm({ ...roleForm, nameEn: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">{tr("Role Name (AR)", "اسم الدور (عربي)")} *</label>
              <input required value={roleForm.nameAr} onChange={(e) => setRoleForm({ ...roleForm, nameAr: e.target.value })} className="w-full rounded-xl border border-[var(--color-border)] dark:border-white/10 bg-[var(--color-canvas)] dark:bg-black/40 px-3 py-2" />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1.5">{tr(`Select Granular Permissions (${roleForm.permissions.length})`, `اختر الصلاحيات (${roleForm.permissions.length})`)}</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-60 overflow-y-auto p-2 rounded-xl border border-[var(--color-border)] dark:border-white/10">
              {allPermissions.map((perm) => (
                <label key={perm} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={roleForm.permissions.includes(perm)}
                    onChange={() => togglePerm(perm)}
                  />
                  <span className="font-mono truncate">{perm}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRoleModalOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--color-border)] dark:border-white/10 font-semibold">{tr("Cancel", "إلغاء")}</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:bg-[var(--color-primary)]">{tr("Save Custom Role", "حفظ الدور")}</button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
