import { AdminPermission, PLATFORM_ADMIN_ROLES, UserRole } from '../enums/domain.enums';

export const ALL_ADMIN_PERMISSIONS: readonly AdminPermission[] = Object.values(AdminPermission);

export interface BuiltInAdminRoleDefinition {
  id: string;
  role: UserRole;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  isSystem: boolean;
  permissions: AdminPermission[];
}

export const DEFAULT_ROLE_PERMISSIONS: Record<string, AdminPermission[]> = {
  [UserRole.SUPER_ADMIN]: [...ALL_ADMIN_PERMISSIONS],
  [UserRole.PLATFORM_OPS]: [
    AdminPermission.OVERVIEW_VIEW,
    AdminPermission.MERCHANTS_VIEW,
    AdminPermission.MERCHANTS_MANAGE,
    AdminPermission.MERCHANTS_SUSPEND,
    AdminPermission.STORES_VIEW,
    AdminPermission.STORES_MANAGE,
    AdminPermission.USERS_VIEW,
    AdminPermission.SUBSCRIPTIONS_VIEW,
    AdminPermission.SUBSCRIPTIONS_MANAGE,
    AdminPermission.CATALOG_VIEW,
    AdminPermission.CATALOG_MODERATE,
    AdminPermission.INVENTORY_VIEW,
    AdminPermission.POS_VIEW,
    AdminPermission.STOREFRONT_VIEW,
    AdminPermission.STOREFRONT_MANAGE,
    AdminPermission.MARKETPLACE_VIEW,
    AdminPermission.ORDERS_VIEW,
    AdminPermission.ORDERS_MANAGE,
    AdminPermission.SHIPPING_VIEW,
    AdminPermission.MARKETING_VIEW,
    AdminPermission.MARKETING_MANAGE,
    AdminPermission.SUPPORT_VIEW,
    AdminPermission.SUPPORT_MANAGE,
    AdminPermission.IMPERSONATION_USE,
    AdminPermission.NOTIFICATIONS_VIEW,
    AdminPermission.NOTIFICATIONS_SEND,
    AdminPermission.REPORTS_VIEW,
    AdminPermission.REPORTS_EXPORT,
    AdminPermission.AUDIT_VIEW,
  ],
  [UserRole.FINANCE]: [
    AdminPermission.OVERVIEW_VIEW,
    AdminPermission.MERCHANTS_VIEW,
    AdminPermission.STORES_VIEW,
    AdminPermission.SUBSCRIPTIONS_VIEW,
    AdminPermission.SUBSCRIPTIONS_MANAGE,
    AdminPermission.PAYMENTS_VIEW,
    AdminPermission.PAYMENTS_REFUND,
    AdminPermission.PAYMENTS_RECONCILE,
    AdminPermission.FINANCE_ADJUST,
    AdminPermission.COMMISSIONS_VIEW,
    AdminPermission.COMMISSIONS_MANAGE,
    AdminPermission.ORDERS_VIEW,
    AdminPermission.MARKETPLACE_VIEW,
    AdminPermission.REPORTS_VIEW,
    AdminPermission.REPORTS_EXPORT,
    AdminPermission.AUDIT_VIEW,
    AdminPermission.AUDIT_EXPORT,
  ],
  [UserRole.SUPPORT]: [
    AdminPermission.OVERVIEW_VIEW,
    AdminPermission.MERCHANTS_VIEW,
    AdminPermission.STORES_VIEW,
    AdminPermission.USERS_VIEW,
    AdminPermission.SUBSCRIPTIONS_VIEW,
    AdminPermission.ORDERS_VIEW,
    AdminPermission.POS_VIEW,
    AdminPermission.STOREFRONT_VIEW,
    AdminPermission.SHIPPING_VIEW,
    AdminPermission.SUPPORT_VIEW,
    AdminPermission.SUPPORT_MANAGE,
    AdminPermission.IMPERSONATION_USE,
    AdminPermission.NOTIFICATIONS_VIEW,
    AdminPermission.NOTIFICATIONS_SEND,
    AdminPermission.AUDIT_VIEW,
  ],
  [UserRole.MARKETPLACE_ADMIN]: [
    AdminPermission.OVERVIEW_VIEW,
    AdminPermission.MERCHANTS_VIEW,
    AdminPermission.MARKETPLACE_VIEW,
    AdminPermission.MARKETPLACE_MANAGE,
    AdminPermission.CATALOG_VIEW,
    AdminPermission.CATALOG_MODERATE,
    AdminPermission.ORDERS_VIEW,
    AdminPermission.COMMISSIONS_VIEW,
    AdminPermission.MARKETING_VIEW,
    AdminPermission.MARKETING_MANAGE,
    AdminPermission.SUPPORT_VIEW,
    AdminPermission.REPORTS_VIEW,
    AdminPermission.AUDIT_VIEW,
  ],
  [UserRole.SECURITY_ADMIN]: [
    AdminPermission.OVERVIEW_VIEW,
    AdminPermission.USERS_VIEW,
    AdminPermission.USERS_MANAGE,
    AdminPermission.HEALTH_VIEW,
    AdminPermission.SECURITY_VIEW,
    AdminPermission.AUDIT_VIEW,
    AdminPermission.AUDIT_EXPORT,
    AdminPermission.FLAGS_VIEW,
    AdminPermission.FLAGS_MANAGE,
    AdminPermission.CONFIG_VIEW,
    AdminPermission.REPORTS_VIEW,
  ],
};

