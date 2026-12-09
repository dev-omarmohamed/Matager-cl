import * as crypto from 'crypto';
import { hmacSha256Base64Url, timingSafeEqualHex } from '../../../common/utils/crypto.util';
import {
  BarcodeEntityType,
  BarcodeFormat,
  SignedQrPayload,
} from '../barcode.types';

export interface BarcodeValidationResult {
  valid: boolean;
  format: BarcodeFormat;
  normalizedCode: string;
  error?: string;
}

/**
 * Normalizes a scanned or typed barcode/QR string safely without mutating case-sensitive QR tokens.
 */
export function normalizeCode(raw: string, format?: BarcodeFormat): string {
  const trimmed = String(raw || '')
    .replace(/[\r\n\t\x00-\x1F\x7F]/g, '')
    .trim();
  if (!trimmed) return '';
  if (format === 'QR' || trimmed.startsWith('MTG1.') || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (format === 'EAN13' || format === 'EAN8' || format === 'UPCA' || format === 'UPCE' || format === 'ITF14') {
    return trimmed.replace(/[\s-]/g, '');
  }
  if (format === 'CODE39') {
    return trimmed.toUpperCase();
  }
  return trimmed;
}

/**
 * GS1 Modulo-10 check digit calculation (used for EAN-13, EAN-8, UPC-A, ITF-14).
 * Weights alternate 3 and 1 starting from the rightmost payload digit.
 */
export function computeGs1CheckDigit(digitsWithoutCheck: string): number {
  let sum = 0;
  let weight = 3;
  for (let i = digitsWithoutCheck.length - 1; i >= 0; i--) {
    const digit = digitsWithoutCheck.charCodeAt(i) - 48;
    sum += digit * weight;
    weight = weight === 3 ? 1 : 3;
  }
  return (10 - (sum % 10)) % 10;
}

export function verifyGs1CheckDigit(fullDigits: string): boolean {
  if (!/^\d+$/.test(fullDigits) || fullDigits.length < 2) return false;
  const payload = fullDigits.slice(0, -1);
  const expected = computeGs1CheckDigit(payload);
  const actual = Number(fullDigits[fullDigits.length - 1]);
  return expected === actual;
}

/**
 * Expands an 8-digit UPC-E (numberSystem + 6 digits + checkDigit) to 12-digit UPC-A for checksum validation.
 */
export function expandUpcEToUpcA(upce: string): string | null {
  if (!/^\d{8}$/.test(upce)) return null;
  const ns = upce[0];
  if (ns !== '0' && ns !== '1') return null;
  const d1 = upce[1];
  const d2 = upce[2];
  const d3 = upce[3];
  const d4 = upce[4];
  const d5 = upce[5];
  const d6 = upce[6];
  const check = upce[7];

  let manufacturer: string;
  let item: string;
  if (d6 === '0' || d6 === '1' || d6 === '2') {
    manufacturer = `${d1}${d2}${d6}00`;
    item = `00${d3}${d4}${d5}`;
  } else if (d6 === '3') {
    manufacturer = `${d1}${d2}${d3}00`;
    item = `000${d4}${d5}`;
  } else if (d6 === '4') {
    manufacturer = `${d1}${d2}${d3}${d4}0`;
    item = `0000${d5}`;
  } else {
    manufacturer = `${d1}${d2}${d3}${d4}${d5}`;
    item = `0000${d6}`;
  }
  return `${ns}${manufacturer}${item}${check}`;
}

export function validateBarcodeValue(
  rawCode: string,
  format: BarcodeFormat,
): BarcodeValidationResult {
  const code = normalizeCode(rawCode, format);
  if (!code) {
    return { valid: false, format, normalizedCode: '', error: 'Barcode value cannot be empty.' };
  }

  switch (format) {
    case 'EAN13': {
      if (!/^\d{13}$/.test(code)) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'EAN-13 must contain exactly 13 numeric digits.',
        };
      }
      if (!verifyGs1CheckDigit(code)) {
        const expected = computeGs1CheckDigit(code.slice(0, 12));
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: `Invalid EAN-13 check digit (expected ${expected}).`,
        };
      }
      return { valid: true, format, normalizedCode: code };
    }

    case 'EAN8': {
      if (!/^\d{8}$/.test(code)) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'EAN-8 must contain exactly 8 numeric digits.',
        };
      }
      if (!verifyGs1CheckDigit(code)) {
        const expected = computeGs1CheckDigit(code.slice(0, 7));
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: `Invalid EAN-8 check digit (expected ${expected}).`,
        };
      }
      return { valid: true, format, normalizedCode: code };
    }

    case 'UPCA': {
      if (!/^\d{12}$/.test(code)) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'UPC-A must contain exactly 12 numeric digits.',
        };
      }
      if (!verifyGs1CheckDigit(code)) {
        const expected = computeGs1CheckDigit(code.slice(0, 11));
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: `Invalid UPC-A check digit (expected ${expected}).`,
        };
      }
      return { valid: true, format, normalizedCode: code };
    }

    case 'UPCE': {
      const expanded = expandUpcEToUpcA(code);
      if (!expanded) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'UPC-E must be 8 digits starting with 0 or 1.',
        };
      }
      if (!verifyGs1CheckDigit(expanded)) {
        const expected = computeGs1CheckDigit(expanded.slice(0, 11));
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: `Invalid UPC-E check digit (expected ${expected}).`,
        };
      }
      return { valid: true, format, normalizedCode: code };
    }

    case 'ITF14': {
      if (!/^\d{14}$/.test(code)) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'ITF-14 must contain exactly 14 numeric digits.',
        };
      }
      if (!verifyGs1CheckDigit(code)) {
        const expected = computeGs1CheckDigit(code.slice(0, 13));
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: `Invalid ITF-14 check digit (expected ${expected}).`,
        };
      }
      return { valid: true, format, normalizedCode: code };
    }

    case 'CODE39': {
      if (code.length < 1 || code.length > 48) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'Code 39 must be between 1 and 48 characters.',
        };
      }
      if (!/^[0-9A-Z\-. $/+%]+$/.test(code)) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'Code 39 supports only 0-9, A-Z, space, and - . $ / + %.',
        };
      }
      return { valid: true, format, normalizedCode: code };
    }

    case 'CODE128': {
      if (code.length < 1 || code.length > 80) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'Code 128 must be between 1 and 80 ASCII characters.',
        };
      }
      if (!/^[\x20-\x7E]+$/.test(code)) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'Code 128 supports printable ASCII characters only.',
        };
      }
      return { valid: true, format, normalizedCode: code };
    }

    case 'GS1_128': {
      if (!/^(\(\d{2,4}\)[^()]+)+$/.test(code)) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'GS1-128 must use valid Application Identifiers, e.g. (01)01234567890128(10)BATCH1.',
        };
      }
      const gtinMatch = code.match(/\(01\)(\d{14})/);
      if (gtinMatch && !verifyGs1CheckDigit(gtinMatch[1])) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'GS1-128 AI (01) GTIN-14 has an invalid check digit.',
        };
      }
      return { valid: true, format, normalizedCode: code };
    }

    case 'QR': {
      if (code.length > 2048) {
        return {
          valid: false,
          format,
          normalizedCode: code,
          error: 'QR payload exceeds maximum length of 2048 characters.',
        };
      }
      return { valid: true, format, normalizedCode: code };
    }
  }
}

