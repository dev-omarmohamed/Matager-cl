"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Copy,
  GitBranch,
  Megaphone,
  Play,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  UserPlus,
} from "lucide-react";
import { useDash } from "@/lib/useDash";
import { ecosystemApi } from "@/lib/ecosystem-api";
import { buildStudioUrl } from "@/config/routes";

type MktTab = "overview" | "campaigns" | "segments" | "automations" | "affiliates" | "consents";

export function MarketingHub({ storeId }: { storeId: string }) {
  const { tr, locale } = useDash();
  const isAr = locale === "ar";

  const [tab, setTab] = useState<MktTab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [segments, setSegments] = useState<any[]>([]);
  const [automations, setAutomations] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [programs, setPrograms] = useState<any[]>([]);
  const [affiliates, setAffiliates] = useState<any[]>([]);
  const [affiliateEvents, setAffiliateEvents] = useState<any[]>([]);
  const [consents, setConsents] = useState<any[]>([]);

  // Quick Create States
  const [cmpForm, setCmpForm] = useState({
    nameEn: "",
    nameAr: "",
    type: "FLASH_SALE",
    channels: ["EMAIL"],
    segmentId: "",
    promoCode: "",
    subjectEn: "",
    bodyEn: "",
    budgetEgp: 0,
  });

  const [segForm, setSegForm] = useState({
    nameEn: "",
    nameAr: "",
    field: "totalSpent",
    operator: "gte",
    value: "500",
  });

  const [autoForm, setAutoForm] = useState({
    nameEn: "Abandoned Cart Recovery",
    nameAr: "استرجاع السلة المتروكة",
    trigger: "cart.abandoned",
    minCartValue: "300",
    delayMinutes: "30",
    emailSubject: "You left items in your cart!",
    emailBody: "Complete your checkout today.",
  });

  const [progForm, setProgForm] = useState({
    nameEn: "Creators & Ambassadors",
    nameAr: "برنامج السفراء والشركاء",
    commissionType: "PERCENTAGE",
    commissionValue: "10",
  });

  const [affForm, setAffForm] = useState({
    programId: "",
    name: "",
    email: "",
  });

  const [consentEmail, setConsentEmail] = useState("");
  const [consentSuppressed, setConsentSuppressed] = useState(false);

  const loadAll = useCallback(async () => {
    if (!storeId) return;
    setLoading(true);
    setError(null);
    try {
      const [ov, cmp, seg, auto, autoRuns, progs, affs, affEvs, cons] = await Promise.all([
        ecosystemApi.getMarketingOverview(storeId),
        ecosystemApi.listCampaigns(storeId),
        ecosystemApi.listSegments(storeId),
        ecosystemApi.listAutomations(storeId),
        ecosystemApi.listAutomationRuns(storeId),
        ecosystemApi.listAffiliatePrograms(storeId),
        ecosystemApi.listAffiliates(storeId),
        ecosystemApi.listAffiliateEvents(storeId),
        ecosystemApi.listConsents(storeId),
      ]);
      setOverview(ov);
      setCampaigns(cmp);
      setSegments(seg);
      setAutomations(auto);
      setRuns(autoRuns);
      setPrograms(progs);
      setAffiliates(affs);
      setAffiliateEvents(affEvs);
      setConsents(cons);
      if (progs.length > 0 && !affForm.programId) {
        setAffForm((prev) => ({ ...prev, programId: progs[0].id }));
      }
    } catch (err: any) {
      setError(err?.message || tr("Failed to load Marketing Hub", "تعذر تحميل منصة التسويق"));
    } finally {
      setLoading(false);
    }
  }, [storeId, affForm.programId, tr]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await ecosystemApi.createCampaign(storeId, {
        ...cmpForm,
        nameAr: cmpForm.nameAr || cmpForm.nameEn,
        segmentId: cmpForm.segmentId || undefined,
        promoCode: cmpForm.promoCode || undefined,
        budgetEgp: Number(cmpForm.budgetEgp) || 0,
      });
      setCmpForm({ ...cmpForm, nameEn: "", nameAr: "", subjectEn: "", bodyEn: "" });
      setNotice(tr("Campaign created.", "تم إنشاء الحملة."));
      await loadAll();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleCreateSegment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const parsedVal = ["totalSpent", "orderCount", "avgOrderValue", "daysSinceLastOrder"].includes(segForm.field)
        ? Number(segForm.value)
        : segForm.value;
      await ecosystemApi.createSegment(storeId, {
        nameEn: segForm.nameEn,
        nameAr: segForm.nameAr || segForm.nameEn,
        mode: "DYNAMIC",
        ruleGroup: {
          logic: "AND",
          conditions: [{ field: segForm.field, operator: segForm.operator, value: parsedVal }],
        },
      });
      setSegForm({ ...segForm, nameEn: "", nameAr: "" });
      setNotice(tr("Dynamic segment created & evaluated.", "تم إنشاء الشريحة الديناميكية وحساب العملاء."));
      await loadAll();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const handleCreateAutomation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await ecosystemApi.createAutomation(storeId, {
        nameEn: autoForm.nameEn,
        nameAr: autoForm.nameAr || autoForm.nameEn,
        trigger: autoForm.trigger,
        active: true,
        nodes: [
          {
            id: "cond_1",
            kind: "condition",
            labelEn: `Cart/Order >= ${autoForm.minCartValue} EGP`,
            labelAr: `القيمة >= ${autoForm.minCartValue} ج.م`,
            field: "cartValue",
            operator: "gte",
            value: Number(autoForm.minCartValue) || 0,
          },
          {
            id: "delay_1",
            kind: "delay",
            labelEn: `Wait ${autoForm.delayMinutes} min`,
            labelAr: `انتظر ${autoForm.delayMinutes} دقيقة`,
            delayMinutes: Number(autoForm.delayMinutes) || 15,
          },
          {
            id: "act_1",
            kind: "action",
            labelEn: "Send Email",
            labelAr: "إرسال بريد إلكتروني",
            actionType: "send_email",
            subjectEn: autoForm.emailSubject,
            messageEn: autoForm.emailBody,
          },
        ],
      });
      setNotice(tr("Marketing automation workflow activated.", "تم تفعيل مسار الأتمتة التسويقية."));
      await loadAll();
    } catch (err: any) {
      setError(err?.message);
    }
  };

  const stats = overview?.platformRecorded || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink-primary">
            {tr("Advanced Marketing Ecosystem", "منظومة التسويق المتقدمة")}
          </h2>
          <p className="text-xs text-ink-secondary">
            {tr(
              "Multi-channel campaigns, dynamic customer segmentation, visual marketing automation, affiliates, and real UTM attribution.",
              "حملات متعددة القنوات، تقسيم ديناميكي للعملاء، أتمتة تسويقية مرئية، التسويق بالعمولة، وتحليلات إسناد حقيقية.",
            )}
          </p>
        </div>
        <Link
          href={buildStudioUrl(storeId, "ui")}
          className="px-3.5 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {tr("Build Landing Page in Studio", "إنشاء صفحة هبوط في Studio")}
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: "overview", label: tr("Analytics & Attribution", "التحليلات والإسناد"), icon: BarChart3 },
          { id: "campaigns", label: tr("Campaigns", "الحملات"), icon: Megaphone },
          { id: "segments", label: tr("Customer Segments", "شرائح العملاء"), icon: Users },
          { id: "automations", label: tr("Automation Engine", "محرك الأتمتة"), icon: GitBranch },
          { id: "affiliates", label: tr("Affiliates & Referrals", "التسويق بالعمولة"), icon: UserPlus },
          { id: "consents", label: tr("Consent & Suppression", "الموافقات والإلغاء"), icon: ShieldCheck },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as MktTab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border ${
                active
                  ? "bg-brand-blue text-white border-brand-blue"
                  : "bg-surface text-ink-secondary border-line hover:text-ink-primary"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {error && <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 text-xs">{error}</div>}
      {notice && <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs">{notice}</div>}

      {/* TAB: OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: tr("Active Campaigns", "الحملات النشطة"), val: stats.activeCampaigns ?? 0, sub: `${stats.totalCampaigns ?? 0} ${tr("total", "إجمالي")}` },
              { label: tr("Messages Delivered", "الرسائل المرسلة"), val: stats.totalMessagesSent ?? 0, sub: `${stats.totalSuppressed ?? 0} ${tr("suppressed", "مستبعد")}` },
              { label: tr("Attributed Revenue (EGP)", "الإيرادات المنسوبة (ج.م)"), val: `${stats.attributedRevenueEgp ?? 0}`, sub: `${stats.attributedOrdersCount ?? 0} ${tr("orders", "طلب")}` },
              { label: tr("UTM Visits / Conv.", "زيارات UTM / التحويل"), val: `${stats.totalUtmVisits ?? 0}`, sub: `${stats.conversionRatePercent ?? 0}% CVR` },
            ].map((k) => (
              <div key={k.label} className="rounded-xl bg-surface border border-line p-4">
                <div className="text-xs text-ink-secondary">{k.label}</div>
                <div className="text-2xl font-bold tabular-nums mt-1">{k.val}</div>
                <div className="text-[11px] text-ink-secondary">{k.sub}</div>
              </div>
            ))}
          </div>
          {overview?.attributionDisclaimer && (
            <div className="p-3 rounded-lg bg-surface border border-line text-[11px] text-ink-secondary">
              {overview.attributionDisclaimer}
            </div>
          )}
        </div>
      )}

      {/* TAB: CAMPAIGNS */}
      {tab === "campaigns" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateCampaign} className="rounded-xl bg-surface border border-line p-4 space-y-3">
            <h3 className="text-sm font-bold">{tr("Create Multi-Channel Campaign", "إنشاء حملة تسويقية متعددة القنوات")}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input required placeholder={tr("Campaign Name (EN)", "اسم الحملة (إنجليزي)")} value={cmpForm.nameEn} onChange={(e) => setCmpForm({ ...cmpForm, nameEn: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
              <input placeholder={tr("Campaign Name (AR)", "اسم الحملة (عربي)")} value={cmpForm.nameAr} onChange={(e) => setCmpForm({ ...cmpForm, nameAr: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
              <select value={cmpForm.type} onChange={(e) => setCmpForm({ ...cmpForm, type: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                <option value="PRODUCT_PROMOTION">{tr("Product Promotion", "ترويج منتج")}</option>
                <option value="FLASH_SALE">{tr("Flash Sale", "عرض خاطف")}</option>
                <option value="SEASONAL">{tr("Seasonal", "موسمية")}</option>
                <option value="ABANDONED_CART">{tr("Abandoned Cart", "السلة المتروكة")}</option>
                <option value="CUSTOMER_RETENTION">{tr("Customer Retention", "الاحتفاظ بالعملاء")}</option>
                <option value="LOYALTY">{tr("Loyalty", "الولاء")}</option>
              </select>
              <select value={cmpForm.segmentId} onChange={(e) => setCmpForm({ ...cmpForm, segmentId: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                <option value="">{tr("All Store Customers", "جميع عملاء المتجر")}</option>
                {segments.map((s) => <option key={s.id} value={s.id}>{isAr ? s.nameAr : s.nameEn} ({s.estimatedCount})</option>)}
              </select>
              <input placeholder={tr("Promo Code (optional)", "كود خصم (اختياري)")} value={cmpForm.promoCode} onChange={(e) => setCmpForm({ ...cmpForm, promoCode: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
              <input placeholder={tr("Email Subject", "عنوان الرسالة")} value={cmpForm.subjectEn} onChange={(e) => setCmpForm({ ...cmpForm, subjectEn: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
            </div>
            <textarea rows={2} placeholder={tr("Campaign Message Body", "محتوى رسالة الحملة")} value={cmpForm.bodyEn} onChange={(e) => setCmpForm({ ...cmpForm, bodyEn: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> {tr("Create Campaign", "إنشاء الحملة")}
            </button>
          </form>

          <div className="space-y-2">
            {campaigns.map((c) => (
              <div key={c.id} className="rounded-xl bg-surface border border-line p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold">{isAr ? c.nameAr : c.nameEn}</h4>
                    <span className="px-2 py-0.5 rounded bg-canvas border border-line text-[10px]">{c.status}</span>
                    <span className="text-[11px] font-mono text-ink-secondary">{c.type}</span>
                  </div>
                  <div className="text-[11px] text-ink-secondary mt-1">
                    {tr("Sent", "مرسل")}: {c.metrics?.platformRecorded?.sentCount ?? 0} • {tr("Suppressed", "مستبعد")}: {c.metrics?.platformRecorded?.suppressedCount ?? 0} • UTM: {c.utmCampaign}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      const res = await ecosystemApi.launchCampaign(storeId, c.id);
                      setNotice(tr(`Launched: ${res.sentCount} sent, ${res.suppressedCount} suppressed.`, `تم الإطلاق: ${res.sentCount} مرسل، ${res.suppressedCount} مستبعد.`));
                      await loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Send className="w-3 h-3" /> {tr("Launch", "إطلاق")}
                  </button>
                  <button
                    onClick={async () => {
                      await ecosystemApi.duplicateCampaign(storeId, c.id);
                      await loadAll();
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-line bg-canvas text-xs flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> {tr("Duplicate", "نسخ")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: SEGMENTS */}
      {tab === "segments" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateSegment} className="rounded-xl bg-surface border border-line p-4 space-y-3">
            <h3 className="text-sm font-bold">{tr("Create Dynamic Customer Segment", "إنشاء شريحة عملاء ديناميكية")}</h3>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
              <input required placeholder={tr("Segment Name (EN)", "اسم الشريحة (إنجليزي)")} value={segForm.nameEn} onChange={(e) => setSegForm({ ...segForm, nameEn: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
              <select value={segForm.field} onChange={(e) => setSegForm({ ...segForm, field: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                <option value="totalSpent">{tr("Total Spent (EGP)", "إجمالي الإنفاق")}</option>
                <option value="orderCount">{tr("Order Count", "عدد الطلبات")}</option>
                <option value="avgOrderValue">{tr("Avg Order Value", "متوسط قيمة الطلب")}</option>
                <option value="daysSinceLastOrder">{tr("Days Since Last Order", "أيام منذ آخر طلب")}</option>
                <option value="city">{tr("City", "المدينة")}</option>
              </select>
              <select value={segForm.operator} onChange={(e) => setSegForm({ ...segForm, operator: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                <option value="gte">&gt;=</option>
                <option value="gt">&gt;</option>
                <option value="eq">=</option>
                <option value="lte">&lt;=</option>
                <option value="contains">{tr("Contains", "يحتوي")}</option>
              </select>
              <input required value={segForm.value} onChange={(e) => setSegForm({ ...segForm, value: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
              <button type="submit" className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold">
                {tr("Save Segment", "حفظ الشريحة")}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {segments.map((s) => (
              <div key={s.id} className="rounded-xl bg-surface border border-line p-4 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold">{isAr ? s.nameAr : s.nameEn}</h4>
                  <div className="text-xs text-ink-secondary">{s.mode} • <strong>{s.estimatedCount}</strong> {tr("matching customers", "عميل مطابق")}</div>
                </div>
                <button
                  onClick={async () => {
                    const res = await ecosystemApi.evaluateSegment(storeId, s.id);
                    setNotice(tr(`Evaluated: ${res.count} live customers match.`, `تم التحديث: ${res.count} عميل مطابق.`));
                    await loadAll();
                  }}
                  className="px-3 py-1.5 rounded-lg border border-line bg-canvas text-xs"
                >
                  {tr("Refresh Count", "تحديث العدد")}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: AUTOMATIONS */}
      {tab === "automations" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateAutomation} className="rounded-xl bg-surface border border-line p-4 space-y-3">
            <h3 className="text-sm font-bold">{tr("Visual Automation Workflow Builder", "منشئ مسارات الأتمتة التسويقية")}</h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input required value={autoForm.nameEn} onChange={(e) => setAutoForm({ ...autoForm, nameEn: e.target.value })} placeholder={tr("Workflow Name", "اسم المسار")} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
              <select value={autoForm.trigger} onChange={(e) => setAutoForm({ ...autoForm, trigger: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                <option value="cart.abandoned">{tr("Trigger: Cart Abandoned", "المشغل: سلة متروكة")}</option>
                <option value="customer.created">{tr("Trigger: New Customer", "المشغل: عميل جديد")}</option>
                <option value="order.paid">{tr("Trigger: Order Paid", "المشغل: طلب مدفوع")}</option>
                <option value="payment.failed">{tr("Trigger: Payment Failed", "المشغل: فشل الدفع")}</option>
                <option value="customer.inactive">{tr("Trigger: Inactive Customer", "المشغل: عميل غير نشط")}</option>
              </select>
              <input type="number" value={autoForm.minCartValue} onChange={(e) => setAutoForm({ ...autoForm, minCartValue: e.target.value })} placeholder={tr("Min Cart EGP", "الحد الأدنى للسلة")} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
              <input type="number" value={autoForm.delayMinutes} onChange={(e) => setAutoForm({ ...autoForm, delayMinutes: e.target.value })} placeholder={tr("Delay (mins)", "التأخير (دقائق)")} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono text-ink-secondary bg-canvas p-2.5 rounded-lg border border-line overflow-x-auto" dir="ltr">
              <span className="px-2 py-1 rounded bg-brand-blue/15 text-brand-blue">TRIGGER: {autoForm.trigger}</span>
              <span>→</span>
              <span className="px-2 py-1 rounded bg-amber-500/15 text-amber-400">IF cartValue &gt;= {autoForm.minCartValue}</span>
              <span>→</span>
              <span className="px-2 py-1 rounded bg-sky-500/15 text-sky-400">DELAY {autoForm.delayMinutes}m</span>
              <span>→</span>
              <span className="px-2 py-1 rounded bg-emerald-500/15 text-emerald-400">ACTION: send_email</span>
            </div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold">
              {tr("Create & Activate Workflow", "إنشاء وتفعيل المسار")}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              {automations.map((a) => (
                <div key={a.id} className="rounded-xl bg-surface border border-line p-4 flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold">{isAr ? a.nameAr : a.nameEn}</h4>
                    <div className="text-[11px] text-ink-secondary">{a.trigger} • {a.nodes?.length || 0} nodes • Runs: {a.stats?.totalRuns || 0}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        await ecosystemApi.testAutomation(storeId, a.id, {
                          customerEmail: "test@example.com",
                          payload: { cartValue: 1000 },
                        });
                        setNotice(tr("Test automation run executed.", "تم تنفيذ اختبار المسار."));
                        await loadAll();
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-line bg-canvas text-xs flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" /> {tr("Test", "اختبار")}
                    </button>
                    <button
                      onClick={async () => {
                        await ecosystemApi.toggleAutomation(storeId, a.id, !a.active);
                        await loadAll();
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${a.active ? "bg-emerald-600 text-white" : "bg-canvas border border-line"}`}
                    >
                      {a.active ? tr("Active", "نشط") : tr("Paused", "متوقف")}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-surface border border-line p-4 space-y-2">
              <h4 className="text-xs font-bold">{tr("Recent Automation Execution Logs", "سجل تنفيذ الأتمتة")}</h4>
              {runs.slice(0, 10).map((r) => (
                <div key={r.id} className="p-2 rounded bg-canvas border border-line text-xs flex items-center justify-between">
                  <span>{r.trigger} • {r.customerEmail || "event"}</span>
                  <span className="font-mono text-[11px]">{r.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: AFFILIATES */}
      {tab === "affiliates" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await ecosystemApi.createAffiliateProgram(storeId, {
                  ...progForm,
                  commissionValue: Number(progForm.commissionValue),
                });
                setNotice(tr("Affiliate program created.", "تم إنشاء برنامج التسويق بالعمولة."));
                await loadAll();
              }}
              className="rounded-xl bg-surface border border-line p-4 space-y-2.5"
            >
              <h3 className="text-sm font-bold">{tr("Create Affiliate Program", "إنشاء برنامج تسويق بالعمولة")}</h3>
              <input required value={progForm.nameEn} onChange={(e) => setProgForm({ ...progForm, nameEn: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
              <div className="flex gap-2">
                <select value={progForm.commissionType} onChange={(e) => setProgForm({ ...progForm, commissionType: e.target.value })} className="px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                  <option value="PERCENTAGE">%</option>
                  <option value="FIXED_EGP">EGP</option>
                </select>
                <input type="number" required value={progForm.commissionValue} onChange={(e) => setProgForm({ ...progForm, commissionValue: e.target.value })} className="flex-1 px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
                <button type="submit" className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold">
                  {tr("Create", "إنشاء")}
                </button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!affForm.programId) return;
                await ecosystemApi.inviteAffiliate(storeId, affForm);
                setAffForm({ ...affForm, name: "", email: "" });
                setNotice(tr("Affiliate invited & referral code generated.", "تمت دعوة المسوق وإنشاء كود الإحالة."));
                await loadAll();
              }}
              className="rounded-xl bg-surface border border-line p-4 space-y-2.5"
            >
              <h3 className="text-sm font-bold">{tr("Invite Affiliate Partner", "دعوة شريك بالعمولة")}</h3>
              <select required value={affForm.programId} onChange={(e) => setAffForm({ ...affForm, programId: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-xs">
                <option value="">{tr("Select Program", "اختر البرنامج")}</option>
                {programs.map((p) => <option key={p.id} value={p.id}>{isAr ? p.nameAr : p.nameEn}</option>)}
              </select>
              <div className="flex gap-2">
                <input required placeholder={tr("Partner Name", "الاسم")} value={affForm.name} onChange={(e) => setAffForm({ ...affForm, name: e.target.value })} className="flex-1 px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
                <input required type="email" placeholder="email@partner.eg" value={affForm.email} onChange={(e) => setAffForm({ ...affForm, email: e.target.value })} className="flex-1 px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
                <button type="submit" className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold">
                  {tr("Invite", "دعوة")}
                </button>
              </div>
            </form>
          </div>

          <div className="space-y-2">
            {affiliates.map((a) => (
              <div key={a.id} className="rounded-xl bg-surface border border-line p-3.5 flex flex-wrap items-center justify-between text-xs gap-2">
                <div>
                  <strong>{a.name}</strong> ({a.email}) • Code: <code className="px-1.5 py-0.5 rounded bg-canvas border border-line">{a.referralCode}</code>
                </div>
                <div className="text-ink-secondary">
                  Clicks: {a.clicksCount} • Orders: {a.ordersCount} • Rev: {a.attributedRevenueEgp} EGP • Pending Comm: {(a.pendingCommissionPiastres / 100).toFixed(2)} EGP
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: CONSENTS & SUPPRESSION */}
      {tab === "consents" && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await ecosystemApi.upsertConsent(storeId, {
                email: consentEmail,
                suppressed: consentSuppressed,
                emailOptIn: !consentSuppressed,
              });
              setConsentEmail("");
              setNotice(tr("Customer consent preference saved.", "تم حفظ تفضيل الموافقة للعميل."));
              await loadAll();
            }}
            className="rounded-xl bg-surface border border-line p-4 flex flex-wrap items-center gap-3"
          >
            <input required type="email" value={consentEmail} onChange={(e) => setConsentEmail(e.target.value)} placeholder="customer@example.com" className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-canvas border border-line text-xs" />
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={consentSuppressed} onChange={(e) => setConsentSuppressed(e.target.checked)} />
              {tr("Add to Suppression / Unsubscribe List", "إضافة لقائمة الاستبعاد وإلغاء الاشتراك")}
            </label>
            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-blue text-white text-xs font-semibold">
              {tr("Save Consent", "حفظ")}
            </button>
          </form>

          <div className="space-y-1.5">
            {consents.map((c) => (
              <div key={c.id} className="p-3 rounded-lg bg-surface border border-line text-xs flex items-center justify-between">
                <span>{c.email}</span>
                <span className={c.suppressed ? "text-red-400 font-semibold" : "text-emerald-400"}>
                  {c.suppressed ? tr("SUPPRESSED", "مستبعد") : tr("OPTED IN", "مشترك")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