export const BUILT_IN_ADMIN_ROLES: BuiltInAdminRoleDefinition[] = [
  {
    id: 'builtin_super_admin',
    role: UserRole.SUPER_ADMIN,
    nameEn: 'Super Admin (Platform Owner)',
    nameAr: 'المدير الأعلى (مالك المنصة)',
    descriptionEn: 'Unrestricted platform-wide governance, security, finance, and configuration authority.',
    descriptionAr: 'صلاحيات كاملة لإدارة المنصة والأمان والمالية والإعدادات.',
    isSystem: true,
    permissions: DEFAULT_ROLE_PERMISSIONS[UserRole.SUPER_ADMIN],
  },
  {
    id: 'builtin_platform_ops',
    role: UserRole.PLATFORM_OPS,
    nameEn: 'Platform Operations Manager',
    nameAr: 'مدير عمليات المنصة',
    descriptionEn: 'Day-to-day merchant, store, catalog, order, support, and operational governance.',
    descriptionAr: 'إدارة التجار والمتاجر والكتالوج والطلبات والدعم والعمليات اليومية.',
    isSystem: true,
    permissions: DEFAULT_ROLE_PERMISSIONS[UserRole.PLATFORM_OPS],
  },
  {
    id: 'builtin_finance',
    role: UserRole.FINANCE,
    nameEn: 'Finance Administrator',
    nameAr: 'مدير الشؤون المالية',
    descriptionEn: 'Payments, Kashier reconciliation, refunds, subscriptions, commissions, and financial reports.',
    descriptionAr: 'المدفوعات ومطابقة كاشير والاستردادات والاشتراكات والعمولات والتقارير المالية.',
    isSystem: true,
    permissions: DEFAULT_ROLE_PERMISSIONS[UserRole.FINANCE],
  },
  {
    id: 'builtin_support',
    role: UserRole.SUPPORT,
    nameEn: 'Support Administrator',
    nameAr: 'مدير الدعم الفني',
    descriptionEn: 'Merchant support tickets, account investigation, controlled support sessions, and communications.',
    descriptionAr: 'تذاكر الدعم الفني والتحقيق في مشاكل الحسابات وجلسات الدعم الخاضعة للرقابة.',
    isSystem: true,
    permissions: DEFAULT_ROLE_PERMISSIONS[UserRole.SUPPORT],
  },
  {
    id: 'builtin_marketplace_admin',
    role: UserRole.MARKETPLACE_ADMIN,
    nameEn: 'Marketplace Administrator',
    nameAr: 'مدير سوق الجملة',
    descriptionEn: 'Supplier verification, B2B product moderation, RFQs, wholesale orders, and dispute resolution.',
    descriptionAr: 'توثيق الموردين ومراجعة المنتجات وطلبات التسعير وطلبات الجملة وحل النزاعات.',
    isSystem: true,
    permissions: DEFAULT_ROLE_PERMISSIONS[UserRole.MARKETPLACE_ADMIN],
  },
  {
    id: 'builtin_security_admin',
    role: UserRole.SECURITY_ADMIN,
    nameEn: 'Technical & Security Administrator',
    nameAr: 'مدير الأمن والأنظمة التقنية',
    descriptionEn: 'System health, incidents, security monitoring, audit logs, and technical feature flags.',
    descriptionAr: 'صحة النظام والحوادث ومراقبة الأمان وسجلات التدقيق ومفاتيح الميزات التقنية.',
    isSystem: true,
    permissions: DEFAULT_ROLE_PERMISSIONS[UserRole.SECURITY_ADMIN],
  },
];

export function isPlatformAdminRole(role?: UserRole | string | null): boolean {
  if (!role) return false;
  return PLATFORM_ADMIN_ROLES.includes(String(role).toUpperCase() as UserRole);
}

export function resolveEffectiveAdminPermissions(
  role: UserRole,
  customRolePermissions?: AdminPermission[] | null,
  userOverridePermissions?: AdminPermission[] | null,
): AdminPermission[] {
  if (role === UserRole.SUPER_ADMIN) {
    return [...ALL_ADMIN_PERMISSIONS];
  }
  const base = customRolePermissions && customRolePermissions.length > 0
    ? customRolePermissions
    : DEFAULT_ROLE_PERMISSIONS[role] || [];
  const merged = new Set<AdminPermission>(base);
  if (userOverridePermissions) {
    for (const perm of userOverridePermissions) {
      if (ALL_ADMIN_PERMISSIONS.includes(perm)) {
        merged.add(perm);
      }
    }
  }
  return Array.from(merged);
}
