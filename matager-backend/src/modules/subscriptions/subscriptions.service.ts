import { Injectable } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { CacheService } from '../cache/cache.service';

export const YEARLY_DISCOUNT = 0.1;
export const POS_TERMINAL_PRICE = 150;
export const POS_ONLY_TERMINAL_PRICE = 200;

export const DEFAULT_PLANS = [
  { code: 'tier_1', name: 'Starter Micro', productRange: '5-20', monthlyBasePrice: 170, freePosCount: 0 },
  { code: 'tier_2', name: 'Starter Plus', productRange: '20-50', monthlyBasePrice: 270, freePosCount: 0 },
  { code: 'tier_3', name: 'Commerce Pro', productRange: '50-100', monthlyBasePrice: 570, freePosCount: 0 },
  { code: 'tier_4', name: 'Scale Growth', productRange: '100-300', monthlyBasePrice: 970, freePosCount: 0 },
  { code: 'tier_5', name: 'Enterprise Flagship', productRange: '300-550', monthlyBasePrice: 1500, freePosCount: 2 },
];

export interface CalculatePlanInput {
  planId?: string;
  billing: 'monthly' | 'yearly';
  posCount: number;
  mode?: 'catalog' | 'pos_only';
}

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
  ) {}

  async listPlans() {
    const cacheKey = 'subscriptions:plans:v1';
    const cached = await this.cache.get<any[]>(cacheKey);
    if (cached) return cached;

    let plans: any[] = [];
    try {
      plans = await this.firestore.query(FIRESTORE_COLLECTIONS.SUBSCRIPTION_PLANS, { limit: 20 });
    } catch {
      plans = [];
    }
    const result = plans.length > 0 ? plans : DEFAULT_PLANS;
    await this.cache.set(cacheKey, result, 3600);
    return result;
  }

  async calculatePlanTotal(input: CalculatePlanInput) {
    if (input.mode === 'pos_only' || input.planId === 'pos_only') {
      const termCount = Math.max(1, Math.min(50, input.posCount || 1));
      const grossMonthly = termCount * POS_ONLY_TERMINAL_PRICE;
      const isYearly = input.billing === 'yearly';
      const monthlyDiscount = isYearly ? grossMonthly * YEARLY_DISCOUNT : 0;
      const netMonthlyTotal = grossMonthly - monthlyDiscount;
      const yearlyGrossTotal = grossMonthly * 12;
      const yearlySavings = isYearly ? yearlyGrossTotal * YEARLY_DISCOUNT : 0;

      return {
        planBaseMonthly: 0,
        billablePosCount: termCount,
        posMonthlyTotal: grossMonthly,
        grossMonthlyTotal: grossMonthly,
        monthlyDiscount,
        netMonthlyTotal,
        yearlyGrossTotal,
        yearlySavings,
        yearlyNetTotal: yearlyGrossTotal - yearlySavings,
      };
    }

    const plans = await this.listPlans();
    const matched = plans.find((p) => p.code === input.planId) || plans[0];
    const basePrice = matched ? Number(matched.monthlyBasePrice) : 170;
    const freePos = matched ? Number(matched.freePosCount || 0) : 0;

    const posCount = Math.max(0, Math.min(20, input.posCount || 0));
    const billablePosCount = Math.max(0, posCount - freePos);
    const posMonthlyTotal = billablePosCount * POS_TERMINAL_PRICE;
    const grossMonthlyTotal = basePrice + posMonthlyTotal;
    const isYearly = input.billing === 'yearly';
    const monthlyDiscount = isYearly ? grossMonthlyTotal * YEARLY_DISCOUNT : 0;
    const netMonthlyTotal = grossMonthlyTotal - monthlyDiscount;
    const yearlyGrossTotal = grossMonthlyTotal * 12;
    const yearlySavings = isYearly ? yearlyGrossTotal * YEARLY_DISCOUNT : 0;

    return {
      planBaseMonthly: basePrice,
      billablePosCount,
      posMonthlyTotal,
      grossMonthlyTotal,
      monthlyDiscount,
      netMonthlyTotal,
      yearlyGrossTotal,
      yearlySavings,
      yearlyNetTotal: yearlyGrossTotal - yearlySavings,
    };
  }

  getStoreSubscriptions(storeId: string) {
    return this.firestore.query(FIRESTORE_COLLECTIONS.SUBSCRIPTIONS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 50,
    });
  }
}
