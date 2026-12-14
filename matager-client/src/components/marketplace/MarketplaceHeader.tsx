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

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_55%,transparent)]";

const iconBtn = `w-9 h-9 inline-flex items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-surface-hover)] active:translate-y-px transition-[background-color,border-color,color] duration-150 ${focusRing}`;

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
    <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-canvas)_90%,transparent)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <Link href="/marketplace" className={`flex items-center gap-2.5 rounded-md ${focusRing}`}>
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--color-primary)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-heading font-bold tracking-[-0.01em] text-[var(--color-text-primary)]">
                {tr("Matager Wholesale", "سوق جملة متاجر")}
              </span>
              <span className="block text-[11px] font-medium text-[var(--color-text-muted)]">
                {tr("Egypt B2B Trade Hub", "منصة تجارة الجملة في مصر")}
              </span>
            </div>
          </Link>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="hidden flex-1 max-w-md md:flex">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr(
                "Search products, SKUs, brands, or suppliers...",
                "ابحث عن المنتجات، الكود، العلامات التجارية أو الموردين..."
              )}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] py-2 ps-9 pe-20 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] outline-none transition-[border-color,box-shadow] duration-150 focus:border-[var(--color-primary-light)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_18%,transparent)] hover:border-[var(--color-border-hover)]"
            />
            <button
              type="submit"
              className={`absolute end-1.5 top-1/2 -translate-y-1/2 rounded px-3 py-1 text-xs font-semibold text-white bg-[var(--color-btn-primary-bg)] hover:bg-[var(--color-primary-dark)] transition-colors ${focusRing}`}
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
            className={`inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors ${focusRing}`}
          >
            <Globe className="h-3.5 w-3.5" />
            {isAr ? "EN" : "العربية"}
          </button>

          {isAuthenticated && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className={`relative ${iconBtn}`}
                aria-label={tr("Notifications", "الإشعارات")}
                aria-expanded={notifOpen}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -end-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--color-status-red)] px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute end-0 mt-2 w-80 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-[var(--shadow-pop)]">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--color-text-primary)]">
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
                        className="text-[11px] font-semibold text-[var(--color-primary-light)] hover:underline"
                      >
                        {tr("Mark all read", "تحديد الكل كمقروء")}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[var(--color-text-muted)]">
                        {tr("No notifications yet.", "لا توجد إشعارات حالياً.")}
                      </p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <Link
                          key={n.id}
                          href={n.href || "/marketplace/orders"}
                          onClick={() => setNotifOpen(false)}
                          className={`block rounded-md p-2 text-xs transition-colors ${
                            n.read
                              ? "bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)]"
                              : "bg-[var(--color-status-blue-bg)] text-[var(--color-text-primary)] border border-[var(--color-status-blue-border)]"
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
            className={`relative inline-flex items-center gap-1.5 rounded-md bg-[var(--color-btn-primary-bg)] px-3 py-2 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-[var(--color-primary-dark)] transition-colors ${focusRing}`}
          >
            <ShoppingCart className="h-4 w-4" />
            <span className="hidden sm:inline">{tr("B2B Cart", "سلة الجملة")}</span>
            {cartCount > 0 && (
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                {cartCount}
              </span>
            )}
          </Link>

          {wholesalerId || user?.role === "WHOLESALER" ? (
            <Link
              href="/wholesaler"
              className={`hidden items-center gap-1.5 rounded-md border border-[var(--color-status-green-border)] bg-[var(--color-status-green-bg)] px-3 py-2 text-xs font-semibold text-[var(--color-status-green)] hover:brightness-110 transition-[filter] lg:inline-flex ${focusRing}`}
            >
              <ShieldCheck className="h-4 w-4" />
              {tr("Supplier Portal", "بوابة المورد")}
            </Link>
          ) : null}

          {user?.role === "SUPER_ADMIN" && (
            <Link
              href="/admin"
              className={`hidden items-center gap-1.5 rounded-md border border-[var(--color-status-purple-border)] bg-[var(--color-status-purple-bg)] px-3 py-2 text-xs font-semibold text-[var(--color-status-purple)] hover:brightness-110 transition-[filter] lg:inline-flex ${focusRing}`}
            >
              {tr("Admin", "الإدارة")}
            </Link>
          )}

          {activeStoreId && (
            <Link
              href="/dashboard"
              className={`hidden items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors lg:inline-flex ${focusRing}`}
            >
              {tr("My Store", "متجري")}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`md:hidden ${iconBtn}`}
            aria-label={tr("Toggle menu", "فتح القائمة")}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Desktop Sub-Nav */}
      <nav className="hidden border-t border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-surface)_60%,transparent)] md:block">
        <div className="mx-auto flex max-w-[1440px] items-center gap-1 px-4 py-1.5 sm:px-6 lg:px-8">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${focusRing} ${
                  active
                    ? "bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] border border-transparent"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? "text-[var(--color-primary-light)]" : ""}`} />
                {link.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-[var(--color-border)] bg-[var(--color-canvas)] p-4 md:hidden">
          <form onSubmit={handleSearch} className="mb-3 flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr("Search wholesale products...", "ابحث عن منتجات الجملة...")}
              className="flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary-light)] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-md bg-[var(--color-btn-primary-bg)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-dark)]"
            >
              {tr("Go", "بحث")}
            </button>
          </form>
          <div className="grid grid-cols-2 gap-2">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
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
