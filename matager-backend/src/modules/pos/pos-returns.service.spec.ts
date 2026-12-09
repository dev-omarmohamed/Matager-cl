import { BadRequestException, ConflictException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS, OrderStatus, UserRole } from '../../common/enums/domain.enums';
import { PosInventoryService } from './services/pos-inventory.service';
import { PosReturnsService } from './services/pos-returns.service';
import { DEFAULT_POS_SETTINGS } from './services/pos-settings.service';
import { PosActorContext } from './utils/pos-permissions.util';

describe('PosReturnsService', () => {
  let service: PosReturnsService;
  let db: Record<string, Record<string, any>>;

  const managerActor: PosActorContext = {
    user: { id: 'u-mgr', email: 'mgr@eg.com', name: 'Manager', role: UserRole.MANAGER },
    storeId: 'store-1',
    membership: { id: 'mgr-1', role: 'MANAGER' },
    effectiveRole: UserRole.MANAGER,
    actorId: 'mgr-1',
    actorName: 'Manager',
    isOwnerOrAdmin: false,
    isManagerOrAbove: true,
  };

  beforeEach(() => {
    db = {
      [FIRESTORE_COLLECTIONS.STORES]: {
        'store-1': { id: 'store-1', gmv30d: 1000, orders30d: 2 },
      },
      [FIRESTORE_COLLECTIONS.PRODUCTS]: {
        p1: { id: 'p1', storeId: 'store-1', name: 'Jacket', stockQty: 5, damagedStockQty: 0, deletedAt: null },
      },
      [FIRESTORE_COLLECTIONS.TRANSACTIONS]: {
        tx1: {
          id: 'tx1',
          orderNumber: 'POS-1001',
          storeId: 'store-1',
          branchId: 'br-1',
          terminalId: 'term-1',
          shiftId: 'shift-1',
          status: OrderStatus.COMPLETED,
          paymentMethod: 'CASH',
          currency: 'EGP',
          totalAmount: 456,
          returnedAmount: 0,
          returnedItems: [],
          items: [
            { productId: 'p1', nameSnapshot: 'Jacket', skuSnapshot: 'JKT-1', quantity: 2, unitPrice: 200, total: 456, conversionFactor: 1 },
          ],
        },
        txVoid: {
          id: 'txVoid',
          storeId: 'store-1',
          status: OrderStatus.VOIDED,
          items: [],
        },
      },
      [FIRESTORE_COLLECTIONS.POS_RETURNS]: {},
      [FIRESTORE_COLLECTIONS.INVENTORY_MOVEMENTS]: {},
      [FIRESTORE_COLLECTIONS.POS_IDEMPOTENCY]: {},
    };

    let seq = 1;
    const makeRef = (col: string, id: string) => ({ __col: col, id });
    const firestoreMock: any = {
      getById: jest.fn(async (col: string, id: string) => db[col]?.[id] || null),
      findOne: jest.fn(async () => null),
      collection: jest.fn((col: string) => ({ doc: (id?: string) => makeRef(col, id || `${col}_${seq++}`) })),
      runTransaction: jest.fn(async (fn: any) => {
        const tx = {
          get: async (ref: any) => {
            const data = db[ref.__col]?.[ref.id];
            return { exists: Boolean(data), data: () => data };
          },
          set: (ref: any, data: any) => {
            db[ref.__col] = db[ref.__col] || {};
            db[ref.__col][ref.id] = { ...data, id: ref.id };
          },
          update: (ref: any, patch: any) => {
            db[ref.__col][ref.id] = { ...db[ref.__col][ref.id], ...patch };
          },
        };
        return fn(tx);
      }),
    };

    const inventoryService = new PosInventoryService(firestoreMock, { delByPrefix: jest.fn() } as any);
    const settingsService = { getSettings: jest.fn(async () => ({ ...DEFAULT_POS_SETTINGS })) } as any;
    const checkoutService = {} as any;
    const approvalService = {
      logAudit: jest.fn(async () => ({ id: 'aud-1' })),
      verifyManagerApproval: jest.fn(async () => ({ approved: true, approverId: 'mgr-1', approverName: 'Manager', auditLogId: 'aud-2' })),
    } as any;

    service = new PosReturnsService(
      firestoreMock,
      settingsService,
      inventoryService,
      checkoutService,
      approvalService,
    );
  });

  it('handles partial damaged return WITHOUT restocking sellable stockQty, then partial restock return', async () => {
    // 1. Return 1 damaged unit
    const ret1 = await service.createReturn(
      'store-1',
      {
        originalTransactionId: 'tx1',
        refundMethod: 'CASH',
        idempotencyKey: 'ret-1',
        items: [{ productId: 'p1', quantity: 1, disposition: 'DAMAGED', reason: 'DAMAGED' }],
      },
      managerActor,
    );

    expect(ret1.type).toBe('PARTIAL_RETURN');
    expect(ret1.refundTotal).toBe(228);
    expect(db[FIRESTORE_COLLECTIONS.PRODUCTS].p1.stockQty).toBe(5); // NOT restocked!
    expect(db[FIRESTORE_COLLECTIONS.PRODUCTS].p1.damagedStockQty).toBe(1);
    expect(db[FIRESTORE_COLLECTIONS.TRANSACTIONS].tx1.status).toBe(OrderStatus.PARTIALLY_RETURNED);

    // 2. Return remaining 1 unit as sellable RESTOCK
    const ret2 = await service.createReturn(
      'store-1',
      {
        originalTransactionId: 'tx1',
        refundMethod: 'CASH',
        idempotencyKey: 'ret-2',
        items: [{ productId: 'p1', quantity: 1, disposition: 'RESTOCK', reason: 'CUSTOMER_CHANGED_MIND' }],
      },
      managerActor,
    );

    expect(ret2.type).toBe('FULL_RETURN');
    expect(db[FIRESTORE_COLLECTIONS.PRODUCTS].p1.stockQty).toBe(6);
    expect(db[FIRESTORE_COLLECTIONS.TRANSACTIONS].tx1.status).toBe(OrderStatus.RETURNED);

    // 3. Attempting to return a 3rd unit is blocked
    await expect(
      service.createReturn(
        'store-1',
        {
          originalTransactionId: 'tx1',
          refundMethod: 'CASH',
          items: [{ productId: 'p1', quantity: 1, disposition: 'RESTOCK', reason: 'OTHER' }],
        },
        managerActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects returns on VOIDED transactions and blocks over-returning', async () => {
    await expect(
      service.createReturn(
        'store-1',
        {
          originalTransactionId: 'txVoid',
          refundMethod: 'CASH',
          items: [{ productId: 'p1', quantity: 1, disposition: 'RESTOCK', reason: 'OTHER' }],
        },
        managerActor,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createReturn(
        'store-1',
        {
          originalTransactionId: 'tx1',
          refundMethod: 'CASH',
          items: [{ productId: 'p1', quantity: 5, disposition: 'RESTOCK', reason: 'OTHER' }],
        },
        managerActor,
      ),
    ).rejects.toThrow(ConflictException);
  });
});
