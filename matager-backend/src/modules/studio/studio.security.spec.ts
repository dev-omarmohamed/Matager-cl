import { BadRequestException, NotFoundException } from '@nestjs/common';
import { StudioService } from './studio.service';
import { UserRole } from '../../common/enums/domain.enums';

function createMockFirestore() {
  const store = new Map<string, Map<string, Record<string, any>>>();
  const getCol = (name: string) => {
    let col = store.get(name);
    if (!col) {
      col = new Map();
      store.set(name, col);
    }
    return col;
  };

  return {
    getById: jest.fn(async (col: string, id: string) => {
      const doc = getCol(col).get(id);
      return doc ? { ...doc } : null;
    }),
    set: jest.fn(async (col: string, id: string, data: Record<string, any>) => {
      getCol(col).set(id, { ...data, id });
    }),
    delete: jest.fn(async (col: string, id: string) => {
      getCol(col).delete(id);
    }),
    query: jest.fn(async (col: string, opts?: { filters?: Array<{ field: string; op: string; value: unknown }>; limit?: number }) => {
      let rows = Array.from(getCol(col).values());
      for (const f of opts?.filters || []) {
        if (f.op === '==') rows = rows.filter((r) => r[f.field] === f.value);
      }
      if (opts?.limit) rows = rows.slice(0, opts.limit);
      return rows.map((r) => ({ ...r }));
    }),
  };
}

describe('StudioService (security: tenant isolation & SSRF)', () => {
  let service: StudioService;
  let firestore: ReturnType<typeof createMockFirestore>;

  const ownerA = { id: 'owner_a', email: 'a@matager.eg', role: UserRole.STORE_OWNER };
  const ownerB = { id: 'owner_b', email: 'b@matager.eg', role: UserRole.STORE_OWNER };

  beforeEach(async () => {
    firestore = createMockFirestore();
    await firestore.set('Store', 'store_a', { id: 'store_a', name: 'Store A', subdomain: 'store-a' });
    await firestore.set('Store', 'store_b', { id: 'store_b', name: 'Store B', subdomain: 'store-b' });
    service = new StudioService(firestore as any, { delByPrefix: jest.fn() } as any);
  });

  it('blocks cross-tenant BOLA/IDOR access on pages, schemas, records, and workflows', async () => {
    const pageA = await service.createPage(
      'store_a',
      { slug: 'promo', titleEn: 'Promo', titleAr: 'عرض' },
      ownerA as any,
    );
    await expect(
      service.updatePage('store_b', pageA.id, { titleEn: 'Hijacked' }, ownerB as any),
    ).rejects.toThrow(NotFoundException);
    await expect(service.deletePage('store_b', pageA.id)).rejects.toThrow(NotFoundException);

    const schemaA = await service.createSchema(
      'store_a',
      {
        slug: 'private_notes',
        nameEn: 'Private Notes',
        nameAr: 'ملاحظات خاصة',
        isPublicRead: false,
        fields: [{ key: 'note', labelEn: 'Note', labelAr: 'ملاحظة', type: 'text', required: true }],
      },
      ownerA as any,
    );
    const recA = await service.createRecord('store_a', schemaA.id, { data: { note: 'Secret' } }, ownerA as any);

    await expect(service.listRecords('store_b', schemaA.id)).rejects.toThrow(NotFoundException);
    await expect(service.deleteRecord('store_b', schemaA.id, recA.id)).rejects.toThrow(NotFoundException);

    const wfA = await service.createWorkflow(
      'store_a',
      {
        nameEn: 'Internal WF',
        nameAr: 'مسار داخلي',
        trigger: 'manual.trigger',
        conditions: [],
        actions: [{ id: 'a1', type: 'log_audit', label: 'Audit', config: { message: 'ok' } }],
      },
      ownerA as any,
    );
    await expect(
      service.executeWorkflow('store_b', wfA.id, { dryRun: true, payload: {} }, ownerB as any),
    ).rejects.toThrow(NotFoundException);
  });

  it('does not leak non-public custom schemas via public published pages', async () => {
    const privateSchema = await service.createSchema(
      'store_a',
      {
        slug: 'internal_costs',
        nameEn: 'Internal Costs',
        nameAr: 'التكاليف الداخلية',
        isPublicRead: false,
        fields: [{ key: 'cost', labelEn: 'Cost', labelAr: 'التكلفة', type: 'number', required: true }],
      },
      ownerA as any,
    );
    await service.createRecord('store_a', privateSchema.id, { data: { cost: 99 } }, ownerA as any);

    const page = await service.createPage(
      'store_a',
      {
        slug: 'public-test',
        titleEn: 'Public Test',
        titleAr: 'اختبار عام',
        draftBlocks: [
          {
            id: 'b1',
            type: 'custom_collection_view',
            label: 'Private Leak Attempt',
            visible: true,
            props: {},
            dataBinding: { source: 'custom_schema', schemaSlug: 'internal_costs' },
          },
        ],
      },
      ownerA as any,
    );
    await service.publishPage('store_a', page.id, {}, ownerA as any);

    const pub = await service.getPublicPublishedPage('store-a', 'public-test');
    expect(pub.boundCollections.internal_costs).toBeUndefined();
  });

  it('blocks SSRF / non-HTTPS webhook URLs in workflow actions', async () => {
    const badUrls = [
      'http://example.com/hook',
      'https://localhost:4000/internal',
      'https://127.0.0.1/admin',
      'https://169.254.169.254/latest/meta-data',
      'https://10.0.0.5/secret',
      'https://192.168.1.1/router',
    ];

    for (const url of badUrls) {
      await expect(
        service.createWorkflow(
          'store_a',
          {
            nameEn: 'Bad Hook',
            nameAr: 'ويب هوك غير آمن',
            trigger: 'order.created',
            conditions: [],
            actions: [{ id: 'a1', type: 'webhook_dispatch', label: 'Hook', config: { url } }],
          },
          ownerA as any,
        ),
      ).rejects.toThrow(BadRequestException);
    }
  });

  it('blocks cross-tenant access on page duplication, templates, schema impact, bulk ops, and import', async () => {
    const pageA = await service.createPage(
      'store_a',
      { slug: 'secret-lp', titleEn: 'Secret', titleAr: 'سري' },
      ownerA as any,
    );
    await expect(
      service.duplicatePage('store_b', pageA.id, { slug: 'stolen' }, ownerB as any),
    ).rejects.toThrow(NotFoundException);

    const tplA = await service.createTemplate(
      'store_a',
      { kind: 'section', nameEn: 'Private Tpl', nameAr: 'قالب خاص', blocks: [] },
      ownerA as any,
    );
    await expect(service.deleteTemplate('store_b', tplA.id)).rejects.toThrow(NotFoundException);

    const schemaA = await service.createSchema(
      'store_a',
      {
        slug: 'vip_list',
        nameEn: 'VIP',
        nameAr: 'كبار العملاء',
        fields: [{ key: 'name', labelEn: 'Name', labelAr: 'الاسم', type: 'text', required: true }],
      },
      ownerA as any,
    );
    const recA = await service.createRecord('store_a', schemaA.id, { data: { name: 'VIP 1' } }, ownerA as any);

    await expect(
      service.analyzeSchemaImpact('store_b', schemaA.id, { fields: [] }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.bulkRecords('store_b', schemaA.id, { action: 'delete', recordIds: [recA.id] }, ownerB as any),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.importRecords('store_b', schemaA.id, { dryRun: true, rows: [{ name: 'X' }] }, ownerB as any),
    ).rejects.toThrow(NotFoundException);
  });
});
