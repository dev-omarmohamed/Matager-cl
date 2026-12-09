import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AdminPermission,
  FIRESTORE_COLLECTIONS,
  UserRole,
} from '../../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import { resolveEffectiveAdminPermissions } from '../../../common/rbac/admin-permissions.config';
import { FirebaseAdminService } from '../../../infrastructure/firebase/firebase-admin.service';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import { MailService } from '../../mail/mail.service';
import { PaymentsService } from '../../payments/payments.service';
import { AdminAuditService } from './admin-audit.service';
import {
  AdminApprovalDoc,
  AdminNotificationDoc,
  OperationalIncidentDoc,
  PaymentDoc,
  PlatformSettingDoc,
  ProductDoc,
  StoreDoc,
  SupportTicketDoc,
  TransactionDoc,
  UserDoc,
} from '../admin.types';
import {
  CreateFeatureFlagDto,
  CreateIncidentDto,
  CreateSupportTicketDto,
  ReplySupportTicketDto,
  ReviewApprovalDto,
  SendAdminNotificationDto,
  UpdateFeatureFlagDto,
  UpdateIncidentDto,
  UpdatePlatformSettingsDto,
  UpdateSupportTicketDto,
} from '../dto/admin.dto';

const DEFAULT_PLATFORM_SETTINGS: Omit<PlatformSettingDoc, 'id'> = {
  platformNameEn: 'Matager EG',
  platformNameAr: 'متاجر مصر',
  supportEmail: 'support@matager.eg',
  supportPhone: '+20 100 000 0000',
  defaultCurrency: 'EGP',
  supportedCurrencies: ['EGP', 'SAR', 'AED'],
  supportedLanguages: ['ar', 'en'],
  defaultVatRate: 14,
  vatEnabled: true,
  defaultStoreCommissionRate: 5,
  defaultMarketplaceCommissionRate: 3,
  maxUploadSizeMb: 10,
  maxPosTerminalsPerStore: 25,
  maintenanceMode: false,
  maintenanceMessageEn: '',
  maintenanceMessageAr: '',
  termsUrl: 'https://matager.eg/terms',
  privacyUrl: 'https://matager.eg/privacy',
  refundApprovalThresholdEgp: 5000,
  adjustmentApprovalThresholdEgp: 2500,
  impersonationMaxMinutes: 30,
};

