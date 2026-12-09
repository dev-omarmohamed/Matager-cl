/**
 * Integer-piastre (minor unit × 100) financial math utilities to eliminate
 * IEEE-754 floating-point drift across POS line items, VAT, split payments,
 * refunds, and shift reconciliation.
 */

export type CashRoundingMode = 'NONE' | 'NEAREST_0_25' | 'NEAREST_0_50' | 'NEAREST_1_00';

export function toMinorUnits(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromMinorUnits(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / 100;
}

export function roundMoney(amount: number): number {
  return fromMinorUnits(toMinorUnits(amount));
}

export function sumMoney(values: number[]): number {
  const totalMinor = values.reduce((acc, v) => acc + toMinorUnits(Number(v || 0)), 0);
  return fromMinorUnits(totalMinor);
}

export function subtractMoney(a: number, b: number): number {
  return fromMinorUnits(toMinorUnits(a) - toMinorUnits(b));
}

export function multiplyMoney(unitPrice: number, quantity: number): number {
  if (!Number.isFinite(unitPrice) || !Number.isFinite(quantity)) return 0;
  return fromMinorUnits(Math.round(toMinorUnits(unitPrice) * quantity));
}

export function normalizeTaxRate(rawRate: unknown, currency = 'EGP'): number {
  if (typeof rawRate === 'number' && Number.isFinite(rawRate) && rawRate >= 0) {
    return rawRate > 1 ? Math.min(rawRate, 100) / 100 : rawRate;
  }
  const cur = String(currency || 'EGP').toUpperCase();
  if (cur === 'SAR') return 0.15;
  if (cur === 'AED' || cur === 'OMR' || cur === 'BHD') return 0.05;
  if (cur === 'KWD' || cur === 'QAR') return 0;
  return 0.14; // Egyptian VAT default (14%)
}

export function calculateTaxBreakdown(
  taxableAmount: number,
  taxRate: number,
  taxInclusive: boolean,
): { netAmount: number; taxAmount: number; grossAmount: number } {
  const safeRate = Math.max(0, Number.isFinite(taxRate) ? taxRate : 0);
  const baseMinor = Math.max(0, toMinorUnits(taxableAmount));

  if (safeRate === 0 || baseMinor === 0) {
    const val = fromMinorUnits(baseMinor);
    return { netAmount: val, taxAmount: 0, grossAmount: val };
  }

  if (taxInclusive) {
    const netMinor = Math.round(baseMinor / (1 + safeRate));
    const taxMinor = baseMinor - netMinor;
    return {
      netAmount: fromMinorUnits(netMinor),
      taxAmount: fromMinorUnits(taxMinor),
      grossAmount: fromMinorUnits(baseMinor),
    };
  }

  const taxMinor = Math.round(baseMinor * safeRate);
  return {
    netAmount: fromMinorUnits(baseMinor),
    taxAmount: fromMinorUnits(taxMinor),
    grossAmount: fromMinorUnits(baseMinor + taxMinor),
  };
}

export function applyCashRounding(
  amount: number,
  mode: CashRoundingMode = 'NONE',
): { roundedTotal: number; roundingAdjustment: number } {
  const minor = toMinorUnits(amount);
  let step = 1;
  if (mode === 'NEAREST_0_25') step = 25;
  else if (mode === 'NEAREST_0_50') step = 50;
  else if (mode === 'NEAREST_1_00') step = 100;
  else return { roundedTotal: fromMinorUnits(minor), roundingAdjustment: 0 };

  const roundedMinor = Math.round(minor / step) * step;
  return {
    roundedTotal: fromMinorUnits(roundedMinor),
    roundingAdjustment: fromMinorUnits(roundedMinor - minor),
  };
}
