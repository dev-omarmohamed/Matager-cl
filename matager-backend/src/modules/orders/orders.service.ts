import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import * as admin from 'firebase-admin';
import {
  FIRESTORE_COLLECTIONS,
  OrderStatus,
  PaymentStatus,
} from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { DiscountsService } from '../discounts/discounts.service';
import { CacheService } from '../cache/cache.service';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { CreatePosOrderDto, CreateStorefrontOrderDto } from './dto/order.dto';
import { MailService } from '../mail/mail.service';
import { generateOpaqueToken, sha256Hex } from '../../common/utils/crypto.util';
import {
  isProductStorefrontVisible,
  isStorePubliclyActive,
} from '../storefront/utils/storefront-sanitizer.util';
import { calculateStorefrontShippingAndPayments } from '../storefront/utils/shipping-calculator.util';

/**
 * Omnichannel Orders Service (Storefront Online + In-Store POS)
 *
 * All order mutations run inside Cloud Firestore `runTransaction` blocks to guarantee:
 * - Server-authoritative catalog pricing on public storefront orders (client prices rejected).
 * - Duplicate `productId` line-item aggregation before stock checks (prevents overselling).
 * - Atomic promo code `usageLimit` & expiry validation inside the same transaction.
 * - Country/store-aware VAT calculation, store `gmv30d`/`orders30d` counters, and POS terminal
 *   `todaySales`/`todayOrders` increments.
 * - Automatic inventory restocking and GMV reversal when transitioning to `CANCELLED`/`RETURNED`.
 */
