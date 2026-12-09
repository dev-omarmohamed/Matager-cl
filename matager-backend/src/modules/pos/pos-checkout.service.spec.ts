import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS, OrderStatus, PaymentStatus, UserRole } from '../../common/enums/domain.enums';
import { PosCheckoutService } from './services/pos-checkout.service';
import { PosInventoryService } from './services/pos-inventory.service';
import { DEFAULT_POS_SETTINGS } from './services/pos-settings.service';
import { PosActorContext } from './utils/pos-permissions.util';

describe('PosCheckoutService', () => {
  let service: PosCheckoutService;
  let db: Record<string, Record<string, any>>;
  let cacheMock: { delByPrefix: jest.Mock };
  let firestoreMock: any;

  const ownerActor: PosActorContext = {
    user: { id: 'u1', email: 'owner@matager.eg', name: 'Owner', role: UserRole.STORE_OWNER },
    storeId: 'store-1',
    membership: null,
    effectiveRole: UserRole.STORE_OWNER,
    actorId: 'u1',
    actorName: 'Owner',
    isOwnerOrAdmin: true,
    isManagerOrAbove: true,
  };

  beforeEach(() => {
    db = {
      [FIRESTORE_COLLECTIONS.STORES]: {
        'store-1': { id: 'store-1', name: 'Cairo Mart', currency: 'EGP', taxRate: 14, orders30d: 0, gmv30d: 0 },
      },
      [FIRESTORE_COLLECTIONS.POS_TERMINALS]: {
        'term-1': { id: 'term-1', storeId: 'store-1', name: 'POS-1', status: 'ACTIVE', branchId: 'br-1', todayOrders: 0, todaySales: 0 },
      },
      [FIRESTORE_COLLECTIONS.SHIFTS]: {
        'shift-1': { id: 'shift-1', storeId: 'store-1', terminalId: 'term-1', status: 'OPEN', openingFloat: 500 },
      },
      [FIRESTORE_COLLECTIONS.PRODUCTS]: {
        'p1': {
          id: 'p1',
          storeId: 'store-1',
          name: 'Cotton T-Shirt',
          sku: 'TSH-01',
          barcode: '6221234567890',
          price: 200,
          costPrice: 100,
          stockQty: 20,
          unitOfMeasure: 'piece',
          unitConversions: [{ unit: 'carton', factor: 10, price: 1900 }],
          isActive: true,
          deletedAt: null,
        },
      },
      [FIRESTORE_COLLECTIONS.TRANSACTIONS]: {},
      [FIRESTORE_COLLECTIONS.PAYMENTS]: {},
      [FIRESTORE_COLLECTIONS.INVENTORY_MOVEMENTS]: {},
      [FIRESTORE_COLLECTIONS.POS_IDEMPOTENCY]: {},
      [FIRESTORE_COLLECTIONS.POS_CUSTOMERS]: {},
      [FIRESTORE_COLLECTIONS.POS_LOYALTY_LEDGER]: {},
      [FIRESTORE_COLLECTIONS.POS_CREDIT_LEDGER]: {},
      [FIRESTORE_COLLECTIONS.PROMO_CODES]: {},
    };

    let seq = 1;
    const makeRef = (col: string, id: string) => ({ __col: col, id });
    firestoreMock = {
      getById: jest.fn(async (col: string, id: string) => db[col]?.[id] || null),
      query: jest.fn(async (col: string, opts: any) =>
        Object.values(db[col] || {}).filter((r: any) =>
          (opts.filters || []).every((f: any) => r[f.field] === f.value),
        ),
      ),
      collection: jest.fn((col: string) => ({
        doc: (id?: string) => makeRef(col, id || `${col}_${seq++}`),
      })),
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
            const cur = db[ref.__col]?.[ref.id] || {};
            const next = { ...cur };
            for (const [k, v] of Object.entries(patch)) {
              if (v && typeof v === 'object' && 'operand' in (v as any)) {
                next[k] = Number(next[k] || 0) + Number((v as any).operand);
              } else {
                next[k] = v;
              }
            }
            db[ref.__col][ref.id] = next;
          },
        };
        return fn(tx);
      }),
    };

    cacheMock = { delByPrefix: jest.fn(async () => undefined) };
    const inventoryService = new PosInventoryService(firestoreMock, cacheMock as any);
    const settingsService = { getSettings: jest.fn(async () => ({ ...DEFAULT_POS_SETTINGS })) } as any;
    const terminalService = {
      getTerminalOrThrow: jest.fn(async (_s: string, id: string) => db[FIRESTORE_COLLECTIONS.POS_TERMINALS][id]),
    } as any;
    const discountsService = { validateCode: jest.fn() } as any;
    const kashierService = {
      createCheckoutSession: jest.fn(() => ({
        merchantId: 'MID-TEST',
        hash: 'hash123',
        mode: 'test',
        checkoutUrl: 'https://checkout.kashier.io/?orderId=POS-1',
      })),
    } as any;
    const approvalService = {
      logAudit: jest.fn(async () => ({ id: 'aud-1' })),
      verifyManagerApproval: jest.fn(async () => ({ approved: true, approverId: 'u1', approverName: 'Owner', auditLogId: 'aud-2' })),
    } as any;

    service = new PosCheckoutService(
      firestoreMock,
      discountsService,
      kashierService,
      settingsService,
      terminalService,
      inventoryService,
      approvalService,
    );
  });

  it('executes split payment checkout with 14% VAT, unit conversion, inventory ledger, and storefront cache invalidation', async () => {
    // Buy 1 carton (factor=10, price=1900) + 14% VAT = 2166 EGP
    const res = await service.checkout(
      'store-1',
      {
        terminalId: 'term-1',
        shiftId: 'shift-1',
        idempotencyKey: 'idem-001',
        items: [{ productId: 'p1', quantity: 1, unitOfMeasure: 'carton' }],
        payments: [
          { method: 'CASH', amount: 1000, amountTendered: 1200 },
          { method: 'CARD_TERMINAL', amount: 1166, reference: 'AUTH-991' },
        ],
      },
      ownerActor,
    );

    expect(res.transaction.totalAmount).toBe(2166);
    expect(res.transaction.taxAmount).toBe(266);
    expect(res.transaction.changeDue).toBe(200);
    expect(res.transaction.paymentMethod).toBe('SPLIT');
    expect(res.transaction.status).toBe(OrderStatus.COMPLETED);
    // Stock deducted by 10 base units (20 -> 10)
    expect(db[FIRESTORE_COLLECTIONS.PRODUCTS]['p1'].stockQty).toBe(10);
    expect(Object.keys(db[FIRESTORE_COLLECTIONS.INVENTORY_MOVEMENTS]).length).toBe(1);
    expect(Object.keys(db[FIRESTORE_COLLECTIONS.PAYMENTS]).length).toBe(2);
    expect(cacheMock.delByPrefix).toHaveBeenCalledWith('storefront:');

    // Idempotent replay with same key returns cached response without deducting stock again!
    const replay = await service.checkout(
      'store-1',
      {
        terminalId: 'term-1',
        shiftId: 'shift-1',
        idempotencyKey: 'idem-001',
        items: [{ productId: 'p1', quantity: 1, unitOfMeasure: 'carton' }],
        payments: [
          { method: 'CASH', amount: 1000, amountTendered: 1200 },
          { method: 'CARD_TERMINAL', amount: 1166, reference: 'AUTH-991' },
        ],
      },
      ownerActor,
    );
    expect(replay.idempotentReplay).toBe(true);
    expect(db[FIRESTORE_COLLECTIONS.PRODUCTS]['p1'].stockQty).toBe(10);
  });

  it('keeps Kashier POS payments PENDING until gateway verification and rejects insufficient stock', async () => {
    const res = await service.checkout(
      'store-1',
      {
        terminalId: 'term-1',
        shiftId: 'shift-1',
        items: [{ productId: 'p1', quantity: 1 }],
        payments: [{ method: 'KASHIER_CARD', amount: 228 }],
      },
      ownerActor,
    );

    expect(res.transaction.status).toBe(OrderStatus.PENDING);
    expect(res.transaction.paymentStatus).toBe(PaymentStatus.PENDING);
    expect(res.kashierSessions.length).toBe(1);

    await expect(
      service.checkout(
        'store-1',
        {
          terminalId: 'term-1',
          shiftId: 'shift-1',
          items: [{ productId: 'p1', quantity: 999 }],
          payments: [{ method: 'CASH', amount: 227772, amountTendered: 227772 }],
        },
        ownerActor,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('syncs valid offline cash transactions and reports non-cash or stock conflicts cleanly', async () => {
    const syncRes = await service.syncOfflineBatch(
      'store-1',
      {
        terminalId: 'term-1',
        shiftId: 'shift-1',
        transactions: [
          {
            terminalId: 'term-1',
            idempotencyKey: 'off-1',
            items: [{ productId: 'p1', quantity: 2 }],
            payments: [{ method: 'CASH', amount: 456, amountTendered: 500 }],
          },
          {
            terminalId: 'term-1',
            idempotencyKey: 'off-2',
            items: [{ productId: 'p1', quantity: 1 }],
            payments: [{ method: 'KASHIER_CARD', amount: 228 }],
          },
          {
            terminalId: 'term-1',
            idempotencyKey: 'off-3',
            items: [{ productId: 'p1', quantity: 500 }],
            payments: [{ method: 'CASH', amount: 114000 }],
          },
        ],
      },
      ownerActor,
    );

    expect(syncRes.synced.length).toBe(1);
    expect(syncRes.synced[0].offlineClientId).toBe('off-1');
    expect(syncRes.conflicts.length).toBe(2);
  });

  it('rejects cash underpayment', async () => {
    await expect(
      service.checkout(
        'store-1',
        {
          terminalId: 'term-1',
          shiftId: 'shift-1',
          items: [{ productId: 'p1', quantity: 1 }],
          payments: [{ method: 'CASH', amount: 228, amountTendered: 100 }],
        },
        ownerActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
