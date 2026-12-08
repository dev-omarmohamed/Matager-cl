import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AccountStatus,
  FIRESTORE_COLLECTIONS,
  UserRole,
  WholesalerInquiryStatus,
} from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { MailService } from '../mail/mail.service';

export interface PriceTier {
  minQty: number;
  price: number;
}

@Injectable()
export class WholesalersService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly mail?: MailService,
  ) {}

  validateTiers(tiers: PriceTier[]): void {
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      if (t.minQty <= 0 || t.price <= 0) {
        throw new BadRequestException('Tier quantity and price must be greater than 0');
      }
      if (i > 0) {
        const prev = tiers[i - 1];
        if (t.minQty <= prev.minQty) {
          throw new BadRequestException('Tier quantities must be strictly ascending');
        }
        if (t.price >= prev.price) {
          throw new BadRequestException('Tier prices must be strictly descending');
        }
      }
    }
  }

  computeTierPrice(basePrice: number, tiers: PriceTier[], qty: number): number {
    if (!Array.isArray(tiers) || tiers.length === 0) return basePrice;
    const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
    let applicable = basePrice;
    for (const tier of sorted) {
      if (qty >= tier.minQty) applicable = tier.price;
    }
    return applicable;
  }

  async listWholesalers(storeKey?: string) {
    const all = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.WHOLESALERS, {
      filters: [{ field: 'status', op: '==', value: 'active' }],
      limit: 100,
    });

    const withProducts = await Promise.all(
      all.map(async (w) => {
        const products = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, {
          filters: [{ field: 'wholesalerId', op: '==', value: w.id }],
          limit: 100,
        });
        return { ...w, products };
      }),
    );

    if (!storeKey) return withProducts;

    const clean = storeKey.replace(/^store_/, '').trim();
    const store =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeKey)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', clean));

    if (!store) return [];

    const linked: Record<string, boolean> = store.linkedWholesalers || {};
    return withProducts.filter(
      (w) =>
        Boolean(linked[w.id]) ||
        (store.category && Array.isArray(w.categories) && w.categories.includes(store.category)),
    );
  }

  async getById(wholesalerKey: string) {
    const profile =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.WHOLESALERS, wholesalerKey)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.WHOLESALERS, 'legacyId', wholesalerKey));
    if (!profile) throw new NotFoundException('Wholesaler not found');

    const products = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, {
      filters: [{ field: 'wholesalerId', op: '==', value: profile.id }],
      limit: 200,
    });
    return { ...profile, products };
  }

  async upsertProduct(user: AuthenticatedUser, wholesalerKey: string, data: Record<string, any>) {
    const profile = await this.getById(wholesalerKey);
    if (user.role !== UserRole.SUPER_ADMIN && profile.userId !== user.id) {
      throw new ForbiddenException('You can only manage your own wholesaler catalog');
    }

    const tiers = (data.tiers || []) as PriceTier[];
    this.validateTiers(tiers);

    const prodId = `${profile.id}_${String(data.sku).trim().replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    return this.firestore.set(
      FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
      prodId,
      {
        id: prodId,
        wholesalerId: profile.id,
        sku: String(data.sku).trim(),
        name: String(data.name).trim(),
        nameAr: data.nameAr || data.name,
        imageUrl: data.imageUrl || null,
        category: data.category,
        basePrice: Number(data.basePrice),
        msrp: Number(data.msrp),
        moq: Number(data.moq),
        unit: data.unit || 'piece',
        tiers,
        stock: Number(data.stock),
        status: data.status || 'active',
        updatedAt: new Date().toISOString(),
      },
      true,
    );
  }

  async updateProfile(
    user: AuthenticatedUser,
    wholesalerKey: string,
    data: Record<string, unknown>,
  ) {
    const profile = await this.getById(wholesalerKey);
    if (user.role !== UserRole.SUPER_ADMIN && profile.userId !== user.id) {
      throw new ForbiddenException('You can only update your own wholesaler profile');
    }
    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALERS, profile.id, data);
    return this.getById(profile.id);
  }

  async deleteProduct(user: AuthenticatedUser, wholesalerKey: string, productId: string) {
    const profile = await this.getById(wholesalerKey);
    if (user.role !== UserRole.SUPER_ADMIN && profile.userId !== user.id) {
      throw new ForbiddenException('You can only manage your own wholesaler catalog');
    }
    const existing = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS,
      productId,
    );
    if (!existing || existing.wholesalerId !== profile.id) {
      throw new NotFoundException('Wholesale product not found');
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.WHOLESALER_PRODUCTS, existing.id);
    return { deleted: true, id: existing.id };
  }

  async createInquiry(
    user: AuthenticatedUser,
    data: {
      storeId: string;
      wholesalerId: string;
      productId?: string;
      sku: string;
      qty: number;
      note?: string;
    },
  ) {
    // Verify caller owns or belongs to data.storeId (prevent IDOR)
    const cleanStore = data.storeId.replace(/^store_/, '').trim();
    const store =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, data.storeId)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', cleanStore));
    if (!store || store.deletedAt) throw new NotFoundException('Store not found');
    if (user.role !== UserRole.SUPER_ADMIN && store.ownerId !== user.id && store.owner_id !== user.id) {
      const emp = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
        filters: [
          { field: 'storeId', op: '==', value: store.id },
          { field: 'userId', op: '==', value: user.id },
        ],
        limit: 1,
      });
      if (
        emp.length === 0 ||
        String(emp[0].status || '').toUpperCase() !== AccountStatus.ACTIVE
      ) {
        throw new ForbiddenException('You are not authorized to submit inquiries for this store');
      }
    }

    const wholesaler = await this.getById(data.wholesalerId);
    const product = (wholesaler.products || []).find(
      (p: any) => p.id === data.productId || p.sku === data.sku,
    );
    if (!product) throw new NotFoundException('Wholesale product not found');
    if (data.qty < Number(product.moq || 1)) {
      throw new BadRequestException(`Minimum order quantity for this product is ${product.moq}`);
    }

    const serverComputedPrice = this.computeTierPrice(
      Number(product.basePrice),
      (product.tiers || []) as PriceTier[],
      data.qty,
    );

    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.WHOLESALER_INQUIRIES, {
      storeId: store.id,
      storeName: store.name || null,
      wholesalerId: wholesaler.id,
      productId: product.id,
      productName: product.name || null,
      sku: product.sku,
      qty: data.qty,
      offeredPrice: serverComputedPrice,
      note: data.note || null,
      status: WholesalerInquiryStatus.NEW,
    });

    if (wholesaler.email && this.mail) {
      void this.mail.sendWholesaleInquiryEmail({
        to: wholesaler.email,
        wholesalerName: wholesaler.name || 'Wholesaler',
        wholesalerId: wholesaler.id,
        storeName: store.name || store.id,
        sku: product.sku,
        qty: data.qty,
        offeredPrice: serverComputedPrice,
        note: data.note,
      });
    }

    return created;
  }

  listStoreInquiries(storeId: string) {
    return this.firestore.query(FIRESTORE_COLLECTIONS.WHOLESALER_INQUIRIES, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 100,
    });
  }

  async listInquiries(user: AuthenticatedUser, wholesalerKey: string) {
    const profile = await this.getById(wholesalerKey);
    if (user.role !== UserRole.SUPER_ADMIN && profile.userId !== user.id) {
      throw new ForbiddenException('You can only view inquiries for your own wholesaler account');
    }
    return this.firestore.query(FIRESTORE_COLLECTIONS.WHOLESALER_INQUIRIES, {
      filters: [{ field: 'wholesalerId', op: '==', value: profile.id }],
      limit: 100,
    });
  }

  async updateInquiryStatus(
    user: AuthenticatedUser,
    inquiryId: string,
    status: WholesalerInquiryStatus,
  ) {
    const inquiry = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.WHOLESALER_INQUIRIES,
      inquiryId,
    );
    if (!inquiry) throw new NotFoundException('Inquiry not found');
    const profile = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.WHOLESALERS,
      inquiry.wholesalerId,
    );
    if (user.role !== UserRole.SUPER_ADMIN && profile?.userId !== user.id) {
      throw new ForbiddenException('Not authorized to update this inquiry');
    }
    await this.firestore.update(FIRESTORE_COLLECTIONS.WHOLESALER_INQUIRIES, inquiry.id, { status });
    return this.firestore.getById(FIRESTORE_COLLECTIONS.WHOLESALER_INQUIRIES, inquiry.id);
  }
}
