import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { hashSecret, verifySecret } from '../../../common/utils/crypto.util';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CreatePosTerminalDto, UpdatePosTerminalDto } from '../dto/pos-terminal.dto';
import { PosActorContext } from '../utils/pos-permissions.util';
import { PosApprovalService } from './pos-approval.service';

@Injectable()
export class PosTerminalService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly approval: PosApprovalService,
  ) {}

  private sanitizeTerminal(term: Record<string, any>): Record<string, any> {
    const { pinHash, ...safe } = term;
    return { ...safe, hasPin: Boolean(pinHash) };
  }

  async listTerminals(storeId: string, branchId?: string) {
    const list = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 100,
    });
    const todayKey = new Date().toISOString().slice(0, 10);
    const filtered = branchId ? list.filter((t) => t.branchId === branchId) : list;
    return filtered.map((t) => {
      const safe = this.sanitizeTerminal(t);
      // Display 0 if todayDate rolled over to a new day
      if (safe.todayDate && safe.todayDate !== todayKey) {
        safe.todaySales = 0;
        safe.todayOrders = 0;
      }
      return safe;
    });
  }

  async getTerminalOrThrow(storeId: string, terminalId: string) {
    let term = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, terminalId);
    if (!term) {
      const byLegacy = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'legacyId', op: '==', value: terminalId },
        ],
        limit: 1,
      });
      term = byLegacy[0] || null;
    }
    if (!term || term.storeId !== storeId) {
      throw new NotFoundException('POS terminal not found');
    }
    return term;
  }

  private async enforceSubscriptionTerminalLimit(storeId: string, currentCount: number) {
    const subs = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.SUBSCRIPTIONS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 5,
    });
    const activeSub =
      subs.find((s) => ['ACTIVE', 'TRIAL'].includes(String(s.status || '').toUpperCase())) || subs[0];

    const maxTerminals =
      typeof activeSub?.posCount === 'number' && activeSub.posCount > 0
        ? activeSub.posCount
        : typeof activeSub?.maxPosTerminals === 'number' && activeSub.maxPosTerminals > 0
          ? activeSub.maxPosTerminals
          : null;

    if (maxTerminals !== null && currentCount >= maxTerminals) {
      throw new ForbiddenException(
        `Subscription limit reached: your plan allows up to ${maxTerminals} POS terminal(s). Upgrade your plan to add more terminals.`,
      );
    }
  }

  private async validateBranch(storeId: string, branchId?: string) {
    if (!branchId) return null;
    const branch = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.BRANCHES, branchId);
    if (!branch || branch.storeId !== storeId) {
      throw new BadRequestException(`Branch "${branchId}" does not belong to this store`);
    }
    return branch;
  }

  async createTerminal(storeId: string, dto: CreatePosTerminalDto, actor: PosActorContext) {
    const existing = await this.listTerminals(storeId);
    await this.enforceSubscriptionTerminalLimit(storeId, existing.length);

    const branch = await this.validateBranch(storeId, dto.branchId);
    const num = existing.length + 1;
    const pinHash = dto.pin ? await hashSecret(dto.pin) : null;
    const now = new Date().toISOString();

    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.POS_TERMINALS, {
      legacyId: `TERM-${String(num).padStart(2, '0')}`,
      storeId,
      branchId: branch?.id || dto.branchId || null,
      branchName: branch?.name || dto.branchName || 'Main Branch',
      name: dto.name.trim(),
      staffName: dto.staffName || 'Unassigned',
      deviceSerial: `POS-${1000 + num}`,
      terminalNumber: num,
      pinHash,
      status: 'ACTIVE',
      allowedCashierIds: dto.allowedCashierIds || [],
      supportedPaymentMethods: dto.supportedPaymentMethods || [
        'CASH',
        'CARD_TERMINAL',
        'KASHIER_CARD',
        'KASHIER_WALLET',
        'INSTAPAY',
      ],
      receiptConfig: dto.receiptConfig || null,
      hardwareConfig: dto.hardwareConfig || { paperWidth: '80mm', cashDrawer: false, scannerMode: 'HID' },
      todayDate: now.slice(0, 10),
      todaySales: 0,
      todayOrders: 0,
      activeShiftId: null,
      lastActiveAt: now,
    });

    await this.approval.logAudit({
      storeId,
      branchId: created.branchId,
      terminalId: created.id,
      actor,
      action: 'POS_TERMINAL_CREATED',
      entityType: 'PosTerminal',
      entityId: created.id,
      newValues: this.sanitizeTerminal(created),
    });

    return this.sanitizeTerminal(created);
  }

  async updateTerminal(
    storeId: string,
    terminalId: string,
    dto: UpdatePosTerminalDto,
    actor: PosActorContext,
  ) {
    const existing = await this.getTerminalOrThrow(storeId, terminalId);
    const branch = dto.branchId ? await this.validateBranch(storeId, dto.branchId) : null;

    const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.branchId !== undefined) {
      patch.branchId = branch?.id || dto.branchId;
      if (branch?.name && !dto.branchName) patch.branchName = branch.name;
    }
    if (dto.branchName !== undefined) patch.branchName = dto.branchName;
    if (dto.staffName !== undefined) patch.staffName = dto.staffName;
    if (dto.status !== undefined) patch.status = dto.status;
    if (dto.allowedCashierIds !== undefined) patch.allowedCashierIds = dto.allowedCashierIds;
    if (dto.supportedPaymentMethods !== undefined) patch.supportedPaymentMethods = dto.supportedPaymentMethods;
    if (dto.receiptConfig !== undefined) patch.receiptConfig = dto.receiptConfig;
    if (dto.hardwareConfig !== undefined) patch.hardwareConfig = dto.hardwareConfig;
    if (dto.pin) patch.pinHash = await hashSecret(dto.pin);

    await this.firestore.update(FIRESTORE_COLLECTIONS.POS_TERMINALS, existing.id, patch);
    const updated = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, existing.id);

    await this.approval.logAudit({
      storeId,
      branchId: updated?.branchId,
      terminalId: existing.id,
      actor,
      action: 'POS_TERMINAL_UPDATED',
      entityType: 'PosTerminal',
      entityId: existing.id,
      previousValues: this.sanitizeTerminal(existing),
      newValues: this.sanitizeTerminal(updated),
    });

    return this.sanitizeTerminal(updated);
  }

  async deleteTerminal(storeId: string, terminalId: string, actor: PosActorContext) {
    const existing = await this.getTerminalOrThrow(storeId, terminalId);

    // Block deletion if an active shift is currently open on this terminal
    const openShifts = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.SHIFTS, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'terminalId', op: '==', value: existing.id },
        { field: 'status', op: '==', value: 'OPEN' },
      ],
      limit: 1,
    });
    if (openShifts.length > 0) {
      throw new ConflictException('Cannot delete a POS terminal while a shift is currently OPEN on it');
    }

    await this.firestore.delete(FIRESTORE_COLLECTIONS.POS_TERMINALS, existing.id);

    await this.approval.logAudit({
      storeId,
      branchId: existing.branchId,
      terminalId: existing.id,
      actor,
      action: 'POS_TERMINAL_DELETED',
      entityType: 'PosTerminal',
      entityId: existing.id,
      previousValues: this.sanitizeTerminal(existing),
    });

    return { deleted: true, id: existing.id };
  }

  async verifyTerminalPin(storeId: string, terminalId: string, pin: string) {
    const terminal = await this.getTerminalOrThrow(storeId, terminalId);
    if (!terminal.pinHash) {
      throw new BadRequestException('This POS terminal does not have a PIN configured');
    }
    const valid = await verifySecret(terminal.pinHash, pin.trim());
    if (!valid) {
      throw new UnauthorizedException('Invalid terminal PIN');
    }
    return { verified: true, terminalId: terminal.id };
  }
}
