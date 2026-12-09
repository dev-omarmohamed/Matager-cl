import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  AdminPermission,
  FIRESTORE_COLLECTIONS,
  UserRole,
} from '../../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import {
  ALL_ADMIN_PERMISSIONS,
  BUILT_IN_ADMIN_ROLES,
  isPlatformAdminRole,
  resolveEffectiveAdminPermissions,
} from '../../../common/rbac/admin-permissions.config';
import { FirebaseAdminService } from '../../../infrastructure/firebase/firebase-admin.service';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { generateOpaqueToken } from '../../../common/utils/crypto.util';
import { AdminAuditService } from './admin-audit.service';
import { AdminRoleDoc, PaginatedResult, UserDoc } from '../admin.types';
import {
  CreateAdminRoleDto,
  CreateAdminUserDto,
  UpdateAdminRoleDto,
  UpdateUserAccessDto,
} from '../dto/admin.dto';

@Injectable()
export class AdminRbacService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly firebaseAdmin: FirebaseAdminService,
    private readonly audit: AdminAuditService,
  ) {}

  async getMyAdminProfile(user: AuthenticatedUser) {
    let customRolePermissions: AdminPermission[] | null = null;
    if (user.adminRoleId && !user.adminRoleId.startsWith('builtin_')) {
      const customRole = await this.firestore.getById<AdminRoleDoc>(
        FIRESTORE_COLLECTIONS.ADMIN_ROLES,
        user.adminRoleId,
      );
      if (customRole && customRole.isActive !== false) {
        customRolePermissions = customRole.permissions || [];
      }
    }
    const effectivePermissions = resolveEffectiveAdminPermissions(
      user.role,
      customRolePermissions,
      user.adminPermissions,
    );
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      adminRoleId: user.adminRoleId || null,
      effectivePermissions,
      isPlatformAdmin: isPlatformAdminRole(user.role) || Boolean(user.adminRoleId),
    };
  }

  async listRoles() {
    const customRoles = await this.firestore.query<AdminRoleDoc>(
      FIRESTORE_COLLECTIONS.ADMIN_ROLES,
      { limit: 100 },
    );
    return {
      allPermissions: ALL_ADMIN_PERMISSIONS,
      builtInRoles: BUILT_IN_ADMIN_ROLES,
      customRoles: customRoles.filter((r) => !r.deletedAt),
    };
  }

  async createRole(actor: AuthenticatedUser, dto: CreateAdminRoleDto) {
    const existing = await this.firestore.query<AdminRoleDoc>(FIRESTORE_COLLECTIONS.ADMIN_ROLES, {
      limit: 100,
    });
    if (existing.some((r) => !r.deletedAt && r.nameEn.toLowerCase() === dto.nameEn.trim().toLowerCase())) {
      throw new ConflictException('An administrative role with this name already exists');
    }

    const created = (await this.firestore.create(FIRESTORE_COLLECTIONS.ADMIN_ROLES, {
      nameEn: dto.nameEn.trim(),
      nameAr: dto.nameAr.trim(),
      descriptionEn: dto.descriptionEn?.trim() || '',
      descriptionAr: dto.descriptionAr?.trim() || '',
      permissions: Array.from(new Set(dto.permissions)),
      isActive: true,
      createdBy: actor.id,
      deletedAt: null,
    })) as AdminRoleDoc;

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_CREATE_ROLE',
      entityType: 'AdminRole',
      entityId: created.id,
      details: { nameEn: created.nameEn, permissionsCount: created.permissions.length },
    });
    return created;
  }

  async updateRole(actor: AuthenticatedUser, roleId: string, dto: UpdateAdminRoleDto) {
    if (roleId.startsWith('builtin_')) {
      throw new BadRequestException('Built-in system roles cannot be modified directly; create a custom role instead');
    }
    const existing = await this.firestore.getById<AdminRoleDoc>(
      FIRESTORE_COLLECTIONS.ADMIN_ROLES,
      roleId,
    );
    if (!existing || existing.deletedAt) {
      throw new NotFoundException('Administrative role not found');
    }

    const patch: Record<string, unknown> = {};
    if (dto.nameEn !== undefined) patch.nameEn = dto.nameEn.trim();
    if (dto.nameAr !== undefined) patch.nameAr = dto.nameAr.trim();
    if (dto.descriptionEn !== undefined) patch.descriptionEn = dto.descriptionEn.trim();
    if (dto.descriptionAr !== undefined) patch.descriptionAr = dto.descriptionAr.trim();
    if (dto.permissions !== undefined) patch.permissions = Array.from(new Set(dto.permissions));
    if (dto.isActive !== undefined) patch.isActive = dto.isActive;

    await this.firestore.update(FIRESTORE_COLLECTIONS.ADMIN_ROLES, roleId, patch);
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_ROLE',
      entityType: 'AdminRole',
      entityId: roleId,
      details: {
        previousPermissions: existing.permissions,
        newPermissions: patch.permissions ?? existing.permissions,
        isActive: patch.isActive ?? existing.isActive,
      },
    });
    return this.firestore.getById<AdminRoleDoc>(FIRESTORE_COLLECTIONS.ADMIN_ROLES, roleId);
  }

  async deleteRole(actor: AuthenticatedUser, roleId: string) {
    if (roleId.startsWith('builtin_')) {
      throw new BadRequestException('Built-in system roles cannot be deleted');
    }
    const existing = await this.firestore.getById<AdminRoleDoc>(
      FIRESTORE_COLLECTIONS.ADMIN_ROLES,
      roleId,
    );
    if (!existing || existing.deletedAt) {
      throw new NotFoundException('Administrative role not found');
    }

    await this.firestore.update(FIRESTORE_COLLECTIONS.ADMIN_ROLES, roleId, {
      isActive: false,
      deletedAt: new Date().toISOString(),
    });
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_DELETE_ROLE',
      entityType: 'AdminRole',
      entityId: roleId,
      details: { nameEn: existing.nameEn },
    });
    return { deleted: true, id: roleId };
  }

  async listUsers(query: {
    scope?: 'all' | 'admins' | 'merchants';
    role?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<Record<string, unknown>>> {
    const [users, customRoles] = await Promise.all([
      this.firestore.query<UserDoc>(FIRESTORE_COLLECTIONS.USERS, { limit: 500 }),
      this.firestore.query<AdminRoleDoc>(FIRESTORE_COLLECTIONS.ADMIN_ROLES, { limit: 100 }),
    ]);

    const roleMap = new Map<string, AdminRoleDoc>();
    for (const r of customRoles) {
      if (!r.deletedAt) roleMap.set(r.id, r);
    }

    let list = users.filter((u) => !u.deletedAt);

    if (query.scope === 'admins') {
      list = list.filter((u) => isPlatformAdminRole(u.role) || Boolean(u.adminRoleId));
    } else if (query.scope === 'merchants') {
      list = list.filter((u) => !isPlatformAdminRole(u.role) && !u.adminRoleId);
    }

    if (query.role && query.role !== 'all') {
      list = list.filter((u) => String(u.role).toUpperCase() === query.role!.toUpperCase());
    }
    if (query.status && query.status !== 'all') {
      list = list.filter((u) => String(u.status).toUpperCase() === query.status!.toUpperCase());
    }
    if (query.search) {
      const q = query.search.trim().toLowerCase();
      list = list.filter(
        (u) =>
          String(u.name || '').toLowerCase().includes(q) ||
          String(u.email || '').toLowerCase().includes(q) ||
          String(u.phone || '').toLowerCase().includes(q) ||
          String(u.id || '').toLowerCase().includes(q),
      );
    }

    list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const total = list.length;
    const slice = list.slice((page - 1) * limit, page * limit);

    const items = slice.map((u) => {
      const customRole = u.adminRoleId ? roleMap.get(u.adminRoleId) : undefined;
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        phone: u.phone || null,
        role: u.role,
        status: u.status,
        emailVerified: Boolean(u.emailVerified),
        storeIds: u.storeIds || (u.storeId ? [u.storeId] : []),
        wholesalerId: u.wholesalerId || null,
        adminRoleId: u.adminRoleId || null,
        adminRoleName: customRole?.nameEn || null,
        effectivePermissions: isPlatformAdminRole(u.role) || u.adminRoleId
          ? resolveEffectiveAdminPermissions(u.role, customRole?.permissions, u.adminPermissions)
          : [],
        lastLoginAt: u.lastLoginAt || null,
        createdAt: u.createdAt || null,
      };
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async createAdminUser(actor: AuthenticatedUser, dto: CreateAdminUserDto) {
    if (dto.role === UserRole.SUPER_ADMIN && actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only a Super Admin can create another Super Admin');
    }

    const email = dto.email.trim().toLowerCase();
    const existing = await this.firestore.findOne<UserDoc>(FIRESTORE_COLLECTIONS.USERS, 'email', email);
    if (existing && !existing.deletedAt) {
      throw new ConflictException('A user with this email already exists');
    }

    let uid = `adm_${Date.now().toString(36)}`;
    if (this.firebaseAdmin.isConfigured) {
      try {
        const fbUser = await this.firebaseAdmin.auth.createUser({
          email,
          password: dto.initialPassword || generateOpaqueToken(18),
          displayName: dto.name.trim(),
        });
        await this.firebaseAdmin.auth
          .setCustomUserClaims(fbUser.uid, { role: dto.role })
          .catch(() => null);
        uid = fbUser.uid;
      } catch (err) {
        throw new BadRequestException(
          err instanceof Error ? err.message : 'Failed to create Firebase Auth administrator',
        );
      }
    }

    const nowIso = new Date().toISOString();
    await this.firestore.set(
      FIRESTORE_COLLECTIONS.USERS,
      uid,
      {
        id: uid,
        email,
        name: dto.name.trim(),
        phone: dto.phone?.trim() || null,
        role: dto.role,
        status: AccountStatus.ACTIVE,
        adminRoleId: dto.adminRoleId || null,
        adminPermissions: dto.adminPermissions || [],
        emailVerified: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
      true,
    );

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_CREATE_ADMIN_USER',
      entityType: 'User',
      entityId: uid,
      details: { email, role: dto.role, adminRoleId: dto.adminRoleId || null },
    });

    return {
      id: uid,
      email,
      name: dto.name.trim(),
      role: dto.role,
      status: AccountStatus.ACTIVE,
      adminRoleId: dto.adminRoleId || null,
    };
  }

  async updateUserAccess(actor: AuthenticatedUser, userId: string, dto: UpdateUserAccessDto) {
    if (actor.id === userId) {
      if (dto.role && dto.role !== actor.role) {
        throw new ForbiddenException('Administrators cannot escalate or modify their own role');
      }
      if (dto.adminPermissions !== undefined || dto.adminRoleId !== undefined) {
        throw new ForbiddenException('Administrators cannot modify their own permissions');
      }
      if (dto.status && dto.status !== AccountStatus.ACTIVE) {
        throw new ForbiddenException('Administrators cannot suspend or terminate their own account');
      }
    }

    const target = await this.firestore.getById<UserDoc>(FIRESTORE_COLLECTIONS.USERS, userId);
    if (!target || target.deletedAt) {
      throw new NotFoundException('User not found');
    }

    if (
      (target.role === UserRole.SUPER_ADMIN || dto.role === UserRole.SUPER_ADMIN) &&
      actor.role !== UserRole.SUPER_ADMIN
    ) {
      throw new ForbiddenException('Only a Super Admin can modify or assign the SUPER_ADMIN role');
    }

    const patch: Record<string, unknown> = {};
    if (dto.status !== undefined) patch.status = dto.status;
    if (dto.role !== undefined) patch.role = dto.role;
    if (dto.adminRoleId !== undefined) patch.adminRoleId = dto.adminRoleId;
    if (dto.adminPermissions !== undefined) patch.adminPermissions = dto.adminPermissions;

    await this.firestore.update(FIRESTORE_COLLECTIONS.USERS, userId, patch);

    if (this.firebaseAdmin.isConfigured) {
      if (dto.status === AccountStatus.SUSPENDED || dto.status === AccountStatus.TERMINATED) {
        await this.firebaseAdmin.auth.updateUser(userId, { disabled: true }).catch(() => null);
        await this.firebaseAdmin.auth.revokeRefreshTokens(userId).catch(() => null);
      } else if (dto.status === AccountStatus.ACTIVE) {
        await this.firebaseAdmin.auth.updateUser(userId, { disabled: false }).catch(() => null);
      }
      if (dto.role) {
        await this.firebaseAdmin.auth.setCustomUserClaims(userId, { role: dto.role }).catch(() => null);
      }
    }

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_USER_ACCESS',
      entityType: 'User',
      entityId: userId,
      reason: dto.reason || null,
      details: {
        previousRole: target.role,
        newRole: dto.role ?? target.role,
        previousStatus: target.status,
        newStatus: dto.status ?? target.status,
      },
    });

    const updated = await this.firestore.getById<UserDoc>(FIRESTORE_COLLECTIONS.USERS, userId);
    return {
      id: updated?.id,
      email: updated?.email,
      name: updated?.name,
      role: updated?.role,
      status: updated?.status,
      adminRoleId: updated?.adminRoleId || null,
    };
  }

  async revokeUserSessions(actor: AuthenticatedUser, userId: string, reason?: string) {
    const target = await this.firestore.getById<UserDoc>(FIRESTORE_COLLECTIONS.USERS, userId);
    if (!target || target.deletedAt) {
      throw new NotFoundException('User not found');
    }

    const tokens = await this.firestore.query<{ id: string; userId?: string }>(
      FIRESTORE_COLLECTIONS.REFRESH_TOKENS,
      {
        filters: [{ field: 'userId', op: '==', value: userId }],
        limit: 100,
      },
    );
    for (const token of tokens) {
      await this.firestore.update(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, token.id, {
        revokedAt: new Date().toISOString(),
      });
    }
    if (this.firebaseAdmin.isConfigured) {
      await this.firebaseAdmin.auth.revokeRefreshTokens(userId).catch(() => null);
    }

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_REVOKE_USER_SESSIONS',
      entityType: 'User',
      entityId: userId,
      reason: reason || null,
      details: { revokedTokens: tokens.length },
    });

    return { revoked: true, revokedTokens: tokens.length };
  }
}
