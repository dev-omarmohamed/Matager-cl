import { BadRequestException } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { PaymentsService } from '../payments/payments.service';
import { KashierService } from '../payments/kashier.service';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';

describe('Business Logic & Payment Hardening', () => {
  it('prevents stock overselling when duplicate productId line items appear in one order', async () => {
    const prodData = {
      id: 'prod_1',
      storeId: 'store_1',
      name: 'Cotton Hoodie',
      sku: 'HD-01',
      price: 500,
      stockQty: 5,
      deletedAt: null,
    };

    const firestore: any = {
      getById: jest.fn().mockImplementation((col: string) => {
        if (col === FIRESTORE_COLLECTIONS.STORES) {
          return Promise.resolve({ id: 'store_1', name: 'Test Store', currency: 'EGP' });
        }
        if (col === FIRESTORE_COLLECTIONS.PRODUCTS) {
          return Promise.resolve(prodData);
        }
        return Promise.resolve(null);
      }),
      findOne: jest.fn().mockResolvedValue(null),
      collection: jest.fn().mockReturnValue({
        doc: jest.fn().mockImplementation((id?: string) => ({ id: id || 'doc_new' })),
      }),
      runTransaction: jest.fn().mockImplementation(async (fn: any) =>
        fn({
          get: jest.fn().mockResolvedValue({ exists: true, data: () => prodData }),
          update: jest.fn(),
          set: jest.fn(),
        }),
      ),
    };

    const service = new OrdersService(
      firestore,
      { validateCode: jest.fn() } as any,
      { sendOrderConfirmationEmail: jest.fn() } as any,
    );

    // 4 + 4 = 8 requested, but only 5 in stock -> must reject!
    await expect(
      service.createStorefrontOrder('store_1', {
        customerName: 'Test Buyer',
        customerPhone: '01012345678',
        shippingAddress: 'Cairo, Egypt',
        paymentMethod: 'COD',
        items: [
          { productId: 'prod_1', title: 'Cotton Hoodie', quantity: 4, unitPrice: 500 },
          { productId: 'prod_1', title: 'Cotton Hoodie', quantity: 4, unitPrice: 500 },
        ],
      } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects untrusted redirectUrl origins on PaymentsService.initiatePayment (Open Redirect protection)', async () => {
    const config: any = {
      get: (key: string, def?: any) => {
        if (key === 'FRONTEND_URL') return 'https://matager.com';
        if (key === 'CORS_ORIGINS') return 'https://matager.com,http://localhost:3000';
        return def;
      },
    };
    const firestore: any = {
      findOne: jest.fn().mockResolvedValue(null),
      getById: jest.fn().mockResolvedValue({
        id: 'ord_1',
        orderNumber: 'ORD-1001',
        storeId: 'store_1',
        totalAmount: 1000,
        currency: 'EGP',
      }),
      create: jest.fn(),
    };
    const kashier = new KashierService(config);
    const service = new PaymentsService(firestore, kashier, config);

    await expect(
      service.initiatePayment({
        orderId: 'ord_1',
        provider: 'KASHIER',
        redirectUrl: 'https://evil-phishing.example.com/steal',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
