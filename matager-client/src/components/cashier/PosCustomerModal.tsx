"use client";

import React, { useEffect, useState } from "react";
import { Award, Search, UserPlus, X } from "lucide-react";
import { useDashboardLanguage } from "@/lib/i18n";
import { posApi, PosCustomer } from "@/lib/pos-api";

interface PosCustomerModalProps {
  storeId: string;
  currency: string;
  selectedCustomer: PosCustomer | null;
  onSelect: (customer: PosCustomer | null) => void;
  onClose: () => void;
}

export const PosCustomerModal: React.FC<PosCustomerModalProps> = ({
  storeId,
  currency,
  selectedCustomer,
  onSelect,
  onClose,
}) => {
  const { locale, dir, t } = useDashboardLanguage();
  const pt = t.pos;
  const isAr = locale === "ar";

  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState<PosCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const fetchCustomers = async (q = query) => {
    setLoading(true);
    setError(null);
    try {
      const list = await posApi.searchCustomers(storeId, q.trim() || undefined);
      setCustomers(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load customers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchCustomers("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    setError(null);
    try {
      const created = await posApi.createCustomer(storeId, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
      });
      onSelect(created);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to create customer");
    }
  };

  return (
    <div dir={dir} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden shadow-[var(--shadow-pop)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)] bg-[var(--color-canvas)]">
          <h2 className="text-base font-bold text-[var(--color-text-primary)]">{pt.customers}</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {pt.quickAddCustomer}
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-[var(--color-text-muted)]">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] text-[var(--color-status-red)] text-xs">
              {error}
            </div>
          )}

          {creating && (
            <form onSubmit={handleCreate} className="p-4 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-primary-light)] space-y-3">
              <div className="text-xs font-bold text-[var(--color-primary-light)]">{pt.quickAddCustomer}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={pt.customerName}
                  className="px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs"
                />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010xxxxxxxx / +20..."
                  className="px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs"
                />
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isAr ? "البريد الإلكتروني (اختياري)" : "Email (optional)"}
                className="w-full px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[var(--color-status-green-solid)] hover:brightness-110 text-white text-xs font-semibold"
              >
                {pt.saveCustomer}
              </button>
            </form>
          )}

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchCustomers(query)}
                placeholder={pt.customerSearchPlaceholder}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => fetchCustomers(query)}
              className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-xs font-semibold"
            >
              {isAr ? "بحث" : "Search"}
            </button>
          </div>

          {selectedCustomer && (
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                onClose();
              }}
              className="w-full py-2 rounded-xl border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:text-[var(--color-status-red)]"
            >
              {isAr ? "إزالة العميل (البيع لعميل نقدي)" : "Detach Customer (Walk-in Guest)"}
            </button>
          )}

          <div className="space-y-2">
            {loading ? (
              <div className="text-center py-8 text-xs text-[var(--color-text-muted)]">
                {isAr ? "جاري التحميل..." : "Loading..."}
              </div>
            ) : customers.length === 0 ? (
              <div className="text-center py-8 text-xs text-[var(--color-text-muted)]">
                {isAr ? "لا يوجد عملاء مطابقون" : "No matching customers"}
              </div>
            ) : (
              customers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelect(c);
                    onClose();
                  }}
                  className={`w-full text-start p-3.5 rounded-xl border transition flex items-center justify-between ${
                    selectedCustomer?.id === c.id
                      ? "border-[var(--color-primary-light)] bg-[var(--color-primary)]"
                      : "border-[var(--color-border)] bg-[var(--color-canvas)] hover:border-[var(--color-primary-light)]"
                  }`}
                >
                  <div>
                    <div className="font-semibold text-xs text-[var(--color-text-primary)]">
                      {c.name} {c.tier !== "REGULAR" && <span className="text-[var(--color-status-amber)]">({c.tier})</span>}
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                      {c.phone} · {c.ordersCount} {isAr ? "طلب" : "orders"}
                    </div>
                  </div>
                  <div className="text-end text-[11px] space-y-0.5">
                    <div className="inline-flex items-center gap-1 text-[var(--color-status-green)] font-semibold">
                      <Award className="w-3.5 h-3.5" />
                      {c.loyaltyPoints} {isAr ? "نقطة" : "pts"}
                    </div>
                    {c.outstandingBalance > 0 && (
                      <div className="text-[var(--color-status-amber)] font-medium">
                        {pt.creditBalance}: {c.outstandingBalance} {currency}
                      </div>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
