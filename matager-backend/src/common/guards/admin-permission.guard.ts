import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ADMIN_PERMISSIONS_KEY,
  AuthenticatedUser,
} from '../decorators/auth.decorators';
import {
  AdminPermission,
  FIRESTORE_COLLECTIONS,
  UserRole,
} from '../enums/domain.enums';
import {
  isPlatformAdminRole,
  resolveEffectiveAdminPermissions,
} from '../rbac/admin-permissions.config';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';

interface AdminRoleRecord {
  id: string;
  permissions?: AdminPermission[];
  isActive?: boolean;
}

@Injectable()
export class AdminPermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly firestore: FirestoreService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<AdminPermission[]>(
      ADMIN_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    if (user.role === UserRole.SUPER_ADMIN) {
      return true;
    }

    if (!isPlatformAdminRole(user.role) && !user.adminRoleId) {
      throw new ForbiddenException('Platform administrator privileges required');
    }

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    let customRolePermissions: AdminPermission[] | null = null;
    if (user.adminRoleId && !user.adminRoleId.startsWith('builtin_')) {
      const customRole = await this.firestore.getById<AdminRoleRecord>(
        FIRESTORE_COLLECTIONS.ADMIN_ROLES,
        user.adminRoleId,
      );
      if (customRole && customRole.isActive !== false && Array.isArray(customRole.permissions)) {
        customRolePermissions = customRole.permissions;
      }
    }

    const effective = resolveEffectiveAdminPermissions(
      user.role,
      customRolePermissions,
      user.adminPermissions,
    );
    const effectiveSet = new Set<AdminPermission>(effective);

    const missing = requiredPermissions.filter((perm) => !effectiveSet.has(perm));
    if (missing.length > 0) {
      throw new ForbiddenException(
        `Missing required administrative permission(s): ${missing.join(', ')}`,
      );
    }

    return true;
  }
}
