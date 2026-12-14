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

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_50%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-canvas)]";

const pill = "inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em]";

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
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <MarketplaceHeader />
      <main className="mx-auto max-w-[1280px] px-4 pb-16 pt-8 sm:px-6">
        <header className="mb-8 border-b border-[var(--color-border)] pb-6">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="h-px w-7 bg-[var(--color-primary-light)]" aria-hidden="true" />
            <span className="eyebrow !text-[var(--color-text-muted)]">
              {tr("Wholesale / Sourcing", "الجملة / التوريد")}
            </span>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-heading text-[24px] font-bold leading-[1.1] tracking-[-0.03em] sm:text-[32px]">
                {tr("Requests for Quotation", "طلبات عروض الأسعار")}
              </h1>
              <p className="mt-2 max-w-[68ch] text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
                {tr(
                  "Publish bulk procurement requirements, compare supplier quotations side-by-side, and convert winning quotes to orders.",
                  "انشر احتياجاتك بالجملة، قارن عروض الموردين جنباً إلى جنب، وحول العرض الأنسب إلى طلب فوري.",
                )}
              </p>
            </div>
            {isAuthenticated && activeStoreId && (
              <button
                type="button"
                onClick={() => setShowCreate((s) => !s)}
                className={`btn btn-primary shrink-0 ${focusRing}`}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {showCreate ? tr("Close Form", "إغلاق النموذج") : tr("Create New RFQ", "إنشاء طلب عرض سعر جديد")}
              </button>
            )}
          </div>
        </header>

        {feedback && (
          <div
            role="status"
            className="mb-5 rounded-[var(--radius-md)] border border-[var(--color-status-blue-border)] bg-[var(--color-status-blue-bg)] p-3 text-xs font-medium text-[var(--color-primary-light)]"
          >
            {feedback}
          </div>
        )}

        {/* Create RFQ Form */}
        {showCreate && activeStoreId && (
          <form
            onSubmit={handleCreateRfq}
            className="mb-6 space-y-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6"
          >
            <div className="flex items-center gap-2 border-b border-[var(--color-border-subtle)] pb-3">
              <ClipboardList className="h-4 w-4 text-[var(--color-primary-light)]" aria-hidden="true" />
              <h2 className="font-heading text-sm font-semibold tracking-[-0.01em]">
                {tr("New B2B Request for Quotation", "طلب عرض سعر جديد")}
              </h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block sm:col-span-2">
                <span className="field-label">{tr("RFQ title", "عنوان الطلب")}</span>
                <input
                  required
                  placeholder={tr("Monthly Grocery Restock", "توريد شهري للبقالة")}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="field"
                />
              </label>
              <label className="block">
                <span className="field-label">{tr("Category", "الفئة")}</span>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="field">
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{isAr ? c.nameAr : c.name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="field-label">{tr("Governorate", "المحافظة")}</span>
                <select
                  value={deliveryGovernorate}
                  onChange={(e) => setDeliveryGovernorate(e.target.value)}
                  className="field"
                >
                  {governorates.map((g) => (
                    <option key={g.id} value={g.name}>{isAr ? g.nameAr : g.name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="field-label">{tr("City / Area", "المدينة / المنطقة")}</span>
                <input
                  placeholder={tr("City or area", "المدينة أو المنطقة")}
                  value={deliveryCity}
                  onChange={(e) => setDeliveryCity(e.target.value)}
                  className="field"
                />
              </label>
              <label className="block">
                <span className="field-label">{tr("Additional requirements", "متطلبات إضافية")}</span>
                <input
                  placeholder={tr("Packaging, shipping, payment", "تغليف، شحن، دفع")}
                  value={additionalRequirements}
                  onChange={(e) => setAdditionalRequirements(e.target.value)}
                  className="field"
                />
              </label>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
                  {tr("Requested Products", "المنتجات المطلوبة")}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setItems([...items, { productName: "", specifications: "", quantity: 10, preferredUnit: "carton", targetUnitPrice: "" }])
                  }
                  className={`inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary-light)] transition-colors hover:text-[var(--color-primary)] ${focusRing}`}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {tr("Add Line Item", "إضافة صنف آخر")}
                </button>
              </div>
              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-2.5 sm:grid-cols-12"
                  >
                    <input
                      required
                      placeholder={tr("Product name & brand", "اسم المنتج والعلامة التجارية")}
                      value={item.productName}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].productName = e.target.value;
                        setItems(next);
                      }}
                      className="field sm:col-span-4"
                    />
                    <input
                      placeholder={tr("Specs (size, weight...)", "المواصفات")}
                      value={item.specifications}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].specifications = e.target.value;
                        setItems(next);
                      }}
                      className="field sm:col-span-3"
                    />
                    <label className="sm:col-span-2">
                      <span className="sr-only">{tr("Quantity", "الكمية")}</span>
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
                        className="field numeric"
                      />
                    </label>
                    <label className="sm:col-span-2">
                      <span className="sr-only">{tr("Target unit price", "السعر المستهدف")}</span>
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
                        className="field numeric"
                      />
                    </label>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems(items.filter((_, i) => i !== idx))}
                        aria-label={tr("Remove line item", "إزالة الصنف")}
                        className={`flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-status-red)] transition-colors hover:bg-[var(--color-status-red-bg)] sm:col-span-1 ${focusRing}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end border-t border-[var(--color-border-subtle)] pt-4">
              <button type="submit" disabled={creating} className={`btn btn-primary ${focusRing}`}>
                {creating ? tr("Publishing...", "جاري النشر...") : tr("Publish RFQ to Suppliers", "نشر طلب عرض السعر")}
              </button>
            </div>
          </form>
        )}

        {/* Buyer RFQs List */}
        {loading ? (
          <div aria-busy="true" className="space-y-4">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-active)]"
              />
            ))}
          </div>
        ) : rfqs.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-12 text-center">
            <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)]">
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold">{tr("You haven't created any RFQs yet", "لم تقم بإنشاء أي طلبات عروض أسعار بعد")}</p>
            <p className="mx-auto mt-1 max-w-[46ch] text-xs text-[var(--color-text-secondary)]">
              {tr(
                "Publish your first bulk requirement and let verified suppliers bid.",
                "انشر أول احتياج بالجملة واترك الموردين المعتمدين يتنافسون.",
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {rfqs.map((rfq) => (
              <article
                key={rfq.id}
                className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="numeric text-[11px] font-semibold text-[var(--color-primary-light)]">{rfq.rfqNumber}</span>
                      <span className={`${pill} border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)]`}>
                        {rfq.status}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-heading text-base font-semibold tracking-[-0.01em]">{rfq.title}</h3>
                    <div className="mt-1 text-xs text-[var(--color-text-muted)]">
                      <span className="numeric">{rfq.items.length}</span> {tr("item(s)", "أصناف")}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {rfq.deliveryGovernorate}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <strong className="font-semibold text-[var(--color-text-secondary)]">
                        <span className="numeric">{rfq.quotations?.length || rfq.quotationCount || 0}</span>{" "}
                        {tr("quotations received", "عروض أسعار مستلمة")}
                      </strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openComparison(rfq.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-buttons)] border border-[color-mix(in_srgb,var(--color-primary-light)_40%,transparent)] bg-[var(--color-status-blue-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--color-primary-light)] transition-colors duration-150 hover:bg-[var(--color-surface-hover)] ${focusRing}`}
                  >
                    {tr("Compare Quotations", "مقارنة عروض الأسعار")}
                  </button>
                </div>

                {/* Inline Comparison Panel */}
                {activeRfqId === rfq.id && (
                  <div className="mt-5 border-t border-[var(--color-border-subtle)] pt-4">
                    <h4 className="mb-3 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
                      {tr("Side-by-Side Supplier Quotations", "مقارنة عروض الموردين")}
                    </h4>
                    {comparisons.length === 0 ? (
                      <p className="text-xs text-[var(--color-text-muted)]">
                        {tr("Waiting for suppliers to submit quotations.", "بانتظار تقديم الموردين لعروض الأسعار.")}
                      </p>
                    ) : (
                      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                        {comparisons.map((q) => (
                          <div
                            key={q.id}
                            className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4 text-xs"
                          >
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-text-primary)]">
                                  {q.wholesalerName}
                                  {q.wholesalerVerified && (
                                    <BadgeCheck className="h-4 w-4 text-[var(--color-status-green)]" aria-hidden="true" />
                                  )}
                                </span>
                                <span className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.05em] text-[var(--color-text-muted)]">
                                  Rev {q.revisionNumber} · {q.status}
                                </span>
                              </div>
                              <div className="numeric text-xl font-semibold text-[var(--color-primary-light)]">
                                {formatEgp(q.totalAmount, locale)}
                              </div>
                              <dl className="divide-y divide-[var(--color-border-subtle)] text-[11px]">
                                <div className="flex justify-between py-1">
                                  <dt className="text-[var(--color-text-muted)]">{tr("Subtotal", "المجموع")}</dt>
                                  <dd className="numeric">{formatEgp(q.subtotal, locale)}</dd>
                                </div>
                                <div className="flex justify-between py-1">
                                  <dt className="text-[var(--color-text-muted)]">{tr("Shipping", "الشحن")}</dt>
                                  <dd className="numeric">{formatEgp(q.shippingFee, locale)}</dd>
                                </div>
                                <div className="flex justify-between py-1">
                                  <dt className="text-[var(--color-text-muted)]">{tr("Lead time", "مدة التجهيز")}</dt>
                                  <dd className="numeric">
                                    {q.leadTimeDays} {tr("days", "أيام")}
                                  </dd>
                                </div>
                                <div className="flex justify-between py-1">
                                  <dt className="text-[var(--color-text-muted)]">{tr("Landed / base unit", "التكلفة للوحدة الأساسية")}</dt>
                                  <dd className="numeric font-semibold">{formatEgp(q.landedCostPerBaseUnit || 0, locale)}</dd>
                                </div>
                                <div className="flex justify-between py-1">
                                  <dt className="text-[var(--color-text-muted)]">{tr("Payment terms", "شروط الدفع")}</dt>
                                  <dd>{q.paymentTerms}</dd>
                                </div>
                              </dl>
                              {q.notes && (
                                <p className="rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-2 text-[11px] italic text-[var(--color-text-secondary)]">
                                  {q.notes}
                                </p>
                              )}
                            </div>

                            <div className="mt-4 flex flex-wrap gap-2">
                              {(q.status === "SUBMITTED" || q.status === "REVISED") && !q.isExpired && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleAcceptQuotation(q)}
                                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-status-green-border)] bg-[var(--color-status-green-solid)] py-2 text-xs font-semibold text-white transition-[filter] duration-150 hover:brightness-110 ${focusRing}`}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    {tr("Accept & Order", "قبول وتحويل لطلب")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await marketplaceApi.rejectQuotation(q.id);
                                      await openComparison(rfq.id);
                                    }}
                                    aria-label={tr("Reject quotation", "رفض عرض السعر")}
                                    className={`rounded-[var(--radius-sm)] border border-[var(--color-status-red-border)] p-2 text-[var(--color-status-red)] transition-colors hover:bg-[var(--color-status-red-bg)] ${focusRing}`}
                                  >
                                    <XCircle className="h-4 w-4" aria-hidden="true" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => openChat(q)}
                                className={`inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
                              >
                                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                {tr("Negotiate", "تفاوض")}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Negotiation Drawer/Modal */}
      {chatQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tr("Negotiation Thread", "محادثة التفاوض")}
            className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-pop)]"
          >
            <div className="mb-3 flex items-start justify-between border-b border-[var(--color-border-subtle)] pb-3">
              <div className="min-w-0">
                <h3 className="truncate font-heading text-sm font-semibold tracking-[-0.01em]">
                  {tr("Negotiation Thread", "محادثة التفاوض")}
                  <span className="ms-1.5 font-normal text-[var(--color-text-muted)]">{chatQuote.wholesalerName}</span>
                </h3>
                <span className="numeric text-[11px] text-[var(--color-text-muted)]">{chatQuote.quotationNumber}</span>
              </div>
              <button
                type="button"
                onClick={() => setChatQuote(null)}
                className={`shrink-0 rounded-[var(--radius-sm)] px-2 py-1 text-xs font-semibold text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] ${focusRing}`}
              >
                {tr("Close", "إغلاق")}
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto py-2">
              {messages.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--color-text-muted)]">
                  {tr("Start negotiating price, packaging, or delivery terms with this supplier.", "ابدأ التفاوض حول السعر أو التغليف أو شروط التوصيل مع المورد.")}
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-[var(--radius-md)] p-3 text-xs ${
                      m.senderRole === "BUYER"
                        ? "ms-8 bg-[var(--color-primary)] text-white"
                        : "me-8 border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]"
                    }`}
                  >
                    <div className="mb-0.5 text-[10px] opacity-75">{m.senderName}</div>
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
              className="mt-3 flex gap-2 border-t border-[var(--color-border-subtle)] pt-3"
            >
              <label className="flex-1">
                <span className="sr-only">{tr("Negotiation message", "رسالة التفاوض")}</span>
                <input
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  placeholder={tr("Write a negotiation message...", "اكتب رسالة التفاوض...")}
                  className="field"
                />
              </label>
              <button type="submit" className={`btn btn-primary shrink-0 text-xs ${focusRing}`}>
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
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
    <Suspense fallback={<div className="min-h-screen bg-[var(--color-canvas)]" />}>
      <MarketplaceRfqContent />
    </Suspense>
  );
}
