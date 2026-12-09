import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { sha256Hex } from '../../common/utils/crypto.util';
import { StorefrontCustomerService } from './services/storefront-customer.service';
import { StorefrontEngagementService } from './services/storefront-engagement.service';

describe('Storefront Security & Customer Journeys', () => {
  const storeA = {
    id: 'store_a',
    currency: 'EGP',
    storefrontConfig: { allowCustomerCancellation: true, returnWindowDays: 14 },
  };

  it('blocks unauthorized guest cancellation without valid token or matching phone', async () => {
    const mockFirestore: any = {
      findOne: jest.fn(async () => ({
        id: 'ord_1',
        orderNumber: 'ORD-100001-11',
        storeId: 'store_a',
        status: 'PENDING',
        customerPhone: '+201012345678',
        guestAccessTokenHash: sha256Hex('valid_secret_token'),
      })),
      getById: jest.fn(async () => null),
    };
    const mockResolver: any = { resolvePublicStore: jest.fn(async () => ({ store: storeA, features: {} })) };
    const mockOrders: any = { updateStatus: jest.fn() };

    const service = new StorefrontCustomerService(mockFirestore, mockResolver, mockOrders);

    await expect(
      service.cancelOrder('store_a', 'ORD-100001-11', { guestAccessToken: 'wrong_token' }),
    ).rejects.toThrow(ForbiddenException);
    expect(mockOrders.updateStatus).not.toHaveBeenCalled();
  });

  it('allows guest cancellation with valid guestAccessToken on PENDING order and rejects SHIPPED order', async () => {
    let orderStatus = 'PENDING';
    const mockFirestore: any = {
      findOne: jest.fn(async () => ({
        id: 'ord_1',
        orderNumber: 'ORD-100001-11',
        storeId: 'store_a',
        status: orderStatus,
        guestAccessTokenHash: sha256Hex('valid_secret_token'),
      })),
      getById: jest.fn(async () => null),
      update: jest.fn(async () => undefined),
    };
    const mockResolver: any = { resolvePublicStore: jest.fn(async () => ({ store: storeA, features: {} })) };
    const mockOrders: any = { updateStatus: jest.fn(async () => ({ status: 'CANCELLED' })) };

    const service = new StorefrontCustomerService(mockFirestore, mockResolver, mockOrders);
    const res = await service.cancelOrder('store_a', 'ORD-100001-11', {
      guestAccessToken: 'valid_secret_token',
      reason: 'Changed mind',
    });
    expect(res.cancelled).toBe(true);
    expect(mockOrders.updateStatus).toHaveBeenCalledWith('store_a', 'ord_1', 'CANCELLED');

    orderStatus = 'SHIPPED';
    await expect(
      service.cancelOrder('store_a', 'ORD-100001-11', { guestAccessToken: 'valid_secret_token' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('revalidates prices, caps stock, and removes unavailable products during guest-to-auth cart merge', async () => {
    const mockFirestore: any = {
      getById: jest.fn(async (col: string, id: string) => {
        if (col === 'StorefrontCart') {
          return { items: [{ productId: 'p1', quantity: 2, unitPriceSnapshot: 500 }] };
        }
        if (col === 'Product' && id === 'p1') {
          return { id: 'p1', storeId: 'store_a', name: 'Sneaker', price: 600, stockQty: 3, sellingChannel: 'BOTH' };
        }
        if (col === 'Product' && id === 'p_deleted') {
          return { id: 'p_deleted', storeId: 'store_a', name: 'Old', price: 100, stockQty: 5, deletedAt: '2026-01-01' };
        }
        return null;
      }),
      set: jest.fn(async () => undefined),
    };
    const mockResolver: any = { resolvePublicStore: jest.fn(async () => ({ store: storeA, features: {} })) };
    const service = new StorefrontCustomerService(mockFirestore, mockResolver, {} as any);

    const merged = await service.mergeGuestCart('store_a', 'user_1', [
      { productId: 'p1', quantity: 5, unitPriceSnapshot: 500 },
      { productId: 'p_deleted', quantity: 1 },
    ]);

    expect(merged.items).toHaveLength(1);
    expect(merged.items[0].quantity).toBe(3); // Capped to available stock
    expect(merged.items[0].unitPrice).toBe(600); // Updated to live server price
    expect(merged.notices.some((n) => n.type === 'QUANTITY_CAPPED')).toBe(true);
    expect(merged.notices.some((n) => n.type === 'REMOVED')).toBe(true);
  });

  it('marks reviews from actual purchasers as verifiedPurchase=true and APPROVED', async () => {
    const createdReviews: any[] = [];
    const mockFirestore: any = {
      getById: jest.fn(async () => ({ id: 'p1', storeId: 'store_a', name: 'Lamp', deletedAt: null })),
      query: jest.fn(async (col: string) => {
        if (col === 'Transaction') {
          return [
            {
              id: 'o1',
              orderNumber: 'ORD-555',
              storeId: 'store_a',
              status: 'DELIVERED',
              customerId: 'user_1',
              items: [{ productId: 'p1', quantity: 1 }],
            },
          ];
        }
        return createdReviews;
      }),
      create: jest.fn(async (_col: string, data: any) => {
        const doc = { id: 'rev_1', ...data };
        createdReviews.push(doc);
        return doc;
      }),
      update: jest.fn(async () => undefined),
    };
    const mockResolver: any = { resolvePublicStore: jest.fn(async () => ({ store: storeA, features: {} })) };
    const service = new StorefrontEngagementService(mockFirestore, mockResolver);

    const rev: any = await service.createProductReview(
      'store_a',
      'p1',
      { rating: 5, title: 'Great quality', body: 'Fast delivery in Cairo!' },
      { id: 'user_1', name: 'Ahmed' },
    );

    expect(rev.verifiedPurchase).toBe(true);
    expect(rev.status).toBe('APPROVED');
  });
});
