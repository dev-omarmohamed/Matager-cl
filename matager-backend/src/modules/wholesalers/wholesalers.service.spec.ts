import { BadRequestException } from '@nestjs/common';
import { WholesalersService } from './wholesalers.service';

describe('WholesalersService', () => {
  const service = new WholesalersService({} as any);

  it('validates strictly ascending minQty and strictly descending price tiers', () => {
    expect(() =>
      service.validateTiers([
        { minQty: 10, price: 200 },
        { minQty: 50, price: 175 },
        { minQty: 100, price: 150 },
      ]),
    ).not.toThrow();

    expect(() =>
      service.validateTiers([
        { minQty: 10, price: 200 },
        { minQty: 50, price: 210 },
      ]),
    ).toThrow(BadRequestException);
  });

  it('computes the correct volume tier price', () => {
    const tiers = [
      { minQty: 12, price: 170 },
      { minQty: 50, price: 155 },
      { minQty: 100, price: 135 },
    ];
    expect(service.computeTierPrice(180, tiers, 5)).toBe(180);
    expect(service.computeTierPrice(180, tiers, 12)).toBe(170);
    expect(service.computeTierPrice(180, tiers, 60)).toBe(155);
    expect(service.computeTierPrice(180, tiers, 120)).toBe(135);
  });
});
