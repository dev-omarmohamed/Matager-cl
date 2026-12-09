import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FIRESTORE_COLLECTIONS, OrderStatus } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { sha256Hex } from '../../../common/utils/crypto.util';
import { OrdersService } from '../../orders/orders.service';
import { StorefrontResolverService } from './storefront-resolver.service';
import {
  isProductStorefrontVisible,
  sanitizePublicProduct,
} from '../utils/storefront-sanitizer.util';
import {
  CancelCustomerOrderDto,
  CartItemInputDto,
  CreateReturnRequestDto,
  CustomerAddressDto,
  UpdateCustomerProfileDto,
} from '../dto/storefront.dto';

export interface CartAdjustmentNotice {
  productId: string;
  type: 'REMOVED' | 'QUANTITY_CAPPED' | 'PRICE_UPDATED';
  message: string;
}

@Injectable()
export class StorefrontCustomerService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly resolver: StorefrontResolverService,
    private readonly ordersService: OrdersService,
  ) {}

  private cartDocId(storeId: string, userId: string): string {
    return `${storeId}_${userId}`;
  }

  private wishlistDocId(storeId: string, userId: string): string {
    return `${storeId}_${userId}`;
  }

  // ─── Customer Profile ──────────────────────────────────────────────

  async getProfile(userId: string) {
    const user = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, userId);
    if (!user) throw new NotFoundException('Customer account not found');
    return {
      id: user.id,
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || null,
      preferredLocale: user.preferredLocale || 'en',
      emailVerified: Boolean(user.emailVerified),
      createdAt: user.createdAt || null,
    };
  }

  async updateProfile(userId: string, dto: UpdateCustomerProfileDto) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, userId);
    if (!existing) throw new NotFoundException('Customer account not found');
    const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.phone !== undefined) patch.phone = dto.phone.trim();
    if (dto.preferredLocale !== undefined) patch.preferredLocale = dto.preferredLocale;
    await this.firestore.update(FIRESTORE_COLLECTIONS.USERS, userId, patch);
    return this.getProfile(userId);
  }

  // ─── Egyptian Address Book ─────────────────────────────────────────

  async listAddresses(storeKey: string, userId: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const all = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.CUSTOMER_ADDRESSES, {
      filters: [
        { field: 'storeId', op: '==', value: store.id },
        { field: 'userId', op: '==', value: userId },
      ],
      limit: 20,
    });
    return all.sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));
  }

  async createAddress(storeKey: string, userId: string, dto: CustomerAddressDto) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const existing = await this.listAddresses(storeKey, userId);
    const isDefault = dto.isDefault ?? existing.length === 0;

    if (isDefault) {
      for (const addr of existing) {
        if (addr.isDefault) {
          await this.firestore.update(FIRESTORE_COLLECTIONS.CUSTOMER_ADDRESSES, addr.id, {
            isDefault: false,
          });
        }
      }
    }

    return this.firestore.create(FIRESTORE_COLLECTIONS.CUSTOMER_ADDRESSES, {
      storeId: store.id,
      userId,
      label: dto.label?.trim() || 'Home',
      recipientName: dto.recipientName.trim(),
      phone: dto.phone.trim(),
      governorate: dto.governorate.trim(),
      city: dto.city.trim(),
      district: dto.district?.trim() || null,
      street: dto.street.trim(),
      building: dto.building?.trim() || null,
      floor: dto.floor?.trim() || null,
      apartment: dto.apartment?.trim() || null,
      landmark: dto.landmark?.trim() || null,
      instructions: dto.instructions?.trim() || null,
      isDefault,
    });
  }

  async updateAddress(
    storeKey: string,
    userId: string,
    addressId: string,
    dto: Partial<CustomerAddressDto>,
  ) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const existing = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.CUSTOMER_ADDRESSES,
      addressId,
    );
    if (!existing || existing.storeId !== store.id || existing.userId !== userId) {
      throw new NotFoundException('Address not found');
    }

    if (dto.isDefault) {
      const all = await this.listAddresses(storeKey, userId);
      for (const addr of all) {
        if (addr.id !== addressId && addr.isDefault) {
          await this.firestore.update(FIRESTORE_COLLECTIONS.CUSTOMER_ADDRESSES, addr.id, {
            isDefault: false,
          });
        }
      }
    }

    const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    for (const [k, v] of Object.entries(dto)) {
      if (v !== undefined) patch[k] = typeof v === 'string' ? v.trim() : v;
    }
    await this.firestore.update(FIRESTORE_COLLECTIONS.CUSTOMER_ADDRESSES, addressId, patch);
    return this.firestore.getById(FIRESTORE_COLLECTIONS.CUSTOMER_ADDRESSES, addressId);
  }

  async deleteAddress(storeKey: string, userId: string, addressId: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const existing = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.CUSTOMER_ADDRESSES,
      addressId,
    );
    if (!existing || existing.storeId !== store.id || existing.userId !== userId) {
      throw new NotFoundException('Address not found');
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.CUSTOMER_ADDRESSES, addressId);
    return { deleted: true, id: addressId };
  }

  // ─── Persistent Cart & Guest-to-Auth Merge ─────────────────────────

  private async revalidateCartItems(
    storeId: string,
    currency: string,
    items: CartItemInputDto[],
  ) {
    const notices: CartAdjustmentNotice[] = [];
    const hydrated: Array<{
      productId: string;
      variantId: string | null;
      size: string | null;
      color: string | null;
      title: string;
      image: string | null;
      unitPrice: number;
      originalPrice: number | null;
      quantity: number;
      maxStock: number;
      lineTotal: number;
      currency: string;
    }> = [];

    for (const item of items) {
      const raw = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, item.productId);
      if (!raw || raw.storeId !== storeId || !isProductStorefrontVisible(raw)) {
        notices.push({
          productId: item.productId,
          type: 'REMOVED',
          message: 'An unavailable product was removed from your cart.',
        });
        continue;
      }

      const prod = sanitizePublicProduct(raw, currency);
      let matchedVariant = prod.variants.find((v) => {
        if (item.variantId && v.id === item.variantId) return true;
        const sizeMatch =
          !item.size ||
          String(v.size || v.attribute || '').toLowerCase() === item.size.toLowerCase();
        const colorMatch = !item.color || String(v.color || '').toLowerCase() === item.color.toLowerCase();
        return Boolean(item.size || item.color) && sizeMatch && colorMatch;
      });

      const maxStock = matchedVariant ? Math.min(prod.stockQty, matchedVariant.stockQty) : prod.stockQty;
      if (maxStock <= 0) {
        notices.push({
          productId: prod.id,
          type: 'REMOVED',
          message: `"${prod.name}" is out of stock and was removed from your cart.`,
        });
        continue;
      }

      const quantity = Math.min(item.quantity, maxStock);
      if (quantity < item.quantity) {
        notices.push({
          productId: prod.id,
          type: 'QUANTITY_CAPPED',
          message: `Quantity for "${prod.name}" was adjusted to ${quantity} based on current stock.`,
        });
      }

      const basePrice = matchedVariant?.price !== undefined ? matchedVariant.price : prod.price;
      const unitPrice =
        prod.promoDiscountPercent && prod.promoDiscountPercent > 0
          ? Math.round(basePrice * (1 - prod.promoDiscountPercent / 100))
          : basePrice;

      if (typeof item.unitPriceSnapshot === 'number' && Math.abs(item.unitPriceSnapshot - unitPrice) > 0.01) {
        notices.push({
          productId: prod.id,
          type: 'PRICE_UPDATED',
          message: `Price for "${prod.name}" updated to ${unitPrice} ${currency}.`,
        });
      }

      hydrated.push({
        productId: prod.id,
        variantId: matchedVariant?.id || item.variantId || null,
        size: item.size || matchedVariant?.size || matchedVariant?.attribute || null,
        color: item.color || matchedVariant?.color || null,
        title: prod.name,
        image: matchedVariant?.mainImage || matchedVariant?.imageUrl || prod.primaryImage || null,
        unitPrice,
        originalPrice: prod.originalPrice || null,
        quantity,
        maxStock,
        lineTotal: unitPrice * quantity,
        currency,
      });
    }

    const subtotal = hydrated.reduce((s, it) => s + it.lineTotal, 0);
    return { items: hydrated, subtotal, notices };
  }

  async getCart(storeKey: string, userId: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const doc = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.STOREFRONT_CARTS,
      this.cartDocId(store.id, userId),
    );
    const storedItems: CartItemInputDto[] = Array.isArray(doc?.items) ? doc.items : [];
    return this.revalidateCartItems(store.id, store.currency || 'EGP', storedItems);
  }

  async replaceCart(storeKey: string, userId: string, items: CartItemInputDto[]) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const validated = await this.revalidateCartItems(store.id, store.currency || 'EGP', items);
    await this.firestore.set(
      FIRESTORE_COLLECTIONS.STOREFRONT_CARTS,
      this.cartDocId(store.id, userId),
      {
        storeId: store.id,
        userId,
        items: validated.items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          size: i.size,
          color: i.color,
          quantity: i.quantity,
          unitPriceSnapshot: i.unitPrice,
        })),
        updatedAt: new Date().toISOString(),
      },
    );
    return validated;
  }

  async mergeGuestCart(storeKey: string, userId: string, guestItems: CartItemInputDto[]) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const doc = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.STOREFRONT_CARTS,
      this.cartDocId(store.id, userId),
    );
    const existingItems: CartItemInputDto[] = Array.isArray(doc?.items) ? doc.items : [];

    const mergedMap = new Map<string, CartItemInputDto>();
    const makeKey = (i: CartItemInputDto) =>
      `${i.productId}::${i.variantId || ''}::${(i.size || '').toLowerCase()}::${(i.color || '').toLowerCase()}`;

    for (const item of existingItems) {
      mergedMap.set(makeKey(item), { ...item });
    }
    for (const gItem of guestItems) {
      const k = makeKey(gItem);
      const prev = mergedMap.get(k);
      if (prev) {
        prev.quantity = Math.min(99, prev.quantity + gItem.quantity);
      } else {
        mergedMap.set(k, { ...gItem });
      }
    }

    return this.replaceCart(storeKey, userId, Array.from(mergedMap.values()));
  }

  // ─── Wishlist ──────────────────────────────────────────────────────

  async getWishlist(storeKey: string, userId: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const doc = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.STOREFRONT_WISHLISTS,
      this.wishlistDocId(store.id, userId),
    );
    const ids: string[] = Array.isArray(doc?.productIds) ? doc.productIds : [];
    const products = [];
    for (const pid of ids) {
      const raw = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, pid);
      if (raw && raw.storeId === store.id && isProductStorefrontVisible(raw)) {
        products.push(sanitizePublicProduct(raw, store.currency || 'EGP'));
      }
    }
    return { productIds: products.map((p) => p.id), products };
  }

  async addToWishlist(storeKey: string, userId: string, productId: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const raw = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, productId);
    if (!raw || raw.storeId !== store.id || !isProductStorefrontVisible(raw)) {
      throw new NotFoundException('Product not found');
    }
    const docId = this.wishlistDocId(store.id, userId);
    const doc = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STOREFRONT_WISHLISTS, docId);
    const next = Array.from(new Set([...(Array.isArray(doc?.productIds) ? doc.productIds : []), productId]));
    await this.firestore.set(FIRESTORE_COLLECTIONS.STOREFRONT_WISHLISTS, docId, {
      storeId: store.id,
      userId,
      productIds: next,
      updatedAt: new Date().toISOString(),
    });
    return { productIds: next };
  }

  async removeFromWishlist(storeKey: string, userId: string, productId: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const docId = this.wishlistDocId(store.id, userId);
    const doc = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STOREFRONT_WISHLISTS, docId);
    const next = (Array.isArray(doc?.productIds) ? doc.productIds : []).filter((id: string) => id !== productId);
    await this.firestore.set(FIRESTORE_COLLECTIONS.STOREFRONT_WISHLISTS, docId, {
      storeId: store.id,
      userId,
      productIds: next,
      updatedAt: new Date().toISOString(),
    });
    return { productIds: next };
  }

  async syncWishlist(storeKey: string, userId: string, guestProductIds: string[]) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const docId = this.wishlistDocId(store.id, userId);
    const doc = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STOREFRONT_WISHLISTS, docId);
    const combined = Array.from(
      new Set([...(Array.isArray(doc?.productIds) ? doc.productIds : []), ...guestProductIds]),
    ).slice(0, 100);
    await this.firestore.set(FIRESTORE_COLLECTIONS.STOREFRONT_WISHLISTS, docId, {
      storeId: store.id,
      userId,
      productIds: combined,
      updatedAt: new Date().toISOString(),
    });
    return this.getWishlist(storeKey, userId);
  }

  // ─── Customer Order History, Cancellation & Return Requests ────────

  async listCustomerOrders(storeKey: string, userId: string, userEmail?: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const allStoreOrders = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
      filters: [{ field: 'storeId', op: '==', value: store.id }],
      limit: 500,
    });

    const normEmail = (userEmail || '').trim().toLowerCase();
    return allStoreOrders
      .filter(
        (o) =>
          o.customerId === userId ||
          (normEmail && String(o.customerEmail || '').trim().toLowerCase() === normEmail),
      )
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .map((o) => {
        const { guestAccessTokenHash: _h, commissionEarned: _c, gatewayFee: _g, ...safe } = o;
        return safe;
      });
  }

  private assertOrderOwnership(
    order: Record<string, any>,
    opts: { userId?: string; userEmail?: string; guestAccessToken?: string; customerPhone?: string },
  ) {
    if (opts.userId && order.customerId === opts.userId) return;
    if (
      opts.userEmail &&
      order.customerEmail &&
      String(order.customerEmail).trim().toLowerCase() === opts.userEmail.trim().toLowerCase()
    ) {
      return;
    }
    if (
      opts.guestAccessToken &&
      order.guestAccessTokenHash &&
      sha256Hex(opts.guestAccessToken.trim()) === order.guestAccessTokenHash
    ) {
      return;
    }
    if (opts.customerPhone && order.customerPhone) {
      const a = opts.customerPhone.replace(/\D+/g, '');
      const b = String(order.customerPhone).replace(/\D+/g, '');
      if (a.length >= 9 && b.length >= 9 && b.endsWith(a.slice(-9))) {
        return;
      }
    }
    throw new ForbiddenException('You are not authorized to modify this order');
  }

  async cancelOrder(
    storeKey: string,
    orderNumber: string,
    dto: CancelCustomerOrderDto,
    caller?: { id?: string; email?: string },
  ) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    if (store.storefrontConfig?.allowCustomerCancellation === false) {
      throw new ForbiddenException('Self-service order cancellation is disabled for this store');
    }

    const order =
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, 'orderNumber', orderNumber.trim())) ||
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, orderNumber.trim()));
    if (!order || order.storeId !== store.id) {
      throw new NotFoundException('Order not found');
    }

    this.assertOrderOwnership(order, {
      userId: caller?.id,
      userEmail: caller?.email,
      guestAccessToken: dto.guestAccessToken,
      customerPhone: dto.customerPhone,
    });

    const currentStatus = String(order.status || '').toUpperCase();
    if (![OrderStatus.PENDING, OrderStatus.ACCEPTED].includes(currentStatus as OrderStatus)) {
      throw new BadRequestException(
        `Order in status "${currentStatus}" can no longer be cancelled directly. Please submit a return request after delivery.`,
      );
    }

    const updated = await this.ordersService.updateStatus(store.id, order.id, OrderStatus.CANCELLED);
    if (dto.reason?.trim()) {
      await this.firestore.update(FIRESTORE_COLLECTIONS.TRANSACTIONS, order.id, {
        cancellationReason: dto.reason.trim(),
        cancelledBy: caller?.id ? 'CUSTOMER' : 'GUEST',
      });
    }
    return { cancelled: true, orderNumber: order.orderNumber || order.id, status: updated?.status || 'CANCELLED' };
  }

  async createReturnRequest(
    storeKey: string,
    orderNumber: string,
    dto: CreateReturnRequestDto,
    caller?: { id?: string; email?: string },
  ) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const order =
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, 'orderNumber', orderNumber.trim())) ||
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, orderNumber.trim()));
    if (!order || order.storeId !== store.id) {
      throw new NotFoundException('Order not found');
    }

    this.assertOrderOwnership(order, {
      userId: caller?.id,
      userEmail: caller?.email,
      guestAccessToken: dto.guestAccessToken,
      customerPhone: dto.customerPhone,
    });

    const currentStatus = String(order.status || '').toUpperCase();
    if (![OrderStatus.DELIVERED, OrderStatus.COMPLETED].includes(currentStatus as OrderStatus)) {
      throw new BadRequestException('Return requests can only be submitted for delivered orders');
    }

    const returnWindowDays = Number(store.storefrontConfig?.returnWindowDays ?? 14);
    const orderDate = new Date(order.updatedAt || order.createdAt || Date.now()).getTime();
    if (returnWindowDays > 0 && Date.now() - orderDate > returnWindowDays * 86400000) {
      throw new BadRequestException(`Return window of ${returnWindowDays} days has expired`);
    }

    return this.firestore.create(FIRESTORE_COLLECTIONS.STOREFRONT_RETURNS, {
      storeId: store.id,
      orderId: order.id,
      orderNumber: order.orderNumber || order.id,
      userId: caller?.id || order.customerId || null,
      customerName: order.customerName || 'Customer',
      customerPhone: order.customerPhone || null,
      items: dto.items,
      reason: dto.reason.trim(),
      description: dto.description?.trim() || null,
      images: dto.images || [],
      status: 'PENDING',
      merchantNote: null,
    });
  }

  async listCustomerReturns(storeKey: string, userId: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const all = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.STOREFRONT_RETURNS, {
      filters: [
        { field: 'storeId', op: '==', value: store.id },
        { field: 'userId', op: '==', value: userId },
      ],
      limit: 50,
    });
    return all.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }
}
