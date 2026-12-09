"use client";

import React, { useEffect, useRef, useState } from "react";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { apiClient, ApiError } from "@/lib/api-client";
import { useDash } from "@/lib/useDash";
import { validateImageUpload } from "@/lib/validation";
import { btnGhost, btnIcon, btnIconDanger, btnPrimary, divider, eyebrow, inputCls } from "../ui/styles";
import { ImageEditorModal } from "../ui/ImageEditorModal";

const REGIONAL_CURRENCIES: Array<{ code: string; label: string; arLabel: string; defaultVat: number }> = [
  { code: "EGP", label: "Egyptian Pound (EGP)", arLabel: "جنيه مصري (EGP)", defaultVat: 14 },
  { code: "SAR", label: "Saudi Riyal (SAR)", arLabel: "ريال سعودي (SAR)", defaultVat: 15 },
  { code: "AED", label: "UAE Dirham (AED)", arLabel: "درهم إماراتي (AED)", defaultVat: 5 },
  { code: "KWD", label: "Kuwaiti Dinar (KWD)", arLabel: "دينار كويتي (KWD)", defaultVat: 0 },
  { code: "QAR", label: "Qatari Riyal (QAR)", arLabel: "ريال قطري (QAR)", defaultVat: 0 },
  { code: "BHD", label: "Bahraini Dinar (BHD)", arLabel: "دينار بحريني (BHD)", defaultVat: 10 },
  { code: "OMR", label: "Omani Rial (OMR)", arLabel: "ريال عماني (OMR)", defaultVat: 5 },
  { code: "USD", label: "US Dollar (USD)", arLabel: "دولار أمريكي (USD)", defaultVat: 0 },
];

const STORE_CATEGORIES = [
  "Fashion & Apparel",
  "Electronics & Gadgets",
  "Supermarket & Grocery",
  "Beauty & Cosmetics",
  "Home & Furniture",
  "Pharmacy & Health",
  "Sports & Fitness",
  "Food & Beverage",
  "General Retail",
];

