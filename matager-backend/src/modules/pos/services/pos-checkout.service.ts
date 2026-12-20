import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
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
import { DiscountsService } from '../../discounts/discounts.service';
import { KashierService } from '../../payments/kashier.service';
import {
  HoldPosCartDto,
  OfflineSyncBatchDto,
  PosCartPreviewDto,
  PosCheckoutDto,
  PosPaymentMethod,
} from '../dto/pos-checkout.dto';
import {
  applyCashRounding,
  calculateTaxBreakdown,
  multiplyMoney,
  normalizeTaxRate,
  roundMoney,
  subtractMoney,
  sumMoney,
} from '../utils/money.util';
import { normalizePhoneNumber } from '../utils/phone.util';
import {
  assertBranchScope,
  assertTerminalScope,
  PosActorContext,
} from '../utils/pos-permissions.util';
import { PosApprovalService } from './pos-approval.service';
import { PosInventoryService } from './pos-inventory.service';
import { PosSettingsConfig, PosSettingsService } from './pos-settings.service';
import { PosTerminalService } from './pos-terminal.service';

@Injectable()
export class PosCheckoutService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly discounts: DiscountsService,
    private readonly kashier: KashierService,
    private readonly settingsService: PosSettingsService,
    private readonly terminalService: PosTerminalService,
    private readonly inventoryService: PosInventoryService,
    private readonly approval: PosApprovalService,
  ) {}

  /**
   * Server-authoritative cart calculation preview (no side effects).
   */
  async previewCart(storeId: string, dto: PosCartPreviewDto, actor: PosActorContext) {
    const [store, settings] = await Promise.all([
      this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId),
      this.settingsService.getSettings(storeId),
    ]);
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

    const taxRate = normalizeTaxRate(settings.taxRate, settings.defaultCurrency);
    const lines: any[] = [];
    let grossSubtotal = 0;
    let itemDiscountsTotal = 0;
    let requiresApprovalForOverride = false;

    for (const item of dto.items) {
      let product: any = null;
      if (item.productId) {
        product = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, item.productId);
        if (!product || product.storeId !== storeId || product.deletedAt || product.isActive === false) {
          throw new BadRequestException(`Product "${item.productId}" is unavailable`);
        }
      } else if (item.barcode) {
        const looked = await this.inventoryService.lookupByBarcode(storeId, item.barcode);
        product = looked.product;
      } else {
        throw new BadRequestException('Every POS cart item must reference a valid productId or barcode');
      }

      const resolved = this.inventoryService.resolveProductPricingAndStock(product, {
        variantId: item.variantId,
        unitOfMeasure: item.unitOfMeasure,
        quantity: item.quantity,
        branchId: dto.branchId,
        enforceBranchInventory: settings.enforceBranchInventory,
      });

      let unitPrice = resolved.catalogUnitPrice;
      let priceOverridden = false;
      if (typeof item.priceOverride === 'number' && Math.abs(item.priceOverride - unitPrice) > 0.001) {
        if (!settings.allowPriceOverride) {
          throw new ForbiddenException('Manual price overrides are disabled for this store');
        }
        if (
          typeof product.minSellingPrice === 'number' &&
          item.priceOverride < Number(product.minSellingPrice) * resolved.conversionFactor &&
          !actor.isManagerOrAbove
        ) {
          requiresApprovalForOverride = true;
        }
        if (settings.requireApprovalForPriceOverride && !actor.isManagerOrAbove) {
          requiresApprovalForOverride = true;
        }
        unitPrice = roundMoney(item.priceOverride);
        priceOverridden = true;
      }

      const lineGross = multiplyMoney(unitPrice, item.quantity);
      let lineDiscount = 0;
      if (typeof item.discountAmount === 'number' && item.discountAmount > 0) {
        lineDiscount = Math.min(lineGross, roundMoney(item.discountAmount));
      } else if (typeof item.discountPercent === 'number' && item.discountPercent > 0) {
        lineDiscount = roundMoney((lineGross * Math.min(100, item.discountPercent)) / 100);
      }

      const lineNetBeforeTax = subtractMoney(lineGross, lineDiscount);
      const effectiveLineTaxRate = product.taxExempt
        ? 0
        : typeof product.taxRateOverride === 'number'
          ? normalizeTaxRate(product.taxRateOverride, settings.defaultCurrency)
          : taxRate;

      const lineTax = calculateTaxBreakdown(lineNetBeforeTax, effectiveLineTaxRate, settings.taxInclusive);

      grossSubtotal = sumMoney([grossSubtotal, lineGross]);
      itemDiscountsTotal = sumMoney([itemDiscountsTotal, lineDiscount]);

      lines.push({
        productId: product.id,
        variantId: resolved.variant?.id || item.variantId || null,
        nameSnapshot: product.name,
        nameArSnapshot: product.nameAr || null,
        skuSnapshot: resolved.variant?.sku || product.sku,
        barcodeSnapshot: resolved.variant?.barcode || product.barcode || null,
        unitOfMeasure: resolved.unitOfMeasure,
        conversionFactor: resolved.conversionFactor,
        baseUnitQuantity: resolved.baseUnitQuantity,
        quantity: item.quantity,
        catalogUnitPrice: resolved.catalogUnitPrice,
        unitPrice,
        priceOverridden,
        costPriceSnapshot: resolved.costPrice,
        lineGross,
        discountAmount: lineDiscount,
        taxRateApplied: effectiveLineTaxRate,
        taxAmount: lineTax.taxAmount,
        total: lineTax.grossAmount,
        availableQty: resolved.availableQty,
        stockSufficient: settings.allowNegativeStock || resolved.availableQty >= resolved.baseUnitQuantity,
        note: item.note || null,
      });
    }

    const subtotalAfterItemDiscounts = subtractMoney(grossSubtotal, itemDiscountsTotal);

    let cartDiscountAmount = 0;
    if (typeof dto.cartDiscountAmount === 'number' && dto.cartDiscountAmount > 0) {
      cartDiscountAmount = Math.min(subtotalAfterItemDiscounts, roundMoney(dto.cartDiscountAmount));
    } else if (typeof dto.cartDiscountPercent === 'number' && dto.cartDiscountPercent > 0) {
      cartDiscountAmount = roundMoney(
        (subtotalAfterItemDiscounts * Math.min(100, dto.cartDiscountPercent)) / 100,
      );
    }

    let promoDiscountAmount = 0;
    let appliedPromo: { promoCodeId: string; code: string } | null = null;
    if (dto.promoCode) {
      const promo = await this.discounts.validateCode(storeId, dto.promoCode, subtotalAfterItemDiscounts);
      promoDiscountAmount = roundMoney(promo.discountAmount);
      appliedPromo = { promoCodeId: promo.promoCodeId, code: promo.code };
    }

    let loyaltyDiscountAmount = 0;
    if (dto.redeemLoyaltyPoints && dto.redeemLoyaltyPoints > 0 && settings.loyaltyEnabled && dto.customerId) {
      const cust = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, dto.customerId);
      if (cust && cust.storeId === storeId && Number(cust.loyaltyPoints || 0) >= dto.redeemLoyaltyPoints) {
        loyaltyDiscountAmount = roundMoney(dto.redeemLoyaltyPoints * Number(settings.loyaltyPointValue || 1));
      }
    }

    const manualDiscountTotal = sumMoney([itemDiscountsTotal, cartDiscountAmount]);
    const manualDiscountPercent =
      grossSubtotal > 0 ? Math.round((manualDiscountTotal / grossSubtotal) * 10000) / 100 : 0;

    const requiresApprovalForDiscount =
      manualDiscountTotal > 0 &&
      !actor.isManagerOrAbove &&
      (!settings.allowCashierDiscounts || manualDiscountPercent > Number(settings.maxCashierDiscountPercent || 0));

    const totalDiscounts = Math.min(
      grossSubtotal,
      sumMoney([itemDiscountsTotal, cartDiscountAmount, promoDiscountAmount, loyaltyDiscountAmount]),
    );
    const taxableBase = Math.max(0, subtractMoney(grossSubtotal, totalDiscounts));

    // Prorate tax across lines after cart/promo/loyalty discounts
    const orderTax = calculateTaxBreakdown(taxableBase, taxRate, settings.taxInclusive);
    const serviceCharge = roundMoney(Number(dto.serviceCharge || 0));
    const deliveryCharge = roundMoney(Number(dto.deliveryCharge || 0));
    const preRoundTotal = sumMoney([orderTax.grossAmount, serviceCharge, deliveryCharge]);
    const { roundedTotal, roundingAdjustment } = applyCashRounding(preRoundTotal, settings.cashRounding);

    return {
      currency: settings.defaultCurrency,
      taxInclusive: settings.taxInclusive,
      taxRateApplied: taxRate,
      subtotal: grossSubtotal,
      itemDiscountsTotal,
      cartDiscountAmount,
      promoDiscountAmount,
      loyaltyDiscountAmount,
      discountAmount: totalDiscounts,
      taxableAmount: orderTax.netAmount,
      taxAmount: orderTax.taxAmount,
      serviceCharge,
      deliveryCharge,
      roundingAdjustment,
      totalAmount: roundedTotal,
      appliedPromo,
      requiresManagerApproval: requiresApprovalForOverride || requiresApprovalForDiscount,
      approvalReasons: [
        ...(requiresApprovalForOverride ? ['PRICE_OVERRIDE'] : []),
        ...(requiresApprovalForDiscount ? ['DISCOUNT_LIMIT_EXCEEDED'] : []),
      ],
      items: lines,
    };
  }

  /**
   * Executes an idempotent, server-authoritative, atomic POS checkout.
   */
  async checkout(
    storeId: string,
    dto: PosCheckoutDto,
    actor: PosActorContext,
    headerIdempotencyKey?: string,
  ) {
    const idempotencyKey = (headerIdempotencyKey || dto.idempotencyKey || '').trim() || null;
    const idemDocId = idempotencyKey ? `${storeId}_checkout_${idempotencyKey}` : null;

    if (idemDocId) {
      const existingIdem = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_IDEMPOTENCY, idemDocId);
      if (existingIdem?.responseSnapshot) {
        return { ...existingIdem.responseSnapshot, idempotentReplay: true };
      }
    }

    const [store, settings, terminal] = await Promise.all([
      this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId),
      this.settingsService.getSettings(storeId),
      this.terminalService.getTerminalOrThrow(storeId, dto.terminalId),
    ]);

    if (!store || store.deletedAt) throw new NotFoundException('Store not found');
    if (!settings.enabled) throw new ForbiddenException('POS is disabled for this store');
    if (String(terminal.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
      throw new BadRequestException(`POS terminal "${terminal.name}" is not ACTIVE`);
    }

    assertTerminalScope(actor, terminal);
    const branchId = dto.branchId || terminal.branchId || null;
    assertBranchScope(actor, branchId);

    // Validate open shift if required
    let activeShift: any = null;
    if (dto.shiftId) {
      activeShift = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.SHIFTS, dto.shiftId);
      if (!activeShift || activeShift.storeId !== storeId) {
        throw new NotFoundException('Specified shift not found');
      }
      if (String(activeShift.status || '').toUpperCase() !== 'OPEN') {
        throw new BadRequestException('Cannot process checkout against a CLOSED shift');
      }
      if (activeShift.terminalId !== terminal.id) {
        throw new BadRequestException('Shift does not belong to the specified POS terminal');
      }
    } else if (settings.requireOpenShift) {
      const openShifts = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.SHIFTS, {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'terminalId', op: '==', value: terminal.id },
          { field: 'status', op: '==', value: 'OPEN' },
        ],
        limit: 1,
      });
      if (openShifts.length === 0) {
        throw new BadRequestException('An OPEN shift is required on this terminal before checkout');
      }
      activeShift = openShifts[0];
    }

    // Validate customer requirement
    let customerDoc: any = null;
    if (dto.customerId) {
      customerDoc = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, dto.customerId);
      if (!customerDoc || customerDoc.storeId !== storeId || customerDoc.deletedAt) {
        throw new NotFoundException('Selected customer not found');
      }
    } else if (settings.requireCustomer && !dto.customerName && !dto.customerPhone) {
      throw new BadRequestException('Customer selection is required by store POS policy');
    }

    // Compute authoritative preview & check approvals
    const preview = await this.previewCart(storeId, dto, actor);

    // Validate split payments policy
    if (dto.payments.length > 1 && !settings.allowSplitPayments) {
      throw new ForbiddenException('Split payments are disabled in store POS settings');
    }

    // Check payment methods & credit/approval rules
    let requiresApprovalForCredit = false;
    let allocatedTotal = 0;
    let cashTenderedTotal = 0;
    let cashAllocatedTotal = 0;
    let deferredCreditTotal = 0;
    let storeCreditTotal = 0;

    for (const p of dto.payments) {
      this.assertPaymentMethodAllowed(p.method, settings);
      allocatedTotal = sumMoney([allocatedTotal, p.amount]);

      if (p.method === 'CASH') {
        cashAllocatedTotal = sumMoney([cashAllocatedTotal, p.amount]);
        const tendered = typeof p.amountTendered === 'number' ? roundMoney(p.amountTendered) : roundMoney(p.amount);
        if (tendered < roundMoney(p.amount)) {
          throw new BadRequestException(
            `Cash tendered (${tendered}) is less than allocated cash amount (${p.amount})`,
          );
        }
        cashTenderedTotal = sumMoney([cashTenderedTotal, tendered]);
      } else if (p.method === 'DEFERRED_CREDIT') {
        if (!settings.allowCustomerCredit) {
          throw new ForbiddenException('Deferred customer credit is disabled for this store');
        }
        if (!customerDoc) {
          throw new BadRequestException('A registered CRM customer is required for deferred credit sales');
        }
        if (!customerDoc.creditEnabled) {
          throw new ForbiddenException('Deferred credit is not enabled for this customer');
        }
        deferredCreditTotal = sumMoney([deferredCreditTotal, p.amount]);
        const projected = sumMoney([Number(customerDoc.outstandingBalance || 0), deferredCreditTotal]);
        if (projected > Number(customerDoc.creditLimit || 0)) {
          throw new BadRequestException(
            `Credit limit exceeded (limit: ${customerDoc.creditLimit}, projected balance: ${projected})`,
          );
        }
        if (!actor.isManagerOrAbove) {
          requiresApprovalForCredit = true;
        }
      } else if (p.method === 'STORE_CREDIT') {
        if (!customerDoc) {
          throw new BadRequestException('A registered CRM customer is required to use store credit');
        }
        storeCreditTotal = sumMoney([storeCreditTotal, p.amount]);
        if (storeCreditTotal > Number(customerDoc.storeCreditBalance || 0)) {
          throw new BadRequestException('Insufficient customer store credit balance');
        }
      }
    }

    if (Math.abs(subtractMoney(allocatedTotal, preview.totalAmount)) > 0.01) {
      throw new BadRequestException(
        `Total payment allocations (${allocatedTotal}) must equal order total (${preview.totalAmount})`,
      );
    }

    // Verify Manager PIN if required
    let approvalRecord: { approverId: string; approverName: string; auditLogId: string } | null = null;
    if (preview.requiresManagerApproval || requiresApprovalForCredit) {
      const reasons = [
        ...preview.approvalReasons,
        ...(requiresApprovalForCredit ? ['DEFERRED_CREDIT'] : []),
      ].join(',');
      const appr = await this.approval.verifyManagerApproval({
        storeId,
        actor,
        managerPin: dto.managerPin,
        action: reasons || 'POS_OVERRIDE',
        entityType: 'Transaction',
        entityId: idempotencyKey || 'pending_checkout',
        reason: dto.discountReason || reasons,
        branchId,
        terminalId: terminal.id,
      });
      approvalRecord = {
        approverId: appr.approverId,
        approverName: appr.approverName,
        auditLogId: appr.auditLogId,
      };
    }

    // Execute atomic Firestore transaction
    const now = new Date().toISOString();
    const todayKey = now.slice(0, 10);

    const result = await this.firestore.runTransaction(async (tx) => {
      // 1. Idempotency check inside transaction
      if (idemDocId) {
        const idemRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_IDEMPOTENCY).doc(idemDocId);
        const idemSnap = await tx.get(idemRef);
        if (idemSnap.exists && idemSnap.data()?.responseSnapshot) {
          return { ...idemSnap.data()!.responseSnapshot, idempotentReplay: true };
        }
      }

      // 2. Read all unique products atomically
      const uniqueProdIds = Array.from(new Set(preview.items.map((i) => i.productId)));
      const prodState = new Map<
        string,
        { ref: admin.firestore.DocumentReference; data: any; remainingQty: number; branchRemainingQty?: number }
      >();

      for (const prodId of uniqueProdIds) {
        const ref = this.firestore.collection(FIRESTORE_COLLECTIONS.PRODUCTS).doc(prodId);
        const snap = await tx.get(ref);
        const data = snap.data();
        if (!data || data.deletedAt || data.isActive === false) {
          throw new BadRequestException(`Product "${prodId}" is no longer available`);
        }
        const bStock =
          branchId && data.branchStock && typeof data.branchStock === 'object' && branchId in data.branchStock
            ? Number(data.branchStock[branchId] || 0)
            : undefined;
        prodState.set(prodId, {
          ref,
          data,
          remainingQty: Number(data.stockQty || 0),
          branchRemainingQty: bStock,
        });
      }

      // 3. Atomic promo re-verification
      let promoRefToIncrement: admin.firestore.DocumentReference | null = null;
      if (preview.appliedPromo?.promoCodeId) {
        const promoRef = this.firestore
          .collection(FIRESTORE_COLLECTIONS.PROMO_CODES)
          .doc(preview.appliedPromo.promoCodeId);
        const promoSnap = await tx.get(promoRef);
        const promoDoc = promoSnap.data();
        const promoActive =
          promoDoc && (promoDoc.status === 'ACTIVE' || (promoDoc.status === undefined && promoDoc.isActive === true));
        if (!promoActive) throw new BadRequestException('Promo code is no longer active');
        const expiry = promoDoc.endsAt || promoDoc.expiresAt;
        if (expiry && new Date(expiry).getTime() < Date.now()) {
          throw new BadRequestException('Promo code has expired');
        }
        if (
          typeof promoDoc.usageLimit === 'number' &&
          promoDoc.usageLimit > 0 &&
          Number(promoDoc.usedCount || 0) >= promoDoc.usageLimit
        ) {
          throw new BadRequestException('Promo code usage limit has been reached');
        }
        promoRefToIncrement = promoRef;
      }

      // 4. Read terminal & customer inside transaction
      const termRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_TERMINALS).doc(terminal.id);
      const termSnap = await tx.get(termRef);
      const termData = termSnap.data() || terminal;

      let customerRef: admin.firestore.DocumentReference | null = null;
      let txCustomerData: any = null;
      if (customerDoc) {
        customerRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_CUSTOMERS).doc(customerDoc.id);
        const cSnap = await tx.get(customerRef);
        txCustomerData = cSnap.data();
      }

      // 5. Validate stock & accumulate decrements
      const movementLogs: Array<{
        productId: string;
        variantId: string | null;
        qtyDelta: number;
        unitOfMeasure: string;
        qtyBefore: number;
        qtyAfter: number;
      }> = [];

      let totalCogs = 0;
      let hasAllCosts = true;

      for (const line of preview.items) {
        const entry = prodState.get(line.productId)!;
        const effectiveAvail =
          settings.enforceBranchInventory && entry.branchRemainingQty !== undefined
            ? entry.branchRemainingQty
            : entry.remainingQty;

        if (!settings.allowNegativeStock && effectiveAvail < line.baseUnitQuantity) {
          throw new ConflictException(
            `Insufficient stock for "${line.nameSnapshot}" (available: ${effectiveAvail}, requested: ${line.baseUnitQuantity})`,
          );
        }

        const qtyBefore = entry.remainingQty;
        entry.remainingQty = Math.round((entry.remainingQty - line.baseUnitQuantity) * 1000) / 1000;
        if (entry.branchRemainingQty !== undefined) {
          entry.branchRemainingQty = Math.round((entry.branchRemainingQty - line.baseUnitQuantity) * 1000) / 1000;
        }

        movementLogs.push({
          productId: line.productId,
          variantId: line.variantId,
          qtyDelta: -line.baseUnitQuantity,
          unitOfMeasure: line.unitOfMeasure,
          qtyBefore,
          qtyAfter: entry.remainingQty,
        });

        if (typeof line.costPriceSnapshot === 'number') {
          totalCogs = sumMoney([totalCogs, multiplyMoney(line.costPriceSnapshot, line.quantity)]);
        } else {
          hasAllCosts = false;
        }
      }

      // 6. Determine payment & order status (never falsely mark Kashier/online payments CAPTURED)
      const orderRef = this.firestore.collection(FIRESTORE_COLLECTIONS.TRANSACTIONS).doc();
      const seqSuffix = `${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;
      const orderNumber = `POS-${seqSuffix}`;
      const receiptNumber = `RCP-${todayKey.replace(/-/g, '')}-${seqSuffix}`;

      let hasPendingGateway = false;
      let hasDeferred = false;
      const kashierSessions: Array<{ paymentId: string; checkoutUrl: string; amount: number; method: string }> = [];
      const builtAllocations: any[] = [];
      const paymentDocsToCreate: any[] = [];

      for (const p of dto.payments) {
        const payRef = this.firestore.collection(FIRESTORE_COLLECTIONS.PAYMENTS).doc();
        let status: PaymentStatus = PaymentStatus.CAPTURED;
        let verificationStatus = 'CASH_COLLECTED';
        let checkoutUrl: string | null = null;
        let kashierMeta: Record<string, unknown> = {};

        if (p.method === 'CASH') {
          status = PaymentStatus.CAPTURED;
          verificationStatus = 'CASH_COLLECTED';
        } else if (p.method === 'KASHIER_CARD' || p.method === 'KASHIER_WALLET') {
          status = PaymentStatus.PENDING;
          verificationStatus = 'AWAITING_GATEWAY';
          hasPendingGateway = true;
          const session = this.kashier.createCheckoutSession({
            orderId: orderNumber,
            amount: roundMoney(p.amount),
            currency: settings.defaultCurrency,
            redirectUrl: p.redirectUrl,
            display: dto.locale || settings.defaultLanguage,
          });
          checkoutUrl = session.checkoutUrl;
          kashierMeta = {
            kashierMerchantId: session.merchantId,
            orderHash: session.hash,
            mode: session.mode,
          };
          kashierSessions.push({
            paymentId: payRef.id,
            checkoutUrl: session.checkoutUrl,
            amount: roundMoney(p.amount),
            method: p.method,
          });
        } else if (p.method === 'DEFERRED_CREDIT') {
          status = PaymentStatus.PENDING;
          verificationStatus = 'CREDIT_AUTHORIZED';
          hasDeferred = true;
        } else if (p.method === 'STORE_CREDIT' || p.method === 'LOYALTY') {
          status = PaymentStatus.CAPTURED;
          verificationStatus = 'LEDGER_VERIFIED';
        } else {
          // CARD_TERMINAL, INSTAPAY, BANK_TRANSFER, WALLET_MANUAL
          status = p.reference ? PaymentStatus.CAPTURED : PaymentStatus.PENDING;
          verificationStatus = p.reference ? 'MANUAL_RECORDED' : 'PENDING_VERIFICATION';
        }

        const alloc = {
          paymentId: payRef.id,
          method: p.method,
          amount: roundMoney(p.amount),
          amountTendered: p.method === 'CASH' ? roundMoney(p.amountTendered ?? p.amount) : roundMoney(p.amount),
          reference: p.reference?.trim() || null,
          dueDate: p.dueDate || null,
          status,
          verificationStatus,
          checkoutUrl,
        };
        builtAllocations.push(alloc);

        paymentDocsToCreate.push({
          ref: payRef,
          doc: {
            id: payRef.id,
            storeId,
            branchId,
            terminalId: terminal.id,
            shiftId: activeShift?.id || null,
            orderId: orderRef.id,
            orderNumber,
            idempotencyKey: idempotencyKey ? `${idempotencyKey}_${payRef.id}` : null,
            provider: p.method.startsWith('KASHIER') ? 'KASHIER' : p.method,
            status,
            verificationStatus,
            amount: roundMoney(p.amount),
            currency: settings.defaultCurrency,
            reference: p.reference?.trim() || null,
            checkoutUrl,
            ...kashierMeta,
            createdAt: now,
            updatedAt: now,
          },
        });
      }

      const orderStatus = hasPendingGateway
        ? OrderStatus.PENDING
        : hasDeferred
          ? OrderStatus.PARTIALLY_PAID
          : OrderStatus.COMPLETED;

      const orderPaymentStatus = hasPendingGateway
        ? PaymentStatus.PENDING
        : hasDeferred
          ? PaymentStatus.PARTIALLY_PAID
          : PaymentStatus.CAPTURED;

      const changeDue = Math.max(0, subtractMoney(cashTenderedTotal, cashAllocatedTotal));
      const primaryMethod =
        builtAllocations.length === 1 ? builtAllocations[0].method : 'SPLIT';

      const commissionEarned = roundMoney((preview.totalAmount * Number(store.commissionRate || 0)) / 100);

      const orderDoc = {
        id: orderRef.id,
        orderNumber,
        receiptNumber,
        storeId,
        branchId,
        terminalId: terminal.id,
        terminalName: terminal.name,
        shiftId: activeShift?.id || null,
        cashierId: actor.actorId,
        cashierName: actor.actorName,
        channel: 'POS',
        status: orderStatus,
        paymentMethod: primaryMethod,
        paymentStatus: orderPaymentStatus,
        paymentAllocations: builtAllocations,
        currency: settings.defaultCurrency,
        taxInclusive: settings.taxInclusive,
        taxRateApplied: preview.taxRateApplied,
        subtotal: preview.subtotal,
        itemDiscountsTotal: preview.itemDiscountsTotal,
        cartDiscountAmount: preview.cartDiscountAmount,
        promoDiscountAmount: preview.promoDiscountAmount,
        loyaltyDiscountAmount: preview.loyaltyDiscountAmount,
        discountAmount: preview.discountAmount,
        taxableAmount: preview.taxableAmount,
        taxAmount: preview.taxAmount,
        serviceCharge: preview.serviceCharge,
        deliveryCharge: preview.deliveryCharge,
        roundingAdjustment: preview.roundingAdjustment,
        totalAmount: preview.totalAmount,
        amountTendered: cashTenderedTotal || preview.totalAmount,
        changeDue,
        commissionEarned,
        costOfGoodsSold: hasAllCosts ? totalCogs : null,
        costDataComplete: hasAllCosts,
        returnedAmount: 0,
        returnedItems: [],
        customerId: customerDoc?.id || null,
        customerName: customerDoc?.name || dto.customerName?.trim() || 'Walk-in Guest',
        customerPhone: customerDoc?.phone || normalizePhoneNumber(dto.customerPhone) || null,
        customerEmail: customerDoc?.email || dto.customerEmail?.trim() || null,
        shippingAddress: `In-Store POS · ${terminal.branchName || 'Main'} · ${terminal.name}`,
        notes: dto.notes?.trim() || null,
        discountReason: dto.discountReason?.trim() || null,
        approvalId: approvalRecord?.auditLogId || null,
        approvedBy: approvalRecord?.approverId || null,
        approvedByName: approvalRecord?.approverName || null,
        idempotencyKey,
        offlineClientId: dto.offlineClientId || null,
        offlineCreatedAt: dto.offlineCreatedAt || null,
        receiptReprintCount: 0,
        etaMetadata: {
          taxRegistrationNumber: settings.taxRegistrationNumber || null,
          invoiceType: 'B2C',
          submissionStatus: settings.taxRegistrationNumber ? 'PENDING' : 'NOT_CONFIGURED',
          receiptUuid: orderRef.id,
        },
        items: preview.items,
        createdAt: now,
        updatedAt: now,
      };

      // 7. Atomic writes
      for (const entry of prodState.values()) {
        const updatePayload: Record<string, unknown> = {
          stockQty: entry.remainingQty,
          updatedAt: now,
        };
        if (branchId && entry.branchRemainingQty !== undefined) {
          updatePayload[`branchStock.${branchId}`] = entry.branchRemainingQty;
        }
        tx.update(entry.ref, updatePayload);
      }

      for (const mov of movementLogs) {
        this.inventoryService.recordMovementInTx(tx, {
          storeId,
          branchId,
          productId: mov.productId,
          variantId: mov.variantId,
          type: 'POS_SALE',
          quantityDelta: mov.qtyDelta,
          unitOfMeasure: mov.unitOfMeasure,
          qtyBefore: mov.qtyBefore,
          qtyAfter: mov.qtyAfter,
          referenceId: orderRef.id,
          referenceType: 'Transaction',
          employeeId: actor.actorId,
          reason: `POS Sale ${orderNumber}`,
          createdAt: now,
        });
      }

      tx.set(orderRef, orderDoc);

      for (const p of paymentDocsToCreate) {
        tx.set(p.ref, p.doc);
      }

      // Update Store 30d counters (only once per transaction — no double counting)
      const storeRef = this.firestore.collection(FIRESTORE_COLLECTIONS.STORES).doc(storeId);
      tx.update(storeRef, {
        orders30d: admin.firestore.FieldValue.increment(1),
        gmv30d: admin.firestore.FieldValue.increment(preview.totalAmount),
        updatedAt: now,
      });

      // Update Terminal daily counters with automatic daily rollover
      const isSameDay = termData.todayDate === todayKey;
      tx.update(termRef, {
        todayDate: todayKey,
        todayOrders: isSameDay ? Number(termData.todayOrders || 0) + 1 : 1,
        todaySales: isSameDay
          ? sumMoney([Number(termData.todaySales || 0), preview.totalAmount])
          : preview.totalAmount,
        lastActiveAt: now,
        updatedAt: now,
      });

      if (promoRefToIncrement) {
        tx.update(promoRefToIncrement, { usedCount: admin.firestore.FieldValue.increment(1) });
      }

      // Update customer stats, loyalty points, store credit, and deferred credit ledger
      if (customerRef && txCustomerData) {
        const earnedPoints = settings.loyaltyEnabled
          ? Math.floor(preview.totalAmount * Number(settings.loyaltyPointsPerCurrency || 0))
          : 0;
        const redeemedPoints = Math.min(
          Number(txCustomerData.loyaltyPoints || 0),
          Number(dto.redeemLoyaltyPoints || 0),
        );
        const nextPoints = Math.max(0, Number(txCustomerData.loyaltyPoints || 0) - redeemedPoints + earnedPoints);
        const nextStoreCredit = Math.max(
          0,
          subtractMoney(Number(txCustomerData.storeCreditBalance || 0), storeCreditTotal),
        );
        const nextOutstanding = sumMoney([Number(txCustomerData.outstandingBalance || 0), deferredCreditTotal]);

        tx.update(customerRef, {
          ordersCount: Number(txCustomerData.ordersCount || 0) + 1,
          totalSpent: sumMoney([Number(txCustomerData.totalSpent || 0), preview.totalAmount]),
          loyaltyPoints: nextPoints,
          storeCreditBalance: nextStoreCredit,
          outstandingBalance: nextOutstanding,
          lastPurchaseAt: now,
          updatedAt: now,
        });

        if (earnedPoints > 0 || redeemedPoints > 0) {
          const loyRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_LOYALTY_LEDGER).doc();
          tx.set(loyRef, {
            id: loyRef.id,
            storeId,
            customerId: customerDoc.id,
            transactionId: orderRef.id,
            earnedPoints,
            redeemedPoints,
            balanceAfter: nextPoints,
            createdAt: now,
          });
        }

        if (deferredCreditTotal > 0) {
          const credRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_CREDIT_LEDGER).doc();
          tx.set(credRef, {
            id: credRef.id,
            storeId,
            customerId: customerDoc.id,
            transactionId: orderRef.id,
            orderNumber,
            type: 'DEFERRED_SALE',
            amount: deferredCreditTotal,
            balanceBefore: Number(txCustomerData.outstandingBalance || 0),
            balanceAfter: nextOutstanding,
            employeeId: actor.actorId,
            approvedBy: approvalRecord?.approverId || null,
            createdAt: now,
          });
        }
      }

      const responsePayload = {
        transaction: orderDoc,
        kashierSessions,
      };

      if (idemDocId) {
        const idemRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_IDEMPOTENCY).doc(idemDocId);
        tx.set(idemRef, {
          id: idemDocId,
          storeId,
          operation: 'checkout',
          idempotencyKey,
          responseSnapshot: responsePayload,
          createdAt: now,
        });
      }

      return responsePayload;
    });

    await this.inventoryService.invalidateStorefrontCache();
    return result;
  }

  private assertPaymentMethodAllowed(method: PosPaymentMethod, settings: PosSettingsConfig) {
    const t = settings.tenders;
    if (method === 'CASH' && !t.cash) throw new ForbiddenException('Cash payments are disabled');
    if (method === 'CARD_TERMINAL' && !t.card) throw new ForbiddenException('Card terminal payments are disabled');
    if ((method === 'KASHIER_CARD' || method === 'KASHIER_WALLET') && !t.kashier) {
      throw new ForbiddenException('Kashier payments are disabled');
    }
    if (method === 'WALLET_MANUAL' && !t.wallet) throw new ForbiddenException('Wallet payments are disabled');
    if (method === 'INSTAPAY' && !t.instapay) throw new ForbiddenException('InstaPay payments are disabled');
    if (method === 'BANK_TRANSFER' && !t.bankTransfer) throw new ForbiddenException('Bank transfer is disabled');
    if (method === 'STORE_CREDIT' && !t.storeCredit) throw new ForbiddenException('Store credit is disabled');
    if (method === 'DEFERRED_CREDIT' && !t.deferredCredit) {
      throw new ForbiddenException('Deferred customer credit is disabled');
    }
  }

  // ==================== HELD / SUSPENDED CARTS ====================

  async listHeldCarts(storeId: string, terminalId?: string) {
    const list = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_HELD_CARTS, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'status', op: '==', value: 'HELD' },
      ],
      limit: 100,
    });
    const filtered = terminalId ? list.filter((h) => !h.terminalId || h.terminalId === terminalId) : list;
    return filtered.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async holdCart(storeId: string, dto: HoldPosCartDto, actor: PosActorContext) {
    const settings = await this.settingsService.getSettings(storeId);
    if (!settings.allowSuspendedSales) {
      throw new ForbiddenException('Suspended/held sales are disabled for this store');
    }
    const now = new Date().toISOString();
    return this.firestore.create(FIRESTORE_COLLECTIONS.POS_HELD_CARTS, {
      storeId,
      branchId: dto.branchId || null,
      terminalId: dto.terminalId || null,
      cashierId: actor.actorId,
      cashierName: actor.actorName,
      label: dto.label?.trim() || `Cart #${Date.now().toString().slice(-4)}`,
      customerId: dto.customerId || null,
      customerName: dto.customerName || null,
      customerPhone: dto.customerPhone || null,
      promoCode: dto.promoCode || null,
      cartDiscountAmount: dto.cartDiscountAmount ?? 0,
      cartDiscountPercent: dto.cartDiscountPercent ?? 0,
      notes: dto.notes || null,
      items: dto.items,
      status: 'HELD',
      createdAt: now,
      updatedAt: now,
    });
  }

  async resumeHeldCart(storeId: string, heldId: string) {
    const held = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_HELD_CARTS, heldId);
    if (!held || held.storeId !== storeId) throw new NotFoundException('Held cart not found');
    await this.firestore.update(FIRESTORE_COLLECTIONS.POS_HELD_CARTS, held.id, {
      status: 'RESUMED',
      resumedAt: new Date().toISOString(),
    });
    return held;
  }

  async discardHeldCart(storeId: string, heldId: string) {
    const held = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.POS_HELD_CARTS, heldId);
    if (!held || held.storeId !== storeId) throw new NotFoundException('Held cart not found');
    await this.firestore.update(FIRESTORE_COLLECTIONS.POS_HELD_CARTS, held.id, {
      status: 'DISCARDED',
      updatedAt: new Date().toISOString(),
    });
    return { discarded: true, id: held.id };
  }

  // ==================== OFFLINE BATCH SYNC ====================

  async syncOfflineBatch(storeId: string, dto: OfflineSyncBatchDto, actor: PosActorContext) {
    const settings = await this.settingsService.getSettings(storeId);
    if (!settings.allowOfflineCashCheckout) {
      throw new ForbiddenException('Offline checkout synchronization is disabled for this store');
    }

    const synced: any[] = [];
    const conflicts: any[] = [];

    for (const txDto of dto.transactions) {
      const clientKey = txDto.idempotencyKey || txDto.offlineClientId;
      if (!clientKey) {
        conflicts.push({
          offlineClientId: null,
          reason: 'Missing idempotencyKey / offlineClientId',
        });
        continue;
      }

      // Enforce cash-only safety rule for offline queued transactions
      const nonCash = txDto.payments.find((p) => p.method !== 'CASH');
      if (nonCash) {
        conflicts.push({
          offlineClientId: clientKey,
          reason: `Offline sync only permits CASH payments (found ${nonCash.method})`,
        });
        continue;
      }

      const cashSum = sumMoney(txDto.payments.map((p) => p.amount));
      if (settings.maxOfflineOrderTotal > 0 && cashSum > settings.maxOfflineOrderTotal) {
        conflicts.push({
          offlineClientId: clientKey,
          reason: `Offline transaction total (${cashSum}) exceeds store offline limit (${settings.maxOfflineOrderTotal})`,
        });
        continue;
      }

      try {
        const res = await this.checkout(
          storeId,
          {
            ...txDto,
            terminalId: txDto.terminalId || dto.terminalId,
            shiftId: txDto.shiftId || dto.shiftId,
            idempotencyKey: clientKey,
            offlineClientId: clientKey,
          },
          actor,
          clientKey,
        );
        synced.push({
          offlineClientId: clientKey,
          transactionId: res.transaction.id,
          orderNumber: res.transaction.orderNumber,
          idempotentReplay: Boolean(res.idempotentReplay),
        });
      } catch (err: any) {
        conflicts.push({
          offlineClientId: clientKey,
          reason: err?.message || 'Synchronization conflict',
        });
      }
    }

    await this.approval.logAudit({
      storeId,
      terminalId: dto.terminalId,
      actor,
      action: 'POS_OFFLINE_SYNC',
      entityType: 'PosTerminal',
      entityId: dto.terminalId,
      newValues: { syncedCount: synced.length, conflictCount: conflicts.length },
    });

    return { synced, conflicts };
  }

  // ==================== RECEIPT & REPRINT ====================

  async getReceipt(storeId: string, transactionId: string, incrementReprint = false, actor?: PosActorContext) {
    const order =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, transactionId)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, 'orderNumber', transactionId)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, 'receiptNumber', transactionId));
    if (!order || order.storeId !== storeId) {
      throw new NotFoundException('POS transaction not found');
    }

    const [store, settings, studioPosConfig] = await Promise.all([
      this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId),
      this.settingsService.getSettings(storeId),
      this.firestore
        .getById<any>(FIRESTORE_COLLECTIONS.STUDIO_POS_CONFIGS, `pos_cfg_${storeId}`)
        .catch(() => null),
    ]);

    let reprintCount = Number(order.receiptReprintCount || 0);
    if (incrementReprint) {
      reprintCount += 1;
      await this.firestore.update(FIRESTORE_COLLECTIONS.TRANSACTIONS, order.id, {
        receiptReprintCount: reprintCount,
        lastReprintedAt: new Date().toISOString(),
      });
      if (actor) {
        await this.approval.logAudit({
          storeId,
          branchId: order.branchId,
          terminalId: order.terminalId,
          actor,
          action: 'POS_RECEIPT_REPRINTED',
          entityType: 'Transaction',
          entityId: order.id,
          newValues: { reprintCount },
        });
      }
    }

    return {
      transaction: { ...order, receiptReprintCount: reprintCount },
      store: {
        id: store?.id,
        name: store?.name || 'Matager Store',
        nameAr: store?.nameAr || store?.name || 'متجر متاجر',
        logoUrl: store?.logoUrl || null,
        phone: store?.phone || null,
        address: store?.address || null,
        city: store?.city || null,
        currency: settings.defaultCurrency,
        taxRegistrationNumber: settings.taxRegistrationNumber || null,
      },
      receiptSettings: {
        paperWidth: studioPosConfig?.receipt?.paperWidth || settings.receiptPaperWidth,
        showLogo: studioPosConfig?.receipt?.showLogo !== false,
        showStoreAddress: studioPosConfig?.receipt?.showStoreAddress !== false,
        showCashierName: studioPosConfig?.receipt?.showCashierName !== false,
        showTerminalCode: studioPosConfig?.receipt?.showTerminalCode !== false,
        showBarcode: studioPosConfig?.receipt?.showBarcode !== false,
        showTaxOnReceipt:
          studioPosConfig?.receipt?.showTaxBreakdown !== undefined
            ? Boolean(studioPosConfig.receipt.showTaxBreakdown)
            : settings.showTaxOnReceipt,
        showQrOnReceipt:
          studioPosConfig?.receipt?.showQrCode !== undefined
            ? Boolean(studioPosConfig.receipt.showQrCode)
            : settings.showQrOnReceipt,
        header: studioPosConfig?.receipt?.headerEn ?? settings.receiptHeader,
        headerAr: studioPosConfig?.receipt?.headerAr ?? settings.receiptHeaderAr,
        footer: studioPosConfig?.receipt?.footerEn ?? settings.receiptFooter,
        footerAr: studioPosConfig?.receipt?.footerAr ?? settings.receiptFooterAr,
        returnPolicy: studioPosConfig?.receipt?.legalNoticeEn ?? settings.returnPolicy,
        returnPolicyAr: studioPosConfig?.receipt?.legalNoticeAr ?? settings.returnPolicyAr,
      },
    };
  }
}
