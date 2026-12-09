"use client";

import React from "react";
import Link from "next/link";
import { buildCashierUrl } from "@/config/routes";
import { useStoreOwnerData, type StoreBranch } from "@/lib/useStoreOwnerData";
import { useDashboardModal } from "@/components/dashboard/DashboardModalContext";
import { useDash } from "@/lib/useDash";
import { Stat } from "../ui/Stat";
import { EmptyState } from "../ui/EmptyState";
import { TONES } from "../ui/tones";
import {
  btnGhost,
  btnIcon,
  btnIconDanger,
  btnPrimary,
  divider,
  eyebrow,
} from "../ui/styles";

export const BranchesPosTab: React.FC = () => {
  const { tr } = useDash();
  const {
    storeRecord,
    storeConfig,
    branches,
    posNodes,
    orders,
    totalPosRevenue,
    totalPosOrders,
    addBranch,
    editBranch,
    removeBranch,
    addPosNode,
    editPosNode,
    removePosNode,
    storeId,
    uid,
  } = useStoreOwnerData();
  const { openCrudModal } = useDashboardModal();

  const currency = storeConfig.currency || "EGP";
  const maxPosQuota = Math.max(
    1,
    Math.min(25, Number(storeRecord?.posCount || storeRecord?.maxPosNodes || 6)),
  );
  const activePosCount = posNodes.filter((n) => n.status === "Active").length;
  const maxed = posNodes.length >= maxPosQuota;

  const nonCancelled = orders.filter((o) => o.status !== "Cancelled");
  const posOrdersList = nonCancelled.filter(
    (o) => String((o as any).channel || "").toUpperCase() === "POS",
  );
  const onlineOrdersList = nonCancelled.filter(
    (o) => String((o as any).channel || "ONLINE").toUpperCase() !== "POS",
  );
  const onlineRevenue = onlineOrdersList.reduce((s, o) => s + (Number(o.amount) || 0), 0);
  const gmv = totalPosRevenue + onlineRevenue;
  const share = (n: number) => (gmv > 0 ? `${Math.round((n / gmv) * 100)}%` : "0%");

  const cashPosCount = posOrdersList.filter((o) =>
    String((o as any).paymentMethod || "cash").toLowerCase().includes("cash"),
  ).length;
  const digitalPosCount = Math.max(0, posOrdersList.length - cashPosCount);
  const cashPct = posOrdersList.length > 0 ? Math.round((cashPosCount / posOrdersList.length) * 100) : 0;
  const digitalPct = posOrdersList.length > 0 ? Math.round((digitalPosCount / posOrdersList.length) * 100) : 0;

  const resolvedStoreId = storeId || (uid ? `store_${uid.replace(/^store_/, "")}` : undefined);

  /* ─── Branch Modals ─── */
  const openAddBranch = () =>
    openCrudModal({
      mode: "create",
      entity: "branch",
      title: tr("Add Store Branch", "إضافة فرع جديد"),
      fields: [
        { name: "name", label: tr("Branch Name", "اسم الفرع"), required: true, placeholder: "e.g. Heliopolis Flagship" },
        { name: "city", label: tr("City / Area", "المدينة / المنطقة"), placeholder: "e.g. Cairo" },
        { name: "address", label: tr("Street Address", "العنوان"), placeholder: "e.g. 14 Baghdad St" },
        { name: "phone", label: tr("Branch Phone", "هاتف الفرع"), placeholder: "+20 100 000 0000" },
      ],
      onSubmit: async (d) => {
        await addBranch({
          name: d.name,
          city: d.city || undefined,
          address: d.address || undefined,
          phone: d.phone || undefined,
        });
      },
    });

  const openEditBranch = (branch: StoreBranch) =>
    openCrudModal({
      mode: "edit",
      entity: "branch",
      title: tr(`Edit ${branch.name}`, `تعديل فرع ${branch.name}`),
      initialData: {
        name: branch.name,
        city: branch.city || "",
        address: branch.address || "",
        phone: branch.phone || "",
        isActive: branch.isActive !== false ? "true" : "false",
      },
      fields: [
        { name: "name", label: tr("Branch Name", "اسم الفرع"), required: true },
        { name: "city", label: tr("City / Area", "المدينة / المنطقة") },
        { name: "address", label: tr("Street Address", "العنوان") },
        { name: "phone", label: tr("Branch Phone", "هاتف الفرع") },
        {
          name: "isActive",
          label: tr("Status", "الحالة"),
          type: "select",
          options: [
            { label: tr("Active", "نشط"), value: "true" },
            { label: tr("Inactive", "غير نشط"), value: "false" },
          ],
        },
      ],
      onSubmit: async (d) => {
        await editBranch(branch.id, {
          name: d.name,
          city: d.city || undefined,
          address: d.address || undefined,
          phone: d.phone || undefined,
          isActive: d.isActive !== "false",
        });
      },
    });

  const openDeleteBranch = (branch: StoreBranch) =>
    openCrudModal({
      mode: "delete",
      entity: "branch",
      title: tr(`Delete Branch "${branch.name}"`, `حذف الفرع "${branch.name}"`),
      initialData: { id: branch.id, name: branch.name },
      onDelete: async () => {
        await removeBranch(branch.id);
      },
    });

  /* ─── POS Terminal Modals ─── */
  const branchOptions =
    branches.length > 0
      ? branches.map((b) => ({ label: b.name, value: b.name }))
      : [{ label: tr("Main Branch", "الفرع الرئيسي"), value: "Main Branch" }];

  const openAddPos = () => {
    if (maxed) return;
    openCrudModal({
      mode: "create",
      entity: "pos_node",
      title: tr("Provision POS Terminal", "تهيئة نقطة بيع (POS) جديدة"),
      fields: [
        { name: "name", label: tr("Terminal Name", "اسم نقطة البيع"), required: true, placeholder: "e.g. Register 1 - Main Floor" },
        {
          name: "branch",
          label: tr("Branch", "الفرع"),
          type: "select",
          defaultValue: branchOptions[0].value,
          options: branchOptions,
        },
        { name: "staffName", label: tr("Assigned Cashier / Lead", "الموظف المسؤول"), required: true, placeholder: "e.g. Ahmed Ali" },
        { name: "pin", label: tr("Terminal PIN (4-8 digits, Argon2id encrypted)", "رمز نقطة البيع (4-8 أرقام)"), defaultValue: "1234", placeholder: "1234" },
      ],
      onSubmit: async (d) => {
        const matchedBranch = branches.find((b) => b.name === d.branch);
        await addPosNode({
          name: d.name,
          branchId: matchedBranch?.id,
          branch: d.branch || branchOptions[0].value,
          staffName: d.staffName,
          pin: d.pin || undefined,
        });
      },
    });
  };

  const openEditPos = (node: any) =>
    openCrudModal({
      mode: "edit",
      entity: "pos_node",
      title: tr(`Configure ${node.name}`, `إعداد ${node.name}`),
      initialData: {
        name: node.name,
        branch: node.branch || branchOptions[0].value,
        staffName: node.staffName || "",
        status: node.status === "Offline" ? "OFFLINE" : node.status === "Break" ? "SUSPENDED" : "ACTIVE",
        pin: "",
      },
      fields: [
        { name: "name", label: tr("Terminal Name", "اسم نقطة البيع"), required: true },
        {
          name: "branch",
          label: tr("Branch", "الفرع"),
          type: "select",
          options: branchOptions,
        },
        { name: "staffName", label: tr("Assigned Staff", "الموظف المسؤول") },
        {
          name: "status",
          label: tr("Terminal Status", "حالة الجهاز"),
          type: "select",
          options: [
            { label: tr("Active", "نشط"), value: "ACTIVE" },
            { label: tr("Offline", "غير متصل"), value: "OFFLINE" },
            { label: tr("Suspended", "موقوف مؤقتاً"), value: "SUSPENDED" },
          ],
        },
        {
          name: "pin",
          label: tr("Reset PIN (leave blank to keep current)", "إعادة تعيين الرمز السري (اتركه فارغاً للإبقاء عليه)"),
          placeholder: "4-8 digits",
        },
      ],
      onSubmit: async (d) => {
        const matchedBranch = branches.find((b) => b.name === d.branch);
        await editPosNode(node.id, {
          name: d.name,
          branchId: matchedBranch?.id,
          branchName: d.branch,
          staffName: d.staffName,
          status: d.status,
          ...(d.pin && /^\d{4,8}$/.test(String(d.pin).trim()) ? { pin: String(d.pin).trim() } : {}),
        });
      },
    });

  const openDeletePos = (node: any) =>
    openCrudModal({
      mode: "delete",
      entity: "pos_node",
      title: tr(`Remove POS Terminal "${node.name}"`, `حذف نقطة البيع "${node.name}"`),
      initialData: { id: node.id, name: `${node.name} (${node.branch})` },
      onDelete: async () => {
        await removePosNode(node.id);
      },
    });

  return (
    <div className="space-y-5">
      {/* Omnichannel POS KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <Stat
          tone="green"
          icon="bi-cash-coin"
          label={tr("In-store POS sales", "مبيعات الكاشير")}
          value={`${totalPosRevenue.toLocaleString()} ${currency}`}
          hint={`${totalPosOrders} ${tr("orders", "طلب")} · ${share(totalPosRevenue)} ${tr("of GMV", "من الإجمالي")}`}
        />
        <Stat
          tone="blue"
          icon="bi-globe2"
          label={tr("Online storefront sales", "مبيعات المتجر الإلكتروني")}
          value={`${onlineRevenue.toLocaleString()} ${currency}`}
          hint={`${onlineOrdersList.length} ${tr("orders", "طلب")} · ${share(onlineRevenue)} ${tr("of GMV", "من الإجمالي")}`}
        />
        <div className={`col-span-2 lg:col-span-1 rounded-xl border px-3 py-2.5 ${TONES.purple.box}`}>
          <p className={`text-[10px] font-bold uppercase tracking-wide ${TONES.purple.text}`}>
            <i className="bi bi-qr-code me-1" aria-hidden="true" />
            {tr("In-store tender mix", "توزيع طرق الدفع بالفرع")}
          </p>
          {(
            [
              [tr("Cash drawer", "نقدي"), TONES.green.bg, cashPct],
              [tr("Card / Mada / Wallet", "بطاقة / مدى / محفظة"), TONES.blue.bg, digitalPct],
            ] as const
          ).map(([label, bar, pct]) => (
            <div key={label} className="mt-1.5">
              <div className="flex justify-between text-[10px] text-[var(--color-text-secondary)]">
                <span>{label}</span>
                <b className="text-[var(--color-text-primary)]">{pct}%</b>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--color-surface-elevated)] overflow-hidden">
                <div className={`h-full transition-all duration-300 ${bar}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Physical Branches */}
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] overflow-hidden">
        <div className={`px-4 py-3 border-b ${divider} flex flex-wrap items-center justify-between gap-2`}>
          <div>
            <p className={eyebrow}>{tr("Store Branches & Depots", "فروع المتجر والمخازن")}</p>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {tr(
                `${branches.length} branch(es) configured · Attach POS terminals to specific locations.`,
                `${branches.length} فرع مهيأ · اربط أجهزة الكاشير بكل فرع.`,
              )}
            </p>
          </div>
          <button type="button" onClick={openAddBranch} className={btnGhost}>
            <i className="bi bi-building-add" aria-hidden="true" />
            <span>{tr("Add Branch", "إضافة فرع")}</span>
          </button>
        </div>

        <div className="p-3 sm:p-4">
          {branches.length === 0 ? (
            <EmptyState
              icon="bi-building"
              title={tr("No branches listed yet", "لا توجد فروع مضافة بعد")}
              action={
                <button type="button" onClick={openAddBranch} className={btnPrimary}>
                  {tr("Create First Branch", "إنشاء أول فرع")}
                </button>
              }
            />
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {branches.map((br) => {
                const attachedTerminals = posNodes.filter(
                  (n) => (n as any).branchId === br.id || n.branch === br.name,
                ).length;
                return (
                  <div
                    key={br.id}
                    className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                            {br.name}
                          </p>
                          {br.isDefault && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)]">
                              {tr("Flagship", "رئيسي")}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--color-text-muted)] truncate mt-0.5">
                          {[br.city, br.address].filter(Boolean).join(" · ") ||
                            tr("No address set", "لم يتم تحديد العنوان")}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                          br.isActive !== false
                            ? `${TONES.green.box} ${TONES.green.text}`
                            : `${TONES.neutral.box} ${TONES.neutral.text}`
                        }`}
                      >
                        {br.isActive !== false ? tr("Active", "نشط") : tr("Inactive", "متوقف")}
                      </span>
                    </div>

                    <div className={`pt-2 border-t ${divider} flex items-center justify-between gap-2`}>
                      <span className="text-[10px] text-[var(--color-text-secondary)]">
                        <i className="bi bi-pc-display me-1 text-[var(--color-primary-light)]" aria-hidden="true" />
                        {attachedTerminals} {tr("POS terminal(s)", "نقطة بيع")}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditBranch(br)}
                          className={btnIcon}
                          aria-label={tr("Edit branch", "تعديل الفرع")}
                        >
                          <i className="bi bi-pencil" aria-hidden="true" />
                        </button>
                        {!br.isDefault && (
                          <button
                            type="button"
                            onClick={() => openDeleteBranch(br)}
                            className={btnIconDanger}
                            aria-label={tr("Delete branch", "حذف الفرع")}
                          >
                            <i className="bi bi-trash3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* POS Terminals */}
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] overflow-hidden">
        <div className={`px-4 py-3 border-b ${divider} flex flex-wrap items-center justify-between gap-2`}>
          <div>
            <p className={eyebrow}>{tr("POS Cashier Terminals", "أجهزة ونقاط بيع الكاشير")}</p>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              {tr(
                `${activePosCount} active · ${posNodes.length} of ${maxPosQuota} plan terminals used · PINs secured with Argon2id.`,
                `${activePosCount} نشط · ${posNodes.length} من ${maxPosQuota} جهاز متاح بالباقة · الرموز مشفّرة بـ Argon2id.`,
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={buildCashierUrl(resolvedStoreId)}
              target="_blank"
              className={btnGhost}
            >
              <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
              <span>{tr("Open Cashier", "فتح الكاشير")}</span>
            </Link>
            <button
              type="button"
              onClick={openAddPos}
              disabled={maxed}
              className={btnPrimary}
            >
              <i className="bi bi-plus-lg" aria-hidden="true" />
              <span>{maxed ? tr("Plan Quota Full", "اكتمل حد الباقة") : tr("Add Terminal", "إضافة جهاز")}</span>
            </button>
          </div>
        </div>

        {posNodes.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon="bi-pc-display"
              title={tr("No POS terminals provisioned yet", "لا توجد نقاط بيع مهيأة بعد")}
              action={
                <button type="button" onClick={openAddPos} className={btnPrimary}>
                  {tr("Provision First Terminal", "تهيئة أول نقطة بيع")}
                </button>
              }
            />
          </div>
        ) : (
          <ul className={`divide-y ${divider}`}>
            {posNodes.map((node) => {
              const isOnline = node.status === "Active";
              return (
                <li
                  key={node.id}
                  className="px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] text-[var(--color-primary-light)]">
                      <i className="bi bi-pc-display" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                        {node.name}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                        <span dir="ltr" className="font-mono">{node.device_serial}</span> · {node.branch} ·{" "}
                        <b className="text-[var(--color-text-secondary)]">{node.staffName}</b>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-end hidden md:block">
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">
                        {node.todaySales.toLocaleString()} {currency}
                      </p>
                      <p className="text-[10px] text-[var(--color-text-muted)]">
                        {node.todayOrders} {tr("orders today", "طلب اليوم")}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        isOnline
                          ? `${TONES.green.box} ${TONES.green.text}`
                          : `${TONES.neutral.box} ${TONES.neutral.text}`
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isOnline ? `${TONES.green.bg} animate-pulse` : TONES.neutral.bg
                        }`}
                      />
                      {node.status}
                    </span>

                    <button
                      type="button"
                      onClick={() => openEditPos(node)}
                      className={btnGhost}
                    >
                      <i className="bi bi-sliders" aria-hidden="true" />
                      <span className="hidden sm:inline">{tr("Configure", "إعداد")}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openDeletePos(node)}
                      className={btnIconDanger}
                      aria-label={tr("Delete terminal", "حذف نقطة البيع")}
                    >
                      <i className="bi bi-trash3" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
