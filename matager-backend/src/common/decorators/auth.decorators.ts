import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { AdminPermission, UserRole } from '../enums/domain.enums';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  storeIds?: string[];
  wholesalerId?: string | null;
  /** Set when authenticated as a store-scoped PIN employee without a standalone User doc. */
  employeeId?: string | null;
  /** Store ID that a PIN-authenticated employee principal is strictly locked to. */
  scopedStoreId?: string | null;
  /** Optional custom administrative role ID assigned to platform staff. */
  adminRoleId?: string | null;
  /** Optional per-user administrative permission overrides. */
  adminPermissions?: AdminPermission[];
}

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Restricts a store-scoped endpoint (guarded by StoreAccessGuard) to specific store roles.
 * SUPER_ADMIN and the store owner (STORE_OWNER) are always permitted.
 */
export const STORE_ROLES_KEY = 'storeRoles';
export const StoreRoles = (...roles: UserRole[]) => SetMetadata(STORE_ROLES_KEY, roles);

export const ADMIN_PERMISSIONS_KEY = 'adminPermissions';
export const RequireAdminPermissions = (...permissions: AdminPermission[]) =>
  SetMetadata(ADMIN_PERMISSIONS_KEY, permissions);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined => {
    const request = ctx.switchToHttp().getRequest();
    return request.user as AuthenticatedUser | undefined;
  },
);
