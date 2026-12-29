"use client";

import React, { useEffect, useRef } from "react";
import type { StorefrontDirectoryItem } from "./types";

interface Options {
    stores: StorefrontDirectoryItem[];
    currentStoreId: string;
    isAr: boolean;
    enabled: boolean;
    onSelectStore: (id: string) => void;
}

const isCurrent = (s: StorefrontDirectoryItem, id: string) => s.id === id || s.legacyId === id;

/** Do not steal the gesture from inputs or horizontal scrollers. */
function isBlocked(target: EventTarget | null, root: Element) {
    let el = target as Element | null;
    while (el && el !== root) {
        if (el.matches("input, textarea, select, [data-no-swipe]")) return true;
        const x = getComputedStyle(el).overflowX;
        if ((x === "auto" || x === "scroll") && el.scrollWidth > el.clientWidth) return true;
        el = el.parentElement;
    }
    return false;
}

export function useStoreSwipe({ stores, currentStoreId, isAr, enabled, onSelectStore }: Options) {
    const start = useRef<{ x: number; y: number; t: number } | null>(null);

    return {
        onTouchStart: (e: React.TouchEvent) => {
            start.current = null;
            if (!enabled || e.touches.length !== 1 || isBlocked(e.target, e.currentTarget)) return;
            const { clientX: x, clientY: y } = e.touches[0];
            // Screen edges belong to the browser's back/forward gesture.
            if (x < 24 || x > window.innerWidth - 24) return;
            start.current = { x, y, t: Date.now() };
        },
        onTouchCancel: () => {
            start.current = null;
        },
        onTouchEnd: (e: React.TouchEvent) => {
            const s = start.current;
            start.current = null;
            if (!s) return;
            const dx = e.changedTouches[0].clientX - s.x;
            const dy = e.changedTouches[0].clientY - s.y;
            if (Date.now() - s.t > 600 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            const i = stores.findIndex((st) => isCurrent(st, currentStoreId));
            if (i < 0 || stores.length < 2) return;
            // LTR: swipe left = next. RTL is mirrored.
            const step = (dx < 0 ? 1 : -1) * (isAr ? -1 : 1);
            onSelectStore(stores[(i + step + stores.length) % stores.length].id);
        },
    };
}

/** Visible store strip: shows that swiping exists and works with mouse and keyboard. */
export function StoreRail({
    stores,
    currentStoreId,
    isAr,
    onSelectStore,
}: Omit<Options, "enabled">) {
    const active = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        active.current?.scrollIntoView({ inline: "center", block: "nearest" });
    }, [currentStoreId, stores]);

    if (stores.length < 2) return null;

    return (
        <nav
            data-no-swipe
            aria-label={isAr ? "المتاجر" : "Stores"}
            className="flex gap-2 overflow-x-auto px-4 py-2 border-b border-[var(--color-border-subtle)]"
        >
            {stores.map((s) => {
                const on = isCurrent(s, currentStoreId);
                return (
                    <button
                        key={s.id}
                        ref={on ? active : undefined}
                        type="button"
                        aria-current={on ? "page" : undefined}
                        onClick={() => !on && onSelectStore(s.id)}
                        className={`shrink-0 min-h-10 max-w-[180px] truncate px-4 rounded-full border text-xs font-semibold ${on
                                ? "bg-[var(--store-accent,var(--color-primary))] border-transparent text-white"
                                : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)]"
                            }`}
                    >
                        {s.name}
                    </button>
                );
            })}
        </nav>
    );
}