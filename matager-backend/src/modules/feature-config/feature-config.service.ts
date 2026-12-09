import { BadRequestException, Injectable } from '@nestjs/common';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { FIRESTORE_COLLECTIONS, UserRole } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { CacheService } from '../cache/cache.service';
import {
  CONFIGURABLE_ROLES,
  FEATURE_BY_KEY,
  FEATURE_REGISTRY,
  ROLE_METADATA,
  buildDefaultGlobalFeatures,
  buildDefaultRolePermissions,
  normalizeRoleKey,
} from './feature-registry';
import {
  ResetFeatureConfigDto,
  UpdateFeatureConfigDto,
  UpdateUserOverridesDto,
} from './dto/feature-config.dto';

export interface UserFeatureOverrideRecord {
  displayName?: string;
  role?: string;
  features: Record<string, boolean>;
  updatedAt?: string;
}

export interface StoredFeatureConfigDoc {
  id: string;
  storeId: string;
  version: number;
  globalFeatures: Record<string, boolean>;
  rolePermissions: Record<string, Record<string, boolean>>;
  userOverrides: Record<string, UserFeatureOverrideRecord>;
  updatedBy?: string;
  updatedAt: string;
  createdAt: string;
}

export type FeatureResolutionSource =
  | 'owner_lock'
  | 'global_disabled'
  | 'parent_disabled'
  | 'user_override'
  | 'role_policy'
  | 'default';

export interface EffectivePermissionsResult {
  storeId: string;
  role: string;
  employeeId: string | null;
  userId: string;
  isOwner: boolean;
  isSuperAdmin: boolean;
  effectiveFeatures: Record<string, boolean>;
  surfaces: {
    dashboard: Record<string, boolean>;
    storefront: Record<string, boolean>;
    pos: Record<string, boolean>;
  };
  sourceMap: Record<string, FeatureResolutionSource>;
  version: number;
  updatedAt: string | null;
}

