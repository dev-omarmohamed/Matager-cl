"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  ChevronLeft,
  ChevronRight,
  Command,
  CreditCard,
  Globe,
  Headphones,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Package,
  Search,
  Settings,
  Shield,
  Store,
  Users,
  X,
} from "lucide-react";
import { isPlatformAdminRole, useAuth } from "@/context/AuthContext";
import { adminApi, type AdminMeProfile, type GlobalSearchResultItem } from "@/lib/admin-api";
import { useAdminI18n } from "@/lib/admin-i18n";
import { ThemeToggle } from "@/theme/ThemeToggle";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_55%,transparent)]";

interface AdminShellContextValue {
  profile: AdminMeProfile | null;
  hasPermission: (permission?: string) => boolean;
}

const AdminShellContext = createContext<AdminShellContextValue>({
  profile: null,
  hasPermission: () => false,
});

export function useAdminContext() {
  return useContext(AdminShellContext);
}

interface NavItem {
  href: string;
  labelEn: string;
  labelAr: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
}

interface NavGroup {
  titleEn: string;
  titleAr: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    titleEn: "Command Center",
    titleAr: "مركز القيادة",
    items: [
      { href: "/admin", labelEn: "Executive Overview", labelAr: "نظرة تنفيذية عامة", icon: LayoutDashboard, permission: "overview:view" },
    ],
  },
  {
    titleEn: "Tenants & Identity",
    titleAr: "التجار والهويات",
    items: [
      { href: "/admin/merchants", labelEn: "Merchants & Stores", labelAr: "التجار والمتاجر", icon: Store, permission: "stores:view" },
      { href: "/admin/users", labelEn: "Users, Staff & Roles", labelAr: "المستخدمون والصلاحيات", icon: Users, permission: "users:view" },
    ],
  },
  {
    titleEn: "SaaS & Finance",
    titleAr: "الاشتراكات والمالية",
    items: [
      { href: "/admin/subscriptions", labelEn: "Subscriptions & Plans", labelAr: "الباقات والاشتراكات", icon: CreditCard, permission: "subscriptions:view" },
      { href: "/admin/finance", labelEn: "Billing, Kashier & Revenue", labelAr: "المدفوعات وكاشير والإيرادات", icon: Building2, permission: "payments:view" },
    ],
  },
  {
    titleEn: "Commerce & B2B",
    titleAr: "التجارة وسوق الجملة",
    items: [
      { href: "/admin/commerce", labelEn: "Catalog, POS & Orders", labelAr: "المنتجات ونقاط البيع والطلبات", icon: Package, permission: "orders:view" },
      { href: "/admin/marketplace", labelEn: "Wholesaler Marketplace", labelAr: "سوق الجملة B2B", icon: Globe, permission: "marketplace:view" },
      { href: "/admin/ecosystem", labelEn: "Developer Ecosystem & Apps", labelAr: "منظومة المطورين والتطبيقات", icon: Settings, permission: "marketplace:view" },
    ],
  },
  {
    titleEn: "Operations & Governance",
    titleAr: "العمليات والحوكمة",
    items: [
      { href: "/admin/operations", labelEn: "Support, Leads & Success", labelAr: "الدعم والطلبات ونجاح التجار", icon: Headphones, permission: "support:view" },
      { href: "/admin/security", labelEn: "Security, Audit & Approvals", labelAr: "الأمان والتدقيق والاعتمادات", icon: Shield, permission: "audit:view" },
      { href: "/admin/system", labelEn: "Health, Flags, Config & Reports", labelAr: "صحة النظام والإعدادات والتقارير", icon: Activity, permission: "health:view" },
    ],
  },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading: authLoading, login, logout } = useAuth();
  const { locale, isRtl, toggleLocale, tr } = useAdminI18n();

  const [profile, setProfile] = useState<AdminMeProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Login gate state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberDevice, setRememberDevice] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  // Global search palette state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GlobalSearchResultItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const isAuthorizedAdmin = Boolean(user && isPlatformAdminRole(user.role));

  useEffect(() => {
    if (!isAuthorizedAdmin) {
      setProfile(null);
      return;
    }
    let active = true;
    setProfileLoading(true);
    adminApi
      .me()
      .then((res) => {
        if (active) setProfile(res);
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthorizedAdmin, user?.id]);

  // Ctrl+K / Cmd+K shortcut for global search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen || searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearchLoading(true);
      adminApi
        .globalSearch(searchQuery.trim())
        .then((res) => setSearchResults(res.results || []))
        .catch(() => setSearchResults([]))
        .finally(() => setSearchLoading(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [searchOpen, searchQuery]);

  const hasPermission = useCallback(
    (permission?: string) => {
      if (!permission) return true;
      if (user?.role === "SUPER_ADMIN") return true;
      if (!profile) return false;
      return profile.effectivePermissions.includes(permission);
    },
    [profile, user?.role],
  );

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginSubmitting(true);
    try {
      const session = await login(email.trim(), password, {
        surface: "admin",
        rememberDevice,
      });
      if (!isPlatformAdminRole(session.user.role)) {
        await logout();
        setLoginError(
          tr(
            "Access denied: this account does not hold Matager platform administrator clearance.",
            "تم رفض الوصول: هذا الحساب لا يمتلك صلاحية إدارة منصة متاجر.",
          ),
        );
      }
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : tr("Authentication failed. Please verify your credentials.", "فشل تسجيل الدخول. يرجى التحقق من البيانات."),
      );
    } finally {
      setLoginSubmitting(false);
    }
  };

  const ctxValue = useMemo(() => ({ profile, hasPermission }), [profile, hasPermission]);

  if (authLoading || (isAuthorizedAdmin && profileLoading && !profile)) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 rounded-md bg-[var(--color-status-blue-bg)] border border-[var(--color-status-blue-border)] flex items-center justify-center mx-auto mb-3 animate-pulse">
            <Shield className="w-5 h-5 text-[var(--color-primary-light)]" />
          </div>
          <p className="text-sm text-[var(--color-text-muted)]">
            {tr("Verifying administrative clearance...", "جاري التحقق من صلاحيات الإدارة...")}
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-7 shadow-[var(--shadow-pop)]">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-md bg-[var(--color-btn-primary-bg)] flex items-center justify-center text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-heading font-bold text-[var(--color-text-primary)]">
                  {tr("Matager Control Center", "مركز تحكم متاجر")}
                </h1>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {tr("Authorized Platform Administrators Only", "لمديري المنصة المصرح لهم فقط")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleLocale}
              className={`px-2.5 py-1 rounded-md border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors ${focusRing}`}
            >
              {locale === "ar" ? "EN" : "العربية"}
            </button>
          </div>

          {loginError ? (
            <div className="mb-4 rounded-md border border-[var(--color-status-red-border)] bg-[var(--color-status-red-bg)] p-3 text-xs text-[var(--color-status-red)]">
              {loginError}
            </div>
          ) : null}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-text-muted)] mb-1.5">
                {tr("Administrator Email", "البريد الإلكتروني للمدير")}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@matager.eg"
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-primary-light)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_18%,transparent)] transition-[border-color,box-shadow]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-text-muted)] mb-1.5">
                {tr("Password", "كلمة المرور")}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-primary-light)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_18%,transparent)] transition-[border-color,box-shadow]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="rounded border-[var(--color-border)] bg-[var(--color-surface-elevated)] accent-[var(--color-primary-light)]"
              />
              {tr("Trust this administrative workstation (30 days)", "الوثوق بهذا الجهاز لمدة 30 يوماً")}
            </label>

            <button
              type="submit"
              disabled={loginSubmitting}
              className={`w-full rounded-md bg-[var(--color-btn-primary-bg)] hover:bg-[var(--color-primary-dark)] disabled:opacity-50 text-white font-semibold py-2.5 text-sm transition-colors ${focusRing}`}
            >
              {loginSubmitting
                ? tr("Authenticating...", "جاري تسجيل الدخول...")
                : tr("Sign In to Control Center", "دخول مركز التحكم")}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--color-border)] shrink-0">
        <Link href="/admin" className={`flex items-center gap-2.5 min-w-0 rounded-md ${focusRing}`}>
          <div className="w-8 h-8 rounded-md bg-[var(--color-btn-primary-bg)] flex items-center justify-center text-white font-heading font-bold text-sm shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
            M
          </div>
          {!sidebarCollapsed ? (
            <div className="min-w-0">
              <div className="text-sm font-heading font-semibold text-[var(--color-text-primary)] truncate">
                {tr("Matager Control", "تحكم متاجر")}
              </div>
              <div className="text-[10px] uppercase tracking-[0.09em] text-[var(--color-primary-light)] font-semibold">
                {tr("SaaS Super Admin", "الإدارة العليا")}
              </div>
            </div>
          ) : null}
        </Link>
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          className={`hidden lg:flex p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors ${focusRing}`}
          aria-label="Toggle sidebar"
        >
          {sidebarCollapsed ? (
            isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />
          ) : (
            isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => hasPermission(item.permission));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.titleEn}>
              {!sidebarCollapsed ? (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--color-text-muted)]">
                  {tr(group.titleEn, group.titleAr)}
                </div>
              ) : null}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/admin"
                      ? pathname === "/admin"
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      title={sidebarCollapsed ? tr(item.labelEn, item.labelAr) : undefined}
                      className={`flex items-center gap-3 px-2.5 py-2 rounded-md text-xs font-medium transition-[background-color,border-color,color] duration-150 border ${focusRing} ${
                        active
                          ? "bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] border-[var(--color-border)] font-semibold shadow-[inset_2px_0_0_var(--color-primary-light)] rtl:shadow-[inset_-2px_0_0_var(--color-primary-light)]"
                          : "border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[var(--color-primary-light)]" : ""}`} />
                      {!sidebarCollapsed ? (
                        <span className="truncate">{tr(item.labelEn, item.labelAr)}</span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[var(--color-border)] shrink-0">
        {!sidebarCollapsed ? (
          <div className="mb-2 px-2">
            <div className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
              {user?.name}
            </div>
            <div className="text-[11px] text-[var(--color-text-muted)] truncate">
              {user?.role} · {user?.email}
            </div>
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => void logout()}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md text-xs font-semibold text-[var(--color-status-red)] bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] hover:brightness-110 transition-[filter] ${focusRing}`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!sidebarCollapsed ? <span>{tr("Lock Session", "قفل الجلسة")}</span> : null}
        </button>
      </div>
    </div>
  );

  return (
    <AdminShellContext.Provider value={ctxValue}>
      <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-text-primary)] flex">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:flex flex-col border-e border-[var(--color-border)] bg-[var(--color-surface)] sticky top-0 h-screen transition-all duration-200 shrink-0 ${
            sidebarCollapsed ? "w-16" : "w-64"
          }`}
        >
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[var(--color-overlay-wash)] backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-[var(--color-surface)] border-e border-[var(--color-border)] h-full shadow-[var(--shadow-pop)]">
              {renderSidebarContent()}
            </aside>
          </div>
        ) : null}

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 sticky top-0 z-30 border-b border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-canvas)_90%,transparent)] backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className={`lg:hidden p-2 rounded-md text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors ${focusRing}`}
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className={`flex items-center gap-2.5 px-3 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text-muted)] hover:border-[var(--color-border-hover)] hover:text-[var(--color-text-secondary)] w-44 sm:w-72 text-start transition-colors ${focusRing}`}
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate flex-1">
                  {tr("Search merchants, orders, tickets...", "بحث عن تجار، طلبات، تذاكر...")}
                </span>
                <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded kbd">
                  <Command className="w-2.5 h-2.5" />K
                </kbd>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/admin/system"
                className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors ${focusRing}`}
              >
                <Settings className="w-3.5 h-3.5" />
                {tr("Settings", "الإعدادات")}
              </Link>
              <button
                type="button"
                onClick={toggleLocale}
                className={`px-2.5 py-1.5 rounded-md border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors ${focusRing}`}
              >
                {locale === "ar" ? "EN" : "العربية"}
              </button>
              <ThemeToggle />
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
            {children}
          </main>
        </div>

        {/* Global Command / Search Palette */}
        {searchOpen ? (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-[var(--color-overlay-wash)] backdrop-blur-sm p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSearchOpen(false);
            }}
          >
            <div className="w-full max-w-xl rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-pop)] overflow-hidden">
              <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--color-border)]">
                <Search className="w-4 h-4 text-[var(--color-text-muted)] shrink-0" />
                <input
                  autoFocus
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr(
                    "Search merchants, users, orders, payments, products, tickets...",
                    "ابحث في التجار، المستخدمين، الطلبات، المدفوعات، المنتجات، التذاكر...",
                  )}
                  className="flex-1 bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className={`p-1 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors ${focusRing}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-96 overflow-y-auto p-2">
                {searchLoading ? (
                  <p className="text-xs text-[var(--color-text-muted)] text-center py-8">
                    {tr("Searching across authorized scopes...", "جاري البحث ضمن الصلاحيات المصرح بها...")}
                  </p>
                ) : searchQuery.trim().length < 2 ? (
                  <p className="text-xs text-[var(--color-text-muted)] text-center py-8">
                    {tr("Type at least 2 characters to search.", "اكتب حرفين على الأقل للبحث.")}
                  </p>
                ) : searchResults.length === 0 ? (
                  <p className="text-xs text-[var(--color-text-muted)] text-center py-8">
                    {tr("No matching records found.", "لا توجد نتائج مطابقة.")}
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {searchResults.map((item) => (
                      <button
                        key={`${item.type}-${item.id}`}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery("");
                          router.push(item.href);
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-md hover:bg-[var(--color-surface-hover)] text-start transition-colors ${focusRing}`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                            {item.title}
                          </div>
                          <div className="text-xs text-[var(--color-text-muted)] truncate">
                            {item.subtitle}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-[var(--color-status-blue-bg)] text-[var(--color-status-blue)] text-[10px] font-semibold uppercase tracking-[0.05em] shrink-0">
                          {item.type}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </AdminShellContext.Provider>
  );
}
