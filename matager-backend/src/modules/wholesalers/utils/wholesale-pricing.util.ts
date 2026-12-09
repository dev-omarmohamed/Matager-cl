import { BadRequestException } from '@nestjs/common';
import {
  MarketplaceConfig,
  PriceTier,
  WholesaleOffer,
  WholesaleProduct,
  WholesaleVariant,
} from '../wholesalers.types';
import { WholesaleOfferStatus } from '../wholesalers.enums';

export interface ResolvedUnitPrice {
  baseUnitPrice: number;
  appliedUnitPrice: number;
  pricingSource: 'BASE' | 'TIER' | 'OFFER';
  appliedTier: PriceTier | null;
  appliedOfferId: string | null;
  discountPerUnit: number;
  lineSubtotal: number;
  effectiveMoq: number;
  stepMultiple: number;
  unitsPerPack: number;
}

export interface CommissionCalculation {
  commissionRate: number;
  commissionAmount: number;
  supplierPayableAmount: number;
}

export function roundMoney(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Validates wholesale volume pricing tiers:
 * - Every minQty > 0 and price > 0
 * - Strictly ascending minQty
 * - Strictly descending price
 */
export function validatePricingTiers(tiers: PriceTier[]): void {
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    if (!Number.isFinite(t.minQty) || t.minQty <= 0 || !Number.isFinite(t.price) || t.price <= 0) {
      throw new BadRequestException('Tier quantity and price must be greater than 0');
    }
    if (i > 0) {
      const prev = tiers[i - 1];
      if (t.minQty <= prev.minQty) {
        throw new BadRequestException('Tier quantities must be strictly ascending');
      }
      if (t.price >= prev.price) {
        throw new BadRequestException('Tier prices must be strictly descending');
      }
    }
  }
}

/**
 * Resolves the applicable volume tier price for a given quantity.
 */
export function computeTierPrice(basePrice: number, tiers: PriceTier[] | undefined, qty: number): number {
  if (!Array.isArray(tiers) || tiers.length === 0) return roundMoney(basePrice);
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
  let applicable = basePrice;
  for (const tier of sorted) {
    if (qty >= tier.minQty) {
      applicable = tier.price;
    }
  }
  return roundMoney(applicable);
}

export function findApplicableTier(tiers: PriceTier[] | undefined, qty: number): PriceTier | null {
  if (!Array.isArray(tiers) || tiers.length === 0) return null;
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
  let matched: PriceTier | null = null;
  for (const tier of sorted) {
    if (qty >= tier.minQty) {
      matched = tier;
    }
  }
  return matched;
}

/**
 * Validates MOQ, max order quantity, and packaging step multiple.
 */
export function validateWholesaleQuantity(params: {
  qty: number;
  moq: number;
  stepMultiple?: number;
  maxOrderQty?: number | null;
  availableStock: number;
  productName?: string;
}): void {
  const { qty, moq, maxOrderQty, availableStock, productName } = params;
  const step = Math.max(1, Math.floor(params.stepMultiple || 1));
  const label = productName ? ` for "${productName}"` : '';

  if (!Number.isInteger(qty) || qty <= 0) {
    throw new BadRequestException(`Quantity${label} must be a positive integer`);
  }
  if (qty < Math.max(1, moq)) {
    throw new BadRequestException(`Minimum order quantity${label} is ${moq}`);
  }
  if (step > 1 && qty % step !== 0) {
    throw new BadRequestException(`Quantity${label} must be ordered in multiples of ${step}`);
  }
  if (maxOrderQty && qty > maxOrderQty) {
    throw new BadRequestException(`Maximum order quantity${label} is ${maxOrderQty}`);
  }
  if (qty > availableStock) {
    throw new BadRequestException(
      `Insufficient stock${label}. Requested ${qty}, available ${availableStock}`,
    );
  }
}

export function isOfferActiveForBuyer(
  offer: WholesaleOffer | null | undefined,
  buyerStoreId?: string,
  nowMs = Date.now(),
): boolean {
  if (!offer) return false;
  if (offer.status !== WholesaleOfferStatus.ACTIVE) return false;
  const starts = Date.parse(offer.startsAt);
  const ends = Date.parse(offer.endsAt);
  if (Number.isFinite(starts) && nowMs < starts) return false;
  if (Number.isFinite(ends) && nowMs > ends) return false;
  if (
    Array.isArray(offer.targetStoreIds) &&
    offer.targetStoreIds.length > 0 &&
    (!buyerStoreId || !offer.targetStoreIds.includes(buyerStoreId))
  ) {
    return false;
  }
  return true;
}

/**
 * Authoritative backend price resolution with explicit precedence:
 * 1. Eligible active offer (if better or explicit offer applied and qty >= offer.moq)
 * 2. Volume tier pricing (variant tiers or product tiers)
 * 3. Base wholesale price
 */
