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
      <div onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className={`relative z-10 w-full max-w-lg max-h-[80vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden ${
          isDark
            ? "bg-[#090b10] border-white/[0.1] text-white"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        <div
          className={`px-5 py-4 border-b flex items-center justify-between ${
            isDark ? "border-white/[0.08]" : "border-slate-200"
          }`}
        >
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-[#0083FE]" />
            <h2 className="text-sm font-black">{isAr ? "تصفح المتاجر" : "Browse Stores"}</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl hover:bg-white/[0.08]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-white/[0.06]">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAr ? "ابحث عن متجر..." : "Search stores..."}
              className={`w-full h-9 pl-9 pr-3 rounded-xl text-xs border focus:outline-none focus:border-[#0083FE] ${
                isDark
                  ? "bg-white/[0.04] border-white/[0.1] text-white"
                  : "bg-slate-100 border-slate-200 text-slate-900"
              }`}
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
                className={`w-full p-3 rounded-2xl border flex items-center justify-between gap-3 text-start transition-all ${
                  isCurrent
                    ? "bg-[#0083FE]/15 border-[#0083FE]"
                    : isDark
                      ? "bg-white/[0.03] border-white/[0.08] hover:bg-white/[0.06]"
                      : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0052FF] to-[#0083FE] text-white flex items-center justify-center shrink-0 overflow-hidden">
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
                {isCurrent && <CheckCircle2 className="w-4 h-4 text-[#0083FE] shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
