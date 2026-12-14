"use client";

import React, { useState } from "react";
import { X, Store, Search, CheckCircle2 } from "lucide-react";
import type { StorefrontDirectoryItem } from "./types";

interface StorefrontSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  isAr: boolean;
  stores: StorefrontDirectoryItem[];
  currentStoreId: string;
  onSelectStore: (storeId: string) => void;
}

export function StorefrontSwitcherModal({
  isOpen,
  onClose,
  isDark,
  isAr,
  stores,
  currentStoreId,
  onSelectStore,
}: StorefrontSwitcherModalProps) {
  const [query, setQuery] = useState("");

  if (!isOpen) return null;

  const filtered = stores.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.category || "").toLowerCase().includes(q) ||
      (s.subdomain || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div onClick={onClose} className="absolute inset-0 bg-[var(--color-overlay-wash)] backdrop-blur-sm" />
      <div className="relative z-10 w-full max-w-lg max-h-[80vh] flex flex-col rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-pop)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-[var(--store-accent,var(--color-primary-light))]" />
            <h2 className="font-heading text-sm font-semibold">{isAr ? "تصفح المتاجر" : "Browse Stores"}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? "إغلاق" : "Close"}
            className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-[var(--color-border-subtle)]">
          <div className="relative">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAr ? "ابحث عن متجر..." : "Search stores..."}
              className="field h-9 ps-9 pe-3"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {filtered.map((s) => {
            const isCurrent = s.id === currentStoreId || s.legacyId === currentStoreId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onSelectStore(s.id);
                  onClose();
                }}
                className={`w-full p-3 rounded-[var(--radius-cards)] border flex items-center justify-between gap-3 text-start transition-colors ${
                  isCurrent
                    ? "bg-[color-mix(in_srgb,var(--store-accent,var(--color-primary))_12%,transparent)] border-[var(--store-accent,var(--color-primary-light))]"
                    : "bg-[var(--color-surface-elevated)] border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)] text-white flex items-center justify-center shrink-0 overflow-hidden">
                    {s.logoUrl ? (
                      <img src={s.logoUrl} alt={s.name} className="w-full h-full object-cover" />
                    ) : (
                      <Store className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{s.name}</p>
                    <p className="text-[11px] opacity-60 truncate">
                      {s.category || "Retail"} · {s.currency}
                    </p>
                  </div>
                </div>
                {isCurrent && <CheckCircle2 className="w-4 h-4 text-[var(--store-accent,#2f5bff)] shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
