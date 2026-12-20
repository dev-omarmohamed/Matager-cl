import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS, StoreStatus } from '../../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import {
  DeveloperAccountDocument,
  DeveloperOrgDocument,
  DeveloperOrgMemberDocument,
  EcosystemApiLogDocument,
  EcosystemAppDocument,
  EcosystemAppReviewDocument,
  EcosystemInstallationDocument,
  EcosystemRevenueLedgerDocument,
  EcosystemWebhookDeliveryDocument,
} from '../ecosystem.types';
import {
  CreateDeveloperOrgDto,
  InviteDeveloperOrgMemberDto,
  RegisterDeveloperDto,
  UpdateDeveloperProfileDto,
} from '../dto/ecosystem.dto';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || `org-${Date.now().toString(36)}`
  );
}

@Injectable()
export class DeveloperPortalService {
  constructor(private readonly firestore: FirestoreService) {}

  async getMyAccount(user: AuthenticatedUser): Promise<DeveloperAccountDocument | null> {
    return this.firestore.findOne<DeveloperAccountDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ACCOUNTS,
      'userId',
      user.id,
    );
  }

  async requireDeveloperAccount(user: AuthenticatedUser): Promise<DeveloperAccountDocument> {
    const account = await this.getMyAccount(user);
    if (!account) {
      throw new ForbiddenException('Developer account registration required');
    }
    if (account.verificationStatus === 'SUSPENDED') {
      throw new ForbiddenException('Developer account is suspended');
    }
    return account;
  }

  async registerDeveloper(
    user: AuthenticatedUser,
    dto: RegisterDeveloperDto,
  ): Promise<DeveloperAccountDocument> {
    if (!dto.acceptedTerms) {
      throw new BadRequestException('You must accept the Matager Developer Agreement');
    }
    const existing = await this.getMyAccount(user);
    if (existing) {
      throw new ConflictException('Developer account already registered for this user');
    }

    const now = new Date().toISOString();
    const id = genId('dev');
    const account: Omit<DeveloperAccountDocument, 'createdAt' | 'updatedAt'> = {
      id,
      userId: user.id,
      email: user.email,
      displayName: dto.displayName.trim(),
      accountType: dto.accountType,
      companyName: dto.companyName?.trim(),
      businessRegNumber: dto.businessRegNumber?.trim(),
      taxId: dto.taxId?.trim(),
      country: dto.country.trim().toUpperCase(),
      phone: dto.phone?.trim(),
      websiteUrl: dto.websiteUrl?.trim(),
      portfolioUrl: dto.portfolioUrl?.trim(),
      bioEn: dto.bioEn?.trim(),
      bioAr: dto.bioAr?.trim(),
      verificationStatus: 'PENDING',
      verifiedAt: null,
      verifiedBy: null,
      rejectionReason: null,
      canSubmitApps: true,
      acceptedTermsAt: now,
      termsVersion: '2026.1',
      sandboxStoreId: null,
      payoutDetails: null,
    };

    const created = await this.firestore.create<DeveloperAccountDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ACCOUNTS,
      account as DeveloperAccountDocument,
      id,
    );

    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: user.id,
      actorRole: user.role,
      action: 'DEVELOPER_REGISTERED',
      entityType: 'DeveloperAccount',
      entityId: id,
      metadata: { accountType: dto.accountType, country: account.country },
    });

    return created;
  }

  async updateProfile(
    user: AuthenticatedUser,
    dto: UpdateDeveloperProfileDto,
  ): Promise<DeveloperAccountDocument> {
    const account = await this.requireDeveloperAccount(user);
    await this.firestore.update<DeveloperAccountDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ACCOUNTS,
      account.id,
      {
        ...(dto.displayName !== undefined ? { displayName: dto.displayName.trim() } : {}),
        ...(dto.companyName !== undefined ? { companyName: dto.companyName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.websiteUrl !== undefined ? { websiteUrl: dto.websiteUrl.trim() } : {}),
        ...(dto.portfolioUrl !== undefined ? { portfolioUrl: dto.portfolioUrl.trim() } : {}),
        ...(dto.bioEn !== undefined ? { bioEn: dto.bioEn.trim() } : {}),
        ...(dto.bioAr !== undefined ? { bioAr: dto.bioAr.trim() } : {}),
        ...(dto.payoutDetails !== undefined ? { payoutDetails: dto.payoutDetails } : {}),
      },
    );
    const updated = await this.firestore.getById<DeveloperAccountDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ACCOUNTS,
      account.id,
    );
    return updated!;
  }

  /**
   * Provisions an isolated sandbox test store for the developer so sandbox API/app tests
   * never touch live merchant production stores.
   */
  async provisionSandboxStore(user: AuthenticatedUser): Promise<{ sandboxStoreId: string; subdomain: string }> {
    const account = await this.requireDeveloperAccount(user);
    if (account.sandboxStoreId) {
      const existing = await this.firestore.getById<Record<string, any>>(
        FIRESTORE_COLLECTIONS.STORES,
        account.sandboxStoreId,
      );
      if (existing) {
        return { sandboxStoreId: existing.id, subdomain: String(existing.subdomain || existing.id) };
      }
    }

    const storeId = genId('sbx_store');
    const subdomain = `sandbox-${account.id.slice(-8)}`.toLowerCase();

    await this.firestore.create(
      FIRESTORE_COLLECTIONS.STORES,
      {
        id: storeId,
        name: `${account.displayName} Sandbox Store`,
        subdomain,
        ownerId: user.id,
        status: StoreStatus.TRIAL,
        currency: 'EGP',
        taxRate: 14,
        commissionRate: 0,
        isSandbox: true,
        sandboxDeveloperId: account.id,
        storefrontConfig: {
          presentationMode: 'fastCart',
          brandColor: '#1E64EC',
          announcementEn: 'Developer Sandbox Environment',
          announcementAr: 'بيئة اختبار المطورين',
        },
      },
      storeId,
    );

    await this.firestore.update<DeveloperAccountDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ACCOUNTS,
      account.id,
      { sandboxStoreId: storeId },
    );

    return { sandboxStoreId: storeId, subdomain };
  }

  async createOrganization(
    user: AuthenticatedUser,
    dto: CreateDeveloperOrgDto,
  ): Promise<DeveloperOrgDocument> {
    const account = await this.requireDeveloperAccount(user);
    const orgId = genId('devorg');
    const org = await this.firestore.create<DeveloperOrgDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ORGS,
      {
        id: orgId,
        name: dto.name.trim(),
        slug: `${slugify(dto.name)}-${randomBytes(2).toString('hex')}`,
        ownerDeveloperId: account.id,
        ownerUserId: user.id,
        websiteUrl: dto.websiteUrl?.trim(),
        description: dto.description?.trim(),
        status: 'ACTIVE',
      } as DeveloperOrgDocument,
      orgId,
    );

    const memberId = genId('orgmem');
    await this.firestore.create<DeveloperOrgMemberDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ORG_MEMBERS,
      {
        id: memberId,
        orgId,
        userId: user.id,
        email: user.email,
        name: account.displayName,
        role: 'OWNER',
        status: 'ACTIVE',
        invitedBy: user.id,
      } as DeveloperOrgMemberDocument,
      memberId,
    );

    return org;
  }

  async listOrganizations(user: AuthenticatedUser): Promise<
    Array<DeveloperOrgDocument & { members: DeveloperOrgMemberDocument[] }>
  > {
    const account = await this.requireDeveloperAccount(user);
    const ownedOrgs = await this.firestore.query<DeveloperOrgDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ORGS,
      { filters: [{ field: 'ownerDeveloperId', op: '==', value: account.id }], limit: 50 },
    );
    const memberLinks = await this.firestore.query<DeveloperOrgMemberDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ORG_MEMBERS,
      { filters: [{ field: 'email', op: '==', value: user.email }], limit: 50 },
    );

    const orgMap = new Map<string, DeveloperOrgDocument>();
    for (const o of ownedOrgs) orgMap.set(o.id, o);
    for (const m of memberLinks) {
      if (m.status !== 'REVOKED' && !orgMap.has(m.orgId)) {
        const fetched = await this.firestore.getById<DeveloperOrgDocument>(
          FIRESTORE_COLLECTIONS.DEVELOPER_ORGS,
          m.orgId,
        );
        if (fetched) orgMap.set(fetched.id, fetched);
      }
    }

    const result: Array<DeveloperOrgDocument & { members: DeveloperOrgMemberDocument[] }> = [];
    for (const org of orgMap.values()) {
      const members = await this.firestore.query<DeveloperOrgMemberDocument>(
        FIRESTORE_COLLECTIONS.DEVELOPER_ORG_MEMBERS,
        { filters: [{ field: 'orgId', op: '==', value: org.id }], limit: 100 },
      );
      result.push({ ...org, members });
    }
    return result;
  }

  async inviteOrgMember(
    user: AuthenticatedUser,
    orgId: string,
    dto: InviteDeveloperOrgMemberDto,
  ): Promise<DeveloperOrgMemberDocument> {
    await this.requireDeveloperAccount(user);
    const org = await this.firestore.getById<DeveloperOrgDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ORGS,
      orgId,
    );
    if (!org) throw new NotFoundException('Organization not found');

    const members = await this.firestore.query<DeveloperOrgMemberDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ORG_MEMBERS,
      { filters: [{ field: 'orgId', op: '==', value: orgId }], limit: 100 },
    );

    const callerMember = members.find((m) => m.userId === user.id || m.email === user.email);
    if (org.ownerUserId !== user.id && (!callerMember || !['OWNER', 'ADMIN'].includes(callerMember.role))) {
      throw new ForbiddenException('Only organization owners or admins can invite team members');
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const duplicate = members.find(
      (m) => m.email.toLowerCase() === normalizedEmail && m.status !== 'REVOKED',
    );
    if (duplicate) {
      throw new ConflictException('Member is already part of this organization');
    }

    const memberId = genId('orgmem');
    return this.firestore.create<DeveloperOrgMemberDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ORG_MEMBERS,
      {
        id: memberId,
        orgId,
        userId: null,
        email: normalizedEmail,
        name: dto.name?.trim(),
        role: dto.role,
        status: 'INVITED',
        invitedBy: user.id,
      } as DeveloperOrgMemberDocument,
      memberId,
    );
  }

  async revokeOrgMember(user: AuthenticatedUser, orgId: string, memberId: string): Promise<void> {
    await this.requireDeveloperAccount(user);
    const org = await this.firestore.getById<DeveloperOrgDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ORGS,
      orgId,
    );
    if (!org) throw new NotFoundException('Organization not found');
    if (org.ownerUserId !== user.id) {
      throw new ForbiddenException('Only the organization owner can revoke members');
    }
    const member = await this.firestore.getById<DeveloperOrgMemberDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ORG_MEMBERS,
      memberId,
    );
    if (!member || member.orgId !== orgId) {
      throw new NotFoundException('Organization member not found');
    }
    if (member.role === 'OWNER') {
      throw new BadRequestException('Cannot revoke the organization owner');
    }
    await this.firestore.update<DeveloperOrgMemberDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ORG_MEMBERS,
      memberId,
      { status: 'REVOKED' },
    );
  }

  async getDashboardAnalytics(user: AuthenticatedUser) {
    const account = await this.requireDeveloperAccount(user);

    const [apps, apiLogs, ledger, installations] = await Promise.all([
      this.firestore.query<EcosystemAppDocument>(FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS, {
        filters: [{ field: 'developerId', op: '==', value: account.id }],
        limit: 100,
      }),
      this.firestore.query<EcosystemApiLogDocument>(FIRESTORE_COLLECTIONS.ECOSYSTEM_API_LOGS, {
        filters: [{ field: 'developerId', op: '==', value: account.id }],
        limit: 250,
      }),
      this.firestore.query<EcosystemRevenueLedgerDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_REVENUE_LEDGER,
        { filters: [{ field: 'developerId', op: '==', value: account.id }], limit: 250 },
      ),
      this.firestore.query<EcosystemInstallationDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
        { filters: [{ field: 'developerId', op: '==', value: account.id }], limit: 250 },
      ),
    ]);

    const appIds = new Set(apps.map((a) => a.id));
    const allDeliveries = await this.firestore.query<EcosystemWebhookDeliveryDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOK_DELIVERIES,
      { limit: 250 },
    );
    const deliveries = allDeliveries.filter((d) => appIds.has(d.appId));

    const allReviews = await this.firestore.query<EcosystemAppReviewDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_REVIEWS,
      { limit: 250 },
    );
    const reviews = allReviews.filter((r) => appIds.has(r.appId) && r.status === 'PUBLISHED');

    const totalApps = apps.length;
    const publishedApps = apps.filter((a) => a.status === 'PUBLISHED').length;
    const inReviewApps = apps.filter((a) => a.status === 'IN_REVIEW').length;
    const totalInstallations = installations.length;
    const activeInstallations = installations.filter((i) => i.status === 'ACTIVE').length;

    const totalApiRequests = apiLogs.length;
    const apiErrors = apiLogs.filter((l) => l.statusCode >= 400).length;
    const avgLatencyMs =
      totalApiRequests > 0
        ? Math.round(apiLogs.reduce((sum, l) => sum + (l.durationMs || 0), 0) / totalApiRequests)
        : 0;

    const webhooksDelivered = deliveries.filter((d) => d.status === 'DELIVERED').length;
    const webhooksFailed = deliveries.filter((d) => d.status === 'FAILED').length;

    const grossRevenuePiastres = ledger.reduce((s, r) => s + (r.grossAmountPiastres || 0), 0);
    const netEarningsPiastres = ledger.reduce((s, r) => s + (r.netDeveloperPiastres || 0), 0);
    const pendingEarningsPiastres = ledger
      .filter((r) => r.status === 'PENDING' || r.status === 'AVAILABLE')
      .reduce((s, r) => s + (r.netDeveloperPiastres || 0), 0);

    const avgRating =
      reviews.length > 0
        ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(2))
        : 0;

    return {
      account,
      summary: {
        totalApps,
        publishedApps,
        inReviewApps,
        totalInstallations,
        activeInstallations,
        totalApiRequests,
        apiErrors,
        apiErrorRate: totalApiRequests > 0 ? Number(((apiErrors / totalApiRequests) * 100).toFixed(2)) : 0,
        avgLatencyMs,
        webhooksTotal: deliveries.length,
        webhooksDelivered,
        webhooksFailed,
        grossRevenueEgp: Number((grossRevenuePiastres / 100).toFixed(2)),
        netEarningsEgp: Number((netEarningsPiastres / 100).toFixed(2)),
        pendingEarningsEgp: Number((pendingEarningsPiastres / 100).toFixed(2)),
        reviewCount: reviews.length,
        avgRating,
      },
      recentApiLogs: apiLogs
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 20),
      recentDeliveries: deliveries
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 20),
      recentReviews: reviews
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 10),
    };
  }
}
