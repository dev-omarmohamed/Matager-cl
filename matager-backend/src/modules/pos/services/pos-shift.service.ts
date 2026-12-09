import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FIRESTORE_COLLECTIONS, OrderStatus } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import {
  ClosePosShiftDto,
  CreateCashMovementDto,
  OpenPosShiftDto,
  ReopenPosShiftDto,
} from '../dto/pos-shift.dto';
import { roundMoney, subtractMoney, sumMoney } from '../utils/money.util';
import {
  assertBranchScope,
  assertTerminalScope,
  PosActorContext,
} from '../utils/pos-permissions.util';
import { PosApprovalService } from './pos-approval.service';
import { PosSettingsService } from './pos-settings.service';
import { PosTerminalService } from './pos-terminal.service';

export interface ShiftReconciliationSummary {
  shiftId: string;
  terminalId: string;
  branchId: string | null;
  status: string;
  openedAt: string;
  closedAt: string | null;
  openingFloat: number;
  cashSales: number;
  cashRefunds: number;
  cashIn: number;
  cashOut: number;
  cashExpenses: number;
  cashDrops: number;
  expectedCash: number;
  closingFloat: number | null;
  variance: number | null;
  nonCashSales: number;
  totalSales: number;
  totalDiscounts: number;
  totalTax: number;
  totalRefunds: number;
  transactionCount: number;
  paymentBreakdown: Record<string, number>;
  cashMovementsCount: number;
}

