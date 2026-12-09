"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  fetchEffectivePermissions,
  type EffectivePermissionsResult,
} from "@/lib/feature-config-service";

interface FeatureConfigContextValue {
  effective: EffectivePermissionsResult | null;
  isLoading: boolean;
  error: string | null;
  /** Returns true if the feature is enabled for the active user (defaults to true before load). */
  can: (featureKey: string) => boolean;
  reload: () => Promise<void>;
}

const FeatureConfigContext = createContext<FeatureConfigContextValue>({
  effective: null,
  isLoading: false,
  error: null,
  can: () => true,
  reload: async () => {},
});

export function FeatureConfigProvider({
  storeId,
  children,
}: {
  storeId?: string | null;
  children: React.ReactNode;
}) {
  const [effective, setEffective] = useState<EffectivePermissionsResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!storeId) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchEffectivePermissions(storeId);
      setEffective(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load feature permissions");
    } finally {
      setIsLoading(false);
    }
  }, [storeId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const can = useCallback(
    (featureKey: string): boolean => {
      if (!effective) return true;
      if (featureKey in effective.effectiveFeatures) {
        return effective.effectiveFeatures[featureKey] !== false;
      }
      return true;
    },
    [effective],
  );

  const value = useMemo(
    () => ({ effective, isLoading, error, can, reload }),
    [effective, isLoading, error, can, reload],
  );

  return (
    <FeatureConfigContext.Provider value={value}>
      {children}
    </FeatureConfigContext.Provider>
  );
}

export function useFeatureConfig() {
  return useContext(FeatureConfigContext);
}
