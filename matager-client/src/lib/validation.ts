/**
 * Centralized Bilingual (EN / AR) Input Validation Utilities for Matager Client
 *
 * Used across Auth, Store Onboarding, Wholesaler Onboarding, Dashboard CRUD,
 * Storefront Checkout, Media Uploads, and Admin Store Provisioning.
 */

export type ValidationLocale = "en" | "ar";

export interface ValidationResult<T extends string = string> {
  valid: boolean;
  errors: Partial<Record<T, string>>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EGYPT_PHONE_RE = /^((\+20|0020)|0)?1[0125]\d{8}$/;
const INTL_PHONE_RE = /^\+?[0-9]{7,15}$/;
const DOMAIN_RE = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;

export function msg(locale: ValidationLocale, en: string, ar: string): string {
  return locale === "ar" ? ar : en;
}

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

/**
 * Validates Egyptian mobile numbers as well as international phone numbers
 * across all 22 Arab countries supported by Matager.
 */
export function isValidPhone(phone: string, dialCode?: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, "").trim();
  if (!cleaned) return false;
  if (dialCode === "+20" || cleaned.startsWith("+20") || cleaned.startsWith("0020")) {
    const digits = cleaned.replace(/^(\+20|0020)/, "");
    return EGYPT_PHONE_RE.test(cleaned) || /^1[0125]\d{8}$/.test(digits);
  }
  return INTL_PHONE_RE.test(cleaned);
}

export function isValidPassword(password: string, minLength = 8): boolean {
  return password.length >= minLength;
}

export function isValidDomain(domain: string): boolean {
  const cleaned = domain.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  return DOMAIN_RE.test(cleaned);
}

export function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateImageUpload(
  file: File,
  locale: ValidationLocale = "en",
  maxMb = 10,
): string | null {
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) {
    return msg(
      locale,
      "Only JPG, PNG, and WebP images are supported.",
      "يُسمح فقط بصور JPG و PNG و WebP.",
    );
  }
  if (file.size > maxMb * 1024 * 1024) {
    return msg(
      locale,
      `Image must be smaller than ${maxMb}MB.`,
      `يجب أن يكون حجم الصورة أقل من ${maxMb} ميجابايت.`,
    );
  }
  return null;
}

export function validateStorefrontCheckout(
  input: {
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    shippingAddress: string;
    itemsCount: number;
  },
  locale: ValidationLocale = "en",
): ValidationResult<"customerName" | "customerPhone" | "customerEmail" | "shippingAddress" | "items"> {
  const errors: Partial<
    Record<"customerName" | "customerPhone" | "customerEmail" | "shippingAddress" | "items", string>
  > = {};

  if (!input.customerName.trim() || input.customerName.trim().length < 2) {
    errors.customerName = msg(
      locale,
      "Please enter your full name (at least 2 characters).",
      "يرجى إدخال الاسم الكامل (حرفان على الأقل).",
    );
  }

  if (!isValidPhone(input.customerPhone)) {
    errors.customerPhone = msg(
      locale,
      "Please enter a valid mobile number.",
      "يرجى إدخال رقم هاتف صحيح.",
    );
  }

  if (input.customerEmail && input.customerEmail.trim() && !isValidEmail(input.customerEmail)) {
    errors.customerEmail = msg(
      locale,
      "Please enter a valid email address.",
      "يرجى إدخال بريد إلكتروني صحيح.",
    );
  }

  if (!input.shippingAddress.trim() || input.shippingAddress.trim().length < 5) {
    errors.shippingAddress = msg(
      locale,
      "Please provide a complete delivery address.",
      "يرجى إدخال عنوان توصيل كامل.",
    );
  }

  if (input.itemsCount <= 0) {
    errors.items = msg(
      locale,
      "Your cart is empty.",
      "سلة التسوق فارغة.",
    );
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateAdminProvisionStore(
  input: {
    storeName: string;
    ownerName: string;
    email: string;
    password: string;
    phone?: string;
    commissionRate?: number;
  },
  locale: ValidationLocale = "en",
): ValidationResult<"storeName" | "ownerName" | "email" | "password" | "phone" | "commissionRate"> {
  const errors: Partial<
    Record<"storeName" | "ownerName" | "email" | "password" | "phone" | "commissionRate", string>
  > = {};

  if (!input.storeName.trim() || input.storeName.trim().length < 2) {
    errors.storeName = msg(locale, "Store name is required (min 2 chars).", "اسم المتجر مطلوب.");
  }
  if (!input.ownerName.trim() || input.ownerName.trim().length < 2) {
    errors.ownerName = msg(locale, "Owner name is required (min 2 chars).", "اسم المالك مطلوب.");
  }
  if (!isValidEmail(input.email)) {
    errors.email = msg(locale, "Valid owner email is required.", "البريد الإلكتروني غير صحيح.");
  }
  if (!isValidPassword(input.password, 8)) {
    errors.password = msg(
      locale,
      "Password must be at least 8 characters.",
      "كلمة المرور يجب أن تكون 8 أحرف على الأقل.",
    );
  }
  if (input.phone && input.phone.trim() && !isValidPhone(input.phone)) {
    errors.phone = msg(locale, "Invalid phone number format.", "رقم الهاتف غير صحيح.");
  }
  if (
    typeof input.commissionRate === "number" &&
    (Number.isNaN(input.commissionRate) || input.commissionRate < 0 || input.commissionRate > 50)
  ) {
    errors.commissionRate = msg(
      locale,
      "Commission rate must be between 0% and 50%.",
      "نسبة العمولة يجب أن تكون بين 0% و 50%.",
    );
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateDiscountInput(
  input: {
    code: string;
    type: "percentage" | "fixed" | "free_shipping";
    value: number;
    maxUsage?: number;
    minOrderAmount?: number;
  },
  locale: ValidationLocale = "en",
): ValidationResult<"code" | "value" | "maxUsage" | "minOrderAmount"> {
  const errors: Partial<Record<"code" | "value" | "maxUsage" | "minOrderAmount", string>> = {};
  if (!input.code.trim() || input.code.trim().length < 2) {
    errors.code = msg(locale, "Promo code must be at least 2 characters.", "كود الخصم يجب أن يكون حرفين على الأقل.");
  }
  if (input.type === "percentage" && (input.value <= 0 || input.value > 100)) {
    errors.value = msg(locale, "Percentage discount must be between 1% and 100%.", "نسبة الخصم يجب أن تكون بين 1% و 100%.");
  } else if (input.type === "fixed" && input.value <= 0) {
    errors.value = msg(locale, "Fixed discount must be greater than 0.", "قيمة الخصم يجب أن تكون أكبر من 0.");
  }
  if (typeof input.maxUsage === "number" && input.maxUsage < 1) {
    errors.maxUsage = msg(locale, "Usage limit must be at least 1.", "حد الاستخدام يجب أن يكون 1 على الأقل.");
  }
  if (typeof input.minOrderAmount === "number" && input.minOrderAmount < 0) {
    errors.minOrderAmount = msg(locale, "Minimum order cannot be negative.", "الحد الأدنى للطلب لا يمكن أن يكون سالباً.");
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
