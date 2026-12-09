import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import {
  AccountStatus,
  FIRESTORE_COLLECTIONS,
  PaymentStatus,
  UserRole,
} from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import {
  MarketplaceNotificationType,
  QuotationStatus,
  RfqStatus,
  RfqVisibility,
  SupplierVerificationStatus,
  WholesaleDeliveryModel,
  WholesaleOrderStatus,
  WholesalePaymentMethod,
} from '../wholesalers.enums';
import {
  QuotationLineItem,
  RfqItem,
  WholesaleMessage,
  WholesaleOrder,
  WholesaleQuotation,
  WholesaleRfq,
  WholesalerProfile,
} from '../wholesalers.types';
import {
  calculateMarketplaceCommission,
  calculateWholesaleTax,
  roundMoney,
} from '../utils/wholesale-pricing.util';
import { MarketplaceConfigService } from './marketplace-config.service';
import { MarketplaceNotificationsService } from './marketplace-notifications.service';

@Injectable()
export class RfqNegotiationService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly configService: MarketplaceConfigService,
    private readonly notifications: MarketplaceNotificationsService,
  ) {}

  private async verifyStoreMember(user: AuthenticatedUser, storeId: string): Promise<{
    id: string;
    name: string;
    ownerId?: string;
  }> {
    const clean = storeId.replace(/^store_/, '').trim();
    const store =
      (await this.firestore.getById<Record<string, unknown>>(FIRESTORE_COLLECTIONS.STORES, storeId)) ||
      (await this.firestore.findOne<Record<string, unknown>>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', clean));
    if (!store || store.deletedAt) throw new NotFoundException('Buyer store not found');

    if (user.role !== UserRole.SUPER_ADMIN && store.ownerId !== user.id && store.owner_id !== user.id) {
      const emp = await this.firestore.query<Record<string, unknown>>(
        FIRESTORE_COLLECTIONS.EMPLOYEES,
        {
          filters: [
            { field: 'storeId', op: '==', value: String(store.id) },
            { field: 'userId', op: '==', value: user.id },
          ],
          limit: 1,
        },
      );
      if (emp.length === 0 || String(emp[0].status || '').toUpperCase() !== AccountStatus.ACTIVE) {
        throw new ForbiddenException('Not authorized to manage procurement for this store');
      }
    }
    return {
      id: String(store.id),
      name: String(store.name || store.id),
      ownerId: String(store.ownerId || store.owner_id || ''),
    };
  }

  private async getSupplierByUser(user: AuthenticatedUser, wholesalerId?: string): Promise<WholesalerProfile> {
    const targetId = wholesalerId || user.wholesalerId;
    if (!targetId) throw new ForbiddenException('Supplier account required');
    const supplier = await this.firestore.getById<WholesalerProfile>(
      FIRESTORE_COLLECTIONS.WHOLESALERS,
      targetId,
    );
    if (!supplier) throw new NotFoundException('Supplier profile not found');
    if (user.role !== UserRole.SUPER_ADMIN && supplier.userId !== user.id) {
      throw new ForbiddenException('Not authorized for this supplier profile');
    }
    return supplier;
  }

  async createRfq(
    user: AuthenticatedUser,
    dto: {
      storeId: string;
      title: string;
      category: string;
      items: Array<{
        productId?: string;
        productName: string;
        category?: string;
        specifications?: string;
        quantity: number;
        preferredUnit?: string;
        targetUnitPrice?: number;
      }>;
      deliveryGovernorate: string;
      deliveryCity?: string;
      requiredDeliveryDate?: string;
      additionalRequirements?: string;
      attachments?: string[];
      visibility?: RfqVisibility;
      invitedSupplierIds?: string[];
      expiresAt?: string;
      publishImmediately?: boolean;
    },
  ): Promise<WholesaleRfq> {
    const store = await this.verifyStoreMember(user, dto.storeId);
    if (!Array.isArray(dto.items) || dto.items.length === 0) {
      throw new BadRequestException('RFQ must include at least one product item');
    }

    const rfqItems: RfqItem[] = dto.items.map((item, idx) => {
      if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
        throw new BadRequestException(`Invalid quantity for item "${item.productName}"`);
      }
      return {
        id: `item_${idx + 1}`,
        productId: item.productId || null,
        productName: item.productName.trim(),
        category: item.category || dto.category,
        specifications: item.specifications?.trim() || '',
        quantity: Math.floor(item.quantity),
        preferredUnit: item.preferredUnit || 'carton',
        targetUnitPrice: item.targetUnitPrice ? roundMoney(item.targetUnitPrice) : null,
      };
    });

    const expiresAt =
      dto.expiresAt || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const status = dto.publishImmediately === false ? RfqStatus.DRAFT : RfqStatus.PUBLISHED;
    const rfqNumber = `RFQ-${Date.now().toString(36).toUpperCase()}`;

    const created = (await this.firestore.create<Omit<WholesaleRfq, 'id'>>(FIRESTORE_COLLECTIONS.WHOLESALE_RFQS, {
      rfqNumber,
      buyerUserId: user.id,
      buyerStoreId: store.id,
      buyerStoreName: store.name,
      title: dto.title.trim(),
      category: dto.category,
      items: rfqItems,
      deliveryGovernorate: dto.deliveryGovernorate,
      deliveryCity: dto.deliveryCity || '',
      requiredDeliveryDate: dto.requiredDeliveryDate || null,
      additionalRequirements: dto.additionalRequirements || null,
      attachments: dto.attachments || [],
      visibility: dto.visibility || RfqVisibility.PUBLIC,
      invitedSupplierIds: dto.invitedSupplierIds || [],
      expiresAt,
      status,
      acceptedQuotationId: null,
      convertedOrderId: null,
      quotationCount: 0,
    })) as WholesaleRfq;

    // Notify invited suppliers if specified
    if (status === RfqStatus.PUBLISHED && Array.isArray(dto.invitedSupplierIds)) {
      for (const supId of dto.invitedSupplierIds.slice(0, 10)) {
        const sup = await this.firestore.getById<WholesalerProfile>(
          FIRESTORE_COLLECTIONS.WHOLESALERS,
          supId,
        );
        if (sup?.userId) {
          await this.notifications.notify({
            recipientUserId: sup.userId,
            recipientRole: 'SUPPLIER',
            type: MarketplaceNotificationType.RFQ_PUBLISHED,
            title: `New RFQ Invitation: ${created.title}`,
            titleAr: `دعوة جديدة لطلب عرض سعر: ${created.title}`,
            body: `${store.name} requested a quotation (${created.rfqNumber}).`,
            bodyAr: `طلب ${store.name} عرض سعر (${created.rfqNumber}).`,
            href: `/wholesaler?tab=rfqs`,
            entityId: created.id,
            dedupKey: `rfq_invite:${created.id}:${sup.id}`,
          });
        }
      }
    }

    return created;
  }

  async listBuyerRfqs(user: AuthenticatedUser, storeId: string) {
    const store = await this.verifyStoreMember(user, storeId);
    const rfqs = await this.firestore.query<WholesaleRfq>(FIRESTORE_COLLECTIONS.WHOLESALE_RFQS, {
      filters: [{ field: 'buyerStoreId', op: '==', value: store.id }],
      limit: 100,
    });

    const enriched = await Promise.all(
      rfqs.map(async (rfq) => {
        const quotations = await this.firestore.query<WholesaleQuotation>(
          FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS,
          { filters: [{ field: 'rfqId', op: '==', value: rfq.id }], limit: 50 },
        );
        return { ...rfq, quotations };
      }),
    );

    return enriched.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async listSupplierEligibleRfqs(user: AuthenticatedUser, wholesalerId?: string, category?: string) {
    const supplier = await this.getSupplierByUser(user, wholesalerId);
    const allRfqs = await this.firestore.query<WholesaleRfq>(FIRESTORE_COLLECTIONS.WHOLESALE_RFQS, {
      limit: 200,
    });

    const nowMs = Date.now();
    const eligible = allRfqs.filter((rfq) => {
      if (
        rfq.status !== RfqStatus.PUBLISHED &&
        rfq.status !== RfqStatus.RECEIVING_QUOTATIONS &&
        rfq.status !== RfqStatus.UNDER_NEGOTIATION
      ) {
        return false;
      }
      if (Date.parse(rfq.expiresAt) < nowMs) return false;
      if (
        rfq.visibility === RfqVisibility.INVITED_SUPPLIERS &&
        !(rfq.invitedSupplierIds || []).includes(supplier.id)
      ) {
        return false;
      }
      if (category && rfq.category !== category) return false;
      return true;
    });

    const myQuotations = await this.firestore.query<WholesaleQuotation>(
      FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS,
      { filters: [{ field: 'wholesalerId', op: '==', value: supplier.id }], limit: 200 },
    );
    const quoteByRfq = new Map<string, WholesaleQuotation>();
    for (const q of myQuotations) quoteByRfq.set(q.rfqId, q);

    return eligible
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .map((rfq) => ({
        ...rfq,
        myQuotation: quoteByRfq.get(rfq.id) || null,
      }));
  }

  async submitOrReviseQuotation(
    user: AuthenticatedUser,
    rfqId: string,
    dto: {
      wholesalerId?: string;
      items: Array<{
        rfqItemId: string;
        productName: string;
        unitPrice: number;
        quantity: number;
        unit?: string;
        unitsPerPack?: number;
        moq?: number;
        inStock?: boolean;
      }>;
      shippingFee: number;
      leadTimeDays: number;
      deliveryModel?: WholesaleDeliveryModel;
      paymentTerms?: string;
      validUntil?: string;
      notes?: string;
    },
  ): Promise<WholesaleQuotation> {
    const supplier = await this.getSupplierByUser(user, dto.wholesalerId);
    const rfq = await this.firestore.getById<WholesaleRfq>(
      FIRESTORE_COLLECTIONS.WHOLESALE_RFQS,
      rfqId,
    );
    if (!rfq) throw new NotFoundException('RFQ not found');
    if (
      rfq.status === RfqStatus.CANCELLED ||
      rfq.status === RfqStatus.CLOSED ||
      rfq.status === RfqStatus.CONVERTED_TO_ORDER ||
      rfq.status === RfqStatus.EXPIRED
    ) {
      throw new BadRequestException(`Cannot submit quotation for RFQ in status ${rfq.status}`);
    }
    if (
      rfq.visibility === RfqVisibility.INVITED_SUPPLIERS &&
      !(rfq.invitedSupplierIds || []).includes(supplier.id)
    ) {
      throw new ForbiddenException('Your supplier account is not invited to this private RFQ');
    }

    const config = await this.configService.getConfig();
    const lines: QuotationLineItem[] = dto.items.map((item) => {
      if (item.unitPrice <= 0 || item.quantity <= 0) {
        throw new BadRequestException('Quotation unitPrice and quantity must be positive');
      }
      return {
        rfqItemId: item.rfqItemId,
        productName: item.productName,
        unitPrice: roundMoney(item.unitPrice),
        quantity: Math.floor(item.quantity),
        unit: item.unit || 'carton',
        unitsPerPack: Math.max(1, Number(item.unitsPerPack || 1)),
        moq: Math.max(1, Number(item.moq || 1)),
        lineTotal: roundMoney(item.unitPrice * Math.floor(item.quantity)),
        inStock: item.inStock !== false,
      };
    });

    const subtotal = roundMoney(lines.reduce((sum, l) => sum + l.lineTotal, 0));
    const shippingFee = roundMoney(Math.max(0, Number(dto.shippingFee || 0)));
    const { taxRate, taxAmount } = calculateWholesaleTax(subtotal, config);
    const totalAmount = roundMoney(subtotal + shippingFee + taxAmount);
    const validUntil =
      dto.validUntil || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const existingQuotes = await this.firestore.query<WholesaleQuotation>(
      FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS,
      {
        filters: [
          { field: 'rfqId', op: '==', value: rfq.id },
          { field: 'wholesalerId', op: '==', value: supplier.id },
        ],
        limit: 1,
      },
    );

    if (existingQuotes.length > 0) {
      const prev = existingQuotes[0];
      if (prev.status === QuotationStatus.ACCEPTED || prev.status === QuotationStatus.CONVERTED) {
        throw new BadRequestException('Accepted quotations cannot be silently modified');
      }
      const nextRev = (prev.revisionNumber || 1) + 1;
      const revisions = [
        ...(prev.revisions || []),
        {
          revisionNumber: nextRev,
          subtotal,
          shippingFee,
          taxAmount,
          totalAmount,
          leadTimeDays: dto.leadTimeDays,
          note: dto.notes,
          createdAt: new Date().toISOString(),
        },
      ];

      await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS, prev.id, {
        items: lines,
        subtotal,
        shippingFee,
        taxRate,
        taxAmount,
        totalAmount,
        leadTimeDays: dto.leadTimeDays,
        deliveryModel: dto.deliveryModel || prev.deliveryModel,
        paymentTerms: dto.paymentTerms || prev.paymentTerms,
        validUntil,
        notes: dto.notes || null,
        status: QuotationStatus.REVISED,
        revisionNumber: nextRev,
        revisions,
      });

      await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_RFQS, rfq.id, {
        status: RfqStatus.UNDER_NEGOTIATION,
      });

      await this.notifications.notify({
        recipientUserId: rfq.buyerUserId,
        recipientRole: 'BUYER',
        type: MarketplaceNotificationType.QUOTATION_REVISED,
        title: `Revised Quotation from ${supplier.name}`,
        titleAr: `عرض سعر معدل من ${supplier.nameAr || supplier.name}`,
        body: `Revision #${nextRev} submitted for ${rfq.rfqNumber} — Total: ${totalAmount} EGP`,
        bodyAr: `تم إرسال تعديل رقم ${nextRev} لطلب ${rfq.rfqNumber} — الإجمالي: ${totalAmount} ج.م`,
        href: `/marketplace/rfq`,
        entityId: prev.id,
      });

      return (await this.firestore.getById<WholesaleQuotation>(
        FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS,
        prev.id,
      ))!;
    }

    const quotationNumber = `QT-${Date.now().toString(36).toUpperCase()}`;
    const created = (await this.firestore.create<Omit<WholesaleQuotation, 'id'>>(
      FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS,
      {
        quotationNumber,
        rfqId: rfq.id,
        buyerStoreId: rfq.buyerStoreId,
        buyerUserId: rfq.buyerUserId,
        wholesalerId: supplier.id,
        wholesalerName: supplier.name,
        wholesalerVerified: supplier.verificationStatus === SupplierVerificationStatus.APPROVED,
        items: lines,
        subtotal,
        shippingFee,
        taxRate,
        taxAmount,
        totalAmount,
        currency: 'EGP',
        leadTimeDays: Math.max(0, Number(dto.leadTimeDays || 2)),
        deliveryModel: dto.deliveryModel || WholesaleDeliveryModel.SUPPLIER_DELIVERY,
        paymentTerms: dto.paymentTerms || supplier.paymentTerms || 'Cash on Delivery / Bank Transfer',
        validUntil,
        notes: dto.notes || null,
        status: QuotationStatus.SUBMITTED,
        revisionNumber: 1,
        revisions: [
          {
            revisionNumber: 1,
            subtotal,
            shippingFee,
            taxAmount,
            totalAmount,
            leadTimeDays: Math.max(0, Number(dto.leadTimeDays || 2)),
            note: dto.notes,
            createdAt: new Date().toISOString(),
          },
        ],
        convertedOrderId: null,
      },
    )) as WholesaleQuotation;

    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_RFQS, rfq.id, {
      status: RfqStatus.RECEIVING_QUOTATIONS,
      quotationCount: Number(rfq.quotationCount || 0) + 1,
    });

    await this.notifications.notify({
      recipientUserId: rfq.buyerUserId,
      recipientRole: 'BUYER',
      type: MarketplaceNotificationType.QUOTATION_RECEIVED,
      title: `New Quotation from ${supplier.name}`,
      titleAr: `عرض سعر جديد من ${supplier.nameAr || supplier.name}`,
      body: `${supplier.name} quoted ${totalAmount} EGP for ${rfq.title}.`,
      bodyAr: `قدم ${supplier.nameAr || supplier.name} عرض سعر بقيمة ${totalAmount} ج.م لطلب ${rfq.title}.`,
      href: `/marketplace/rfq`,
      entityId: created.id,
    });

    return created;
  }

  async compareQuotations(user: AuthenticatedUser, rfqId: string) {
    const rfq = await this.firestore.getById<WholesaleRfq>(
      FIRESTORE_COLLECTIONS.WHOLESALE_RFQS,
      rfqId,
    );
    if (!rfq) throw new NotFoundException('RFQ not found');
    await this.verifyStoreMember(user, rfq.buyerStoreId);

    const quotations = await this.firestore.query<WholesaleQuotation>(
      FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS,
      { filters: [{ field: 'rfqId', op: '==', value: rfq.id }], limit: 50 },
    );

    const nowMs = Date.now();
    const comparisons = quotations.map((q) => {
      const totalBaseUnits = (q.items || []).reduce(
        (sum, item) => sum + Number(item.quantity) * Math.max(1, Number(item.unitsPerPack || 1)),
        0,
      );
      const landedCostPerBaseUnit =
        totalBaseUnits > 0 ? roundMoney(q.totalAmount / totalBaseUnits) : q.totalAmount;

      return {
        ...q,
        isExpired: Date.parse(q.validUntil) < nowMs,
        totalBaseUnits,
        landedCostPerBaseUnit,
      };
    });

    comparisons.sort((a, b) => a.totalAmount - b.totalAmount);
    return { rfq, comparisons };
  }

  async acceptQuotationAndConvertToOrder(
    user: AuthenticatedUser,
    quotationId: string,
    payload: {
      paymentMethod: WholesalePaymentMethod;
      deliveryAddress: WholesaleOrder['deliveryAddress'];
    },
  ): Promise<{ quotation: WholesaleQuotation; order: WholesaleOrder }> {
    const quotation = await this.firestore.getById<WholesaleQuotation>(
      FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS,
      quotationId,
    );
    if (!quotation) throw new NotFoundException('Quotation not found');
    await this.verifyStoreMember(user, quotation.buyerStoreId);

    if (
      quotation.status !== QuotationStatus.SUBMITTED &&
      quotation.status !== QuotationStatus.REVISED
    ) {
      throw new BadRequestException(`Quotation in status ${quotation.status} cannot be accepted`);
    }
    if (Date.parse(quotation.validUntil) < Date.now()) {
      await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS, quotation.id, {
        status: QuotationStatus.EXPIRED,
      });
      throw new BadRequestException('This quotation has expired');
    }

    const [rfq, supplier, config] = await Promise.all([
      this.firestore.getById<WholesaleRfq>(FIRESTORE_COLLECTIONS.WHOLESALE_RFQS, quotation.rfqId),
      this.firestore.getById<WholesalerProfile>(
        FIRESTORE_COLLECTIONS.WHOLESALERS,
        quotation.wholesalerId,
      ),
      this.configService.getConfig(),
    ]);
    if (!rfq || !supplier) throw new NotFoundException('Associated RFQ or supplier not found');

    const { commissionRate, commissionAmount, supplierPayableAmount } =
      calculateMarketplaceCommission({
        subtotal: quotation.subtotal,
        config,
        supplierCommissionOverride: supplier.commissionRateOverride,
        categoryId: rfq.category,
      });

    const orderNumber = `B2B-${Date.now().toString(36).toUpperCase()}`;
    const initialStatus =
      payload.paymentMethod === WholesalePaymentMethod.COD
        ? WholesaleOrderStatus.CONFIRMED
        : WholesaleOrderStatus.AWAITING_PAYMENT;

    const order = (await this.firestore.create<Omit<WholesaleOrder, 'id'>>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      {
        orderNumber,
        checkoutId: null,
        rfqId: rfq.id,
        quotationId: quotation.id,
        buyerUserId: user.id,
        buyerStoreId: rfq.buyerStoreId,
        buyerStoreName: rfq.buyerStoreName,
        wholesalerId: supplier.id,
        wholesalerName: supplier.name,
        items: quotation.items.map((item) => ({
          productId: item.rfqItemId,
          variantId: null,
          sku: item.rfqItemId,
          name: item.productName,
          quantity: item.quantity,
          fulfilledQty: 0,
          receivedQty: 0,
          unit: item.unit,
          unitsPerPack: item.unitsPerPack,
          baseUnitPrice: item.unitPrice,
          appliedUnitPrice: item.unitPrice,
          pricingSource: 'QUOTATION',
          offerId: null,
          lineSubtotal: item.lineTotal,
          mappedStoreProductId: null,
        })),
        subtotal: quotation.subtotal,
        discountAmount: 0,
        shippingFee: quotation.shippingFee,
        taxRate: quotation.taxRate,
        taxAmount: quotation.taxAmount,
        totalAmount: quotation.totalAmount,
        commissionRate,
        commissionAmount,
        supplierPayableAmount,
        currency: quotation.currency || 'EGP',
        status: initialStatus,
        paymentMethod: payload.paymentMethod,
        paymentStatus: PaymentStatus.PENDING,
        deliveryModel: quotation.deliveryModel,
        deliveryAddress: payload.deliveryAddress,
        shipments: [],
        timeline: [
          {
            status: initialStatus,
            actorId: user.id,
            actorRole: user.role,
            note: `Converted from accepted quotation ${quotation.quotationNumber}`,
            timestamp: new Date().toISOString(),
          },
        ],
        receivedIntoInventory: false,
      },
    )) as WholesaleOrder;

    await Promise.all([
      this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS, quotation.id, {
        status: QuotationStatus.CONVERTED,
        convertedOrderId: order.id,
      }),
      this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_RFQS, rfq.id, {
        status: RfqStatus.CONVERTED_TO_ORDER,
        acceptedQuotationId: quotation.id,
        convertedOrderId: order.id,
      }),
    ]);

    if (supplier.userId) {
      await this.notifications.notify({
        recipientUserId: supplier.userId,
        recipientRole: 'SUPPLIER',
        type: MarketplaceNotificationType.QUOTATION_ACCEPTED,
        title: `Quotation Accepted — Order ${order.orderNumber}`,
        titleAr: `تم قبول عرض السعر — طلب رقم ${order.orderNumber}`,
        body: `${rfq.buyerStoreName} accepted your quotation (${quotation.quotationNumber}) and created order ${order.orderNumber}.`,
        bodyAr: `قبل ${rfq.buyerStoreName} عرض السعر (${quotation.quotationNumber}) وتم إنشاء الطلب ${order.orderNumber}.`,
        href: `/wholesaler?tab=orders`,
        entityId: order.id,
      });
    }

    return {
      quotation: { ...quotation, status: QuotationStatus.CONVERTED, convertedOrderId: order.id },
      order,
    };
  }

  async rejectQuotation(user: AuthenticatedUser, quotationId: string) {
    const quotation = await this.firestore.getById<WholesaleQuotation>(
      FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS,
      quotationId,
    );
    if (!quotation) throw new NotFoundException('Quotation not found');
    await this.verifyStoreMember(user, quotation.buyerStoreId);
    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_QUOTATIONS, quotation.id, {
      status: QuotationStatus.REJECTED,
    });
    return { ...quotation, status: QuotationStatus.REJECTED };
  }

  async sendMessage(
    user: AuthenticatedUser,
    dto: {
      threadType: 'RFQ' | 'QUOTATION' | 'ORDER' | 'DISPUTE';
      threadId: string;
      buyerStoreId: string;
      wholesalerId: string;
      body: string;
      attachmentUrl?: string;
    },
  ): Promise<WholesaleMessage> {
    if (!dto.body || !dto.body.trim()) {
      throw new BadRequestException('Message body cannot be empty');
    }

    const supplier = await this.firestore.getById<WholesalerProfile>(
      FIRESTORE_COLLECTIONS.WHOLESALERS,
      dto.wholesalerId,
    );
    if (!supplier) throw new NotFoundException('Supplier not found');

    let senderRole: 'BUYER' | 'SUPPLIER' | 'ADMIN' = 'BUYER';
    let buyerUserId = user.id;

    if (user.role === UserRole.SUPER_ADMIN) {
      senderRole = 'ADMIN';
    } else if (supplier.userId === user.id) {
      senderRole = 'SUPPLIER';
      const store = await this.firestore.getById<Record<string, unknown>>(
        FIRESTORE_COLLECTIONS.STORES,
        dto.buyerStoreId,
      );
      buyerUserId = String(store?.ownerId || store?.owner_id || '');
    } else {
      const store = await this.verifyStoreMember(user, dto.buyerStoreId);
      senderRole = 'BUYER';
      buyerUserId = store.ownerId || user.id;
    }

    const msg = (await this.firestore.create<Omit<WholesaleMessage, 'id'>>(
      FIRESTORE_COLLECTIONS.WHOLESALE_MESSAGES,
      {
        threadType: dto.threadType,
        threadId: dto.threadId,
        buyerStoreId: dto.buyerStoreId,
        buyerUserId,
        wholesalerId: supplier.id,
        senderUserId: user.id,
        senderRole,
        senderName: user.name || user.email || senderRole,
        body: dto.body.trim(),
        attachmentUrl: dto.attachmentUrl || null,
        readByBuyer: senderRole === 'BUYER',
        readBySupplier: senderRole === 'SUPPLIER',
        createdAt: new Date().toISOString(),
      },
    )) as WholesaleMessage;

    const recipientUserId = senderRole === 'SUPPLIER' ? buyerUserId : supplier.userId;
    if (recipientUserId && recipientUserId !== user.id) {
      await this.notifications.notify({
        recipientUserId,
        recipientRole: senderRole === 'SUPPLIER' ? 'BUYER' : 'SUPPLIER',
        type: MarketplaceNotificationType.NEGOTIATION_MESSAGE,
        title: `New Message from ${msg.senderName}`,
        titleAr: `رسالة جديدة من ${msg.senderName}`,
        body: msg.body.slice(0, 120),
        bodyAr: msg.body.slice(0, 120),
        href: senderRole === 'SUPPLIER' ? '/marketplace/rfq' : '/wholesaler?tab=rfqs',
        entityId: dto.threadId,
      });
    }

    return msg;
  }

  async listThreadMessages(
    user: AuthenticatedUser,
    threadId: string,
    wholesalerId?: string,
    buyerStoreId?: string,
  ): Promise<WholesaleMessage[]> {
    const msgs = await this.firestore.query<WholesaleMessage>(
      FIRESTORE_COLLECTIONS.WHOLESALE_MESSAGES,
      {
        filters: [{ field: 'threadId', op: '==', value: threadId }],
        limit: 200,
      },
    );

    if (user.role === UserRole.SUPER_ADMIN) {
      return msgs.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    }

    // Participant isolation check
    const filtered = msgs.filter((m) => {
      if (wholesalerId && m.wholesalerId !== wholesalerId) return false;
      if (buyerStoreId && m.buyerStoreId !== buyerStoreId) return false;
      return (
        m.senderUserId === user.id ||
        m.buyerUserId === user.id ||
        (user.wholesalerId && m.wholesalerId === user.wholesalerId) ||
        (Array.isArray(user.storeIds) && user.storeIds.includes(m.buyerStoreId))
      );
    });

    return filtered.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  }
}
