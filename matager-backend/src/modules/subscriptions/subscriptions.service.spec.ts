import { SubscriptionsService } from './subscriptions.service';

describe('SubscriptionsService', () => {
  const firestoreMock = {
    query: jest.fn().mockResolvedValue([]),
  } as any;

  const cacheMock = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
  } as any;

  const service = new SubscriptionsService(firestoreMock, cacheMock);

  it('calculates Enterprise Flagship monthly total with 2 free POS terminals', async () => {
    const res = await service.calculatePlanTotal({
      planId: 'tier_5',
      billing: 'monthly',
      posCount: 4,
      mode: 'catalog',
    });
    expect(res.planBaseMonthly).toBe(1500);
    expect(res.billablePosCount).toBe(2);
    expect(res.posMonthlyTotal).toBe(300);
    expect(res.netMonthlyTotal).toBe(1800);
  });

  it('calculates POS-only yearly billing with 10% discount', async () => {
    const res = await service.calculatePlanTotal({
      planId: 'pos_only',
      billing: 'yearly',
      posCount: 3,
      mode: 'pos_only',
    });
    expect(res.grossMonthlyTotal).toBe(600);
    expect(res.netMonthlyTotal).toBe(540);
    expect(res.yearlyNetTotal).toBe(6480);
  });
});
