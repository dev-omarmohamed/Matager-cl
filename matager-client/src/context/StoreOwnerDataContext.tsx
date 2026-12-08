"use client";

import React, { createContext, useContext } from "react";
import {
  useStoreOwnerDataInternal,
  type UseStoreOwnerDataResult,
} from "@/lib/useStoreOwnerData";

const StoreOwnerDataContext = createContext<UseStoreOwnerDataResult | null>(null);

interface StoreOwnerDataProviderProps {
  customUid?: string;
  children: React.ReactNode;
}

/**
 * Single-instance provider for merchant dashboard store data.
 *
 * Mount once at the dashboard shell so all 11+ child panels (TopNav, KpiStrip,
 * OverviewPanel, RecentOrders, InventoryPanel, Discounts, FinancePanel,
 * CustomersPanel, PosNodeManager, TeamRoster, OrderDetailsModal) share one
 * deduplicated backend fetch / RTDB subscription instead of spawning 12x
 * parallel network & listener storms.
 */
export const StoreOwnerDataProvider: React.FC<StoreOwnerDataProviderProps> = ({
  customUid,
  children,
}) => {
  const value = useStoreOwnerDataInternal(customUid);
  return (
    <StoreOwnerDataContext.Provider value={value}>
      {children}
    </StoreOwnerDataContext.Provider>
  );
};

export function useOptionalStoreOwnerDataContext(): UseStoreOwnerDataResult | null {
  return useContext(StoreOwnerDataContext);
}
