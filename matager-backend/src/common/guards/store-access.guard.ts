import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountStatus, FIRESTORE_COLLECTIONS, UserRole } from '../enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { AuthenticatedUser, STORE_ROLES_KEY } from '../decorators/auth.decorators';

/**
 * Resolves a store from Cloud Firestore (by id, legacyId, or subdomain) and verifies
 * that the caller is SUPER_ADMIN, the store owner, or an ACTIVE store Employee/TeamMember
 * whose role satisfies any @StoreRoles(...) restriction on the route.
 */
@Injectable()
export class StoreAccessGuard implements CanActivate {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser | undefined;
    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    const rawStoreId = String(request.params?.storeId || '').trim();
    if (!rawStoreId) {
      throw new NotFoundException('Store identifier is required');
    }

    const cleanLegacy = rawStoreId.replace(/^store_/, '').trim();
    const prefixedLegacy = rawStoreId.startsWith('store_') ? rawStoreId : `store_${cleanLegacy}`;
    let store = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, rawStoreId);
    if (!store) {
      store =
        (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, cleanLegacy)) ||
        (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, prefixedLegacy)) ||
        (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', rawStoreId)) ||
        (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', cleanLegacy)) ||
        (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', prefixedLegacy)) ||
        (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'ownerId', cleanLegacy)) ||
        (await this.firestore.findOne<any>(
          FIRESTORE_COLLECTIONS.STORES,
          'subdomain',
          rawStoreId.toLowerCase(),
        )) ||
        (await this.firestore.findOne<any>(
          FIRESTORE_COLLECTIONS.STORES,
          'subdomain',
          `${cleanLegacy.toLowerCase()}.matager.com`,
        ));
    }

    if (!store) {
      const allStores = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.STORES, { limit: 200 });
      const rawLower = rawStoreId.toLowerCase();
      const cleanLower = cleanLegacy.toLowerCase();
      const prefixedLower = prefixedLegacy.toLowerCase();
      store =
        allStores.find((s) => {
          if (s.deletedAt) return false;
          const idL = String(s.id || '').toLowerCase();
          const legacyL = String(s.legacyId || '').toLowerCase();
          const ownerL = String(s.ownerId || '').toLowerCase();
          const subL = String(s.subdomain || '').toLowerCase();
          const subSlug = subL.split('.')[0];
          return (
            idL === rawLower ||
            idL === cleanLower ||
            idL === prefixedLower ||
            legacyL === rawLower ||
            legacyL === cleanLower ||
            legacyL === prefixedLower ||
            ownerL === cleanLower ||
            subL === rawLower ||
            subL === cleanLower ||
            (subSlug && (subSlug === rawLower || subSlug === cleanLower))
          );
        }) || null;
    }

    if (!store || store.deletedAt) {
      throw new NotFoundException(`Store "${rawStoreId}" was not found`);
    }

    request.resolvedStore = store;

    // Platform Super Admins and the store owner always hold full access to their store
    if (
      user.role === UserRole.SUPER_ADMIN ||
      (!user.employeeId && (store.ownerId === user.id || store.owner_id === user.id))
    ) {
      return true;
    }

    let member: any = null;
    if (user.employeeId) {
      // PIN-scoped employee tokens are strictly bound to their assigned store
      if (user.scopedStoreId && user.scopedStoreId !== store.id) {
        throw new ForbiddenException('You do not have access to this store');
      }
      const emp = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, user.employeeId);
      if (emp && emp.storeId === store.id) {
        member = emp;
      }
    } else {
      const members = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
        filters: [
          { field: 'storeId', op: '==', value: store.id },
          { field: 'userId', op: '==', value: user.id },
        ],
        limit: 1,
      });
      member = members[0] || null;
    }

    if (!member || member.deletedAt || String(member.status || '').toUpperCase() !== AccountStatus.ACTIVE) {
      throw new ForbiddenException('You do not have access to this store');
    }

    // Enforce fine-grained store-level RBAC when @StoreRoles(...) is declared on the route
    const requiredStoreRoles = this.reflector.getAllAndOverride<UserRole[]>(STORE_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredStoreRoles && requiredStoreRoles.length > 0) {
      const effectiveRole = String(member.role || user.role || '').toUpperCase() as UserRole;
      if (!requiredStoreRoles.includes(effectiveRole)) {
        throw new ForbiddenException(
          `Store role "${effectiveRole}" is not permitted to perform this action`,
        );
      }
    }

    request.storeMembership = member;
    return true;
  }
}
