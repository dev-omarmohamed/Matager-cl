import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS, OrderStatus, UserRole } from '../../common/enums/domain.enums';
import { PosShiftService } from './services/pos-shift.service';
import { PosActorContext } from './utils/pos-permissions.util';

describe('PosShiftService', () => {
  let service: PosShiftService;
  let storeData: Record<string, Record<string, any>>;
  let firestoreMock: any;
  let terminalMock: any;
  let settingsMock: any;
  let approvalMock: any;

  const ownerActor: PosActorContext = {
    user: { id: 'u-owner', email: 'owner@eg.com', name: 'Store Owner', role: UserRole.STORE_OWNER },
    storeId: 'store-1',
    membership: null,
    effectiveRole: UserRole.STORE_OWNER,
    actorId: 'u-owner',
    actorName: 'Store Owner',
    isOwnerOrAdmin: true,
    isManagerOrAbove: true,
  };

  const cashierActor: PosActorContext = {
    user: { id: 'emp:c1', email: 'c1@eg.com', name: 'Cashier 1', role: UserRole.CASHIER, employeeId: 'c1', scopedStoreId: 'store-1' },
    storeId: 'store-1',
    membership: { id: 'c1', role: 'CASHIER', posNodeScope: 'all' },
    effectiveRole: UserRole.CASHIER,
    actorId: 'c1',
    actorName: 'Cashier 1',
    isOwnerOrAdmin: false,
    isManagerOrAbove: false,
  };

  beforeEach(() => {
    storeData = {
      [FIRESTORE_COLLECTIONS.POS_TERMINALS]: {
        'term-1': { id: 'term-1', storeId: 'store-1', name: 'Register 1', status: 'ACTIVE', branchId: 'br-1' },
      },
      [FIRESTORE_COLLECTIONS.SHIFTS]: {},
      [FIRESTORE_COLLECTIONS.TRANSACTIONS]: {},
      [FIRESTORE_COLLECTIONS.POS_CASH_MOVEMENTS]: {},
      [FIRESTORE_COLLECTIONS.POS_RETURNS]: {},
    };

    let seq = 1;
    firestoreMock = {
      getById: jest.fn(async (col: string, id: string) => storeData[col]?.[id] || null),
      create: jest.fn(async (col: string, doc: any) => {
        const id = doc.id || `${col}_${seq++}`;
        const saved = { ...doc, id };
        storeData[col] = storeData[col] || {};
        storeData[col][id] = saved;
        return saved;
      }),
      update: jest.fn(async (col: string, id: string, patch: any) => {
        storeData[col][id] = { ...storeData[col][id], ...patch };
      }),
      query: jest.fn(async (col: string, opts: any) => {
        const rows = Object.values(storeData[col] || {});
        return rows.filter((row: any) =>
          (opts.filters || []).every((f: any) => row[f.field] === f.value),
        );
      }),
    };

    terminalMock = {
      getTerminalOrThrow: jest.fn(async (_s: string, id: string) => storeData[FIRESTORE_COLLECTIONS.POS_TERMINALS][id]),
    };

    settingsMock = {
      getSettings: jest.fn(async () => ({
        cashVarianceThreshold: 50,
        requireApprovalOnVariance: true,
      })),
    };

    approvalMock = {
      logAudit: jest.fn(async () => ({ id: 'audit-1' })),
      verifyManagerApproval: jest.fn(async ({ managerPin }: any) => {
        if (managerPin !== '9999') throw new ForbiddenException('Manager PIN required');
        return { approved: true, approverId: 'mgr-1', approverName: 'Manager', auditLogId: 'audit-2' };
      }),
    };

    service = new PosShiftService(firestoreMock, terminalMock, settingsMock, approvalMock);
  });

  it('opens a shift, blocks duplicate open shifts on the same terminal, and rejects negative opening float', async () => {
    await expect(
      service.openShift('store-1', { terminalId: 'term-1', openingFloat: -10 }, cashierActor),
    ).rejects.toThrow(BadRequestException);

    const shift = await service.openShift('store-1', { terminalId: 'term-1', openingFloat: 500 }, cashierActor);
    expect(shift.status).toBe('OPEN');
    expect(shift.openingFloat).toBe(500);

    await expect(
      service.openShift('store-1', { terminalId: 'term-1', openingFloat: 300 }, cashierActor),
    ).rejects.toThrow(ConflictException);
  });

  it('reconciles cash sales, cash in/out, expenses, cash drops, cash refunds, and excludes voided sales', async () => {
    const shift = await service.openShift('store-1', { terminalId: 'term-1', openingFloat: 500 }, cashierActor);

    // Cash sale (+1000), Split sale (+200 cash, +300 card), Voided cash sale (excluded)
    storeData[FIRESTORE_COLLECTIONS.TRANSACTIONS] = {
      t1: { id: 't1', storeId: 'store-1', shiftId: shift.id, status: OrderStatus.COMPLETED, paymentMethod: 'CASH', totalAmount: 1000 },
      t2: {
        id: 't2',
        storeId: 'store-1',
        shiftId: shift.id,
        status: OrderStatus.COMPLETED,
        paymentMethod: 'SPLIT',
        totalAmount: 500,
        paymentAllocations: [
          { method: 'CASH', amount: 200 },
          { method: 'CARD_TERMINAL', amount: 300 },
        ],
      },
      t3: { id: 't3', storeId: 'store-1', shiftId: shift.id, status: OrderStatus.VOIDED, paymentMethod: 'CASH', totalAmount: 999 },
    };

    // Cash refund (-100)
    storeData[FIRESTORE_COLLECTIONS.POS_RETURNS] = {
      r1: { id: 'r1', storeId: 'store-1', shiftId: shift.id, refundMethod: 'CASH', refundTotal: 100 },
    };

    // Cash movements: +150 in, -50 out, -75 expense, -200 drop
    await service.addCashMovement('store-1', shift.id, { type: 'CASH_IN', amount: 150, reason: 'Change coins' }, cashierActor);
    await service.addCashMovement('store-1', shift.id, { type: 'CASH_OUT', amount: 50, reason: 'Courier' }, cashierActor);
    await service.addCashMovement('store-1', shift.id, { type: 'EXPENSE', amount: 75, reason: 'Packaging bags' }, cashierActor);
    await service.addCashMovement('store-1', shift.id, { type: 'CASH_DROP', amount: 200, reason: 'Safe drop' }, cashierActor);

    const summary = await service.calculateShiftSummary('store-1', shift.id);
    // expectedCash = 500 + 1200 - 100 + 150 - 50 - 75 - 200 = 1425
    expect(summary.cashSales).toBe(1200);
    expect(summary.nonCashSales).toBe(300);
    expect(summary.cashRefunds).toBe(100);
    expect(summary.expectedCash).toBe(1425);
    expect(summary.transactionCount).toBe(2);

    // Closing with huge variance without manager PIN fails for cashier
    await expect(
      service.closeShift('store-1', shift.id, { closingFloat: 1300 }, cashierActor),
    ).rejects.toThrow(ForbiddenException);

    // Closing with valid Manager PIN succeeds
    const closed = await service.closeShift(
      'store-1',
      shift.id,
      { closingFloat: 1300, managerPin: '9999', closingNotes: 'Shortage noted' },
      cashierActor,
    );
    expect(closed!.status).toBe('CLOSED');
    expect(closed!.variance).toBe(-125);
    expect(closed!.varianceThresholdExceeded).toBe(true);

    // Re-closing an already CLOSED shift is rejected
    await expect(
      service.closeShift('store-1', shift.id, { closingFloat: 1425 }, ownerActor),
    ).rejects.toThrow(ConflictException);
  });

  it('prevents another cashier from closing someone else’s shift', async () => {
    const shift = await service.openShift('store-1', { terminalId: 'term-1', openingFloat: 100 }, cashierActor);
    const otherCashier: PosActorContext = { ...cashierActor, actorId: 'c2', user: { ...cashierActor.user, id: 'emp:c2' } };

    await expect(
      service.closeShift('store-1', shift.id, { closingFloat: 100 }, otherCashier),
    ).rejects.toThrow(ForbiddenException);
  });
});
