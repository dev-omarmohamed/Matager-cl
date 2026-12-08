import { SearchService } from './search.service';

describe('SearchService', () => {
  const firestoreMock = {
    query: jest.fn().mockResolvedValue([
      {
        id: 'p1',
        name: 'Adidas Ultraboost',
        sku: 'ADI-01',
        category: 'Footwear',
        price: 2200,
        sellingChannel: 'BOTH',
        isActive: true,
        isDraft: false,
        deletedAt: null,
        createdAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'p2',
        name: 'Cotton Crew Tee',
        sku: 'TEE-02',
        category: 'Apparel',
        price: 450,
        sellingChannel: 'STOREFRONT',
        isActive: true,
        isDraft: false,
        deletedAt: null,
        createdAt: '2026-12-02T00:00:00Z',
      },
    ]),
  } as any;

  const service = new SearchService(firestoreMock);

  it('filters products by search query, price range, and sorts ascending', async () => {
    const res = await service.searchProducts({
      q: 'adidas',
      minPrice: 1000,
      maxPrice: 3000,
      sortBy: 'price_asc',
      page: 1,
      limit: 10,
    });
    expect(res.items).toHaveLength(1);
    expect(res.items[0].id).toBe('p1');
    expect(res.meta.total).toBe(1);
  });
});