@Injectable()
export class OrdersService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly discounts: DiscountsService,
    private readonly mail: MailService,
    @Optional() private readonly cache?: CacheService,
  ) {}

  async listOrders(
    storeId: string,
    opts: { page: number; limit: number; status?: string; channel?: string; search?: string },
  ) {
    const all = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 500,
    });

    let filtered = all;
    if (opts.status && opts.status !== 'all') {
      filtered = filtered.filter((o) => String(o.status).toUpperCase() === opts.status!.toUpperCase());
    }
    if (opts.channel && opts.channel !== 'all') {
      filtered = filtered.filter((o) => String(o.channel).toUpperCase() === opts.channel!.toUpperCase());
    }
    if (opts.search) {
      const q = opts.search.trim().toLowerCase();
      filtered = filtered.filter(
        (o) =>
          String(o.orderNumber || o.id || '').toLowerCase().includes(q) ||
          String(o.customerName || '').toLowerCase().includes(q) ||
          String(o.customerPhone || '').toLowerCase().includes(q),
      );
    }

    filtered.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const total = filtered.length;
    const start = (opts.page - 1) * opts.limit;
    return {
      items: filtered.slice(start, start + opts.limit),
      meta: buildPaginationMeta(opts.page, opts.limit, total),
    };
  }

  async getOrder(storeId: string, orderId: string) {
    const order =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, orderId)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, 'orderNumber', orderId));
    if (!order || order.storeId !== storeId) throw new NotFoundException('Order not found');
    return order;
  }

  async createStorefrontOrder(
    rawStoreKey: string,
    dto: CreateStorefrontOrderDto,
    ctx?: { idempotencyKey?: string; customerId?: string },
  ) {
    const clean = rawStoreKey.replace(/^store_/, '').trim();
    const prefixed = rawStoreKey.startsWith('store_') ? rawStoreKey : `store_${clean}`;
    const store =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, rawStoreKey)) ||
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, clean)) ||
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, prefixed)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', rawStoreKey)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', clean)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', prefixed)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'ownerId', clean)) ||
      (await this.firestore.findOne<any>(
        FIRESTORE_COLLECTIONS.STORES,
        'subdomain',
        rawStoreKey.toLowerCase(),
      ));
    if (!isStorePubliclyActive(store)) {
      throw new NotFoundException(`Store "${rawStoreKey}" was not found or is not accepting orders`);
    }

    // Idempotency replay protection (prevents duplicate storefront orders on retry/double-click)
    const idemDocId = ctx?.idempotencyKey
      ? `${store.id}_${sha256Hex(ctx.idempotencyKey).slice(0, 32)}`
      : null;
    if (idemDocId) {
      const existingIdem = await this.firestore.getById<any>(
        FIRESTORE_COLLECTIONS.STOREFRONT_IDEMPOTENCY,
        idemDocId,
      );
      if (existingIdem?.orderId) {
        const existingOrder = await this.firestore.getById<any>(
          FIRESTORE_COLLECTIONS.TRANSACTIONS,
          existingIdem.orderId,
        );
        if (existingOrder) {
          return existingOrder;
        }
      }
    }

    // Format structured Egyptian shipping address if provided
    const details = dto.shippingAddressDetails;
    const formattedAddress =
      dto.shippingAddress?.trim() ||
      (details
        ? [
            details.street,
            details.building ? `Bldg ${details.building}` : null,
            details.floor ? `Fl ${details.floor}` : null,
            details.apartment ? `Apt ${details.apartment}` : null,
            details.district,
            details.city,
            details.governorate,
            details.landmark ? `(${details.landmark})` : null,
          ]
            .filter(Boolean)
            .join(', ')
        : '');

    const guestAccessToken = generateOpaqueToken(24);
    const guestAccessTokenHash = sha256Hex(guestAccessToken);

    const order = await this.executeOrderTransaction({
      store,
      channel: 'ONLINE',
      paymentMethod: dto.paymentMethod,
      customerId: ctx?.customerId,
      customerName: dto.customerName,
      customerEmail: dto.customerEmail,
      customerPhone: dto.customerPhone,
      shippingAddress: formattedAddress,
      shippingAddressDetails: details || null,
      deliveryMethod: dto.deliveryMethod || 'DELIVERY',
      deliveryZoneId: dto.deliveryZoneId,
      manualTransferReference: dto.manualTransferReference?.trim() || undefined,
      manualTransferProofUrl: dto.manualTransferProofUrl?.trim() || undefined,
      giftMessage: dto.giftMessage?.trim() || undefined,
      notes: dto.notes?.trim() || undefined,
      promoCode: dto.promoCode,
      items: dto.items,
      initialStatus: OrderStatus.PENDING,
      guestAccessTokenHash,
    });

    if (idemDocId && order?.id) {
      await this.firestore
        .set(FIRESTORE_COLLECTIONS.STOREFRONT_IDEMPOTENCY, idemDocId, {
          storeId: store.id,
          orderId: order.id,
          createdAt: new Date().toISOString(),
        })
        .catch(() => null);
    }

    // Best-effort confirmation email; never block order creation.
    if (dto.customerEmail) {
      void this.mail.sendOrderConfirmationEmail({
        to: dto.customerEmail,
        customerName: dto.customerName,
        orderNumber: order.orderNumber || order.id,
        totalAmount: Number(order.totalAmount || 0),
        currency: String(order.currency || store.currency || 'EGP'),
        items: (order.items || []).map((i: any) => ({
          name: i.nameSnapshot || 'Item',
          quantity: Number(i.quantity || 1),
          unitPrice: Number(i.unitPrice || 0),
        })),
        storeName: store.name,
      });
    }

    return {
      ...order,
      guestAccessToken,
    };
  }

  async createPosOrder(storeId: string, dto: CreatePosOrderDto) {
    const store = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store) throw new NotFoundException('Store not found');

    return this.executeOrderTransaction({
      store,
      channel: 'POS',
      terminalId: dto.terminalId,
      terminalName: dto.terminalName || dto.terminalId,
      shiftId: dto.shiftId,
      cashierName: dto.cashierName,
      paymentMethod: dto.paymentMethod,
      customerName: dto.customerName || 'Walk-in Guest',
      customerPhone: dto.customerPhone || 'N/A',
      shippingAddress: `In-Store POS · ${dto.terminalName || dto.terminalId}`,
      promoCode: dto.promoCode,
      manualDiscount: dto.manualDiscount,
      amountTendered: dto.amountTendered,
      notes: dto.notes,
      items: dto.items,
      initialStatus: OrderStatus.COMPLETED,
    });
  }

  private async executeOrderTransaction(params: {
    store: any;
    channel: 'ONLINE' | 'POS';
    terminalId?: string;
    terminalName?: string;
    shiftId?: string;
    cashierName?: string;
    paymentMethod: string;
    customerId?: string;
    customerName: string;
    customerEmail?: string;
    customerPhone?: string;
    shippingAddress?: string;
    shippingAddressDetails?: Record<string, any> | null;
    deliveryMethod?: 'DELIVERY' | 'PICKUP';
    deliveryZoneId?: string;
    manualTransferReference?: string;
    manualTransferProofUrl?: string;
    giftMessage?: string;
    promoCode?: string;
    manualDiscount?: number;
    amountTendered?: number;
    notes?: string;
    items: CreateStorefrontOrderDto['items'];
    initialStatus: OrderStatus;
    guestAccessTokenHash?: string;
  }) {
    const { store } = params;

    // Pre-validate promo code if provided
    let preSubtotal = 0;
    const productCache = new Map<string, any>();
    for (const item of params.items) {
      if (item.productId) {
        const p = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, item.productId);
        if (p && p.storeId === store.id && !p.deletedAt) {
          productCache.set(item.productId, p);
          const promoPct = Number(p.promoDiscountPercent || 0);
          const price = promoPct > 0 ? Math.round(Number(p.price) * (1 - promoPct / 100)) : Number(p.price);
          preSubtotal += price * item.quantity;
          continue;
        }
      }
      preSubtotal += Number(item.unitPrice || 0) * item.quantity;
    }

    let appliedPromoId: string | null = null;
    if (params.promoCode) {
      const promoResult = await this.discounts.validateCode(store.id, params.promoCode, preSubtotal);
      appliedPromoId = promoResult.promoCodeId;
    }

    const resolveVatRate = (): number => {
      if (typeof store.taxRate === 'number' && Number.isFinite(store.taxRate) && store.taxRate >= 0) {
        return store.taxRate > 1 ? Math.min(store.taxRate, 100) / 100 : store.taxRate;
      }
      const cur = String(store.currency || 'EGP').toUpperCase();
      if (cur === 'SAR') return 0.15;
      if (cur === 'AED' || cur === 'OMR' || cur === 'BHD') return 0.05;
      if (cur === 'KWD' || cur === 'QAR') return 0;
      return 0.14;
    };
    const vatRate = resolveVatRate();

    return this.firestore.runTransaction(async (tx) => {
      let subtotal = 0;
      let allItemsFreeDelivery = params.items.length > 0;
      const resolvedItems: any[] = [];
      const stockUpdates: Array<{
        ref: admin.firestore.DocumentReference;
        productId: string;
        nextQty: number;
        previousQty: number;
        variants?: any[];
      }> = [];

      // Aggregate requested quantities per catalog productId so duplicate line items
      // cannot bypass stock checks or overwrite each other's decrements.
      const uniqueProductIds = Array.from(
        new Set(
          params.items
            .map((i) => i.productId)
            .filter((id): id is string => Boolean(id && productCache.has(id))),
        ),
      );
      const txProductMap = new Map<
        string,
        {
          ref: admin.firestore.DocumentReference;
          data: any;
          initialQty: number;
          remainingQty: number;
          variantsCopy: any[] | null;
        }
      >();

      for (const prodId of uniqueProductIds) {
        const ref = this.firestore.collection(FIRESTORE_COLLECTIONS.PRODUCTS).doc(prodId);
        const snap = await tx.get(ref);
        const dbProd = snap.data();
        if (!dbProd || dbProd.deletedAt) {
          throw new BadRequestException(`Product "${prodId}" is no longer available`);
        }
        if (params.channel === 'ONLINE' && !isProductStorefrontVisible(dbProd)) {
          throw new BadRequestException(`Product "${dbProd.name || prodId}" is not available for online purchase`);
        }
        txProductMap.set(prodId, {
          ref,
          data: dbProd,
          initialQty: Number(dbProd.stockQty || 0),
          remainingQty: Number(dbProd.stockQty || 0),
          variantsCopy: Array.isArray(dbProd.variants)
            ? dbProd.variants.map((v: any) => (v && typeof v === 'object' ? { ...v } : v))
            : null,
        });
      }

      // Re-verify promo code usage limit & expiry atomically inside the transaction
      let promoRefToIncrement: admin.firestore.DocumentReference | null = null;
      let txPromoDoc: any = null;
      if (appliedPromoId) {
        const promoRef = this.firestore.collection(FIRESTORE_COLLECTIONS.PROMO_CODES).doc(appliedPromoId);
        const promoSnap = await tx.get(promoRef);
        const promoDoc = promoSnap.data();
        const promoActive =
          promoDoc && (promoDoc.status === 'ACTIVE' || (promoDoc.status === undefined && promoDoc.isActive === true));
        if (!promoActive) {
          throw new BadRequestException('Promo code is no longer active');
        }
        const promoExpiry = promoDoc.endsAt || promoDoc.expiresAt;
        if (promoExpiry && new Date(promoExpiry).getTime() < Date.now()) {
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
        txPromoDoc = promoDoc;
      }

      // Read POS terminal inside transaction (reads must precede writes in Firestore)
      let terminalRefToUpdate: admin.firestore.DocumentReference | null = null;
      if (params.channel === 'POS' && params.terminalId) {
        const tRef = this.firestore.collection(FIRESTORE_COLLECTIONS.POS_TERMINALS).doc(params.terminalId);
        const tSnap = await tx.get(tRef);
        if (tSnap.exists && tSnap.data()?.storeId === store.id) {
          terminalRefToUpdate = tRef;
        }
      }

      for (const item of params.items) {
        if (item.productId && txProductMap.has(item.productId)) {
          const entry = txProductMap.get(item.productId)!;
          const dbProd = entry.data;
          if (!dbProd.freeDelivery) {
            allItemsFreeDelivery = false;
          }

          // Match variant if specified and present on product
          let matchedVariant: any = null;
          if (entry.variantsCopy && entry.variantsCopy.length > 0 && (item.variantId || item.size || item.color)) {
            matchedVariant = entry.variantsCopy.find((v: any) => {
              if (!v || typeof v !== 'object') return false;
              if (item.variantId && String(v.id || '') === String(item.variantId)) return true;
              const sizeMatch =
                !item.size ||
                String(v.size || v.attribute || '').trim().toLowerCase() === item.size.trim().toLowerCase();
              const colorMatch =
                !item.color ||
                String(v.color || '').trim().toLowerCase() === item.color.trim().toLowerCase();
              return (item.size || item.color) && sizeMatch && colorMatch;
            });
            if (matchedVariant && matchedVariant.stockQty !== undefined && matchedVariant.stockQty !== null) {
              const vStock = Number(matchedVariant.stockQty);
              if (vStock < item.quantity) {
                throw new BadRequestException(
                  `Insufficient variant stock for "${dbProd.name}" (available: ${vStock})`,
                );
              }
              matchedVariant.stockQty = vStock - item.quantity;
            }
          }

          if (entry.remainingQty < item.quantity) {
            throw new BadRequestException(
              `Insufficient stock for "${dbProd.name}" (available: ${entry.remainingQty})`,
            );
          }
          entry.remainingQty -= item.quantity;

          const baseCatalogPrice =
            matchedVariant && matchedVariant.price !== undefined && matchedVariant.price !== null && matchedVariant.price !== ''
              ? Number(matchedVariant.price)
              : Number(dbProd.price);
          const promoPct = Number(dbProd.promoDiscountPercent || 0);
          const unitPrice =
            promoPct > 0 ? Math.round(baseCatalogPrice * (1 - promoPct / 100)) : baseCatalogPrice;
          const lineTotal = unitPrice * item.quantity;
          subtotal += lineTotal;

          resolvedItems.push({
            productId: item.productId,
            variantId: item.variantId || matchedVariant?.id || null,
            nameSnapshot: dbProd.name,
            skuSnapshot: matchedVariant?.sku || dbProd.sku,
            sizeSnapshot: item.size || matchedVariant?.size || matchedVariant?.attribute || null,
            colorSnapshot: item.color || matchedVariant?.color || null,
            quantity: item.quantity,
            unitPrice,
            taxAmount: dbProd.taxExempt ? 0 : Math.round(lineTotal * vatRate),
            total: lineTotal,
          });
        } else {
          if (params.channel === 'ONLINE') {
            throw new BadRequestException(
              `Product "${item.title}" was not found in store catalog; client-supplied prices are not accepted on storefront orders`,
            );
          }
          if (typeof item.unitPrice !== 'number' || item.unitPrice < 0) {
            throw new BadRequestException(`Product "${item.title}" was not found in store catalog`);
          }
          allItemsFreeDelivery = false;
          const lineTotal = item.unitPrice * item.quantity;
          subtotal += lineTotal;
          resolvedItems.push({
            productId: null,
            variantId: item.variantId || null,
            nameSnapshot: item.title,
            skuSnapshot: item.sku || `SKU-${Date.now().toString().slice(-4)}`,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            taxAmount: Math.round(lineTotal * vatRate),
            total: lineTotal,
          });
        }
      }

      for (const [productId, entry] of txProductMap.entries()) {
        stockUpdates.push({
          ref: entry.ref,
          productId,
          nextQty: entry.remainingQty,
          previousQty: entry.initialQty,
          ...(entry.variantsCopy ? { variants: entry.variantsCopy } : {}),
        });
      }

      // Recompute promo discount authoritatively inside transaction from actual subtotal
      let txPromoDiscount = 0;
      let promoIsFreeShipping = false;
      if (txPromoDoc) {
        if (txPromoDoc.minOrderAmount && subtotal < Number(txPromoDoc.minOrderAmount)) {
          throw new BadRequestException(`Minimum order amount for promo code is ${txPromoDoc.minOrderAmount}`);
        }
        if (txPromoDoc.discountType === 'PERCENTAGE') {
          txPromoDiscount = Math.round((subtotal * Number(txPromoDoc.discountValue || 0)) / 100);
        } else if (txPromoDoc.discountType === 'FIXED_AMOUNT') {
          txPromoDiscount = Math.min(subtotal, Number(txPromoDoc.discountValue || 0));
        } else if (txPromoDoc.discountType === 'FREE_SHIPPING') {
          promoIsFreeShipping = true;
        }
        if (txPromoDoc.maxDiscountAmount) {
          txPromoDiscount = Math.min(txPromoDiscount, Number(txPromoDoc.maxDiscountAmount));
        }
      }

      const manualDiscount = params.manualDiscount ? Math.min(subtotal, params.manualDiscount) : 0;
      const discountAmount = Math.min(subtotal, manualDiscount + txPromoDiscount);
      const taxableBase = Math.max(0, subtotal - discountAmount);

      // Compute server-authoritative shipping & COD fees for ONLINE orders
      let shippingFee = 0;
      let codFee = 0;
      let deliveryZoneId: string | null = null;
      let deliveryZoneName: string | null = null;
      let estimatedDelivery: string | null = null;

      if (
        params.channel === 'ONLINE' &&
        (store.fulfillmentConfig || params.deliveryZoneId || params.shippingAddressDetails?.governorate || params.deliveryMethod === 'PICKUP')
      ) {
        const shipping = calculateStorefrontShippingAndPayments({
          store,
          subtotalAfterDiscount: taxableBase,
          allItemsFreeDelivery,
          promoIsFreeShipping,
          deliveryMethod: params.deliveryMethod,
          deliveryZoneId: params.deliveryZoneId,
          governorate: params.shippingAddressDetails?.governorate,
          shippingAddress: params.shippingAddress,
          paymentMethod: params.paymentMethod,
        });
        const selectedMethod = shipping.availablePaymentMethods.find(
          (m) => m.id.toLowerCase() === params.paymentMethod.trim().toLowerCase(),
        );
        if (selectedMethod && !selectedMethod.enabled) {
          throw new BadRequestException(
            selectedMethod.reason || `Payment method "${params.paymentMethod}" is not enabled for this store`,
          );
        }
        shippingFee = shipping.shippingFee;
        codFee = shipping.codFee;
        deliveryZoneId = shipping.zoneId;
        deliveryZoneName = shipping.zoneName;
        estimatedDelivery = shipping.eta;
      }

      const taxAmount = Math.round(taxableBase * vatRate);
      const totalAmount = taxableBase + taxAmount + shippingFee + codFee;
      const commissionEarned = Math.round((totalAmount * Number(store.commissionRate || 5)) / 100);
      const pmLower = params.paymentMethod.toLowerCase();
      const isCash = pmLower === 'cash' || pmLower.includes('cash on delivery') || pmLower === 'cod';
      const isManualTransfer = pmLower.includes('instapay') || pmLower.includes('bank transfer');
      const gatewayFee = isCash || isManualTransfer ? 0 : Math.round(totalAmount * 0.015);
      const amountTendered = params.amountTendered ?? totalAmount;
      const changeDue = Math.max(0, amountTendered - totalAmount);

      const now = new Date().toISOString();
      const orderRef = this.firestore.collection(FIRESTORE_COLLECTIONS.TRANSACTIONS).doc();
      const prefix = params.channel === 'POS' ? 'POS' : 'ORD';
      const orderNumber = `${prefix}-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;

      const orderDoc = {
        id: orderRef.id,
        orderNumber,
        storeId: store.id,
        terminalId: params.terminalId || null,
        shiftId: params.shiftId || null,
        cashierName: params.cashierName || null,
        channel: params.channel,
        status: params.initialStatus,
        paymentMethod: params.paymentMethod,
        paymentStatus: params.channel === 'POS' ? PaymentStatus.CAPTURED : PaymentStatus.PENDING,
        ...(isManualTransfer
          ? {
              manualTransferStatus: 'PENDING_VERIFICATION',
              manualTransferReference: params.manualTransferReference || null,
              manualTransferProofUrl: params.manualTransferProofUrl || null,
            }
          : {}),
        currency: store.currency || 'EGP',
        subtotal,
        discountAmount,
        shippingFee,
        codFee,
        taxAmount,
        totalAmount,
        commissionEarned,
        gatewayFee,
        amountTendered,
        changeDue,
        customerId: params.customerId || null,
        customerName: params.customerName,
        customerEmail: params.customerEmail || null,
        customerPhone: params.customerPhone || null,
        shippingAddress: params.shippingAddress || null,
        shippingAddressDetails: params.shippingAddressDetails || null,
        deliveryMethod: params.deliveryMethod || (params.channel === 'ONLINE' ? 'DELIVERY' : 'IN_STORE'),
        deliveryZoneId,
        deliveryZoneName,
        estimatedDelivery,
        giftMessage: params.giftMessage || null,
        notes: params.notes || null,
        ...(params.guestAccessTokenHash ? { guestAccessTokenHash: params.guestAccessTokenHash } : {}),
        statusHistory: [{ status: params.initialStatus, at: now }],
        items: resolvedItems,
        createdAt: now,
        updatedAt: now,
      };

      // Atomic writes inside Firestore transaction
      for (const upd of stockUpdates) {
        tx.update(upd.ref, {
          stockQty: upd.nextQty,
          ...(upd.variants ? { variants: upd.variants } : {}),
          updatedAt: now,
        });
        if (params.channel === 'ONLINE' && upd.previousQty !== upd.nextQty) {
          const mvRef = this.firestore.collection(FIRESTORE_COLLECTIONS.INVENTORY_MOVEMENTS).doc();
          tx.set(mvRef, {
            id: mvRef.id,
            storeId: store.id,
            productId: upd.productId,
            type: 'SALE',
            channel: 'ONLINE',
            quantityDelta: upd.nextQty - upd.previousQty,
            previousQty: upd.previousQty,
            newQty: upd.nextQty,
            referenceId: orderRef.id,
            referenceNumber: orderNumber,
            createdAt: now,
          });
        }
      }
      tx.set(orderRef, orderDoc);

      const storeRef = this.firestore.collection(FIRESTORE_COLLECTIONS.STORES).doc(store.id);
      tx.update(storeRef, {
        orders30d: admin.firestore.FieldValue.increment(1),
        gmv30d: admin.firestore.FieldValue.increment(totalAmount),
        updatedAt: now,
      });

      if (terminalRefToUpdate) {
        tx.update(terminalRefToUpdate, {
          todayOrders: admin.firestore.FieldValue.increment(1),
          todaySales: admin.firestore.FieldValue.increment(totalAmount),
          updatedAt: now,
        });
      }

      if (promoRefToIncrement) {
        tx.update(promoRefToIncrement, { usedCount: admin.firestore.FieldValue.increment(1) });
      }

      return orderDoc;
    }).then(async (orderDoc) => {
      if (this.cache) {
        await this.cache.delByPrefix('storefront:');
      }
      return orderDoc;
    });
  }

  async trackPublicOrder(orderNumber: string, opts?: { phone?: string; token?: string }) {
    const clean = orderNumber.trim();
    const order =
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, 'orderNumber', clean)) ||
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, clean));
    if (!order) throw new NotFoundException('Order not found');

    const normalizedInputPhone = (opts?.phone || '').replace(/\D+/g, '');
    const normalizedOrderPhone = String(order.customerPhone || '').replace(/\D+/g, '');
    const phoneMatches =
      Boolean(normalizedInputPhone) &&
      Boolean(normalizedOrderPhone) &&
      normalizedOrderPhone.endsWith(normalizedInputPhone.slice(-9));
    const tokenMatches =
      Boolean(opts?.token) &&
      Boolean(order.guestAccessTokenHash) &&
      sha256Hex(opts!.token!.trim()) === order.guestAccessTokenHash;
    const verifiedOwner = phoneMatches || tokenMatches;

    return {
      id: order.id,
      orderNumber: order.orderNumber || order.id,
      storeId: order.storeId,
      channel: order.channel,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      manualTransferStatus: order.manualTransferStatus || null,
      currency: order.currency || 'EGP',
      subtotal: order.subtotal,
      discountAmount: order.discountAmount || 0,
      shippingFee: order.shippingFee || 0,
      codFee: order.codFee || 0,
      taxAmount: order.taxAmount || 0,
      totalAmount: order.totalAmount,
      deliveryMethod: order.deliveryMethod || 'DELIVERY',
      deliveryZoneName: order.deliveryZoneName || null,
      estimatedDelivery: order.estimatedDelivery || null,
      trackingNumber: order.trackingNumber || null,
      trackingUrl: order.trackingUrl || null,
      statusHistory: Array.isArray(order.statusHistory)
        ? order.statusHistory
        : [{ status: order.status, at: order.createdAt }],
      verifiedOwner,
      items: (order.items || []).map((i: any) => ({
        productId: i.productId || null,
        nameSnapshot: i.nameSnapshot,
        sizeSnapshot: i.sizeSnapshot || null,
        colorSnapshot: i.colorSnapshot || null,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        total: i.total,
      })),
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }

  async listStoreCustomers(storeId: string) {
    const orders = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 500,
    });
    const map = new Map<string, any>();
    for (const o of orders) {
      const key = (o.customerPhone || o.customerEmail || o.customerName || 'guest').toLowerCase();
      const prev = map.get(key) || {
        id: key,
        name: o.customerName || 'Walk-in Guest',
        email: o.customerEmail || null,
        phone: o.customerPhone || null,
        ordersCount: 0,
        totalSpent: 0,
        lastOrderAt: o.createdAt || null,
      };
      prev.ordersCount += 1;
      prev.totalSpent += Number(o.totalAmount || 0);
      if (o.createdAt && (!prev.lastOrderAt || String(o.createdAt) > String(prev.lastOrderAt))) {
        prev.lastOrderAt = o.createdAt;
      }
      map.set(key, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }

  async updateStatus(storeId: string, orderId: string, status: OrderStatus) {
    const existing = await this.getOrder(storeId, orderId);
    const prevStatus = String(existing.status || '').toUpperCase();
    const nextStatus = String(status).toUpperCase();
    const terminalStatuses = new Set<string>([OrderStatus.CANCELLED, OrderStatus.RETURNED]);

    if (terminalStatuses.has(prevStatus) && !terminalStatuses.has(nextStatus)) {
      throw new BadRequestException(`Cannot transition order from ${prevStatus} back to ${nextStatus}`);
    }

    const shouldRestock = !terminalStatuses.has(prevStatus) && terminalStatuses.has(nextStatus);

    if (shouldRestock) {
      const now = new Date().toISOString();
      await this.firestore.runTransaction(async (tx) => {
        const orderRef = this.firestore.collection(FIRESTORE_COLLECTIONS.TRANSACTIONS).doc(existing.id);
        const storeRef = this.firestore.collection(FIRESTORE_COLLECTIONS.STORES).doc(storeId);
        const storeSnap = await tx.get(storeRef);
        const storeData = storeSnap.data() || {};

        // Aggregate quantities to restore per catalog productId
        const restockMap = new Map<string, number>();
        for (const item of existing.items || []) {
          if (item.productId) {
            restockMap.set(item.productId, (restockMap.get(item.productId) || 0) + Number(item.quantity || 0));
          }
        }

        const prodSnaps: Array<{ ref: admin.firestore.DocumentReference; nextQty: number }> = [];
        for (const [prodId, qty] of restockMap.entries()) {
          const prodRef = this.firestore.collection(FIRESTORE_COLLECTIONS.PRODUCTS).doc(prodId);
          const pSnap = await tx.get(prodRef);
          if (pSnap.exists && !pSnap.data()?.deletedAt) {
            prodSnaps.push({ ref: prodRef, nextQty: Number(pSnap.data()?.stockQty || 0) + qty });
          }
        }

        tx.update(orderRef, {
          status,
          ...(nextStatus === OrderStatus.RETURNED ? { paymentStatus: PaymentStatus.REFUNDED } : {}),
          updatedAt: now,
        });
        for (const p of prodSnaps) {
          tx.update(p.ref, { stockQty: p.nextQty, updatedAt: now });
        }
        if (storeSnap.exists) {
          tx.update(storeRef, {
            orders30d: Math.max(0, Number(storeData.orders30d || 0) - 1),
            gmv30d: Math.max(0, Number(storeData.gmv30d || 0) - Number(existing.totalAmount || 0)),
            updatedAt: now,
          });
        }
      });
      if (this.cache) {
        await this.cache.delByPrefix('storefront:');
      }
    } else {
      await this.firestore.update(FIRESTORE_COLLECTIONS.TRANSACTIONS, existing.id, { status });
    }

    if (existing.customerEmail && this.mail) {
      void this.mail.sendOrderStatusEmail({
        to: existing.customerEmail,
        customerName: existing.customerName || 'Customer',
        orderNumber: existing.orderNumber || existing.id,
        status: String(status),
      });
    }
    return this.firestore.getById(FIRESTORE_COLLECTIONS.TRANSACTIONS, existing.id);
  }

  async deleteOrder(storeId: string, orderId: string) {
    const existing = await this.getOrder(storeId, orderId);
    await this.firestore.delete(FIRESTORE_COLLECTIONS.TRANSACTIONS, existing.id);
    return { deleted: true, id: existing.id };
  }
}

