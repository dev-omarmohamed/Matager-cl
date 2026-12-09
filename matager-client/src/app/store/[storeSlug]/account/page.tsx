"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, User, MapPin, Package, LogOut, Plus, Trash2 } from "lucide-react";
import { useTheme } from "@/theme/useTheme";
import { useDashboardLanguage } from "@/lib/i18n";
import { useAuth } from "@/context/AuthContext";
import {
  EGYPT_GOVERNORATES,
  formatStorefrontPrice,
  getStorefrontDict,
} from "@/lib/storefront-i18n";
import {
  createCustomerAddress,
  deleteCustomerAddress,
  fetchCustomerAddresses,
  fetchCustomerOrders,
  registerStorefrontCustomer,
} from "@/components/storefront/storefront-service";
import type { CustomerSavedAddress } from "@/components/storefront/types";

export default function StoreCustomerAccountPage() {
  const params = useParams<{ storeSlug: string }>();
  const storeSlug = params?.storeSlug || "store";
  const { theme } = useTheme();
  const isDark = theme !== "light";
  const { locale } = useDashboardLanguage();
  const isAr = locale === "ar";
  const dict = getStorefrontDict(isAr ? "ar" : "en");
  const { user, isAuthenticated, login, logout, refreshSession } = useAuth();

  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [orders, setOrders] = useState<any[]>([]);
  const [addresses, setAddresses] = useState<CustomerSavedAddress[]>([]);
  const [addrForm, setAddrForm] = useState({
    label: "Home",
    recipientName: "",
    phone: "",
    governorate: "Cairo",
    city: "New Cairo",
    street: "",
  });

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchCustomerOrders(storeSlug).then(setOrders).catch(() => null);
    fetchCustomerAddresses(storeSlug).then(setAddresses).catch(() => null);
  }, [isAuthenticated, storeSlug]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      if (authMode === "login") {
        await login(email.trim(), password, { surface: "storefront", rememberDevice: true });
      } else {
        await registerStorefrontCustomer({
          name: name.trim(),
          email: email.trim(),
          password,
          phone: phone.trim() || undefined,
          storeId: storeSlug,
        });
        await refreshSession();
      }
    } catch (err: any) {
      setAuthError(err?.message || (isAr ? "تعذر تسجيل الدخول" : "Authentication failed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createCustomerAddress(storeSlug, addrForm);
      setAddresses((prev) => [created, ...prev]);
      setAddrForm({
        label: "Home",
        recipientName: "",
        phone: "",
        governorate: "Cairo",
        city: "New Cairo",
        street: "",
      });
    } catch {}
  };

  const inputCls = `w-full h-10 px-3 rounded-xl text-xs border focus:outline-none focus:border-[#0083FE] ${
    isDark ? "bg-white/[0.04] border-white/10 text-white" : "bg-slate-50 border-slate-300"
  }`;

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className={`min-h-screen py-10 px-4 ${
        isDark ? "bg-[#040507] text-white" : "bg-slate-50 text-slate-900"
      }`}
    >
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href={`/store/${encodeURIComponent(storeSlug)}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0083FE] hover:underline"
          >
            <ArrowLeft className={`w-3.5 h-3.5 ${isAr ? "rotate-180" : ""}`} />
            <span>{dict.cart.continueShopping}</span>
          </Link>
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/30 text-rose-400 text-xs font-bold"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{dict.account.signOut}</span>
            </button>
          )}
        </div>

        {!isAuthenticated ? (
          <div
            className={`max-w-md mx-auto rounded-3xl border p-6 space-y-4 ${
              isDark ? "bg-[#0a0d14] border-white/10" : "bg-white border-slate-200"
            }`}
          >
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAuthMode("login")}
                className={`flex-1 h-9 rounded-xl text-xs font-bold ${
                  authMode === "login" ? "bg-[#0083FE] text-white" : "bg-white/5 opacity-70"
                }`}
              >
                {dict.account.signIn}
              </button>
              <button
                type="button"
                onClick={() => setAuthMode("register")}
                className={`flex-1 h-9 rounded-xl text-xs font-bold ${
                  authMode === "register" ? "bg-[#0083FE] text-white" : "bg-white/5 opacity-70"
                }`}
              >
                {dict.account.register}
              </button>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuth} className="space-y-3">
              {authMode === "register" && (
                <>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={dict.checkout.fullName}
                    className={inputCls}
                  />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={dict.checkout.phone}
                    className={inputCls}
                  />
                </>
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com"
                className={inputCls}
              />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isAr ? "كلمة المرور" : "Password"}
                className={inputCls}
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 rounded-xl bg-[#0083FE] text-white text-xs font-black disabled:opacity-50"
              >
                {authMode === "login" ? dict.account.signIn : dict.account.register}
              </button>
            </form>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Profile & Orders */}
            <div className="space-y-5">
              <div
                className={`rounded-3xl border p-5 flex items-center gap-3 ${
                  isDark ? "bg-[#0a0d14] border-white/10" : "bg-white border-slate-200"
                }`}
              >
                <div className="w-11 h-11 rounded-2xl bg-[#0083FE]/20 text-[#0083FE] flex items-center justify-center">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-black">{user?.name}</p>
                  <p className="text-xs opacity-65">{user?.email}</p>
                </div>
              </div>

              <div
                className={`rounded-3xl border p-5 space-y-3 ${
                  isDark ? "bg-[#0a0d14] border-white/10" : "bg-white border-slate-200"
                }`}
              >
                <h2 className="text-sm font-black flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#0083FE]" />
                  <span>{dict.account.orderHistory}</span>
                </h2>
                {orders.length === 0 ? (
                  <p className="text-xs opacity-60">{dict.orders.empty}</p>
                ) : (
                  <div className="space-y-2.5">
                    {orders.map((o) => (
                      <div
                        key={o.id}
                        className="p-3 rounded-2xl border border-white/10 flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-black text-[#0083FE]">{o.orderNumber}</p>
                          <p className="opacity-60">{o.status}</p>
                        </div>
                        <p className="font-black">
                          {formatStorefrontPrice(o.totalAmount, o.currency, isAr ? "ar" : "en")}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Saved Egyptian Addresses */}
            <div
              className={`rounded-3xl border p-5 space-y-4 ${
                isDark ? "bg-[#0a0d14] border-white/10" : "bg-white border-slate-200"
              }`}
            >
              <h2 className="text-sm font-black flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#0083FE]" />
                <span>{dict.account.addresses}</span>
              </h2>
              <div className="space-y-2">
                {addresses.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-2xl border border-white/10 flex items-start justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold">
                        {a.label || "Home"} · {a.recipientName}
                      </p>
                      <p className="opacity-70">
                        {a.street}, {a.city}, {a.governorate}
                      </p>
                      <p className="opacity-55">{a.phone}</p>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete address"
                      onClick={async () => {
                        await deleteCustomerAddress(storeSlug, a.id).catch(() => null);
                        setAddresses((prev) => prev.filter((x) => x.id !== a.id));
                      }}
                      className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddAddress} className="space-y-2.5 pt-3 border-t border-white/10">
                <p className="text-xs font-bold flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  <span>{dict.account.addAddress}</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={addrForm.recipientName}
                    onChange={(e) => setAddrForm((p) => ({ ...p, recipientName: e.target.value }))}
                    placeholder={dict.checkout.fullName}
                    className={inputCls}
                  />
                  <input
                    type="tel"
                    required
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder={dict.checkout.phone}
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={addrForm.governorate}
                    onChange={(e) => setAddrForm((p) => ({ ...p, governorate: e.target.value }))}
                    className={inputCls}
                  >
                    {EGYPT_GOVERNORATES.map((g) => (
                      <option key={g.id} value={g.en}>
                        {isAr ? g.ar : g.en}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={addrForm.city}
                    onChange={(e) => setAddrForm((p) => ({ ...p, city: e.target.value }))}
                    placeholder={dict.checkout.city}
                    className={inputCls}
                  />
                </div>
                <input
                  type="text"
                  required
                  value={addrForm.street}
                  onChange={(e) => setAddrForm((p) => ({ ...p, street: e.target.value }))}
                  placeholder={dict.checkout.street}
                  className={inputCls}
                />
                <button
                  type="submit"
                  className="w-full h-9 rounded-xl bg-[#0083FE] text-white text-xs font-bold"
                >
                  {dict.account.saveChanges}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