export function resolveWholesaleLinePricing(params: {
  product: WholesaleProduct;
  variant?: WholesaleVariant | null;
  qty: number;
  activeOffer?: WholesaleOffer | null;
  buyerStoreId?: string;
  nowMs?: number;
}): ResolvedUnitPrice {
  const { product, variant, qty, activeOffer, buyerStoreId, nowMs = Date.now() } = params;
  const baseUnitPrice = roundMoney(variant ? variant.basePrice : product.basePrice);
  const tiers = (variant?.tiers && variant.tiers.length > 0 ? variant.tiers : product.tiers) || [];
  const baseMoq = Math.max(1, Number(variant ? variant.moq : product.moq || 1));
  const stepMultiple = Math.max(1, Number(product.stepMultiple || 1));
  const unitsPerPack = Math.max(1, Number(variant?.unitsPerPack || product.unitsPerPack || 1));

  const tierPrice = computeTierPrice(baseUnitPrice, tiers, qty);
  const appliedTier = findApplicableTier(tiers, qty);

  let appliedUnitPrice = tierPrice;
  let pricingSource: 'BASE' | 'TIER' | 'OFFER' = appliedTier ? 'TIER' : 'BASE';
  let appliedOfferId: string | null = null;
  let effectiveMoq = baseMoq;

  if (isOfferActiveForBuyer(activeOffer, buyerStoreId, nowMs) && activeOffer) {
    const offerMoq = Math.max(baseMoq, Number(activeOffer.moq || 1));
    if (qty >= offerMoq) {
      let offerUnitPrice = baseUnitPrice;
      if (Array.isArray(activeOffer.tiers) && activeOffer.tiers.length > 0) {
        offerUnitPrice = computeTierPrice(
          activeOffer.promoPrice ?? baseUnitPrice,
          activeOffer.tiers,
          qty,
        );
      } else if (activeOffer.promoPrice && activeOffer.promoPrice > 0) {
        offerUnitPrice = roundMoney(activeOffer.promoPrice);
      }
      if (offerUnitPrice <= appliedUnitPrice) {
        appliedUnitPrice = offerUnitPrice;
        pricingSource = 'OFFER';
        appliedOfferId = activeOffer.id;
        effectiveMoq = offerMoq;
      }
    }
  }

  const discountPerUnit = roundMoney(Math.max(0, baseUnitPrice - appliedUnitPrice));
  const lineSubtotal = roundMoney(appliedUnitPrice * qty);

  return {
    baseUnitPrice,
    appliedUnitPrice,
    pricingSource,
    appliedTier: pricingSource === 'TIER' ? appliedTier : null,
    appliedOfferId,
    discountPerUnit,
    lineSubtotal,
    effectiveMoq,
    stepMultiple,
    unitsPerPack,
  };
}

/**
 * Calculates platform commission using explicit precedence:
 * Supplier override > Category override > Global default, clamped by min/max limits.
 */
export function calculateMarketplaceCommission(params: {
  subtotal: number;
  config: MarketplaceConfig;
  supplierCommissionOverride?: number | null;
  categoryId?: string | null;
}): CommissionCalculation {
  const { subtotal, config, supplierCommissionOverride, categoryId } = params;
  let rate = Number(config.defaultCommissionRate ?? 0);

  if (categoryId && Array.isArray(config.categories)) {
    const cat = config.categories.find((c) => c.id === categoryId || c.name === categoryId);
    if (cat && typeof cat.commissionRateOverride === 'number' && cat.commissionRateOverride >= 0) {
      rate = cat.commissionRateOverride;
    }
  }
  if (typeof supplierCommissionOverride === 'number' && supplierCommissionOverride >= 0) {
    rate = supplierCommissionOverride;
  }

  let amount = roundMoney((subtotal * rate) / 100);
  if (config.minCommissionAmount > 0 && subtotal > 0) {
    amount = Math.max(amount, roundMoney(config.minCommissionAmount));
  }
  if (typeof config.maxCommissionAmount === 'number' && config.maxCommissionAmount > 0) {
    amount = Math.min(amount, roundMoney(config.maxCommissionAmount));
  }
  amount = Math.min(amount, roundMoney(subtotal));

  return {
    commissionRate: rate,
    commissionAmount: amount,
    supplierPayableAmount: roundMoney(subtotal - amount),
  };
}

/**
 * Calculates configurable VAT from backend MarketplaceConfig.
 */
export function calculateWholesaleTax(subtotalAfterDiscount: number, config: MarketplaceConfig): {
  taxRate: number;
  taxAmount: number;
} {
  if (!config.vatEnabled || !config.defaultVatRate || config.defaultVatRate <= 0) {
    return { taxRate: 0, taxAmount: 0 };
  }
  const taxRate = Number(config.defaultVatRate);
  const taxAmount = roundMoney((Math.max(0, subtotalAfterDiscount) * taxRate) / 100);
  return { taxRate, taxAmount };
}
