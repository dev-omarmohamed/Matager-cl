import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  AccountStatus,
  FIRESTORE_COLLECTIONS,
  StoreStatus,
  UserRole,
} from '../../common/enums/domain.enums';
import { FirebaseAdminService } from '../../infrastructure/firebase/firebase-admin.service';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import {
  generateOpaqueToken,
  hashSecret,
  sha256Hex,
  verifySecret,
} from '../../common/utils/crypto.util';
import {
  parseDeviceInfo,
  resolveLoginMetadata,
} from '../../common/utils/login-metadata.util';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { MailService } from '../mail/mail.service';
import {
  AuthSurface,
  ConfirmEmailVerificationDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterCashierDto,
  RegisterCustomerDto,
  RegisterStoreOwnerDto,
  RegisterWholesalerDto,
  RequestEmailVerificationDto,
  ResetPasswordDto,
  UpdateSessionDto,
  VerifyCashierDto,
  VerifyResetCodeDto,
} from './dto/auth.dto';

const EMAIL_VERIFICATION_TTL_HOURS = 24;
const EMAIL_VERIFICATION_COOLDOWN_SECONDS = 60;

export interface AuthSessionMeta {
  familyId: string;
  rememberDevice: boolean;
  expiresAt: string;
  deviceSummary: string;
  deviceLabel?: string | null;
  surface: AuthSurface;
}

export interface ActiveDeviceSession {
  familyId: string;
  isCurrent: boolean;
  rememberDevice: boolean;
  deviceType: string;
  browser: string;
  os: string;
  deviceSummary: string;
  deviceLabel: string | null;
  ipAddress: string | null;
  surface: AuthSurface;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  session: AuthSessionMeta;
  user: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    emailVerified?: boolean;
    storeId?: string | null;
    wholesalerId?: string | null;
  };
  store?: unknown;
  wholesaler?: unknown;
  member?: unknown;
}

