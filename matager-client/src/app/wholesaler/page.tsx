"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BadgeCheck,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  Layers,
  MessageSquare,
  Package,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  formatEgp,
  marketplaceApi,
  MarketplaceCategory,
  MarketplaceProduct,
  WholesaleMessageDto,
  WholesaleOfferDto,
  WholesaleOrderDto,
  WholesaleRfqDto,
} from "@/lib/marketplace-api";
import { WholesalerTopNav } from "@/components/wholesaler/WholesalerTopNav";
import { EmailVerificationBanner } from "@/components/auth/EmailVerificationBanner";

type SupplierTab = "overview" | "catalog" | "offers" | "rfqs" | "orders" | "verification";

function SupplierWorkspaceInner() {
  const searchParams = useSearchParams();
  const { user, wholesalerId, isLoading: authLoading } = useAuth();
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const resolvedId = searchParams.get("wholesalerId") || wholesalerId || "";
  const initialTab = (searchParams.get("tab") as SupplierTab) || "overview";

  const [tab, setTab] = useState<SupplierTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Workspace data
  const [profile, setProfile] = useState<{
    id: string;
    name: string;
    nameAr: string;
    description?: string;
    descriptionAr?: string;
    city?: string;
    governorate?: string;
    phone?: string;
    whatsapp?: string;
    minOrderValue?: number;
    paymentTerms?: string;
    crNumber?: string;
    taxNumber?: string;
    verificationStatus?: string;
    verificationLevel?: string;
    rejectionReason?: string | null;
    products: MarketplaceProduct[];
  } | null>(null);
  const [analytics, setAnalytics] = useState<{
    kpis: {
      totalWholesaleSales: number;
      supplierNetPayable: number;
      totalOrders: number;
      pendingOrders: number;
      completedOrders: number;
      averageOrderValue: number;
      activeProducts: number;
      lowStockProducts: number;
      openRfqsCount: number;
      quotationsSubmitted: number;
      quotationAcceptanceRate: number | null;
      uniqueBuyers: number;
      fulfillmentRate: number | null;
    };
    topProducts: Array<{ sku: string; name: string; qty: number; revenue: number }>;
    geographicDemand: Array<{ governorate: string; orders: number; revenue: number }>;
  } | null>(null);
  const [offers, setOffers] = useState<WholesaleOfferDto[]>([]);
  const [rfqs, setRfqs] = useState<WholesaleRfqDto[]>([]);
  const [orders, setOrders] = useState<WholesaleOrderDto[]>([]);
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);

  // New/Edit Product form
  const [prodForm, setProdForm] = useState({
    sku: "",
    name: "",
    nameAr: "",
    category: "food-beverages",
    brand: "",
    basePrice: 1000,
    msrp: 1200,
    moq: 5,
    unit: "carton",
    unitsPerPack: 12,
    stepMultiple: 1,
    stock: 100,
    imageUrl: "",
    tierMinQty: 20,
    tierPrice: 920,
  });

  // New Offer form
  const [offerForm, setOfferForm] = useState({
    title: "",
    titleAr: "",
    productId: "",
    type: "BULK_DISCOUNT",
    moq: 10,
    promoPrice: 850,
    startsAt: new Date().toISOString().slice(0, 10),
    endsAt: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
  });

  // Verification form
  const [verifForm, setVerifForm] = useState({
    crNumber: "",
    taxNumber: "",
    docUrl: "",
    docName: "Commercial Register PDF",
    notes: "",
  });

  // Quote modal state
  const [quotingRfq, setQuotingRfq] = useState<WholesaleRfqDto | null>(null);
  const [quoteUnitPrice, setQuoteUnitPrice] = useState(900);
  const [quoteShipping, setQuoteShipping] = useState(150);
  const [quoteLeadDays, setQuoteLeadDays] = useState(2);
  const [quoteNotes, setQuoteNotes] = useState("");

  // Negotiation chat modal
  const [chatRfq, setChatRfq] = useState<WholesaleRfqDto | null>(null);
  const [chatMessages, setChatMessages] = useState<WholesaleMessageDto[]>([]);
  const [chatBody, setChatBody] = useState("");

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    if (!resolvedId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ws, an, ofs, rqs, ords, cfg] = await Promise.all([
        marketplaceApi.getSupplierWorkspace(resolvedId),
        marketplaceApi.getSupplierAnalytics(resolvedId),
        marketplaceApi.listSupplierOffers(resolvedId),
        marketplaceApi.listSupplierRfqs(resolvedId),
        marketplaceApi.listSupplierOrders(resolvedId),
        marketplaceApi.getPublicConfig(),
      ]);
      setProfile(ws);
      setAnalytics(an);
      setOffers(ofs || []);
      setRfqs(rqs || []);
      setOrders(ords || []);
      setCategories(cfg.categories || []);
      setVerifForm((v) => ({
        ...v,
        crNumber: ws.crNumber || v.crNumber,
        taxNumber: ws.taxNumber || v.taxNumber,
      }));
      if (ws.products?.length && !offerForm.productId) {
        setOfferForm((f) => ({ ...f, productId: ws.products[0].id }));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load supplier workspace");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedId]);

  useEffect(() => {
    if (!authLoading && resolvedId) loadAll();
    else if (!authLoading) setLoading(false);
  }, [authLoading, resolvedId, loadAll]);

  const isAuthorized = Boolean(
    user && (user.role === "WHOLESALER" || user.role === "SUPER_ADMIN"),
  );

  if (authLoading) {
    return <div className="min-h-screen bg-slate-50 dark:bg-slate-950" />;
  }

  if (!isAuthorized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <ShieldCheck className="mx-auto h-10 w-10 text-blue-600" />
          <h1 className="mt-3 text-lg font-bold">{tr("Supplier Portal Access Required", "مطلوب صلاحية بوابة الموردين")}</h1>
          <p className="mt-1 text-xs text-slate-500">
            {tr("Please sign in with a registered Wholesaler / Supplier account.", "يرجى تسجيل الدخول بحساب مورد أو تاجر جملة مسجل.")}
          </p>
          <Link href="/" className="mt-4 inline-block rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white">
            {tr("Return Home", "العودة للرئيسية")}
          </Link>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: SupplierTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: tr("Overview & Analytics", "نظرة عامة وتحليلات"), icon: BarChart3 },
    { id: "catalog", label: tr("Wholesale Catalog", "كتالوج الجملة"), icon: Package },
    { id: "offers", label: tr("Offers & Deals", "العروض الترويجية"), icon: Sparkles },
    { id: "rfqs", label: tr("Incoming RFQs", "طلبات الأسعار (RFQs)"), icon: ClipboardList },
    { id: "orders", label: tr("Wholesale Orders", "طلبات الجملة"), icon: Truck },
    { id: "verification", label: tr("Profile & Verification", "الملف والتوثيق"), icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <WholesalerTopNav
        wholesalerName={profile?.name || user?.name || "Supplier"}
        status={profile?.verificationStatus === "APPROVED" ? "active" : "pending"}
      />
      <EmailVerificationBanner />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Top bar & Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold">{isAr ? profile?.nameAr || profile?.name : profile?.name}</h1>
              {profile?.verificationStatus === "APPROVED" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                  <BadgeCheck className="h-3.5 w-3.5" /> {tr("Verified Supplier", "مورد موثق")}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {tr("Manage your B2B catalog, quantity tiers, RFQs, and wholesale fulfillment.", "أدر كتالوج الجملة والشرائح السعرية وطلبات الأسعار وشحن طلبات التجار.")}
            </p>
          </div>
          <Link
            href="/marketplace"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900"
          >
            <Building2 className="h-4 w-4 text-blue-600" />
            {tr("View Public Marketplace", "عرض سوق الجملة")}
          </Link>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  tab === t.id
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {toast && (
          <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toast}</span>
          </div>
        )}

        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        ) : (
          <>
            {/* OVERVIEW TAB */}
            {tab === "overview" && analytics && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: tr("Gross Wholesale Sales", "إجمالي مبيعات الجملة"), val: formatEgp(analytics.kpis.totalWholesaleSales, locale) },
                    { label: tr("Net Supplier Payable", "صافي مستحقات المورد"), val: formatEgp(analytics.kpis.supplierNetPayable, locale) },
                    { label: tr("Pending Orders", "طلبات قيد التنفيذ"), val: String(analytics.kpis.pendingOrders) },
                    { label: tr("Avg. Order Value", "متوسط قيمة الطلب"), val: formatEgp(analytics.kpis.averageOrderValue, locale) },
                    { label: tr("Active SKUs", "منتجات نشطة"), val: String(analytics.kpis.activeProducts) },
                    { label: tr("Low-Stock SKUs", "منتجات منخفضة المخزون"), val: String(analytics.kpis.lowStockProducts) },
                    { label: tr("Open Eligible RFQs", "طلبات أسعار متاحة"), val: String(analytics.kpis.openRfqsCount) },
                    { label: tr("Unique B2B Buyers", "عدد المشترين"), val: String(analytics.kpis.uniqueBuyers) },
                  ].map((k, i) => (
                    <div key={i} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                      <div className="text-[11px] font-medium text-slate-500">{k.label}</div>
                      <div className="mt-1 text-xl font-extrabold">{k.val}</div>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="mb-3 text-sm font-bold">{tr("Top-Selling Wholesale SKUs", "الأصناف الأكثر مبيعاً")}</h3>
                    {analytics.topProducts.length === 0 ? (
                      <p className="text-xs text-slate-500">{tr("No order data yet.", "لا توجد بيانات مبيعات بعد.")}</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {analytics.topProducts.map((p) => (
                          <div key={p.sku} className="flex justify-between rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
                            <span className="font-semibold">{p.name} ({p.qty})</span>
                            <span className="font-bold text-blue-600">{formatEgp(p.revenue, locale)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="mb-3 text-sm font-bold">{tr("Demand by Governorate", "الطلب حسب المحافظة")}</h3>
                    {analytics.geographicDemand.length === 0 ? (
                      <p className="text-xs text-slate-500">{tr("No geographic order data yet.", "لا توجد بيانات جغرافية بعد.")}</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {analytics.geographicDemand.map((g) => (
                          <div key={g.governorate} className="flex justify-between rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
                            <span className="font-semibold">{g.governorate} ({g.orders} {tr("orders", "طلب")})</span>
                            <span className="font-bold">{formatEgp(g.revenue, locale)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* CATALOG TAB */}
            {tab === "catalog" && (
              <div className="space-y-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await marketplaceApi.upsertSupplierProduct(resolvedId, {
                      sku: prodForm.sku,
                      name: prodForm.name,
                      nameAr: prodForm.nameAr || prodForm.name,
                      category: prodForm.category,
                      brand: prodForm.brand || undefined,
                      basePrice: Number(prodForm.basePrice),
                      msrp: Number(prodForm.msrp),
                      moq: Number(prodForm.moq),
                      unit: prodForm.unit,
                      unitsPerPack: Number(prodForm.unitsPerPack),
                      stepMultiple: Number(prodForm.stepMultiple),
                      stock: Number(prodForm.stock),
                      imageUrl: prodForm.imageUrl || undefined,
                      tiers:
                        prodForm.tierMinQty > prodForm.moq && prodForm.tierPrice < prodForm.basePrice
                          ? [{ minQty: Number(prodForm.tierMinQty), price: Number(prodForm.tierPrice) }]
                          : [],
                    });
                    notify(tr("Wholesale product saved to backend catalog!", "تم حفظ منتج الجملة في الكتالوج!"));
                    await loadAll();
                  }}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <h2 className="flex items-center gap-1.5 text-sm font-bold">
                    <Plus className="h-4 w-4 text-blue-600" />
                    {tr("Add / Update Wholesale Product", "إضافة أو تحديث منتج جملة")}
                  </h2>
                  <div className="grid gap-3 text-xs sm:grid-cols-3 lg:grid-cols-4">
                    <input required placeholder="SKU" value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                    <input required placeholder={tr("Product Name (EN)", "اسم المنتج بالإنجليزية")} value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                    <input placeholder={tr("Product Name (AR)", "اسم المنتج بالعربية")} value={prodForm.nameAr} onChange={(e) => setProdForm({ ...prodForm, nameAr: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                    <select value={prodForm.category} onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950">
                      {categories.map((c) => <option key={c.id} value={c.id}>{isAr ? c.nameAr : c.name}</option>)}
                    </select>
                    <input type="number" required min={1} placeholder={tr("Base Price (EGP)", "السعر الأساسي")} value={prodForm.basePrice} onChange={(e) => setProdForm({ ...prodForm, basePrice: Number(e.target.value) })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                    <input type="number" required min={1} placeholder={tr("MOQ", "الحد الأدنى")} value={prodForm.moq} onChange={(e) => setProdForm({ ...prodForm, moq: Number(e.target.value) })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                    <select value={prodForm.unit} onChange={(e) => setProdForm({ ...prodForm, unit: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950">
                      <option value="carton">Carton / كرتونة</option>
                      <option value="box">Box / صندوق</option>
                      <option value="pack">Pack / عبوة</option>
                      <option value="piece">Piece / قطعة</option>
                      <option value="pallet">Pallet / باليتة</option>
                    </select>
                    <input type="number" min={1} placeholder={tr("Units/Pack", "قطعة/عبوة")} value={prodForm.unitsPerPack} onChange={(e) => setProdForm({ ...prodForm, unitsPerPack: Number(e.target.value) })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                    <input type="number" min={0} placeholder={tr("Stock", "المخزون")} value={prodForm.stock} onChange={(e) => setProdForm({ ...prodForm, stock: Number(e.target.value) })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                    <input type="number" min={1} placeholder={tr("Bulk Tier Min Qty", "كمية الشريحة")} value={prodForm.tierMinQty} onChange={(e) => setProdForm({ ...prodForm, tierMinQty: Number(e.target.value) })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                    <input type="number" min={1} placeholder={tr("Bulk Tier Price", "سعر الشريحة")} value={prodForm.tierPrice} onChange={(e) => setProdForm({ ...prodForm, tierPrice: Number(e.target.value) })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                    <input placeholder={tr("Image URL (optional)", "رابط الصورة")} value={prodForm.imageUrl} onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                  </div>
                  <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700">
                    {tr("Save Wholesale Product", "حفظ المنتج")}
                  </button>
                </form>

                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                      <tr>
                        <th className="p-3 text-start">SKU</th>
                        <th className="p-3 text-start">{tr("Product", "المنتج")}</th>
                        <th className="p-3 text-start">{tr("Price / Unit", "السعر")}</th>
                        <th className="p-3 text-start">{tr("MOQ & Pack", "الحد والتعبئة")}</th>
                        <th className="p-3 text-start">{tr("Tiers", "الشرائح")}</th>
                        <th className="p-3 text-start">{tr("Stock", "المخزون")}</th>
                        <th className="p-3 text-start">{tr("Status", "الحالة")}</th>
                        <th className="p-3 text-end">{tr("Actions", "إجراءات")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(profile?.products || []).map((p) => (
                        <tr key={p.id}>
                          <td className="p-3 font-mono">{p.sku}</td>
                          <td className="p-3 font-bold">{isAr ? p.nameAr || p.name : p.name}</td>
                          <td className="p-3">{formatEgp(p.basePrice, locale)} / {p.unit}</td>
                          <td className="p-3">{p.moq} ({p.unitsPerPack || 1} pcs)</td>
                          <td className="p-3">
                            <span className="inline-flex items-center gap-1"><Layers className="h-3 w-3" /> {p.tiers?.length || 0}</span>
                          </td>
                          <td className="p-3 font-bold">{p.stock}</td>
                          <td className="p-3">{p.status}</td>
                          <td className="p-3 text-end">
                            <button
                              type="button"
                              onClick={async () => {
                                await marketplaceApi.deleteSupplierProduct(resolvedId, p.id);
                                notify(tr("Product deleted", "تم حذف المنتج"));
                                await loadAll();
                              }}
                              className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* OFFERS TAB */}
            {tab === "offers" && (
              <div className="space-y-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await marketplaceApi.createSupplierOffer(resolvedId, {
                      ...offerForm,
                      moq: Number(offerForm.moq),
                      promoPrice: Number(offerForm.promoPrice),
                      startsAt: new Date(offerForm.startsAt).toISOString(),
                      endsAt: new Date(offerForm.endsAt).toISOString(),
                    });
                    notify(tr("Promotional offer published!", "تم نشر العرض الترويجي!"));
                    await loadAll();
                  }}
                  className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3"
                >
                  <input required placeholder={tr("Offer Title", "عنوان العرض")} value={offerForm.title} onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                  <select required value={offerForm.productId} onChange={(e) => setOfferForm({ ...offerForm, productId: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950">
                    <option value="">{tr("Select Product", "اختر المنتج")}</option>
                    {(profile?.products || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <input type="number" required min={1} placeholder={tr("Promo Unit Price", "سعر العرض")} value={offerForm.promoPrice} onChange={(e) => setOfferForm({ ...offerForm, promoPrice: Number(e.target.value) })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                  <input type="number" required min={1} placeholder={tr("Offer MOQ", "الحد الأدنى للعرض")} value={offerForm.moq} onChange={(e) => setOfferForm({ ...offerForm, moq: Number(e.target.value) })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                  <input type="date" value={offerForm.startsAt} onChange={(e) => setOfferForm({ ...offerForm, startsAt: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                  <input type="date" value={offerForm.endsAt} onChange={(e) => setOfferForm({ ...offerForm, endsAt: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                  <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2.5 font-bold text-white sm:col-span-3">
                    {tr("Publish Wholesale Offer", "نشر العرض")}
                  </button>
                </form>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {offers.map((o) => (
                    <div key={o.id} className="rounded-2xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex justify-between">
                        <span className="font-bold">{isAr ? o.titleAr || o.title : o.title}</span>
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">{o.status}</span>
                      </div>
                      <div className="mt-1 text-slate-500">{o.productName} • MOQ: {o.moq}</div>
                      {o.promoPrice && <div className="mt-2 text-base font-extrabold text-blue-600">{formatEgp(o.promoPrice, locale)}</div>}
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await marketplaceApi.updateSupplierOfferStatus(
                              resolvedId,
                              o.id,
                              o.status === "ACTIVE" ? "PAUSED" : "ACTIVE",
                            );
                            await loadAll();
                          }}
                          className="rounded-lg border border-slate-200 px-3 py-1 font-semibold dark:border-slate-700"
                        >
                          {o.status === "ACTIVE" ? tr("Pause", "إيقاف مؤقت") : tr("Activate", "تفعيل")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* INCOMING RFQS TAB */}
            {tab === "rfqs" && (
              <div className="space-y-4">
                {rfqs.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                    {tr("No open RFQs available right now.", "لا توجد طلبات عروض أسعار متاحة حالياً.")}
                  </div>
                ) : (
                  rfqs.map((rfq) => (
                    <div key={rfq.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <span className="font-mono text-xs font-bold text-blue-600">{rfq.rfqNumber}</span>
                          <h3 className="text-base font-bold">{rfq.title}</h3>
                          <div className="mt-1 text-xs text-slate-500">
                            {tr("Buyer:", "المشتري:")} {rfq.buyerStoreName} • {rfq.deliveryGovernorate}
                          </div>
                          <div className="mt-2 space-y-1 text-xs">
                            {rfq.items.map((item) => (
                              <div key={item.id}>
                                • <strong>{item.productName}</strong> — {item.quantity} {item.preferredUnit}
                                {item.targetUnitPrice ? ` (${tr("Target:", "المستهدف:")} ${formatEgp(item.targetUnitPrice, locale)})` : ""}
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setQuotingRfq(rfq)}
                            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                          >
                            {rfq.myQuotation ? tr("Revise Quotation", "تعديل العرض") : tr("Submit Quotation", "تقديم عرض سعر")}
                          </button>
                          {rfq.myQuotation && (
                            <button
                              type="button"
                              onClick={async () => {
                                setChatRfq(rfq);
                                const msgs = await marketplaceApi.listMessages(rfq.myQuotation!.id);
                                setChatMessages(msgs || []);
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700"
                            >
                              <MessageSquare className="h-3.5 w-3.5" /> {tr("Messages", "المحادثة")}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* ORDERS & FULFILLMENT TAB */}
            {tab === "orders" && (
              <div className="space-y-4">
                {orders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                    {tr("No incoming wholesale orders yet.", "لا توجد طلبات جملة واردة بعد.")}
                  </div>
                ) : (
                  orders.map((order) => (
                    <div key={order.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-extrabold">{order.orderNumber}</span>
                            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">{order.status}</span>
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {tr("Buyer:", "المشتري:")} <strong>{order.buyerStoreName}</strong> • {order.deliveryAddress.governorate} • {order.paymentMethod}
                          </div>
                        </div>
                        <div className="text-end">
                          <div className="text-base font-extrabold text-blue-600">{formatEgp(order.totalAmount, locale)}</div>
                          <div className="text-[11px] text-emerald-600">
                            {tr("Net Payable:", "صافي المستحق:")} {formatEgp(order.supplierPayableAmount, locale)}
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {[
                          { next: "CONFIRMED", label: tr("Confirm Order", "تأكيد الطلب") },
                          { next: "PREPARING", label: tr("Start Preparing", "بدء التجهيز") },
                          { next: "SHIPPED", label: tr("Mark Shipped", "تأكيد الشحن") },
                          { next: "DELIVERED", label: tr("Mark Delivered", "تم التسليم") },
                        ].map((act) => (
                          <button
                            key={act.next}
                            type="button"
                            onClick={async () => {
                              try {
                                await marketplaceApi.updateOrderStatus(order.id, {
                                  status: act.next,
                                  shipment: act.next === "SHIPPED" ? { carrier: "Supplier Delivery", trackingNumber: `TRK-${Date.now().toString(36)}` } : undefined,
                                });
                                notify(tr(`Order updated to ${act.next}`, `تم تحديث الطلب إلى ${act.next}`));
                                await loadAll();
                              } catch (err) {
                                notify(err instanceof Error ? err.message : "Invalid transition");
                              }
                            }}
                            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700"
                          >
                            {act.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* VERIFICATION TAB */}
            {tab === "verification" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await marketplaceApi.submitVerification(resolvedId, {
                    crNumber: verifForm.crNumber,
                    taxNumber: verifForm.taxNumber,
                    notes: verifForm.notes,
                    documents: [
                      {
                        id: `doc_${Date.now()}`,
                        type: "COMMERCIAL_REGISTER",
                        fileName: verifForm.docName,
                        fileUrl: verifForm.docUrl || "https://matager.eg/verification-submitted",
                        uploadedAt: new Date().toISOString(),
                      },
                    ],
                  });
                  notify(tr("Verification documents submitted for admin review!", "تم إرسال مستندات التوثيق لمراجعة الإدارة!"));
                  await loadAll();
                }}
                className="max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">{tr("Supplier Business Verification", "توثيق حساب المورد")}</h2>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold dark:bg-slate-800">
                    {profile?.verificationStatus || "NOT_SUBMITTED"}
                  </span>
                </div>
                {profile?.rejectionReason && (
                  <div className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{profile.rejectionReason}</div>
                )}
                <div className="grid gap-3 text-xs sm:grid-cols-2">
                  <input required placeholder={tr("Commercial Register (CR) Number", "رقم السجل التجاري")} value={verifForm.crNumber} onChange={(e) => setVerifForm({ ...verifForm, crNumber: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                  <input required placeholder={tr("Egyptian Tax Card Number", "رقم البطاقة الضريبية")} value={verifForm.taxNumber} onChange={(e) => setVerifForm({ ...verifForm, taxNumber: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
                  <input placeholder={tr("Document Link / Reference URL", "رابط المستند المرفوع")} value={verifForm.docUrl} onChange={(e) => setVerifForm({ ...verifForm, docUrl: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 sm:col-span-2 dark:border-slate-700 dark:bg-slate-950" />
                  <textarea rows={3} placeholder={tr("Additional verification notes...", "ملاحظات إضافية لإدارة التوثيق...")} value={verifForm.notes} onChange={(e) => setVerifForm({ ...verifForm, notes: e.target.value })} className="rounded-xl border border-slate-200 p-2.5 sm:col-span-2 dark:border-slate-700 dark:bg-slate-950" />
                </div>
                <button type="submit" className="rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-blue-700">
                  {tr("Submit Verification Application", "إرسال طلب التوثيق")}
                </button>
              </form>
            )}
          </>
        )}
      </main>

      {/* Submit Quotation Modal */}
      {quotingRfq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-xs dark:bg-slate-900">
            <h3 className="text-base font-bold">{tr("Submit Quotation", "تقديم عرض سعر")} — {quotingRfq.rfqNumber}</h3>
            <input type="number" min={1} placeholder={tr("Unit Price (EGP)", "سعر الوحدة")} value={quoteUnitPrice} onChange={(e) => setQuoteUnitPrice(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
            <input type="number" min={0} placeholder={tr("Shipping Fee (EGP)", "مصاريف الشحن")} value={quoteShipping} onChange={(e) => setQuoteShipping(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
            <input type="number" min={0} placeholder={tr("Lead Time (Days)", "مدة التجهيز بالأيام")} value={quoteLeadDays} onChange={(e) => setQuoteLeadDays(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
            <textarea rows={2} placeholder={tr("Commercial notes & terms...", "ملاحظات وشروط العرض...")} value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setQuotingRfq(null)} className="rounded-xl border px-4 py-2 font-semibold">{tr("Cancel", "إلغاء")}</button>
              <button
                type="button"
                onClick={async () => {
                  await marketplaceApi.submitQuotation(quotingRfq.id, {
                    wholesalerId: resolvedId,
                    items: quotingRfq.items.map((i) => ({
                      rfqItemId: i.id,
                      productName: i.productName,
                      unitPrice: quoteUnitPrice,
                      quantity: i.quantity,
                      unit: i.preferredUnit,
                    })),
                    shippingFee: quoteShipping,
                    leadTimeDays: quoteLeadDays,
                    notes: quoteNotes,
                  });
                  setQuotingRfq(null);
                  notify(tr("Quotation submitted to buyer!", "تم إرسال عرض السعر للمشتري!"));
                  await loadAll();
                }}
                className="rounded-xl bg-blue-600 px-4 py-2 font-bold text-white"
              >
                {tr("Send Quotation", "إرسال العرض")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Supplier Negotiation Chat Modal */}
      {chatRfq && chatRfq.myQuotation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl bg-white p-5 dark:bg-slate-900">
            <div className="mb-3 flex justify-between border-b pb-2 dark:border-slate-800">
              <span className="text-sm font-bold">{chatRfq.buyerStoreName} ({chatRfq.rfqNumber})</span>
              <button type="button" onClick={() => setChatRfq(null)} className="text-xs text-slate-500">{tr("Close", "إغلاق")}</button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto py-2">
              {chatMessages.map((m) => (
                <div key={m.id} className={`rounded-xl p-2.5 text-xs ${m.senderRole === "SUPPLIER" ? "ms-8 bg-blue-600 text-white" : "me-8 bg-slate-100 dark:bg-slate-800"}`}>
                  <div className="text-[10px] opacity-80">{m.senderName}</div>
                  <div>{m.body}</div>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!chatBody.trim()) return;
                await marketplaceApi.sendMessage({
                  threadType: "QUOTATION",
                  threadId: chatRfq.myQuotation!.id,
                  buyerStoreId: chatRfq.buyerStoreId,
                  wholesalerId: resolvedId,
                  body: chatBody,
                });
                setChatBody("");
                setChatMessages(await marketplaceApi.listMessages(chatRfq.myQuotation!.id));
              }}
              className="mt-3 flex gap-2 border-t pt-3 dark:border-slate-800"
            >
              <input value={chatBody} onChange={(e) => setChatBody(e.target.value)} placeholder={tr("Reply to buyer...", "الرد على المشتري...")} className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
              <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white">
                <Send className="h-3.5 w-3.5" /> {tr("Send", "إرسال")}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WholesalerPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950" />}>
      <SupplierWorkspaceInner />
    </Suspense>
  );
}