@Injectable()
export class AdminOperationsService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly firebaseAdmin: FirebaseAdminService,
    private readonly cache: CacheService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    private readonly paymentsService: PaymentsService,
    private readonly audit: AdminAuditService,
  ) {}

  // ── Support Tickets ──────────────────────────────────────────────────────

  async listTickets(query: { status?: string; priority?: string; search?: string }) {
    const all = await this.firestore.query<SupportTicketDoc>(
      FIRESTORE_COLLECTIONS.SUPPORT_TICKETS,
      { limit: 300 },
    );
    let list = all.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    if (query.status && query.status !== 'all') {
      list = list.filter((t) => String(t.status).toUpperCase() === query.status!.toUpperCase());
    }
    if (query.priority && query.priority !== 'all') {
      list = list.filter((t) => String(t.priority).toUpperCase() === query.priority!.toUpperCase());
    }
    if (query.search) {
      const q = query.search.trim().toLowerCase();
      list = list.filter(
        (t) =>
          String(t.ticketNumber || '').toLowerCase().includes(q) ||
          String(t.subject || '').toLowerCase().includes(q) ||
          String(t.requesterName || '').toLowerCase().includes(q) ||
          String(t.requesterEmail || '').toLowerCase().includes(q) ||
          String(t.storeName || '').toLowerCase().includes(q),
      );
    }
    return list;
  }

  async createTicket(actor: AuthenticatedUser, dto: CreateSupportTicketDto) {
    let storeName: string | null = null;
    if (dto.storeId) {
      const st = await this.firestore.getById<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, dto.storeId);
      storeName = st?.name || null;
    }

    const ticketNumber = `TKT-${Date.now().toString(36).toUpperCase()}`;
    const ticket = (await this.firestore.create(FIRESTORE_COLLECTIONS.SUPPORT_TICKETS, {
      ticketNumber,
      storeId: dto.storeId || null,
      storeName,
      requesterName: dto.requesterName.trim(),
      requesterEmail: dto.requesterEmail.trim().toLowerCase(),
      category: dto.category,
      priority: dto.priority,
      status: 'OPEN',
      subject: dto.subject.trim(),
      description: dto.description.trim(),
      relatedModule: dto.relatedModule || null,
      relatedEntityId: dto.relatedEntityId || null,
      assignedToId: null,
      assignedToName: null,
      resolution: null,
      resolvedAt: null,
      replies: [],
    })) as SupportTicketDoc;

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_CREATE_SUPPORT_TICKET',
      entityType: 'SupportTicket',
      entityId: ticket.id,
      targetStoreId: dto.storeId || null,
      details: { ticketNumber, priority: dto.priority, category: dto.category },
    });
    return ticket;
  }

  async updateTicket(actor: AuthenticatedUser, ticketId: string, dto: UpdateSupportTicketDto) {
    const existing = await this.firestore.getById<SupportTicketDoc>(
      FIRESTORE_COLLECTIONS.SUPPORT_TICKETS,
      ticketId,
    );
    if (!existing) throw new NotFoundException('Support ticket not found');

    const patch: Record<string, unknown> = {};
    if (dto.status !== undefined) {
      patch.status = dto.status;
      if (dto.status === 'RESOLVED' || dto.status === 'CLOSED') {
        patch.resolvedAt = new Date().toISOString();
      }
    }
    if (dto.priority !== undefined) patch.priority = dto.priority;
    if (dto.assignedToId !== undefined) patch.assignedToId = dto.assignedToId;
    if (dto.assignedToName !== undefined) patch.assignedToName = dto.assignedToName;
    if (dto.resolution !== undefined) patch.resolution = dto.resolution.trim();

    await this.firestore.update(FIRESTORE_COLLECTIONS.SUPPORT_TICKETS, ticketId, patch);
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_SUPPORT_TICKET',
      entityType: 'SupportTicket',
      entityId: ticketId,
      targetStoreId: existing.storeId || null,
      details: patch,
    });
    return this.firestore.getById<SupportTicketDoc>(FIRESTORE_COLLECTIONS.SUPPORT_TICKETS, ticketId);
  }

  async replyToTicket(actor: AuthenticatedUser, ticketId: string, dto: ReplySupportTicketDto) {
    const existing = await this.firestore.getById<SupportTicketDoc>(
      FIRESTORE_COLLECTIONS.SUPPORT_TICKETS,
      ticketId,
    );
    if (!existing) throw new NotFoundException('Support ticket not found');

    const reply = {
      id: `rep_${Date.now().toString(36)}`,
      authorId: actor.id,
      authorName: actor.name,
      authorRole: actor.role,
      message: dto.message.trim(),
      isInternal: Boolean(dto.isInternal),
      createdAt: new Date().toISOString(),
    };

    const replies = Array.isArray(existing.replies) ? [...existing.replies, reply] : [reply];
    const nextStatus =
      !dto.isInternal && existing.status === 'OPEN' ? 'IN_PROGRESS' : existing.status;

    await this.firestore.update(FIRESTORE_COLLECTIONS.SUPPORT_TICKETS, ticketId, {
      replies,
      status: nextStatus,
    });

    await this.audit.recordAudit({
      actor,
      action: dto.isInternal ? 'ADMIN_TICKET_INTERNAL_NOTE' : 'ADMIN_TICKET_REPLY',
      entityType: 'SupportTicket',
      entityId: ticketId,
      targetStoreId: existing.storeId || null,
    });

    return this.firestore.getById<SupportTicketDoc>(FIRESTORE_COLLECTIONS.SUPPORT_TICKETS, ticketId);
  }

  // ── Notifications & Broadcasts ───────────────────────────────────────────

  async listNotifications(): Promise<AdminNotificationDoc[]> {
    const items = await this.firestore.query<AdminNotificationDoc>(
      FIRESTORE_COLLECTIONS.ADMIN_NOTIFICATIONS,
      { limit: 150 },
    );
    return items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async sendNotification(actor: AuthenticatedUser, dto: SendAdminNotificationDto) {
    if (dto.dedupKey) {
      const dup = await this.firestore.findOne<AdminNotificationDoc>(
        FIRESTORE_COLLECTIONS.ADMIN_NOTIFICATIONS,
        'dedupKey',
        dto.dedupKey,
      );
      if (dup) return dup;
    }

    const stores = await this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 500 });
    let targets = stores.filter((s) => !s.deletedAt);

    if (!dto.targetAll) {
      if (dto.storeIds && dto.storeIds.length > 0) {
        const set = new Set(dto.storeIds);
        targets = targets.filter((s) => set.has(s.id));
      }
      if (dto.planCodes && dto.planCodes.length > 0) {
        const set = new Set(dto.planCodes.map((c) => c.toLowerCase()));
        targets = targets.filter((s) => set.has(String(s.planCode || '').toLowerCase()));
      }
      if (dto.storeStatuses && dto.storeStatuses.length > 0) {
        const set = new Set(dto.storeStatuses.map((st) => st.toUpperCase()));
        targets = targets.filter((s) => set.has(String(s.status || '').toUpperCase()));
      }
    }

    let delivered = 0;
    let failed = 0;

    for (const store of targets) {
      try {
        if (dto.channels.includes('IN_APP') && store.ownerId) {
          await this.firestore.create(FIRESTORE_COLLECTIONS.MARKETPLACE_NOTIFICATIONS, {
            recipientUserId: store.ownerId,
            titleEn: dto.titleEn.trim(),
            titleAr: dto.titleAr.trim(),
            bodyEn: dto.bodyEn.trim(),
            bodyAr: dto.bodyAr.trim(),
            category: dto.category,
            read: false,
            dedupKey: dto.dedupKey ? `${dto.dedupKey}:${store.id}` : null,
          });
        }
        if (dto.channels.includes('EMAIL') && store.email) {
          await this.mail.sendStoreStatusEmail({
            to: store.email,
            storeName: store.name || 'Matager Merchant',
            previousStatus: dto.category,
            newStatus: dto.titleEn.trim(),
          });
        }
        delivered += 1;
      } catch {
        failed += 1;
      }
    }

    const record = (await this.firestore.create(FIRESTORE_COLLECTIONS.ADMIN_NOTIFICATIONS, {
      titleEn: dto.titleEn.trim(),
      titleAr: dto.titleAr.trim(),
      bodyEn: dto.bodyEn.trim(),
      bodyAr: dto.bodyAr.trim(),
      category: dto.category,
      channels: dto.channels,
      audience: {
        targetAll: Boolean(dto.targetAll),
        planCodes: dto.planCodes || [],
        storeStatuses: dto.storeStatuses || [],
        storeIds: dto.storeIds || [],
      },
      sentBy: actor.id,
      recipientCount: targets.length,
      deliveredCount: delivered,
      failedCount: failed,
      status: failed === 0 ? 'SENT' : delivered > 0 ? 'PARTIAL' : 'FAILED',
      dedupKey: dto.dedupKey || null,
    })) as AdminNotificationDoc;

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_SEND_NOTIFICATION',
      entityType: 'AdminNotification',
      entityId: record.id,
      details: {
        category: dto.category,
        channels: dto.channels,
        recipientCount: targets.length,
        delivered,
        failed,
      },
    });
    return record;
  }

  // ── Feature Flags & Platform Settings ────────────────────────────────────

  async listFeatureFlags() {
    const flags = await this.firestore.query<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.FEATURE_FLAGS,
      { limit: 150 },
    );
    return flags.sort((a, b) => String(a.key || a.id).localeCompare(String(b.key || b.id)));
  }

  async createFeatureFlag(actor: AuthenticatedUser, dto: CreateFeatureFlagDto) {
    const key = dto.key.trim().toLowerCase().replace(/[^a-z0-9_.-]+/g, '_');
    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.FEATURE_FLAGS, {
      key,
      nameEn: dto.nameEn.trim(),
      nameAr: dto.nameAr?.trim() || dto.nameEn.trim(),
      description: dto.description?.trim() || '',
      isEnabled: dto.isEnabled ?? false,
      rolloutPercentage: dto.rolloutPercentage ?? 100,
      scope: dto.scope || 'GLOBAL',
      targetPlans: dto.targetPlans || [],
      targetStoreIds: dto.targetStoreIds || [],
      updatedBy: actor.id,
    });
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_CREATE_FEATURE_FLAG',
      entityType: 'FeatureFlag',
      entityId: created.id,
      details: { key, isEnabled: dto.isEnabled ?? false, scope: dto.scope || 'GLOBAL' },
    });
    return created;
  }

  async updateFeatureFlag(actor: AuthenticatedUser, id: string, dto: UpdateFeatureFlagDto) {
    const existing = await this.firestore.getById<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.FEATURE_FLAGS,
      id,
    );
    if (!existing) throw new NotFoundException('Feature flag not found');

    const patch: Record<string, unknown> = { updatedBy: actor.id };
    if (dto.isEnabled !== undefined) patch.isEnabled = dto.isEnabled;
    if (dto.rolloutPercentage !== undefined) patch.rolloutPercentage = dto.rolloutPercentage;
    if (dto.scope !== undefined) patch.scope = dto.scope;
    if (dto.targetPlans !== undefined) patch.targetPlans = dto.targetPlans;
    if (dto.targetStoreIds !== undefined) patch.targetStoreIds = dto.targetStoreIds;

    await this.firestore.update(FIRESTORE_COLLECTIONS.FEATURE_FLAGS, id, patch);
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_FEATURE_FLAG',
      entityType: 'FeatureFlag',
      entityId: id,
      reason: dto.reason || null,
      details: {
        previousEnabled: existing.isEnabled,
        newEnabled: dto.isEnabled ?? existing.isEnabled,
        previousRollout: existing.rolloutPercentage,
        newRollout: dto.rolloutPercentage ?? existing.rolloutPercentage,
      },
    });
    return this.firestore.getById(FIRESTORE_COLLECTIONS.FEATURE_FLAGS, id);
  }

  async getPlatformSettings(): Promise<PlatformSettingDoc> {
    const existing = await this.firestore.getById<PlatformSettingDoc>(
      FIRESTORE_COLLECTIONS.PLATFORM_SETTINGS,
      'default',
    );
    if (existing) return { ...DEFAULT_PLATFORM_SETTINGS, ...existing, id: 'default' };
    return { id: 'default', ...DEFAULT_PLATFORM_SETTINGS };
  }

  async updatePlatformSettings(actor: AuthenticatedUser, dto: UpdatePlatformSettingsDto) {
    const current = await this.getPlatformSettings();
    const patch: Record<string, unknown> = {};
    const changedKeys: string[] = [];

    const copyField = <K extends keyof UpdatePlatformSettingsDto>(key: K) => {
      if (dto[key] !== undefined && key !== 'reason') {
        patch[key] = dto[key];
        changedKeys.push(String(key));
      }
    };

    copyField('platformNameEn');
    copyField('platformNameAr');
    copyField('supportEmail');
    copyField('supportPhone');
    copyField('defaultCurrency');
    copyField('defaultVatRate');
    copyField('vatEnabled');
    copyField('defaultStoreCommissionRate');
    copyField('defaultMarketplaceCommissionRate');
    copyField('maxUploadSizeMb');
    copyField('maxPosTerminalsPerStore');
    copyField('maintenanceMode');
    copyField('maintenanceMessageEn');
    copyField('maintenanceMessageAr');
    copyField('refundApprovalThresholdEgp');
    copyField('adjustmentApprovalThresholdEgp');
    copyField('impersonationMaxMinutes');

    const merged = { ...current, ...patch, updatedAt: new Date().toISOString() };
    await this.firestore.set(FIRESTORE_COLLECTIONS.PLATFORM_SETTINGS, 'default', merged, true);

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_PLATFORM_SETTINGS',
      entityType: 'PlatformSetting',
      entityId: 'default',
      reason: dto.reason || null,
      details: { changedKeys },
    });
    return this.getPlatformSettings();
  }

  // ── System Health & Operational Incidents ────────────────────────────────

  async getSystemHealth() {
    const kashierReady = Boolean(
      this.config.get<string>('KASHIER_MERCHANT_ID') &&
        this.config.get<string>('KASHIER_API_KEY'),
    );
    const [incidents, webhooks] = await Promise.all([
      this.firestore.query<OperationalIncidentDoc>(FIRESTORE_COLLECTIONS.OPERATIONAL_INCIDENTS, {
        limit: 100,
      }),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.PAYMENT_WEBHOOKS, {
        limit: 100,
      }),
    ]);

    const mem = process.memoryUsage();
    const openIncidents = incidents.filter((i) => i.status !== 'RESOLVED');
    const failedWebhooks = webhooks.filter((w) => w.processed === false || Boolean(w.errorMessage));

    return {
      status:
        !this.firebaseAdmin.isConfigured
          ? 'DEGRADED'
          : openIncidents.some((i) => i.severity === 'CRITICAL')
            ? 'INCIDENT_ACTIVE'
            : 'HEALTHY',
      timestamp: new Date().toISOString(),
      runtime: {
        nodeVersion: process.version,
        uptimeSeconds: Math.round(process.uptime()),
        rssMb: Math.round(mem.rss / (1024 * 1024)),
        heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
        heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024)),
      },
      dependencies: {
        firebaseAdmin: this.firebaseAdmin.isConfigured
          ? this.firebaseAdmin.isEmulatorMode
            ? 'emulator'
            : 'connected'
          : 'awaiting_credentials',
        storageEngine: this.firebaseAdmin.isConfigured
          ? this.firebaseAdmin.isUsingRtdbFallback
            ? 'realtime_database'
            : 'firestore'
          : 'unconfigured',
        firebaseAuthRest: this.firebaseAdmin.hasWebApiKey ? 'configured' : 'missing_web_api_key',
        redis: this.cache.getStatus(),
        kashier: kashierReady ? 'configured' : 'awaiting_credentials',
        email: this.mail.getStatus(),
      },
      signals: {
        openIncidentsCount: openIncidents.length,
        criticalIncidentsCount: openIncidents.filter((i) => i.severity === 'CRITICAL').length,
        failedWebhooksCount: failedWebhooks.length,
      },
      incidents: incidents.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      ),
    };
  }

  async createIncident(actor: AuthenticatedUser, dto: CreateIncidentDto) {
    const incidentNumber = `INC-${Date.now().toString(36).toUpperCase()}`;
    const created = (await this.firestore.create(FIRESTORE_COLLECTIONS.OPERATIONAL_INCIDENTS, {
      incidentNumber,
      title: dto.title.trim(),
      module: dto.module,
      category: dto.category,
      severity: dto.severity,
      status: 'OPEN',
      affectedStoreId: dto.affectedStoreId || null,
      correlationId: dto.correlationId || null,
      assignedToId: actor.id,
      summary: dto.summary.trim(),
      postMortem: null,
      resolvedAt: null,
      createdBy: actor.id,
    })) as OperationalIncidentDoc;

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_CREATE_INCIDENT',
      entityType: 'OperationalIncident',
      entityId: created.id,
      targetStoreId: dto.affectedStoreId || null,
      details: { incidentNumber, severity: dto.severity, module: dto.module },
    });
    return created;
  }

  async updateIncident(actor: AuthenticatedUser, incidentId: string, dto: UpdateIncidentDto) {
    const existing = await this.firestore.getById<OperationalIncidentDoc>(
      FIRESTORE_COLLECTIONS.OPERATIONAL_INCIDENTS,
      incidentId,
    );
    if (!existing) throw new NotFoundException('Operational incident not found');

    const patch: Record<string, unknown> = {};
    if (dto.status !== undefined) {
      patch.status = dto.status;
      if (dto.status === 'RESOLVED') patch.resolvedAt = new Date().toISOString();
    }
    if (dto.severity !== undefined) patch.severity = dto.severity;
    if (dto.assignedToId !== undefined) patch.assignedToId = dto.assignedToId;
    if (dto.postMortem !== undefined) patch.postMortem = dto.postMortem.trim();

    await this.firestore.update(FIRESTORE_COLLECTIONS.OPERATIONAL_INCIDENTS, incidentId, patch);
    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_UPDATE_INCIDENT',
      entityType: 'OperationalIncident',
      entityId: incidentId,
      details: patch,
    });
    return this.firestore.getById<OperationalIncidentDoc>(
      FIRESTORE_COLLECTIONS.OPERATIONAL_INCIDENTS,
      incidentId,
    );
  }

  // ── Dual-Control Approval Queue ──────────────────────────────────────────

  async listApprovals(status?: string): Promise<AdminApprovalDoc[]> {
    const items = await this.firestore.query<AdminApprovalDoc>(
      FIRESTORE_COLLECTIONS.ADMIN_APPROVALS,
      { limit: 200 },
    );
    let list = items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    if (status && status !== 'all') {
      list = list.filter((a) => String(a.status).toUpperCase() === status.toUpperCase());
    }
    return list;
  }

  async reviewApproval(actor: AuthenticatedUser, approvalId: string, dto: ReviewApprovalDto) {
    const approval = await this.firestore.getById<AdminApprovalDoc>(
      FIRESTORE_COLLECTIONS.ADMIN_APPROVALS,
      approvalId,
    );
    if (!approval) throw new NotFoundException('Approval request not found');
    if (approval.status !== 'PENDING') {
      throw new BadRequestException(`Approval request is already ${approval.status}`);
    }
    if (approval.requestedBy === actor.id && actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Dual-control policy: requester cannot approve their own request');
    }

    await this.firestore.update(FIRESTORE_COLLECTIONS.ADMIN_APPROVALS, approvalId, {
      status: dto.decision,
      reviewedBy: actor.id,
      reviewedByName: actor.name,
      reviewedAt: new Date().toISOString(),
      reviewNote: dto.reviewNote.trim(),
    });

    if (dto.decision === 'APPROVED') {
      if (approval.actionType === 'PAYMENT_REFUND' && approval.entityId) {
        await this.paymentsService.refundPayment(actor, approval.entityId);
      } else if (approval.actionType === 'FINANCIAL_ADJUSTMENT' && approval.entityId) {
        await this.firestore.update(FIRESTORE_COLLECTIONS.FINANCIAL_ADJUSTMENTS, approval.entityId, {
          status: 'APPLIED',
          approvedBy: actor.id,
        });
      }
    } else if (approval.actionType === 'FINANCIAL_ADJUSTMENT' && approval.entityId) {
      await this.firestore.update(FIRESTORE_COLLECTIONS.FINANCIAL_ADJUSTMENTS, approval.entityId, {
        status: 'REJECTED',
        approvedBy: actor.id,
      });
    }

    await this.audit.recordAudit({
      actor,
      action: `ADMIN_APPROVAL_${dto.decision}`,
      entityType: 'AdminApproval',
      entityId: approvalId,
      targetStoreId: approval.targetStoreId || null,
      reason: dto.reviewNote.trim(),
      details: { actionType: approval.actionType, amount: approval.amount },
    });

    return this.firestore.getById<AdminApprovalDoc>(FIRESTORE_COLLECTIONS.ADMIN_APPROVALS, approvalId);
  }

  // ── Global Permission-Aware Search ───────────────────────────────────────

  async globalSearch(actor: AuthenticatedUser, qRaw: string) {
    const q = (qRaw || '').trim().toLowerCase();
    if (q.length < 2) {
      return { query: q, results: [] };
    }

    const perms = new Set(
      resolveEffectiveAdminPermissions(actor.role, null, actor.adminPermissions),
    );
    const results: Array<{
      type: string;
      id: string;
      title: string;
      subtitle: string;
      href: string;
    }> = [];

    const tasks: Array<Promise<void>> = [];

    if (perms.has(AdminPermission.MERCHANTS_VIEW) || perms.has(AdminPermission.STORES_VIEW)) {
      tasks.push(
        this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 300 }).then((stores) => {
          for (const s of stores) {
            if (s.deletedAt) continue;
            if (
              String(s.name || '').toLowerCase().includes(q) ||
              String(s.subdomain || '').toLowerCase().includes(q) ||
              String(s.email || '').toLowerCase().includes(q) ||
              String(s.id || '').toLowerCase().includes(q)
            ) {
              results.push({
                type: 'MERCHANT',
                id: s.id,
                title: s.name,
                subtitle: `${s.subdomain || s.email || s.id} · ${s.status}`,
                href: `/admin/merchants/${s.id}`,
              });
            }
          }
        }),
      );
    }

    if (perms.has(AdminPermission.USERS_VIEW)) {
      tasks.push(
        this.firestore.query<UserDoc>(FIRESTORE_COLLECTIONS.USERS, { limit: 300 }).then((users) => {
          for (const u of users) {
            if (u.deletedAt) continue;
            if (
              String(u.name || '').toLowerCase().includes(q) ||
              String(u.email || '').toLowerCase().includes(q)
            ) {
              results.push({
                type: 'USER',
                id: u.id,
                title: u.name,
                subtitle: `${u.email} · ${u.role}`,
                href: `/admin/users?search=${encodeURIComponent(u.email)}`,
              });
            }
          }
        }),
      );
    }

    if (perms.has(AdminPermission.ORDERS_VIEW)) {
      tasks.push(
        this.firestore
          .query<TransactionDoc>(FIRESTORE_COLLECTIONS.TRANSACTIONS, { limit: 250 })
          .then((orders) => {
            for (const o of orders) {
              if (
                String(o.orderNumber || '').toLowerCase().includes(q) ||
                String(o.customerName || '').toLowerCase().includes(q) ||
                String(o.id || '').toLowerCase().includes(q)
              ) {
                results.push({
                  type: 'ORDER',
                  id: o.id,
                  title: o.orderNumber || o.id,
                  subtitle: `${o.channel || 'ONLINE'} · ${o.totalAmount ?? o.amount ?? 0} ${o.currency || 'EGP'} · ${o.status}`,
                  href: `/admin/commerce?tab=orders&search=${encodeURIComponent(o.orderNumber || o.id)}`,
                });
              }
            }
          }),
      );
    }

    if (perms.has(AdminPermission.PAYMENTS_VIEW)) {
      tasks.push(
        this.firestore.query<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, { limit: 250 }).then((pays) => {
          for (const p of pays) {
            if (
              String(p.id || '').toLowerCase().includes(q) ||
              String(p.orderNumber || '').toLowerCase().includes(q) ||
              String(p.gatewayTransactionId || '').toLowerCase().includes(q)
            ) {
              results.push({
                type: 'PAYMENT',
                id: p.id,
                title: p.gatewayTransactionId || p.orderNumber || p.id,
                subtitle: `${p.provider || 'KASHIER'} · ${p.amount} ${p.currency || 'EGP'} · ${p.status}`,
                href: `/admin/finance?search=${encodeURIComponent(p.id)}`,
              });
            }
          }
        }),
      );
    }

    if (perms.has(AdminPermission.SUPPORT_VIEW)) {
      tasks.push(
        this.firestore
          .query<SupportTicketDoc>(FIRESTORE_COLLECTIONS.SUPPORT_TICKETS, { limit: 200 })
          .then((tickets) => {
            for (const t of tickets) {
              if (
                String(t.ticketNumber || '').toLowerCase().includes(q) ||
                String(t.subject || '').toLowerCase().includes(q) ||
                String(t.requesterEmail || '').toLowerCase().includes(q)
              ) {
                results.push({
                  type: 'TICKET',
                  id: t.id,
                  title: `${t.ticketNumber}: ${t.subject}`,
                  subtitle: `${t.requesterName} · ${t.priority} · ${t.status}`,
                  href: `/admin/operations?tab=tickets&search=${encodeURIComponent(t.ticketNumber)}`,
                });
              }
            }
          }),
      );
    }

    if (perms.has(AdminPermission.CATALOG_VIEW)) {
      tasks.push(
        this.firestore.query<ProductDoc>(FIRESTORE_COLLECTIONS.PRODUCTS, { limit: 250 }).then((prods) => {
          for (const p of prods) {
            if (p.deletedAt) continue;
            if (
              String(p.name || '').toLowerCase().includes(q) ||
              String(p.sku || '').toLowerCase().includes(q)
            ) {
              results.push({
                type: 'PRODUCT',
                id: p.id,
                title: p.name,
                subtitle: `SKU: ${p.sku || 'N/A'} · ${p.price ?? 0} EGP`,
                href: `/admin/commerce?tab=catalog&search=${encodeURIComponent(p.name)}`,
              });
            }
          }
        }),
      );
    }

    await Promise.all(tasks);
    return { query: q, results: results.slice(0, 30) };
  }

  // ── Platform Reports & CSV Exports ───────────────────────────────────────

  async generateReportCsv(
    actor: AuthenticatedUser,
    reportType: 'merchants' | 'payments' | 'orders' | 'subscriptions' | 'tickets',
  ): Promise<{ filename: string; csv: string }> {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    let header: string[] = [];
    let rows: string[][] = [];

    if (reportType === 'merchants') {
      const stores = (await this.firestore.query<StoreDoc>(FIRESTORE_COLLECTIONS.STORES, { limit: 500 }))
        .filter((s) => !s.deletedAt);
      header = ['id', 'name', 'email', 'subdomain', 'country', 'city', 'planCode', 'status', 'commissionRate', 'gmv30d', 'orders30d', 'createdAt'];
      rows = stores.map((s) => [
        s.id, s.name, s.email || '', s.subdomain || '', s.country || '', s.city || '',
        s.planCode || '', String(s.status), String(s.commissionRate ?? 5), String(s.gmv30d ?? 0), String(s.orders30d ?? 0), s.createdAt || '',
      ]);
    } else if (reportType === 'payments') {
      const pays = await this.firestore.query<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, { limit: 500 });
      header = ['id', 'storeId', 'orderNumber', 'provider', 'amount', 'currency', 'status', 'gatewayTransactionId', 'createdAt'];
      rows = pays.map((p) => [
        p.id, p.storeId || '', p.orderNumber || '', p.provider || '', String(p.amount ?? 0),
        p.currency || 'EGP', String(p.status), p.gatewayTransactionId || '', p.createdAt || '',
      ]);
    } else if (reportType === 'orders') {
      const txs = await this.firestore.query<TransactionDoc>(FIRESTORE_COLLECTIONS.TRANSACTIONS, { limit: 500 });
      header = ['id', 'orderNumber', 'storeId', 'channel', 'status', 'paymentStatus', 'totalAmount', 'currency', 'createdAt'];
      rows = txs.map((t) => [
        t.id, t.orderNumber || '', t.storeId, t.channel || 'ONLINE', String(t.status),
        String(t.paymentStatus || ''), String(t.totalAmount ?? t.amount ?? 0), t.currency || 'EGP', t.createdAt || '',
      ]);
    } else if (reportType === 'subscriptions') {
      const subs = await this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.SUBSCRIPTIONS, { limit: 500 });
      header = ['id', 'storeId', 'planCode', 'billingCycle', 'status', 'amount', 'currency', 'createdAt'];
      rows = subs.map((s) => [
        String(s.id || ''), String(s.storeId || ''), String(s.planCode || ''), String(s.billingCycle || 'monthly'),
        String(s.status || ''), String(s.amount ?? 0), String(s.currency || 'EGP'), String(s.createdAt || ''),
      ]);
    } else {
      const tickets = await this.firestore.query<SupportTicketDoc>(FIRESTORE_COLLECTIONS.SUPPORT_TICKETS, { limit: 500 });
      header = ['ticketNumber', 'storeId', 'requesterEmail', 'category', 'priority', 'status', 'subject', 'createdAt'];
      rows = tickets.map((t) => [
        t.ticketNumber, t.storeId || '', t.requesterEmail, t.category, t.priority, t.status, t.subject, t.createdAt || '',
      ]);
    }

    await this.audit.recordAudit({
      actor,
      action: 'ADMIN_EXPORT_REPORT',
      entityType: 'Report',
      details: { reportType, rowCount: rows.length },
    });

    const csv = [header.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    return {
      filename: `matager-${reportType}-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
    };
  }
}
