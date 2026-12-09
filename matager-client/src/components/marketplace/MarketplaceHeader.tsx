"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  ClipboardList,
  Globe,
  LayoutDashboard,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import { marketplaceApi, MarketplaceNotificationDto } from "@/lib/marketplace-api";

export function MarketplaceHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, activeStoreId, wholesalerId, isAuthenticated } = useAuth();
  const { locale, setLocale } = useLanguage();
  const isAr = locale === "ar";
  const tr = (en: string, ar: string) => (isAr ? ar : en);

  const [searchQuery, setSearchQuery] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<MarketplaceNotificationDto[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (activeStoreId) {
      marketplaceApi
        .getCart(activeStoreId)
        .then((c) => setCartCount(c.summary.itemCount || 0))
        .catch(() => {});
    }
    marketplaceApi
      .listNotifications()
      .then((res) => {
        setNotifications(res.items || []);
        setUnreadCount(res.unreadCount || 0);
      })
      .catch(() => {});
  }, [isAuthenticated, activeStoreId, pathname]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/marketplace/products?q=${encodeURIComponent(q)}` : "/marketplace/products");
  };

  const navLinks = [
    { href: "/marketplace", label: tr("Home", "الرئيسية"), icon: Store },
    { href: "/marketplace/products", label: tr("Wholesale Catalog", "كتالوج الجملة"), icon: Package },
    { href: "/marketplace/suppliers", label: tr("Suppliers", "الموردين"), icon: Building2 },
    { href: "/marketplace/rfq", label: tr("RFQs & Quotes", "طلبات الأسعار"), icon: ClipboardList },
    { href: "/marketplace/orders", label: tr("My Orders", "طلباتي"), icon: LayoutDashboard },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <Link href="/marketplace" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                {tr("Matager Wholesale", "سوق جملة متاجر")}
              </span>
              <span className="block text-[11px] font-medium text-blue-600 dark:text-blue-400">
                {tr("Egypt B2B Trade Hub", "منصة تجارة الجملة في مصر")}
              </span>
            </div>
          </Link>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="hidden flex-1 max-w-md md:flex">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr("Search products, SKUs, brands, or suppliers...", "ابحث عن المنتجات، الكود، العلامات التجارية أو الموردين...")}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 ps-9 pe-20 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {tr("Search", "بحث")}
            </button>
          </div>
        </form>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLocale(isAr ? "en" : "ar")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Globe className="h-3.5 w-3.5" />
            {isAr ? "EN" : "العربية"}
          </button>

          {isAuthenticated && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                aria-label={tr("Notifications", "الإشعارات")}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -end-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute end-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {tr("Notifications", "الإشعارات")}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await marketplaceApi.markAllNotificationsRead();
                          setUnreadCount(0);
                          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                        }}
                        className="text-[11px] font-semibold text-blue-600 hover:underline"
                      >
                        {tr("Mark all read", "تحديد الكل كمقروء")}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">
                        {tr("No notifications yet.", "لا توجد إشعارات حالياً.")}
                      </p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <Link
                          key={n.id}
                          href={n.href || "/marketplace/orders"}
                          onClick={() => setNotifOpen(false)}
                          className={`block rounded-lg p-2 text-xs transition ${
                            n.read
                              ? "bg-slate-50 text-slate-600 dark:bg-slate-800/50 dark:text-slate-300"
                              : "bg-blue-50 text-slate-900 dark:bg-blue-950/40 dark:text-white"
                          }`}
                        >
                          <div className="font-semibold">{isAr ? n.titleAr : n.title}</div>
                          <div className="mt-0.5 text-[11px] opacity-80">{isAr ? n.bodyAr : n.body}</div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <Link
            href="/marketplace/cart"
            className="relative inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <ShoppingCart className="h-4 w-4" />
            <span className="hidden sm:inline">{tr("B2B Cart", "سلة الجملة")}</span>
            {cartCount > 0 && (
              <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                {cartCount}
              </span>
            )}
          </Link>

          {wholesalerId || user?.role === "WHOLESALER" ? (
            <Link
              href="/wholesaler"
              className="hidden items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 lg:inline-flex"
            >
              <ShieldCheck className="h-4 w-4" />
              {tr("Supplier Portal", "بوابة المورد")}
            </Link>
          ) : null}

          {user?.role === "SUPER_ADMIN" && (
            <Link
              href="/admin"
              className="hidden items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-100 lg:inline-flex"
            >
              {tr("Admin", "الإدارة")}
            </Link>
          )}

          {activeStoreId && (
            <Link
              href="/dashboard"
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 lg:inline-flex"
            >
              {tr("My Store", "متجري")}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg border border-slate-200 p-2 text-slate-700 md:hidden dark:border-slate-700 dark:text-slate-200"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Desktop Sub-Nav */}
      <nav className="hidden border-t border-slate-100 bg-slate-50/70 dark:border-slate-800/80 dark:bg-slate-900/50 md:block">
        <div className="mx-auto flex max-w-7xl items-center gap-1 px-4 py-1.5 sm:px-6">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {link.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 md:hidden">
          <form onSubmit={handleSearch} className="mb-3 flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr("Search wholesale products...", "ابحث عن منتجات الجملة...")}
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button type="submit" className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white">
              {tr("Go", "بحث")}
            </button>
          </form>
          <div className="grid grid-cols-2 gap-2">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
