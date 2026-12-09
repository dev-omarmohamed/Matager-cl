import { ForbiddenException } from '@nestjs/common';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import { UserRole } from '../../../common/enums/domain.enums';

export interface PosActorContext {
  user: AuthenticatedUser;
  storeId: string;
  membership?: Record<string, any> | null;
  effectiveRole: UserRole;
  actorId: string;
  actorName: string;
  isOwnerOrAdmin: boolean;
  isManagerOrAbove: boolean;
}

export function resolvePosActor(req: {
  user: AuthenticatedUser;
  resolvedStore: { id: string; ownerId?: string; owner_id?: string };
  storeMembership?: Record<string, any> | null;
}): PosActorContext {
  const { user, resolvedStore, storeMembership } = req;
  const isOwnerOrAdmin =
    user.role === UserRole.SUPER_ADMIN ||
    (!user.employeeId && (resolvedStore.ownerId === user.id || resolvedStore.owner_id === user.id));

  const effectiveRole: UserRole = isOwnerOrAdmin
    ? user.role === UserRole.SUPER_ADMIN
      ? UserRole.SUPER_ADMIN
      : UserRole.STORE_OWNER
    : ((String(storeMembership?.role || user.role || UserRole.CASHIER).toUpperCase()) as UserRole);

  const isManagerOrAbove =
    isOwnerOrAdmin || effectiveRole === UserRole.MANAGER || effectiveRole === UserRole.STORE_OWNER;

  const actorId = storeMembership?.id || user.employeeId || user.id;
  const actorName = storeMembership?.name || user.email || 'Cashier';

  return {
    user,
    storeId: resolvedStore.id,
    membership: storeMembership || null,
    effectiveRole,
    actorId,
    actorName,
    isOwnerOrAdmin,
    isManagerOrAbove,
  };
}

export function assertTerminalScope(actor: PosActorContext, terminal: Record<string, any>): void {
  if (actor.isManagerOrAbove) return;

  const emp = actor.membership;
  if (!emp) return;

  if (String(emp.posNodeScope || 'all').toLowerCase() === 'dedicated' && emp.posNodeId && emp.posNodeId !== 'ALL') {
    const allowed = String(emp.posNodeId).trim();
    if (terminal.id !== allowed && terminal.legacyId !== allowed) {
      throw new ForbiddenException(
        `Cashier is restricted to terminal "${allowed}" and cannot operate terminal "${terminal.name || terminal.id}"`,
      );
    }
  }

  if (Array.isArray(terminal.allowedCashierIds) && terminal.allowedCashierIds.length > 0) {
    const allowedSet = new Set(terminal.allowedCashierIds.map(String));
    if (!allowedSet.has(actor.actorId) && !allowedSet.has(actor.user.id)) {
      throw new ForbiddenException('You are not assigned to this POS terminal');
    }
  }
}

export function assertBranchScope(actor: PosActorContext, branchId?: string | null): void {
  if (actor.isManagerOrAbove || !branchId) return;
  const emp = actor.membership;
  if (!emp) return;
  if (emp.branchId && String(emp.branchId) !== String(branchId)) {
    throw new ForbiddenException('You are not authorized to access this branch');
  }
}
