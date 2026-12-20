"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { buildStorefrontUrl } from "@/config/routes";
import { useStoreOwnerData } from "@/lib/useStoreOwnerData";
import { ApiError } from "@/lib/api-client";
import { isValidDomain } from "@/lib/validation";
import { useDash } from "@/lib/useDash";
import { SettingRow, Switch } from "../ui/Switch";
import { TONES } from "../ui/tones";
import {
  btnGhost,
  btnIconDanger,
  btnPrimary,
  divider,
  eyebrow,
  focusRing,
  inputCls,
} from "../ui/styles";

type PresentationMode = "fastCart" | "gallery";

interface DeliveryZone {
  id: string;
  name: string;
  fee: number;
  eta: string;
}

const DEFAULT_ZONES: DeliveryZone[] = [
  { id: "cairo-giza", name: "Cairo & Giza", fee: 65, eta: "24-48h" },
  { id: "alex-delta", name: "Alexandria & Delta", fee: 85, eta: "2-3 days" },
];

export const StorefrontDeliveryTab: React.FC = () => {
  const { tr } = useDash();
  const { storeRecord, storeConfig, storeId, updateStoreProfile } = useStoreOwnerData();

  const currency = storeConfig.currency || "EGP";

  /* ─── Storefront Experience ─── */
  const [mode, setMode] = useState<PresentationMode>("fastCart");
  const [universalCart, setUniversalCart] = useState(true);
  const [domain, setDomain] = useState("");
  const [theme, setTheme] = useState("midnight");
  const [brandColor, setBrandColor] = useState("#0877da");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [announcementEnabled, setAnnouncementEnabled] = useState(false);
  const [announcementEn, setAnnouncementEn] = useState("");
  const [announcementAr, setAnnouncementAr] = useState("");

  /* ─── Payments & Delivery ─── */
  const [onlinePayments, setOnlinePayments] = useState({
    cod: true,
    kashier: true,
    wallet: true,
    instapay: false,
    bankTransfer: false,
    instapayHandle: "",
    codFee: 0,
  });
  const [carriers, setCarriers] = useState({
    bosta: true,
    aramex: true,
    dhl: false,
  });
  const [freeShippingMin, setFreeShippingMin] = useState<string>("1500");
  const [zones, setZones] = useState<DeliveryZone[]>(DEFAULT_ZONES);
  const [newZoneName, setNewZoneName] = useState("");
  const [newZoneFee, setNewZoneFee] = useState("");
  const [newZoneEta, setNewZoneEta] = useState("2-3 days");

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    const sf = (storeRecord?.storefrontConfig || {}) as Record<string, any>;
    const ff = (storeRecord?.fulfillmentConfig || {}) as Record<string, any>;

    if (sf.mode === "fastCart" || sf.mode === "gallery") setMode(sf.mode);
    if (typeof sf.universalCart === "boolean") setUniversalCart(sf.universalCart);
    if (typeof sf.theme === "string") setTheme(sf.theme);
    if (typeof sf.brandColor === "string") setBrandColor(sf.brandColor);
    if (typeof sf.whatsappNumber === "string") setWhatsappNumber(sf.whatsappNumber);
    if (sf.announcementBar && typeof sf.announcementBar === "object") {
      setAnnouncementEnabled(Boolean(sf.announcementBar.enabled));
      setAnnouncementEn(String(sf.announcementBar.textEn || ""));
      setAnnouncementAr(String(sf.announcementBar.textAr || ""));
    }

    setDomain(String(sf.customDomain || storeRecord?.subdomain || storeConfig.subdomain || ""));

    const rawCarriers = ff.carriers || sf.carriers;
    if (rawCarriers && typeof rawCarriers === "object") {
      setCarriers({
        bosta: Boolean(rawCarriers.bosta),
        aramex: Boolean(rawCarriers.aramex),
        dhl: Boolean(rawCarriers.dhl),
      });
    }

    if (ff.onlinePayments && typeof ff.onlinePayments === "object") {
      setOnlinePayments({
        cod: ff.onlinePayments.cod !== false,
        kashier: ff.onlinePayments.kashier !== false,
        wallet: ff.onlinePayments.wallet !== false,
        instapay: Boolean(ff.onlinePayments.instapay),
        bankTransfer: Boolean(ff.onlinePayments.bankTransfer),
        instapayHandle: String(ff.onlinePayments.instapayHandle || ""),
        codFee: Number(ff.onlinePayments.codFee || 0),
      });
    }

    if (ff.freeShippingThreshold !== undefined && ff.freeShippingThreshold !== null) {
      setFreeShippingMin(String(ff.freeShippingThreshold));
    }

    if (Array.isArray(ff.deliveryZones) && ff.deliveryZones.length > 0) {
      setZones(ff.deliveryZones);
    }
  }, [storeRecord, storeConfig.subdomain]);

  const handleAddZone = () => {
    const cleanName = newZoneName.trim();
    if (!cleanName) return;
    const fee = Math.max(0, Number(newZoneFee) || 0);
    setZones((prev) => [
      ...prev,
      {
        id: `zone_${Date.now()}`,
        name: cleanName,
        fee,
        eta: newZoneEta.trim() || "2-3 days",
      },
    ]);
    setNewZoneName("");
    setNewZoneFee("");
  };

  const handleRemoveZone = (id: string) => {
    setZones((prev) => prev.filter((z) => z.id !== id));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedDomain = domain.trim();
    if (trimmedDomain && !isValidDomain(trimmedDomain)) {
      setFeedback({
        type: "err",
        text: tr(
          "Please enter a valid domain (e.g. mystore.matager.com or shop.brand.com).",
          "يرجى إدخال اسم نطاق صحيح (مثال: mystore.matager.com).",
        ),
      });
      return;
    }

    setSaving(true);
    try {
      const existingSf = (storeRecord?.storefrontConfig || {}) as Record<string, unknown>;
      await updateStoreProfile({
        ...(trimmedDomain ? { subdomain: trimmedDomain } : {}),
        storefrontConfig: {
          ...existingSf,
          mode,
          universalCart,
          customDomain: trimmedDomain,
          theme,
          brandColor,
          whatsappNumber: whatsappNumber.trim() || undefined,
          announcementBar: {
            enabled: announcementEnabled,
            textEn: announcementEn.trim(),
            textAr: announcementAr.trim(),
          },
          carriers,
        },
        fulfillmentConfig: {
          onlinePayments,
          carriers,
          freeShippingThreshold: Math.max(0, Number(freeShippingMin) || 0),
          deliveryZones: zones,
        },
      });
      setFeedback({
        type: "ok",
        text: tr(
          "Storefront, checkout payments, and delivery zones saved.",
          "تم حفظ إعدادات المتجر والدفع ومناطق الشحن بنجاح.",
        ),
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : (err as Error)?.message || tr("Failed to save storefront settings.", "تعذّر حفظ الإعدادات.");
      setFeedback({ type: "err", text: msg });
    } finally {
      setSaving(false);
    }
  };

  const storefrontHref = buildStorefrontUrl(storeId || domain.split(".")[0] || "store");

  const modes: Array<{ id: PresentationMode; icon: string; tone: "blue" | "purple"; title: string; desc: string }> = [
    {
      id: "fastCart",
      icon: "bi-bag-check",
      tone: "blue",
      title: tr("FastCart Direct Mode", "وضع السلة السريعة"),
      desc: tr("High-conversion catalog grid with instant add & 1-click dock.", "شبكة منتجات سريعة مع إضافة فورية ودفع بنقرة واحدة."),
    },
    {
      id: "gallery",
      icon: "bi-layers",
      tone: "purple",
      title: tr("3D Bento Gallery Mode", "وضع المعرض ثلاثي الأبعاد"),
      desc: tr("Editorial parallax lookbook for lifestyle & luxury brands.", "عرض بصري غامر للعلامات التجارية الفاخرة."),
    },
  ];

  const themes = [
    { id: "midnight", name: "Midnight Zero-Gravity", desc: tr("Obsidian dark glass with electric blue accents", "زجاج داكن مع لمسات زرقاء"), badge: "Default", bg: "bg-[var(--color-surface-elevated)]" },
    { id: "crystal", name: "Crystal Light", desc: tr("Clean daylight surface with crisp contrast", "واجهة فاتحة نظيفة بتباين عالٍ"), badge: tr("Free", "مجاني"), bg: "bg-[var(--color-surface-elevated)]" },
    { id: "boutique", name: "Boutique Luxury", desc: tr("Warm editorial serif aesthetic", "تصميم فاخر بلمسات ذهبية"), badge: "Pro", bg: "bg-[var(--color-surface-elevated)]" },
  ];

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Presentation & Domain */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-3">
          <p className={eyebrow}>{tr("Storefront Experience", "تجربة المتجر الإلكتروني")}</p>
          <div role="radiogroup" className="grid grid-cols-2 gap-2.5">
            {modes.map((m) => {
              const on = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setMode(m.id)}
                  className={`text-start p-3 rounded-xl border transition-colors ${focusRing} ${
                    on
                      ? `${TONES[m.tone].box} border-[var(--color-primary-light)]`
                      : "bg-[var(--color-surface-elevated)] border-[var(--color-border-subtle)]"
                  }`}
                >
                  <span className="flex items-center justify-between mb-1.5">
                    <i className={`bi ${m.icon} ${TONES[m.tone].text}`} aria-hidden="true" />
                    <span className={`w-2 h-2 rounded-full ${TONES[m.tone].bg} ${on ? "opacity-100" : "opacity-0"}`} />
                  </span>
                  <span className="block text-xs font-bold text-[var(--color-text-primary)]">{m.title}</span>
                  <span className="block text-[10px] text-[var(--color-text-muted)] mt-1 leading-snug">{m.desc}</span>
                </button>
              );
            })}
          </div>

          <SettingRow
            title={tr("Universal Multi-Store FastCart", "السلة الموحدة لمتاجر ماتجر")}
            desc={tr(
              "Allow shoppers to combine items from your store inside the Matager universal cart.",
              "اسمح للعملاء بالطلب من متجرك ضمن سلة ماتجر الموحدة.",
            )}
            checked={universalCart}
            onChange={setUniversalCart}
          />
        </div>

        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-3">
          <p className={eyebrow}>{tr("Domain & Live Storefront URL", "النطاق ورابط المتجر المباشر")}</p>

          <label className="block">
            <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
              {tr("Subdomain or Custom Domain", "النطاق الفرعي أو النطاق الخاص")}
            </span>
            <input
              type="text"
              dir="ltr"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="mystore.matager.com"
              className={`${inputCls} text-start`}
            />
          </label>

          <div className="p-3 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] uppercase font-bold text-[var(--color-text-muted)]">
                {tr("Live Storefront Endpoint", "رابط المتجر الفعلي")}
              </p>
              <p dir="ltr" className="text-xs font-bold text-[var(--color-primary-light)] truncate">
                {storefrontHref}
              </p>
            </div>
            <Link href={storefrontHref} target="_blank" className={`${btnGhost} shrink-0`}>
              <span>{tr("Preview", "معاينة")}</span>
              <i className="bi bi-box-arrow-up-right text-[10px]" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      {/* Storefront Theme & Brand Accent */}
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-4">
        <p className={eyebrow}>{tr("Storefront Visual Theme & Branding", "قالب المتجر والهوية البصرية")}</p>
        <div role="radiogroup" className="grid gap-3 sm:grid-cols-3">
          {themes.map((th) => {
            const on = theme === th.id;
            return (
              <button
                key={th.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setTheme(th.id)}
                className={`relative text-start p-3.5 rounded-xl border-2 min-h-[96px] flex flex-col justify-end transition-colors ${th.bg} ${focusRing} ${
                  on ? "border-[var(--color-primary-light)]" : "border-transparent"
                }`}
              >
                <span className="text-xs font-bold text-white">{th.name}</span>
                <span className="text-[10px] text-white/70 mt-0.5">{th.desc}</span>
                <span className="absolute top-2.5 end-2.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-white/15 text-white">
                  {on ? tr("Active", "مفعّل") : th.badge}
                </span>
              </button>
            );
          })}
        </div>

        <div className={`pt-3 border-t ${divider} grid gap-3 sm:grid-cols-2`}>
          <label className="block">
            <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
              {tr("Brand Accent Color", "اللون الرئيسي للعلامة التجارية")}
            </span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                className="w-10 h-9 rounded-lg border border-[var(--color-border-subtle)] bg-transparent cursor-pointer"
              />
              <input
                type="text"
                dir="ltr"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                className={`${inputCls} flex-1`}
              />
            </div>
          </label>

          <label className="block">
            <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
              {tr("Storefront WhatsApp Support Number", "رقم واتساب خدمة عملاء المتجر")}
            </span>
            <input
              type="tel"
              dir="ltr"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="+20 100 000 0000"
              className={inputCls}
            />
          </label>
        </div>

        <div className={`pt-3 border-t ${divider} space-y-2.5`}>
          <SettingRow
            title={tr("Promotional Announcement Bar", "شريط الإعلانات الترويجي")}
            desc={tr(
              "Show a top banner above your storefront header for offers or shipping notices.",
              "عرض شريط إعلاني أعلى المتجر للعروض أو تنبيهات الشحن.",
            )}
            checked={announcementEnabled}
            onChange={setAnnouncementEnabled}
          />
          {announcementEnabled && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={announcementEn}
                onChange={(e) => setAnnouncementEn(e.target.value)}
                placeholder={tr("English announcement text", "نص الإعلان بالإنجليزية")}
                className={inputCls}
              />
              <input
                type="text"
                dir="rtl"
                value={announcementAr}
                onChange={(e) => setAnnouncementAr(e.target.value)}
                placeholder={tr("Arabic announcement text", "نص الإعلان بالعربية")}
                className={inputCls}
              />
            </div>
          )}
        </div>
      </div>

      {/* Online Payments, Carriers & Delivery Zones */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-3">
          <p className={eyebrow}>{tr("Online Checkout Payments & Carriers", "الدفع الإلكتروني وشركات الشحن")}</p>

          <div className="space-y-2">
            {(
              [
                ["cod", tr("Cash on Delivery (COD)", "الدفع عند الاستلام (COD)"), tr("Collect cash upon courier delivery", "تحصيل نقدي عبر مندوب الشحن")],
                ["kashier", tr("Kashier Cards & Online Payment", "الدفع بالبطاقات عبر كاشير (Kashier)"), tr("Visa, Mastercard & Meeza via signed HPP", "فيزا وماستركارد وميزة بربط آمن")],
                ["wallet", tr("Mobile Wallets", "المحافظ الإلكترونية"), tr("Vodafone Cash & Orange Cash via Kashier", "فودافون كاش وأورنج كاش عبر كاشير")],
                ["instapay", tr("InstaPay Manual Transfer", "تحويل إنستاباي (مراجعة يدوية)"), tr("Requires merchant confirmation before marking paid", "يتطلب تأكيد التاجر قبل اعتماد السداد")],
                ["bankTransfer", tr("Bank Transfer", "التحويل البنكي"), tr("Customer provides transfer reference for review", "يرسل العميل مرجع التحويل للمراجعة")],
              ] as const
            ).map(([key, title, desc]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--color-text-primary)]">{title}</p>
                  <p className="text-[10px] text-[var(--color-text-muted)]">{desc}</p>
                </div>
                <Switch
                  checked={onlinePayments[key]}
                  onChange={(v) => setOnlinePayments((p) => ({ ...p, [key]: v }))}
                  label={title}
                />
              </div>
            ))}
          </div>

          <div className={`pt-3 border-t ${divider} space-y-2`}>
            <p className="text-xs font-bold text-[var(--color-text-primary)]">
              {tr("Integrated Shipping Carriers", "شركات الشحن المفعّلة")}
            </p>
            {(
              [
                ["bosta", "BS", "bg-[var(--color-status-orange-bg)] text-[var(--color-status-orange)]", "Bosta", tr("Next-day domestic Egypt courier", "شحن محلي سريع داخل مصر")],
                ["aramex", "AR", "bg-[var(--color-status-red-bg)] text-[var(--color-status-red)]", "Aramex", tr("Domestic & MENA regional express", "شحن محلي وإقليمي للشرق الأوسط")],
                ["dhl", "DH", "bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)]", "DHL Express", tr("International priority shipping", "شحن دولي سريع")],
              ] as const
            ).map(([key, code, tone, title, desc]) => (
              <div
                key={key}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]"
              >
                <span className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-[10px] font-bold ${tone}`}>
                  {code}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[var(--color-text-primary)]">{title}</p>
                  <p className="text-[10px] text-[var(--color-text-muted)] truncate">{desc}</p>
                </div>
                <Switch
                  checked={carriers[key]}
                  onChange={(v) => setCarriers((c) => ({ ...c, [key]: v }))}
                  label={title}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Editable Delivery Zones */}
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className={eyebrow}>{tr("Delivery Zones & Shipping Fees", "مناطق التوصيل وأسعار الشحن")}</p>
          </div>

          <label className="block">
            <span className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
              {tr(`Free Shipping Threshold (${currency})`, `الحد الأدنى للشحن المجاني (${currency})`)}
            </span>
            <input
              type="number"
              dir="ltr"
              min={0}
              value={freeShippingMin}
              onChange={(e) => setFreeShippingMin(e.target.value)}
              placeholder="0 = disabled"
              className={`${inputCls} text-start font-mono`}
            />
          </label>

          <div className="space-y-2">
            {zones.map((z) => (
              <div
                key={z.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">{z.name}</p>
                  <p className="text-[10px] text-[var(--color-text-muted)]">{z.eta}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold font-mono text-[var(--color-primary-light)]">
                    {z.fee.toLocaleString()} {currency}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveZone(z.id)}
                    className={btnIconDanger}
                    aria-label={tr("Remove zone", "حذف المنطقة")}
                  >
                    <i className="bi bi-trash3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Add Zone Row */}
          <div className={`pt-3 border-t ${divider} grid grid-cols-1 sm:grid-cols-[1.4fr_0.8fr_0.9fr_auto] gap-2`}>
            <input
              type="text"
              value={newZoneName}
              onChange={(e) => setNewZoneName(e.target.value)}
              placeholder={tr("Zone name (e.g. Upper Egypt)", "اسم المنطقة (مثال: الصعيد)")}
              className={inputCls}
            />
            <input
              type="number"
              dir="ltr"
              min={0}
              value={newZoneFee}
              onChange={(e) => setNewZoneFee(e.target.value)}
              placeholder={currency}
              className={`${inputCls} text-start font-mono`}
            />
            <input
              type="text"
              value={newZoneEta}
              onChange={(e) => setNewZoneEta(e.target.value)}
              placeholder="2-3 days"
              className={inputCls}
            />
            <button type="button" onClick={handleAddZone} className={btnGhost}>
              <i className="bi bi-plus-lg" aria-hidden="true" />
              <span>{tr("Add", "إضافة")}</span>
            </button>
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
              {tr("Updates your live storefront and invalidates public cache automatically.", "يحدّث المتجر الإلكتروني فوراً.")}
            </p>
          )}
        </div>
        <button type="submit" disabled={saving} className={btnPrimary}>
          <i className={`bi ${saving ? "bi-arrow-repeat animate-spin" : "bi-check2-circle"}`} aria-hidden="true" />
          <span>{saving ? tr("Saving...", "جاري الحفظ...") : tr("Save Storefront & Delivery", "حفظ المتجر والشحن")}</span>
        </button>
      </div>
    </form>
  );
};
