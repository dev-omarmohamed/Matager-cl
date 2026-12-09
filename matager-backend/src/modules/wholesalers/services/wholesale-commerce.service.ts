import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import {
  AccountStatus,
  FIRESTORE_COLLECTIONS,
  PaymentStatus,
  UserRole,
} from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { KashierService } from '../../payments/kashier.service';
import { normalizeSearchText } from '../../storefront/utils/arabic-search.util';
import {
  MarketplaceNotificationType,
  WholesaleDeliveryModel,
  WholesaleDisputeCategory,
  WholesaleDisputeStatus,
  WholesaleOfferStatus,
  WholesaleOrderStatus,
  WholesalePaymentMethod,
  WholesaleProductStatus,
} from '../wholesalers.enums';
import {
  SupplierDeliveryZone,
  WholesaleCart,
  WholesaleCartItem,
  WholesaleDispute,
  WholesaleOffer,
  WholesaleOrder,
  WholesaleOrderItem,
  WholesaleProduct,
  WholesaleReview,
  WholesalerProfile,
} from '../wholesalers.types';
import {
  calculateMarketplaceCommission,
  calculateWholesaleTax,
  isOfferActiveForBuyer,
  resolveWholesaleLinePricing,
  roundMoney,
  validateWholesaleQuantity,
} from '../utils/wholesale-pricing.util';
import {
  ALLOWED_WHOLESALE_ORDER_TRANSITIONS,
  DEFAULT_SUPPLIER_DELIVERY_ZONES,
} from '../utils/marketplace-defaults.util';
import { MarketplaceConfigService } from './marketplace-config.service';
import { MarketplaceNotificationsService } from './marketplace-notifications.service';

