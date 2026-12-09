"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BadgeCheck,
  CheckCircle2,
  ClipboardList,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  EgyptGovernorate,
  formatEgp,
  marketplaceApi,
  MarketplaceCategory,
  WholesaleMessageDto,
  WholesaleQuotationDto,
  WholesaleRfqDto,
} from "@/lib/marketplace-api";

function MarketplaceRfqContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeStoreId, user, isAuthenticated } = useAuth();
  const { locale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [rfqs, setRfqs] = useState<WholesaleRfqDto[]>([]);
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [governorates, setGovernorates] = useState<EgyptGovernorate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(Boolean(searchParams.get("productName") || searchParams.get("supplierId")));

  // Create RFQ form state
  const [title, setTitle] = useState(searchParams.get("productName") ? `RFQ: ${searchParams.get("productName")}` : "");
  const [category, setCategory] = useState(searchParams.get("category") || "food-beverages");
  const [deliveryGovernorate, setDeliveryGovernorate] = useState("Cairo");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [additionalRequirements, setAdditionalRequirements] = useState("");
  const [invitedSupplierId] = useState(searchParams.get("supplierId") || "");
  const [items, setItems] = useState([
    {
      productName: searchParams.get("productName") || "",
      specifications: "",
      quantity: 10,
      preferredUnit: "carton",
      targetUnitPrice: "",
    },
  ]);
  const [creating, setCreating] = useState(false);

  // Comparison & negotiation modal state
  const [activeRfqId, setActiveRfqId] = useState<string | null>(null);
  const [comparisons, setComparisons] = useState<WholesaleQuotationDto[]>([]);
  const [chatQuote, setChatQuote] = useState<WholesaleQuotationDto | null>(null);
  const [messages, setMessages] = useState<WholesaleMessageDto[]>([]);
  const [msgBody, setMsgBody] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadRfqs = async () => {
    if (!activeStoreId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await marketplaceApi.listBuyerRfqs(activeStoreId);
      setRfqs(data || []);
    } catch {
      setRfqs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    marketplaceApi
      .getPublicConfig()
      .then((c) => {
        setCategories(c.categories || []);
        setGovernorates(c.governorates || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isAuthenticated && activeStoreId) loadRfqs();
    else setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, activeStoreId]);

  const handleCreateRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStoreId) return;
    setCreating(true);
    setFeedback(null);
    try {
      await marketplaceApi.createRfq({
        storeId: activeStoreId,
        title,
        category,
        items: items.map((i) => ({
          productName: i.productName,
          specifications: i.specifications,
          quantity: Number(i.quantity),
          preferredUnit: i.preferredUnit,
          targetUnitPrice: i.targetUnitPrice ? Number(i.targetUnitPrice) : undefined,
        })),
        deliveryGovernorate,
        deliveryCity,
        additionalRequirements,
        visibility: invitedSupplierId ? "INVITED_SUPPLIERS" : "PUBLIC",
        invitedSupplierIds: invitedSupplierId ? [invitedSupplierId] : [],
      });
      setShowCreate(false);
      setTitle("");
      setItems([{ productName: "", specifications: "", quantity: 10, preferredUnit: "carton", targetUnitPrice: "" }]);
      setFeedback(tr("RFQ published! Eligible suppliers can now submit quotations.", "تم نشر طلب عرض السعر! يمكن للموردين الآن تقديم عروضهم."));
      await loadRfqs();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Failed to create RFQ");
    } finally {
      setCreating(false);
    }
  };

  const openComparison = async (rfqId: string) => {
    setActiveRfqId(rfqId);
    const res = await marketplaceApi.compareQuotations(rfqId);
    setComparisons(res.comparisons || []);
  };

  const openChat = async (quote: WholesaleQuotationDto) => {
    setChatQuote(quote);
    const msgs = await marketplaceApi.listMessages(quote.id);
    setMessages(msgs || []);
  };

  const handleAcceptQuotation = async (quote: WholesaleQuotationDto) => {
    const phone = window.prompt(tr("Confirm Egyptian delivery phone number:", "أكد رقم هاتف الاستلام المصري:")) || "01000000000";
    const addr = window.prompt(tr("Confirm delivery address:", "أكد عنوان التوصيل:")) || "Cairo";
    await marketplaceApi.acceptQuotation(quote.id, {
      paymentMethod: "COD",
      deliveryAddress: {
        recipientName: user?.name || "Buyer",
        phone,
        governorate: "Cairo",
        city: "Cairo",
        addressLine: addr,
      },
    });
    router.push("/marketplace/orders?fromRfq=1");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <MarketplaceHeader />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold">
              <ClipboardList className="h-6 w-6 text-blue-600" />
              {tr("Request for Quotations (RFQ) & Negotiation", "طلبات عروض الأسعار (RFQ) والتفاوض")}
            </h1>
            <p className="text-sm text-slate-500">
              {tr("Publish bulk procurement requirements, compare supplier quotations side-by-side, and convert winning quotes to orders.", "انشر احتياجاتك بالجملة، قارن عروض الموردين جنباً إلى جنب، وحول العرض الأنسب إلى طلب فوري.")}
            </p>
          </div>
          {isAuthenticated && activeStoreId && (
            <button
              type="button"
              onClick={() => setShowCreate((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              {showCreate ? tr("Close Form", "إغلاق النموذج") : tr("Create New RFQ", "إنشاء طلب عرض سعر جديد")}
            </button>
          )}
        </div>

        {feedback && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-semibold text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
            {feedback}
          </div>
        )}

        {/* Create RFQ Form */}
        {showCreate && activeStoreId && (
          <form onSubmit={handleCreateRfq} className="space-y-4 rounded-2xl border border-blue-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">{tr("New B2B Request for Quotation", "طلب عرض سعر جديد")}</h2>
            <div className="grid gap-3 text-xs sm:grid-cols-3">
              <input
                required
                placeholder={tr("RFQ Title (e.g. Monthly Grocery Restock)", "عنوان الطلب (مثال: توريد شهري للبقالة)")}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="rounded-xl border border-slate-200 p-2.5 sm:col-span-2 dark:border-slate-700 dark:bg-slate-950"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{isAr ? c.nameAr : c.name}</option>
                ))}
              </select>
              <select
                value={deliveryGovernorate}
                onChange={(e) => setDeliveryGovernorate(e.target.value)}
                className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950"
              >
                {governorates.map((g) => (
                  <option key={g.id} value={g.name}>{isAr ? g.nameAr : g.name}</option>
                ))}
              </select>
              <input
                placeholder={tr("City / Area", "المدينة / المنطقة")}
                value={deliveryCity}
                onChange={(e) => setDeliveryCity(e.target.value)}
                className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                placeholder={tr("Additional commercial requirements", "متطلبات إضافية (تغليف، شحن، دفع)")}
                value={additionalRequirements}
                onChange={(e) => setAdditionalRequirements(e.target.value)}
                className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{tr("Requested Products", "المنتجات المطلوبة")}</span>
                <button
                  type="button"
                  onClick={() =>
                    setItems([...items, { productName: "", specifications: "", quantity: 10, preferredUnit: "carton", targetUnitPrice: "" }])
                  }
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  + {tr("Add Line Item", "إضافة صنف آخر")}
                </button>
              </div>
              {items.map((item, idx) => (
                <div key={idx} className="grid gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60 sm:grid-cols-12">
                  <input
                    required
                    placeholder={tr("Product name & brand", "اسم المنتج والعلامة التجارية")}
                    value={item.productName}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].productName = e.target.value;
                      setItems(next);
                    }}
                    className="rounded-lg border border-slate-200 p-2 sm:col-span-4 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    placeholder={tr("Specs (size, weight...)", "المواصفات")}
                    value={item.specifications}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].specifications = e.target.value;
                      setItems(next);
                    }}
                    className="rounded-lg border border-slate-200 p-2 sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder={tr("Qty", "الكمية")}
                    value={item.quantity}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].quantity = Number(e.target.value);
                      setItems(next);
                    }}
                    className="rounded-lg border border-slate-200 p-2 sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder={tr("Target EGP", "السعر المستهدف")}
                    value={item.targetUnitPrice}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].targetUnitPrice = e.target.value;
                      setItems(next);
                    }}
                    className="rounded-lg border border-slate-200 p-2 sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="flex items-center justify-center rounded-lg text-red-500 hover:bg-red-50 sm:col-span-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow hover:bg-blue-700 disabled:opacity-50"
              >
                {creating ? tr("Publishing...", "جاري النشر...") : tr("Publish RFQ to Suppliers", "نشر طلب عرض السعر")}
              </button>
            </div>
          </form>
        )}

        {/* Buyer RFQs List */}
        {loading ? (
          <div className="h-48 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        ) : rfqs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            {tr("You haven't created any RFQs yet.", "لم تقم بإنشاء أي طلبات عروض أسعار بعد.")}
          </div>
        ) : (
          <div className="space-y-4">
            {rfqs.map((rfq) => (
              <div key={rfq.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-blue-600">{rfq.rfqNumber}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold dark:bg-slate-800">{rfq.status}</span>
                    </div>
                    <h3 className="mt-1 text-base font-bold">{rfq.title}</h3>
                    <div className="mt-1 text-xs text-slate-500">
                      {rfq.items.length} {tr("item(s)", "أصناف")} • {rfq.deliveryGovernorate} •{" "}
                      <strong>{rfq.quotations?.length || rfq.quotationCount || 0} {tr("quotations received", "عروض أسعار مستلمة")}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openComparison(rfq.id)}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-600 dark:bg-blue-600"
                  >
                    {tr("Compare Quotations", "مقارنة عروض الأسعار")}
                  </button>
                </div>

                {/* Inline Comparison Panel */}
                {activeRfqId === rfq.id && (
                  <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                      {tr("Side-by-Side Supplier Quotations", "مقارنة عروض الموردين")}
                    </h4>
                    {comparisons.length === 0 ? (
                      <p className="text-xs text-slate-500">{tr("Waiting for suppliers to submit quotations.", "بانتظار تقديم الموردين لعروض الأسعار.")}</p>
                    ) : (
                      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                        {comparisons.map((q) => (
                          <div key={q.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-slate-800/50">
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="inline-flex items-center gap-1 font-bold">
                                  {q.wholesalerName}
                                  {q.wholesalerVerified && <BadgeCheck className="h-4 w-4 text-emerald-500" />}
                                </span>
                                <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-bold dark:bg-slate-900">
                                  Rev #{q.revisionNumber} • {q.status}
                                </span>
                              </div>
                              <div className="text-xl font-extrabold text-blue-600">{formatEgp(q.totalAmount, locale)}</div>
                              <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                                <div>{tr("Subtotal:", "المجموع:")} {formatEgp(q.subtotal, locale)}</div>
                                <div>{tr("Shipping:", "الشحن:")} {formatEgp(q.shippingFee, locale)}</div>
                                <div>{tr("Lead Time:", "مدة التجهيز:")} {q.leadTimeDays} {tr("days", "أيام")}</div>
                                <div>{tr("Landed / Base Unit:", "التكلفة للوحدة الأساسية:")} <strong>{formatEgp(q.landedCostPerBaseUnit || 0, locale)}</strong></div>
                                <div>{tr("Payment Terms:", "شروط الدفع:")} {q.paymentTerms}</div>
                              </div>
                              {q.notes && <p className="rounded-lg bg-white p-2 text-[11px] italic dark:bg-slate-900">{q.notes}</p>}
                            </div>

                            <div className="mt-4 flex flex-wrap gap-2">
                              {(q.status === "SUBMITTED" || q.status === "REVISED") && !q.isExpired && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleAcceptQuotation(q)}
                                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 font-bold text-white hover:bg-emerald-700"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {tr("Accept & Order", "قبول وتحويل لطلب")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await marketplaceApi.rejectQuotation(q.id);
                                      await openComparison(rfq.id);
                                    }}
                                    className="rounded-xl border border-red-200 p-2 text-red-600 hover:bg-red-50"
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => openChat(q)}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold dark:border-slate-600 dark:bg-slate-900"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                {tr("Negotiate", "تفاوض")}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Negotiation Drawer/Modal */}
      {chatQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl bg-white p-5 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold">{tr("Negotiation Thread", "محادثة التفاوض")} — {chatQuote.wholesalerName}</h3>
                <span className="text-[11px] text-slate-500">{chatQuote.quotationNumber}</span>
              </div>
              <button type="button" onClick={() => setChatQuote(null)} className="text-xs font-semibold text-slate-500">
                {tr("Close", "إغلاق")}
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto py-2">
              {messages.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  {tr("Start negotiating price, packaging, or delivery terms with this supplier.", "ابدأ التفاوض حول السعر أو التغليف أو شروط التوصيل مع المورد.")}
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3 text-xs ${
                      m.senderRole === "BUYER"
                        ? "ms-8 bg-blue-600 text-white"
                        : "me-8 bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white"
                    }`}
                  >
                    <div className="mb-0.5 text-[10px] opacity-80">{m.senderName}</div>
                    <div>{m.body}</div>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!msgBody.trim() || !activeStoreId) return;
                await marketplaceApi.sendMessage({
                  threadType: "QUOTATION",
                  threadId: chatQuote.id,
                  buyerStoreId: activeStoreId,
                  wholesalerId: chatQuote.wholesalerId,
                  body: msgBody,
                });
                setMsgBody("");
                const updated = await marketplaceApi.listMessages(chatQuote.id);
                setMessages(updated || []);
              }}
              className="mt-3 flex gap-2 border-t border-slate-100 pt-3 dark:border-slate-800"
            >
              <input
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder={tr("Write a negotiation message...", "اكتب رسالة التفاوض...")}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white">
                <Send className="h-3.5 w-3.5" />
                {tr("Send", "إرسال")}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MarketplaceRfqPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950" />}>
      <MarketplaceRfqContent />
    </Suspense>
  );
}
