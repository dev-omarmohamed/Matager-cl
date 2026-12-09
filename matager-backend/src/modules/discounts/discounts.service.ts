import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';

@Injectable()
export class DiscountsService {
  constructor(private readonly firestore: FirestoreService) {}

  list(storeId: string) {
    return this.firestore.query(FIRESTORE_COLLECTIONS.PROMO_CODES, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 100,
    });
  }

  create(
    storeId: string,
    data: {
      code: string;
      title?: string;
      type?: 'percentage' | 'fixed' | 'free_shipping';
      value: number;
      maxUsage?: number;
      minOrderAmount?: number;
      expiresAt?: string;
    },
  ) {
    const discountType =
      data.type === 'fixed'
        ? 'FIXED_AMOUNT'
        : data.type === 'free_shipping'
          ? 'FREE_SHIPPING'
          : 'PERCENTAGE';

    return this.firestore.create(FIRESTORE_COLLECTIONS.PROMO_CODES, {
      storeId,
      code: data.code.trim().toUpperCase(),
      title: data.title || `${data.code.toUpperCase()} Promo`,
      discountType,
      discountValue: Number(data.value),
      usageLimit: data.maxUsage ?? 100,
      usedCount: 0,
      minOrderAmount: data.minOrderAmount ?? null,
      endsAt: data.expiresAt || null,
      expiresAt: data.expiresAt || null,
      status: 'ACTIVE',
      isActive: true,
    });
  }

  async validateCode(storeId: string, rawCode: string, subtotal: number) {
    const code = rawCode.trim().toUpperCase();
    const list = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PROMO_CODES, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'code', op: '==', value: code },
      ],
      limit: 1,
    });
    const promo = list[0];
    const isActive = promo && (promo.status === 'ACTIVE' || (promo.status === undefined && promo.isActive === true));
    if (!promo || !isActive) {
      throw new NotFoundException('Promo code is invalid or inactive');
    }
    const expiry = promo.endsAt || promo.expiresAt;
    if (expiry && new Date(expiry).getTime() < Date.now()) {
      throw new BadRequestException('Promo code has expired');
    }
    if (Number(promo.usedCount || 0) >= Number(promo.usageLimit || 100)) {
      throw new BadRequestException('Promo code usage limit reached');
    }
    if (promo.minOrderAmount && subtotal < Number(promo.minOrderAmount)) {
      throw new BadRequestException(`Minimum order amount is ${promo.minOrderAmount}`);
    }

    let discountAmount = 0;
    if (promo.discountType === 'PERCENTAGE') {
      discountAmount = Math.round((subtotal * Number(promo.discountValue)) / 100);
    } else if (promo.discountType === 'FIXED_AMOUNT') {
      discountAmount = Math.min(subtotal, Number(promo.discountValue));
    }
    if (promo.maxDiscountAmount) {
      discountAmount = Math.min(discountAmount, Number(promo.maxDiscountAmount));
    }

    return {
      valid: true,
      promoCodeId: promo.id,
      code: promo.code,
      discountType: promo.discountType,
      discountValue: Number(promo.discountValue),
      discountAmount,
    };
  }

  async update(
    storeId: string,
    discountId: string,
    data: {
      title?: string;
      type?: 'percentage' | 'fixed' | 'free_shipping';
      value?: number;
      maxUsage?: number;
      minOrderAmount?: number;
      expiresAt?: string;
      status?: string;
    },
  ) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PROMO_CODES, discountId);
    if (!existing || existing.storeId !== storeId) throw new NotFoundException('Discount not found');

    const patch: Record<string, unknown> = {};
    if (data.title !== undefined) patch.title = data.title;
    if (data.type !== undefined) {
      patch.discountType =
        data.type === 'fixed'
          ? 'FIXED_AMOUNT'
          : data.type === 'free_shipping'
            ? 'FREE_SHIPPING'
            : 'PERCENTAGE';
    }
    if (data.value !== undefined) patch.discountValue = Number(data.value);
    if (data.maxUsage !== undefined) patch.usageLimit = Number(data.maxUsage);
    if (data.minOrderAmount !== undefined) patch.minOrderAmount = Number(data.minOrderAmount);
    if (data.expiresAt !== undefined) {
      patch.endsAt = data.expiresAt;
      patch.expiresAt = data.expiresAt;
    }
    if (data.status !== undefined) {
      patch.status = data.status;
      patch.isActive = String(data.status).toUpperCase() === 'ACTIVE';
    }

    await this.firestore.update(FIRESTORE_COLLECTIONS.PROMO_CODES, existing.id, patch);
    return this.firestore.getById(FIRESTORE_COLLECTIONS.PROMO_CODES, existing.id);
  }

  async remove(storeId: string, discountId: string) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PROMO_CODES, discountId);
    if (!existing || existing.storeId !== storeId) throw new NotFoundException('Discount not found');
    await this.firestore.delete(FIRESTORE_COLLECTIONS.PROMO_CODES, existing.id);
    return { deleted: true, id: existing.id };
  }
}