/**
 * Auto-detects the most likely barcode format from a raw scanned string.
 */
export function detectBarcodeFormat(rawCode: string): BarcodeFormat | 'UNKNOWN' {
  const code = normalizeCode(rawCode);
  if (!code) return 'UNKNOWN';
  if (code.startsWith('MTG1.') || /^https?:\/\//i.test(code)) return 'QR';
  if (/^(\(\d{2,4}\)[^()]+)+$/.test(code)) return 'GS1_128';
  if (/^\d{14}$/.test(code) && verifyGs1CheckDigit(code)) return 'ITF14';
  if (/^\d{13}$/.test(code) && verifyGs1CheckDigit(code)) return 'EAN13';
  if (/^\d{12}$/.test(code) && verifyGs1CheckDigit(code)) return 'UPCA';
  if (/^\d{8}$/.test(code)) {
    if (verifyGs1CheckDigit(code)) return 'EAN8';
    const expanded = expandUpcEToUpcA(code);
    if (expanded && verifyGs1CheckDigit(expanded)) return 'UPCE';
  }
  if (/^[0-9A-Z\-. $/+%]{1,48}$/.test(code)) return 'CODE128';
  if (/^[\x20-\x7E]{1,80}$/.test(code)) return 'CODE128';
  return 'UNKNOWN';
}

function randomDigits(length: number): string {
  let out = '';
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    out += String(bytes[i] % 10);
  }
  return out;
}

/**
 * Generates a valid, format-compliant internal barcode string.
 * Uses GS1 in-store circulation prefixes (200-299 for EAN-13, 20-29 for EAN-8, 2 for UPC-A).
 */
