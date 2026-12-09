import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import {
  CreatePosCustomerDto,
  RecordCreditRepaymentDto,
  UpdatePosCustomerDto,
} from '../dto/pos-customer.dto';
import { roundMoney, subtractMoney } from '../utils/money.util';
import { isValidEgyptianOrIntlPhone, normalizePhoneNumber } from '../utils/phone.util';
import { PosActorContext } from '../utils/pos-permissions.util';
import { PosApprovalService } from './pos-approval.service';

@Injectable()
export class PosCustomerService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly approval: PosApprovalService,
  ) {}

  async searchCustomers(storeId: string, q?: string, limit = 50) {
    const all = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 300,
    });

    let filtered = all.filter((c) => !c.deletedAt);
    if (q && q.trim()) {
      const needle = q.trim().toLowerCase();
      const normalizedNeedle = normalizePhoneNumber(q);
      filtered = filtered.filter(
        (c) =>
          String(c.name || '').toLowerCase().includes(needle) ||
          String(c.nameAr || '').toLowerCase().includes(needle) ||
          String(c.phone || '').toLowerCase().includes(needle) ||
          (normalizedNeedle && String(c.normalizedPhone || '').includes(normalizedNeedle)) ||
          String(c.customerCode || '').toLowerCase().includes(needle) ||
          String(c.email || '').toLowerCase().includes(needle),
      );
    }

    return filtered
      .sort((a, b) => Number(b.totalSpent || 0) - Number(a.totalSpent || 0))
      .slice(0, limit);
  }

  async getCustomerDetail(storeId: string, customerId: string) {
    const customer = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, customerId);
    if (!customer || customer.storeId !== storeId || customer.deletedAt) {
      throw new NotFoundException('Customer not found');
    }

    const [transactions, loyaltyLedger, creditLedger] = await Promise.all([
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'customerId', op: '==', value: customer.id },
        ],
        limit: 50,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_LOYALTY_LEDGER, {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'customerId', op: '==', value: customer.id },
        ],
        limit: 50,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_CREDIT_LEDGER, {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'customerId', op: '==', value: customer.id },
        ],
        limit: 50,
      }),
    ]);

    return {
      ...customer,
      transactions: transactions.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      ),
      loyaltyLedger: loyaltyLedger.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      ),
      creditLedger: creditLedger.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      ),
    };
  }

  async createCustomer(storeId: string, dto: CreatePosCustomerDto, actor: PosActorContext) {
    if (!isValidEgyptianOrIntlPhone(dto.phone)) {
      throw new BadRequestException('Invalid Egyptian or international phone number');
    }
    const normalizedPhone = normalizePhoneNumber(dto.phone);

    const existing = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'normalizedPhone', op: '==', value: normalizedPhone },
      ],
      limit: 1,
    });
    if (existing.length > 0 && !existing[0].deletedAt) {
      throw new ConflictException('A customer with this phone number already exists in this store');
    }

    const now = new Date().toISOString();
    const customerCode = `CUS-${Date.now().toString().slice(-6)}`;
    const customer = await this.firestore.create(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, {
      storeId,
      customerCode,
      name: dto.name.trim(),
      nameAr: dto.nameAr?.trim() || null,
      phone: dto.phone.trim(),
      normalizedPhone,
      email: dto.email?.trim().toLowerCase() || null,
      address: dto.address?.trim() || null,
      tier: dto.tier || 'REGULAR',
      notes: dto.notes?.trim() || null,
      loyaltyPoints: 0,
      storeCreditBalance: 0,
      creditEnabled: actor.isManagerOrAbove ? Boolean(dto.creditEnabled) : false,
      creditLimit: actor.isManagerOrAbove ? roundMoney(Number(dto.creditLimit || 0)) : 0,
      outstandingBalance: 0,
      totalSpent: 0,
      ordersCount: 0,
      returnsCount: 0,
      lastPurchaseAt: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    return customer;
  }

  async updateCustomer(
    storeId: string,
    customerId: string,
    dto: UpdatePosCustomerDto,
    actor: PosActorContext,
  ) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, customerId);
    if (!existing || existing.storeId !== storeId || existing.deletedAt) {
      throw new NotFoundException('Customer not found');
    }

    const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.nameAr !== undefined) patch.nameAr = dto.nameAr.trim();
    if (dto.phone !== undefined) {
      if (!isValidEgyptianOrIntlPhone(dto.phone)) {
        throw new BadRequestException('Invalid phone number');
      }
      patch.phone = dto.phone.trim();
      patch.normalizedPhone = normalizePhoneNumber(dto.phone);
    }
    if (dto.email !== undefined) patch.email = dto.email.trim().toLowerCase();
    if (dto.address !== undefined) patch.address = dto.address.trim();
    if (dto.notes !== undefined) patch.notes = dto.notes.trim();

    if (actor.isManagerOrAbove) {
      if (dto.tier !== undefined) patch.tier = dto.tier;
      if (dto.creditEnabled !== undefined) patch.creditEnabled = dto.creditEnabled;
      if (dto.creditLimit !== undefined) patch.creditLimit = roundMoney(dto.creditLimit);
    }

    await this.firestore.update(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, existing.id, patch);
    return this.firestore.getById(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, existing.id);
  }

  async recordCreditRepayment(
    storeId: string,
    customerId: string,
    dto: RecordCreditRepaymentDto,
    actor: PosActorContext,
  ) {
    const customer = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, customerId);
    if (!customer || customer.storeId !== storeId || customer.deletedAt) {
      throw new NotFoundException('Customer not found');
    }

    const currentBalance = roundMoney(Number(customer.outstandingBalance || 0));
    if (currentBalance <= 0) {
      throw new BadRequestException('Customer has no outstanding credit balance');
    }
    const repayAmount = roundMoney(dto.amount);
    if (repayAmount > currentBalance) {
      throw new BadRequestException(
        `Repayment (${repayAmount}) exceeds outstanding balance (${currentBalance})`,
      );
    }

    const nextBalance = subtractMoney(currentBalance, repayAmount);
    const now = new Date().toISOString();

    await this.firestore.update(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, customer.id, {
      outstandingBalance: nextBalance,
      updatedAt: now,
    });

    const entry = await this.firestore.create(FIRESTORE_COLLECTIONS.POS_CREDIT_LEDGER, {
      storeId,
      customerId: customer.id,
      type: 'REPAYMENT',
      amount: repayAmount,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
      method: dto.method,
      shiftId: dto.shiftId || null,
      terminalId: dto.terminalId || null,
      reference: dto.reference?.trim() || null,
      notes: dto.notes?.trim() || null,
      employeeId: actor.actorId,
      employeeName: actor.actorName,
      createdAt: now,
    });

    // If paid in cash during an active shift, record a CASH_IN movement so shift drawer reconciles
    if (dto.method === 'CASH' && dto.shiftId) {
      await this.firestore.create(FIRESTORE_COLLECTIONS.POS_CASH_MOVEMENTS, {
        storeId,
        terminalId: dto.terminalId || null,
        shiftId: dto.shiftId,
        type: 'CASH_IN',
        category: 'CREDIT_REPAYMENT',
        amount: repayAmount,
        reason: `Credit repayment from ${customer.name}`,
        reference: entry.id,
        employeeId: actor.actorId,
        employeeName: actor.actorName,
        createdAt: now,
      });
    }

    await this.approval.logAudit({
      storeId,
      terminalId: dto.terminalId,
      actor,
      action: 'POS_CREDIT_REPAYMENT',
      entityType: 'PosCustomer',
      entityId: customer.id,
      previousValues: { outstandingBalance: currentBalance },
      newValues: { outstandingBalance: nextBalance, repayAmount, method: dto.method },
    });

    return { customerId: customer.id, balanceBefore: currentBalance, balanceAfter: nextBalance, entry };
  }
}
