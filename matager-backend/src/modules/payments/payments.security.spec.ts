import { ForbiddenException } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PaymentStatus, UserRole } from '../../common/enums/domain.enums';

describe('PaymentsService (IDOR & Access Control)', () => {
  const buildService = () => {
    const mockFirestore: any = {
      getById: jest.fn(async (col: string, id: string) => {
        if (col === 'Payment' && id === 'pay_1') {
          return { id: 'pay_1', storeId: 'store_owner_A', status: PaymentStatus.CAPTURED, amount: 500 };
        }
        if (col === 'Store' && id === 'store_owner_A') {
          return { id: 'store_owner_A', ownerId: 'user_A' };
        }
        return null;
      }),
      query: jest.fn(async () => []),
      runTransaction: jest.fn(async (fn: any) => fn({ update: jest.fn() })),
      collection: jest.fn(() => ({ doc: jest.fn(() => ({})) })),
    };
    return new PaymentsService(mockFirestore, {} as any);
  };

  it('blocks unauthorized user from reading another store payment (IDOR)', async () => {
    const service = buildService();
    await expect(
      service.getPaymentForUser(
        { id: 'user_B', email: 'b@test.com', name: 'B', role: UserRole.STORE_OWNER },
        'pay_1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows store owner to read their own store payment', async () => {
    const service = buildService();
    const res = await service.getPaymentForUser(
      { id: 'user_A', email: 'a@test.com', name: 'A', role: UserRole.STORE_OWNER },
      'pay_1',
    );
    expect(res.id).toBe('pay_1');
  });

  it('blocks unauthorized user from refunding another store payment', async () => {
    const service = buildService();
    await expect(
      service.refundPayment(
        { id: 'user_B', email: 'b@test.com', name: 'B', role: UserRole.STORE_OWNER },
        'pay_1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
