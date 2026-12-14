"use client";

import React, { useState } from "react";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { useDashboardModal } from "@/components/dashboard/DashboardModalContext";
import { useDash } from "@/lib/useDash";
import { EmptyState } from "../ui/EmptyState";
import { TONES } from "../ui/tones";
import {
  btnGhost,
  btnIcon,
  btnIconDanger,
  btnPrimary,
  divider,
  eyebrow,
  inputCls,
} from "../ui/styles";

const ROLE_PRESETS: Array<{
  value: string;
  label: string;
  arLabel: string;
  defaultPermissions: string[];
}> = [
  { value: "MANAGER", label: "Store Manager", arLabel: "مدير متجر", defaultPermissions: ["Orders", "Products", "Team", "POS Register", "Reports"] },
  { value: "CASHIER", label: "POS Cashier", arLabel: "كاشير / نقطة بيع", defaultPermissions: ["POS Register", "Orders"] },
  { value: "STOCK_KEEPER", label: "Stock Keeper", arLabel: "أمين مخزون", defaultPermissions: ["Products", "Inventory"] },
  { value: "FINANCE", label: "Finance & Accounting", arLabel: "مالية وحسابات", defaultPermissions: ["Finance", "Reports", "Orders"] },
  { value: "SUPPORT", label: "Customer Support", arLabel: "خدمة عملاء", defaultPermissions: ["Orders", "Customers"] },
  { value: "MARKETING", label: "Marketing & Ads", arLabel: "تسويق وإعلانات", defaultPermissions: ["Discounts", "Campaigns", "Analytics"] },
];

interface MemberFormProps {
  mode: "create" | "edit";
  initial?: any;
  posNodes: Array<{ id: string; name?: string }>;
  onCancel: () => void;
  onSubmit: (payload: Record<string, any>) => Promise<void>;
}

