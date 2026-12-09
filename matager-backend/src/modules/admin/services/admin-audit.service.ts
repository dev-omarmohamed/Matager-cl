import { Injectable } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { AuditLogDoc, PaginatedResult, PaymentDoc, UserDoc } from '../admin.types';

const SENSITIVE_KEY_PATTERN = /(password|secret|token|apikey|api_key|privatekey|pinhash|hash|authorization|cookie)/i;

function sanitizeMetadata(input?: Record<string, unknown>): Record<string, unknown> {
  if (!input) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = '[REDACTED]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = sanitizeMetadata(value as Record<string, unknown>);
    } else {
      out[key] = value;
    }
  }
  return out;
}

export interface RecordAuditParams {
  actor: Pick<AuthenticatedUser, 'id' | 'email' | 'role'> | { id: string; email?: string; role?: string };
  action: string;
  entityType: string;
  entityId?: string;
  targetStoreId?: string | null;
  result?: 'SUCCESS' | 'FAILURE' | 'DENIED';
  reason?: string | null;
  correlationId?: string | null;
  details?: Record<string, unknown>;
}

@Injectable()
export class AdminAuditService {
  constructor(private readonly firestore: FirestoreService) {}

  async recordAudit(params: RecordAuditParams): Promise<AuditLogDoc> {
    const payload = {
      actorId: params.actor.id,
      actorEmail: params.actor.email || null,
      actorRole: params.actor.role || null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId || null,
      targetStoreId: params.targetStoreId || null,
      result: params.result || 'SUCCESS',
      reason: params.reason || null,
      correlationId: params.correlationId || `aud_${Date.now().toString(36)}`,
      details: sanitizeMetadata(params.details),
    };
    return this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, payload) as Promise<AuditLogDoc>;
  }

  async queryAuditLogs(query: {
    actorId?: string;
    action?: string;
    entityType?: string;
    targetStoreId?: string;
    result?: string;
    search?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<AuditLogDoc>> {
    const all = await this.firestore.query<AuditLogDoc>(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      limit: 500,
    });

    let filtered = all.sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    );

    if (query.actorId) {
      const a = query.actorId.trim().toLowerCase();
      filtered = filtered.filter(
        (l) =>
          String(l.actorId || '').toLowerCase().includes(a) ||
          String(l.actorEmail || '').toLowerCase().includes(a),
      );
    }
    if (query.action && query.action !== 'all') {
      const act = query.action.trim().toUpperCase();
      filtered = filtered.filter((l) => String(l.action || '').toUpperCase().includes(act));
    }
    if (query.entityType && query.entityType !== 'all') {
      const et = query.entityType.trim().toLowerCase();
      filtered = filtered.filter((l) => String(l.entityType || '').toLowerCase() === et);
    }
    if (query.targetStoreId) {
      filtered = filtered.filter((l) => l.targetStoreId === query.targetStoreId);
    }
    if (query.result && query.result !== 'all') {
      filtered = filtered.filter(
        (l) => String(l.result || 'SUCCESS').toUpperCase() === query.result!.toUpperCase(),
      );
    }
    if (query.from) {
      const fromTs = new Date(query.from).getTime();
      if (!Number.isNaN(fromTs)) {
        filtered = filtered.filter((l) => new Date(l.createdAt || 0).getTime() >= fromTs);
      }
    }
    if (query.to) {
      const toTs = new Date(query.to).getTime();
      if (!Number.isNaN(toTs)) {
        filtered = filtered.filter((l) => new Date(l.createdAt || 0).getTime() <= toTs);
      }
    }
    if (query.search) {
      const q = query.search.trim().toLowerCase();
      filtered = filtered.filter(
        (l) =>
          String(l.action || '').toLowerCase().includes(q) ||
          String(l.actorEmail || l.actorId || '').toLowerCase().includes(q) ||
          String(l.entityId || '').toLowerCase().includes(q) ||
          String(l.reason || '').toLowerCase().includes(q),
      );
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const total = filtered.length;
    const start = (page - 1) * limit;

    return {
      items: filtered.slice(start, start + limit),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async exportAuditLogsCsv(
    actor: AuthenticatedUser,
    query: { from?: string; to?: string; action?: string; actorId?: string },
  ): Promise<string> {
    const result = await this.queryAuditLogs({ ...query, page: 1, limit: 500 });
    await this.recordAudit({
      actor,
      action: 'ADMIN_EXPORT_AUDIT_LOGS',
      entityType: 'AuditLog',
      details: { exportedCount: result.items.length, filters: query },
    });

    const escape = (v: unknown) => {
      const s = String(v ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const header = [
      'id',
      'createdAt',
      'actorId',
      'actorEmail',
      'actorRole',
      'action',
      'entityType',
      'entityId',
      'targetStoreId',
      'result',
      'reason',
    ].join(',');

    const rows = result.items.map((l) =>
      [
        escape(l.id),
        escape(l.createdAt),
        escape(l.actorId),
        escape(l.actorEmail),
        escape(l.actorRole),
        escape(l.action),
        escape(l.entityType),
        escape(l.entityId),
        escape(l.targetStoreId),
        escape(l.result || 'SUCCESS'),
        escape(l.reason),
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }

  async getSecurityOverview() {
    const [logs, users, payments] = await Promise.all([
      this.firestore.query<AuditLogDoc>(FIRESTORE_COLLECTIONS.AUDIT_LOGS, { limit: 400 }),
      this.firestore.query<UserDoc>(FIRESTORE_COLLECTIONS.USERS, { limit: 400 }),
      this.firestore.query<PaymentDoc>(FIRESTORE_COLLECTIONS.PAYMENTS, { limit: 400 }),
    ]);

    const sortedLogs = logs.sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    );

    const permissionChanges = sortedLogs.filter((l) =>
      /ROLE|PERMISSION|ADMIN_USER|IMPERSONATION/i.test(String(l.action || '')),
    );
    const deniedOrFailedEvents = sortedLogs.filter(
      (l) => l.result === 'DENIED' || l.result === 'FAILURE' || /FAILED|DENIED/i.test(String(l.action || '')),
    );
    const suspendedUsers = users.filter((u) => !u.deletedAt && String(u.status).toUpperCase() === 'SUSPENDED');
    const failedPayments = payments.filter((p) => String(p.status).toUpperCase() === 'FAILED');

    const alerts: Array<{
      id: string;
      severity: 'HIGH' | 'MEDIUM' | 'LOW';
      category: string;
      title: string;
      count: number;
      latestAt: string | null;
    }> = [];

    if (deniedOrFailedEvents.length > 0) {
      alerts.push({
        id: 'sec_denied_events',
        severity: deniedOrFailedEvents.length >= 5 ? 'HIGH' : 'MEDIUM',
        category: 'ACCESS_CONTROL',
        title: 'Denied or failed administrative/security operations detected',
        count: deniedOrFailedEvents.length,
        latestAt: deniedOrFailedEvents[0]?.createdAt || null,
      });
    }

    if (failedPayments.length >= 3) {
      alerts.push({
        id: 'sec_payment_failures',
        severity: failedPayments.length >= 10 ? 'HIGH' : 'MEDIUM',
        category: 'PAYMENT_RISK',
        title: 'Repeated payment failures observed across platform',
        count: failedPayments.length,
        latestAt: failedPayments[0]?.createdAt || null,
      });
    }

    if (permissionChanges.length > 0) {
      alerts.push({
        id: 'sec_permission_changes',
        severity: 'LOW',
        category: 'PRIVILEGE_AUDIT',
        title: 'Recent role, permission, or impersonation events',
        count: permissionChanges.length,
        latestAt: permissionChanges[0]?.createdAt || null,
      });
    }

    return {
      summary: {
        totalAuditEvents: sortedLogs.length,
        permissionChangeEvents: permissionChanges.length,
        deniedOrFailedEvents: deniedOrFailedEvents.length,
        suspendedUsersCount: suspendedUsers.length,
        failedPaymentsCount: failedPayments.length,
      },
      alerts,
      recentPrivilegedActions: permissionChanges.slice(0, 20),
    };
  }
}
