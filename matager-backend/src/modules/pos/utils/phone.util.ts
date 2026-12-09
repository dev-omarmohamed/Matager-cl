/**
 * Egyptian & International phone number normalization for POS Customer CRM.
 * Handles formats such as:
 *   01012345678, +201012345678, 00201012345678, 201012345678, 010-1234-5678,
 *   and international numbers (+966..., +971..., etc.).
 */

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function toAsciiDigits(raw: string): string {
  return String(raw || '').replace(/[٠-٩]/g, (d) => ARABIC_DIGITS[d] ?? d);
}

export function normalizePhoneNumber(raw?: string | null): string {
  if (!raw) return '';
  const ascii = toAsciiDigits(raw).trim();
  if (!ascii) return '';

  const hasPlus = ascii.startsWith('+');
  const digits = ascii.replace(/[^\d]/g, '');
  if (!digits) return '';

  // Handle 00-prefixed international numbers
  if (digits.startsWith('00') && digits.length > 4) {
    const intl = digits.slice(2);
    if (intl.startsWith('2001') && intl.length === 13) {
      return `+20${intl.slice(3)}`;
    }
    return `+${intl}`;
  }

  // Egyptian mobile: 010, 011, 012, 015 (11 digits)
  if (/^01[0125]\d{8}$/.test(digits)) {
    return `+20${digits.slice(1)}`;
  }

  // Egyptian mobile without leading 0: 10/11/12/15 (10 digits)
  if (!hasPlus && /^1[0125]\d{8}$/.test(digits)) {
    return `+20${digits}`;
  }

  // Egyptian mobile with country code: 2010... (12 digits) or 20010... (13 digits)
  if (/^201[0125]\d{8}$/.test(digits)) {
    return `+${digits}`;
  }
  if (/^2001[0125]\d{8}$/.test(digits)) {
    return `+20${digits.slice(3)}`;
  }

  // Egyptian landline with leading 0 (e.g. 02xxxxxxxx, 03xxxxxxx)
  if (!hasPlus && /^0[2-9]\d{7,8}$/.test(digits)) {
    return `+20${digits.slice(1)}`;
  }

  // Other international numbers
  if (hasPlus || digits.length >= 10) {
    return `+${digits}`;
  }

  return digits;
}

export function isValidEgyptianOrIntlPhone(raw?: string | null): boolean {
  const normalized = normalizePhoneNumber(raw);
  if (!normalized) return false;
  // Egyptian mobile +201[0125]xxxxxxxx
  if (/^\+201[0125]\d{8}$/.test(normalized)) return true;
  // Egyptian landline +20[2-9]xxxxxxx(x)
  if (/^\+20[2-9]\d{7,8}$/.test(normalized)) return true;
  // General E.164 international number (8-15 digits)
  return /^\+\d{8,15}$/.test(normalized);
}
