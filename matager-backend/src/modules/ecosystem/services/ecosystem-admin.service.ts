import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import {
  DeveloperAccountDocument,
  EcosystemAppDocument,
  EcosystemAppReviewDocument,
  EcosystemInstallationDocument,
  EcosystemPayoutDocument,
  EcosystemRevenueLedgerDocument,
} from '../ecosystem.types';
import { AdminReviewAppDto, AdminReviewDeveloperDto } from '../dto/ecosystem.dto';
import { sanitizeAppForPublic } from './app-platform.service';

@Injectable()
export class EcosystemAdminService {
  constructor(private readonly firestore: FirestoreService) {}

  async getOverview() {
    const [developers, apps, installs, payouts, ledger] = await Promise.all([
      this.firestore.query<DeveloperAccountDocument>(FIRESTORE_COLLECTIONS.DEVELOPER_ACCOUNTS, {
        limit: 250,
      }),
      this.firestore.query<EcosystemAppDocument>(FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS, {
        limit: 250,
      }),
      this.firestore.query<EcosystemInstallationDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
        { limit: 250 },
      ),
      this.firestore.query<EcosystemPayoutDocument>(FIRESTORE_COLLECTIONS.ECOSYSTEM_PAYOUTS, {
        limit: 200,
      }),
      this.firestore.query<EcosystemRevenueLedgerDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_REVENUE_LEDGER,
        { limit: 250 },
      ),
    ]);

    const grossPiastres = ledger.reduce((s, r) => s + r.grossAmountPiastres, 0);
    const commissionPiastres = ledger.reduce((s, r) => s + r.platformCommissionPiastres, 0);

    return {
      developersTotal: developers.length,
      developersVerified: developers.filter((d) => d.verificationStatus === 'VERIFIED').length,
      developersPending: developers.filter((d) => d.verificationStatus === 'PENDING').length,
      appsTotal: apps.length,
      appsPublished: apps.filter((a) => a.status === 'PUBLISHED').length,
      appsInReview: apps.filter((a) => a.status === 'IN_REVIEW').length,
      appsSensitivePending: apps.filter((a) => a.status === 'IN_REVIEW' && a.hasSensitiveScopes)
        .length,
      activeInstallations: installs.filter((i) => i.status === 'ACTIVE').length,
      pendingPayoutsCount: payouts.filter((p) => p.status === 'REQUESTED').length,
      grossEcosystemGmvEgp: Number((grossPiastres / 100).toFixed(2)),
      platformCommissionEgp: Number((commissionPiastres / 100).toFixed(2)),
    };
  }

  async listDevelopers(status?: string) {
    const all = await this.firestore.query<DeveloperAccountDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ACCOUNTS,
      { limit: 250 },
    );
    const filtered = status && status !== 'all' ? all.filter((d) => d.verificationStatus === status) : all;
    return filtered.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async reviewDeveloper(
    admin: AuthenticatedUser,
    developerId: string,
    dto: AdminReviewDeveloperDto,
  ) {
    const dev = await this.firestore.getById<DeveloperAccountDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ACCOUNTS,
      developerId,
    );
    if (!dev) throw new NotFoundException('Developer account not found');

    await this.firestore.update<DeveloperAccountDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ACCOUNTS,
      developerId,
      {
        verificationStatus: dto.status,
        verifiedAt: dto.status === 'VERIFIED' ? new Date().toISOString() : dev.verifiedAt,
        verifiedBy: admin.id,
        rejectionReason: dto.status === 'VERIFIED' ? null : dto.reason || null,
        canSubmitApps: dto.status !== 'SUSPENDED',
      },
    );

    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: admin.id,
      actorRole: admin.role,
      action: `ADMIN_DEVELOPER_${dto.status}`,
      entityType: 'DeveloperAccount',
      entityId: developerId,
      metadata: { reason: dto.reason },
    });

    return this.firestore.getById<DeveloperAccountDocument>(
      FIRESTORE_COLLECTIONS.DEVELOPER_ACCOUNTS,
      developerId,
    );
  }

  async listAllApps(status?: string) {
    const all = await this.firestore.query<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      { limit: 250 },
    );
    const filtered = status && status !== 'all' ? all.filter((a) => a.status === status) : all;
    return filtered
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .map(sanitizeAppForPublic);
  }

  async reviewApp(admin: AuthenticatedUser, appId: string, dto: AdminReviewAppDto) {
    const app = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    if (!app) throw new NotFoundException('Application not found');

    const approvedScopes =
      dto.approvedScopes && dto.approvedScopes.length > 0
        ? dto.approvedScopes
        : dto.decision === 'APPROVED' || dto.decision === 'PUBLISHED'
        ? app.requestedScopes
        : app.approvedScopes;

    const now = new Date().toISOString();
    await this.firestore.update<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
      {
        status: dto.decision,
        approvedScopes,
        reviewNotes: dto.notes?.trim() || null,
        ...(dto.decision === 'PUBLISHED'
          ? {
              publishedAt: now,
              environments: {
                ...app.environments,
                production: { ...app.environments.production, enabled: true },
              },
            }
          : {}),
      },
    );

    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: admin.id,
      actorRole: admin.role,
      action: `ADMIN_APP_${dto.decision}`,
      entityType: 'EcosystemApp',
      entityId: appId,
      metadata: { notes: dto.notes, approvedScopes, hasSensitiveScopes: app.hasSensitiveScopes },
    });

    const updated = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    return sanitizeAppForPublic(updated!);
  }

  async toggleAppFeatured(admin: AuthenticatedUser, appId: string, featured: boolean) {
    const app = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    if (!app) throw new NotFoundException('Application not found');
    await this.firestore.update<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
      { featured },
    );
    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: admin.id,
      actorRole: admin.role,
      action: 'ADMIN_APP_FEATURED_UPDATED',
      entityType: 'EcosystemApp',
      entityId: appId,
      metadata: { featured },
    });
    return { appId, featured };
  }

  async moderateReview(
    admin: AuthenticatedUser,
    reviewId: string,
    status: 'PUBLISHED' | 'HIDDEN' | 'FLAGGED',
  ) {
    const rev = await this.firestore.getById<EcosystemAppReviewDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_REVIEWS,
      reviewId,
    );
    if (!rev) throw new NotFoundException('Review not found');
    await this.firestore.update<EcosystemAppReviewDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_REVIEWS,
      reviewId,
      { status },
    );
    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: admin.id,
      actorRole: admin.role,
      action: 'ADMIN_APP_REVIEW_MODERATED',
      entityType: 'EcosystemAppReview',
      entityId: reviewId,
      metadata: { status },
    });
    return { reviewId, status };
  }

  async listPayouts() {
    const payouts = await this.firestore.query<EcosystemPayoutDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_PAYOUTS,
      { limit: 200 },
    );
    return payouts.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async listEcosystemAuditLogs() {
    const logs = await this.firestore.query<Record<string, any>>(
      FIRESTORE_COLLECTIONS.AUDIT_LOGS,
      { limit: 250 },
    );
    return logs
      .filter((l) => {
        const action = String(l.action || '');
        return (
          action.includes('DEVELOPER') ||
          action.includes('ECOSYSTEM') ||
          action.includes('ADMIN_APP_')
        );
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 100);
  }
}
