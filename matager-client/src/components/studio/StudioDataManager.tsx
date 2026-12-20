"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Copy,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  LayoutGrid,
  Plus,
  Save,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import {
  studioApi,
  type StudioFieldType,
  type StudioImportReport,
  type StudioRecord,
  type StudioSchema,
  type StudioSchemaField,
  type StudioSchemaImpactReport,
} from "@/lib/studio-api";
import type { StudioDict, StudioLocale } from "@/lib/studio-i18n";

interface StudioDataManagerProps {
  storeId: string;
  schemas: StudioSchema[];
  canManageSchemas?: boolean;
  locale: StudioLocale;
  t: StudioDict;
  onSchemasChange: (schemas: StudioSchema[]) => void;
  onNotify: (msg: string, tone?: "ok" | "err") => void;
}

const FIELD_TYPES: StudioFieldType[] = [
  "text",
  "richtext",
  "number",
  "decimal",
  "currency",
  "boolean",
  "date",
  "datetime",
  "email",
  "phone",
  "url",
  "select",
  "multiselect",
  "color",
  "image_url",
  "file_url",
  "relation",
  "json",
];

const STARTER_SCHEMAS: Array<{
  slug: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  isPublicRead: boolean;
  fields: StudioSchemaField[];
}> = [
  {
    slug: "store_branches",
    nameEn: "Store Branches",
    nameAr: "فروع المتجر",
    descriptionEn: "Physical retail locations, hours, and WhatsApp contacts",
    descriptionAr: "فروع المتجر وساعات العمل وأرقام التواصل",
    isPublicRead: true,
    fields: [
      { key: "name", labelEn: "Branch Name", labelAr: "اسم الفرع", type: "text", required: true, showInTable: true },
      { key: "city", labelEn: "City", labelAr: "المدينة", type: "select", options: ["Cairo", "Giza", "Alexandria", "Riyadh", "Dubai"], required: true, showInTable: true },
      { key: "phone", labelEn: "Phone", labelAr: "الهاتف", type: "phone", showInTable: true },
      { key: "hours", labelEn: "Working Hours", labelAr: "ساعات العمل", type: "text", showInTable: true },
    ],
  },
  {
    slug: "brands",
    nameEn: "Brands & Manufacturers",
    nameAr: "العلامات التجارية والمصنعون",
    descriptionEn: "Brand profiles linked to products with logos and origins",
    descriptionAr: "ملفات العلامات التجارية المرتبطة بالمنتجات",
    isPublicRead: true,
    fields: [
      { key: "name", labelEn: "Brand Name", labelAr: "اسم العلامة", type: "text", required: true, unique: true, showInTable: true },
      { key: "country", labelEn: "Country", labelAr: "البلد", type: "text", showInTable: true },
      { key: "logo", labelEn: "Logo Image", labelAr: "الشعار", type: "image_url", showInTable: false },
      { key: "website", labelEn: "Website", labelAr: "الموقع", type: "url", showInTable: true },
    ],
  },
  {
    slug: "store_faqs",
    nameEn: "FAQ Knowledge Base",
    nameAr: "الأسئلة الشائعة",
    descriptionEn: "Bilingual customer questions bound directly to storefront pages",
    descriptionAr: "الأسئلة الشائعة المرتبطة بصفحات المتجر",
    isPublicRead: true,
    fields: [
      { key: "question", labelEn: "Question", labelAr: "السؤال", type: "text", required: true, showInTable: true },
      { key: "answer", labelEn: "Answer", labelAr: "الإجابة", type: "richtext", required: true, showInTable: true },
      { key: "topic", labelEn: "Topic", labelAr: "التصنيف", type: "select", options: ["Shipping", "Returns", "Payments", "Warranty"], showInTable: true },
    ],
  },
  {
    slug: "vip_tiers",
    nameEn: "VIP Loyalty Tiers",
    nameAr: "فئات الولاء VIP",
    descriptionEn: "Structured VIP tiers & discount perks synced with workflows",
    descriptionAr: "شرائح الولاء والمزايا المرتبطة بالأتمتة",
    isPublicRead: false,
    fields: [
      { key: "tier_name", labelEn: "Tier Name", labelAr: "اسم الفئة", type: "text", required: true, unique: true, showInTable: true },
      { key: "min_spend", labelEn: "Min Spend (EGP)", labelAr: "الحد الأدنى للإنفاق", type: "currency", required: true, showInTable: true },
      { key: "perk_percent", labelEn: "Discount %", labelAr: "نسبة الخصم %", type: "number", required: true, min: 0, max: 100, showInTable: true },
    ],
  },
];

