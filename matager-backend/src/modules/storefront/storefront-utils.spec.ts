import { normalizeSearchText, scoreProductMatch } from './utils/arabic-search.util';
import {
  isProductStorefrontVisible,
  isStorePubliclyActive,
  sanitizePublicProduct,
  sanitizePublicStore,
} from './utils/storefront-sanitizer.util';
import { calculateStorefrontShippingAndPayments } from './utils/shipping-calculator.util';

describe('Storefront Utilities (Arabic Search, Sanitization & Egyptian Shipping)', () => {
  describe('Arabic search normalization & scoring', () => {
    it('normalizes Alef variants, Teh Marbuta, Alef Maksura, tashkeel, and Eastern digits', () => {
      expect(normalizeSearchText('أحذِيَة رِياضِيّة ١٢٣')).toBe('احذيه رياضيه 123');
      expect(normalizeSearchText('إلكترونيات على مَدى')).toBe('الكترونيات علي مدي');
    });

    it('matches Arabic and English product names, SKUs, and brands accurately', () => {
      const prod = {
        name: 'Apple iPhone 15 Pro',
        nameAr: 'أيفون ١٥ برو ماكس',
        sku: 'IPH-15-PRO',
        brand: 'Apple',
        category: 'Smartphones',
        stockQty: 5,
      };
      expect(scoreProductMatch(prod, 'ايفون 15')).toBeGreaterThan(0);
      expect(scoreProductMatch(prod, 'IPH-15-PRO')).toBeGreaterThan(100);
      expect(scoreProductMatch(prod, 'samsung')).toBe(0);
    });
  });

  describe('Public store & product sanitizers (Tenant & Privacy Boundary)', () => {
    it('strips sensitive merchant financial and internal fields from public store payloads', () => {
      const rawStore = {
        id: 'store_1',
        name: 'Peacock Boutique',
        status: 'ACTIVE',
        currency: 'EGP',
        ownerId: 'secret_owner_uid',
        commissionRate: 7.5,
        gmv30d: 450000,
        orders30d: 320,
        posConfig: { pinRequired: true, secret: 'abc' },
        kycStatus: 'VERIFIED',
        storefrontConfig: { theme: 'boutique', brandColor: '#111827' },
      };

      const pub: any = sanitizePublicStore(rawStore);
      expect(pub.id).toBe('store_1');
      expect(pub.name).toBe('Peacock Boutique');
      expect(pub.storefrontConfig.theme).toBe('boutique');
      expect(pub.ownerId).toBeUndefined();
      expect(pub.commissionRate).toBeUndefined();
      expect(pub.gmv30d).toBeUndefined();
      expect(pub.orders30d).toBeUndefined();
      expect(pub.posConfig).toBeUndefined();
      expect(pub.kycStatus).toBeUndefined();
    });

    it('strips costPrice, minSellingPrice, damagedStockQty, and internal notes from public products', () => {
      const rawProd = {
        id: 'prod_1',
        storeId: 'store_1',
        name: 'Leather Jacket',
        price: 2000,
        promoDiscountPercent: 10,
        costPrice: 750,
        minSellingPrice: 1200,
        damagedStockQty: 3,
        notes: 'Supplier margin 60%',
        stockQty: 8,
        sellingChannel: 'BOTH',
      };

      const pub: any = sanitizePublicProduct(rawProd, 'EGP');
      expect(pub.effectivePrice).toBe(1800);
      expect(pub.originalPrice).toBe(2000);
      expect(pub.costPrice).toBeUndefined();
      expect(pub.minSellingPrice).toBeUndefined();
      expect(pub.damagedStockQty).toBeUndefined();
      expect(pub.notes).toBeUndefined();
    });

    it('rejects suspended stores and POS-only or draft products', () => {
      expect(isStorePubliclyActive({ id: 's1', status: 'SUSPENDED' })).toBe(false);
      expect(isStorePubliclyActive({ id: 's2', status: 'ACTIVE', deletedAt: '2026-01-01' })).toBe(false);
      expect(isStorePubliclyActive({ id: 's3', status: 'ACTIVE' })).toBe(true);

      expect(isProductStorefrontVisible({ id: 'p1', isDraft: true })).toBe(false);
      expect(isProductStorefrontVisible({ id: 'p2', isActive: false })).toBe(false);
      expect(isProductStorefrontVisible({ id: 'p3', sellingChannel: 'POS' })).toBe(false);
      expect(isProductStorefrontVisible({ id: 'p4', sellingChannel: 'STOREFRONT' })).toBe(true);
    });
  });

  describe('Egyptian shipping, free-shipping threshold & COD eligibility calculator', () => {
    const store = {
      fulfillmentConfig: {
        freeShippingThreshold: 1500,
        onlinePayments: {
          cod: true,
          kashier: true,
          wallet: true,
          instapay: true,
          codFee: 25,
          codMaxAmount: 5000,
        },
        deliveryZones: [
          { id: 'cairo-giza', name: 'Cairo & Giza', governorates: ['Cairo', 'Giza', 'القاهرة'], fee: 65, eta: '24-48h', codAllowed: true },
          { id: 'alex', name: 'Alexandria', governorates: ['Alexandria', 'الإسكندرية'], fee: 85, eta: '2-3 days', codAllowed: true },
        ],
      },
    };

    it('matches Arabic governorate name and adds COD fee when COD is selected', () => {
      const res = calculateStorefrontShippingAndPayments({
        store,
        subtotalAfterDiscount: 800,
        allItemsFreeDelivery: false,
        promoIsFreeShipping: false,
        governorate: 'القاهرة',
        paymentMethod: 'Cash on Delivery',
      });
      expect(res.zoneId).toBe('cairo-giza');
      expect(res.shippingFee).toBe(65);
      expect(res.codFee).toBe(25);
      expect(res.freeShippingApplied).toBe(false);
      expect(res.freeShippingRemaining).toBe(700);
    });

    it('applies free shipping when threshold or FREE_SHIPPING promo is met', () => {
      const byThreshold = calculateStorefrontShippingAndPayments({
        store,
        subtotalAfterDiscount: 1600,
        allItemsFreeDelivery: false,
        promoIsFreeShipping: false,
        governorate: 'Alexandria',
        paymentMethod: 'Card',
      });
      expect(byThreshold.shippingFee).toBe(0);
      expect(byThreshold.freeShippingApplied).toBe(true);
      expect(byThreshold.freeShippingReason).toBe('THRESHOLD');
      expect(byThreshold.codFee).toBe(0);

      const byPromo = calculateStorefrontShippingAndPayments({
        store,
        subtotalAfterDiscount: 400,
        allItemsFreeDelivery: false,
        promoIsFreeShipping: true,
        governorate: 'Alexandria',
        paymentMethod: 'Card',
      });
      expect(byPromo.shippingFee).toBe(0);
      expect(byPromo.freeShippingReason).toBe('PROMO_CODE');
    });

    it('disables COD when order exceeds merchant codMaxAmount', () => {
      const res = calculateStorefrontShippingAndPayments({
        store,
        subtotalAfterDiscount: 6000,
        allItemsFreeDelivery: false,
        promoIsFreeShipping: false,
        governorate: 'Cairo',
        paymentMethod: 'Cash on Delivery',
      });
      const codMethod = res.availablePaymentMethods.find((m) => m.id === 'Cash on Delivery');
      expect(codMethod?.enabled).toBe(false);
    });
  });
});
