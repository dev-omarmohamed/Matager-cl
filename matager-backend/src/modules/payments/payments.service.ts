import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as admin from 'firebase-admin';
import {
  AccountStatus,
  FIRESTORE_COLLECTIONS,
  OrderStatus,
  PaymentStatus,
  UserRole,
} from '../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { KashierService } from './kashier.service';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly kashier: KashierService,
    @Optional() private readonly config?: ConfigService,
  ) {}

  private validateRedirectUrl(redirectUrl?: string): string | undefined {
    if (!redirectUrl) return undefined;
    try {
      const parsed = new URL(redirectUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new BadRequestException('Invalid redirectUrl protocol');
      }
      const allowedRaw = [
        this.config?.get<string>('FRONTEND_URL', 'http://localhost:3000'),
        ...(this.config?.get<string>('CORS_ORIGINS', 'http://localhost:3000') || '').split(','),
      ]
        .map((s) => (s || '').trim())
        .filter(Boolean);
      const allowedOrigins = new Set(
        allowedRaw
          .map((u) => {
            try {
              return new URL(u).origin;
            } catch {
              return '';
            }
          })
          .filter(Boolean),
      );
      if (allowedOrigins.size > 0 && !allowedOrigins.has(parsed.origin)) {
        throw new BadRequestException('redirectUrl origin is not in the allowed storefront domains');
      }
      return parsed.toString();
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException('Invalid redirectUrl format');
    }
  }

  /**
   * Initiates a Kashier (or Cash) payment session for a server-validated Firestore order.
   * Enforces idempotency via `idempotencyKey`.
   */
  async initiatePayment(params: {
    orderId: string;
    provider?: 'KASHIER' | 'CASH';
    idempotencyKey?: string;
    redirectUrl?: string;
    display?: 'en' | 'ar';
  }) {
    if (params.idempotencyKey) {
      const existing = await this.firestore.findOne<any>(
        FIRESTORE_COLLECTIONS.PAYMENTS,
        'idempotencyKey',
        params.idempotencyKey,
      );
      if (existing) return existing;
    }

    const order =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, params.orderId)) ||
      (await this.firestore.findOne<any>(
        FIRESTORE_COLLECTIONS.TRANSACTIONS,
        'orderNumber',
        params.orderId,
      ));
    if (!order) throw new NotFoundException('Order not found');

    const orderStatus = String(order.status || '').toUpperCase();
    const orderPaymentStatus = String(order.paymentStatus || '').toUpperCase();
    if (
      orderPaymentStatus === PaymentStatus.CAPTURED ||
      orderStatus === OrderStatus.CANCELLED ||
      orderStatus === OrderStatus.RETURNED ||
      orderStatus === OrderStatus.VOIDED
    ) {
      throw new BadRequestException(
        `Cannot initiate payment for order in status ${orderStatus} (payment: ${orderPaymentStatus})`,
      );
    }

    const amount = Number(order.totalAmount || order.amount || 0);
    if (amount <= 0) {
      throw new BadRequestException('Order total amount must be greater than zero');
    }

    const currency = String(order.currency || 'EGP').toUpperCase();
    const provider = (params.provider || 'KASHIER').toUpperCase();

    if (provider === 'CASH') {
      return this.firestore.create(FIRESTORE_COLLECTIONS.PAYMENTS, {
        storeId: order.storeId,
        orderId: order.id,
        orderNumber: order.orderNumber || order.id,
        idempotencyKey: params.idempotencyKey || null,
        provider: 'CASH',
        status: PaymentStatus.PENDING,
        amount,
        currency,
        checkoutUrl: null,
      });
    }

    const safeRedirectUrl = this.validateRedirectUrl(params.redirectUrl);
    const merchantOrderId = order.orderNumber || order.id;
    const session = this.kashier.createCheckoutSession({
      orderId: merchantOrderId,
      amount,
      currency,
      redirectUrl: safeRedirectUrl,
      display: params.display,
    });

    return this.firestore.create(FIRESTORE_COLLECTIONS.PAYMENTS, {
      storeId: order.storeId,
      orderId: order.id,
      orderNumber: merchantOrderId,
      idempotencyKey: params.idempotencyKey || null,
      provider: 'KASHIER',
      kashierMerchantId: session.merchantId,
      orderHash: session.hash,
      mode: session.mode,
      status: PaymentStatus.PENDING,
      amount,
      currency,
      checkoutUrl: session.checkoutUrl,
    });
  }

  async submitManualTransfer(params: {
    orderId: string;
    reference: string;
    proofUrl?: string;
    note?: string;
  }) {
    const order =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, params.orderId)) ||
      (await this.firestore.findOne<any>(
        FIRESTORE_COLLECTIONS.TRANSACTIONS,
        'orderNumber',
        params.orderId,
      ));
    if (!order) throw new NotFoundException('Order not found');

    const orderStatus = String(order.status || '').toUpperCase();
    if ([OrderStatus.CANCELLED, OrderStatus.RETURNED, OrderStatus.VOIDED].includes(orderStatus as OrderStatus)) {
      throw new BadRequestException('Cannot submit manual transfer for a cancelled or returned order');
    }

    const now = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.TRANSACTIONS, order.id, {
      manualTransferStatus: 'PENDING_VERIFICATION',
      manualTransferReference: params.reference.trim(),
      manualTransferProofUrl: params.proofUrl?.trim() || null,
      manualTransferNote: params.note?.trim() || null,
      updatedAt: now,
    });

    return this.firestore.create(FIRESTORE_COLLECTIONS.PAYMENTS, {
      storeId: order.storeId,
      orderId: order.id,
      orderNumber: order.orderNumber || order.id,
      provider: 'MANUAL_TRANSFER',
      status: PaymentStatus.PENDING,
      verificationStatus: 'PENDING_VERIFICATION',
      reference: params.reference.trim(),
      proofUrl: params.proofUrl?.trim() || null,
      amount: Number(order.totalAmount || order.amount || 0),
      currency: String(order.currency || 'EGP').toUpperCase(),
      checkoutUrl: null,
    });
  }

  async getPayment(paymentId: string) {
    const payment = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PAYMENTS, paymentId);
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }

  private async assertPaymentStoreAccess(user: AuthenticatedUser, storeId?: string) {
    if (user.role === UserRole.SUPER_ADMIN || user.role === UserRole.FINANCE) return;
    if (!storeId) throw new ForbiddenException('Not authorized to access this payment');
    const store = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (store && !user.employeeId && (store.ownerId === user.id || store.owner_id === user.id)) return;
    if (user.employeeId) {
      if (user.scopedStoreId && user.scopedStoreId !== storeId) {
        throw new ForbiddenException('You do not have permission to access this store payment');
      }
      const emp = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, user.employeeId);
      if (emp && emp.storeId === storeId && String(emp.status || '').toUpperCase() === AccountStatus.ACTIVE) {
        return;
      }
      throw new ForbiddenException('You do not have permission to access this store payment');
    }
    const employees = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'userId', op: '==', value: user.id },
      ],
      limit: 1,
    });
    if (
      employees.length > 0 &&
      String(employees[0].status || '').toUpperCase() === AccountStatus.ACTIVE
    ) {
      return;
    }
    throw new ForbiddenException('You do not have permission to access this store payment');
  }

  async getPaymentForUser(user: AuthenticatedUser, paymentId: string) {
    const payment = await this.getPayment(paymentId);
    await this.assertPaymentStoreAccess(user, payment.storeId);
    return payment;
  }

  async getStoreLedger(storeId: string) {
    const [payments, payouts] = await Promise.all([
      this.firestore.query(FIRESTORE_COLLECTIONS.PAYMENTS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 100,
      }),
      this.firestore.query(FIRESTORE_COLLECTIONS.PAYOUTS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 50,
      }),
    ]);
    return { payments, payouts };
  }

  /**
   * Verifies Kashier `x-kashier-signature` webhook, checks order/amount/currency match,
   * deduplicates by event/transaction ID, and atomically updates Firestore `Payment` + `Transaction`.
   */
  async handleKashierWebhook(payload: Record<string, any>, signatureHeader?: string) {
    const verification = this.kashier.verifyWebhook(payload, signatureHeader);
    if (!verification.valid) {
      throw new UnauthorizedException('Invalid Kashier webhook signature');
    }

    const eventId = `kashier_${verification.transactionId || verification.kashierOrderId || verification.merchantOrderId}`;

    return this.firestore.runTransaction(async (tx) => {
      const eventRef = this.firestore.collection(FIRESTORE_COLLECTIONS.PAYMENT_WEBHOOKS).doc(eventId);
      const existingEvent = await tx.get(eventRef);
      if (existingEvent.exists) {
        return { received: true, duplicate: true };
      }

      const payments = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PAYMENTS, {
        filters: [{ field: 'orderNumber', op: '==', value: verification.merchantOrderId }],
        limit: 1,
      });
      const payment = payments[0];
      if (!payment) {
        tx.set(eventRef, {
          provider: 'KASHIER',
          providerEventId: eventId,
          matched: false,
          createdAt: new Date().toISOString(),
        });
        return { received: true, matched: false };
      }

      // Verify amount & currency integrity against server-stored payment record
      if (
        Math.abs(Number(payment.amount) - verification.amount) > 0.01 ||
        String(payment.currency).toUpperCase() !== verification.currency
      ) {
        throw new BadRequestException('Webhook amount or currency does not match order record');
      }

      const now = new Date().toISOString();
      const payRef = this.firestore.collection(FIRESTORE_COLLECTIONS.PAYMENTS).doc(payment.id);

      // Cloud Firestore strictly requires all reads BEFORE any writes in a transaction.
      let orderRef: admin.firestore.DocumentReference | null = null;
      let nextOrderStatus: OrderStatus | null = null;
      const productRestocks: Array<{ ref: admin.firestore.DocumentReference; nextQty: number }> = [];

      if (payment.orderId) {
        orderRef = this.firestore.collection(FIRESTORE_COLLECTIONS.TRANSACTIONS).doc(payment.orderId);
        const orderSnap = await tx.get(orderRef);
        const orderData = orderSnap?.exists ? orderSnap.data() : null;
        const isPosOrder = String(orderData?.channel || '').toUpperCase() === 'POS';
        nextOrderStatus =
          verification.paymentStatus === PaymentStatus.CAPTURED
            ? isPosOrder
              ? OrderStatus.COMPLETED
              : OrderStatus.ACCEPTED
            : verification.paymentStatus === PaymentStatus.REFUNDED
              ? OrderStatus.RETURNED
              : OrderStatus.CANCELLED;

        const prevStatus = String(orderData?.status || '').toUpperCase();
        const terminal = new Set<string>([OrderStatus.CANCELLED, OrderStatus.RETURNED, OrderStatus.VOIDED]);
        if (
          orderData &&
          !terminal.has(prevStatus) &&
          (nextOrderStatus === OrderStatus.CANCELLED || nextOrderStatus === OrderStatus.RETURNED)
        ) {
          const restockQtyByProd = new Map<string, number>();
          for (const item of orderData.items || []) {
            if (item.productId) {
              restockQtyByProd.set(
                item.productId,
                (restockQtyByProd.get(item.productId) || 0) +
                  Number(item.baseUnitQuantity || item.quantity || 0),
              );
            }
          }
          for (const [prodId, qty] of restockQtyByProd.entries()) {
            const pRef = this.firestore.collection(FIRESTORE_COLLECTIONS.PRODUCTS).doc(prodId);
            const pSnap = await tx.get(pRef);
            if (pSnap?.exists && !pSnap.data()?.deletedAt) {
              const nextQty = Number(pSnap.data()?.stockQty || 0) + qty;
              productRestocks.push({ ref: pRef, nextQty });
            }
          }
        }
      }

      // All reads complete — execute atomic writes
      tx.set(eventRef, {
        provider: 'KASHIER',
        providerEventId: eventId,
        paymentId: payment.id,
        status: verification.paymentStatus,
        processedAt: now,
      });

      tx.update(payRef, {
        status: verification.paymentStatus,
        providerTransactionId: verification.transactionId,
        kashierOrderId: verification.kashierOrderId,
        verifiedAt: verification.paymentStatus === PaymentStatus.CAPTURED ? now : null,
        refundedAt: verification.paymentStatus === PaymentStatus.REFUNDED ? now : null,
        updatedAt: now,
      });

      for (const restock of productRestocks) {
        tx.update(restock.ref, { stockQty: restock.nextQty, updatedAt: now });
      }

      if (orderRef && nextOrderStatus) {
        tx.update(orderRef, {
          status: nextOrderStatus,
          paymentStatus: verification.paymentStatus,
          updatedAt: now,
        });
      }

      return { received: true, paymentId: payment.id, status: verification.paymentStatus };
    });
  }

  async verifyKashierCallback(query: Record<string, string>) {
    const valid = this.kashier.verifyCallbackQuery(query);
    if (!valid) {
      throw new UnauthorizedException('Invalid Kashier callback signature');
    }
    const orderNumber = query.merchantOrderId || query.orderId || '';
    const payments = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PAYMENTS, {
      filters: [{ field: 'orderNumber', op: '==', value: orderNumber }],
      limit: 1,
    });
    const payment = payments[0];
    return {
      signatureValid: true,
      orderNumber,
      verifiedStatus: payment?.status || PaymentStatus.PENDING,
    };
  }

  async refundPayment(user: AuthenticatedUser, paymentId: string) {
    const payment = await this.getPaymentForUser(user, paymentId);
    if (payment.status !== PaymentStatus.CAPTURED) {
      throw new BadRequestException('Only captured payments can be refunded');
    }

    const now = new Date().toISOString();
    await this.firestore.runTransaction(async (tx) => {
      const paymentRef = this.firestore.collection(FIRESTORE_COLLECTIONS.PAYMENTS).doc(payment.id);
      let orderRef: admin.firestore.DocumentReference | null = null;
      let orderData: any = null;
      let storeRef: admin.firestore.DocumentReference | null = null;
      let storeData: any = null;
      const restockOps: Array<{ ref: admin.firestore.DocumentReference; nextQty: number }> = [];

      if (payment.orderId) {
        orderRef = this.firestore.collection(FIRESTORE_COLLECTIONS.TRANSACTIONS).doc(payment.orderId);
        const orderSnap = await tx.get(orderRef);
        orderData = orderSnap.exists ? orderSnap.data() : null;

        if (orderData && orderData.status !== OrderStatus.RETURNED && orderData.status !== OrderStatus.CANCELLED) {
          const qtyByProd = new Map<string, number>();
          for (const item of orderData.items || []) {
            if (item.productId) {
              qtyByProd.set(item.productId, (qtyByProd.get(item.productId) || 0) + Number(item.quantity || 0));
            }
          }
          for (const [prodId, qty] of qtyByProd.entries()) {
            const pRef = this.firestore.collection(FIRESTORE_COLLECTIONS.PRODUCTS).doc(prodId);
            const pSnap = await tx.get(pRef);
            if (pSnap.exists && !pSnap.data()?.deletedAt) {
              restockOps.push({ ref: pRef, nextQty: Number(pSnap.data()?.stockQty || 0) + qty });
            }
          }
          if (orderData.storeId) {
            storeRef = this.firestore.collection(FIRESTORE_COLLECTIONS.STORES).doc(orderData.storeId);
            const sSnap = await tx.get(storeRef);
            storeData = sSnap.exists ? sSnap.data() : null;
          }
        }
      }

      tx.update(paymentRef, {
        status: PaymentStatus.REFUNDED,
        refundedAt: now,
        updatedAt: now,
      });
      if (orderRef) {
        tx.update(orderRef, {
          status: OrderStatus.RETURNED,
          paymentStatus: PaymentStatus.REFUNDED,
          updatedAt: now,
        });
      }
      for (const op of restockOps) {
        tx.update(op.ref, { stockQty: op.nextQty, updatedAt: now });
      }
      if (storeRef && storeData && orderData) {
        tx.update(storeRef, {
          orders30d: Math.max(0, Number(storeData.orders30d || 0) - 1),
          gmv30d: Math.max(0, Number(storeData.gmv30d || 0) - Number(orderData.totalAmount || 0)),
          updatedAt: now,
        });
      }
    });

    return this.getPayment(payment.id);
  }
}
