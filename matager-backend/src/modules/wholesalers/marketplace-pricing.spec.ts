import { BadRequestException } from '@nestjs/common';
import {
  calculateMarketplaceCommission,
  calculateWholesaleTax,
  computeTierPrice,
  resolveWholesaleLinePricing,
  validatePricingTiers,
  validateWholesaleQuantity,
} from './utils/wholesale-pricing.util';
import { DEFAULT_MARKETPLACE_CONFIG } from './utils/marketplace-defaults.util';
import { WholesaleOfferStatus, WholesaleOfferType } from './wholesalers.enums';
import { WholesaleOffer, WholesaleProduct } from './wholesalers.types';

describe('Wholesale Pricing Engine', () => {
  const sampleProduct: WholesaleProduct = {
    id: 'wh_1_SKU1',
    wholesalerId: 'wh_1',
    sku: 'SKU1',
    name: 'Premium Cooking Oil 1L (Carton of 12)',
    nameAr: 'زيت طهي فاخر 1 لتر (كرتونة 12 عبوة)',
    category: 'food-beverages',
    basePrice: 1000,
    msrp: 1250,
    moq: 5,
    unit: 'carton',
    unitsPerPack: 12,
    stepMultiple: 5,
    tiers: [
      { minQty: 10, price: 950 },
      { minQty: 25, price: 900 },
      { minQty: 50, price: 850 },
    ],
    stock: 100,
    status: 'active',
  };

  it('validates strictly ascending tier quantities and descending prices', () => {
    expect(() => validatePricingTiers(sampleProduct.tiers)).not.toThrow();
    expect(() =>
      validatePricingTiers([
        { minQty: 10, price: 900 },
        { minQty: 10, price: 850 },
      ]),
    ).toThrow(BadRequestException);
    expect(() =>
      validatePricingTiers([
        { minQty: 10, price: 900 },
        { minQty: 20, price: 950 },
      ]),
    ).toThrow(BadRequestException);
  });

  it('enforces MOQ, packaging step multiples, and stock limits', () => {
    expect(() =>
      validateWholesaleQuantity({
        qty: 3,
        moq: 5,
        stepMultiple: 5,
        availableStock: 100,
      }),
    ).toThrow(/Minimum order quantity/);

    expect(() =>
      validateWholesaleQuantity({
        qty: 7,
        moq: 5,
        stepMultiple: 5,
        availableStock: 100,
      }),
    ).toThrow(/multiples of 5/);

    expect(() =>
      validateWholesaleQuantity({
        qty: 120,
        moq: 5,
        stepMultiple: 5,
        availableStock: 100,
      }),
    ).toThrow(/Insufficient stock/);

    expect(() =>
      validateWholesaleQuantity({
        qty: 25,
        moq: 5,
        stepMultiple: 5,
        availableStock: 100,
      }),
    ).not.toThrow();
  });

  it('applies active eligible promotional offers over volume tiers when cheaper', () => {
    const activeOffer: WholesaleOffer = {
      id: 'off_1',
      wholesalerId: 'wh_1',
      title: 'Ramadan Bulk Deal',
      type: WholesaleOfferType.SEASONAL,
      productId: sampleProduct.id,
      moq: 10,
      promoPrice: 880,
      startsAt: new Date(Date.now() - 60_000).toISOString(),
      endsAt: new Date(Date.now() + 86_400_000).toISOString(),
      status: WholesaleOfferStatus.ACTIVE,
    };

    const resolvedOffer = resolveWholesaleLinePricing({
      product: sampleProduct,
      qty: 15,
      activeOffer,
      buyerStoreId: 'store_1',
    });
    expect(resolvedOffer.pricingSource).toBe('OFFER');
    expect(resolvedOffer.appliedUnitPrice).toBe(880);
    expect(resolvedOffer.lineSubtotal).toBe(13200);

    // Expired offer should fall back to volume tier
    const expiredOffer: WholesaleOffer = {
      ...activeOffer,
      endsAt: new Date(Date.now() - 10_000).toISOString(),
    };
    const resolvedTier = resolveWholesaleLinePricing({
      product: sampleProduct,
      qty: 15,
      activeOffer: expiredOffer,
      buyerStoreId: 'store_1',
    });
    expect(resolvedTier.pricingSource).toBe('TIER');
    expect(resolvedTier.appliedUnitPrice).toBe(950);
    expect(computeTierPrice(1000, sampleProduct.tiers, 55)).toBe(850);
  });

  it('calculates commission precedence (supplier > category > global) and configurable VAT', () => {
    const config = {
      ...DEFAULT_MARKETPLACE_CONFIG,
      defaultCommissionRate: 4,
      minCommissionAmount: 50,
      maxCommissionAmount: 500,
      vatEnabled: true,
      defaultVatRate: 14,
    };

    const comm = calculateMarketplaceCommission({
      subtotal: 10000,
      config,
      supplierCommissionOverride: 2.5,
    });
    expect(comm.commissionRate).toBe(2.5);
    expect(comm.commissionAmount).toBe(250);
    expect(comm.supplierPayableAmount).toBe(9750);

    const cappedComm = calculateMarketplaceCommission({
      subtotal: 50000,
      config,
    });
    expect(cappedComm.commissionAmount).toBe(500);

    const tax = calculateWholesaleTax(10000, config);
    expect(tax.taxRate).toBe(14);
    expect(tax.taxAmount).toBe(1400);
  });
});
