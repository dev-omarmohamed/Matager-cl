import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AccountStatus, FIRESTORE_COLLECTIONS, UserRole } from '../../../common/enums/domain.enums';
import { verifySecret } from '../../../common/utils/crypto.util';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { PosActorContext } from '../utils/pos-permissions.util';

export interface PosApprovalResult {
  approved: boolean;
  approverId: string;
  approverName: string;
  approverRole: UserRole;
  approvedAt: string;
  auditLogId: string;
}

@Injectable()
export class PosApprovalService {
  constructor(private readonly firestore: FirestoreService) {}

  async logAudit(params: {
    storeId: string;
    branchId?: string | null;
    terminalId?: string | null;
    actor: PosActorContext;
    action: string;
    entityType: string;
    entityId: string;
    previousValues?: unknown;
    newValues?: unknown;
    reason?: string | null;
    approverId?: string | null;
    approverName?: string | null;
  }) {
    return this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      storeId: params.storeId,
      branchId: params.branchId || null,
      terminalId: params.terminalId || null,
      employeeId: params.actor.membership?.id || params.actor.user.employeeId || null,
      userId: params.actor.user.id,
      actorId: params.actor.actorId,
      actorName: params.actor.actorName,
      actorRole: params.actor.effectiveRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      previousValues: params.previousValues ?? null,
      newValues: params.newValues ?? null,
      reason: params.reason || null,
      approverId: params.approverId || null,
      approverName: params.approverName || null,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * Verifies that the action is either performed by a MANAGER/STORE_OWNER/SUPER_ADMIN
   * OR explicitly authorized by a valid Manager/Owner PIN belonging to this store.
   * A cashier can NEVER self-approve a restricted action.
   */
  async verifyManagerApproval(params: {
    storeId: string;
    actor: PosActorContext;
    managerPin?: string;
    action: string;
    entityType: string;
    entityId: string;
    reason?: string;
    branchId?: string | null;
    terminalId?: string | null;
  }): Promise<PosApprovalResult> {
    const now = new Date().toISOString();

    if (params.actor.isManagerOrAbove) {
      const log = await this.logAudit({
        storeId: params.storeId,
        branchId: params.branchId,
        terminalId: params.terminalId,
        actor: params.actor,
        action: `APPROVAL_${params.action}`,
        entityType: params.entityType,
        entityId: params.entityId,
        reason: params.reason || 'Authorized by manager/owner role',
        approverId: params.actor.actorId,
        approverName: params.actor.actorName,
      });

      return {
        approved: true,
        approverId: params.actor.actorId,
        approverName: params.actor.actorName,
        approverRole: params.actor.effectiveRole,
        approvedAt: now,
        auditLogId: log.id,
      };
    }

    if (!params.managerPin || !/^\d{4,8}$/.test(params.managerPin.trim())) {
      throw new ForbiddenException(
        `Manager PIN approval is required to perform "${params.action}"`,
      );
    }

    const employees = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
      filters: [{ field: 'storeId', op: '==', value: params.storeId }],
      limit: 200,
    });

    const eligibleManagers = employees.filter((e) => {
      if (e.deletedAt) return false;
      if (String(e.status || '').toUpperCase() !== AccountStatus.ACTIVE) return false;
      if (!e.pinHash) return false;
      const role = String(e.role || '').toUpperCase();
      return role === UserRole.MANAGER || role === UserRole.STORE_OWNER;
    });

    let matchedManager: any = null;
    for (const mgr of eligibleManagers) {
      const valid = await verifySecret(mgr.pinHash, params.managerPin.trim());
      if (valid) {
        matchedManager = mgr;
        break;
      }
    }

    if (!matchedManager) {
      await this.logAudit({
        storeId: params.storeId,
        branchId: params.branchId,
        terminalId: params.terminalId,
        actor: params.actor,
        action: `APPROVAL_FAILED_${params.action}`,
        entityType: params.entityType,
        entityId: params.entityId,
        reason: 'Invalid manager PIN supplied',
      });
      throw new UnauthorizedException('Invalid Manager PIN');
    }

    if (matchedManager.id === params.actor.actorId) {
      throw new ForbiddenException('Cashiers cannot self-approve restricted actions');
    }

    const log = await this.logAudit({
      storeId: params.storeId,
      branchId: params.branchId,
      terminalId: params.terminalId,
      actor: params.actor,
      action: `APPROVAL_${params.action}`,
      entityType: params.entityType,
      entityId: params.entityId,
      reason: params.reason || 'Approved via Manager PIN',
      approverId: matchedManager.id,
      approverName: matchedManager.name || matchedManager.email || 'Manager',
    });

    return {
      approved: true,
      approverId: matchedManager.id,
      approverName: matchedManager.name || matchedManager.email || 'Manager',
      approverRole: String(matchedManager.role || UserRole.MANAGER).toUpperCase() as UserRole,
      approvedAt: now,
      auditLogId: log.id,
    };
  }
}
