import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AccountStatus, FIRESTORE_COLLECTIONS, UserRole } from '../../common/enums/domain.enums';
import { hashSecret } from '../../common/utils/crypto.util';
import { PosApprovalService } from './services/pos-approval.service';
import { PosTerminalService } from './services/pos-terminal.service';
import { PosActorContext } from './utils/pos-permissions.util';

describe('POS Security (Multi-Tenant Isolation, Subscription Limits & Manager PIN Approval)', () => {
  const storeAOwner: PosActorContext = {
    user: { id: 'owner-a', email: 'a@eg.com', name: 'Owner A', role: UserRole.STORE_OWNER },
    storeId: 'store-a',
    membership: null,
    effectiveRole: UserRole.STORE_OWNER,
    actorId: 'owner-a',
    actorName: 'Owner A',
    isOwnerOrAdmin: true,
    isManagerOrAbove: true,
  };

  const cashierA: PosActorContext = {
    user: { id: 'emp:c1', email: 'c1@eg.com', name: 'Cashier A', role: UserRole.CASHIER, employeeId: 'c1', scopedStoreId: 'store-a' },
    storeId: 'store-a',
    membership: { id: 'c1', role: 'CASHIER' },
    effectiveRole: UserRole.CASHIER,
    actorId: 'c1',
    actorName: 'Cashier A',
    isOwnerOrAdmin: false,
    isManagerOrAbove: false,
  };

  it('rejects cross-tenant terminal access and enforces subscription posCount limit', async () => {
    const db: Record<string, any> = {
      [FIRESTORE_COLLECTIONS.POS_TERMINALS]: {
        'term-a1': { id: 'term-a1', storeId: 'store-a', name: 'A-1', status: 'ACTIVE' },
        'term-b1': { id: 'term-b1', storeId: 'store-b', name: 'B-1', status: 'ACTIVE' },
      },
      [FIRESTORE_COLLECTIONS.SUBSCRIPTIONS]: {
        'sub-a': { id: 'sub-a', storeId: 'store-a', status: 'ACTIVE', posCount: 1 },
      },
    };
    const firestoreMock: any = {
      getById: jest.fn(async (col: string, id: string) => db[col]?.[id] || null),
      query: jest.fn(async (col: string, opts: any) =>
        Object.values(db[col] || {}).filter((r: any) =>
          (opts.filters || []).every((f: any) => r[f.field] === f.value),
        ),
      ),
    };
    const approvalMock: any = { logAudit: jest.fn() };
    const terminalService = new PosTerminalService(firestoreMock, approvalMock);

    // Cross-tenant terminal access rejected
    await expect(terminalService.getTerminalOrThrow('store-a', 'term-b1')).rejects.toThrow(NotFoundException);

    // Creating a 2nd terminal when subscription posCount=1 is rejected
    await expect(
      terminalService.createTerminal('store-a', { name: 'Register 2' }, storeAOwner),
    ).rejects.toThrow(ForbiddenException);
  });

  it('verifies Argon2id Manager PIN and blocks cashier self-approval or invalid PIN', async () => {
    const mgrPinHash = await hashSecret('2468');
    const cashierPinHash = await hashSecret('1234');

    const firestoreMock: any = {
      query: jest.fn(async () => [
        { id: 'mgr-1', storeId: 'store-a', name: 'Branch Manager', role: 'MANAGER', status: AccountStatus.ACTIVE, pinHash: mgrPinHash },
        { id: 'c1', storeId: 'store-a', name: 'Cashier A', role: 'CASHIER', status: AccountStatus.ACTIVE, pinHash: cashierPinHash },
      ]),
      create: jest.fn(async (_c: string, doc: any) => ({ ...doc, id: 'audit-1' })),
    };

    const approval = new PosApprovalService(firestoreMock);

    // Missing PIN fails
    await expect(
      approval.verifyManagerApproval({
        storeId: 'store-a',
        actor: cashierA,
        action: 'PRICE_OVERRIDE',
        entityType: 'Transaction',
        entityId: 'tx-1',
      }),
    ).rejects.toThrow(ForbiddenException);

    // Cashier's own PIN cannot escalate privileges
    await expect(
      approval.verifyManagerApproval({
        storeId: 'store-a',
        actor: cashierA,
        managerPin: '1234',
        action: 'PRICE_OVERRIDE',
        entityType: 'Transaction',
        entityId: 'tx-1',
      }),
    ).rejects.toThrow(UnauthorizedException);

    // Valid Manager PIN succeeds
    const ok = await approval.verifyManagerApproval({
      storeId: 'store-a',
      actor: cashierA,
      managerPin: '2468',
      action: 'PRICE_OVERRIDE',
      entityType: 'Transaction',
      entityId: 'tx-1',
    });
    expect(ok.approved).toBe(true);
    expect(ok.approverId).toBe('mgr-1');
  });
});