function parseCsvText(csv: string): Array<Record<string, string>> {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
  return lines.slice(1).map((line) => {
    const vals = line.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = vals[i] ?? "";
    });
    return obj;
  });
}

export const StudioDataManager: React.FC<StudioDataManagerProps> = ({
  storeId,
  schemas,
  canManageSchemas = true,
  locale,
  t,
  onSchemasChange,
  onNotify,
}) => {
  const isAr = locale === "ar";
  const [selectedSchemaId, setSelectedSchemaId] = useState<string>(schemas[0]?.id || "");
  const [subTab, setSubTab] = useState<"records" | "structure">("records");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [records, setRecords] = useState<StudioRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [page, setPage] = useState(1);
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Modals
  const [showCreateSchema, setShowCreateSchema] = useState(false);
  const [newSchemaSlug, setNewSchemaSlug] = useState("");
  const [newSchemaNameEn, setNewSchemaNameEn] = useState("");
  const [newSchemaNameAr, setNewSchemaNameAr] = useState("");
  const [newSchemaPublic, setNewSchemaPublic] = useState(true);

  const [recordModal, setRecordModal] = useState<{ open: boolean; editing: StudioRecord | null }>({
    open: false,
    editing: null,
  });
  const [recordStatus, setRecordStatus] = useState<StudioRecord["status"]>("ACTIVE");
  const [recordData, setRecordData] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Schema impact analysis modal
  const [impactModal, setImpactModal] = useState<StudioSchemaImpactReport | null>(null);

  // CSV Import modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [importReport, setImportReport] = useState<StudioImportReport | null>(null);

  const activeSchema = schemas.find((s) => s.id === selectedSchemaId) || schemas[0] || null;
  const [editableFields, setEditableFields] = useState<StudioSchemaField[]>(activeSchema?.fields || []);

  useEffect(() => {
    if (activeSchema) {
      setEditableFields(activeSchema.fields);
      setSelectedRecordIds([]);
      setPage(1);
    }
  }, [activeSchema?.id]);

  const reloadRecords = () => {
    if (!activeSchema) {
      setRecords([]);
      setTotalRecords(0);
      return;
    }
    setLoadingRecords(true);
    studioApi
      .listRecords(storeId, activeSchema.id, { search, status: statusFilter, page, pageSize: 25 })
      .then((res) => {
        setRecords(res.records);
        setTotalRecords(res.total);
      })
      .catch((err) => {
        onNotify(err instanceof Error ? err.message : "Failed to load records", "err");
      })
      .finally(() => setLoadingRecords(false));
  };

  useEffect(() => {
    reloadRecords();
  }, [storeId, activeSchema?.id, search, statusFilter, page]);

  const applyStarterTemplate = async (tpl: (typeof STARTER_SCHEMAS)[number]) => {
    try {
      const created = await studioApi.createSchema(storeId, tpl);
      onSchemasChange([created, ...schemas]);
      setSelectedSchemaId(created.id);
      setSubTab("records");
      onNotify(t.data.schemaCreated, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not create template schema", "err");
    }
  };

  const handleCreateSchema = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchemaSlug.trim() || !newSchemaNameEn.trim()) return;
    try {
      const created = await studioApi.createSchema(storeId, {
        slug: newSchemaSlug.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_"),
        nameEn: newSchemaNameEn.trim(),
        nameAr: newSchemaNameAr.trim() || newSchemaNameEn.trim(),
        isPublicRead: newSchemaPublic,
        fields: [
          {
            key: "title",
            labelEn: "Title",
            labelAr: "العنوان",
            type: "text",
            required: true,
            showInTable: true,
          },
        ],
      });
      onSchemasChange([created, ...schemas]);
      setSelectedSchemaId(created.id);
      setSubTab("structure");
      setShowCreateSchema(false);
      setNewSchemaSlug("");
      setNewSchemaNameEn("");
      setNewSchemaNameAr("");
      onNotify(t.data.schemaCreated, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to create schema", "err");
    }
  };

  const commitSchemaSave = async () => {
    if (!activeSchema) return;
    setSaving(true);
    try {
      const updated = await studioApi.updateSchema(storeId, activeSchema.id, {
        fields: editableFields,
        isPublicRead: activeSchema.isPublicRead,
      });
      onSchemasChange(schemas.map((s) => (s.id === updated.id ? { ...updated, recordCount: s.recordCount } : s)));
      setImpactModal(null);
      onNotify(t.data.schemaSaved, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save schema", "err");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSchemaWithImpactCheck = async () => {
    if (!activeSchema) return;
    setSaving(true);
    try {
      const impact = await studioApi.analyzeSchemaImpact(storeId, activeSchema.id, editableFields);
      if (impact.isDestructive) {
        setImpactModal(impact);
        setSaving(false);
        return;
      }
      await commitSchemaSave();
    } catch (err) {
      setSaving(false);
      onNotify(err instanceof Error ? err.message : "Impact check failed", "err");
    }
  };

  const handleDeleteSchema = async (schemaId: string) => {
    try {
      await studioApi.deleteSchema(storeId, schemaId);
      const remaining = schemas.filter((s) => s.id !== schemaId);
      onSchemasChange(remaining);
      if (selectedSchemaId === schemaId) setSelectedSchemaId(remaining[0]?.id || "");
      onNotify(t.data.schemaDeleted, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to delete schema", "err");
    }
  };

  const openRecordModal = (editing: StudioRecord | null) => {
    setRecordModal({ open: true, editing });
    setRecordStatus(editing?.status || "ACTIVE");
    setRecordData(editing ? { ...editing.data } : {});
  };

  const handleDuplicateRecord = async (rec: StudioRecord) => {
    if (!activeSchema) return;
    try {
      const created = await studioApi.createRecord(storeId, activeSchema.id, {
        status: "DRAFT",
        data: { ...rec.data },
      });
      setRecords((prev) => [created, ...prev]);
      setTotalRecords((n) => n + 1);
      onNotify(isAr ? "تم نسخ السجل كمسودة" : "Record duplicated as draft.", "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Duplicate failed (check unique fields)", "err");
    }
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSchema) return;
    setSaving(true);
    try {
      if (recordModal.editing) {
        const updated = await studioApi.updateRecord(storeId, activeSchema.id, recordModal.editing.id, {
          status: recordStatus,
          data: recordData,
        });
        setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      } else {
        const created = await studioApi.createRecord(storeId, activeSchema.id, {
          status: recordStatus,
          data: recordData,
        });
        setRecords((prev) => [created, ...prev]);
        setTotalRecords((n) => n + 1);
        onSchemasChange(
          schemas.map((s) =>
            s.id === activeSchema.id ? { ...s, recordCount: (s.recordCount || 0) + 1 } : s,
          ),
        );
      }
      setRecordModal({ open: false, editing: null });
      onNotify(t.data.recordSaved, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Record validation failed", "err");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!activeSchema) return;
    try {
      await studioApi.deleteRecord(storeId, activeSchema.id, recordId);
      setRecords((prev) => prev.filter((r) => r.id !== recordId));
      setTotalRecords((n) => Math.max(0, n - 1));
      setSelectedRecordIds((ids) => ids.filter((id) => id !== recordId));
      onNotify(t.data.recordDeleted, "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to delete record", "err");
    }
  };

  const handleBulkAction = async (action: "delete" | "set_status", status?: StudioRecord["status"]) => {
    if (!activeSchema || selectedRecordIds.length === 0) return;
    try {
      const res = await studioApi.bulkRecords(storeId, activeSchema.id, {
        action,
        recordIds: selectedRecordIds,
        status,
      });
      setSelectedRecordIds([]);
      reloadRecords();
      onNotify(
        isAr
          ? `تم تنفيذ الإجراء على ${res.affectedCount} سجل`
          : `Bulk action completed on ${res.affectedCount} record(s).`,
        "ok",
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Bulk operation failed", "err");
    }
  };

  const handleRunCsvImport = async (dryRun: boolean) => {
    if (!activeSchema) return;
    const rows = parseCsvText(csvText);
    if (rows.length === 0) {
      onNotify(isAr ? "يرجى إدخال بيانات CSV صالحة بصف عناوين" : "Provide valid CSV with header row.", "err");
      return;
    }
    setSaving(true);
    try {
      const report = await studioApi.importRecords(storeId, activeSchema.id, { dryRun, rows });
      setImportReport(report);
      if (!dryRun && report.createdCount > 0) {
        reloadRecords();
        onNotify(
          isAr ? `تم استيراد ${report.createdCount} سجل بنجاح` : `Imported ${report.createdCount} record(s).`,
          "ok",
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Import failed", "err");
    } finally {
      setSaving(false);
    }
  };

  const exportRecordsCsv = () => {
    if (!activeSchema) return;
    const headers = activeSchema.fields.map((f) => f.key);
    const lines = [
      headers.join(","),
      ...records.map((r) =>
        headers.map((k) => `"${String(r.data[k] ?? "").replace(/"/g, '""')}"`).join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeSchema.slug}-records.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportRecordsJson = () => {
    if (!activeSchema) return;
    const blob = new Blob([JSON.stringify(records, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeSchema.slug}-records.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadRecordAsset = async (fieldKey: string, file: File) => {
    setUploadingField(fieldKey);
    try {
      const res = await studioApi.uploadMedia(storeId, file);
      setRecordData((d) => ({ ...d, [fieldKey]: res.publicUrl }));
      onNotify(isAr ? "تم رفع الملف بنجاح" : "Media uploaded.", "ok");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Upload failed", "err");
    } finally {
      setUploadingField(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* LEFT: Schemas & Starter Templates */}
      <aside className="space-y-4 lg:col-span-3">
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
              {t.data.schemasList}
            </span>
            {canManageSchemas && (
              <button
                type="button"
                onClick={() => setShowCreateSchema(true)}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--color-accent)] px-2.5 py-1 text-[11px] font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.data.newSchema}
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {schemas.map((s) => (
              <div
                key={s.id}
                onClick={() => setSelectedSchemaId(s.id)}
                className={`group flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                  activeSchema?.id === s.id
                    ? "border-[var(--color-accent)] bg-[var(--color-accent)]/12 text-[var(--color-text-primary)]"
                    : "border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold">{isAr ? s.nameAr : s.nameEn}</div>
                  <div className="truncate font-mono text-[10px] opacity-65" dir="ltr">
                    {s.slug} · {s.recordCount ?? 0}
                  </div>
                </div>
                {canManageSchemas && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSchema(s.id);
                    }}
                    className="hidden rounded p-1 text-rose-400 hover:bg-rose-500/15 group-hover:inline-flex"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Starter Templates */}
        {canManageSchemas && (
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent)]" />
              {t.data.starterTemplates}
            </div>
            <div className="space-y-2">
              {STARTER_SCHEMAS.map((tpl) => (
                <button
                  key={tpl.slug}
                  type="button"
                  disabled={schemas.some((s) => s.slug === tpl.slug)}
                  onClick={() => applyStarterTemplate(tpl)}
                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-2.5 text-start transition-colors hover:border-[var(--color-accent)] disabled:opacity-40"
                >
                  <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                    {isAr ? tpl.nameAr : tpl.nameEn}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                    {isAr ? tpl.descriptionAr : tpl.descriptionEn}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* RIGHT: Active Schema Workspace */}
      <div className="lg:col-span-9">
        {!activeSchema ? (
          <div className="flex h-96 flex-col items-center justify-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
            <Database className="h-10 w-10 text-[var(--color-text-secondary)] opacity-50" />
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">
              {t.data.emptySchemasTitle}
            </h3>
            <p className="max-w-md text-xs text-[var(--color-text-secondary)]">
              {t.data.emptySchemasDesc}
            </p>
            {canManageSchemas && (
              <button
                type="button"
                onClick={() => setShowCreateSchema(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.data.newSchema}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
            {/* Schema Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                    {isAr ? activeSchema.nameAr : activeSchema.nameEn}
                  </h2>
                  <span className="rounded bg-[var(--color-canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--color-text-secondary)]" dir="ltr">
                    {activeSchema.slug} · v{activeSchema.version || 1}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                  {isAr ? activeSchema.descriptionAr : activeSchema.descriptionEn}
                </p>
              </div>
              <div className="flex rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSubTab("records")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${
                    subTab === "records"
                      ? "bg-[var(--color-accent)] text-white"
                      : "text-[var(--color-text-secondary)]"
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  {t.data.recordsTab} ({totalRecords})
                </button>
                {canManageSchemas && (
                  <button
                    type="button"
                    onClick={() => setSubTab("structure")}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${
                      subTab === "structure"
                        ? "bg-[var(--color-accent)] text-white"
                        : "text-[var(--color-text-secondary)]"
                    }`}
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    {t.data.structureTab} ({editableFields.length})
                  </button>
                )}
              </div>
            </div>

            {subTab === "records" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute start-2.5 top-2 h-3.5 w-3.5 text-[var(--color-text-secondary)]" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t.search}
                        className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] py-1.5 pe-3 ps-8 text-xs text-[var(--color-text-primary)]"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                    >
                      <option value="ALL">All Status</option>
                      <option value="ACTIVE">Active</option>
                      <option value="DRAFT">Draft</option>
                      <option value="ARCHIVED">Archived</option>
                    </select>
                    <div className="flex rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] p-0.5">
                      <button
                        type="button"
                        onClick={() => setViewMode("table")}
                        className={`rounded p-1 ${viewMode === "table" ? "bg-[var(--color-accent)] text-white" : "text-[var(--color-text-secondary)]"}`}
                        title="Table view"
                      >
                        <Table2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("grid")}
                        className={`rounded p-1 ${viewMode === "grid" ? "bg-[var(--color-accent)] text-white" : "text-[var(--color-text-secondary)]"}`}
                        title="Grid view"
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setImportReport(null);
                        setShowImportModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      {isAr ? "استيراد CSV" : "Import CSV"}
                    </button>
                    <button
                      type="button"
                      onClick={exportRecordsCsv}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={exportRecordsJson}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => openRecordModal(null)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t.data.newRecord}
                    </button>
                  </div>
                </div>

                {/* Bulk Selection Action Bar */}
                {selectedRecordIds.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-accent)]/40 bg-[var(--color-accent)]/10 px-3.5 py-2 text-xs">
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      {selectedRecordIds.length} {isAr ? "سجل محدد" : "selected"}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleBulkAction("set_status", "ACTIVE")}
                        className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-medium"
                      >
                        Set Active
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkAction("set_status", "ARCHIVED")}
                        className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-medium"
                      >
                        Archive
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkAction("delete")}
                        className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        {isAr ? "حذف المحدد" : "Delete Selected"}
                      </button>
                    </div>
                  </div>
                )}

                {loadingRecords ? (
                  <div className="space-y-2 py-6">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-10 animate-pulse rounded-md bg-[var(--color-canvas)]" />
                    ))}
                  </div>
                ) : records.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--color-border)] py-12 text-center">
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {t.data.emptyRecordsTitle}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {t.data.emptyRecordsDesc}
                    </p>
                  </div>
                ) : viewMode === "grid" ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {records.map((rec) => (
                      <div
                        key={rec.id}
                        className="space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                            {rec.status}
                          </span>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => openRecordModal(rec)} className="rounded p-1 hover:bg-[var(--color-surface-hover)]">
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => handleDuplicateRecord(rec)} className="rounded p-1 hover:bg-[var(--color-surface-hover)]">
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => handleDeleteRecord(rec.id)} className="rounded p-1 text-rose-400 hover:bg-rose-500/15">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        {activeSchema.fields.slice(0, 4).map((f) => (
                          <div key={f.key} className="truncate">
                            <span className="text-[var(--color-text-secondary)]">{isAr ? f.labelAr : f.labelEn}: </span>
                            <span className="font-medium text-[var(--color-text-primary)]">
                              {String(rec.data[f.key] ?? "—")}
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
                    <table className="w-full text-start text-xs">
                      <thead className="border-b border-[var(--color-border)] bg-[var(--color-canvas)] text-[11px] text-[var(--color-text-secondary)]">
                        <tr>
                          <th className="w-8 px-3 py-2.5">
                            <input
                              type="checkbox"
                              checked={records.length > 0 && selectedRecordIds.length === records.length}
                              onChange={(e) =>
                                setSelectedRecordIds(e.target.checked ? records.map((r) => r.id) : [])
                              }
                            />
                          </th>
                          {activeSchema.fields.slice(0, 5).map((f) => (
                            <th key={f.key} className="px-3 py-2.5 text-start font-semibold">
                              {isAr ? f.labelAr : f.labelEn}
                            </th>
                          ))}
                          <th className="px-3 py-2.5 text-start font-semibold">Status</th>
                          <th className="px-3 py-2.5 text-end font-semibold">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {records.map((rec) => (
                          <tr key={rec.id} className="hover:bg-[var(--color-surface-hover)]/40">
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                checked={selectedRecordIds.includes(rec.id)}
                                onChange={(e) =>
                                  setSelectedRecordIds((ids) =>
                                    e.target.checked ? [...ids, rec.id] : ids.filter((id) => id !== rec.id),
                                  )
                                }
                              />
                            </td>
                            {activeSchema.fields.slice(0, 5).map((f) => (
                              <td key={f.key} className="max-w-[200px] truncate px-3 py-2.5 text-[var(--color-text-primary)]">
                                {Array.isArray(rec.data[f.key])
                                  ? (rec.data[f.key] as unknown[]).join(", ")
                                  : String(rec.data[f.key] ?? "—")}
                              </td>
                            ))}
                            <td className="px-3 py-2.5">
                              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                                {rec.status}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-end">
                              <button
                                type="button"
                                onClick={() => openRecordModal(rec)}
                                className="me-1 rounded p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                                title="Edit"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateRecord(rec)}
                                className="me-1 rounded p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                                title="Duplicate"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRecord(rec.id)}
                                className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                                title="Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              /* Schema Structure Designer with Impact Analysis */
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text-primary)]">
                    <input
                      type="checkbox"
                      checked={activeSchema.isPublicRead}
                      onChange={(e) =>
                        onSchemasChange(
                          schemas.map((s) =>
                            s.id === activeSchema.id ? { ...s, isPublicRead: e.target.checked } : s,
                          ),
                        )
                      }
                      className="accent-[var(--color-accent)]"
                    />
                    {t.data.publicRead}
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditableFields((prev) => [
                          ...prev,
                          {
                            key: `field_${prev.length + 1}`,
                            labelEn: `Field ${prev.length + 1}`,
                            labelAr: `حقل ${prev.length + 1}`,
                            type: "text",
                            showInTable: true,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t.data.addField}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveSchemaWithImpactCheck}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {t.data.saveSchema}
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {editableFields.map((field, idx) => (
                    <div
                      key={idx}
                      className="grid items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 sm:grid-cols-12"
                    >
                      <input
                        type="text"
                        value={field.key}
                        dir="ltr"
                        onChange={(e) =>
                          setEditableFields((prev) =>
                            prev.map((f, i) => (i === idx ? { ...f, key: e.target.value } : f)),
                          )
                        }
                        placeholder={t.data.fieldKey}
                        className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 font-mono text-xs text-[var(--color-text-primary)] sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={field.labelEn}
                        onChange={(e) =>
                          setEditableFields((prev) =>
                            prev.map((f, i) => (i === idx ? { ...f, labelEn: e.target.value } : f)),
                          )
                        }
                        placeholder="Label EN"
                        className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-xs text-[var(--color-text-primary)] sm:col-span-3"
                      />
                      <input
                        type="text"
                        value={field.labelAr}
                        dir="rtl"
                        onChange={(e) =>
                          setEditableFields((prev) =>
                            prev.map((f, i) => (i === idx ? { ...f, labelAr: e.target.value } : f)),
                          )
                        }
                        placeholder="الاسم بالعربية"
                        className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-xs text-[var(--color-text-primary)] sm:col-span-2"
                      />
                      <select
                        value={field.type}
                        onChange={(e) =>
                          setEditableFields((prev) =>
                            prev.map((f, i) =>
                              i === idx
                                ? {
                                    ...f,
                                    type: e.target.value as StudioFieldType,
                                    options:
                                      e.target.value === "select" || e.target.value === "multiselect"
                                        ? f.options || ["Option 1", "Option 2"]
                                        : f.options,
                                  }
                                : f,
                            ),
                          )
                        }
                        className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-xs text-[var(--color-text-primary)] sm:col-span-2"
                      >
                        {FIELD_TYPES.map((ft) => (
                          <option key={ft} value={ft}>
                            {ft}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2 text-[11px] text-[var(--color-text-secondary)] sm:col-span-2">
                        <label className="inline-flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(field.required)}
                            onChange={(e) =>
                              setEditableFields((prev) =>
                                prev.map((f, i) => (i === idx ? { ...f, required: e.target.checked } : f)),
                              )
                            }
                          />
                          Req
                        </label>
                        <label className="inline-flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(field.unique)}
                            onChange={(e) =>
                              setEditableFields((prev) =>
                                prev.map((f, i) => (i === idx ? { ...f, unique: e.target.checked } : f)),
                              )
                            }
                          />
                          Uniq
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditableFields((prev) => prev.filter((_, i) => i !== idx))}
                        className="flex justify-center rounded p-1 text-rose-400 hover:bg-rose-500/15 sm:col-span-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>

                      {(field.type === "select" || field.type === "multiselect") && (
                        <input
                          type="text"
                          value={(field.options || []).join(", ")}
                          onChange={(e) =>
                            setEditableFields((prev) =>
                              prev.map((f, i) =>
                                i === idx
                                  ? {
                                      ...f,
                                      options: e.target.value
                                        .split(",")
                                        .map((o) => o.trim())
                                        .filter(Boolean),
                                    }
                                  : f,
                              ),
                            )
                          }
                          placeholder="Comma-separated options (e.g. Small, Medium, Large)"
                          className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-text-primary)] sm:col-span-12"
                        />
                      )}

                      {field.type === "relation" && (
                        <div className="grid grid-cols-2 gap-2 sm:col-span-12">
                          <select
                            value={field.relationTarget || "Product"}
                            onChange={(e) =>
                              setEditableFields((prev) =>
                                prev.map((f, i) => (i === idx ? { ...f, relationTarget: e.target.value } : f)),
                              )
                            }
                            className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-text-primary)]"
                          >
                            <option value="Product">Platform: Product</option>
                            <option value="Category">Platform: Category</option>
                            <option value="Order">Platform: Order</option>
                            {schemas
                              .filter((s) => s.id !== activeSchema.id)
                              .map((s) => (
                                <option key={s.id} value={s.slug}>
                                  Schema: {s.slug}
                                </option>
                              ))}
                          </select>
                          <select
                            value={field.relationCardinality || "one_to_many"}
                            onChange={(e) =>
                              setEditableFields((prev) =>
                                prev.map((f, i) =>
                                  i === idx ? { ...f, relationCardinality: e.target.value as any } : f,
                                ),
                              )
                            }
                            className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-text-primary)]"
                          >
                            <option value="one_to_one">One-to-One</option>
                            <option value="one_to_many">One-to-Many</option>
                            <option value="many_to_many">Many-to-Many</option>
                          </select>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Schema Impact Warning Modal */}
      {impactModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-amber-500/40 bg-[var(--color-surface)] p-5 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-400">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="text-sm font-bold">
                {isAr ? "تحليل تأثير تعديل النموذج" : "Schema Impact Analysis"}
              </h3>
            </div>
            <div className="space-y-2 text-xs text-[var(--color-text-secondary)]">
              <p>
                {isAr
                  ? `سيؤثر هذا التغيير على ${impactModal.totalRecords} سجل موجود:`
                  : `This schema update affects ${impactModal.totalRecords} existing record(s):`}
              </p>
              {impactModal.removedFields.map((rf) => (
                <div key={rf.key} className="rounded bg-rose-500/10 px-2.5 py-1.5 text-rose-300">
                  Removed field <strong>{rf.key}</strong> ({rf.affectedRecords} records have values)
                </div>
              ))}
              {impactModal.typeChanges.map((tc) => (
                <div key={tc.key} className="rounded bg-amber-500/10 px-2.5 py-1.5 text-amber-300">
                  Type change <strong>{tc.key}</strong>: {tc.from} → {tc.to} ({tc.affectedRecords} records)
                </div>
              ))}
              {impactModal.newlyRequired.map((nr) => (
                <div key={nr.key} className="rounded bg-amber-500/10 px-2.5 py-1.5 text-amber-300">
                  Newly required <strong>{nr.key}</strong> ({nr.missingInRecords} records currently empty)
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImpactModal(null)}
                className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={commitSchemaSave}
                className="rounded-md bg-amber-600 px-4 py-1.5 text-xs font-semibold text-white"
              >
                {isAr ? "تأكيد وحفظ التغييرات" : "Confirm & Save Schema"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal with Dry-Run Validation Report */}
      {showImportModal && activeSchema && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-xl space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                {isAr ? "استيراد سجلات CSV" : "Import CSV Records"} — {activeSchema.slug}
              </h3>
              <button type="button" onClick={() => setShowImportModal(false)}>
                <X className="h-4 w-4 text-[var(--color-text-secondary)]" />
              </button>
            </div>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              {isAr ? "الأعمدة المدعومة:" : "Expected CSV headers:"}{" "}
              <code className="rounded bg-[var(--color-canvas)] px-1.5 py-0.5 font-mono" dir="ltr">
                {activeSchema.fields.map((f) => f.key).join(",")}
              </code>
            </p>
            <textarea
              rows={6}
              dir="ltr"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={`${activeSchema.fields.map((f) => f.key).join(",")}\nvalue1,value2`}
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-2.5 font-mono text-xs text-[var(--color-text-primary)]"
            />
            {importReport && (
              <div className="space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span>
                    Valid: <span className="text-emerald-400">{importReport.validCount}</span> / {importReport.totalRows}
                  </span>
                  <span>
                    Errors: <span className="text-rose-400">{importReport.invalidCount}</span>
                  </span>
                </div>
                {importReport.errors.length > 0 && (
                  <div className="max-h-28 space-y-1 overflow-y-auto text-[11px] text-rose-300">
                    {importReport.errors.map((e, i) => (
                      <div key={i}>
                        Row #{e.rowIndex}: {e.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleRunCsvImport(true)}
                className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)]"
              >
                {isAr ? "فحص ومعاينة (Dry Run)" : "Validate Preview"}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleRunCsvImport(false)}
                className="rounded-md bg-[var(--color-accent)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                {isAr ? "استيراد السجلات الصالحة" : "Import Valid Rows"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Schema Modal */}
      {showCreateSchema && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleCreateSchema}
            className="w-full max-w-md space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">{t.data.newSchema}</h3>
              <button type="button" onClick={() => setShowCreateSchema(false)}>
                <X className="h-4 w-4 text-[var(--color-text-secondary)]" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <input
                required
                dir="ltr"
                placeholder="slug_name (e.g. size_guides)"
                value={newSchemaSlug}
                onChange={(e) => setNewSchemaSlug(e.target.value)}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
              />
              <input
                required
                placeholder="Model Name (English)"
                value={newSchemaNameEn}
                onChange={(e) => setNewSchemaNameEn(e.target.value)}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
              />
              <input
                dir="rtl"
                placeholder="اسم النموذج (عربي)"
                value={newSchemaNameAr}
                onChange={(e) => setNewSchemaNameAr(e.target.value)}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
              />
              <label className="inline-flex items-center gap-2 text-[var(--color-text-secondary)]">
                <input
                  type="checkbox"
                  checked={newSchemaPublic}
                  onChange={(e) => setNewSchemaPublic(e.target.checked)}
                />
                {t.data.publicRead}
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateSchema(false)}
                className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs text-[var(--color-text-secondary)]"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="rounded-md bg-[var(--color-accent)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                {t.create}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Record Modal with Dynamic Media Upload */}
      {recordModal.open && activeSchema && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveRecord}
            className="max-h-[85vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                {recordModal.editing ? t.edit : t.data.newRecord} — {isAr ? activeSchema.nameAr : activeSchema.nameEn}
              </h3>
              <button type="button" onClick={() => setRecordModal({ open: false, editing: null })}>
                <X className="h-4 w-4 text-[var(--color-text-secondary)]" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-secondary)]">
                  Status
                </label>
                <select
                  value={recordStatus}
                  onChange={(e) => setRecordStatus(e.target.value as StudioRecord["status"])}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="DRAFT">DRAFT</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
              </div>

              {activeSchema.fields.map((field) => (
                <div key={field.key}>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--color-text-secondary)]">
                    {isAr ? field.labelAr : field.labelEn}{" "}
                    {field.required && <span className="text-rose-400">*</span>}
                  </label>
                  {field.type === "select" ? (
                    <select
                      required={field.required}
                      value={String(recordData[field.key] ?? "")}
                      onChange={(e) => setRecordData((d) => ({ ...d, [field.key]: e.target.value }))}
                      className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
                    >
                      <option value="">-- Select --</option>
                      {(field.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : field.type === "color" ? (
                    <input
                      type="color"
                      value={String(recordData[field.key] || "#2563eb")}
                      onChange={(e) => setRecordData((d) => ({ ...d, [field.key]: e.target.value }))}
                      className="h-9 w-16 cursor-pointer rounded border border-[var(--color-border)] bg-transparent"
                    />
                  ) : field.type === "image_url" || field.type === "file_url" ? (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        dir="ltr"
                        required={field.required}
                        value={String(recordData[field.key] ?? "")}
                        onChange={(e) => setRecordData((d) => ({ ...d, [field.key]: e.target.value }))}
                        placeholder="https://... or upload file"
                        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
                      />
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1 text-[11px] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]">
                        <Upload className="h-3 w-3" />
                        <span>{uploadingField === field.key ? "Uploading..." : isAr ? "رفع ملف" : "Upload Asset"}</span>
                        <input
                          type="file"
                          accept={field.type === "image_url" ? "image/png,image/jpeg,image/webp" : "image/*,application/pdf"}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadRecordAsset(field.key, f);
                          }}
                        />
                      </label>
                    </div>
                  ) : field.type === "boolean" ? (
                    <input
                      type="checkbox"
                      checked={Boolean(recordData[field.key])}
                      onChange={(e) => setRecordData((d) => ({ ...d, [field.key]: e.target.checked }))}
                    />
                  ) : field.type === "richtext" ? (
                    <textarea
                      required={field.required}
                      rows={3}
                      value={String(recordData[field.key] ?? "")}
                      onChange={(e) => setRecordData((d) => ({ ...d, [field.key]: e.target.value }))}
                      className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
                    />
                  ) : (
                    <input
                      required={field.required}
                      type={
                        field.type === "number" || field.type === "decimal" || field.type === "currency"
                          ? "number"
                          : field.type === "date"
                            ? "date"
                            : field.type === "datetime"
                              ? "datetime-local"
                              : field.type === "email"
                                ? "email"
                                : "text"
                      }
                      step={field.type === "decimal" || field.type === "currency" ? "0.01" : undefined}
                      value={String(recordData[field.key] ?? "")}
                      onChange={(e) => setRecordData((d) => ({ ...d, [field.key]: e.target.value }))}
                      className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 text-[var(--color-text-primary)]"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRecordModal({ open: false, editing: null })}
                className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs text-[var(--color-text-secondary)]"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-[var(--color-accent)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                {saving ? t.saving : t.create}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
