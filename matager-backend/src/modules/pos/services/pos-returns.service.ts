import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import {
  FIRESTORE_COLLECTIONS,
  OrderStatus,
  PaymentStatus,
} from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import {
  CreatePosExchangeDto,
  CreatePosReturnDto,
  VoidPosTransactionDto,
} from '../dto/pos-return.dto';
import {
  multiplyMoney,
  roundMoney,
  subtractMoney,
  sumMoney,
} from '../utils/money.util';
import { PosActorContext } from '../utils/pos-permissions.util';
import { PosApprovalService } from './pos-approval.service';
import { PosCheckoutService } from './pos-checkout.service';
import { PosInventoryService } from './pos-inventory.service';
import { PosSettingsService } from './pos-settings.service';

@Injectable()
export class PosReturnsService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly settingsService: PosSettingsService,
    private readonly inventoryService: PosInventoryService,
    private readonly checkoutService: PosCheckoutService,
    private readonly approval: PosApprovalService,
  ) {}

  async listReturns(storeId: string, limit = 100) {
    const items = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_RETURNS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit,
    });
    return items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  /**
   * Processes a full or partial POS return with explicit inventory disposition
   * (RESTOCK vs DAMAGED/QUARANTINE/DO_NOT_RESTOCK) and idempotency protection.
   */
  async createReturn(
    storeId: string,
    dto: CreatePosReturnDto,
    actor: PosActorContext,
    headerIdempotencyKey?: string,
  ) {
    const idempotencyKey = (headerIdempotencyKey || dto.idempotencyKey || '').trim() || null;
    const idemDocId = idempotencyKey ? `${storeId}_return_${idempotencyKey}` : null;

    if (idemDocId) {
      const existingIdem = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_IDEMPOTENCY, idemDocId);
      if (existingIdem?.responseSnapshot) {
        return { ...existingIdem.responseSnapshot, idempotentReplay: true };
      }
    }

    const original =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, dto.originalTransactionId)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, 'orderNumber', dto.originalTransactionId));
    if (!original || original.storeId !== storeId) {
      throw new NotFoundException('Original POS transaction not found');
    }

    const origStatus = String(original.status || '').toUpperCase();
    const allowedReturnStatuses = new Set<string>([
      OrderStatus.COMPLETED,
      OrderStatus.PARTIALLY_RETURNED,
      OrderStatus.PARTIALLY_PAID,
      OrderStatus.DELIVERED,
    ]);
    if (!allowedReturnStatuses.has(origStatus)) {
      throw new BadRequestException(
        `Cannot return transaction in status "${origStatus}"`,
      );
    }

    // Track already-returned quantities per line key
    const previouslyReturned = new Map<string, number>();
    for (const prev of original.returnedItems || []) {
      const key = `${prev.productId || prev.skuSnapshot}::${prev.variantId || ''}`;
      previouslyReturned.set(key, (previouslyReturned.get(key) || 0) + Number(prev.quantity || 0));
    }

    const origItems: any[] = Array.isArray(original.items) ? original.items : [];
    const resolvedReturnLines: any[] = [];
    let refundTotal = 0;

    for (const reqItem of dto.items) {
      const match = origItems.find(
        (oi) =>
          (reqItem.productId && oi.productId === reqItem.productId && (reqItem.variantId || null) === (oi.variantId || null)) ||
          (reqItem.skuSnapshot && oi.skuSnapshot === reqItem.skuSnapshot),
      );
      if (!match) {
        throw new BadRequestException(
          `Item "${reqItem.productId || reqItem.skuSnapshot}" was not found on original transaction`,
        );
      }

      const key = `${match.productId || match.skuSnapshot}::${match.variantId || ''}`;
      const alreadyRet = previouslyReturned.get(key) || 0;
      const maxReturnable = Math.max(0, Number(match.quantity || 0) - alreadyRet);
      if (reqItem.quantity > maxReturnable) {
        throw new ConflictException(
          `Return quantity (${reqItem.quantity}) exceeds remaining returnable quantity (${maxReturnable}) for "${match.nameSnapshot}"`,
        );
      }
      previouslyReturned.set(key, alreadyRet + reqItem.quantity);

      // Proportional refund per unit (respecting original unit price & tax/discount ratio)
      const origQty = Number(match.quantity || 1);
      const lineTotalOrig = Number(match.total || multiplyMoney(Number(match.unitPrice || 0), origQty));
      const perUnitRefund = roundMoney(lineTotalOrig / origQty);
      const lineRefund = multiplyMoney(perUnitRefund, reqItem.quantity);
      const conversionFactor = Number(match.conversionFactor || 1);

      refundTotal = sumMoney([refundTotal, lineRefund]);
      resolvedReturnLines.push({
        productId: match.productId || null,
        variantId: match.variantId || null,
        nameSnapshot: match.nameSnapshot,
        skuSnapshot: match.skuSnapshot,
        unitOfMeasure: match.unitOfMeasure || 'piece',
        conversionFactor,
        baseUnitQuantity: Math.round(reqItem.quantity * conversionFactor * 1000) / 1000,
        quantity: reqItem.quantity,
        unitPrice: Number(match.unitPrice || 0),
        refundAmount: lineRefund,
        disposition: reqItem.disposition,
        reason: reqItem.reason,
        note: reqItem.note || null,
      });
    }

    const settings = await this.settingsService.getSettings(storeId);
    const needsApproval =
      !actor.isManagerOrAbove &&
      (settings.requireApprovalForReturns || refundTotal >= Number(settings.returnApprovalThreshold || 0));

    let approvalInfo: { approverId: string; approverName: string } | null = null;
    if (needsApproval) {
      const appr = await this.approval.verifyManagerApproval({
        storeId,
        actor,
        managerPin: dto.managerPin,
        action: 'POS_RETURN_REFUND',
        entityType: 'Transaction',
        entityId: original.id,
        reason: dto.notes || resolvedReturnLines.map((l) => l.reason).join(','),
        branchId: original.branchId,
        terminalId: dto.terminalId || original.terminalId,
      });
      approvalInfo = { approverId: appr.approverId, approverName: appr.approverName };
    }

    // Determine if full or partial return
    const totalOrigQty = origItems.reduce((acc, i) => acc + Number(i.quantity || 0), 0);
    const totalReturnedAfter = Array.from(previouslyReturned.values()).reduce((a, b) => a + b, 0);
    const isFullReturn = totalReturnedAfter >= totalOrigQty;
    const now = new Date().toISOString();

    const returnRecord = await this.firestore.runTransaction(async (tx) => {
      if (idemDocId) {
        const idemRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_IDEMPOTENCY).doc(idemDocId);
        const idemSnap = await tx.get(idemRef);
        if (idemSnap.exists && idemSnap.data()?.responseSnapshot) {
          return { ...idemSnap.data()!.responseSnapshot, idempotentReplay: true };
        }
      }

      const orderRef = this.firestore.collection(FIRESTORE_COLLECTIONS.TRANSACTIONS).doc(original.id);
      const storeRef = this.firestore.collection(FIRESTORE_COLLECTIONS.STORES).doc(storeId);
      const storeSnap = await tx.get(storeRef);
      const storeData = storeSnap.data() || {};

      // Read affected products first
      const uniqueProdIds = Array.from(
        new Set(resolvedReturnLines.map((l) => l.productId).filter((id): id is string => Boolean(id))),
      );
      const prodMap = new Map<string, { ref: admin.firestore.DocumentReference; data: any }>();
      for (const pid of uniqueProdIds) {
        const ref = this.firestore.collection(FIRESTORE_COLLECTIONS.PRODUCTS).doc(pid);
        const snap = await tx.get(ref);
        if (snap.exists && !snap.data()?.deletedAt) {
          prodMap.set(pid, { ref, data: snap.data() });
        }
      }

      // Read customer if refunding to STORE_CREDIT
      let customerRef: admin.firestore.DocumentReference | null = null;
      let customerData: any = null;
      if (dto.refundMethod === 'STORE_CREDIT' && original.customerId) {
        customerRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_CUSTOMERS).doc(original.customerId);
        const cSnap = await tx.get(customerRef);
        customerData = cSnap.data();
      }

      const retRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_RETURNS).doc();
      const refundStatus =
        dto.refundMethod === 'ORIGINAL_METHOD' &&
        String(original.paymentMethod || '').toUpperCase().startsWith('KASHIER')
          ? 'PENDING_PROVIDER_REFUND'
          : 'COMPLETED';

      const retDoc = {
        id: retRef.id,
        returnNumber: `RET-${Date.now().toString().slice(-6)}`,
        storeId,
        branchId: original.branchId || null,
        terminalId: dto.terminalId || original.terminalId || null,
        shiftId: dto.shiftId || original.shiftId || null,
        originalTransactionId: original.id,
        originalOrderNumber: original.orderNumber,
        type: isFullReturn ? 'FULL_RETURN' : 'PARTIAL_RETURN',
        items: resolvedReturnLines,
        refundMethod: dto.refundMethod,
        refundTotal,
        refundStatus,
        currency: original.currency || 'EGP',
        notes: dto.notes?.trim() || null,
        cashierId: actor.actorId,
        cashierName: actor.actorName,
        approvedBy: approvalInfo?.approverId || null,
        approvedByName: approvalInfo?.approverName || null,
        idempotencyKey,
        createdAt: now,
      };

      // Update inventory according to explicit disposition
      for (const line of resolvedReturnLines) {
        if (!line.productId || !prodMap.has(line.productId)) continue;
        const entry = prodMap.get(line.productId)!;
        const currentQty = Number(entry.data.stockQty || 0);
        const currentDamaged = Number(entry.data.damagedStockQty || 0);

        if (line.disposition === 'RESTOCK') {
          const nextQty = Math.round((currentQty + line.baseUnitQuantity) * 1000) / 1000;
          entry.data.stockQty = nextQty;
          const patch: Record<string, unknown> = { stockQty: nextQty, updatedAt: now };
          if (original.branchId && entry.data.branchStock && original.branchId in entry.data.branchStock) {
            const nextBranch = Math.round((Number(entry.data.branchStock[original.branchId] || 0) + line.baseUnitQuantity) * 1000) / 1000;
            entry.data.branchStock[original.branchId] = nextBranch;
            patch[`branchStock.${original.branchId}`] = nextBranch;
          }
          tx.update(entry.ref, patch);
          this.inventoryService.recordMovementInTx(tx, {
            storeId,
            branchId: original.branchId,
            productId: line.productId,
            variantId: line.variantId,
            type: 'POS_RETURN',
            quantityDelta: line.baseUnitQuantity,
            unitOfMeasure: line.unitOfMeasure,
            qtyBefore: currentQty,
            qtyAfter: nextQty,
            referenceId: retRef.id,
            referenceType: 'PosReturn',
            employeeId: actor.actorId,
            reason: `POS Return (${line.reason}) — Restocked`,
            createdAt: now,
          });
        } else {
          // DAMAGED / QUARANTINE / RETURN_TO_SUPPLIER / DO_NOT_RESTOCK: do NOT add to sellable stockQty
          const nextDamaged = Math.round((currentDamaged + line.baseUnitQuantity) * 1000) / 1000;
          entry.data.damagedStockQty = nextDamaged;
          tx.update(entry.ref, { damagedStockQty: nextDamaged, updatedAt: now });
          this.inventoryService.recordMovementInTx(tx, {
            storeId,
            branchId: original.branchId,
            productId: line.productId,
            variantId: line.variantId,
            type: line.disposition === 'QUARANTINE' ? 'QUARANTINE' : 'DAMAGED',
            quantityDelta: 0,
            unitOfMeasure: line.unitOfMeasure,
            qtyBefore: currentQty,
            qtyAfter: currentQty,
            referenceId: retRef.id,
            referenceType: 'PosReturn',
            employeeId: actor.actorId,
            reason: `POS Return (${line.reason}) — Disposition: ${line.disposition}`,
            createdAt: now,
          });
        }
      }

      const nextReturnedAmount = sumMoney([Number(original.returnedAmount || 0), refundTotal]);
      const nextReturnedItems = [...(original.returnedItems || []), ...resolvedReturnLines];

      tx.set(retRef, retDoc);
      tx.update(orderRef, {
        status: isFullReturn ? OrderStatus.RETURNED : OrderStatus.PARTIALLY_RETURNED,
        paymentStatus: isFullReturn ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED,
        returnedAmount: nextReturnedAmount,
        returnedItems: nextReturnedItems,
        updatedAt: now,
      });

      if (storeSnap.exists) {
        tx.update(storeRef, {
          gmv30d: Math.max(0, subtractMoney(Number(storeData.gmv30d || 0), refundTotal)),
          updatedAt: now,
        });
      }

      if (customerRef && customerData) {
        tx.update(customerRef, {
          storeCreditBalance: sumMoney([Number(customerData.storeCreditBalance || 0), refundTotal]),
          returnsCount: Number(customerData.returnsCount || 0) + 1,
          updatedAt: now,
        });
      }

      if (idemDocId) {
        const idemRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_IDEMPOTENCY).doc(idemDocId);
        tx.set(idemRef, {
          id: idemDocId,
          storeId,
          operation: 'return',
          idempotencyKey,
          responseSnapshot: retDoc,
          createdAt: now,
        });
      }

      return retDoc;
    });

    await this.inventoryService.invalidateStorefrontCache();
    await this.approval.logAudit({
      storeId,
      branchId: original.branchId,
      terminalId: dto.terminalId || original.terminalId,
      actor,
      action: isFullReturn ? 'POS_FULL_RETURN' : 'POS_PARTIAL_RETURN',
      entityType: 'PosReturn',
      entityId: returnRecord.id,
      newValues: { originalTransactionId: original.id, refundTotal, refundMethod: dto.refundMethod },
      approverId: approvalInfo?.approverId,
      approverName: approvalInfo?.approverName,
    });

    return returnRecord;
  }

  /**
   * Processes a POS exchange: returns original item(s) and sells replacement item(s),
   * settling the net difference (additional payment collected or refund issued).
   */
  async createExchange(storeId: string, dto: CreatePosExchangeDto, actor: PosActorContext) {
    // 1. Process the return leg first (using STORE_CREDIT internally or CASH depending on difference)
    const previewReplacement = await this.checkoutService.previewCart(
      storeId,
      {
        branchId: dto.branchId,
        terminalId: dto.terminalId,
        items: dto.replacementItems,
      },
      actor,
    );

    const returnLeg = await this.createReturn(
      storeId,
      {
        originalTransactionId: dto.originalTransactionId,
        terminalId: dto.terminalId,
        shiftId: dto.shiftId,
        refundMethod: 'CASH',
        notes: `Exchange return leg: ${dto.notes || ''}`.trim(),
        managerPin: dto.managerPin,
        idempotencyKey: dto.idempotencyKey ? `${dto.idempotencyKey}_ret` : undefined,
        items: dto.returnItems,
      },
      actor,
    );

    const returnCredit = Number(returnLeg.refundTotal || 0);
    const replacementTotal = Number(previewReplacement.totalAmount || 0);
    const netDifference = subtractMoney(replacementTotal, returnCredit);

    // 2. Process replacement sale leg via checkout
    const paymentMethod = dto.differenceMethod || 'CASH';
    const checkoutResult = await this.checkoutService.checkout(
      storeId,
      {
        terminalId: dto.terminalId,
        shiftId: dto.shiftId,
        branchId: dto.branchId,
        items: dto.replacementItems,
        notes: `Exchange for ${returnLeg.originalOrderNumber} (return credit: ${returnCredit})`,
        idempotencyKey: dto.idempotencyKey ? `${dto.idempotencyKey}_sale` : undefined,
        managerPin: dto.managerPin,
        payments: [
          {
            method: paymentMethod,
            amount: replacementTotal,
            amountTendered:
              paymentMethod === 'CASH'
                ? Math.max(replacementTotal, Number(dto.amountTendered || replacementTotal))
                : replacementTotal,
            reference: dto.reference || `EXCH-${returnLeg.returnNumber}`,
          },
        ],
      },
      actor,
    );

    // Link exchange on return record & original transaction
    await this.firestore.update(FIRESTORE_COLLECTIONS.POS_RETURNS, returnLeg.id, {
      type: 'EXCHANGE',
      exchangeTransactionId: checkoutResult.transaction.id,
      netDifference,
    });

    return {
      returnRecord: { ...returnLeg, type: 'EXCHANGE', exchangeTransactionId: checkoutResult.transaction.id },
      replacementTransaction: checkoutResult.transaction,
      returnCredit,
      replacementTotal,
      netDifference, // > 0 means customer pays difference; < 0 means store refunds difference
      settlementDirection: netDifference > 0 ? 'COLLECT_FROM_CUSTOMER' : netDifference < 0 ? 'REFUND_TO_CUSTOMER' : 'EVEN',
      settlementAmount: Math.abs(netDifference),
    };
  }

  /**
   * Voids a POS transaction with mandatory Manager PIN approval, restocking inventory
   * and recording an immutable audit trail.
   */
  async voidTransaction(
    storeId: string,
    transactionId: string,
    dto: VoidPosTransactionDto,
    actor: PosActorContext,
  ) {
    const order = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, transactionId);
    if (!order || order.storeId !== storeId) {
      throw new NotFoundException('Transaction not found');
    }

    const status = String(order.status || '').toUpperCase();
    if ([OrderStatus.VOIDED, OrderStatus.CANCELLED, OrderStatus.RETURNED].includes(status as OrderStatus)) {
      throw new ConflictException(`Transaction is already in terminal status "${status}"`);
    }

    const appr = await this.approval.verifyManagerApproval({
      storeId,
      actor,
      managerPin: dto.managerPin,
      action: 'POS_VOID_TRANSACTION',
      entityType: 'Transaction',
      entityId: order.id,
      reason: dto.reason,
      branchId: order.branchId,
      terminalId: order.terminalId,
    });

    const now = new Date().toISOString();
    await this.firestore.runTransaction(async (tx) => {
      const orderRef = this.firestore.collection(FIRESTORE_COLLECTIONS.TRANSACTIONS).doc(order.id);
      const storeRef = this.firestore.collection(FIRESTORE_COLLECTIONS.STORES).doc(storeId);
      const storeSnap = await tx.get(storeRef);
      const storeData = storeSnap.data() || {};

      const restockEntries: Array<{ ref: admin.firestore.DocumentReference; data: any; qty: number; item: any }> = [];
      for (const item of order.items || []) {
        if (!item.productId) continue;
        const pRef = this.firestore.collection(FIRESTORE_COLLECTIONS.PRODUCTS).doc(item.productId);
        const pSnap = await tx.get(pRef);
        if (pSnap.exists && !pSnap.data()?.deletedAt) {
          restockEntries.push({
            ref: pRef,
            data: pSnap.data(),
            qty: Number(item.baseUnitQuantity || item.quantity || 0),
            item,
          });
        }
      }

      for (const entry of restockEntries) {
        const before = Number(entry.data.stockQty || 0);
        const after = Math.round((before + entry.qty) * 1000) / 1000;
        tx.update(entry.ref, { stockQty: after, updatedAt: now });
        this.inventoryService.recordMovementInTx(tx, {
          storeId,
          branchId: order.branchId,
          productId: entry.item.productId,
          variantId: entry.item.variantId || null,
          type: 'POS_VOID',
          quantityDelta: entry.qty,
          unitOfMeasure: entry.item.unitOfMeasure || 'piece',
          qtyBefore: before,
          qtyAfter: after,
          referenceId: order.id,
          referenceType: 'Transaction',
          employeeId: actor.actorId,
          reason: `Voided ${order.orderNumber}: ${dto.reason}`,
          createdAt: now,
        });
      }

      tx.update(orderRef, {
        status: OrderStatus.VOIDED,
        paymentStatus: PaymentStatus.CANCELLED,
        voidReason: dto.reason.trim(),
        voidedBy: actor.actorId,
        voidApprovedBy: appr.approverId,
        voidedAt: now,
        updatedAt: now,
      });

      if (storeSnap.exists) {
        tx.update(storeRef, {
          orders30d: Math.max(0, Number(storeData.orders30d || 0) - 1),
          gmv30d: Math.max(0, subtractMoney(Number(storeData.gmv30d || 0), Number(order.totalAmount || 0))),
          updatedAt: now,
        });
      }
    });

    await this.inventoryService.invalidateStorefrontCache();
    return this.firestore.getById(FIRESTORE_COLLECTIONS.TRANSACTIONS, order.id);
  }
}