export function generateValidBarcodeValue(
  format: Exclude<BarcodeFormat, 'QR'>,
  opts?: { prefix?: string; batch?: string },
): string {
  switch (format) {
    case 'EAN13': {
      const prefix = (opts?.prefix && /^\d{2,4}$/.test(opts.prefix)) ? opts.prefix : '200';
      const body = `${prefix}${randomDigits(12 - prefix.length)}`;
      return `${body}${computeGs1CheckDigit(body)}`;
    }
    case 'EAN8': {
      const prefix = (opts?.prefix && /^\d{2}$/.test(opts.prefix)) ? opts.prefix : '20';
      const body = `${prefix}${randomDigits(7 - prefix.length)}`;
      return `${body}${computeGs1CheckDigit(body)}`;
    }
    case 'UPCA': {
      const body = `2${randomDigits(10)}`;
      return `${body}${computeGs1CheckDigit(body)}`;
    }
    case 'UPCE': {
      // Number system 0, d6=5..9 encodes 5-digit manufacturer + 1-digit item cleanly
      const d1to5 = randomDigits(5);
      const d6 = String(5 + (crypto.randomBytes(1)[0] % 5));
      const upcaBody = `0${d1to5}0000${d6}`;
      const check = computeGs1CheckDigit(upcaBody);
      return `0${d1to5}${d6}${check}`;
    }
    case 'ITF14': {
      const indicator = '1';
      const body = `${indicator}200${randomDigits(9)}`;
      return `${body}${computeGs1CheckDigit(body)}`;
    }
    case 'GS1_128': {
      const gtin14 = generateValidBarcodeValue('ITF14');
      const batch = (opts?.batch || crypto.randomBytes(3).toString('hex')).toUpperCase().replace(/[^A-Z0-9]/g, '');
      return `(01)${gtin14}(10)${batch}`;
    }
    case 'CODE39': {
      const prefix = (opts?.prefix || 'MTG').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6) || 'MTG';
      const token = crypto.randomBytes(4).toString('hex').toUpperCase();
      return `${prefix}-${token}`;
    }
    case 'CODE128':
    default: {
      const prefix = (opts?.prefix || 'MTG').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6) || 'MTG';
      const token = crypto.randomBytes(5).toString('hex').toUpperCase();
      return `${prefix}-${token}`;
    }
  }
}

/**
 * Signs a compact, tamper-evident, tenant-bound internal QR token:
 * `MTG1.<base64url(json)>.<hmac256_prefix_22chars>`
 * Never embeds sensitive credentials or PII.
 */
export function buildSignedQrToken(
  params: {
    storeId: string;
    entityType: BarcodeEntityType;
    entityId: string;
    productId?: string;
    variantId?: string;
    expiresInSeconds?: number;
  },
  secret?: string,
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SignedQrPayload = {
    v: 1,
    s: params.storeId,
    t: params.entityType,
    id: params.entityId,
    iat: nowSec,
    ...(params.productId ? { p: params.productId } : {}),
    ...(params.variantId ? { vid: params.variantId } : {}),
    ...(params.expiresInSeconds ? { exp: nowSec + params.expiresInSeconds } : {}),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = hmacSha256Base64Url(`MTG1.${encoded}`, secret).slice(0, 24);
  return `MTG1.${encoded}.${sig}`;
}

export function verifySignedQrToken(
  token: string,
  expectedStoreId?: string,
  secret?: string,
): { valid: boolean; payload?: SignedQrPayload; error?: string } {
  const trimmed = String(token || '').trim();
  if (!trimmed.startsWith('MTG1.')) {
    return { valid: false, error: 'Not a Matager signed QR token.' };
  }
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'MTG1') {
    return { valid: false, error: 'Malformed QR token.' };
  }
  const [, encoded, providedSig] = parts;
  const expectedSig = hmacSha256Base64Url(`MTG1.${encoded}`, secret).slice(0, 24);
  if (!timingSafeEqualHex(providedSig, expectedSig)) {
    return { valid: false, error: 'Invalid or tampered QR signature.' };
  }

  let payload: SignedQrPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedQrPayload;
  } catch {
    return { valid: false, error: 'Corrupted QR payload.' };
  }

  if (payload.v !== 1 || !payload.s || !payload.t || !payload.id) {
    return { valid: false, error: 'Incomplete QR payload.' };
  }

  if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) {
    return { valid: false, error: 'QR code has expired.' };
  }

  if (expectedStoreId && payload.s !== expectedStoreId) {
    return { valid: false, error: 'QR code belongs to a different store.' };
  }

  return { valid: true, payload };
}