@Injectable()
export class FeatureConfigService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
  ) {}

  private cacheKey(storeId: string) {
    return `feature-config:store:${storeId}`;
  }

  private mergeWithDefaults(
    storeId: string,
    raw?: Partial<StoredFeatureConfigDoc> | null,
  ): StoredFeatureConfigDoc {
    const defaultGlobal = buildDefaultGlobalFeatures();
    const defaultRoles = buildDefaultRolePermissions();

    const globalFeatures: Record<string, boolean> = { ...defaultGlobal };
    if (raw?.globalFeatures && typeof raw.globalFeatures === 'object') {
      for (const [k, v] of Object.entries(raw.globalFeatures)) {
        if (FEATURE_BY_KEY.has(k) && typeof v === 'boolean') {
          globalFeatures[k] = v;
        }
      }
    }

    const rolePermissions: Record<string, Record<string, boolean>> = {};
    const allRoleKeys = new Set<string>([
      ...CONFIGURABLE_ROLES,
      ...Object.keys(raw?.rolePermissions || {}),
    ]);
    for (const roleKey of allRoleKeys) {
      const normalized = normalizeRoleKey(roleKey);
      const base = defaultRoles[normalized] || buildDefaultRolePermissions().VIEWER;
      const persisted = raw?.rolePermissions?.[roleKey] || raw?.rolePermissions?.[normalized] || {};
      rolePermissions[normalized] = { ...base };
      for (const [k, v] of Object.entries(persisted)) {
        if (FEATURE_BY_KEY.has(k) && typeof v === 'boolean') {
          rolePermissions[normalized][k] = v;
        }
      }
      // Guarantee STORE_OWNER always keeps feature_config access
      if (normalized === 'STORE_OWNER') {
        rolePermissions[normalized]['dashboard.feature_config'] = true;
      }
    }

    const userOverrides: Record<string, UserFeatureOverrideRecord> = {};
    if (raw?.userOverrides && typeof raw.userOverrides === 'object') {
      for (const [memberId, entry] of Object.entries(raw.userOverrides)) {
        if (!entry || typeof entry !== 'object') continue;
        const cleanFeatures: Record<string, boolean> = {};
        for (const [k, v] of Object.entries(entry.features || {})) {
          if (FEATURE_BY_KEY.has(k) && typeof v === 'boolean') {
            cleanFeatures[k] = v;
          }
        }
        if (Object.keys(cleanFeatures).length > 0) {
          userOverrides[memberId] = {
            displayName: entry.displayName,
            role: entry.role,
            features: cleanFeatures,
            updatedAt: entry.updatedAt,
          };
        }
      }
    }

    return {
      id: storeId,
      storeId,
      version: Number(raw?.version || 1),
      globalFeatures,
      rolePermissions,
      userOverrides,
      updatedBy: raw?.updatedBy,
      updatedAt: raw?.updatedAt || new Date().toISOString(),
      createdAt: raw?.createdAt || new Date().toISOString(),
    };
  }

  async getRawConfig(storeId: string): Promise<StoredFeatureConfigDoc> {
    const cached = await this.cache.get<StoredFeatureConfigDoc>(this.cacheKey(storeId));
    if (cached) return cached;

    const doc = await this.firestore.getById<StoredFeatureConfigDoc>(
      FIRESTORE_COLLECTIONS.STORE_FEATURE_CONFIGS,
      storeId,
    );
    const merged = this.mergeWithDefaults(storeId, doc);
    await this.cache.set(this.cacheKey(storeId), merged, 120);
    return merged;
  }

  async getStoreFeatureConfig(storeId: string) {
    const [config, employees] = await Promise.all([
      this.getRawConfig(storeId),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 200,
      }),
    ]);

    const sanitizedEmployees = employees
      .filter((e) => !e.deletedAt)
      .map((e) => ({
        id: e.id,
        userId: e.userId || null,
        employeeId: e.employeeId || null,
        name: e.name || 'Staff Member',
        email: e.email || '',
        initials: e.initials || String(e.name || 'S').slice(0, 2).toUpperCase(),
        role: normalizeRoleKey(e.role),
        rawRole: e.role || 'Cashier',
        status: e.status || 'ACTIVE',
        posNodeScope: e.posNodeScope || 'all',
        posNodeId: e.posNodeId || null,
      }));

    return {
      storeId,
      config,
      registry: FEATURE_REGISTRY,
      roles: ROLE_METADATA,
      employees: sanitizedEmployees,
    };
  }

  async getPublicStorefrontFeatures(storeId: string): Promise<Record<string, boolean>> {
    const config = await this.getRawConfig(storeId);
    const result: Record<string, boolean> = {};
    const storefrontEnabled = config.globalFeatures['storefront.enabled'] !== false;
    result['storefront.enabled'] = storefrontEnabled;

    for (const feature of FEATURE_REGISTRY) {
      if (feature.surface !== 'storefront' || feature.key === 'storefront.enabled') continue;
      if (!storefrontEnabled) {
        result[feature.key] = false;
        continue;
      }
      if (feature.parentKey && config.globalFeatures[feature.parentKey] === false) {
        result[feature.key] = false;
        continue;
      }
      result[feature.key] = config.globalFeatures[feature.key] !== false;
    }

    return result;
  }

  async getEffectivePermissions(
    storeId: string,
    user: AuthenticatedUser,
    storeMembership?: any,
    resolvedStore?: any,
  ): Promise<EffectivePermissionsResult> {
    const config = await this.getRawConfig(storeId);
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    const isOwner =
      !user.employeeId &&
      Boolean(
        resolvedStore &&
          (resolvedStore.ownerId === user.id || resolvedStore.owner_id === user.id),
      );

    const effectiveRole = isSuperAdmin
      ? 'SUPER_ADMIN'
      : isOwner
        ? 'STORE_OWNER'
        : normalizeRoleKey(storeMembership?.role || user.role);

    // Match user override by Employee doc ID, employeeId code, or userId
    const candidateKeys = [
      storeMembership?.id,
      storeMembership?.employeeId,
      user.employeeId,
      user.id,
    ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

    let matchedOverride: UserFeatureOverrideRecord | undefined;
    for (const key of candidateKeys) {
      if (config.userOverrides[key]) {
        matchedOverride = config.userOverrides[key];
        break;
      }
    }

    const roleMatrix =
      config.rolePermissions[effectiveRole] ||
      config.rolePermissions.VIEWER ||
      buildDefaultRolePermissions().VIEWER;

    const effectiveFeatures: Record<string, boolean> = {};
    const sourceMap: Record<string, FeatureResolutionSource> = {};

    // First pass: resolve direct toggle values
    for (const feature of FEATURE_REGISTRY) {
      const key = feature.key;

      if (feature.ownerLocked && (isOwner || isSuperAdmin)) {
        effectiveFeatures[key] = true;
        sourceMap[key] = 'owner_lock';
        continue;
      }

      if (config.globalFeatures[key] === false) {
        effectiveFeatures[key] = false;
        sourceMap[key] = 'global_disabled';
        continue;
      }

      if (isSuperAdmin) {
        effectiveFeatures[key] = true;
        sourceMap[key] = 'owner_lock';
        continue;
      }

      if (matchedOverride && typeof matchedOverride.features[key] === 'boolean') {
        effectiveFeatures[key] = matchedOverride.features[key];
        sourceMap[key] = 'user_override';
        continue;
      }

      if (typeof roleMatrix[key] === 'boolean') {
        effectiveFeatures[key] = roleMatrix[key];
        sourceMap[key] = 'role_policy';
        continue;
      }

      effectiveFeatures[key] =
        effectiveRole === 'STORE_OWNER' ? true : feature.defaultRoles.includes(effectiveRole);
      sourceMap[key] = 'default';
    }

    // Second pass: cascade parent disables to children
    for (const feature of FEATURE_REGISTRY) {
      if (feature.parentKey && effectiveFeatures[feature.parentKey] === false) {
        if (!(feature.ownerLocked && (isOwner || isSuperAdmin))) {
          effectiveFeatures[feature.key] = false;
          if (sourceMap[feature.key] !== 'global_disabled') {
            sourceMap[feature.key] = 'parent_disabled';
          }
        }
      }
    }

    const surfaces = {
      dashboard: {} as Record<string, boolean>,
      storefront: {} as Record<string, boolean>,
      pos: {} as Record<string, boolean>,
    };
    for (const feature of FEATURE_REGISTRY) {
      surfaces[feature.surface][feature.key] = effectiveFeatures[feature.key];
    }

    return {
      storeId,
      role: effectiveRole,
      employeeId: storeMembership?.id || user.employeeId || null,
      userId: user.id,
      isOwner,
      isSuperAdmin,
      effectiveFeatures,
      surfaces,
      sourceMap,
      version: config.version,
      updatedAt: config.updatedAt,
    };
  }

  private validateFeatureKeys(keys: string[]) {
    const unknown = keys.filter((k) => !FEATURE_BY_KEY.has(k));
    if (unknown.length > 0) {
      throw new BadRequestException(
        `Unknown feature key(s): ${unknown.slice(0, 5).join(', ')}`,
      );
    }
  }

  private async persistAndAudit(
    storeId: string,
    next: StoredFeatureConfigDoc,
    actor: AuthenticatedUser,
    action: string,
    summary: Record<string, unknown>,
  ) {
    const now = new Date().toISOString();
    const docToSave: StoredFeatureConfigDoc = {
      ...next,
      id: storeId,
      storeId,
      version: Number(next.version || 0) + 1,
      updatedBy: actor.id,
      updatedAt: now,
    };

    await this.firestore.set(
      FIRESTORE_COLLECTIONS.STORE_FEATURE_CONFIGS,
      storeId,
      docToSave,
      false,
    );

    await Promise.all([
      this.cache.del(this.cacheKey(storeId)),
      this.cache.delByPrefix('storefront:'),
      this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
        storeId,
        actorId: actor.id,
        actorEmail: actor.email || null,
        actorRole: actor.role,
        action,
        entityType: 'StoreFeatureConfig',
        entityId: storeId,
        metadata: summary,
        createdAt: now,
      }),
    ]);

    return docToSave;
  }

  async updateFeatureConfig(
    storeId: string,
    actor: AuthenticatedUser,
    dto: UpdateFeatureConfigDto,
  ) {
    const current = await this.getRawConfig(storeId);
    const next: StoredFeatureConfigDoc = {
      ...current,
      globalFeatures: { ...current.globalFeatures },
      rolePermissions: Object.fromEntries(
        Object.entries(current.rolePermissions).map(([r, perms]) => [r, { ...perms }]),
      ),
      userOverrides: Object.fromEntries(
        Object.entries(current.userOverrides).map(([id, rec]) => [
          id,
          { ...rec, features: { ...rec.features } },
        ]),
      ),
    };

    if (dto.globalFeatures) {
      this.validateFeatureKeys(Object.keys(dto.globalFeatures));
      for (const [k, v] of Object.entries(dto.globalFeatures)) {
        if (typeof v !== 'boolean') continue;
        // Prevent disabling feature_config globally
        if (k === 'dashboard.feature_config' && v === false) continue;
        next.globalFeatures[k] = v;
      }
    }

    if (dto.rolePermissions) {
      for (const [rawRole, perms] of Object.entries(dto.rolePermissions)) {
        if (!perms || typeof perms !== 'object') continue;
        this.validateFeatureKeys(Object.keys(perms));
        const role = normalizeRoleKey(rawRole);
        if (!next.rolePermissions[role]) {
          next.rolePermissions[role] = { ...buildDefaultRolePermissions().VIEWER };
        }
        for (const [k, v] of Object.entries(perms)) {
          if (typeof v !== 'boolean') continue;
          if (role === 'STORE_OWNER' && k === 'dashboard.feature_config') {
            next.rolePermissions[role][k] = true;
            continue;
          }
          next.rolePermissions[role][k] = v;
        }
      }
    }

    if (dto.userOverrides) {
      for (const [memberId, entry] of Object.entries(dto.userOverrides)) {
        if (!entry || typeof entry !== 'object') continue;
        const featureEntries = entry.features || {};
        this.validateFeatureKeys(Object.keys(featureEntries));
        const existing = next.userOverrides[memberId]?.features || {};
        const updatedFeatures: Record<string, boolean> = { ...existing };
        for (const [k, v] of Object.entries(featureEntries)) {
          if (v === null || v === undefined) {
            delete updatedFeatures[k];
          } else if (typeof v === 'boolean') {
            updatedFeatures[k] = v;
          }
        }
        if (Object.keys(updatedFeatures).length === 0) {
          delete next.userOverrides[memberId];
        } else {
          next.userOverrides[memberId] = {
            displayName: entry.displayName ?? next.userOverrides[memberId]?.displayName,
            role: entry.role ?? next.userOverrides[memberId]?.role,
            features: updatedFeatures,
            updatedAt: new Date().toISOString(),
          };
        }
      }
    }

    return this.persistAndAudit(storeId, next, actor, 'FEATURE_CONFIG_UPDATED', {
      updatedGlobalCount: Object.keys(dto.globalFeatures || {}).length,
      updatedRoles: Object.keys(dto.rolePermissions || {}),
      updatedUsers: Object.keys(dto.userOverrides || {}),
    });
  }

  async updateRolePermissions(
    storeId: string,
    rawRole: string,
    actor: AuthenticatedUser,
    permissions: Record<string, boolean>,
  ) {
    const role = normalizeRoleKey(rawRole);
    return this.updateFeatureConfig(storeId, actor, {
      rolePermissions: { [role]: permissions },
    });
  }

  async updateUserOverrides(
    storeId: string,
    memberId: string,
    actor: AuthenticatedUser,
    dto: UpdateUserOverridesDto,
  ) {
    if (!memberId || !memberId.trim()) {
      throw new BadRequestException('memberId is required');
    }
    return this.updateFeatureConfig(storeId, actor, {
      userOverrides: {
        [memberId.trim()]: {
          displayName: dto.displayName,
          role: dto.role,
          features: dto.features,
        },
      },
    });
  }

  async resetFeatureConfig(
    storeId: string,
    actor: AuthenticatedUser,
    dto: ResetFeatureConfigDto,
  ) {
    const scope = dto.scope || 'all';
    const current = await this.getRawConfig(storeId);
    const next: StoredFeatureConfigDoc = {
      ...current,
      globalFeatures:
        scope === 'all' || scope === 'global'
          ? buildDefaultGlobalFeatures()
          : { ...current.globalFeatures },
      rolePermissions:
        scope === 'all' || scope === 'roles'
          ? buildDefaultRolePermissions()
          : { ...current.rolePermissions },
      userOverrides:
        scope === 'all' || scope === 'users' ? {} : { ...current.userOverrides },
    };

    return this.persistAndAudit(storeId, next, actor, 'FEATURE_CONFIG_RESET', {
      scope,
    });
  }
}
