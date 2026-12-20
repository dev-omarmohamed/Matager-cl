"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  GitBranch,
  Play,
  Plus,
  Save,
  Sparkles,
  Terminal,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react";
import {
  studioApi,
  type StudioConditionOperator,
  type StudioSchema,
  type StudioWorkflow,
  type StudioWorkflowActionType,
  type StudioWorkflowRun,
  type StudioWorkflowTrigger,
} from "@/lib/studio-api";
import type { StudioDict, StudioLocale } from "@/lib/studio-i18n";

interface StudioWorkflowBuilderProps {
  storeId: string;
  workflows: StudioWorkflow[];
  recentRuns: StudioWorkflowRun[];
  schemas: StudioSchema[];
  locale: StudioLocale;
  t: StudioDict;
  onWorkflowsChange: (workflows: StudioWorkflow[]) => void;
  onRunsChange: (runs: StudioWorkflowRun[]) => void;
  onNotify: (msg: string, tone?: "ok" | "err") => void;
}

const TRIGGERS: StudioWorkflowTrigger[] = [
  "order.created",
  "order.status_changed",
  "pos.checkout_completed",
  "pos.shift_closed",
  "inventory.low_stock",
  "customer.created",
  "studio.record_created",
  "studio.record_updated",
  "manual.trigger",
];

const OPERATORS: StudioConditionOperator[] = ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "in"];

const ACTION_TYPES: StudioWorkflowActionType[] = [
  "create_record",
  "send_notification",
  "add_tag",
  "apply_pos_alert",
  "webhook_dispatch",
  "log_audit",
];

const WORKFLOW_BLUEPRINTS: Array<{
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  trigger: StudioWorkflowTrigger;
  conditionLogic: "AND" | "OR";
  conditions: StudioWorkflow["conditions"];
  actions: StudioWorkflow["actions"];
}> = [
  {
    nameEn: "High-Value VIP Order Alert",
    nameAr: "تنبيه الطلبات عالية القيمة",
    descriptionEn: "Triggers when an order exceeds 2,500 EGP to tag and notify ops",
    descriptionAr: "يعمل تلقائياً عند تجاوز الطلب 2,500 ج.م لإرسال تنبيه فوري",
    trigger: "order.created",
    conditionLogic: "AND",
    conditions: [{ id: "c_1", field: "order.total", operator: "gte", value: 2500 }],
    actions: [
      { id: "a_1", type: "add_tag", label: "Tag VIP Order", config: { tag: "VIP_HIGH_VALUE" } },
      {
        id: "a_2",
        type: "send_notification",
        label: "Alert Store Manager",
        config: { message: "VIP order from {{order.customerName}} worth {{order.total}} EGP" },
      },
    ],
  },
  {
    nameEn: "POS Shift Variance Audit",
    nameAr: "مراجعة فروقات إغلاق الوردية",
    descriptionEn: "Flags shifts closed with negative cash variance for finance review",
    descriptionAr: "يرصد أي عجز نقدي عند إغلاق وردية الكاشير للمراجعة المالية",
    trigger: "pos.shift_closed",
    conditionLogic: "AND",
    conditions: [{ id: "c_1", field: "shift.variance", operator: "lt", value: 0 }],
    actions: [
      {
        id: "a_1",
        type: "log_audit",
        label: "Write Finance Audit Note",
        config: { message: "Shift {{shift.id}} closed with variance {{shift.variance}} EGP" },
      },
    ],
  },
];