export const BusinessProfileTab: React.FC = () => {
  const { tr, isRtl } = useDash();
  const { storeRecord, storeConfig, storeId, updateStoreProfile } = useStoreOwnerData();

  const [name, setName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [tagline, setTagline] = useState("");
  const [taglineAr, setTaglineAr] = useState("");
  const [category, setCategory] = useState("General Retail");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("Egypt");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [currency, setCurrency] = useState("EGP");
  const [taxRate, setTaxRate] = useState<string>("14");
  const [logoUrl, setLogoUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");

  const [uploading, setUploading] = useState<"logo" | "banner" | null>(null);
  const [editingAsset, setEditingAsset] = useState<{ kind: "logo" | "banner"; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const src = storeRecord || {};
    setName(String(src.name || storeConfig.store_name || ""));
    setLegalName(String(src.legalName || storeConfig.legal_name || ""));
    setTagline(String(src.tagline || ""));
    setTaglineAr(String(src.taglineAr || ""));
    setCategory(String(src.category || storeConfig.category || "General Retail"));
    setPhone(String(src.phone || storeConfig.phone || ""));
    setEmail(String(src.email || storeConfig.email || ""));
    setCountry(String(src.country || "Egypt"));
    setCity(String(src.city || ""));
    setAddress(String(src.address || ""));
    const cur = String(src.currency || storeConfig.currency || "EGP").toUpperCase();
    setCurrency(cur);
    const defaultVat = REGIONAL_CURRENCIES.find((c) => c.code === cur)?.defaultVat ?? 14;
    setTaxRate(
      src.taxRate !== undefined && src.taxRate !== null
        ? String(src.taxRate)
        : String(defaultVat),
    );
    setLogoUrl(String(src.logoUrl || ""));
    setBannerUrl(String(src.bannerUrl || ""));
  }, [storeRecord, storeConfig]);

  const handleCurrencyChange = (nextCurrency: string) => {
    setCurrency(nextCurrency);
    const match = REGIONAL_CURRENCIES.find((c) => c.code === nextCurrency);
    if (match) {
      setTaxRate(String(match.defaultVat));
    }
  };

  const handleUploadAsset = async (kind: "logo" | "banner", file?: File) => {
    if (!file) return;
    setFeedback(null);

    const validationError = validateImageUpload(file, isRtl ? "ar" : "en");
    if (validationError) {
      setFeedback({ type: "err", text: validationError });
      return;
    }

    setUploading(kind);
    try {
      const res = await apiClient.upload(file, {
        storeId: storeId || undefined,
        folder: kind === "logo" ? "store-logos" : "store-banners",
      });
      const url = res?.publicUrl || res?.url || "";
      if (!url) {
        setFeedback({
          type: "err",
          text: tr(
            "Upload completed, but no image URL was returned by the server.",
            "تم رفع الملف ولكن لم يتم استلام رابط الصورة من الخادم.",
          ),
        });
        return;
      }
      if (kind === "logo") setLogoUrl(url);
      else setBannerUrl(url);
      setFeedback({
        type: "ok",
        text: tr(
          `${kind === "logo" ? "Logo" : "Banner"} uploaded. You can edit it or click Save Business Profile to apply.`,
          `تم رفع ${kind === "logo" ? "الشعار" : "البانر"} بنجاح. يمكنك تعديله أو الضغط على حفظ بيانات المتجر للتأكيد.`,
        ),
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : tr("Upload failed.", "تعذّر رفع الملف.");
      setFeedback({ type: "err", text: msg });
      throw err;
    } finally {
      setUploading(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (name.trim().length < 2) {
      setFeedback({
        type: "err",
        text: tr("Store name must be at least 2 characters.", "يجب أن يتكون اسم المتجر من حرفين على الأقل."),
      });
      return;
    }
    const parsedTax = Number(taxRate);
    if (Number.isNaN(parsedTax) || parsedTax < 0 || parsedTax > 50) {
      setFeedback({
        type: "err",
        text: tr("VAT / Tax rate must be between 0% and 50%.", "يجب أن تكون نسبة الضريبة بين 0% و 50%."),
      });
      return;
    }

    setSaving(true);
    try {
      await updateStoreProfile({
        name: name.trim(),
        legalName: legalName.trim() || undefined,
        tagline: tagline.trim() || undefined,
        taglineAr: taglineAr.trim() || undefined,
        category,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        country: country.trim() || undefined,
        city: city.trim() || undefined,
        address: address.trim() || undefined,
        currency,
        taxRate: parsedTax,
        logoUrl: logoUrl.trim(),
        bannerUrl: bannerUrl.trim(),
      });
      setFeedback({
        type: "ok",
        text: tr("Business profile and tax settings saved.", "تم حفظ بيانات المتجر وإعدادات الضريبة بنجاح."),
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : (err as Error)?.message || tr("Failed to save profile.", "تعذّر حفظ البيانات.");
      setFeedback({ type: "err", text: msg });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Identity & Branding */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className={eyebrow}>{tr("Store Identity", "هوية المتجر")}</p>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                {tr(
                  "Shown on your online storefront, thermal POS receipts, and customer emails.",
                  "تظهر في المتجر الإلكتروني وفواتير الكاشير الحرارية ورسائل العملاء.",
                )}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Store Display Name", "اسم المتجر التجاري")} *
              </span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Peacock Fashion"
                className={inputCls}
              />
            </label>

            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Registered Legal Name", "الاسم القانوني / السجل التجاري")}
              </span>
              <input
                type="text"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="e.g. Peacock Retail LLC"
                className={inputCls}
              />
            </label>

            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Tagline (English)", "الشعار التسويقي (إنجليزي)")}
              </span>
              <input
                type="text"
                dir="ltr"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Modern essentials delivered fast"
                className={`${inputCls} text-start`}
              />
            </label>

            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Tagline (Arabic)", "الشعار التسويقي (عربي)")}
              </span>
              <input
                type="text"
                dir="rtl"
                value={taglineAr}
                onChange={(e) => setTaglineAr(e.target.value)}
                placeholder="أناقة يومية بتوصيل سريع"
                className={inputCls}
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Business Category (B2B & Storefront)", "تصنيف النشاط التجاري")}
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputCls}
              >
                {STORE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Brand Assets */}
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-4">
          <p className={eyebrow}>{tr("Brand Assets", "الهوية البصرية")}</p>

          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] space-y-2.5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt="Store logo"
                      crossOrigin="anonymous"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <i className="bi bi-shop text-lg text-[var(--color-primary-light)]" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[var(--color-text-primary)]">{tr("Store Logo", "شعار المتجر")}</p>
                  <p className="text-[10px] text-[var(--color-text-muted)]">PNG, JPG, WebP</p>
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    e.target.value = "";
                    void handleUploadAsset("logo", selected).catch(() => null);
                  }}
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={uploading === "logo"}
                    onClick={() => logoInputRef.current?.click()}
                    className={btnGhost}
                  >
                    <i className={`bi ${uploading === "logo" ? "bi-arrow-repeat animate-spin" : "bi-upload"}`} aria-hidden="true" />
                    <span>{uploading === "logo" ? "..." : tr("Upload", "رفع")}</span>
                  </button>
                  {logoUrl && (
                    <>
                      <button
                        type="button"
                        disabled={uploading === "logo"}
                        onClick={() => setEditingAsset({ kind: "logo", url: logoUrl })}
                        title={tr("Edit image", "تعديل الصورة")}
                        aria-label={tr("Edit store logo", "تعديل شعار المتجر")}
                        className={btnIcon}
                      >
                        <i className="bi bi-sliders2" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={uploading === "logo"}
                        onClick={() => {
                          setLogoUrl("");
                          setFeedback({
                            type: "ok",
                            text: tr("Logo removed. Click Save Business Profile to apply.", "تمت إزالة الشعار. اضغط حفظ بيانات المتجر للتأكيد."),
                          });
                        }}
                        title={tr("Remove logo", "إزالة الشعار")}
                        aria-label={tr("Remove store logo", "إزالة شعار المتجر")}
                        className={btnIconDanger}
                      >
                        <i className="bi bi-trash" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--color-text-primary)]">{tr("Storefront Banner", "صورة غلاف المتجر")}</p>
                  <p className="text-[10px] text-[var(--color-text-muted)]">{tr("Recommended 1600×480", "المقاس الموصى به 1600×480")}</p>
                </div>
                <input
                  ref={bannerInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    e.target.value = "";
                    void handleUploadAsset("banner", selected).catch(() => null);
                  }}
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={uploading === "banner"}
                    onClick={() => bannerInputRef.current?.click()}
                    className={btnGhost}
                  >
                    <i className={`bi ${uploading === "banner" ? "bi-arrow-repeat animate-spin" : "bi-image"}`} aria-hidden="true" />
                    <span>{uploading === "banner" ? "..." : tr("Upload", "رفع")}</span>
                  </button>
                  {bannerUrl && (
                    <>
                      <button
                        type="button"
                        disabled={uploading === "banner"}
                        onClick={() => setEditingAsset({ kind: "banner", url: bannerUrl })}
                        title={tr("Edit image", "تعديل الصورة")}
                        aria-label={tr("Edit storefront banner", "تعديل صورة الغلاف")}
                        className={btnIcon}
                      >
                        <i className="bi bi-sliders2" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={uploading === "banner"}
                        onClick={() => {
                          setBannerUrl("");
                          setFeedback({
                            type: "ok",
                            text: tr("Banner removed. Click Save Business Profile to apply.", "تمت إزالة الغلاف. اضغط حفظ بيانات المتجر للتأكيد."),
                          });
                        }}
                        title={tr("Remove banner", "إزالة الغلاف")}
                        aria-label={tr("Remove storefront banner", "إزالة صورة الغلاف")}
                        className={btnIconDanger}
                      >
                        <i className="bi bi-trash" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              {bannerUrl && (
                <div className="relative group h-24 rounded-lg overflow-hidden border border-[var(--color-border-subtle)] bg-[var(--color-surface)]">
                  <img
                    src={bannerUrl}
                    alt="Store banner"
                    crossOrigin="anonymous"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setEditingAsset({ kind: "banner", url: bannerUrl })}
                    className="absolute bottom-2 end-2 px-2.5 py-1 rounded-md bg-black/70 hover:bg-black/85 text-white text-[10px] font-bold inline-flex items-center gap-1 opacity-90 group-hover:opacity-100 transition-opacity"
                  >
                    <i className="bi bi-sliders2" aria-hidden="true" />
                    <span>{tr("Edit Image", "تعديل الصورة")}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Contact, Location & Tax */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-3">
          <p className={eyebrow}>{tr("Contact & Headquarters", "بيانات التواصل والمقر الرئيسي")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Phone / WhatsApp", "الهاتف / واتساب")}
              </span>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+20 100 000 0000"
                className={`${inputCls} text-start`}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Support Email", "البريد الإلكتروني للدعم")}
              </span>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="support@mystore.com"
                className={`${inputCls} text-start`}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Country", "الدولة")}
              </span>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Egypt"
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("City / Governorate", "المدينة / المحافظة")}
              </span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Cairo"
                className={inputCls}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Street Address", "العنوان التفصيلي")}
              </span>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={tr("Building, street, district", "المبنى، الشارع، الحي")}
                className={inputCls}
              />
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-3">
          <p className={eyebrow}>{tr("Regional Currency & VAT / Tax", "العملة الإقليمية وضريبة القيمة المضافة")}</p>
          <p className="text-xs text-[var(--color-text-muted)]">
            {tr(
              "Applied authoritatively on the server for both online storefront checkout and POS cashier orders.",
              "تُطبّق تلقائياً من الخادم على طلبات المتجر الإلكتروني ونقاط بيع الكاشير.",
            )}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("Store Currency", "عملة المتجر")}
              </span>
              <select
                value={currency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
                className={inputCls}
              >
                {REGIONAL_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {tr(c.label, c.arLabel)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                {tr("VAT / Tax Rate (%)", "نسبة الضريبة (%)")}
              </span>
              <input
                type="number"
                dir="ltr"
                min={0}
                max={50}
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className={`${inputCls} text-start font-mono`}
              />
            </label>
          </div>

          <div className={`pt-3 border-t ${divider} flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]`}>
            <span>
              <i className="bi bi-shield-check text-[var(--color-status-green)] me-1.5" aria-hidden="true" />
              {tr("MENA VAT defaults auto-populated when switching currency.", "يتم ضبط النسبة الإقليمية الافتراضية تلقائياً عند تغيير العملة.")}
            </span>
          </div>
        </div>
      </div>

      {/* Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-4 py-3">
        <div className="min-w-0">
          {feedback ? (
            <p
              className={`text-xs font-semibold ${
                feedback.type === "ok"
                  ? "text-[var(--color-status-green)]"
                  : "text-[var(--color-status-red)]"
              }`}
            >
              <i
                className={`bi ${feedback.type === "ok" ? "bi-check-circle-fill" : "bi-exclamation-triangle-fill"} me-1.5`}
                aria-hidden="true"
              />
              {feedback.text}
            </p>
          ) : (
            <p className="text-xs text-[var(--color-text-muted)]">
              {tr("Changes sync immediately to Storefront and POS Cashier.", "تتزامن التغييرات فوراً مع المتجر والكاشير.")}
            </p>
          )}
        </div>
        <button type="submit" disabled={saving} className={btnPrimary}>
          <i className={`bi ${saving ? "bi-arrow-repeat animate-spin" : "bi-check2-circle"}`} aria-hidden="true" />
          <span>{saving ? tr("Saving...", "جاري الحفظ...") : tr("Save Business Profile", "حفظ بيانات المتجر")}</span>
        </button>
      </div>
      <ImageEditorModal
        isOpen={Boolean(editingAsset)}
        imageUrl={editingAsset?.url || ""}
        title={
          editingAsset?.kind === "logo"
            ? tr("Edit Store Logo", "تعديل شعار المتجر")
            : tr("Edit Storefront Banner", "تعديل صورة غلاف المتجر")
        }
        fileName={editingAsset?.kind === "logo" ? "store-logo" : "store-banner"}
        recommendedSize={
          editingAsset?.kind === "logo"
            ? { width: 512, height: 512, label: "Logo (512×512)", labelAr: "شعار (512×512)" }
            : { width: 1600, height: 480, label: "Banner (1600×480)", labelAr: "غلاف (1600×480)" }
        }
        onClose={() => setEditingAsset(null)}
        onApply={async (editedFile) => {
          if (!editingAsset) return;
          await handleUploadAsset(editingAsset.kind, editedFile);
        }}
      />
    </form>
  );
};