@Injectable()
export class PosShiftService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly terminalService: PosTerminalService,
    private readonly settingsService: PosSettingsService,
    private readonly approval: PosApprovalService,
  ) {}

  async listShifts(
    storeId: string,
    actor: PosActorContext,
    opts?: { terminalId?: string; status?: string; limit?: number },
  ) {
    const list = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.SHIFTS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: opts?.limit || 100,
    });

    let filtered = list;
    if (!actor.isManagerOrAbove) {
      filtered = filtered.filter(
        (s) => s.teamMemberId === actor.actorId || s.cashierId === actor.actorId || s.openedByUserId === actor.user.id,
      );
    }
    if (opts?.terminalId) {
      filtered = filtered.filter((s) => s.terminalId === opts.terminalId);
    }
    if (opts?.status) {
      filtered = filtered.filter((s) => String(s.status || '').toUpperCase() === opts.status!.toUpperCase());
    }

    return filtered.sort((a, b) => String(b.openedAt || '').localeCompare(String(a.openedAt || '')));
  }

  async getActiveShift(storeId: string, terminalId: string) {
    const terminal = await this.terminalService.getTerminalOrThrow(storeId, terminalId);
    const openShifts = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.SHIFTS, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'terminalId', op: '==', value: terminal.id },
        { field: 'status', op: '==', value: 'OPEN' },
      ],
      limit: 1,
    });
    return openShifts[0] || null;
  }

  async openShift(storeId: string, dto: OpenPosShiftDto, actor: PosActorContext) {
    if (!Number.isFinite(dto.openingFloat) || dto.openingFloat < 0) {
      throw new BadRequestException('Opening float must be a non-negative number');
    }

    const terminal = await this.terminalService.getTerminalOrThrow(storeId, dto.terminalId);
    if (String(terminal.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
      throw new BadRequestException(`Terminal "${terminal.name}" is not ACTIVE (status: ${terminal.status})`);
    }

    assertTerminalScope(actor, terminal);
    const branchId = dto.branchId || terminal.branchId || null;
    assertBranchScope(actor, branchId);

    // Prevent duplicate active shifts on the same terminal
    const existingOpen = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.SHIFTS, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'terminalId', op: '==', value: terminal.id },
        { field: 'status', op: '==', value: 'OPEN' },
      ],
      limit: 1,
    });
    if (existingOpen.length > 0) {
      throw new ConflictException(
        `Terminal "${terminal.name}" already has an OPEN shift (${existingOpen[0].id}). Close it before opening a new shift.`,
      );
    }

    const teamMemberId = dto.teamMemberId || actor.actorId;
    const now = new Date().toISOString();

    const shift = await this.firestore.create(FIRESTORE_COLLECTIONS.SHIFTS, {
      storeId,
      branchId,
      terminalId: terminal.id,
      terminalName: terminal.name,
      teamMemberId,
      cashierId: actor.actorId,
      cashierName: actor.actorName,
      openedByUserId: actor.user.id,
      openingFloat: roundMoney(dto.openingFloat),
      openingNotes: dto.openingNotes?.trim() || null,
      status: 'OPEN',
      openedAt: now,
      closedAt: null,
      closingFloat: null,
      expectedCash: roundMoney(dto.openingFloat),
      variance: null,
    });

    await this.firestore.update(FIRESTORE_COLLECTIONS.POS_TERMINALS, terminal.id, {
      activeShiftId: shift.id,
      lastActiveAt: now,
    });

    await this.approval.logAudit({
      storeId,
      branchId,
      terminalId: terminal.id,
      actor,
      action: 'POS_SHIFT_OPENED',
      entityType: 'Shift',
      entityId: shift.id,
      newValues: { openingFloat: shift.openingFloat, terminalId: terminal.id },
    });

    return shift;
  }

  async addCashMovement(
    storeId: string,
    shiftId: string,
    dto: CreateCashMovementDto,
    actor: PosActorContext,
  ) {
    const shift = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.SHIFTS, shiftId);
    if (!shift || shift.storeId !== storeId) {
      throw new NotFoundException('Shift not found');
    }
    if (String(shift.status || '').toUpperCase() !== 'OPEN') {
      throw new BadRequestException('Cannot record cash movements on a closed shift');
    }
    if (!actor.isManagerOrAbove && shift.cashierId !== actor.actorId && shift.teamMemberId !== actor.actorId) {
      throw new ForbiddenException('You can only record cash movements on your own active shift');
    }

    let approvalInfo: { approverId: string; approverName: string } | null = null;
    if (dto.type === 'ADJUSTMENT' || dto.type === 'SAFE_TRANSFER') {
      const appr = await this.approval.verifyManagerApproval({
        storeId,
        actor,
        managerPin: dto.managerPin,
        action: `CASH_${dto.type}`,
        entityType: 'Shift',
        entityId: shift.id,
        reason: dto.reason,
        branchId: shift.branchId,
        terminalId: shift.terminalId,
      });
      approvalInfo = { approverId: appr.approverId, approverName: appr.approverName };
    }

    const now = new Date().toISOString();
    const movement = await this.firestore.create(FIRESTORE_COLLECTIONS.POS_CASH_MOVEMENTS, {
      storeId,
      branchId: shift.branchId || null,
      terminalId: shift.terminalId,
      shiftId: shift.id,
      type: dto.type,
      category: dto.category?.trim() || (dto.type === 'EXPENSE' ? 'MISCELLANEOUS' : dto.type),
      amount: roundMoney(dto.amount),
      reason: dto.reason.trim(),
      reference: dto.reference?.trim() || null,
      attachmentUrl: dto.attachmentUrl?.trim() || null,
      employeeId: actor.actorId,
      employeeName: actor.actorName,
      approvedBy: approvalInfo?.approverId || null,
      approvedByName: approvalInfo?.approverName || null,
      createdAt: now,
    });

    await this.approval.logAudit({
      storeId,
      branchId: shift.branchId,
      terminalId: shift.terminalId,
      actor,
      action: `POS_CASH_MOVEMENT_${dto.type}`,
      entityType: 'PosCashMovement',
      entityId: movement.id,
      newValues: movement,
      reason: dto.reason,
      approverId: approvalInfo?.approverId,
      approverName: approvalInfo?.approverName,
    });

    return movement;
  }

  async listCashMovements(storeId: string, shiftId: string) {
    const shift = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.SHIFTS, shiftId);
    if (!shift || shift.storeId !== storeId) {
      throw new NotFoundException('Shift not found');
    }
    const items = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_CASH_MOVEMENTS, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'shiftId', op: '==', value: shift.id },
      ],
      limit: 500,
    });
    return items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  /**
   * Computes live shift reconciliation (X-Report when OPEN, Z-Report when CLOSED).
   */
  async calculateShiftSummary(storeId: string, shiftId: string): Promise<ShiftReconciliationSummary> {
    const shift = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.SHIFTS, shiftId);
    if (!shift || shift.storeId !== storeId) {
      throw new NotFoundException('Shift not found');
    }

    const [orders, movements, returns] = await Promise.all([
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'shiftId', op: '==', value: shift.id },
        ],
        limit: 1000,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_CASH_MOVEMENTS, {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'shiftId', op: '==', value: shift.id },
        ],
        limit: 500,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_RETURNS, {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'shiftId', op: '==', value: shift.id },
        ],
        limit: 500,
      }),
    ]);

    const excludedStatuses = new Set<string>([OrderStatus.CANCELLED, OrderStatus.VOIDED]);
    const validOrders = orders.filter((o) => !excludedStatuses.has(String(o.status || '').toUpperCase()));

    const paymentBreakdown: Record<string, number> = {};
    let cashSales = 0;
    let nonCashSales = 0;
    let totalSales = 0;
    let totalDiscounts = 0;
    let totalTax = 0;

    for (const o of validOrders) {
      totalSales = sumMoney([totalSales, Number(o.totalAmount || 0)]);
      totalDiscounts = sumMoney([totalDiscounts, Number(o.discountAmount || 0)]);
      totalTax = sumMoney([totalTax, Number(o.taxAmount || 0)]);

      if (Array.isArray(o.paymentAllocations) && o.paymentAllocations.length > 0) {
        for (const alloc of o.paymentAllocations) {
          const method = String(alloc.method || 'CASH').toUpperCase();
          const amt = Number(alloc.amount || 0);
          paymentBreakdown[method] = sumMoney([paymentBreakdown[method] || 0, amt]);
          if (method === 'CASH') {
            cashSales = sumMoney([cashSales, amt]);
          } else {
            nonCashSales = sumMoney([nonCashSales, amt]);
          }
        }
      } else {
        const method = String(o.paymentMethod || 'CASH').toUpperCase();
        const amt = Number(o.totalAmount || 0);
        paymentBreakdown[method] = sumMoney([paymentBreakdown[method] || 0, amt]);
        if (method === 'CASH') {
          cashSales = sumMoney([cashSales, amt]);
        } else {
          nonCashSales = sumMoney([nonCashSales, amt]);
        }
      }
    }

    let cashRefunds = 0;
    let totalRefunds = 0;
    for (const ret of returns) {
      const refAmt = Number(ret.refundTotal || 0);
      totalRefunds = sumMoney([totalRefunds, refAmt]);
      if (String(ret.refundMethod || '').toUpperCase() === 'CASH') {
        cashRefunds = sumMoney([cashRefunds, refAmt]);
      }
    }

    let cashIn = 0;
    let cashOut = 0;
    let cashExpenses = 0;
    let cashDrops = 0;
    for (const m of movements) {
      const amt = Number(m.amount || 0);
      const t = String(m.type || '').toUpperCase();
      if (t === 'CASH_IN') cashIn = sumMoney([cashIn, amt]);
      else if (t === 'CASH_OUT' || t === 'ADJUSTMENT') cashOut = sumMoney([cashOut, amt]);
      else if (t === 'EXPENSE') cashExpenses = sumMoney([cashExpenses, amt]);
      else if (t === 'CASH_DROP' || t === 'SAFE_TRANSFER') cashDrops = sumMoney([cashDrops, amt]);
    }

    const openingFloat = roundMoney(Number(shift.openingFloat || 0));
    const expectedCash = subtractMoney(
      sumMoney([openingFloat, cashSales, cashIn]),
      sumMoney([cashRefunds, cashOut, cashExpenses, cashDrops]),
    );

    const closingFloat = typeof shift.closingFloat === 'number' ? roundMoney(shift.closingFloat) : null;
    const variance = closingFloat !== null ? subtractMoney(closingFloat, expectedCash) : null;

    return {
      shiftId: shift.id,
      terminalId: shift.terminalId,
      branchId: shift.branchId || null,
      status: shift.status,
      openedAt: shift.openedAt,
      closedAt: shift.closedAt || null,
      openingFloat,
      cashSales,
      cashRefunds,
      cashIn,
      cashOut,
      cashExpenses,
      cashDrops,
      expectedCash,
      closingFloat,
      variance,
      nonCashSales,
      totalSales,
      totalDiscounts,
      totalTax,
      totalRefunds,
      transactionCount: validOrders.length,
      paymentBreakdown,
      cashMovementsCount: movements.length,
    };
  }

  async closeShift(storeId: string, shiftId: string, dto: ClosePosShiftDto, actor: PosActorContext) {
    const shift = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.SHIFTS, shiftId);
    if (!shift || shift.storeId !== storeId) {
      throw new NotFoundException('Shift not found');
    }
    if (String(shift.status || '').toUpperCase() === 'CLOSED') {
      throw new ConflictException('Shift is already CLOSED and cannot be modified');
    }

    const isOwnerOfShift =
      shift.cashierId === actor.actorId ||
      shift.teamMemberId === actor.actorId ||
      shift.openedByUserId === actor.user.id;
    if (!actor.isManagerOrAbove && !isOwnerOfShift) {
      throw new ForbiddenException('You are not authorized to close another cashier’s shift');
    }

    const settings = await this.settingsService.getSettings(storeId);
    const summary = await this.calculateShiftSummary(storeId, shift.id);
    const closingFloat = roundMoney(dto.closingFloat);
    const variance = subtractMoney(closingFloat, summary.expectedCash);
    const varianceExceeded = Math.abs(variance) > Number(settings.cashVarianceThreshold || 50);

    let approvalInfo: { approverId: string; approverName: string } | null = null;
    if (varianceExceeded && settings.requireApprovalOnVariance && !actor.isManagerOrAbove) {
      const appr = await this.approval.verifyManagerApproval({
        storeId,
        actor,
        managerPin: dto.managerPin,
        action: 'SHIFT_CLOSE_VARIANCE',
        entityType: 'Shift',
        entityId: shift.id,
        reason: `Cash variance ${variance} exceeds threshold ${settings.cashVarianceThreshold}`,
        branchId: shift.branchId,
        terminalId: shift.terminalId,
      });
      approvalInfo = { approverId: appr.approverId, approverName: appr.approverName };
    }

    const now = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.SHIFTS, shift.id, {
      status: 'CLOSED',
      closingFloat,
      expectedCash: summary.expectedCash,
      variance,
      varianceThresholdExceeded: varianceExceeded,
      cashSales: summary.cashSales,
      cashRefunds: summary.cashRefunds,
      cashIn: summary.cashIn,
      cashOut: summary.cashOut,
      cashExpenses: summary.cashExpenses,
      cashDrops: summary.cashDrops,
      nonCashSales: summary.nonCashSales,
      totalSales: summary.totalSales,
      totalDiscounts: summary.totalDiscounts,
      totalTax: summary.totalTax,
      totalRefunds: summary.totalRefunds,
      transactionCount: summary.transactionCount,
      paymentBreakdown: summary.paymentBreakdown,
      closingNotes: dto.closingNotes?.trim() || null,
      closedById: actor.actorId,
      closedByName: actor.actorName,
      approvedBy: approvalInfo?.approverId || null,
      approvedByName: approvalInfo?.approverName || null,
      closedAt: now,
      updatedAt: now,
    });

    if (shift.terminalId) {
      const term = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, shift.terminalId);
      if (term && term.activeShiftId === shift.id) {
        await this.firestore.update(FIRESTORE_COLLECTIONS.POS_TERMINALS, shift.terminalId, {
          activeShiftId: null,
          lastActiveAt: now,
        });
      }
    }

    await this.approval.logAudit({
      storeId,
      branchId: shift.branchId,
      terminalId: shift.terminalId,
      actor,
      action: 'POS_SHIFT_CLOSED',
      entityType: 'Shift',
      entityId: shift.id,
      newValues: {
        closingFloat,
        expectedCash: summary.expectedCash,
        variance,
        varianceThresholdExceeded: varianceExceeded,
      },
      reason: dto.closingNotes,
      approverId: approvalInfo?.approverId,
      approverName: approvalInfo?.approverName,
    });

    return this.firestore.getById(FIRESTORE_COLLECTIONS.SHIFTS, shift.id);
  }

  async reopenShift(storeId: string, shiftId: string, dto: ReopenPosShiftDto, actor: PosActorContext) {
    const shift = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.SHIFTS, shiftId);
    if (!shift || shift.storeId !== storeId) {
      throw new NotFoundException('Shift not found');
    }
    if (String(shift.status || '').toUpperCase() !== 'CLOSED') {
      throw new BadRequestException('Only CLOSED shifts can be reopened');
    }

    const appr = await this.approval.verifyManagerApproval({
      storeId,
      actor,
      managerPin: dto.managerPin,
      action: 'SHIFT_REOPEN',
      entityType: 'Shift',
      entityId: shift.id,
      reason: dto.reason,
      branchId: shift.branchId,
      terminalId: shift.terminalId,
    });

    // Ensure no other shift is currently OPEN on this terminal
    const otherOpen = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.SHIFTS, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'terminalId', op: '==', value: shift.terminalId },
        { field: 'status', op: '==', value: 'OPEN' },
      ],
      limit: 1,
    });
    if (otherOpen.length > 0) {
      throw new ConflictException('Another shift is currently OPEN on this terminal');
    }

    const now = new Date().toISOString();
    const reopenedHistory = Array.isArray(shift.reopenedHistory) ? [...shift.reopenedHistory] : [];
    reopenedHistory.push({
      reopenedAt: now,
      reason: dto.reason.trim(),
      approvedBy: appr.approverId,
      approvedByName: appr.approverName,
      previousClosingFloat: shift.closingFloat,
      previousVariance: shift.variance,
    });

    await this.firestore.update(FIRESTORE_COLLECTIONS.SHIFTS, shift.id, {
      status: 'OPEN',
      closedAt: null,
      reopenedHistory,
      updatedAt: now,
    });

    if (shift.terminalId) {
      await this.firestore.update(FIRESTORE_COLLECTIONS.POS_TERMINALS, shift.terminalId, {
        activeShiftId: shift.id,
        lastActiveAt: now,
      });
    }

    return this.firestore.getById(FIRESTORE_COLLECTIONS.SHIFTS, shift.id);
  }
}