/**
 * Central Authentication & Session Lifecycle Service
 *
 * Architecture:
 * - Uses Firebase Authentication as the identity provider (password verification & user records)
 *   and Cloud Firestore as the authoritative store for profiles, roles, and rotating refresh tokens.
 * - Registration flows (`registerStoreOwner`, `registerWholesaler`, `registerCashier`) use a
 *   compensation rollback pattern: if the Firestore batch write fails, the newly created Firebase
 *   Auth user is deleted so no orphaned/unusable accounts remain.
 * - Refresh tokens are opaque 48-byte secrets stored as SHA-256 hashes with a `familyId`. Replay
 *   of a previously rotated token immediately revokes the entire token family.
 * - PIN-only store employees receive scoped `emp:<id>` JWTs so they can never inherit `STORE_OWNER`.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly firebaseAdmin: FirebaseAdminService,
    private readonly firestore: FirestoreService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  private async issueSession(
    user: {
      id: string;
      email: string;
      name: string;
      role: UserRole;
      employeeId?: string;
      storeId?: string;
    },
    meta?: {
      userAgent?: string;
      ipAddress?: string;
      familyId?: string;
      rememberDevice?: boolean;
      absoluteExpiresAt?: string;
      deviceLabel?: string | null;
      surface?: AuthSurface;
      sessionCreatedAt?: string;
    },
  ): Promise<{ accessToken: string; refreshToken: string; session: AuthSessionMeta }> {
    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        ...(user.employeeId ? { employeeId: user.employeeId } : {}),
        ...(user.storeId ? { storeId: user.storeId } : {}),
      },
      {
        issuer: this.config.get<string>('JWT_ISSUER', 'matager-eg-api'),
        audience: this.config.get<string>('JWT_AUDIENCE', 'matager-eg-web'),
      },
    );

    const nowIso = new Date().toISOString();
    const refreshToken = generateOpaqueToken(48);
    const tokenHash = sha256Hex(refreshToken);
    const rememberDevice = meta?.rememberDevice === true;
    const rememberedTtlDays = this.config.get<number>('JWT_REFRESH_TTL_DAYS', 30);
    const sessionTtlHours = this.config.get<number>('JWT_SESSION_TTL_HOURS', 12);
    const ttlMs = rememberDevice
      ? rememberedTtlDays * 24 * 60 * 60 * 1000
      : sessionTtlHours * 60 * 60 * 1000;
    const expiresAt = meta?.absoluteExpiresAt || new Date(Date.now() + ttlMs).toISOString();
    const familyId = meta?.familyId || generateOpaqueToken(16);
    const parsedDevice = parseDeviceInfo(meta?.userAgent);
    const surface: AuthSurface =
      meta?.surface ||
      (user.role === UserRole.CASHIER
        ? 'cashier'
        : user.role === UserRole.WHOLESALER
          ? 'wholesaler'
          : user.role === UserRole.SUPER_ADMIN
            ? 'admin'
            : 'dashboard');
    const cleanLabel = meta?.deviceLabel?.trim() ? meta.deviceLabel.trim().slice(0, 64) : null;

    await this.firestore.set(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, tokenHash, {
      userId: user.id,
      employeeId: user.employeeId || null,
      storeId: user.storeId || null,
      tokenHash,
      familyId,
      rememberDevice,
      absoluteExpiresAt: expiresAt,
      userAgent: meta?.userAgent || null,
      deviceType: parsedDevice.deviceType,
      browser: parsedDevice.browser,
      os: parsedDevice.os,
      deviceSummary: parsedDevice.summary,
      deviceLabel: cleanLabel,
      surface,
      ipAddress: meta?.ipAddress || null,
      expiresAt,
      revokedAt: null,
      sessionCreatedAt: meta?.sessionCreatedAt || nowIso,
      lastActiveAt: nowIso,
      createdAt: nowIso,
    });

    if (!user.employeeId) {
      await this.firestore
        .update(FIRESTORE_COLLECTIONS.USERS, user.id, {
          lastLoginAt: nowIso,
        })
        .catch(() => null);
    }

    return {
      accessToken,
      refreshToken,
      session: {
        familyId,
        rememberDevice,
        expiresAt,
        deviceSummary: parsedDevice.summary,
        deviceLabel: cleanLabel,
        surface,
      },
    };
  }

  private async resolveStore(rawStoreId: string) {
    const clean = rawStoreId.replace(/^store_/, '').trim();
    return (
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, rawStoreId)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', rawStoreId)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', clean)) ||
      (await this.firestore.findOne<any>(
        FIRESTORE_COLLECTIONS.STORES,
        'subdomain',
        rawStoreId.toLowerCase(),
      ))
    );
  }

  private async createFirebaseAuthUser(params: {
    email: string;
    password: string;
    displayName: string;
    role: UserRole;
  }): Promise<string> {
    try {
      const fbUser = await this.firebaseAdmin.auth.createUser({
        email: params.email,
        password: params.password,
        displayName: params.displayName,
        disabled: false,
      });
      await this.firebaseAdmin.auth.setCustomUserClaims(fbUser.uid, {
        role: params.role,
      });
      return fbUser.uid;
    } catch (err: any) {
      if (err?.code === 'auth/email-already-exists') {
        throw new ConflictException('An account with this email already exists');
      }
      if (err?.code === 'auth/invalid-password') {
        throw new BadRequestException('Password does not meet security requirements');
      }
      throw err;
    }
  }

  async registerStoreOwner(
    dto: RegisterStoreOwnerDto,
    meta?: { userAgent?: string; ipAddress?: string; locale?: 'en' | 'ar' },
  ): Promise<AuthSessionResponse> {
    const email = dto.email.trim().toLowerCase();
    const existingProfile = await this.firestore.findOne(FIRESTORE_COLLECTIONS.USERS, 'email', email);
    if (existingProfile) {
      throw new ConflictException('An account with this email already exists');
    }

    const uid = await this.createFirebaseAuthUser({
      email,
      password: dto.password,
      displayName: dto.ownerName?.trim() || dto.storeName.trim(),
      role: UserRole.STORE_OWNER,
    });

    // Compensation pattern: if Firestore initialization fails, roll back the Firebase Auth user
    try {
      const now = new Date().toISOString();
      const baseSlug =
        dto.storeName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'store';
      const existingSub = await this.firestore.findOne(
        FIRESTORE_COLLECTIONS.STORES,
        'subdomain',
        `${baseSlug}.matager.eg`,
      );
      const subdomain = existingSub
        ? `${baseSlug}-${Date.now().toString(36).slice(-4)}.matager.eg`
        : `${baseSlug}.matager.eg`;

      const storeId = `store_${uid}`;
      const rawPlan = (dto.selectedPlan || 'tier_3').toLowerCase();
      const pricingMode: 'catalog' | 'pos_only' =
        dto.pricingMode === 'pos_only' || rawPlan === 'pos_only' ? 'pos_only' : 'catalog';
      const billingCycle: 'monthly' | 'yearly' =
        dto.billingCycle === 'yearly' ? 'yearly' : 'monthly';

      const LEGACY_PLAN_MAP: Record<string, string> = {
        starter: 'tier_1',
        pro: 'tier_3',
        growth: 'tier_4',
        enterprise: 'tier_5',
      };
      const plan = pricingMode === 'pos_only' ? 'pos_only' : LEGACY_PLAN_MAP[rawPlan] || rawPlan;

      // Authoritative server-side plan pricing (mirrors SubscriptionsService; never trust client tierPrice)
      const TIER_CATALOG: Record<string, { baseMonthly: number; freePos: number }> = {
        tier_1: { baseMonthly: 170, freePos: 0 },
        tier_2: { baseMonthly: 270, freePos: 0 },
        tier_3: { baseMonthly: 570, freePos: 0 },
        tier_4: { baseMonthly: 970, freePos: 0 },
        tier_5: { baseMonthly: 1500, freePos: 2 },
      };
      const POS_TERMINAL_PRICE = 150;
      const POS_ONLY_TERMINAL_PRICE = 200;
      const YEARLY_DISCOUNT = 0.1;

      const requestedPosCount =
        dto.posCount !== undefined && Number.isFinite(Number(dto.posCount))
          ? Math.max(0, Math.min(25, Math.floor(Number(dto.posCount))))
          : pricingMode === 'pos_only'
            ? 1
            : plan === 'tier_5'
              ? 2
              : 0;

      // Provision at least 1 default register so POS workspace is immediately usable, capped at 25
      const posCount = Math.min(Math.max(1, requestedPosCount), 25);

      let grossMonthly = 0;
      if (pricingMode === 'pos_only') {
        const billableTerms = Math.max(1, requestedPosCount);
        grossMonthly = billableTerms * POS_ONLY_TERMINAL_PRICE;
      } else {
        const tierDef = TIER_CATALOG[plan] || TIER_CATALOG.tier_3;
        const billablePos = Math.max(0, requestedPosCount - tierDef.freePos);
        grossMonthly = tierDef.baseMonthly + billablePos * POS_TERMINAL_PRICE;
      }
      const serverTierPrice =
        billingCycle === 'yearly'
          ? Math.round(grossMonthly * (1 - YEARLY_DISCOUNT))
          : grossMonthly;
      const currency =
        dto.currency ||
        (dto.country === 'Saudi Arabia'
          ? 'SAR'
          : dto.country === 'United Arab Emirates'
            ? 'AED'
            : 'EGP');

      const userDoc = {
        id: uid,
        email,
        name: dto.ownerName?.trim() || dto.storeName.trim(),
        phone: dto.phone.trim(),
        role: UserRole.STORE_OWNER,
        status: AccountStatus.ACTIVE,
        emailVerified: false,
        storeId,
        storeIds: [storeId],
        createdAt: now,
        updatedAt: now,
      };

      const storeDoc = {
        id: storeId,
        legacyId: uid,
        ownerId: uid,
        owner_id: uid,
        name: dto.storeName.trim(),
        legalName: dto.legalName?.trim() || dto.storeName.trim(),
        subdomain,
        category: dto.category || 'clothing',
        salesChannel: (dto.salesChannel || 'hybrid').toUpperCase(),
        expectedVolume: dto.expectedVolume || '50 - 100 products',
        currency,
        country: dto.country || 'Egypt',
        city: dto.city || 'Cairo',
        address: dto.address || `${dto.city || 'Cairo'}, ${dto.country || 'Egypt'}`,
        email,
        phone: dto.phone.trim(),
        status: StoreStatus.ACTIVE,
        kycStatus: 'APPROVED',
        planCode: plan,
        tierPrice: serverTierPrice,
        commissionRate: 5.0,
        gmv30d: 0,
        orders30d: 0,
        createdAt: now,
        updatedAt: now,
      };

      const batch = this.firestore.batch();
      batch.set(this.firestore.collection(FIRESTORE_COLLECTIONS.USERS).doc(uid), userDoc);
      batch.set(this.firestore.collection(FIRESTORE_COLLECTIONS.STORES).doc(storeId), storeDoc);

      const branchId = `branch_${storeId}_1`;
      batch.set(this.firestore.collection(FIRESTORE_COLLECTIONS.BRANCHES).doc(branchId), {
        id: branchId,
        storeId,
        name: `${storeDoc.name} — Flagship Branch`,
        city: storeDoc.city,
        country: storeDoc.country,
        address: storeDoc.address,
        phone: storeDoc.phone,
        isDefault: true,
        isActive: true,
        createdAt: now,
      });

      for (let i = 1; i <= posCount; i++) {
        const termId = `${storeId}_pos_${i}`;
        batch.set(this.firestore.collection(FIRESTORE_COLLECTIONS.POS_TERMINALS).doc(termId), {
          id: termId,
          legacyId: `pos_term_${i}`,
          storeId,
          branchId,
          name: i === 1 ? 'Register 1 (Main Cashier POS)' : `Register ${i} (Secondary POS)`,
          branchName: `${storeDoc.name} — Flagship Branch`,
          deviceSerial: `POS-${1000 + i}`,
          terminalNumber: i,
          staffName: userDoc.name,
          status: 'ACTIVE',
          todaySales: 0,
          todayOrders: 0,
          createdAt: now,
        });
      }

      const subId = `sub_${storeId}_1`;
      const periodDays = billingCycle === 'yearly' ? 365 : 30;
      batch.set(this.firestore.collection(FIRESTORE_COLLECTIONS.SUBSCRIPTIONS).doc(subId), {
        id: subId,
        storeId,
        planCode: plan,
        pricingMode,
        volumeTier: storeDoc.expectedVolume,
        billingCycle,
        status: 'ACTIVE',
        price: storeDoc.tierPrice,
        currency,
        posCount: requestedPosCount,
        currentPeriodStart: now,
        currentPeriodEnd: new Date(Date.now() + periodDays * 86400000).toISOString(),
        createdAt: now,
      });

      await batch.commit();

      const tokens = await this.issueSession(
        { id: uid, email, name: userDoc.name, role: UserRole.STORE_OWNER },
        meta,
      );

      // Fire-and-forget welcome + verification emails (must never block registration).
      void this.mail.sendWelcomeEmail({
        to: email,
        name: userDoc.name,
        role: 'store_owner',
        storeName: storeDoc.name,
        storeId,
        locale: meta?.locale,
      });

      void this.issueAndSendVerificationEmail({
        userId: uid,
        email,
        name: userDoc.name,
        locale: meta?.locale,
        bypassCooldown: true,
      }).catch((err: any) => {
        this.logger.warn(
          `Failed to dispatch initial verification email to ${email}: ${err?.message || 'unknown error'}`,
        );
      });

      return {
        ...tokens,
        user: {
          id: uid,
          email,
          name: userDoc.name,
          role: UserRole.STORE_OWNER,
          emailVerified: false,
          storeId,
        },
        store: storeDoc,
      };
    } catch (err) {
      this.logger.error('Firestore store initialization failed; rolling back Firebase Auth user');
      await this.firebaseAdmin.auth.deleteUser(uid).catch(() => null);
      throw err;
    }
  }

  async registerCustomer(
    dto: RegisterCustomerDto,
    meta?: { userAgent?: string; ipAddress?: string; locale?: 'en' | 'ar' },
  ): Promise<AuthSessionResponse> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.firestore.findOne(FIRESTORE_COLLECTIONS.USERS, 'email', email);
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const uid = await this.createFirebaseAuthUser({
      email,
      password: dto.password,
      displayName: dto.name.trim(),
      role: UserRole.CUSTOMER,
    });

    try {
      const now = new Date().toISOString();
      const userDoc = {
        id: uid,
        email,
        name: dto.name.trim(),
        phone: dto.phone?.trim() || null,
        role: UserRole.CUSTOMER,
        status: AccountStatus.ACTIVE,
        emailVerified: false,
        preferredLocale: meta?.locale || 'en',
        registeredStoreId: dto.storeId || null,
        createdAt: now,
        updatedAt: now,
      };

      await this.firestore.set(FIRESTORE_COLLECTIONS.USERS, uid, userDoc);

      const tokens = await this.issueSession(
        {
          id: uid,
          email,
          name: userDoc.name,
          role: UserRole.CUSTOMER,
        },
        {
          userAgent: meta?.userAgent,
          ipAddress: meta?.ipAddress,
          surface: 'storefront',
          rememberDevice: false,
        },
      );

      return {
        ...tokens,
        user: {
          id: uid,
          email,
          name: userDoc.name,
          role: UserRole.CUSTOMER,
          emailVerified: false,
          storeId: dto.storeId || null,
        },
      };
    } catch (err) {
      this.logger.error('Firestore customer registration failed; rolling back Firebase Auth user');
      await this.firebaseAdmin.auth.deleteUser(uid).catch(() => null);
      throw err;
    }
  }

  async registerWholesaler(
    dto: RegisterWholesalerDto,
    meta?: { userAgent?: string; ipAddress?: string; locale?: 'en' | 'ar' },
  ): Promise<AuthSessionResponse> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.firestore.findOne(FIRESTORE_COLLECTIONS.USERS, 'email', email);
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const uid = await this.createFirebaseAuthUser({
      email,
      password: dto.password,
      displayName: dto.businessName.trim(),
      role: UserRole.WHOLESALER,
    });

    try {
      const now = new Date().toISOString();
      const wholesalerId = `wholesaler_${uid}`;

      const userDoc = {
        id: uid,
        email,
        name: dto.businessName.trim(),
        phone: dto.phone.trim(),
        role: UserRole.WHOLESALER,
        status: AccountStatus.ACTIVE,
        emailVerified: false,
        wholesalerId,
        createdAt: now,
        updatedAt: now,
      };

      const wholesalerDoc = {
        id: wholesalerId,
        userId: uid,
        name: dto.businessName.trim(),
        nameAr: dto.businessNameAr?.trim() || dto.businessName.trim(),
        crNumber: dto.crNumber?.trim() || null,
        description: `Direct wholesaler for ${dto.categories.join(', ')}`,
        descriptionAr: `Ù…ÙˆØ±Ø¯ Ø¬Ù…Ù„Ø© Ù…Ø¹ØªÙ…Ø¯ Ù„ØªØµÙ†ÙŠÙØ§Øª ${dto.categories.join('ØŒ ')}`,
        categories: dto.categories,
        country: dto.country || 'Egypt',
        city: dto.city || 'Cairo',
        address: dto.address || null,
        email,
        phone: dto.phone.trim(),
        whatsapp: dto.whatsapp?.trim() || dto.phone.trim(),
        minOrderValue: dto.minOrderValue ?? 3000,
        paymentTerms: dto.paymentTerms || 'Net-30',
        currency: 'EGP',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };

      const batch = this.firestore.batch();
      batch.set(this.firestore.collection(FIRESTORE_COLLECTIONS.USERS).doc(uid), userDoc);
      batch.set(
        this.firestore.collection(FIRESTORE_COLLECTIONS.WHOLESALERS).doc(wholesalerId),
        wholesalerDoc,
      );
      await batch.commit();

      const tokens = await this.issueSession(
        { id: uid, email, name: userDoc.name, role: UserRole.WHOLESALER },
        meta,
      );

      void this.mail.sendWelcomeEmail({
        to: email,
        name: userDoc.name,
        role: 'wholesaler',
        storeName: wholesalerDoc.name,
        wholesalerId,
        locale: meta?.locale,
      });

      void this.issueAndSendVerificationEmail({
        userId: uid,
        email,
        name: userDoc.name,
        locale: meta?.locale,
        bypassCooldown: true,
      }).catch((err: any) => {
        this.logger.warn(
          `Failed to dispatch initial verification email to ${email}: ${err?.message || 'unknown error'}`,
        );
      });

      return {
        ...tokens,
        user: {
          id: uid,
          email,
          name: userDoc.name,
          role: UserRole.WHOLESALER,
          emailVerified: false,
          wholesalerId,
        },
        wholesaler: wholesalerDoc,
      };
    } catch (err) {
      await this.firebaseAdmin.auth.deleteUser(uid).catch(() => null);
      throw err;
    }
  }

  async registerCashier(
    dto: RegisterCashierDto,
    meta?: { userAgent?: string; ipAddress?: string; caller?: AuthenticatedUser },
  ): Promise<AuthSessionResponse> {
    const store = await this.resolveStore(dto.storeId);
    if (!store || store.deletedAt) throw new NotFoundException(`Store "${dto.storeId}" was not found`);

    // Enforce authorization: only SUPER_ADMIN, the store owner, or an active store MANAGER can provision cashiers
    const caller = meta?.caller;
    if (!caller) {
      throw new ForbiddenException('Store Owner or Manager authentication is required to provision cashiers');
    }
    const isOwnerOrAdmin =
      caller.role === UserRole.SUPER_ADMIN ||
      (!caller.employeeId && (store.ownerId === caller.id || store.owner_id === caller.id));
    if (!isOwnerOrAdmin) {
      const managers = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
        filters: [
          { field: 'storeId', op: '==', value: store.id },
          { field: 'userId', op: '==', value: caller.id },
        ],
        limit: 1,
      });
      const mgr = managers[0];
      const isManager =
        mgr &&
        String(mgr.status || '').toUpperCase() === AccountStatus.ACTIVE &&
        String(mgr.role || '').toUpperCase() === UserRole.MANAGER;
      if (!isManager) {
        throw new ForbiddenException('Only the Store Owner or an active Manager can provision cashiers');
      }
    }

    const email = dto.email.trim().toLowerCase();
    const uid = await this.createFirebaseAuthUser({
      email,
      password: dto.password,
      displayName: dto.name.trim(),
      role: UserRole.CASHIER,
    });

    try {
      const now = new Date().toISOString();
      const pinHash = await hashSecret(dto.pin);
      const employeeId = `EMP-${Date.now().toString().slice(-4)}`;
      const initials =
        dto.name
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase() || 'CA';

      const memberDoc = {
        id: `emp_${uid}`,
        storeId: store.id,
        userId: uid,
        employeeId,
        name: dto.name.trim(),
        email,
        initials,
        role: 'Cashier',
        permissions: ['POS Register'],
        pinHash,
        posNodeScope: dto.posNodeScope || 'all',
        posNodeId: dto.posNodeScope === 'dedicated' ? dto.posNodeId || 'TERM-01' : 'ALL',
        shiftStart: dto.shiftStart || '09:00',
        shiftEnd: dto.shiftEnd || '17:00',
        status: AccountStatus.ACTIVE,
        createdAt: now,
        updatedAt: now,
      };

      const batch = this.firestore.batch();
      batch.set(this.firestore.collection(FIRESTORE_COLLECTIONS.USERS).doc(uid), {
        id: uid,
        email,
        name: dto.name.trim(),
        role: UserRole.CASHIER,
        status: AccountStatus.ACTIVE,
        emailVerified: false,
        storeId: store.id,
        storeIds: [store.id],
        createdAt: now,
        updatedAt: now,
      });
      batch.set(
        this.firestore.collection(FIRESTORE_COLLECTIONS.EMPLOYEES).doc(memberDoc.id),
        memberDoc,
      );
      await batch.commit();

      const tokens = await this.issueSession(
        { id: uid, email, name: dto.name.trim(), role: UserRole.CASHIER },
        meta,
      );
      const { pinHash: _p, ...safeMember } = memberDoc;

      void this.mail.sendWelcomeEmail({
        to: email,
        name: dto.name.trim(),
        role: 'cashier',
        storeName: store.name,
        storeId: store.id,
      });

      return {
        ...tokens,
        user: {
          id: uid,
          email,
          name: dto.name.trim(),
          role: UserRole.CASHIER,
          emailVerified: false,
          storeId: store.id,
        },
        store: { id: store.id, name: store.name },
        member: safeMember,
      };
    } catch (err) {
      await this.firebaseAdmin.auth.deleteUser(uid).catch(() => null);
      throw err;
    }
  }

  private async dispatchLoginAlert(
    user: { email?: string | null; name?: string | null },
    meta?: { userAgent?: string; ipAddress?: string; locale?: 'en' | 'ar' },
  ): Promise<void> {
    if (!user.email || !this.mail?.sendLoginNotificationEmail) return;
    try {
      const loginMeta = await resolveLoginMetadata({
        userAgent: meta?.userAgent,
        ipAddress: meta?.ipAddress,
        locale: meta?.locale,
      });
      await this.mail.sendLoginNotificationEmail({
        to: user.email,
        name: user.name || user.email.split('@')[0] || 'User',
        deviceType: loginMeta.deviceType,
        deviceSummary: loginMeta.deviceSummary,
        loginTime: loginMeta.loginTime,
        location: loginMeta.location,
        isp: loginMeta.isp,
        ipAddress: loginMeta.ipAddress,
        locale: meta?.locale,
      });
    } catch (err: any) {
      this.logger.warn(
        `Failed to send login notification email to ${user.email}: ${err?.message || 'unknown error'}`,
      );
    }
  }

  async login(
    dto: LoginDto,
    meta?: { userAgent?: string; ipAddress?: string; locale?: 'en' | 'ar' },
  ): Promise<AuthSessionResponse> {
    // 1. Authenticate credentials against Firebase Authentication REST API
    const fbSignIn = await this.firebaseAdmin.signInWithEmailPassword(dto.email, dto.password);

    // 2. Verify Firebase Auth user status via Admin SDK
    const fbRecord = await this.firebaseAdmin.auth.getUser(fbSignIn.localId);
    if (fbRecord.disabled) {
      throw new ForbiddenException('Account is disabled');
    }

    // 3. Load or initialize Firestore user profile
    let user = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, fbRecord.uid);
    if (!user) {
      const claimRole = (fbRecord.customClaims?.role as UserRole) || UserRole.STORE_OWNER;
      user = await this.firestore.set(FIRESTORE_COLLECTIONS.USERS, fbRecord.uid, {
        id: fbRecord.uid,
        email: fbRecord.email || dto.email.toLowerCase(),
        name: fbRecord.displayName || dto.email.split('@')[0],
        role: claimRole,
        status: AccountStatus.ACTIVE,
        emailVerified: fbRecord.emailVerified,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    if (user.status !== AccountStatus.ACTIVE || user.deletedAt) {
      throw new ForbiddenException('Account is suspended or inactive');
    }

    // Keep Firestore emailVerified synced if Firebase Auth already verified it
    if (!user.emailVerified && fbRecord.emailVerified) {
      const verifiedNow = new Date().toISOString();
      await this.firestore
        .update(FIRESTORE_COLLECTIONS.USERS, user.id, {
          emailVerified: true,
          emailVerifiedAt: verifiedNow,
          updatedAt: verifiedNow,
        })
        .catch(() => null);
      user.emailVerified = true;
    }

    // 4. Issue NestJS JWT access + rotating refresh token honoring rememberDevice
    const rememberDevice = dto.rememberDevice === true;
    const tokens = await this.issueSession(
      {
        id: user.id,
        email: user.email,
        name: user.name,
        role: (user.role as UserRole) || UserRole.STORE_OWNER,
      },
      {
        ...meta,
        rememberDevice,
        deviceLabel: dto.deviceLabel,
        surface: dto.surface,
      },
    );

    // 5. Fire-and-forget login security notification email (device, time, location, ISP)
    void this.dispatchLoginAlert({ email: user.email, name: user.name }, meta);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: Boolean(user.emailVerified),
        storeId: user.storeId || user.storeIds?.[0] || null,
        wholesalerId: user.wholesalerId || null,
      },
    };
  }

  async verifyCashierAccess(
    dto: VerifyCashierDto,
    meta?: { userAgent?: string; ipAddress?: string; locale?: 'en' | 'ar' },
  ): Promise<AuthSessionResponse> {
    const store = await this.resolveStore(dto.storeId);
    if (!store) throw new NotFoundException(`Store "${dto.storeId}" was not found`);

    // Mode A: Email + Password via Firebase Auth
    if (dto.email && dto.password) {
      const fbSignIn = await this.firebaseAdmin.signInWithEmailPassword(dto.email, dto.password);
      const user = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, fbSignIn.localId);
      if (!user || user.status !== AccountStatus.ACTIVE) {
        throw new ForbiddenException('Account is inactive or not found');
      }

      if (
        user.role === UserRole.SUPER_ADMIN ||
        store.ownerId === user.id ||
        store.owner_id === user.id
      ) {
        const tokens = await this.issueSession(user, {
          ...meta,
          rememberDevice: Boolean(dto.rememberDevice),
          deviceLabel: dto.deviceLabel,
          surface: 'cashier',
        });
        void this.dispatchLoginAlert({ email: user.email, name: user.name }, meta);
        return {
          ...tokens,
          user: { id: user.id, email: user.email, name: user.name, role: user.role, storeId: store.id },
          store: { id: store.id, name: store.name },
          member: {
            id: 'owner',
            employeeId: 'OWNER',
            storeId: store.id,
            name: user.name,
            email: user.email,
            role: 'Store Owner',
            permissions: ['POS Register', 'All'],
            posNodeScope: 'all',
            posNodeId: 'ALL',
            status: 'ACTIVE',
          },
        };
      }

      const members = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
        filters: [
          { field: 'storeId', op: '==', value: store.id },
          { field: 'userId', op: '==', value: user.id },
        ],
        limit: 1,
      });
      const member = members[0];
      if (!member || member.status !== AccountStatus.ACTIVE) {
        throw new ForbiddenException('No active cashier account found for this store');
      }
      if (dto.pin && member.pinHash && !(await verifySecret(member.pinHash, dto.pin))) {
        throw new UnauthorizedException('Incorrect Shift PIN');
      }

      const tokens = await this.issueSession(user, {
        ...meta,
        rememberDevice: Boolean(dto.rememberDevice),
        deviceLabel: dto.deviceLabel,
        surface: 'cashier',
      });
      void this.dispatchLoginAlert({ email: user.email, name: user.name }, meta);
      const { pinHash: _p, ...safeMember } = member;
      return {
        ...tokens,
        user: { id: user.id, email: user.email, name: user.name, role: user.role, storeId: store.id },
        store: { id: store.id, name: store.name },
        member: safeMember,
      };
    }

    // Mode B: Employee ID / Email + Shift PIN (Argon2id verified)
    if (!dto.employeeIdOrEmail || !dto.pin) {
      throw new BadRequestException('Provide email + password or Employee ID + Shift PIN');
    }

    const lookup = dto.employeeIdOrEmail.trim().toLowerCase();
    const storeMembers = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
      filters: [{ field: 'storeId', op: '==', value: store.id }],
      limit: 100,
    });

    const member = storeMembers.find(
      (m) =>
        m.status === AccountStatus.ACTIVE &&
        (String(m.email || '').toLowerCase() === lookup ||
          String(m.employeeId || '').toLowerCase() === lookup),
    );

    if (!member || !member.pinHash || !(await verifySecret(member.pinHash, dto.pin))) {
      throw new UnauthorizedException('Invalid Employee ID or Shift PIN');
    }

    // Issue a scoped employee principal when member has no standalone User doc so PIN login
    // can NEVER inherit the Store Owner's identity or privileges.
    const memberRole = (String(member.role || UserRole.CASHIER).toUpperCase() as UserRole);
    const safeRole = memberRole === UserRole.SUPER_ADMIN || memberRole === UserRole.STORE_OWNER
      ? UserRole.CASHIER
      : memberRole;
    const subjectId = member.userId || `emp:${member.id}`;
    const tokens = await this.issueSession(
      {
        id: subjectId,
        email: member.email || '',
        name: member.name || 'Store Staff',
        role: safeRole,
        ...(member.userId ? {} : { employeeId: member.id, storeId: store.id }),
      },
      {
        ...meta,
        rememberDevice: Boolean(dto.rememberDevice),
        deviceLabel: dto.deviceLabel,
        surface: 'cashier',
      },
    );
    const { pinHash: _p, ...safeMember } = member;

    return {
      ...tokens,
      user: {
        id: subjectId,
        email: member.email || '',
        name: member.name || 'Store Staff',
        role: safeRole,
        storeId: store.id,
      },
      store: { id: store.id, name: store.name },
      member: safeMember,
    };
  }

  async refreshTokens(
    rawRefreshToken: string,
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthSessionResponse> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    const tokenHash = sha256Hex(rawRefreshToken);
    const existing = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.REFRESH_TOKENS,
      tokenHash,
    );
    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Replay/reuse detection: revoke entire token family
    if (existing.revokedAt) {
      const familyTokens = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, {
        filters: [{ field: 'familyId', op: '==', value: existing.familyId }],
      });
      const batch = this.firestore.batch();
      const now = new Date().toISOString();
      for (const ft of familyTokens) {
        if (!ft.revokedAt) {
          batch.update(
            this.firestore.collection(FIRESTORE_COLLECTIONS.REFRESH_TOKENS).doc(ft.id),
            { revokedAt: now },
          );
        }
      }
      await batch.commit();
      throw new UnauthorizedException('Refresh token reuse detected — all family sessions revoked');
    }

    if (new Date(existing.expiresAt).getTime() < Date.now()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const preservedMeta = {
      ...meta,
      familyId: existing.familyId,
      rememberDevice: existing.rememberDevice !== false,
      absoluteExpiresAt: existing.absoluteExpiresAt || existing.expiresAt,
      deviceLabel: existing.deviceLabel || null,
      surface: (existing.surface as AuthSurface) || undefined,
      sessionCreatedAt: existing.sessionCreatedAt || existing.createdAt,
    };

    // Support both standard User sessions and PIN-scoped Employee sessions
    if (existing.employeeId || String(existing.userId || '').startsWith('emp:')) {
      const empId = existing.employeeId || String(existing.userId).slice(4);
      const emp = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, empId);
      if (!emp || emp.deletedAt || String(emp.status || '').toUpperCase() !== AccountStatus.ACTIVE) {
        throw new ForbiddenException('Employee account is inactive');
      }
      await this.firestore.update(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, tokenHash, {
        revokedAt: new Date().toISOString(),
      });
      const empRole = (String(emp.role || UserRole.CASHIER).toUpperCase() as UserRole);
      const safeRole = empRole === UserRole.SUPER_ADMIN || empRole === UserRole.STORE_OWNER
        ? UserRole.CASHIER
        : empRole;
      const tokens = await this.issueSession(
        {
          id: `emp:${emp.id}`,
          email: emp.email || '',
          name: emp.name || 'Store Staff',
          role: safeRole,
          employeeId: emp.id,
          storeId: emp.storeId,
        },
        preservedMeta,
      );
      return {
        ...tokens,
        user: {
          id: `emp:${emp.id}`,
          email: emp.email || '',
          name: emp.name || 'Store Staff',
          role: safeRole,
          storeId: emp.storeId || null,
          wholesalerId: null,
        },
      };
    }

    const user = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, existing.userId);
    if (!user || user.status !== AccountStatus.ACTIVE || user.deletedAt) {
      throw new ForbiddenException('Account is suspended');
    }

    await this.firestore.update(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, tokenHash, {
      revokedAt: new Date().toISOString(),
    });

    const tokens = await this.issueSession(
      { id: user.id, email: user.email, name: user.name, role: user.role },
      preservedMeta,
    );

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: Boolean(user.emailVerified),
        storeId: user.storeId || user.storeIds?.[0] || null,
        wholesalerId: user.wholesalerId || null,
      },
    };
  }

  async logout(rawRefreshToken?: string, userId?: string): Promise<{ loggedOut: true }> {
    if (rawRefreshToken) {
      const tokenHash = sha256Hex(rawRefreshToken);
      const existing = await this.firestore.getById<any>(
        FIRESTORE_COLLECTIONS.REFRESH_TOKENS,
        tokenHash,
      );
      if (existing) {
        const now = new Date().toISOString();
        await this.firestore.update(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, tokenHash, {
          revokedAt: now,
        });
        // Also revoke any other active tokens in the same device family without affecting other remembered devices
        if (existing.familyId && typeof this.firestore.query === 'function') {
          const familyTokens = await this.firestore
            .query<any>(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, {
              filters: [{ field: 'familyId', op: '==', value: existing.familyId }],
            })
            .catch(() => []);
          for (const ft of familyTokens) {
            if (!ft.revokedAt && ft.id && ft.id !== tokenHash) {
              await this.firestore
                .update(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, ft.id, { revokedAt: now })
                .catch(() => null);
            }
          }
        }
        if (!userId) userId = existing.userId;
      }
    } else if (userId && this.firebaseAdmin.isConfigured) {
      await this.firebaseAdmin.auth.revokeRefreshTokens(userId).catch(() => null);
    }
    return { loggedOut: true };
  }

  private async resolveCurrentFamilyId(rawRefreshToken?: string): Promise<string | null> {
    if (!rawRefreshToken) return null;
    const tokenHash = sha256Hex(rawRefreshToken);
    const tok = await this.firestore
      .getById<any>(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, tokenHash)
      .catch(() => null);
    return tok?.familyId || null;
  }

  private mapTokenToActiveSession(
    tok: any,
    currentFamilyId: string | null,
  ): ActiveDeviceSession {
    const parsed = tok.deviceSummary
      ? {
          deviceType: tok.deviceType || 'Unknown',
          browser: tok.browser || 'Unknown Browser',
          os: tok.os || 'Unknown OS',
          summary: tok.deviceSummary,
        }
      : parseDeviceInfo(tok.userAgent);

    return {
      familyId: String(tok.familyId || tok.id),
      isCurrent: Boolean(currentFamilyId && tok.familyId === currentFamilyId),
      rememberDevice: tok.rememberDevice !== false,
      deviceType: parsed.deviceType,
      browser: parsed.browser,
      os: parsed.os,
      deviceSummary: parsed.summary,
      deviceLabel: tok.deviceLabel || null,
      ipAddress: tok.ipAddress || null,
      surface: (tok.surface as AuthSurface) || 'dashboard',
      createdAt: tok.sessionCreatedAt || tok.createdAt || new Date().toISOString(),
      lastActiveAt: tok.lastActiveAt || tok.createdAt || new Date().toISOString(),
      expiresAt: tok.expiresAt,
    };
  }

  async listActiveSessions(
    userId: string,
    currentRawRefreshToken?: string,
  ): Promise<{ sessions: ActiveDeviceSession[]; rememberedCount: number; temporaryCount: number }> {
    const [currentFamilyId, allTokens] = await Promise.all([
      this.resolveCurrentFamilyId(currentRawRefreshToken),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, {
        filters: [{ field: 'userId', op: '==', value: userId }],
      }),
    ]);

    const nowMs = Date.now();
    const byFamily = new Map<string, any>();

    for (const tok of allTokens) {
      if (tok.revokedAt) continue;
      const expMs = new Date(tok.expiresAt || 0).getTime();
      if (!Number.isFinite(expMs) || expMs <= nowMs) continue;
      const fid = String(tok.familyId || tok.id);
      const prev = byFamily.get(fid);
      if (!prev || new Date(tok.createdAt || 0).getTime() > new Date(prev.createdAt || 0).getTime()) {
        byFamily.set(fid, tok);
      }
    }

    const sessions = Array.from(byFamily.values())
      .map((tok) => this.mapTokenToActiveSession(tok, currentFamilyId))
      .sort((a, b) => {
        if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
        return new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime();
      });

    const rememberedCount = sessions.filter((s) => s.rememberDevice).length;
    return {
      sessions,
      rememberedCount,
      temporaryCount: sessions.length - rememberedCount,
    };
  }

  async updateSession(
    userId: string,
    familyId: string,
    dto: UpdateSessionDto,
    currentRawRefreshToken?: string,
  ): Promise<{ session: ActiveDeviceSession; isCurrent: boolean }> {
    const [currentFamilyId, userTokens] = await Promise.all([
      this.resolveCurrentFamilyId(currentRawRefreshToken),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, {
        filters: [{ field: 'userId', op: '==', value: userId }],
      }),
    ]);

    const nowMs = Date.now();
    const activeFamilyTokens = userTokens.filter(
      (tok) =>
        String(tok.familyId || tok.id) === familyId &&
        !tok.revokedAt &&
        new Date(tok.expiresAt || 0).getTime() > nowMs,
    );

    if (activeFamilyTokens.length === 0) {
      throw new NotFoundException('Active device session not found');
    }

    const patch: Record<string, unknown> = {};
    if (dto.deviceLabel !== undefined) {
      const cleaned = dto.deviceLabel.trim().slice(0, 64);
      patch.deviceLabel = cleaned || null;
    }

    if (dto.rememberDevice !== undefined) {
      const rememberedTtlDays = this.config.get<number>('JWT_REFRESH_TTL_DAYS', 30);
      const sessionTtlHours = this.config.get<number>('JWT_SESSION_TTL_HOURS', 12);
      const nextTtlMs = dto.rememberDevice
        ? rememberedTtlDays * 24 * 60 * 60 * 1000
        : sessionTtlHours * 60 * 60 * 1000;
      const nextExpiresAt = new Date(nowMs + nextTtlMs).toISOString();
      patch.rememberDevice = Boolean(dto.rememberDevice);
      patch.expiresAt = nextExpiresAt;
      patch.absoluteExpiresAt = nextExpiresAt;
    }

    if (Object.keys(patch).length > 0) {
      for (const tok of activeFamilyTokens) {
        if (tok.id) {
          await this.firestore.update(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, tok.id, patch);
        }
      }
    }

    const latest = activeFamilyTokens.sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
    )[0];
    const updatedDoc = { ...latest, ...patch };
    const mapped = this.mapTokenToActiveSession(updatedDoc, currentFamilyId);
    return { session: mapped, isCurrent: mapped.isCurrent };
  }

  async revokeSession(
    userId: string,
    familyId: string,
    currentRawRefreshToken?: string,
  ): Promise<{ revoked: true; familyId: string; wasCurrent: boolean }> {
    const [currentFamilyId, userTokens] = await Promise.all([
      this.resolveCurrentFamilyId(currentRawRefreshToken),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, {
        filters: [{ field: 'userId', op: '==', value: userId }],
      }),
    ]);

    const targets = userTokens.filter(
      (tok) => String(tok.familyId || tok.id) === familyId && !tok.revokedAt,
    );
    if (targets.length === 0) {
      throw new NotFoundException('Active device session not found');
    }

    const now = new Date().toISOString();
    const batch = this.firestore.batch();
    for (const tok of targets) {
      batch.update(
        this.firestore.collection(FIRESTORE_COLLECTIONS.REFRESH_TOKENS).doc(tok.id),
        { revokedAt: now },
      );
    }
    await batch.commit();

    return {
      revoked: true,
      familyId,
      wasCurrent: Boolean(currentFamilyId && currentFamilyId === familyId),
    };
  }

  async revokeOtherSessions(
    userId: string,
    currentRawRefreshToken?: string,
  ): Promise<{ revokedCount: number }> {
    const [currentFamilyId, userTokens] = await Promise.all([
      this.resolveCurrentFamilyId(currentRawRefreshToken),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, {
        filters: [{ field: 'userId', op: '==', value: userId }],
      }),
    ]);

    const now = new Date().toISOString();
    const batch = this.firestore.batch();
    let count = 0;

    for (const tok of userTokens) {
      if (tok.revokedAt) continue;
      const fid = String(tok.familyId || tok.id);
      if (currentFamilyId && fid === currentFamilyId) continue;
      batch.update(
        this.firestore.collection(FIRESTORE_COLLECTIONS.REFRESH_TOKENS).doc(tok.id),
        { revokedAt: now },
      );
      count++;
    }

    if (count > 0) await batch.commit();
    return { revokedCount: count };
  }

  async revokeAllSessions(userId: string): Promise<{ revokedCount: number }> {
    const activeTokens = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.REFRESH_TOKENS, {
      filters: [{ field: 'userId', op: '==', value: userId }],
    });
    const batch = this.firestore.batch();
    const now = new Date().toISOString();
    let count = 0;
    for (const tok of activeTokens) {
      if (!tok.revokedAt) {
        batch.update(
          this.firestore.collection(FIRESTORE_COLLECTIONS.REFRESH_TOKENS).doc(tok.id),
          { revokedAt: now },
        );
        count++;
      }
    }
    if (count > 0) await batch.commit();
    if (this.firebaseAdmin.isConfigured) {
      await this.firebaseAdmin.auth.revokeRefreshTokens(userId).catch(() => null);
    }
    return { revokedCount: count };
  }

  async forgotPassword(
    dto: ForgotPasswordDto,
  ): Promise<{ sent: true; email: string; message: string }> {
    const email = dto.email.trim().toLowerCase();
    const frontendUrl = this.mail.getFrontendUrl();

    // 1. Verify the account exists in our records before attempting to send a reset link.
    const firestoreUser = await this.firestore
      .findOne<any>(FIRESTORE_COLLECTIONS.USERS, 'email', email)
      .catch(() => null);

    if (firestoreUser?.deletedAt) {
      throw new NotFoundException({
        code: 'ACCOUNT_NOT_FOUND',
        message: 'No account found with this email address.',
      });
    }

    let fbUser: { uid: string; email?: string; disabled?: boolean } | null = null;
    if (this.firebaseAdmin.isConfigured) {
      fbUser = await this.firebaseAdmin.auth.getUserByEmail(email).catch(() => null);
    }

    if ((!firestoreUser && !fbUser) || (this.firebaseAdmin.isConfigured && !fbUser)) {
      throw new NotFoundException({
        code: 'ACCOUNT_NOT_FOUND',
        message: 'No account found with this email address.',
      });
    }

    // 2. Account verified — send the password reset email.
    if (this.firebaseAdmin.isConfigured) {
      if (this.firebaseAdmin.isEmulatorMode) {
        // In Firebase Auth Emulator mode, sendOobCode records the reset code in
        // /emulator/v1/projects/{projectId}/oobCodes without hitting external SMTP.
        await this.firebaseAdmin.sendPasswordResetEmail(email);
      } else if (this.mail.isConfigured) {
        const firebaseResetLink = await this.firebaseAdmin.auth.generatePasswordResetLink(email, {
          url: `${frontendUrl}/reset-password`,
        });
        let resetUrl = firebaseResetLink;
        try {
          const parsed = new URL(firebaseResetLink);
          const oobCode = parsed.searchParams.get('oobCode');
          if (oobCode) {
            resetUrl = `${frontendUrl}/reset-password?oobCode=${encodeURIComponent(oobCode)}`;
          }
        } catch {
          // Fall back to the raw Firebase link if URL parsing fails
        }
        const mailResult = await this.mail.sendPasswordResetEmail({
          to: email,
          name: firestoreUser?.name,
          resetUrl,
        });
        if (!mailResult.sent) {
          throw new ServiceUnavailableException(
            'Unable to send password reset email right now. Please try again shortly.',
          );
        }
      } else {
        await this.firebaseAdmin.sendPasswordResetEmail(email);
      }
    } else if (this.firebaseAdmin.hasWebApiKey) {
      await this.firebaseAdmin.sendPasswordResetEmail(email);
    } else {
      throw new ServiceUnavailableException(
        'Password reset email service is currently unavailable.',
      );
    }

    return {
      sent: true,
      email,
      message: 'Password reset link has been sent to your email address.',
    };
  }

  async verifyResetCode(dto: VerifyResetCodeDto): Promise<{ valid: true }> {
    await this.firebaseAdmin.verifyPasswordResetCode(dto.token);
    return { valid: true };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ reset: true }> {
    const { email } = await this.firebaseAdmin.confirmPasswordReset(dto.token, dto.newPassword);

    // Revoke all active backend refresh tokens and Firebase sessions after password reset
    if (email && this.firebaseAdmin.isConfigured) {
      try {
        const user = await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.USERS, 'email', email);
        if (user?.id) {
          await this.revokeAllSessions(user.id);
        } else {
          const fbUser = await this.firebaseAdmin.auth.getUserByEmail(email).catch(() => null);
          if (fbUser?.uid) {
            await this.revokeAllSessions(fbUser.uid);
          }
        }
      } catch (err) {
        this.logger.warn(
          `Password reset succeeded but session revocation encountered an error: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return { reset: true };
  }

  private async issueAndSendVerificationEmail(params: {
    userId: string;
    email: string;
    name: string;
    locale?: 'en' | 'ar';
    bypassCooldown?: boolean;
  }): Promise<{ sent: boolean; retryAfterSeconds?: number; message: string }> {
    const normalizedEmail = params.email.trim().toLowerCase();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Query existing tokens for this user to enforce cooldown and supersede older active links
    const existingTokens =
      typeof this.firestore.query === 'function'
        ? await this.firestore
            .query<any>(FIRESTORE_COLLECTIONS.EMAIL_VERIFICATION_TOKENS, {
              filters: [{ field: 'userId', op: '==', value: params.userId }],
              limit: 25,
            })
            .catch(() => [])
        : [];

    if (!params.bypassCooldown && existingTokens.length > 0) {
      let latestCreatedMs = 0;
      for (const tok of existingTokens) {
        if (tok.deliveryFailed) continue;
        const createdMs = new Date(tok.createdAt || 0).getTime();
        if (createdMs > latestCreatedMs) latestCreatedMs = createdMs;
      }
      if (latestCreatedMs > 0) {
        const elapsedSec = Math.floor((nowMs - latestCreatedMs) / 1000);
        if (elapsedSec < EMAIL_VERIFICATION_COOLDOWN_SECONDS) {
          const retryAfterSeconds = EMAIL_VERIFICATION_COOLDOWN_SECONDS - elapsedSec;
          return {
            sent: false,
            retryAfterSeconds,
            message: `Please wait ${retryAfterSeconds} seconds before requesting another verification email.`,
          };
        }
      }
    }

    // Revoke any previously issued active tokens so only the newest link is valid
    for (const tok of existingTokens) {
      if (!tok.usedAt && !tok.revokedAt && tok.id) {
        await this.firestore
          .update(FIRESTORE_COLLECTIONS.EMAIL_VERIFICATION_TOKENS, tok.id, {
            revokedAt: nowIso,
          })
          .catch(() => null);
      }
    }

    // Issue a cryptographically random 32-byte token; store only its SHA-256 hash
    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(
      nowMs + EMAIL_VERIFICATION_TTL_HOURS * 60 * 60 * 1000,
    ).toISOString();

    await this.firestore.set(FIRESTORE_COLLECTIONS.EMAIL_VERIFICATION_TOKENS, tokenHash, {
      id: tokenHash,
      userId: params.userId,
      email: normalizedEmail,
      tokenHash,
      expiresAt,
      usedAt: null,
      revokedAt: null,
      deliveryFailed: false,
      createdAt: nowIso,
    });

    const verificationUrl = `${this.mail.getFrontendUrl()}/verify-email?token=${encodeURIComponent(rawToken)}`;
    const res = await this.mail.sendVerificationEmail({
      to: normalizedEmail,
      name: params.name || normalizedEmail,
      verificationUrl,
      expiresInHours: EMAIL_VERIFICATION_TTL_HOURS,
      locale: params.locale,
      skipDedup: true,
    });

    if (!res.sent) {
      // Mark token as deliveryFailed + revoked so the user can retry immediately once mail is available
      await this.firestore
        .update(FIRESTORE_COLLECTIONS.EMAIL_VERIFICATION_TOKENS, tokenHash, {
          revokedAt: new Date().toISOString(),
          deliveryFailed: true,
        })
        .catch(() => null);

      return {
        sent: false,
        message: res.error || 'Unable to send verification email right now. Please try again shortly.',
      };
    }

    return {
      sent: true,
      retryAfterSeconds: EMAIL_VERIFICATION_COOLDOWN_SECONDS,
      message: 'Verification email sent successfully. Please check your inbox.',
    };
  }

  async confirmEmailVerification(dto: ConfirmEmailVerificationDto): Promise<{
    verified: true;
    alreadyVerified: boolean;
    email: string;
    role?: UserRole;
    message: string;
  }> {
    const rawToken = dto.token?.trim();
    const rawOobCode = dto.oobCode?.trim();

    if (!rawToken && !rawOobCode) {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_TOKEN',
        message: 'A verification token is required.',
      });
    }

    // Legacy Firebase Auth oobCode fallback support
    if (!rawToken && rawOobCode) {
      const { email, localId } = await this.firebaseAdmin.applyEmailVerificationCode(rawOobCode);
      const user =
        (localId
          ? await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, localId).catch(() => null)
          : null) ||
        (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.USERS, 'email', email).catch(() => null));

      const nowIso = new Date().toISOString();
      if (user?.id) {
        await this.firestore.update(FIRESTORE_COLLECTIONS.USERS, user.id, {
          emailVerified: true,
          emailVerifiedAt: nowIso,
          updatedAt: nowIso,
        });
      }

      return {
        verified: true,
        alreadyVerified: Boolean(user?.emailVerified),
        email,
        role: user?.role,
        message: 'Your email address has been verified successfully.',
      };
    }

    // Primary first-party token confirmation
    const tokenHash = sha256Hex(rawToken!);
    const tokenDoc = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.EMAIL_VERIFICATION_TOKENS,
      tokenHash,
    );
    if (!tokenDoc) {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_TOKEN',
        message: 'This verification link is invalid. Please request a new verification email.',
      });
    }

    const user = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, tokenDoc.userId);
    if (!user || user.deletedAt) {
      throw new NotFoundException({
        code: 'ACCOUNT_NOT_FOUND',
        message: 'The account associated with this verification link no longer exists.',
      });
    }

    // Idempotent handling: if the user is already verified, return success even on re-clicks
    if (user.emailVerified) {
      return {
        verified: true,
        alreadyVerified: true,
        email: user.email,
        role: user.role,
        message: 'Your email address is already verified.',
      };
    }

    if (tokenDoc.usedAt) {
      throw new BadRequestException({
        code: 'VERIFICATION_TOKEN_USED',
        message: 'This verification link has already been used.',
      });
    }

    if (tokenDoc.revokedAt) {
      throw new BadRequestException({
        code: 'VERIFICATION_TOKEN_SUPERSEDED',
        message: 'A newer verification link was sent. Please open the most recent verification email.',
      });
    }

    if (new Date(tokenDoc.expiresAt).getTime() < Date.now()) {
      throw new BadRequestException({
        code: 'VERIFICATION_TOKEN_EXPIRED',
        message: 'This verification link has expired. Please request a new verification email.',
      });
    }

    const nowIso = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.EMAIL_VERIFICATION_TOKENS, tokenHash, {
      usedAt: nowIso,
    });
    await this.firestore.update(FIRESTORE_COLLECTIONS.USERS, user.id, {
      emailVerified: true,
      emailVerifiedAt: nowIso,
      updatedAt: nowIso,
    });

    // Keep Firebase Auth user record in sync (best-effort)
    if (this.firebaseAdmin.isConfigured) {
      await this.firebaseAdmin.auth
        .updateUser(user.id, { emailVerified: true })
        .catch((err: any) => {
          this.logger.warn(
            `Email verified in Firestore for ${user.id}, but Firebase Auth sync failed: ${err?.message || 'unknown error'}`,
          );
        });
    }

    return {
      verified: true,
      alreadyVerified: false,
      email: user.email,
      role: user.role,
      message: 'Your email address has been verified successfully.',
    };
  }

  async verifyEmail(userId: string): Promise<{ verified: boolean; message: string }> {
    const user =
      typeof this.firestore.getById === 'function'
        ? await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, userId).catch(() => null)
        : null;

    if (user?.emailVerified) {
      if (this.firebaseAdmin.isConfigured && typeof this.firebaseAdmin.auth?.updateUser === 'function') {
        await this.firebaseAdmin.auth.updateUser(userId, { emailVerified: true }).catch(() => null);
      }
      return { verified: true, message: 'Email is verified.' };
    }

    if (this.firebaseAdmin.isConfigured) {
      const fbUser = await this.firebaseAdmin.auth.getUser(userId);
      if (fbUser.emailVerified) {
        const nowIso = new Date().toISOString();
        await this.firestore.update(FIRESTORE_COLLECTIONS.USERS, userId, {
          emailVerified: true,
          emailVerifiedAt: nowIso,
          updatedAt: nowIso,
        });
        return { verified: true, message: 'Email verified and synchronized with Firebase Auth.' };
      }
      return {
        verified: false,
        message: 'Email is not yet verified. Please click the verification link sent to your inbox.',
      };
    }

    return {
      verified: Boolean(user?.emailVerified),
      message: user?.emailVerified
        ? 'Email is verified.'
        : 'Email is not yet verified. Please click the verification link sent to your inbox.',
    };
  }

  async resendVerificationEmail(
    userId: string,
    locale?: 'en' | 'ar',
  ): Promise<{
    sent: boolean;
    alreadyVerified?: boolean;
    retryAfterSeconds?: number;
    message: string;
  }> {
    const user = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, userId);
    if (!user || user.deletedAt) throw new NotFoundException('User not found');

    if (user.emailVerified) {
      return { sent: false, alreadyVerified: true, message: 'Email is already verified.' };
    }

    // Check Firebase Auth in case verification already completed there
    if (this.firebaseAdmin.isConfigured && typeof this.firebaseAdmin.auth?.getUser === 'function') {
      const fbUser = await this.firebaseAdmin.auth.getUser(userId).catch(() => null);
      if (fbUser?.emailVerified) {
        const nowIso = new Date().toISOString();
        await this.firestore
          .update(FIRESTORE_COLLECTIONS.USERS, userId, {
            emailVerified: true,
            emailVerifiedAt: nowIso,
            updatedAt: nowIso,
          })
          .catch(() => null);
        return { sent: false, alreadyVerified: true, message: 'Email is already verified.' };
      }
    }

    return this.issueAndSendVerificationEmail({
      userId,
      email: user.email,
      name: user.name || user.email,
      locale,
    });
  }

  async requestPublicVerificationResend(
    dto: RequestEmailVerificationDto,
    locale?: 'en' | 'ar',
  ): Promise<{ sent: true; message: string }> {
    const email = dto.email.trim().toLowerCase();
    const genericResponse = {
      sent: true as const,
      message:
        'If an unverified account exists for this email address, a fresh verification link has been sent.',
    };

    try {
      const user = await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.USERS, 'email', email);
      if (!user || user.deletedAt || user.status !== AccountStatus.ACTIVE || user.emailVerified) {
        return genericResponse;
      }
      await this.issueAndSendVerificationEmail({
        userId: user.id,
        email: user.email,
        name: user.name || user.email,
        locale,
      });
    } catch (err: any) {
      this.logger.warn(
        `Public verification resend encountered an error for ${email}: ${err?.message || 'unknown error'}`,
      );
    }

    return genericResponse;
  }

  async getMe(userId: string) {
    if (userId.startsWith('emp:')) {
      const empId = userId.slice(4);
      const emp = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, empId);
      if (!emp || emp.deletedAt) throw new NotFoundException('Employee not found');
      const { pinHash: _p, ...safeMember } = emp;
      return {
        id: userId,
        email: emp.email || '',
        name: emp.name || 'Store Staff',
        phone: emp.phone || null,
        role: (String(emp.role || UserRole.CASHIER).toUpperCase() as UserRole),
        status: emp.status,
        emailVerified: true,
        ownedStores: [],
        teamMemberships: [safeMember],
        wholesalerId: null,
      };
    }

    const user = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, userId);
    if (!user || user.deletedAt) throw new NotFoundException('User not found');

    const [ownedStores, teamMemberships] = await Promise.all([
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.STORES, {
        filters: [{ field: 'ownerId', op: '==', value: userId }],
        limit: 20,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
        filters: [{ field: 'userId', op: '==', value: userId }],
        limit: 20,
      }),
    ]);

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || null,
      role: user.role,
      status: user.status,
      emailVerified: Boolean(user.emailVerified),
      ownedStores: ownedStores.filter((s) => !s.deletedAt),
      teamMemberships: teamMemberships.map(({ pinHash: _p, ...m }) => m),
      wholesalerId: user.wholesalerId || null,
    };
  }
}