export const StudioWorkflowBuilder: React.FC<StudioWorkflowBuilderProps> = ({
  storeId,
  workflows,
  recentRuns,
  schemas,
  locale,
  t,
  onWorkflowsChange,
  onRunsChange,
  onNotify,
}) => {
  const isAr = locale === "ar";
  const [selectedId, setSelectedId] = useState<string>(workflows[0]?.id || "");
  const active = workflows.find((w) => w.id === selectedId) || workflows[0] || null;
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [testPayloadText, setTestPayloadText] = useState(
    JSON.stringify(
      {
        order: { id: "ORD-1042", customerName: "Salma Hassan", total: 3200, paymentMethod: "CASH" },
        shift: { id: "SHF-12", variance: -45 },
      },
      null,
      2,
    ),
  );
  const [lastRun, setLastRun] = useState<StudioWorkflowRun | null>(null);

  const updateActiveLocal = (updater: (wf: StudioWorkflow) => StudioWorkflow) => {
    if (!active) return;
    onWorkflowsChange(workflows.map((w) => (w.id === active.id ? updater(w) : w)));
  };

  const createFromBlueprint = async (bp: (typeof WORKFLOW_BLUEPRINTS)[number]) => {
    try {
      const created = await studioApi.createWorkflow(storeId, { ...bp, isActive: true });
      onWorkflowsChange([created, ...workflows]);
      setSelectedId(created.id);
      onNotify(t.workflows.workflowSaved, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to create workflow", "err");
    }
  };

  const createBlankWorkflow = async () => {
    try {
      const created = await studioApi.createWorkflow(storeId, {
        nameEn: "New Automation Workflow",
        nameAr: "مسار أتمتة جديد",
        descriptionEn: "",
        descriptionAr: "",
        trigger: "order.created",
        conditionLogic: "AND",
        conditions: [],
        actions: [{ id: `act_${Date.now().toString(36)}`, type: "log_audit", label: "Audit Log", config: { message: "Triggered" } }],
        isActive: true,
      });
      onWorkflowsChange([created, ...workflows]);
      setSelectedId(created.id);
      onNotify(t.workflows.workflowSaved, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to create workflow", "err");
    }
  };

  const handleSave = async () => {
    if (!active) return;
    setSaving(true);
    try {
      const saved = await studioApi.updateWorkflow(storeId, active.id, {
        nameEn: active.nameEn,
        nameAr: active.nameAr,
        descriptionEn: active.descriptionEn,
        descriptionAr: active.descriptionAr,
        trigger: active.trigger,
        triggerSchemaSlug: active.triggerSchemaSlug,
        conditionLogic: active.conditionLogic,
        conditions: active.conditions,
        actions: active.actions,
        isActive: active.isActive,
      });
      onWorkflowsChange(workflows.map((w) => (w.id === saved.id ? saved : w)));
      onNotify(t.workflows.workflowSaved, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save workflow", "err");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await studioApi.deleteWorkflow(storeId, id);
      const remaining = workflows.filter((w) => w.id !== id);
      onWorkflowsChange(remaining);
      if (selectedId === id) setSelectedId(remaining[0]?.id || "");
      onNotify(t.workflows.workflowDeleted, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to delete workflow", "err");
    }
  };

  const handleExecute = async (dryRun: boolean) => {
    if (!active) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(testPayloadText);
    } catch {
      onNotify("Invalid JSON in test payload", "err");
      return;
    }
    setRunning(true);
    try {
      const run = await studioApi.executeWorkflow(storeId, active.id, { dryRun, payload: parsed });
      setLastRun(run);
      onRunsChange([run, ...recentRuns].slice(0, 30));
      onNotify(t.workflows.runCompleted, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Execution failed", "err");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* LEFT: Workflows & Blueprints */}
      <aside className="space-y-4 lg:col-span-3">
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
              {t.tabs.workflows}
            </span>
            <button
              type="button"
              onClick={createBlankWorkflow}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--color-accent)] px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.workflows.newWorkflow}
            </button>
          </div>
          <div className="space-y-1.5">
            {workflows.map((wf) => (
              <div
                key={wf.id}
                onClick={() => setSelectedId(wf.id)}
                className={`group flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                  active?.id === wf.id
                    ? "border-[var(--color-accent)] bg-[var(--color-accent)]/12 text-[var(--color-text-primary)]"
                    : "border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold">{isAr ? wf.nameAr : wf.nameEn}</div>
                  <div className="flex items-center gap-1.5 text-[10px] opacity-70">
                    <span className={wf.isActive ? "text-emerald-400" : "text-amber-400"}>
                      ● {wf.isActive ? t.workflows.active : t.workflows.paused}
                    </span>
                    <span className="tabular-nums">· {wf.runCount} runs</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(wf.id);
                  }}
                  className="hidden rounded p-1 text-rose-400 hover:bg-rose-500/15 group-hover:inline-flex"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Starter Blueprints */}
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent)]" />
            {t.workflows.starterBlueprints}
          </div>
          <div className="space-y-2">
            {WORKFLOW_BLUEPRINTS.map((bp, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => createFromBlueprint(bp)}
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-2.5 text-start hover:border-[var(--color-accent)]"
              >
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {isAr ? bp.nameAr : bp.nameEn}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                  {isAr ? bp.descriptionAr : bp.descriptionEn}
                </div>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* RIGHT: Visual Pipeline Builder + Simulator */}
      <div className="space-y-5 lg:col-span-9">
        {!active ? (
          <div className="flex h-96 flex-col items-center justify-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
            <GitBranch className="h-10 w-10 text-[var(--color-text-secondary)] opacity-50" />
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">
              {t.workflows.emptyWorkflowsTitle}
            </h3>
            <p className="max-w-md text-xs text-[var(--color-text-secondary)]">
              {t.workflows.emptyWorkflowsDesc}
            </p>
            <button
              type="button"
              onClick={createBlankWorkflow}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.workflows.newWorkflow}
            </button>
          </div>
        ) : (
          <>
            {/* Top Workflow Meta Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
              <div className="grid flex-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={active.nameEn}
                  onChange={(e) => updateActiveLocal((w) => ({ ...w, nameEn: e.target.value }))}
                  placeholder="Workflow Name (EN)"
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)]"
                />
                <input
                  type="text"
                  dir="rtl"
                  value={active.nameAr}
                  onChange={(e) => updateActiveLocal((w) => ({ ...w, nameAr: e.target.value }))}
                  placeholder="اسم المسار (عربي)"
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)]"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs text-[var(--color-text-primary)]">
                  <input
                    type="checkbox"
                    checked={active.isActive}
                    onChange={(e) => updateActiveLocal((w) => ({ ...w, isActive: e.target.checked }))}
                    className="accent-[var(--color-accent)]"
                  />
                  {active.isActive ? t.workflows.active : t.workflows.paused}
                </label>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-4 py-1.5 text-xs font-semibold text-white"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? t.saving : t.workflows.saveWorkflow}
                </button>
              </div>
            </div>

            {/* Pipeline Nodes */}
            <div className="space-y-4">
              {/* NODE 1: TRIGGER */}
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--color-accent)]">
                  <Zap className="h-4 w-4" />
                  1. {t.workflows.trigger}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    value={active.trigger}
                    onChange={(e) =>
                      updateActiveLocal((w) => ({ ...w, trigger: e.target.value as StudioWorkflowTrigger }))
                    }
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 font-mono text-xs text-[var(--color-text-primary)]"
                  >
                    {TRIGGERS.map((tr) => (
                      <option key={tr} value={tr}>
                        {tr}
                      </option>
                    ))}
                  </select>
                  {(active.trigger === "studio.record_created" || active.trigger === "studio.record_updated") && (
                    <select
                      value={active.triggerSchemaSlug || ""}
                      onChange={(e) =>
                        updateActiveLocal((w) => ({ ...w, triggerSchemaSlug: e.target.value }))
                      }
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
                    >
                      <option value="">Any Custom Schema</option>
                      {schemas.map((s) => (
                        <option key={s.id} value={s.slug}>
                          {isAr ? s.nameAr : s.nameEn} ({s.slug})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* NODE 2: CONDITIONS */}
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-400">
                    <GitBranch className="h-4 w-4" />
                    2. {t.workflows.conditions}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={active.conditionLogic}
                      onChange={(e) =>
                        updateActiveLocal((w) => ({ ...w, conditionLogic: e.target.value as "AND" | "OR" }))
                      }
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
                    >
                      <option value="AND">Match ALL (AND)</option>
                      <option value="OR">Match ANY (OR)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveLocal((w) => ({
                          ...w,
                          conditions: [
                            ...w.conditions,
                            { id: `c_${Date.now().toString(36)}`, field: "order.total", operator: "gte", value: 1000 },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs text-[var(--color-text-primary)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t.workflows.addCondition}
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  {active.conditions.map((cond) => (
                    <div key={cond.id} className="grid items-center gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        dir="ltr"
                        value={cond.field}
                        onChange={(e) =>
                          updateActiveLocal((w) => ({
                            ...w,
                            conditions: w.conditions.map((c) =>
                              c.id === cond.id ? { ...c, field: e.target.value } : c,
                            ),
                          }))
                        }
                        placeholder="e.g. order.total"
                        className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--color-text-primary)] sm:col-span-5"
                      />
                      <select
                        value={cond.operator}
                        onChange={(e) =>
                          updateActiveLocal((w) => ({
                            ...w,
                            conditions: w.conditions.map((c) =>
                              c.id === cond.id ? { ...c, operator: e.target.value as StudioConditionOperator } : c,
                            ),
                          }))
                        }
                        className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2 py-1.5 font-mono text-xs text-[var(--color-text-primary)] sm:col-span-2"
                      >
                        {OPERATORS.map((op) => (
                          <option key={op} value={op}>
                            {op}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={String(cond.value ?? "")}
                        onChange={(e) =>
                          updateActiveLocal((w) => ({
                            ...w,
                            conditions: w.conditions.map((c) =>
                              c.id === cond.id ? { ...c, value: e.target.value } : c,
                            ),
                          }))
                        }
                        placeholder="Expected value"
                        className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] sm:col-span-4"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveLocal((w) => ({
                            ...w,
                            conditions: w.conditions.filter((c) => c.id !== cond.id),
                          }))
                        }
                        className="flex justify-center rounded p-1 text-rose-400 hover:bg-rose-500/15 sm:col-span-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* NODE 3: ACTIONS */}
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-400">
                    <Play className="h-4 w-4" />
                    3. {t.workflows.actions}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveLocal((w) => ({
                        ...w,
                        actions: [
                          ...w.actions,
                          {
                            id: `a_${Date.now().toString(36)}`,
                            type: "send_notification",
                            label: "Notify Team",
                            config: { message: "Event received for {{order.customerName}}" },
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs text-[var(--color-text-primary)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t.workflows.addAction}
                  </button>
                </div>

                <div className="space-y-3">
                  {active.actions.map((act) => (
                    <div
                      key={act.id}
                      className="space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-3"
                    >
                      <div className="grid items-center gap-2 sm:grid-cols-12">
                        <select
                          value={act.type}
                          onChange={(e) =>
                            updateActiveLocal((w) => ({
                              ...w,
                              actions: w.actions.map((a) =>
                                a.id === act.id ? { ...a, type: e.target.value as StudioWorkflowActionType } : a,
                              ),
                            }))
                          }
                          className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 font-mono text-xs text-[var(--color-text-primary)] sm:col-span-4"
                        >
                          {ACTION_TYPES.map((at) => (
                            <option key={at} value={at}>
                              {at}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={act.label}
                          onChange={(e) =>
                            updateActiveLocal((w) => ({
                              ...w,
                              actions: w.actions.map((a) =>
                                a.id === act.id ? { ...a, label: e.target.value } : a,
                              ),
                            }))
                          }
                          placeholder="Step label"
                          className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] sm:col-span-7"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveLocal((w) => ({
                              ...w,
                              actions: w.actions.filter((a) => a.id !== act.id),
                            }))
                          }
                          className="flex justify-center rounded p-1 text-rose-400 hover:bg-rose-500/15 sm:col-span-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {act.type === "webhook_dispatch" ? (
                        <input
                          type="url"
                          dir="ltr"
                          value={String(act.config.url || "")}
                          onChange={(e) =>
                            updateActiveLocal((w) => ({
                              ...w,
                              actions: w.actions.map((a) =>
                                a.id === act.id ? { ...a, config: { ...a.config, url: e.target.value } } : a,
                              ),
                            }))
                          }
                          placeholder="https://hooks.example.com/matager (HTTPS only)"
                          className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--color-text-primary)]"
                        />
                      ) : act.type === "create_record" ? (
                        <select
                          value={String(act.config.schemaSlug || "")}
                          onChange={(e) =>
                            updateActiveLocal((w) => ({
                              ...w,
                              actions: w.actions.map((a) =>
                                a.id === act.id ? { ...a, config: { ...a.config, schemaSlug: e.target.value } } : a,
                              ),
                            }))
                          }
                          className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                        >
                          <option value="">-- Target Custom Schema --</option>
                          {schemas.map((s) => (
                            <option key={s.id} value={s.slug}>
                              {isAr ? s.nameAr : s.nameEn} ({s.slug})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={String(act.config.message || act.config.tag || "")}
                          onChange={(e) =>
                            updateActiveLocal((w) => ({
                              ...w,
                              actions: w.actions.map((a) =>
                                a.id === act.id ? { ...a, config: { ...a.config, message: e.target.value } } : a,
                              ),
                            }))
                          }
                          placeholder="Template message (supports {{order.customerName}})"
                          className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Simulator & Execution Trace */}
            <div className="grid gap-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 md:grid-cols-2">
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-primary)]">
                  <Terminal className="h-4 w-4 text-[var(--color-accent)]" />
                  {t.workflows.testPayload}
                </div>
                <textarea
                  rows={6}
                  dir="ltr"
                  value={testPayloadText}
                  onChange={(e) => setTestPayloadText(e.target.value)}
                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-2.5 font-mono text-[11px] text-[var(--color-text-primary)]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => handleExecute(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
                  >
                    <Play className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                    {t.workflows.testSimulate}
                  </button>
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => handleExecute(false)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    {t.workflows.runLive}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[var(--color-text-primary)]">
                  {t.workflows.executionLogs}
                </div>
                <div className="max-h-52 space-y-2 overflow-y-auto">
                  {(lastRun ? [lastRun, ...recentRuns.filter((r) => r.id !== lastRun.id)] : recentRuns)
                    .slice(0, 8)
                    .map((run) => (
                      <div
                        key={run.id}
                        className="rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-2.5 text-[11px]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-text-primary)]">
                            {run.status === "SUCCESS" ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 text-amber-400" />
                            )}
                            {run.workflowNameEn}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--color-text-secondary)]">
                            {run.status} · {run.durationMs}ms {run.dryRun ? "(DRY)" : "(LIVE)"}
                          </span>
                        </div>
                        {run.stepResults.length > 0 && (
                          <div className="mt-1 space-y-0.5 text-[10px] text-[var(--color-text-secondary)]">
                            {run.stepResults.map((s) => (
                              <div key={s.actionId} className="truncate">
                                → {s.label}: <span className="font-mono">{s.status}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
