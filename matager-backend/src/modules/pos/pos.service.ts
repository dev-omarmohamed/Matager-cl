import { Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { hashSecret } from '../../common/utils/crypto.util';

@Injectable()
export class PosService {
  constructor(private readonly firestore: FirestoreService) {}

  async listTerminals(storeId: string) {
    const list = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 50,
    });
    return list.map(({ pinHash: _p, ...safe }) => safe);
  }

  async createTerminal(
    storeId: string,
    data: { name: string; branchName?: string; branchId?: string; staffName?: string; pin?: string },
  ) {
    const existing = await this.listTerminals(storeId);
    const num = existing.length + 1;
    const pinHash = data.pin ? await hashSecret(data.pin) : null;
    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.POS_TERMINALS, {
      legacyId: `TERM-${String(num).padStart(2, '0')}`,
      storeId,
      branchId: data.branchId || null,
      name: data.name.trim(),
      branchName: data.branchName || 'Flagship Branch',
      staffName: data.staffName || 'Staff Member',
      deviceSerial: `POS-${1000 + num}`,
      terminalNumber: num,
      pinHash,
      status: 'ACTIVE',
      todaySales: 0,
      todayOrders: 0,
      lastActiveAt: new Date().toISOString(),
    });
    const { pinHash: _p, ...safe } = created;
    return safe;
  }

  async updateTerminal(
    storeId: string,
    terminalId: string,
    data: { name?: string; branchId?: string; branchName?: string; staffName?: string; status?: string; pin?: string },
  ) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, terminalId);
    if (!existing || existing.storeId !== storeId) throw new NotFoundException('POS terminal not found');
    const patch: Record<string, unknown> = {};
    if (data.name !== undefined) patch.name = data.name.trim();
    if (data.branchId !== undefined) patch.branchId = data.branchId;
    if (data.branchName !== undefined) patch.branchName = data.branchName;
    if (data.staffName !== undefined) patch.staffName = data.staffName;
    if (data.status !== undefined) patch.status = data.status;
    if (data.pin) patch.pinHash = await hashSecret(data.pin);
    await this.firestore.update(FIRESTORE_COLLECTIONS.POS_TERMINALS, existing.id, patch);
    const updated = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, existing.id);
    const { pinHash: _p, ...safe } = updated;
    return safe;
  }

  async deleteTerminal(storeId: string, terminalId: string) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, terminalId);
    if (!existing || existing.storeId !== storeId) throw new NotFoundException('POS terminal not found');
    await this.firestore.delete(FIRESTORE_COLLECTIONS.POS_TERMINALS, existing.id);
    return { deleted: true, id: existing.id };
  }

  listShifts(storeId: string) {
    return this.firestore.query(FIRESTORE_COLLECTIONS.SHIFTS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 50,
    });
  }

  openShift(storeId: string, data: { terminalId: string; teamMemberId: string; openingFloat: number }) {
    return this.firestore.create(FIRESTORE_COLLECTIONS.SHIFTS, {
      storeId,
      terminalId: data.terminalId,
      teamMemberId: data.teamMemberId,
      openingFloat: Number(data.openingFloat),
      status: 'OPEN',
      openedAt: new Date().toISOString(),
    });
  }

  async closeShift(storeId: string, shiftId: string, closingFloat: number) {
    const shift = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.SHIFTS, shiftId);
    if (!shift || shift.storeId !== storeId) throw new NotFoundException('Shift not found');

    const orders = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'shiftId', op: '==', value: shift.id },
      ],
      limit: 500,
    });

    const cashTotal = orders
      .filter((o) => String(o.paymentMethod || '').toLowerCase() === 'cash')
      .reduce((acc, o) => acc + Number(o.totalAmount || 0), 0);

    const expectedCash = Number(shift.openingFloat || 0) + cashTotal;
    const variance = closingFloat - expectedCash;

    await this.firestore.update(FIRESTORE_COLLECTIONS.SHIFTS, shift.id, {
      status: 'CLOSED',
      closingFloat,
      expectedCash,
      variance,
      closedAt: new Date().toISOString(),
    });
    return this.firestore.getById(FIRESTORE_COLLECTIONS.SHIFTS, shift.id);
  }
}
