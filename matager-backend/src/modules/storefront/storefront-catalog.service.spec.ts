import { StorefrontCatalogService } from './services/storefront-catalog.service';

describe('StorefrontCatalogService (Discovery, Arabic Search & Server Checkout Quote)', () => {
  const sampleStore = {
    id: 'store_eg_1',
    name: 'Nile Tech',
    currency: 'EGP',
    taxRate: 14,
    status: 'ACTIVE',
    fulfillmentConfig: {
      freeShippingThreshold: 2000,
      onlinePayments: { cod: true, kashier: true, wallet: true, codFee: 20 },
      deliveryZones: [
        { id: 'cairo', name: 'Cairo & Giza', governorates: ['Cairo', 'القاهرة'], fee: 60, eta: '24-48h', codAllowed: true },
      ],
    },
  };

  const sampleProducts = [
    {
      id: 'p1',
      storeId: 'store_eg_1',
      slug: 'iphone-15',
      name: 'Apple iPhone 15',
      nameAr: 'أيفون ١٥',
      sku: 'APL-15',
      brand: 'Apple',
      category: 'Phones',
      price: 1000,
      promoDiscountPercent: 10,
      stockQty: 4,
      sellingChannel: 'BOTH',
      isActive: true,
      variants: [{ id: 'v1', color: 'Black', size: '128GB', price: 1000, stockQty: 4 }],
    },
    {
      id: 'p2',
      storeId: 'store_eg_1',
      slug: 'pos-only-cable',
      name: 'POS Only Cable',
      sku: 'CBL-POS',
      category: 'Accessories',
      price: 100,
      stockQty: 20,
      sellingChannel: 'POS',
      isActive: true,
    },
    {
      id: 'p3',
      storeId: 'store_eg_1',
      slug: 'draft-watch',
      name: 'Draft Watch',
      sku: 'WTC-DRF',
      category: 'Watches',
      price: 500,
      stockQty: 5,
      isDraft: true,
      sellingChannel: 'BOTH',
    },
  ];

  const makeService = () => {
    const mockFirestore: any = {
      query: jest.fn(async () => sampleProducts),
      getById: jest.fn(async (_col: string, id: string) => sampleProducts.find((p) => p.id === id) || null),
    };
    const mockResolver: any = {
      resolvePublicStore: jest.fn(async () => ({ store: sampleStore, features: { 'storefront.enabled': true } })),
    };
    const mockDiscounts: any = {
      validateCode: jest.fn(async (_sid: string, code: string) => ({
        valid: true,
        promoCodeId: 'promo_1',
        code,
        discountType: 'FIXED_AMOUNT',
        discountValue: 100,
        discountAmount: 100,
      })),
    };
    return new StorefrontCatalogService(mockFirestore, mockResolver, mockDiscounts);
  };

  it('excludes POS-only and draft products and matches Arabic queries accurately', async () => {
    const service = makeService();
    const res = await service.listProducts('store_eg_1', { q: 'ايفون 15', page: 1, limit: 20 });
    expect(res.items).toHaveLength(1);
    expect(res.items[0].id).toBe('p1');
    expect(res.facets.categories).toEqual(['Phones']);
  });

  it('computes server-authoritative checkout quote with shipping, COD fee, VAT, and price-change warning', async () => {
    const service = makeService();
    const quote = await service.calculateCheckoutQuote('store_eg_1', {
      items: [{ productId: 'p1', variantId: 'v1', quantity: 1, clientUnitPrice: 1 }],
      promoCode: 'SAVE100',
      governorate: 'القاهرة',
      paymentMethod: 'Cash on Delivery',
    });

    // Server effective price: 1000 * 0.9 = 900; promo: -100 => taxable = 800; VAT 14% = 112; shipping = 60; COD = 20 => 992
    expect(quote.subtotal).toBe(900);
    expect(quote.discountAmount).toBe(100);
    expect(quote.taxAmount).toBe(112);
    expect(quote.shippingFee).toBe(60);
    expect(quote.codFee).toBe(20);
    expect(quote.totalAmount).toBe(992);
    expect(quote.warnings.some((w) => w.type === 'PRICE_CHANGED')).toBe(true);
  });
});