const TeamMemberFormModal: React.FC<MemberFormProps> = ({
  mode,
  initial,
  posNodes,
  onCancel,
  onSubmit,
}) => {
  const { tr } = useDash();
  const [name, setName] = useState(String(initial?.name || ""));
  const [email, setEmail] = useState(String(initial?.email || ""));
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [role, setRole] = useState(String(initial?.role || "CASHIER").toUpperCase());
  const [status, setStatus] = useState<"ACTIVE" | "SUSPENDED">(
    String(initial?.status || "ACTIVE").toUpperCase() === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
  );
  const [posNodeScope, setPosNodeScope] = useState<"all" | "dedicated">(
    initial?.posNodeScope === "dedicated" ? "dedicated" : "all",
  );
  const [posNodeId, setPosNodeId] = useState(
    String(initial?.posNodeId && initial.posNodeId !== "ALL" ? initial.posNodeId : posNodes[0]?.id || ""),
  );
  const [shiftStart, setShiftStart] = useState(String(initial?.shiftStart || "09:00"));
  const [shiftEnd, setShiftEnd] = useState(String(initial?.shiftEnd || "17:00"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCashier = role === "CASHIER";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError(tr("Full name is required.", "الاسم بالكامل مطلوب."));
      return;
    }
    if (mode === "create" && !email.trim()) {
      setError(tr("Email address is required.", "البريد الإلكتروني مطلوب."));
      return;
    }
    if (mode === "create" && password && password.length < 6) {
      setError(tr("Password must be at least 6 characters.", "كلمة المرور يجب أن تكون 6 أحرف على الأقل."));
      return;
    }
    if (pin.trim() && !/^\d{4,8}$/.test(pin.trim())) {
      setError(tr("PIN must be 4 to 8 numeric digits.", "الرمز السري (PIN) يجب أن يتكون من 4 إلى 8 أرقام."));
      return;
    }
    if (mode === "create" && isCashier && !pin.trim()) {
      setError(tr("Cashiers require a 4-8 digit shift PIN.", "يتطلب الكاشير رمز دخول (PIN) من 4 إلى 8 أرقام."));
      return;
    }

    const preset = ROLE_PRESETS.find((r) => r.value === role);
    const permissions = preset?.defaultPermissions || ["Orders"];

    try {
      setBusy(true);
      await onSubmit({
        name: name.trim(),
        ...(mode === "create" ? { email: email.trim() } : {}),
        ...(mode === "create" && password ? { password } : {}),
        role,
        permissions,
        ...(mode === "edit" ? { status } : {}),
        ...(pin.trim() ? { pin: pin.trim() } : {}),
        ...(isCashier
          ? {
              posNodeScope,
              posNodeId: posNodeScope === "all" ? "ALL" : posNodeId.trim() || "ALL",
              shiftStart,
              shiftEnd,
            }
          : {}),
      });
      onCancel();
    } catch (err: any) {
      setError(err?.message || tr("Failed to save team member.", "تعذّر حفظ بيانات العضو."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
        {error && (
          <div className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-xs text-[var(--color-status-red)] font-medium">
            {error}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
              {tr("Full Name", "الاسم بالكامل")} *
            </span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sara Khaled"
              className={inputCls}
            />
          </label>

          <label className="block">
            <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
              {tr("Email Address", "البريد الإلكتروني")} {mode === "create" ? "*" : ""}
            </span>
            <input
              type="email"
              dir="ltr"
              required={mode === "create"}
              disabled={mode === "edit"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@mystore.com"
              className={`${inputCls} text-start disabled:opacity-60`}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
              {tr("RBAC Role", "الدور والصلاحية")} *
            </span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className={inputCls}
            >
              {ROLE_PRESETS.map((r) => (
                <option key={r.value} value={r.value}>
                  {tr(r.label, r.arLabel)}
                </option>
              ))}
            </select>
          </label>

          {mode === "edit" ? (
            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Account Status", "حالة الحساب")}
              </span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "ACTIVE" | "SUSPENDED")}
                className={inputCls}
              >
                <option value="ACTIVE">{tr("Active", "نشط")}</option>
                <option value="SUSPENDED">{tr("Suspended", "موقوف")}</option>
              </select>
            </label>
          ) : (
            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Dashboard Password (optional for PIN-only cashiers)", "كلمة مرور اللوحة (اختيارية للكاشير بالـ PIN)")}
              </span>
              <input
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className={`${inputCls} text-start`}
              />
            </label>
          )}
        </div>

        <label className="block">
          <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
            {mode === "edit"
              ? tr("Reset Shift PIN (leave blank to keep existing)", "إعادة تعيين الرمز السري (اتركه فارغاً للإبقاء عليه)")
              : tr("Shift PIN Code (4-8 digits, Argon2id hashed)", "الرمز السري للكاشير (4-8 أرقام)")}
          </span>
          <input
            type="text"
            inputMode="numeric"
            dir="ltr"
            maxLength={8}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            placeholder="e.g. 4829"
            className={`${inputCls} font-mono tracking-widest text-start`}
          />
        </label>

        {isCashier && (
          <div className="p-3.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] space-y-3">
            <p className={eyebrow}>{tr("Cashier POS Terminal & Shift Window", "صلاحية نقطة البيع وساعات الوردية")}</p>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)]">
              <button
                type="button"
                onClick={() => setPosNodeScope("all")}
                className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  posNodeScope === "all"
                    ? "bg-[var(--color-primary-light)] text-white"
                    : "text-[var(--color-text-secondary)]"
                }`}
              >
                {tr("All POS Terminals", "جميع أجهزة الكاشير")}
              </button>
              <button
                type="button"
                onClick={() => setPosNodeScope("dedicated")}
                className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  posNodeScope === "dedicated"
                    ? "bg-[var(--color-primary-light)] text-white"
                    : "text-[var(--color-text-secondary)]"
                }`}
              >
                {tr("Dedicated Terminal", "جهاز كاشير محدد")}
              </button>
            </div>

            {posNodeScope === "dedicated" && (
              <label className="block">
                <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                  {tr("Assigned POS Terminal", "نقطة البيع المخصصة")}
                </span>
                {posNodes.length > 0 ? (
                  <select
                    value={posNodeId}
                    onChange={(e) => setPosNodeId(e.target.value)}
                    className={inputCls}
                  >
                    {posNodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name || n.id}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={posNodeId}
                    onChange={(e) => setPosNodeId(e.target.value)}
                    placeholder="TERM-01"
                    className={inputCls}
                  />
                )}
              </label>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                  {tr("Shift Start", "بداية الوردية")}
                </span>
                <input
                  type="time"
                  dir="ltr"
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                  {tr("Shift End", "نهاية الوردية")}
                </span>
                <input
                  type="time"
                  dir="ltr"
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  className={inputCls}
                />
              </label>
            </div>
          </div>
        )}
      </div>

      <div className="px-4 sm:px-5 py-3 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)] flex items-center justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className={btnGhost}>
          {tr("Cancel", "إلغاء")}
        </button>
        <button type="submit" disabled={busy} className={btnPrimary}>
          <i className={`bi ${busy ? "bi-arrow-repeat animate-spin" : "bi-check2-circle"}`} aria-hidden="true" />
          <span>{mode === "edit" ? tr("Save Changes", "حفظ التعديلات") : tr("Add Team Member", "إضافة العضو")}</span>
        </button>
      </div>
    </form>
  );
};

export const TeamRbacTab: React.FC = () => {
  const { tr } = useDash();
  const {
    teamMembers,
    posNodes,
    storeConfig,
    storeRecord,
    addTeamMember,
    editTeamMember,
    removeTeamMember,
  } = useStoreOwnerData();
  const { openCrudModal, closeCrudModal } = useDashboardModal();

  const maxSeats = Math.max(6, Number(storeRecord?.maxTeamSeats || 15));
  const seatsLeft = Math.max(0, maxSeats - teamMembers.length);
  const atLimit = seatsLeft <= 0;

  const ownerName = storeConfig?.store_name || tr("Store Owner", "مالك المتجر");

  const openAdd = () => {
    if (atLimit) return;
    openCrudModal({
      mode: "create",
      entity: "team_member",
      title: tr("Add Team Member / Cashier", "إضافة عضو فريق أو كاشير"),
      description: tr(
        "Assign RBAC role, dashboard credentials, or POS shift PIN.",
        "حدد الدور الوظيفي وصلاحيات اللوحة أو رمز دخول الكاشير.",
      ),
      hideFooter: true,
      children: (
        <TeamMemberFormModal
          mode="create"
          posNodes={posNodes}
          onCancel={closeCrudModal}
          onSubmit={async (payload) => {
            await addTeamMember(payload);
          }}
        />
      ),
    });
  };

  const openEdit = (member: any) =>
    openCrudModal({
      mode: "edit",
      entity: "team_member",
      title: tr(`Edit ${member.name}`, `تعديل ${member.name}`),
      description: member.email,
      hideFooter: true,
      children: (
        <TeamMemberFormModal
          mode="edit"
          initial={member}
          posNodes={posNodes}
          onCancel={closeCrudModal}
          onSubmit={async (payload) => {
            await editTeamMember(member.id, payload);
          }}
        />
      ),
    });

  const openDelete = (member: any) =>
    openCrudModal({
      mode: "delete",
      entity: "team_member",
      title: tr(`Remove ${member.name}`, `إزالة ${member.name}`),
      initialData: { id: member.id, name: `${member.name} (${member.role})` },
      onDelete: async () => {
        await removeTeamMember(member.id);
      },
    });

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] overflow-hidden">
        <div className={`px-4 py-3 border-b ${divider} flex flex-wrap items-center justify-between gap-2`}>
          <div>
            <p className={eyebrow}>{tr("Team Roster & Role-Based Access (RBAC)", "فريق العمل والصلاحيات")}</p>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {tr(
                `Owner (${ownerName}) + ${teamMembers.length} staff · ${seatsLeft} seat(s) available`,
                `المالك (${ownerName}) + ${teamMembers.length} موظف · متاح ${seatsLeft} مقاعد`,
              )}
            </p>
          </div>
          <button type="button" onClick={openAdd} disabled={atLimit} className={btnPrimary}>
            <i className="bi bi-person-plus" aria-hidden="true" />
            <span>{atLimit ? tr("Seat Limit Reached", "اكتملت المقاعد") : tr("Add Member", "إضافة موظف")}</span>
          </button>
        </div>

        <div className="p-4">
          {teamMembers.length === 0 ? (
            <EmptyState
              icon="bi-people"
              title={tr("No team members or cashiers added yet", "لم تتم إضافة موظفين أو كاشير بعد")}
              action={
                <button type="button" onClick={openAdd} className={btnPrimary}>
                  {tr("Add First Team Member", "إضافة أول عضو فريق")}
                </button>
              }
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {teamMembers.map((m) => {
                const isSuspended = String(m.status).toUpperCase() === "SUSPENDED";
                const isCashier = String(m.role).toUpperCase() === "CASHIER";
                const terminalLabel =
                  m.posNodeScope === "dedicated" && m.posNodeId && m.posNodeId !== "ALL"
                    ? posNodes.find((n) => n.id === m.posNodeId)?.name || m.posNodeId
                    : tr("All POS", "كل نقاط البيع");

                return (
                  <li
                    key={m.id}
                    className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[color-mix(in_srgb,var(--color-primary-light)_15%,transparent)] text-[var(--color-primary-light)] border border-[color-mix(in_srgb,var(--color-primary-light)_25%,transparent)] shrink-0 flex items-center justify-center text-xs font-bold">
                          {m.initials}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                            {m.name}
                          </p>
                          <p dir="ltr" className="text-[10px] text-[var(--color-text-muted)] truncate text-start">
                            {m.email}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                          isSuspended
                            ? `${TONES.neutral.box} ${TONES.neutral.text}`
                            : `${TONES.green.box} ${TONES.green.text}`
                        }`}
                      >
                        {isSuspended ? tr("Suspended", "موقوف") : tr("Active", "نشط")}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="px-2 py-0.5 rounded-md font-bold bg-[var(--color-surface)] border border-[var(--color-border-subtle)] text-[var(--color-text-primary)]">
                        {m.role}
                      </span>
                      {isCashier && (
                        <span className="px-2 py-0.5 rounded-md bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)] font-medium">
                          {terminalLabel} · {m.shiftStart || "09:00"}–{m.shiftEnd || "17:00"}
                        </span>
                      )}
                    </div>

                    <div className={`pt-2 border-t ${divider} flex items-center justify-between gap-2`}>
                      <span className="text-[10px] text-[var(--color-text-muted)] truncate">
                        {m.permissions?.join(" · ") || tr("Standard Access", "صلاحيات قياسية")}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          className={btnIcon}
                          aria-label={tr("Edit member", "تعديل العضو")}
                        >
                          <i className="bi bi-pencil" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openDelete(m)}
                          className={btnIconDanger}
                          aria-label={tr("Remove member", "إزالة العضو")}
                        >
                          <i className="bi bi-trash3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
