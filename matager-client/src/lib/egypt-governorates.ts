export interface EgyptCity {
  en: string;
  ar: string;
}

export interface EgyptGovernorate {
  id: string;
  en: string;
  ar: string;
  defaultZoneId: "cairo-giza" | "alex-delta" | "upper-egypt-sinai";
  cities: EgyptCity[];
}

export const EGYPT_GOVERNORATES: EgyptGovernorate[] = [
  {
    id: "cairo",
    en: "Cairo",
    ar: "القاهرة",
    defaultZoneId: "cairo-giza",
    cities: [
      { en: "Nasr City", ar: "مدينة نصر" },
      { en: "New Cairo", ar: "القاهرة الجديدة" },
      { en: "Maadi", ar: "المعادي" },
      { en: "Heliopolis", ar: "مصر الجديدة" },
      { en: "Zamalek", ar: "الزمالك" },
      { en: "Downtown", ar: "وسط البلد" },
      { en: "Shubra", ar: "شبرا" },
      { en: "Madinaty", ar: "مدينتي" },
      { en: "El Rehab", ar: "الرحاب" },
      { en: "Shorouk City", ar: "مدينة الشروق" },
      { en: "Helwan", ar: "حلوان" },
    ],
  },
  {
    id: "giza",
    en: "Giza",
    ar: "الجيزة",
    defaultZoneId: "cairo-giza",
    cities: [
      { en: "6th of October", ar: "السادس من أكتوبر" },
      { en: "Sheikh Zayed", ar: "الشيخ زايد" },
      { en: "Dokki", ar: "الدقي" },
      { en: "Mohandessin", ar: "المهندسين" },
      { en: "Haram", ar: "الهرم" },
      { en: "Faisal", ar: "فيصل" },
      { en: "Hadayek El Ahram", ar: "حدائق الأهرام" },
    ],
  },
  {
    id: "alexandria",
    en: "Alexandria",
    ar: "الإسكندرية",
    defaultZoneId: "alex-delta",
    cities: [
      { en: "Smouha", ar: "سموحة" },
      { en: "Stanley", ar: "ستانلي" },
      { en: "Sidi Gaber", ar: "سيدي جابر" },
      { en: "Miami", ar: "ميامي" },
      { en: "Montaza", ar: "المنتزه" },
      { en: "Gleem", ar: "جليم" },
      { en: "Agami", ar: "العجمي" },
    ],
  },
  { id: "qalyubia", en: "Qalyubia", ar: "القليوبية", defaultZoneId: "alex-delta", cities: [{ en: "Banha", ar: "بنها" }, { en: "Obour City", ar: "مدينة العبور" }, { en: "Shubra El Kheima", ar: "شبرا الخيمة" }] },
  { id: "dakahlia", en: "Dakahlia", ar: "الدقهلية", defaultZoneId: "alex-delta", cities: [{ en: "Mansoura", ar: "المنصورة" }, { en: "Talkha", ar: "طلخا" }, { en: "Mit Ghamr", ar: "ميت غمر" }] },
  { id: "sharqia", en: "Sharqia", ar: "الشرقية", defaultZoneId: "alex-delta", cities: [{ en: "Zagazig", ar: "الزقازيق" }, { en: "10th of Ramadan", ar: "العاشر من رمضان" }, { en: "Bilbeis", ar: "بلبيس" }] },
  { id: "gharbia", en: "Gharbia", ar: "الغربية", defaultZoneId: "alex-delta", cities: [{ en: "Tanta", ar: "طنطا" }, { en: "El Mahalla El Kubra", ar: "المحلة الكبرى" }, { en: "Kafr El Zayat", ar: "كفر الزيات" }] },
  { id: "monufia", en: "Monufia", ar: "المنوفية", defaultZoneId: "alex-delta", cities: [{ en: "Shibin El Kom", ar: "شبين الكوم" }, { en: "Sadat City", ar: "مدينة السادات" }, { en: "Menouf", ar: "منوف" }] },
  { id: "beheira", en: "Beheira", ar: "البحيرة", defaultZoneId: "alex-delta", cities: [{ en: "Damanhour", ar: "دمنهور" }, { en: "Kafr El Dawwar", ar: "كفر الدوار" }] },
  { id: "kafr-el-sheikh", en: "Kafr El-Sheikh", ar: "كفر الشيخ", defaultZoneId: "alex-delta", cities: [{ en: "Kafr El-Sheikh", ar: "كفر الشيخ" }, { en: "Desouk", ar: "دسوق" }] },
  { id: "damietta", en: "Damietta", ar: "دمياط", defaultZoneId: "alex-delta", cities: [{ en: "Damietta", ar: "دمياط" }, { en: "New Damietta", ar: "دمياط الجديدة" }, { en: "Ras El Bar", ar: "رأس البر" }] },
  { id: "port-said", en: "Port Said", ar: "بورسعيد", defaultZoneId: "alex-delta", cities: [{ en: "Port Said", ar: "بورسعيد" }, { en: "Port Fouad", ar: "بورفؤاد" }] },
  { id: "ismailia", en: "Ismailia", ar: "الإسماعيلية", defaultZoneId: "alex-delta", cities: [{ en: "Ismailia", ar: "الإسماعيلية" }, { en: "Fayed", ar: "فايد" }] },
  { id: "suez", en: "Suez", ar: "السويس", defaultZoneId: "alex-delta", cities: [{ en: "Suez", ar: "السويس" }, { en: "Ain Sokhna", ar: "العين السخنة" }] },
  { id: "fayoum", en: "Fayoum", ar: "الفيوم", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Fayoum", ar: "الفيوم" }, { en: "New Fayoum", ar: "الفيوم الجديدة" }] },
  { id: "beni-suef", en: "Beni Suef", ar: "بني سويف", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Beni Suef", ar: "بني سويف" }, { en: "New Beni Suef", ar: "بني سويف الجديدة" }] },
  { id: "minya", en: "Minya", ar: "المنيا", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Minya", ar: "المنيا" }, { en: "New Minya", ar: "المنيا الجديدة" }, { en: "Mallawi", ar: "ملوي" }] },
  { id: "asyut", en: "Asyut", ar: "أسيوط", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Asyut", ar: "أسيوط" }, { en: "New Asyut", ar: "أسيوط الجديدة" }] },
  { id: "sohag", en: "Sohag", ar: "سوهاج", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Sohag", ar: "سوهاج" }, { en: "Akhmim", ar: "أخميم" }] },
  { id: "qena", en: "Qena", ar: "قنا", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Qena", ar: "قنا" }, { en: "Nag Hammadi", ar: "نجع حمادي" }] },
  { id: "luxor", en: "Luxor", ar: "الأقصر", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Luxor", ar: "الأقصر" }, { en: "Esna", ar: "إسنا" }] },
  { id: "aswan", en: "Aswan", ar: "أسوان", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Aswan", ar: "أسوان" }, { en: "Kom Ombo", ar: "كوم أمبو" }] },
  { id: "red-sea", en: "Red Sea", ar: "البحر الأحمر", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Hurghada", ar: "الغردقة" }, { en: "El Gouna", ar: "الجونة" }, { en: "Safaga", ar: "سفاجا" }] },
  { id: "matrouh", en: "Matrouh", ar: "مطروح", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Marsa Matrouh", ar: "مرسى مطروح" }, { en: "New Alamein", ar: "العلمين الجديدة" }] },
  { id: "new-valley", en: "New Valley", ar: "الوادي الجديد", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Kharga", ar: "الخارجة" }, { en: "Dakhla", ar: "الداخلة" }] },
  { id: "north-sinai", en: "North Sinai", ar: "شمال سيناء", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Arish", ar: "العريش" }] },
  { id: "south-sinai", en: "South Sinai", ar: "جنوب سيناء", defaultZoneId: "upper-egypt-sinai", cities: [{ en: "Sharm El Sheikh", ar: "شرم الشيخ" }, { en: "Dahab", ar: "دهب" }] },
];

/**
 * Formats a merchant phone number into an international WhatsApp digit string
 * (auto-prepending Egypt +20 for local 01x mobile numbers).
 * Returns null if no valid phone number is configured.
 */
export function buildWhatsAppUrl(rawPhone?: string | null, message?: string): string | null {
  if (!rawPhone) return null;
  let digits = String(rawPhone).replace(/\D+/g, "");
  if (digits.length < 8) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = `2${digits}`;
  else if (digits.startsWith("1") && digits.length === 10) digits = `20${digits}`;
  const encodedMsg = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits}${encodedMsg}`;
}

export function formatStorefrontPrice(
  amount: number,
  currency = "EGP",
  locale: "en" | "ar" = "ar",
): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = safe.toLocaleString(locale === "ar" ? "ar-EG" : "en-EG");
  const cur = String(currency || "EGP").toUpperCase();
  if (locale === "ar" && cur === "EGP") return `${formatted} ج.م`;
  return `${formatted} ${cur}`;
}
