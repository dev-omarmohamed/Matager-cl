import { apiClient } from "./api-client";

export type FeatureSurface = "dashboard" | "storefront" | "pos";
export type FeatureRiskLevel = "low" | "medium" | "high";
export type FeatureResolutionSource =
  | "owner_lock"
  | "global_disabled"
  | "parent_disabled"
  | "user_override"
  | "role_policy"
  | "default";

export interface FeatureDefinition {
  key: string;
  surface: FeatureSurface;
  group: string;
  groupAr: string;
  label: string;
  labelAr: string;
  description: string;
  descriptionAr: string;
  parentKey?: string;
  risk: FeatureRiskLevel;
  defaultGlobal: boolean;
  defaultRoles: string[];
  ownerLocked?: boolean;
}

export interface RoleMetadata {
  role: string;
  label: string;
  labelAr: string;
  description: string;
  descriptionAr: string;
  locked?: boolean;
}

export interface FeatureConfigEmployee {
  id: string;
  userId: string | null;
  employeeId: string | null;
  name: string;
  email: string;
  initials: string;
  role: string;
  rawRole: string;
  status: string;
  posNodeScope: string;
  posNodeId: string | null;
}

export interface UserFeatureOverrideRecord {
  displayName?: string;
  role?: string;
  features: Record<string, boolean>;
  updatedAt?: string;
}

export interface StoredFeatureConfig {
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

export interface StoreFeatureConfigResponse {
  storeId: string;
  config: StoredFeatureConfig;
  registry: FeatureDefinition[];
  roles: RoleMetadata[];
  employees: FeatureConfigEmployee[];
}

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

export async function fetchStoreFeatureConfig(
  storeId: string,
): Promise<StoreFeatureConfigResponse> {
  return apiClient.get<StoreFeatureConfigResponse>(
    `/stores/${encodeURIComponent(storeId)}/feature-config`,
  );
}

export async function fetchEffectivePermissions(
  storeId: string,
): Promise<EffectivePermissionsResult> {
  return apiClient.get<EffectivePermissionsResult>(
    `/stores/${encodeURIComponent(storeId)}/feature-config/effective`,
  );
}

export async function updateStoreFeatureConfig(
  storeId: string,
  payload: {
    globalFeatures?: Record<string, boolean>;
    rolePermissions?: Record<string, Record<string, boolean>>;
    userOverrides?: Record<
      string,
      {
        displayName?: string;
        role?: string;
        features: Record<string, boolean | null>;
      }
    >;
  },
): Promise<StoredFeatureConfig> {
  return apiClient.put<StoredFeatureConfig>(
    `/stores/${encodeURIComponent(storeId)}/feature-config`,
    payload,
  );
}

export async function updateRolePermissions(
  storeId: string,
  role: string,
  permissions: Record<string, boolean>,
): Promise<StoredFeatureConfig> {
  return apiClient.patch<StoredFeatureConfig>(
    `/stores/${encodeURIComponent(storeId)}/feature-config/role/${encodeURIComponent(role)}`,
    { permissions },
  );
}

export async function updateUserOverrides(
  storeId: string,
  memberId: string,
  payload: {
    features: Record<string, boolean | null>;
    displayName?: string;
    role?: string;
  },
): Promise<StoredFeatureConfig> {
  return apiClient.patch<StoredFeatureConfig>(
    `/stores/${encodeURIComponent(storeId)}/feature-config/user/${encodeURIComponent(memberId)}`,
    payload,
  );
}

export async function resetStoreFeatureConfig(
  storeId: string,
  scope: "all" | "global" | "roles" | "users" = "all",
): Promise<StoredFeatureConfig> {
  return apiClient.post<StoredFeatureConfig>(
    `/stores/${encodeURIComponent(storeId)}/feature-config/reset`,
    { scope },
  );
}
