import { evaluateRuleGroup, EvaluatedCustomerProfile } from './services/marketing-segments.service';
import { MarketingCampaignsService } from './services/marketing-campaigns.service';
import { MarketingAutomationService } from './services/marketing-automation.service';
import { MarketingAffiliatesService } from './services/marketing-affiliates.service';

function createInMemoryFirestore() {
  const db = new Map<string, Map<string, any>>();
  const col = (name: string) => {
    if (!db.has(name)) db.set(name, new Map());
    return db.get(name)!;
  };
  return {
    getById: jest.fn(async (c: string, id: string) => col(c).get(id) || null),
    create: jest.fn(async (c: string, data: any, customId?: string) => {
      const id = customId || data.id || `id_${Math.random().toString(36).slice(2)}`;
      const now = new Date().toISOString();
      const doc = { ...data, id, createdAt: now, updatedAt: now };
      col(c).set(id, doc);
      return doc;
    }),
    update: jest.fn(async (c: string, id: string, updates: any) => {
      const existing = col(c).get(id);
      if (existing) col(c).set(id, { ...existing, ...updates, updatedAt: new Date().toISOString() });
    }),
    delete: jest.fn(async (c: string, id: string) => col(c).delete(id)),
    findOne: jest.fn(async (c: string, field: string, value: any) => {
      for (const doc of col(c).values()) {
        if (doc[field] === value) return doc;
      }
      return null;
    }),
    query: jest.fn(async (c: string, opts?: any) => {
      let items = Array.from(col(c).values());
      for (const f of opts?.filters || []) {
        if (f.op === '==') items = items.filter((d) => d[f.field] === f.value);
      }
      return items;
    }),
  };
}

describe('Marketing Ecosystem Services Suite', () => {
  it('evaluates nested AND/OR customer segmentation rules accurately', () => {
    const vipCairo: EvaluatedCustomerProfile = {
      email: 'vip@cairo.eg',
      name: 'Sara',
      city: 'Cairo',
      totalSpent: 4500,
      orderCount: 5,
      avgOrderValue: 900,
      daysSinceLastOrder: 4,
      tags: ['vip', 'repeat'],
      categoriesPurchased: ['Shoes', 'Bags'],
      emailSubscribed: true,
      hasAbandonedCart: false,
    };

    const rule = {
      logic: 'AND' as const,
      conditions: [{ field: 'totalSpent' as const, operator: 'gte' as const, value: 3000 }],
      groups: [
        {
          logic: 'OR' as const,
          conditions: [
            { field: 'city' as const, operator: 'eq' as const, value: 'Cairo' },
            { field: 'tag' as const, operator: 'contains' as const, value: 'influencer' },
          ],
        },
      ],
    };

    expect(evaluateRuleGroup(vipCairo, rule)).toBe(true);
    expect(evaluateRuleGroup({ ...vipCairo, totalSpent: 500 }, rule)).toBe(false);
    expect(evaluateRuleGroup({ ...vipCairo, city: 'Alexandria', tags: [] }, rule)).toBe(false);
  });

  it('respects suppression lists & opt-outs during campaign launch', async () => {
    const firestore = createInMemoryFirestore();
    const mail = { send: jest.fn(async () => ({})) };
    const segments = {
      evaluateSegment: jest.fn(),
      buildStoreCustomerProfiles: jest.fn(async () => [
        { email: 'optedin@test.eg', name: 'A' },
        { email: 'unsub@test.eg', name: 'B' },
      ]),
    };

    const service = new MarketingCampaignsService(firestore as any, segments as any, mail as any);
    await service.upsertConsent('store_1', { email: 'unsub@test.eg', suppressed: true });

    const cmp = await service.createCampaign('store_1', 'user_1', {
      nameEn: 'Ramadan Flash Sale',
      nameAr: 'عروض رمضان',
      type: 'FLASH_SALE',
      channels: ['EMAIL'],
      subjectEn: '20% Off Today',
      bodyEn: 'Shop now!',
    });

    const result = await service.launchCampaign('store_1', cmp.id);
    expect(result.sentCount).toBe(1);
    expect(result.suppressedCount).toBe(1);
    expect(mail.send).toHaveBeenCalledTimes(1);
  });

  it('enforces idempotency and condition/delay steps in marketing automation', async () => {
    const firestore = createInMemoryFirestore();
    const mail = { send: jest.fn(async () => ({})) };
    const automation = new MarketingAutomationService(firestore as any, mail as any);

    const wf = await automation.createAutomation('store_1', 'user_1', {
      nameEn: 'High-Value Abandoned Cart',
      nameAr: 'استرجاع السلة المتروكة',
      trigger: 'cart.abandoned',
      nodes: [
        {
          id: 'n1',
          kind: 'condition',
          labelEn: 'Cart >= 500 EGP',
          labelAr: 'السلة >= 500',
          field: 'cartValue',
          operator: 'gte',
          value: 500,
        },
        {
          id: 'n2',
          kind: 'delay',
          labelEn: 'Wait 30 min',
          labelAr: 'انتظر 30 دقيقة',
          delayMinutes: 30,
        },
      ],
    });

    const runs1 = await automation.dispatchTrigger({
      storeId: 'store_1',
      trigger: 'cart.abandoned',
      eventId: 'evt_cart_99',
      customerEmail: 'buyer@test.eg',
      payload: { cartValue: 750 },
    });
    expect(runs1[0].status).toBe('WAITING_DELAY');

    // Duplicate eventId must return same run without re-executing
    const runs2 = await automation.dispatchTrigger({
      storeId: 'store_1',
      trigger: 'cart.abandoned',
      eventId: 'evt_cart_99',
      customerEmail: 'buyer@test.eg',
      payload: { cartValue: 750 },
    });
    expect(runs2[0].id).toBe(runs1[0].id);
  });

  it('flags self-referral fraud in affiliate conversions and never auto-pays commissions', async () => {
    const firestore = createInMemoryFirestore();
    const affiliates = new MarketingAffiliatesService(firestore as any);

    const program = await affiliates.createProgram('store_1', {
      nameEn: 'Creators Program',
      nameAr: 'برنامج الشركاء',
      commissionType: 'PERCENTAGE',
      commissionValue: 10,
    });

    const aff = await affiliates.inviteAffiliate('store_1', {
      programId: program.id,
      name: 'Nour',
      email: 'nour@creator.eg',
    });

    const selfRef = await affiliates.recordConversion({
      storeId: 'store_1',
      referralCode: aff.referralCode,
      orderId: 'ord_1',
      orderAmountEgp: 1000,
      customerEmail: 'nour@creator.eg',
    });
    expect(selfRef?.status).toBe('FLAGGED_FRAUD');
    expect(selfRef?.commissionPiastres).toBe(0);

    const valid = await affiliates.recordConversion({
      storeId: 'store_1',
      referralCode: aff.referralCode,
      orderId: 'ord_2',
      orderAmountEgp: 1000,
      customerEmail: 'realbuyer@gmail.com',
    });
    expect(valid?.status).toBe('PENDING_APPROVAL');
    expect(valid?.commissionPiastres).toBe(10000); // 100 EGP in piastres
  });
});
