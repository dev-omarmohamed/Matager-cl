import { Injectable, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import {
  MarketplaceNotificationType,
  SupplierVerificationLevel,
  SupplierVerificationStatus,
  WholesaleDisputeStatus,
  WholesaleOrderStatus,
  WholesaleProductStatus,
} from '../wholesalers.enums';
import {
  WholesaleDispute,
  WholesaleOrder,
  WholesaleProduct,
  WholesaleRfq,
  WholesalerProfile,
} from '../wholesalers.types';
import { roundMoney } from '../utils/wholesale-pricing.util';
import { MarketplaceNotificationsService } from './marketplace-notifications.service';

@Injectable()
export class MarketplaceAdminService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly notifications: MarketplaceNotificationsService,
    private readonly cache?: CacheService,
  ) {}

  private async audit(actorId: string, action: string, details: Record<string, unknown>) {
    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId,
      action,
      targetStoreId: null,
      details,
    });
  }

  private async invalidateCache() {
    if (this.cache) await this.cache.delByPrefix('marketplace:home');
  }

  async getMarketplaceOverview() {
    const [suppliers, products, orders, rfqs, disputes] = await Promise.all([
      this.firestore.query<WholesalerProfile>(FIRESTORE_COLLECTIONS.WHOLESALERS, { limit: 300 }),
      this.firestore.query<WholesaleProduct>(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, { limit: 500 }),
      this.firestore.query<WholesaleOrder>(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, { limit: 500 }),
      this.firestore.query<WholesaleRfq>(FIRESTORE_COLLECTIONS.WHOLESALE_RFQS, { limit: 300 }),
      this.firestore.query<WholesaleDispute>(FIRESTORE_COLLECTIONS.WHOLESALE_DISPUTES, { limit: 200 }),
    ]);

    const nonCancelled = orders.filter(
      (o) => o.status !== WholesaleOrderStatus.CANCELLED && o.status !== WholesaleOrderStatus.REFUNDED,
    );
    const totalGmv = roundMoney(nonCancelled.reduce((s, o) => s + Number(o.totalAmount || 0), 0));
    const totalCommission = roundMoney(
      nonCancelled.reduce((s, o) => s + Number(o.commissionAmount || 0), 0),
    );

    return {
      suppliers: {
        total: suppliers.length,
        verified: suppliers.filter((s) => s.verificationStatus === SupplierVerificationStatus.APPROVED).length,
        pendingVerification: suppliers.filter(
          (s) =>
            s.verificationStatus === SupplierVerificationStatus.SUBMITTED ||
            s.verificationStatus === SupplierVerificationStatus.UNDER_REVIEW,
        ).length,
        suspended: suppliers.filter((s) => s.status === 'suspended').length,
      },
      products: {
        total: products.length,
        published: products.filter(
          (p) => p.status === WholesaleProductStatus.PUBLISHED || p.status === 'active',
        ).length,
        pendingReview: products.filter((p) => p.status === WholesaleProductStatus.PENDING_REVIEW).length,
      },
      orders: {
        total: orders.length,
        gmv: totalGmv,
        platformCommission: totalCommission,
      },
      rfqs: {
        total: rfqs.length,
        active: rfqs.filter((r) =>
          ['PUBLISHED', 'RECEIVING_QUOTATIONS', 'UNDER_NEGOTIATION'].includes(r.status),
        ).length,
      },
      disputes: {
        total: disputes.length,
        open: disputes.filter(
          (d) =>
            d.status === WholesaleDisputeStatus.OPEN ||
            d.status === WholesaleDisputeStatus.UNDER_REVIEW,
        ).length,
      },
    };
  }

  async listAllSuppliers(verificationStatus?: SupplierVerificationStatus) {
    const suppliers = await this.firestore.query<WholesalerProfile>(
      FIRESTORE_COLLECTIONS.WHOLESALERS,
      verificationStatus
        ? { filters: [{ field: 'verificationStatus', op: '==', value: verificationStatus }], limit: 300 }
        : { limit: 300 },
    );
    return suppliers.sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    );
  }

  async reviewSupplierVerification(
    admin: AuthenticatedUser,
    wholesalerId: string,
    dto: {
      verificationStatus: SupplierVerificationStatus;
      verificationLevel?: SupplierVerificationLevel;
      featured?: boolean;
      status?: 'active' | 'pending' | 'suspended';
      commissionRateOverride?: number | null;
      notes?: string;
      rejectionReason?: string;
    },
  ) {
    const supplier = await this.firestore.getById<WholesalerProfile>(
      FIRESTORE_COLLECTIONS.WHOLESALERS,
      wholesalerId,
    );
    if (!supplier) throw new NotFoundException('Supplier not found');

    const updates: Record<string, unknown> = {
      verificationStatus: dto.verificationStatus,
      verificationReviewedAt: new Date().toISOString(),
      verificationReviewedBy: admin.id,
      verificationNotes: dto.notes ?? supplier.verificationNotes ?? null,
      rejectionReason:
        dto.verificationStatus === SupplierVerificationStatus.REJECTED ||
        dto.verificationStatus === SupplierVerificationStatus.MORE_INFO_REQUIRED
          ? dto.rejectionReason || dto.notes || null
          : null,
    };

    if (dto.verificationLevel) {
      updates.verificationLevel = dto.verificationLevel;
    } else if (dto.verificationStatus === SupplierVerificationStatus.APPROVED) {
      updates.verificationLevel = SupplierVerificationLevel.BUSINESS_VERIFIED;
    }

    if (typeof dto.featured === 'boolean') updates.featured = dto.featured;
    if (dto.status) updates.status = dto.status;
    if (dto.verificationStatus === SupplierVerificationStatus.SUSPENDED) {
      updates.status = 'suspended';
    } else if (dto.verificationStatus === SupplierVerificationStatus.APPROVED && !dto.status) {
      updates.status = 'active';
    }
    if (dto.commissionRateOverride !== undefined) {
      updates.commissionRateOverride = dto.commissionRateOverride;
    }

    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALERS, supplier.id, updates);
    await this.audit(admin.id, 'SUPPLIER_VERIFICATION_REVIEWED', {
      wholesalerId: supplier.id,
      verificationStatus: dto.verificationStatus,
      featured: dto.featured,
    });
    await this.invalidateCache();

    if (supplier.userId) {
      await this.notifications.notify({
        recipientUserId: supplier.userId,
        recipientRole: 'SUPPLIER',
        type: MarketplaceNotificationType.SUPPLIER_VERIFICATION_UPDATED,
        title: `Supplier Verification Status: ${dto.verificationStatus}`,
        titleAr: `تحديث حالة توثيق المورد: ${dto.verificationStatus}`,
        body: dto.rejectionReason || dto.notes || 'Your supplier verification status has been updated by marketplace administration.',
        bodyAr: dto.rejectionReason || dto.notes || 'تم تحديث حالة توثيق حسابك من قبل إدارة سوق الجملة.',
        href: '/wholesaler?tab=verification',
        entityId: supplier.id,
      });
    }

    return this.firestore.getById<WholesalerProfile>(FIRESTORE_COLLECTIONS.WHOLESALERS, supplier.id);
  }

  async listProductsForModeration(status?: WholesaleProductStatus) {
    const products = await this.firestore.query<WholesaleProduct>(
      FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
      status
        ? { filters: [{ field: 'status', op: '==', value: status }], limit: 300 }
        : { limit: 300 },
    );
    return products.sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')),
    );
  }

  async moderateProduct(
    admin: AuthenticatedUser,
    productId: string,
    dto: { status: WholesaleProductStatus; moderationNotes?: string },
  ) {
    const product = await this.firestore.getById<WholesaleProduct>(
      FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
      productId,
    );
    if (!product) throw new NotFoundException('Product not found');

    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, product.id, {
      status: dto.status,
      moderationNotes: dto.moderationNotes || null,
    });
    await this.audit(admin.id, 'WHOLESALE_PRODUCT_MODERATED', {
      productId: product.id,
      wholesalerId: product.wholesalerId,
      status: dto.status,
    });
    await this.invalidateCache();
    return { ...product, status: dto.status, moderationNotes: dto.moderationNotes || null };
  }

  async listAllOrders() {
    const orders = await this.firestore.query<WholesaleOrder>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      { limit: 300 },
    );
    return orders.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async listAllDisputes() {
    const disputes = await this.firestore.query<WholesaleDispute>(
      FIRESTORE_COLLECTIONS.WHOLESALE_DISPUTES,
      { limit: 200 },
    );
    return disputes.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async resolveDispute(
    admin: AuthenticatedUser,
    disputeId: string,
    dto: {
      status: WholesaleDisputeStatus;
      resolutionNotes: string;
      refundAmount?: number;
    },
  ) {
    const dispute = await this.firestore.getById<WholesaleDispute>(
      FIRESTORE_COLLECTIONS.WHOLESALE_DISPUTES,
      disputeId,
    );
    if (!dispute) throw new NotFoundException('Dispute not found');

    const now = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_DISPUTES, dispute.id, {
      status: dto.status,
      resolutionNotes: dto.resolutionNotes,
      refundAmount: dto.refundAmount ?? null,
      resolvedBy: admin.id,
      resolvedAt:
        dto.status === WholesaleDisputeStatus.RESOLVED ||
        dto.status === WholesaleDisputeStatus.CLOSED ||
        dto.status === WholesaleDisputeStatus.REJECTED
          ? now
          : null,
    });

    await this.audit(admin.id, 'WHOLESALE_DISPUTE_UPDATED', {
      disputeId: dispute.id,
      orderId: dispute.orderId,
      status: dto.status,
      refundAmount: dto.refundAmount ?? null,
    });

    await this.notifications.notify({
      recipientUserId: dispute.buyerUserId,
      recipientRole: 'BUYER',
      type: MarketplaceNotificationType.DISPUTE_UPDATED,
      title: `Dispute ${dispute.disputeNumber} Updated (${dto.status})`,
      titleAr: `تحديث النزاع ${dispute.disputeNumber} (${dto.status})`,
      body: dto.resolutionNotes,
      bodyAr: dto.resolutionNotes,
      href: '/marketplace/orders',
      entityId: dispute.id,
    });

    return this.firestore.getById<WholesaleDispute>(
      FIRESTORE_COLLECTIONS.WHOLESALE_DISPUTES,
      dispute.id,
    );
  }
}
