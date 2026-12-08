import { BadRequestException } from '@nestjs/common';
import { OrdersService } from './orders.service';

describe('OrdersService (Security & Pricing Integrity)', () => {
  it('blocks client-supplied unitPrice fallback on public storefront orders when product is missing', async () => {
    const mockFirestore: any = {
      getById: jest.fn(async (col: string, id: string) => {
        if (col === 'Store' && id === 'store_1') {
          return { id: 'store_1', currency: 'EGP', commissionRate: 5, deletedAt: null };
        }
        return null;
      }),
      findOne: jest.fn(async () => null),
      runTransaction: jest.fn(async (fn: any) => fn({ get: jest.fn(), set: jest.fn(), update: jest.fn() })),
      collection: jest.fn(() => ({ doc: jest.fn(() => ({ id: 'ord_1' })) })),
    };
    const mockDiscounts: any = { validateCode: jest.fn() };
    const mockMail: any = { sendOrderConfirmationEmail: jest.fn().mockResolvedValue({ sent: false }) };
    const service = new OrdersService(mockFirestore, mockDiscounts, mockMail);

    await expect(
      service.createStorefrontOrder('store_1', {
        customerName: 'Attacker',
        customerPhone: '01000000000',
        paymentMethod: 'Card',
        items: [{ title: 'Tampered Item', quantity: 1, unitPrice: 1 }],
      } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('sanitizes PII in public order tracking response', async () => {
    const mockFirestore: any = {
      findOne: jest.fn(async () => ({
        id: 'tx_1',
        orderNumber: 'ORD-123456-12',
        storeId: 'store_1',
        channel: 'ONLINE',
        status: 'ACCEPTED',
        paymentMethod: 'Kashier',
        paymentStatus: 'CAPTURED',
        currency: 'EGP',
        subtotal: 500,
        discountAmount: 0,
        taxAmount: 70,
        totalAmount: 570,
        customerEmail: 'secret@example.com',
        customerPhone: '+201012345678',
        shippingAddress: '123 Private St',
        items: [{ nameSnapshot: 'Sneaker', quantity: 1, unitPrice: 500, total: 500 }],
        createdAt: '2026-12-07T00:00:00.000Z',
        updatedAt: '2026-12-07T00:00:00.000Z',
      })),
      getById: jest.fn(async () => null),
    };
    const mockMail: any = { sendOrderConfirmationEmail: jest.fn().mockResolvedValue({ sent: false }) };
    const service = new OrdersService(mockFirestore, {} as any, mockMail);
    const tracked: any = await service.trackPublicOrder('ORD-123456-12');
    expect(tracked.orderNumber).toBe('ORD-123456-12');
    expect(tracked.status).toBe('ACCEPTED');
    expect(tracked.customerEmail).toBeUndefined();
    expect(tracked.customerPhone).toBeUndefined();
    expect(tracked.shippingAddress).toBeUndefined();
  });
});


