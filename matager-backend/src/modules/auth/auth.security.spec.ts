import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { AccountStatus, FIRESTORE_COLLECTIONS, UserRole } from '../../common/enums/domain.enums';
import { hashSecret } from '../../common/utils/crypto.util';

describe('Auth & RBAC Security Hardening', () => {
  it('blocks unauthenticated or non-manager callers from registerCashier', async () => {
    const firestore: any = {
      getById: jest.fn().mockResolvedValue({
        id: 'store_1',
        ownerId: 'owner_1',
        name: 'Demo Store',
      }),
      findOne: jest.fn().mockResolvedValue(null),
      query: jest.fn().mockResolvedValue([]),
    };
    const service = new AuthService(
      { isConfigured: false } as any,
      firestore,
      { signAsync: jest.fn() } as any,
      { get: (_k: string, d?: any) => d } as any,
      { sendWelcomeEmail: jest.fn() } as any,
    );

    await expect(
      service.registerCashier(
        {
          storeId: 'store_1',
          name: 'Attacker',
          email: 'attacker@example.com',
          password: 'Password123!',
          pin: '1234',
        } as any,
        {},
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.registerCashier(
        {
          storeId: 'store_1',
          name: 'Attacker',
          email: 'attacker@example.com',
          password: 'Password123!',
          pin: '1234',
        } as any,
        {
          caller: {
            id: 'random_user',
            email: 'r@example.com',
            name: 'Random',
            role: UserRole.CASHIER,
          },
        },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents Cashier PIN login from inheriting store.ownerId or STORE_OWNER role', async () => {
    const pinHash = await hashSecret('4321');
    const signAsync = jest.fn().mockResolvedValue('signed.jwt.token');
    const firestore: any = {
      getById: jest.fn().mockResolvedValue({
        id: 'store_1',
        ownerId: 'owner_secret_uid',
        name: 'Peacock Store',
      }),
      findOne: jest.fn().mockResolvedValue(null),
      query: jest.fn().mockResolvedValue([
        {
          id: 'emp_99',
          storeId: 'store_1',
          userId: null, // PIN-only employee
          employeeId: 'EMP-99',
          name: 'Ali Cashier',
          email: 'ali@store.com',
          role: 'Cashier',
          pinHash,
          status: AccountStatus.ACTIVE,
        },
      ]),
      set: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    };
    const service = new AuthService(
      { isConfigured: false } as any,
      firestore,
      { signAsync } as any,
      { get: (_k: string, d?: any) => d } as any,
      { sendWelcomeEmail: jest.fn() } as any,
    );

    const res = await service.verifyCashierAccess({
      storeId: 'store_1',
      employeeIdOrEmail: 'EMP-99',
      pin: '4321',
    });

    expect(res.user.id).toBe('emp:emp_99');
    expect(res.user.id).not.toBe('owner_secret_uid');
    expect(res.user.role).toBe(UserRole.CASHIER);
    expect(signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: 'emp:emp_99',
        role: UserRole.CASHIER,
        employeeId: 'emp_99',
        storeId: 'store_1',
      }),
      expect.any(Object),
    );
  });

  it('enforces @StoreRoles in StoreAccessGuard to block Cashiers from owner-only mutations', async () => {
    const firestore: any = {
      getById: jest.fn().mockImplementation((col: string, id: string) => {
        if (col === FIRESTORE_COLLECTIONS.STORES) {
          return Promise.resolve({ id: 'store_1', ownerId: 'owner_1' });
        }
        if (col === FIRESTORE_COLLECTIONS.EMPLOYEES && id === 'emp_99') {
          return Promise.resolve({
            id: 'emp_99',
            storeId: 'store_1',
            role: UserRole.CASHIER,
            status: AccountStatus.ACTIVE,
          });
        }
        return Promise.resolve(null);
      }),
      findOne: jest.fn().mockResolvedValue(null),
    };
    const reflector: any = {
      getAllAndOverride: jest.fn().mockReturnValue([UserRole.STORE_OWNER, UserRole.MANAGER]),
    };
    const guard = new StoreAccessGuard(firestore, reflector);

    const ctx: any = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          params: { storeId: 'store_1' },
          user: {
            id: 'emp:emp_99',
            role: UserRole.CASHIER,
            employeeId: 'emp_99',
            scopedStoreId: 'store_1',
          },
        }),
      }),
    };

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });
});
