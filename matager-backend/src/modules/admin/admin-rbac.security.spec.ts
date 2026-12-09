import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminPermissionGuard } from '../../common/guards/admin-permission.guard';
import {
  AccountStatus,
  AdminPermission,
  UserRole,
} from '../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { AdminRbacService } from './services/admin-rbac.service';

function makeContext(user?: AuthenticatedUser): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('Admin RBAC & Security Controls', () => {
  describe('AdminPermissionGuard', () => {
    const mockFirestore = {
      getById: jest.fn(),
    };

    const makeGuard = (requiredPerms?: AdminPermission[]) => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(requiredPerms),
      } as unknown as Reflector;
      return new AdminPermissionGuard(reflector, mockFirestore as never);
    };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('allows SUPER_ADMIN unconditionally', async () => {
      const guard = makeGuard([AdminPermission.ADMINS_MANAGE, AdminPermission.PAYMENTS_REFUND]);
      const ctx = makeContext({
        id: 'sa_1',
        email: 'owner@matager.eg',
        name: 'Owner',
        role: UserRole.SUPER_ADMIN,
      });
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    });

    it('denies non-admin merchant roles (STORE_OWNER, CUSTOMER, CASHIER)', async () => {
      const guard = makeGuard([AdminPermission.OVERVIEW_VIEW]);
      for (const role of [UserRole.STORE_OWNER, UserRole.CUSTOMER, UserRole.CASHIER]) {
        const ctx = makeContext({
          id: 'u_1',
          email: 'merchant@example.com',
          name: 'Merchant',
          role,
        });
        await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
      }
    });

    it('enforces granular permissions for SUPPORT vs FINANCE roles', async () => {
      const refundGuard = makeGuard([AdminPermission.PAYMENTS_REFUND]);

      const supportCtx = makeContext({
        id: 'sup_1',
        email: 'sup@matager.eg',
        name: 'Support Agent',
        role: UserRole.SUPPORT,
      });
      await expect(refundGuard.canActivate(supportCtx)).rejects.toThrow(ForbiddenException);

      const financeCtx = makeContext({
        id: 'fin_1',
        email: 'fin@matager.eg',
        name: 'Finance Admin',
        role: UserRole.FINANCE,
      });
      await expect(refundGuard.canActivate(financeCtx)).resolves.toBe(true);
    });

    it('resolves custom Firestore AdminRole permissions dynamically', async () => {
      mockFirestore.getById.mockResolvedValue({
        id: 'role_auditor',
        isActive: true,
        permissions: [AdminPermission.AUDIT_VIEW, AdminPermission.AUDIT_EXPORT],
      });

      const auditGuard = makeGuard([AdminPermission.AUDIT_EXPORT]);
      const ctx = makeContext({
        id: 'aud_1',
        email: 'auditor@matager.eg',
        name: 'External Auditor',
        role: UserRole.SUPPORT,
        adminRoleId: 'role_auditor',
      });

      await expect(auditGuard.canActivate(ctx)).resolves.toBe(true);
      expect(mockFirestore.getById).toHaveBeenCalledWith('AdminRole', 'role_auditor');
    });
  });

  describe('AdminRbacService anti-privilege-escalation', () => {
    const mockFirestore = {
      getById: jest.fn(),
      query: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
      create: jest.fn(),
      findOne: jest.fn(),
      set: jest.fn(),
    };
    const mockFirebase = { isConfigured: false };
    const mockAudit = { recordAudit: jest.fn().mockResolvedValue({ id: 'aud_1' }) };

    const service = new AdminRbacService(
      mockFirestore as never,
      mockFirebase as never,
      mockAudit as never,
    );

    const opsAdmin: AuthenticatedUser = {
      id: 'ops_1',
      email: 'ops@matager.eg',
      name: 'Ops Manager',
      role: UserRole.PLATFORM_OPS,
    };

    it('prevents an administrator from escalating their own role or permissions', async () => {
      await expect(
        service.updateUserAccess(opsAdmin, 'ops_1', { role: UserRole.SUPER_ADMIN }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.updateUserAccess(opsAdmin, 'ops_1', {
          adminPermissions: [AdminPermission.ADMINS_MANAGE],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('prevents an administrator from suspending their own account', async () => {
      await expect(
        service.updateUserAccess(opsAdmin, 'ops_1', { status: AccountStatus.SUSPENDED }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('prevents non-SUPER_ADMIN from creating a SUPER_ADMIN account', async () => {
      await expect(
        service.createAdminUser(opsAdmin, {
          name: 'Rogue Super Admin',
          email: 'rogue@matager.eg',
          role: UserRole.SUPER_ADMIN,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
