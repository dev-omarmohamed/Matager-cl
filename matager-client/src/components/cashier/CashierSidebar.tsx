"use client";

import React from "react";
import { LayoutGrid, DownloadCloud, PauseCircle, Zap } from "lucide-react";
import type {
    CashierProduct,
    CashierTeamAccount,
    CashierViewTab,
} from "@/lib/cashier-service";

interface CashierSidebarProps {
    isDark: boolean;
    activeView: CashierViewTab;
    onSelectView: (view: CashierViewTab) => void;
    posProductCount: number;
    storefrontProducts: CashierProduct[];
    heldOrdersCount: number;
    onlineOrdersCount: number;
    importingId: string | null;
    onImportProduct: (product: CashierProduct) => void;
    onImportAllStorefront: () => void;
    storeUid?: string;
    cashierMember?: CashierTeamAccount | null;
    onSignOut?: () => void;
    allowedFeatures?: Record<string, boolean>;
}

export function CashierSidebar({
    activeView,
    onSelectView,
    posProductCount,
    storefrontProducts,
    heldOrdersCount,
    onlineOrdersCount,
    allowedFeatures,
}: CashierSidebarProps) {
    const canPos = (key: string) => !allowedFeatures || allowedFeatures[key] !== false;
    const allNavItems: Array<{
        id: CashierViewTab;
        label: string;
        sublabel: string;
        icon: React.ComponentType<{ className?: string }>;
        badge?: number;
        accent?: string;
        featureKey?: string;
    }> = [
            {
                id: "catalog",
                label: "POS Catalog",
                sublabel: "POS & Both channels",
                icon: LayoutGrid,
                badge: posProductCount,
                featureKey: "pos.catalog",
            },
            {
                id: "import_storefront",
                label: "Storefront Import",
                sublabel: "Channel: storefront",
                icon: DownloadCloud,
                badge: storefrontProducts.length,
                accent: "amber",
                featureKey: "pos.import_storefront",
            },
            {
                id: "held_orders",
                label: "Held Orders",
                sublabel: "Paused registers",
                icon: PauseCircle,
                badge: heldOrdersCount,
                featureKey: "pos.held_orders",
            },
            {
                id: "online_orders",
                label: "FastCart Queue",
                sublabel: "Live web orders",
                icon: Zap,
                badge: onlineOrdersCount,
                featureKey: "pos.online_orders",
            },
        ];
    const navItems = allNavItems.filter((item) => !item.featureKey || canPos(item.featureKey));

    return (
        <aside className="h-full min-h-0 flex flex-col border-e border-[var(--color-border-subtle)] bg-[var(--color-surface)] text-[var(--color-text-primary)]">
            {/* Aside Navigation Views */}
            <div className="p-2.5 border-b border-[var(--color-border-subtle)] space-y-1">
                <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.11em] text-[var(--color-text-muted)]">
                    Workspace Views
                </p>

                {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.id;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelectView(item.id)}
                            aria-pressed={isActive}
                            className={`group w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-start border transition-[background-color,border-color,color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_55%,transparent)] ${isActive
                                ? "bg-[var(--color-surface-elevated)] border-[var(--color-border)] text-[var(--color-text-primary)] shadow-[inset_2px_0_0_var(--color-primary-light)] rtl:shadow-[inset_-2px_0_0_var(--color-primary-light)]"
                                : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
                                }`}
                        >
                            <div className="flex items-center gap-2.5 min-w-0">
                                <Icon className={`w-4 h-4 shrink-0 transition-colors ${isActive ? "text-[var(--color-primary-light)]" : "text-[var(--color-text-muted)] group-hover:text-[var(--color-text-secondary)]"}`} />
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold truncate leading-tight">{item.label}</p>
                                    <p className="text-[10px] truncate text-[var(--color-text-muted)]">
                                        {item.sublabel}
                                    </p>
                                </div>
                            </div>

                            {typeof item.badge === "number" && (
                                <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold font-mono tabular-nums shrink-0 border transition-colors ${item.accent === "amber" && item.badge > 0
                                        ? "bg-[var(--color-status-amber-bg)] text-[var(--color-status-amber)] border-[var(--color-status-amber-border)]"
                                        : isActive
                                            ? "bg-[var(--color-status-blue-bg)] text-[var(--color-primary-light)] border-[var(--color-status-blue-border)]"
                                            : "bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)] border-[var(--color-border-subtle)]"
                                        }`}
                                >
                                    {item.badge}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

        </aside>
    );
}