@Injectable()
export class WholesaleCommerceService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly configService: MarketplaceConfigService,
    private readonly notifications: MarketplaceNotificationsService,
    private readonly kashier?: KashierService,
  ) {}

  private async verifyStoreAccess(user: AuthenticatedUser, storeId: string): Promise<{
    id: string;
    name: string;
    ownerId?: string;
  }> {
    const clean = storeId.replace(/^store_/, '').trim();
    const store =
      (await this.firestore.getById<Record<string, unknown>>(FIRESTORE_COLLECTIONS.STORES, storeId)) ||
      (await this.firestore.findOne<Record<string, unknown>>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', clean));
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');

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
        throw new ForbiddenException('Not authorized to access wholesale cart/orders for this store');
      }
    }
    return {
      id: String(store.id),
      name: String(store.name || store.id),
      ownerId: String(store.ownerId || store.owner_id || ''),
    };
  }

  private resolveSupplierShipping(
    supplier: WholesalerProfile,
    governorate: string | undefined,
    deliveryModel: WholesaleDeliveryModel,
    subtotal: number,
  ): { shippingFee: number; zoneName: string; etaDays: string; codAllowed: boolean } {
    if (deliveryModel === WholesaleDeliveryModel.BUYER_PICKUP) {
      return { shippingFee: 0, zoneName: 'Supplier Warehouse Pickup', etaDays: 'Same day / By arrangement', codAllowed: true };
    }
    if (deliveryModel === WholesaleDeliveryModel.NEGOTIATED) {
      return { shippingFee: 0, zoneName: 'Negotiated Freight', etaDays: 'Per supplier agreement', codAllowed: true };
    }

    const zones: SupplierDeliveryZone[] =
      Array.isArray(supplier.deliveryZones) && supplier.deliveryZones.length > 0
        ? supplier.deliveryZones
        : DEFAULT_SUPPLIER_DELIVERY_ZONES;

    const normGov = normalizeSearchText(governorate || 'cairo');
    const matched =
      zones.find((z) =>
        (z.governorates || []).some((g) => normalizeSearchText(g) === normGov || normalizeSearchText(g).includes(normGov)),
      ) || zones[0];

    const freeApplied =
      typeof matched.freeDeliveryThreshold === 'number' &&
      matched.freeDeliveryThreshold > 0 &&
      subtotal >= matched.freeDeliveryThreshold;

    return {
      shippingFee: freeApplied ? 0 : roundMoney(matched.fee),
      zoneName: matched.name,
      etaDays: matched.etaDays,
      codAllowed: matched.codAllowed !== false,
    };
  }

  // ── CART ──────────────────────────────────────────────────────────────────────

  private async getOrCreateCartDoc(storeId: string, userId: string): Promise<WholesaleCart> {
    const cartId = `cart_${storeId}`;
    const existing = await this.firestore.getById<WholesaleCart>(
      FIRESTORE_COLLECTIONS.WHOLESALE_CARTS,
      cartId,
    );
    if (existing) return existing;
    return this.firestore.set<WholesaleCart>(
      FIRESTORE_COLLECTIONS.WHOLESALE_CARTS,
      cartId,
      { id: cartId, storeId, userId, items: [], updatedAt: new Date().toISOString() },
      true,
    );
  }

  async getEnrichedCart(
    user: AuthenticatedUser,
    storeId: string,
    governorate?: string,
    deliveryModel: WholesaleDeliveryModel = WholesaleDeliveryModel.SUPPLIER_DELIVERY,
  ) {
    const store = await this.verifyStoreAccess(user, storeId);
    const [cart, config] = await Promise.all([
      this.getOrCreateCartDoc(store.id, user.id),
      this.configService.getConfig(),
    ]);

    const supplierGroups = new Map<
      string,
      {
        supplier: {
          id: string;
          name: string;
          nameAr: string;
          minOrderValue: number;
          paymentTerms: string;
          verified: boolean;
          pickupAvailable: boolean;
          acceptedPaymentMethods: WholesalePaymentMethod[];
        };
        items: Array<Record<string, unknown>>;
        subtotal: number;
        discountAmount: number;
        shippingFee: number;
        shippingZone: string;
        etaDays: string;
        taxRate: number;
        taxAmount: number;
        totalAmount: number;
        minOrderValueMet: boolean;
        issues: string[];
      }
    >();

    const nowMs = Date.now();
    for (const ci of cart.items || []) {
      const [supplier, product] = await Promise.all([
        this.firestore.getById<WholesalerProfile>(FIRESTORE_COLLECTIONS.WHOLESALERS, ci.wholesalerId),
        this.firestore.getById<WholesaleProduct>(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, ci.productId),
      ]);
      if (!supplier || !product) continue;

      const variant = ci.variantId
        ? (product.variants || []).find((v) => v.id === ci.variantId) || null
        : null;

      let activeOffer: WholesaleOffer | null = null;
      if (ci.offerId) {
        const fetchedOffer = await this.firestore.getById<WholesaleOffer>(
          FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS,
          ci.offerId,
        );
        if (isOfferActiveForBuyer(fetchedOffer, store.id, nowMs)) {
          activeOffer = fetchedOffer;
        }
      } else {
        const offers = await this.firestore.query<WholesaleOffer>(
          FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS,
          {
            filters: [
              { field: 'productId', op: '==', value: product.id },
              { field: 'status', op: '==', value: WholesaleOfferStatus.ACTIVE },
            ],
            limit: 5,
          },
        );
        activeOffer = offers.find((o) => isOfferActiveForBuyer(o, store.id, nowMs)) || null;
      }

      const pricing = resolveWholesaleLinePricing({
        product,
        variant,
        qty: ci.quantity,
        activeOffer,
        buyerStoreId: store.id,
        nowMs,
      });

      const availableStock = Number(variant ? variant.stock : product.stock || 0);
      const itemIssues: string[] = [];
      if (product.status !== WholesaleProductStatus.PUBLISHED && product.status !== 'active') {
        itemIssues.push('Product is no longer active');
      }
      if (ci.quantity < pricing.effectiveMoq) {
        itemIssues.push(`Minimum order quantity is ${pricing.effectiveMoq}`);
      }
      if (pricing.stepMultiple > 1 && ci.quantity % pricing.stepMultiple !== 0) {
        itemIssues.push(`Quantity must be a multiple of ${pricing.stepMultiple}`);
      }
      if (ci.quantity > availableStock) {
        itemIssues.push(`Only ${availableStock} available in stock`);
      }

      let group = supplierGroups.get(supplier.id);
      if (!group) {
        group = {
          supplier: {
            id: supplier.id,
            name: supplier.name,
            nameAr: supplier.nameAr || supplier.name,
            minOrderValue: Number(supplier.minOrderValue || 0),
            paymentTerms: supplier.paymentTerms || 'Cash on Delivery / Bank Transfer',
            verified: supplier.verificationStatus === 'APPROVED',
            pickupAvailable: Boolean(supplier.pickupAvailable),
            acceptedPaymentMethods:
              Array.isArray(supplier.acceptedPaymentMethods) && supplier.acceptedPaymentMethods.length > 0
                ? supplier.acceptedPaymentMethods
                : config.enabledPaymentMethods,
          },
          items: [],
          subtotal: 0,
          discountAmount: 0,
          shippingFee: 0,
          shippingZone: '',
          etaDays: '',
          taxRate: 0,
          taxAmount: 0,
          totalAmount: 0,
          minOrderValueMet: true,
          issues: [],
        };
        supplierGroups.set(supplier.id, group);
      }

      group.items.push({
        itemKey: ci.itemKey,
        productId: product.id,
        variantId: variant?.id || null,
        variantName: variant?.name || null,
        sku: variant?.sku || product.sku,
        name: product.name,
        nameAr: product.nameAr || product.name,
        imageUrl: product.imageUrl || null,
        unit: product.unit || 'carton',
        unitsPerPack: pricing.unitsPerPack,
        stepMultiple: pricing.stepMultiple,
        moq: pricing.effectiveMoq,
        availableStock,
        quantity: ci.quantity,
        baseUnitPrice: pricing.baseUnitPrice,
        appliedUnitPrice: pricing.appliedUnitPrice,
        pricingSource: pricing.pricingSource,
        appliedOfferId: pricing.appliedOfferId,
        discountPerUnit: pricing.discountPerUnit,
        lineSubtotal: pricing.lineSubtotal,
        issues: itemIssues,
      });

      group.subtotal = roundMoney(group.subtotal + pricing.lineSubtotal);
      group.discountAmount = roundMoney(group.discountAmount + pricing.discountPerUnit * ci.quantity);
      if (itemIssues.length > 0) group.issues.push(...itemIssues);
    }

    const groups = Array.from(supplierGroups.values()).map((g) => {
      const supObj = {
        deliveryZones: undefined,
      } as unknown as WholesalerProfile;
      const ship = this.resolveSupplierShipping(supObj, governorate, deliveryModel, g.subtotal);
      const { taxRate, taxAmount } = calculateWholesaleTax(g.subtotal, config);
      const minOrderValueMet = g.subtotal >= g.supplier.minOrderValue;
      if (!minOrderValueMet) {
        g.issues.push(
          `Minimum order value for ${g.supplier.name} is ${g.supplier.minOrderValue} EGP`,
        );
      }
      return {
        ...g,
        shippingFee: ship.shippingFee,
        shippingZone: ship.zoneName,
        etaDays: ship.etaDays,
        taxRate,
        taxAmount,
        totalAmount: roundMoney(g.subtotal + ship.shippingFee + taxAmount),
        minOrderValueMet,
      };
    });

    return {
      storeId: store.id,
      groups,
      summary: {
        supplierCount: groups.length,
        itemCount: (cart.items || []).length,
        subtotal: roundMoney(groups.reduce((s, g) => s + g.subtotal, 0)),
        discountAmount: roundMoney(groups.reduce((s, g) => s + g.discountAmount, 0)),
        shippingFee: roundMoney(groups.reduce((s, g) => s + g.shippingFee, 0)),
        taxAmount: roundMoney(groups.reduce((s, g) => s + g.taxAmount, 0)),
        grandTotal: roundMoney(groups.reduce((s, g) => s + g.totalAmount, 0)),
        currency: 'EGP',
        canCheckout: groups.length > 0 && groups.every((g) => g.issues.length === 0),
        enabledPaymentMethods: config.enabledPaymentMethods,
        kashierConfigured: Boolean(this.kashier?.isConfigured),
      },
    };
  }

  async addOrUpdateCartItem(
    user: AuthenticatedUser,
    dto: {
      storeId: string;
      productId: string;
      variantId?: string;
      quantity: number;
      offerId?: string;
    },
  ) {
    const store = await this.verifyStoreAccess(user, dto.storeId);
    const product = await this.firestore.getById<WholesaleProduct>(
      FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
      dto.productId,
    );
    if (!product || (product.status !== WholesaleProductStatus.PUBLISHED && product.status !== 'active')) {
      throw new NotFoundException('Wholesale product is unavailable');
    }

    const variant = dto.variantId
      ? (product.variants || []).find((v) => v.id === dto.variantId) || null
      : null;
    const availableStock = Number(variant ? variant.stock : product.stock || 0);
    const moq = Math.max(1, Number(variant ? variant.moq : product.moq || 1));

    validateWholesaleQuantity({
      qty: dto.quantity,
      moq,
      stepMultiple: product.stepMultiple,
      maxOrderQty: product.maxOrderQty,
      availableStock,
      productName: product.name,
    });

    const cart = await this.getOrCreateCartDoc(store.id, user.id);
    const itemKey = `${product.id}::${variant?.id || 'base'}`;
    const nextItems: WholesaleCartItem[] = [...(cart.items || [])];
    const idx = nextItems.findIndex((i) => i.itemKey === itemKey);

    const newItem: WholesaleCartItem = {
      itemKey,
      wholesalerId: product.wholesalerId,
      productId: product.id,
      variantId: variant?.id || null,
      sku: variant?.sku || product.sku,
      quantity: dto.quantity,
      offerId: dto.offerId || null,
      addedAt: new Date().toISOString(),
    };

    if (idx >= 0) nextItems[idx] = newItem;
    else nextItems.push(newItem);

    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_CARTS, cart.id, {
      items: nextItems,
      updatedAt: new Date().toISOString(),
    });

    return this.getEnrichedCart(user, store.id);
  }

  async removeCartItem(user: AuthenticatedUser, storeId: string, itemKey: string) {
    const store = await this.verifyStoreAccess(user, storeId);
    const cart = await this.getOrCreateCartDoc(store.id, user.id);
    const nextItems = (cart.items || []).filter((i) => i.itemKey !== itemKey);
    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_CARTS, cart.id, {
      items: nextItems,
      updatedAt: new Date().toISOString(),
    });
    return this.getEnrichedCart(user, store.id);
  }

  async clearCart(user: AuthenticatedUser, storeId: string) {
    const store = await this.verifyStoreAccess(user, storeId);
    const cart = await this.getOrCreateCartDoc(store.id, user.id);
    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_CARTS, cart.id, {
      items: [],
      updatedAt: new Date().toISOString(),
    });
    return { cleared: true };
  }

  // ── MULTI-SUPPLIER CHECKOUT ──────────────────────────────────────────────────

  async checkoutCart(
    user: AuthenticatedUser,
    dto: {
      storeId: string;
      paymentMethod: WholesalePaymentMethod;
      deliveryModel: WholesaleDeliveryModel;
      deliveryAddress: WholesaleOrder['deliveryAddress'];
      idempotencyKey?: string;
    },
  ) {
    const store = await this.verifyStoreAccess(user, dto.storeId);
    const config = await this.configService.getConfig();

    if (!config.enabledPaymentMethods.includes(dto.paymentMethod)) {
      throw new BadRequestException(`Payment method ${dto.paymentMethod} is not enabled`);
    }

    if (dto.idempotencyKey) {
      const existingIdem = await this.firestore.getById<{ checkoutId: string; orderIds: string[] }>(
        FIRESTORE_COLLECTIONS.WHOLESALE_IDEMPOTENCY,
        `${store.id}_${dto.idempotencyKey}`,
      );
      if (existingIdem) {
        const orders = await Promise.all(
          existingIdem.orderIds.map((id) =>
            this.firestore.getById<WholesaleOrder>(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, id),
          ),
        );
        return {
          checkoutId: existingIdem.checkoutId,
          idempotentReplay: true,
          orders: orders.filter(Boolean),
        };
      }
    }

    const cart = await this.getOrCreateCartDoc(store.id, user.id);
    if (!cart.items || cart.items.length === 0) {
      throw new BadRequestException('Wholesale cart is empty');
    }

    // Group items by supplier and perform authoritative server validation
    const itemsBySupplier = new Map<string, WholesaleCartItem[]>();
    for (const item of cart.items) {
      const list = itemsBySupplier.get(item.wholesalerId) || [];
      list.push(item);
      itemsBySupplier.set(item.wholesalerId, list);
    }

    const checkoutId = `chk_${Date.now().toString(36).toUpperCase()}`;
    const createdOrders: WholesaleOrder[] = [];
    const nowMs = Date.now();

    for (const [wholesalerId, supplierItems] of itemsBySupplier.entries()) {
      const supplier = await this.firestore.getById<WholesalerProfile>(
        FIRESTORE_COLLECTIONS.WHOLESALERS,
        wholesalerId,
      );
      if (!supplier || supplier.status !== 'active') {
        throw new BadRequestException(`Supplier ${wholesalerId} is currently unavailable`);
      }

      const orderItems: WholesaleOrderItem[] = [];
      let subtotal = 0;
      let discountAmount = 0;
      let primaryCategory: string | null = null;

      for (const ci of supplierItems) {
        const product = await this.firestore.getById<WholesaleProduct>(
          FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
          ci.productId,
        );
        if (!product || (product.status !== WholesaleProductStatus.PUBLISHED && product.status !== 'active')) {
          throw new BadRequestException(`Product ${ci.sku} is no longer available`);
        }
        if (!primaryCategory) primaryCategory = product.category;

        const variant = ci.variantId
          ? (product.variants || []).find((v) => v.id === ci.variantId) || null
          : null;
        const availableStock = Number(variant ? variant.stock : product.stock || 0);

        let activeOffer: WholesaleOffer | null = null;
        if (ci.offerId) {
          const fetched = await this.firestore.getById<WholesaleOffer>(
            FIRESTORE_COLLECTIONS.WHOLESALE_OFFERS,
            ci.offerId,
          );
          if (isOfferActiveForBuyer(fetched, store.id, nowMs)) activeOffer = fetched;
        }

        const pricing = resolveWholesaleLinePricing({
          product,
          variant,
          qty: ci.quantity,
          activeOffer,
          buyerStoreId: store.id,
          nowMs,
        });

        validateWholesaleQuantity({
          qty: ci.quantity,
          moq: pricing.effectiveMoq,
          stepMultiple: pricing.stepMultiple,
          maxOrderQty: product.maxOrderQty,
          availableStock,
          productName: product.name,
        });

        // Deduct supplier inventory
        if (variant && Array.isArray(product.variants)) {
          const updatedVariants = product.variants.map((v) =>
            v.id === variant.id ? { ...v, stock: Math.max(0, Number(v.stock) - ci.quantity) } : v,
          );
          await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, product.id, {
            variants: updatedVariants,
            orderCount: Number(product.orderCount || 0) + 1,
          });
        } else {
          await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, product.id, {
            stock: Math.max(0, Number(product.stock) - ci.quantity),
            orderCount: Number(product.orderCount || 0) + 1,
          });
        }

        orderItems.push({
          productId: product.id,
          variantId: variant?.id || null,
          sku: variant?.sku || product.sku,
          name: product.name,
          nameAr: product.nameAr || product.name,
          imageUrl: product.imageUrl || null,
          quantity: ci.quantity,
          fulfilledQty: 0,
          receivedQty: 0,
          unit: product.unit || 'carton',
          unitsPerPack: pricing.unitsPerPack,
          baseUnitPrice: pricing.baseUnitPrice,
          appliedUnitPrice: pricing.appliedUnitPrice,
          pricingSource: pricing.pricingSource,
          offerId: pricing.appliedOfferId,
          lineSubtotal: pricing.lineSubtotal,
          mappedStoreProductId: null,
        });

        subtotal = roundMoney(subtotal + pricing.lineSubtotal);
        discountAmount = roundMoney(discountAmount + pricing.discountPerUnit * ci.quantity);
      }

      if (subtotal < Number(supplier.minOrderValue || 0)) {
        throw new BadRequestException(
          `Minimum order value for ${supplier.name} is ${supplier.minOrderValue} EGP`,
        );
      }

      const ship = this.resolveSupplierShipping(
        supplier,
        dto.deliveryAddress.governorate,
        dto.deliveryModel,
        subtotal,
      );
      if (dto.paymentMethod === WholesalePaymentMethod.COD && !ship.codAllowed) {
        throw new BadRequestException(
          `Cash on Delivery is not supported by ${supplier.name} for ${dto.deliveryAddress.governorate}`,
        );
      }

      const { taxRate, taxAmount } = calculateWholesaleTax(subtotal, config);
      const totalAmount = roundMoney(subtotal + ship.shippingFee + taxAmount);
      const { commissionRate, commissionAmount, supplierPayableAmount } =
        calculateMarketplaceCommission({
          subtotal,
          config,
          supplierCommissionOverride: supplier.commissionRateOverride,
          categoryId: primaryCategory,
        });

      const orderNumber = `B2B-${Date.now().toString(36).toUpperCase()}-${createdOrders.length + 1}`;
      const initialStatus =
        dto.paymentMethod === WholesalePaymentMethod.COD
          ? WholesaleOrderStatus.PENDING_CONFIRMATION
          : WholesaleOrderStatus.AWAITING_PAYMENT;

      const order = (await this.firestore.create<Omit<WholesaleOrder, 'id'>>(
        FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
        {
          orderNumber,
          checkoutId,
          rfqId: null,
          quotationId: null,
          buyerUserId: user.id,
          buyerStoreId: store.id,
          buyerStoreName: store.name,
          wholesalerId: supplier.id,
          wholesalerName: supplier.name,
          items: orderItems,
          subtotal,
          discountAmount,
          shippingFee: ship.shippingFee,
          taxRate,
          taxAmount,
          totalAmount,
          commissionRate,
          commissionAmount,
          supplierPayableAmount,
          currency: 'EGP',
          status: initialStatus,
          paymentMethod: dto.paymentMethod,
          paymentStatus: PaymentStatus.PENDING,
          deliveryModel: dto.deliveryModel,
          deliveryAddress: dto.deliveryAddress,
          shipments: [],
          timeline: [
            {
              status: initialStatus,
              actorId: user.id,
              actorRole: user.role,
              note: 'Wholesale order placed',
              timestamp: new Date().toISOString(),
            },
          ],
          receivedIntoInventory: false,
        },
      )) as WholesaleOrder;

      createdOrders.push(order);

      if (supplier.userId) {
        await this.notifications.notify({
          recipientUserId: supplier.userId,
          recipientRole: 'SUPPLIER',
          type: MarketplaceNotificationType.ORDER_PLACED,
          title: `New Wholesale Order ${order.orderNumber}`,
          titleAr: `طلب جملة جديد رقم ${order.orderNumber}`,
          body: `${store.name} placed an order totaling ${order.totalAmount} EGP.`,
          bodyAr: `قام ${store.name} بإنشاء طلب جملة بإجمالي ${order.totalAmount} ج.م.`,
          href: '/wholesaler?tab=orders',
          entityId: order.id,
        });
      }
    }

    const grandTotal = roundMoney(createdOrders.reduce((s, o) => s + o.totalAmount, 0));
    await this.firestore.set(
      FIRESTORE_COLLECTIONS.WHOLESALE_CHECKOUTS,
      checkoutId,
      {
        id: checkoutId,
        buyerStoreId: store.id,
        buyerUserId: user.id,
        orderIds: createdOrders.map((o) => o.id),
        grandTotal,
        currency: 'EGP',
        paymentMethod: dto.paymentMethod,
        createdAt: new Date().toISOString(),
      },
      true,
    );

    if (dto.idempotencyKey) {
      await this.firestore.set(
        FIRESTORE_COLLECTIONS.WHOLESALE_IDEMPOTENCY,
        `${store.id}_${dto.idempotencyKey}`,
        { checkoutId, orderIds: createdOrders.map((o) => o.id) },
        true,
      );
    }

    // Clear cart after successful checkout
    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_CARTS, cart.id, {
      items: [],
      updatedAt: new Date().toISOString(),
    });

    // If Kashier payment requested and configured, create checkout session for the checkout
    let paymentSession: { checkoutUrl: string; orderId: string } | null = null;
    if (dto.paymentMethod === WholesalePaymentMethod.KASHIER && this.kashier?.isConfigured) {
      const session = this.kashier.createCheckoutSession({
        orderId: checkoutId,
        amount: grandTotal,
        currency: 'EGP',
        customerReference: store.id,
      });
      paymentSession = { checkoutUrl: session.checkoutUrl, orderId: checkoutId };
    }

    return {
      checkoutId,
      grandTotal,
      currency: 'EGP',
      orders: createdOrders,
      paymentSession,
    };
  }

  // ── ORDERS, PAYMENTS, FULFILLMENT & INVENTORY RECEIVING ─────────────────────

  async listBuyerOrders(user: AuthenticatedUser, storeId: string) {
    const store = await this.verifyStoreAccess(user, storeId);
    const orders = await this.firestore.query<WholesaleOrder>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      { filters: [{ field: 'buyerStoreId', op: '==', value: store.id }], limit: 150 },
    );
    return orders.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async listSupplierOrders(user: AuthenticatedUser, wholesalerId: string) {
    const supplier = await this.firestore.getById<WholesalerProfile>(
      FIRESTORE_COLLECTIONS.WHOLESALERS,
      wholesalerId,
    );
    if (!supplier) throw new NotFoundException('Supplier not found');
    if (user.role !== UserRole.SUPER_ADMIN && supplier.userId !== user.id) {
      throw new ForbiddenException('Not authorized to view this supplier orders');
    }
    const orders = await this.firestore.query<WholesaleOrder>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      { filters: [{ field: 'wholesalerId', op: '==', value: supplier.id }], limit: 150 },
    );
    return orders.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async submitBankTransferProof(
    user: AuthenticatedUser,
    orderId: string,
    payload: { reference: string; proofUrl?: string },
  ) {
    const order = await this.firestore.getById<WholesaleOrder>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      orderId,
    );
    if (!order) throw new NotFoundException('Wholesale order not found');
    await this.verifyStoreAccess(user, order.buyerStoreId);

    const timeline = [
      ...(order.timeline || []),
      {
        status: WholesaleOrderStatus.PAYMENT_PENDING,
        actorId: user.id,
        actorRole: user.role,
        note: `Bank transfer proof submitted (Ref: ${payload.reference})`,
        timestamp: new Date().toISOString(),
      },
    ];

    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, order.id, {
      status: WholesaleOrderStatus.PAYMENT_PENDING,
      paymentReference: payload.reference,
      paymentProofUrl: payload.proofUrl || null,
      timeline,
    });
    return this.firestore.getById<WholesaleOrder>(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, order.id);
  }

  async updateOrderStatus(
    user: AuthenticatedUser,
    orderId: string,
    dto: {
      status: WholesaleOrderStatus;
      note?: string;
      shipment?: {
        carrier?: string;
        trackingNumber?: string;
        driverPhone?: string;
        items?: Array<{ sku: string; quantity: number }>;
      };
    },
  ): Promise<WholesaleOrder> {
    const order = await this.firestore.getById<WholesaleOrder>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      orderId,
    );
    if (!order) throw new NotFoundException('Wholesale order not found');

    const supplier = await this.firestore.getById<WholesalerProfile>(
      FIRESTORE_COLLECTIONS.WHOLESALERS,
      order.wholesalerId,
    );
    const isAdmin = user.role === UserRole.SUPER_ADMIN;
    const isSupplier = Boolean(supplier && supplier.userId === user.id);
    const isBuyer = order.buyerUserId === user.id || (user.storeIds || []).includes(order.buyerStoreId);

    if (!isAdmin && !isSupplier && !isBuyer) {
      throw new ForbiddenException('Not authorized to update this wholesale order');
    }

    // Buyers can only request cancellation, confirm delivery/completion, or request return
    if (
      isBuyer &&
      !isAdmin &&
      !isSupplier &&
      ![
        WholesaleOrderStatus.CANCELLATION_REQUESTED,
        WholesaleOrderStatus.COMPLETED,
        WholesaleOrderStatus.RETURN_REQUESTED,
      ].includes(dto.status)
    ) {
      throw new ForbiddenException('Buyers cannot perform this order status transition');
    }

    const allowed = ALLOWED_WHOLESALE_ORDER_TRANSITIONS[order.status] || [];
    if (!isAdmin && !allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid order transition from ${order.status} to ${dto.status}`,
      );
    }

    const now = new Date().toISOString();
    const updates: Record<string, unknown> = {
      status: dto.status,
      timeline: [
        ...(order.timeline || []),
        {
          status: dto.status,
          actorId: user.id,
          actorRole: user.role,
          note: dto.note || null,
          timestamp: now,
        },
      ],
    };

    if (dto.status === WholesaleOrderStatus.PAID) {
      updates.paymentStatus = PaymentStatus.CAPTURED;
    } else if (dto.status === WholesaleOrderStatus.REFUNDED) {
      updates.paymentStatus = PaymentStatus.REFUNDED;
    }

    if (dto.shipment) {
      const shipmentRecord = {
        id: `shp_${Date.now().toString(36)}`,
        carrier: dto.shipment.carrier || 'Supplier Fleet',
        trackingNumber: dto.shipment.trackingNumber || '',
        driverPhone: dto.shipment.driverPhone || '',
        dispatchedAt: now,
        deliveredAt: dto.status === WholesaleOrderStatus.DELIVERED ? now : null,
        items:
          dto.shipment.items && dto.shipment.items.length > 0
            ? dto.shipment.items
            : order.items.map((i) => ({ sku: i.sku, quantity: i.quantity })),
        notes: dto.note || '',
      };
      updates.shipments = [...(order.shipments || []), shipmentRecord];
    }

    // Restock supplier catalog on cancellation if previously deducted
    if (dto.status === WholesaleOrderStatus.CANCELLED && order.status !== WholesaleOrderStatus.CANCELLED) {
      for (const item of order.items || []) {
        const prod = await this.firestore.getById<WholesaleProduct>(
          FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
          item.productId,
        );
        if (prod) {
          await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, prod.id, {
            stock: Number(prod.stock || 0) + Number(item.quantity || 0),
          });
        }
      }
    }

    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, order.id, updates);

    const recipientUserId = isSupplier ? order.buyerUserId : supplier?.userId;
    if (recipientUserId && recipientUserId !== user.id) {
      await this.notifications.notify({
        recipientUserId,
        recipientRole: isSupplier ? 'BUYER' : 'SUPPLIER',
        type: MarketplaceNotificationType.ORDER_STATUS_UPDATED,
        title: `Order ${order.orderNumber} updated to ${dto.status}`,
        titleAr: `تم تحديث حالة الطلب ${order.orderNumber} إلى ${dto.status}`,
        body: dto.note || `Order status changed from ${order.status} to ${dto.status}.`,
        bodyAr: dto.note || `تغيرت حالة الطلب من ${order.status} إلى ${dto.status}.`,
        href: isSupplier ? '/marketplace/orders' : '/wholesaler?tab=orders',
        entityId: order.id,
      });
    }

    return (await this.firestore.getById<WholesaleOrder>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      order.id,
    ))!;
  }

  /**
   * Matager Ecosystem Integration:
   * Receives a DELIVERED/COMPLETED wholesale order into the buyer's Matager Store
   * Product Catalog & Inventory, applying unitsPerPack conversion and recording
   * auditable InventoryMovement entries — without overwriting existing retail prices.
   */
  async receiveOrderIntoStoreInventory(
    user: AuthenticatedUser,
    orderId: string,
    payload: {
      branchId?: string;
      mappings?: Array<{
        sku: string;
        targetStoreProductId?: string;
        retailPrice?: number;
        receivedQty?: number;
      }>;
    },
  ) {
    const order = await this.firestore.getById<WholesaleOrder>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      orderId,
    );
    if (!order) throw new NotFoundException('Wholesale order not found');
    const store = await this.verifyStoreAccess(user, order.buyerStoreId);

    if (
      order.status !== WholesaleOrderStatus.DELIVERED &&
      order.status !== WholesaleOrderStatus.COMPLETED
    ) {
      throw new BadRequestException(
        'Only DELIVERED or COMPLETED wholesale orders can be received into store inventory',
      );
    }
    if (order.receivedIntoInventory) {
      throw new BadRequestException('This wholesale order has already been received into inventory');
    }

    const mappingBySku = new Map(
      (payload.mappings || []).map((m) => [m.sku, m]),
    );

    const receivedSummary: Array<{
      sku: string;
      storeProductId: string;
      unitsAdded: number;
      createdNewProduct: boolean;
    }> = [];

    const updatedOrderItems: WholesaleOrderItem[] = [];

    for (const item of order.items || []) {
      const mapCfg = mappingBySku.get(item.sku);
      const packsReceived = Math.max(0, Number(mapCfg?.receivedQty ?? item.quantity));
      const unitsAdded = packsReceived * Math.max(1, Number(item.unitsPerPack || 1));
      const unitCost = roundMoney(item.appliedUnitPrice / Math.max(1, Number(item.unitsPerPack || 1)));

      let storeProduct: Record<string, unknown> | null = null;
      if (mapCfg?.targetStoreProductId) {
        storeProduct = await this.firestore.getById<Record<string, unknown>>(
          FIRESTORE_COLLECTIONS.PRODUCTS,
          mapCfg.targetStoreProductId,
        );
      }
      if (!storeProduct) {
        const bySku = await this.firestore.query<Record<string, unknown>>(
          FIRESTORE_COLLECTIONS.PRODUCTS,
          {
            filters: [
              { field: 'storeId', op: '==', value: store.id },
              { field: 'sku', op: '==', value: item.sku },
            ],
            limit: 1,
          },
        );
        storeProduct = bySku[0] || null;
      }

      let createdNewProduct = false;
      let targetProductId: string;
      let qtyBefore = 0;
      let qtyAfter = unitsAdded;

      if (storeProduct && storeProduct.storeId === store.id) {
        targetProductId = String(storeProduct.id);
        qtyBefore = Number(storeProduct.stockQty || 0);
        qtyAfter = qtyBefore + unitsAdded;
        // Never silently overwrite merchant's existing retail selling price
        await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCTS, targetProductId, {
          stockQty: qtyAfter,
          costPrice: unitCost,
          sourceWholesalerId: order.wholesalerId,
          sourceWholesaleProductId: item.productId,
        });
      } else {
        createdNewProduct = true;
        const retailPrice =
          mapCfg?.retailPrice && mapCfg.retailPrice > 0
            ? roundMoney(mapCfg.retailPrice)
            : roundMoney(unitCost * 1.25);
        const created = await this.firestore.create<Record<string, unknown>>(
          FIRESTORE_COLLECTIONS.PRODUCTS,
          {
            storeId: store.id,
            name: item.name,
            nameAr: item.nameAr || item.name,
            sku: item.sku,
            price: retailPrice,
            costPrice: unitCost,
            currency: order.currency || 'EGP',
            stockQty: unitsAdded,
            sellingChannel: 'BOTH',
            primaryImage: item.imageUrl || null,
            images: item.imageUrl ? [item.imageUrl] : [],
            unitOfMeasure: 'piece',
            isActive: true,
            sourceWholesalerId: order.wholesalerId,
            sourceWholesaleProductId: item.productId,
          },
        );
        targetProductId = String(created.id);
      }

      await this.firestore.create(FIRESTORE_COLLECTIONS.INVENTORY_MOVEMENTS, {
        storeId: store.id,
        branchId: payload.branchId || null,
        productId: targetProductId,
        variantId: null,
        type: 'WHOLESALE_RECEIPT',
        quantityDelta: unitsAdded,
        unitOfMeasure: 'piece',
        qtyBefore,
        qtyAfter,
        referenceId: order.id,
        referenceType: 'WHOLESALE_ORDER',
        employeeId: user.employeeId || null,
        reason: `Received from wholesale order ${order.orderNumber} (${packsReceived} × ${item.unitsPerPack})`,
      });

      receivedSummary.push({
        sku: item.sku,
        storeProductId: targetProductId,
        unitsAdded,
        createdNewProduct,
      });

      updatedOrderItems.push({
        ...item,
        receivedQty: packsReceived,
        mappedStoreProductId: targetProductId,
      });
    }

    const now = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, order.id, {
      items: updatedOrderItems,
      receivedIntoInventory: true,
      receivedAt: now,
      status: WholesaleOrderStatus.COMPLETED,
      timeline: [
        ...(order.timeline || []),
        {
          status: WholesaleOrderStatus.COMPLETED,
          actorId: user.id,
          actorRole: user.role,
          note: `Received ${receivedSummary.length} SKU(s) into Matager store inventory`,
          timestamp: now,
        },
      ],
    });

    return {
      orderId: order.id,
      receivedIntoInventory: true,
      receivedSummary,
    };
  }

  /**
   * Reorders a previous wholesale order by revalidating current price, stock, MOQ,
   * and supplier status before adding eligible items to the buyer's wholesale cart.
   */
  async reorderToCart(user: AuthenticatedUser, orderId: string) {
    const order = await this.firestore.getById<WholesaleOrder>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      orderId,
    );
    if (!order) throw new NotFoundException('Order not found');
    const store = await this.verifyStoreAccess(user, order.buyerStoreId);

    const added: string[] = [];
    const skipped: Array<{ sku: string; reason: string }> = [];

    for (const item of order.items || []) {
      try {
        await this.addOrUpdateCartItem(user, {
          storeId: store.id,
          productId: item.productId,
          variantId: item.variantId || undefined,
          quantity: item.quantity,
        });
        added.push(item.sku);
      } catch (err) {
        skipped.push({
          sku: item.sku,
          reason: err instanceof Error ? err.message : 'Item unavailable',
        });
      }
    }

    const cart = await this.getEnrichedCart(user, store.id);
    return { added, skipped, cart };
  }

  // ── FAVORITES, REVIEWS, DISPUTES & BUYER ANALYTICS ───────────────────────────

  async toggleFavorite(
    user: AuthenticatedUser,
    dto: { storeId: string; targetType: 'PRODUCT' | 'SUPPLIER'; targetId: string },
  ) {
    const store = await this.verifyStoreAccess(user, dto.storeId);
    const favId = `${store.id}_${dto.targetType}_${dto.targetId}`;
    const existing = await this.firestore.getById<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.WHOLESALE_FAVORITES,
      favId,
    );
    if (existing) {
      await this.firestore.delete(FIRESTORE_COLLECTIONS.WHOLESALE_FAVORITES, favId);
      return { saved: false, targetId: dto.targetId };
    }
    await this.firestore.set(
      FIRESTORE_COLLECTIONS.WHOLESALE_FAVORITES,
      favId,
      {
        id: favId,
        storeId: store.id,
        userId: user.id,
        targetType: dto.targetType,
        targetId: dto.targetId,
        createdAt: new Date().toISOString(),
      },
      true,
    );
    return { saved: true, targetId: dto.targetId };
  }

  async listFavorites(user: AuthenticatedUser, storeId: string) {
    const store = await this.verifyStoreAccess(user, storeId);
    return this.firestore.query(FIRESTORE_COLLECTIONS.WHOLESALE_FAVORITES, {
      filters: [{ field: 'storeId', op: '==', value: store.id }],
      limit: 200,
    });
  }

  async submitReview(
    user: AuthenticatedUser,
    dto: {
      orderId: string;
      productId?: string;
      overallRating: number;
      qualityRating: number;
      accuracyRating: number;
      packagingRating: number;
      deliveryRating: number;
      communicationRating: number;
      comment: string;
    },
  ): Promise<WholesaleReview> {
    const order = await this.firestore.getById<WholesaleOrder>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      dto.orderId,
    );
    if (!order) throw new NotFoundException('Order not found');
    const store = await this.verifyStoreAccess(user, order.buyerStoreId);

    if (
      order.status !== WholesaleOrderStatus.DELIVERED &&
      order.status !== WholesaleOrderStatus.COMPLETED
    ) {
      throw new BadRequestException('Only delivered or completed orders can be reviewed');
    }

    const existing = await this.firestore.query<WholesaleReview>(
      FIRESTORE_COLLECTIONS.WHOLESALE_REVIEWS,
      {
        filters: [
          { field: 'orderId', op: '==', value: order.id },
          { field: 'buyerStoreId', op: '==', value: store.id },
        ],
        limit: 1,
      },
    );
    if (existing.length > 0) {
      throw new BadRequestException('You have already reviewed this order');
    }

    const review = (await this.firestore.create<Omit<WholesaleReview, 'id'>>(
      FIRESTORE_COLLECTIONS.WHOLESALE_REVIEWS,
      {
        orderId: order.id,
        buyerStoreId: store.id,
        buyerStoreName: store.name,
        buyerUserId: user.id,
        wholesalerId: order.wholesalerId,
        productId: dto.productId || null,
        overallRating: Math.min(5, Math.max(1, dto.overallRating)),
        qualityRating: Math.min(5, Math.max(1, dto.qualityRating)),
        accuracyRating: Math.min(5, Math.max(1, dto.accuracyRating)),
        packagingRating: Math.min(5, Math.max(1, dto.packagingRating)),
        deliveryRating: Math.min(5, Math.max(1, dto.deliveryRating)),
        communicationRating: Math.min(5, Math.max(1, dto.communicationRating)),
        comment: dto.comment.trim(),
        status: 'APPROVED',
      },
    )) as WholesaleReview;

    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, order.id, {
      buyerReviewed: true,
    });

    return review;
  }

  async openDispute(
    user: AuthenticatedUser,
    dto: {
      orderId: string;
      category: WholesaleDisputeCategory;
      description: string;
      requestedResolution: string;
      evidenceUrls?: string[];
    },
  ): Promise<WholesaleDispute> {
    const order = await this.firestore.getById<WholesaleOrder>(
      FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS,
      dto.orderId,
    );
    if (!order) throw new NotFoundException('Order not found');

    const supplier = await this.firestore.getById<WholesalerProfile>(
      FIRESTORE_COLLECTIONS.WHOLESALERS,
      order.wholesalerId,
    );
    const isSupplier = Boolean(supplier && supplier.userId === user.id);
    if (!isSupplier) {
      await this.verifyStoreAccess(user, order.buyerStoreId);
    }

    const disputeNumber = `DSP-${Date.now().toString(36).toUpperCase()}`;
    const dispute = (await this.firestore.create<Omit<WholesaleDispute, 'id'>>(
      FIRESTORE_COLLECTIONS.WHOLESALE_DISPUTES,
      {
        disputeNumber,
        orderId: order.id,
        orderNumber: order.orderNumber,
        buyerStoreId: order.buyerStoreId,
        buyerUserId: order.buyerUserId,
        wholesalerId: order.wholesalerId,
        openedByRole: isSupplier ? 'SUPPLIER' : 'BUYER',
        openedByUserId: user.id,
        category: dto.category,
        description: dto.description.trim(),
        requestedResolution: dto.requestedResolution.trim(),
        evidenceUrls: dto.evidenceUrls || [],
        status: WholesaleDisputeStatus.OPEN,
      },
    )) as WholesaleDispute;

    const otherUserId = isSupplier ? order.buyerUserId : supplier?.userId;
    if (otherUserId) {
      await this.notifications.notify({
        recipientUserId: otherUserId,
        recipientRole: isSupplier ? 'BUYER' : 'SUPPLIER',
        type: MarketplaceNotificationType.DISPUTE_OPENED,
        title: `Dispute Opened (${disputeNumber})`,
        titleAr: `تم فتح نزاع (${disputeNumber})`,
        body: `A dispute was opened on order ${order.orderNumber}.`,
        bodyAr: `تم فتح نزاع على الطلب رقم ${order.orderNumber}.`,
        href: isSupplier ? '/marketplace/orders' : '/wholesaler?tab=orders',
        entityId: dispute.id,
      });
    }

    return dispute;
  }

  async listBuyerDisputes(user: AuthenticatedUser, storeId: string) {
    const store = await this.verifyStoreAccess(user, storeId);
    return this.firestore.query<WholesaleDispute>(FIRESTORE_COLLECTIONS.WHOLESALE_DISPUTES, {
      filters: [{ field: 'buyerStoreId', op: '==', value: store.id }],
      limit: 100,
    });
  }

  async getBuyerPurchasingAnalytics(user: AuthenticatedUser, storeId: string) {
    const store = await this.verifyStoreAccess(user, storeId);
    const [orders, rfqs, favorites] = await Promise.all([
      this.firestore.query<WholesaleOrder>(FIRESTORE_COLLECTIONS.WHOLESALE_ORDERS, {
        filters: [{ field: 'buyerStoreId', op: '==', value: store.id }],
        limit: 500,
      }),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.WHOLESALE_RFQS, {
        filters: [{ field: 'buyerStoreId', op: '==', value: store.id }],
        limit: 200,
      }),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.WHOLESALE_FAVORITES, {
        filters: [{ field: 'storeId', op: '==', value: store.id }],
        limit: 200,
      }),
    ]);

    const validOrders = orders.filter(
      (o) => o.status !== WholesaleOrderStatus.CANCELLED && o.status !== WholesaleOrderStatus.REFUNDED,
    );
    const totalSpend = roundMoney(validOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0));
    const spendingBySupplierMap = new Map<string, { wholesalerId: string; name: string; total: number; orders: number }>();
    for (const o of validOrders) {
      const prev = spendingBySupplierMap.get(o.wholesalerId) || {
        wholesalerId: o.wholesalerId,
        name: o.wholesalerName,
        total: 0,
        orders: 0,
      };
      prev.total = roundMoney(prev.total + Number(o.totalAmount || 0));
      prev.orders += 1;
      spendingBySupplierMap.set(o.wholesalerId, prev);
    }

    return {
      totalSpend,
      totalOrders: orders.length,
      outstandingOrders: orders.filter(
        (o) =>
          ![
            WholesaleOrderStatus.COMPLETED,
            WholesaleOrderStatus.CANCELLED,
            WholesaleOrderStatus.REFUNDED,
          ].includes(o.status),
      ).length,
      completedOrders: orders.filter(
        (o) =>
          o.status === WholesaleOrderStatus.DELIVERED || o.status === WholesaleOrderStatus.COMPLETED,
      ).length,
      activeRfqs: rfqs.filter((r) =>
        ['PUBLISHED', 'RECEIVING_QUOTATIONS', 'UNDER_NEGOTIATION'].includes(String(r.status)),
      ).length,
      favoriteSuppliersCount: favorites.filter((f) => f.targetType === 'SUPPLIER').length,
      savedProductsCount: favorites.filter((f) => f.targetType === 'PRODUCT').length,
      averageOrderValue: validOrders.length > 0 ? roundMoney(totalSpend / validOrders.length) : 0,
      spendingBySupplier: Array.from(spendingBySupplierMap.values()).sort((a, b) => b.total - a.total),
    };
  }
}
