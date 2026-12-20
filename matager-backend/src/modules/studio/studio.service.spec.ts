import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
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
        if (f.op === '==') {
          rows = rows.filter((r) => r[f.field] === f.value);
        }
      }
      if (opts?.limit) rows = rows.slice(0, opts.limit);
      return rows.map((r) => ({ ...r }));
    }),
  };
}

describe('StudioService (unit)', () => {
  let service: StudioService;
  let firestore: ReturnType<typeof createMockFirestore>;
  let cache: { delByPrefix: jest.Mock };

  const ownerUser = {
    id: 'user_owner_1',
    email: 'owner@matager.eg',
    role: UserRole.STORE_OWNER,
  };

  beforeEach(async () => {
    firestore = createMockFirestore();
    cache = { delByPrefix: jest.fn().mockResolvedValue(undefined) };
    await firestore.set('Store', 'store_1', { id: 'store_1', name: 'Cairo Atelier', subdomain: 'cairo-atelier' });
    service = new StudioService(firestore as any, cache as any);
  });

  it('bootstraps default home page and POS config on overview', async () => {
    const overview = await service.getStudioOverview('store_1', ownerUser as any);
    expect(overview.pages.length).toBe(1);
    expect(overview.pages[0].slug).toBe('home');
    expect(overview.pages[0].status).toBe('PUBLISHED');
    expect(overview.posConfig.storeId).toBe('store_1');
    expect(overview.posConfig.enabledPaymentMethods).toContain('CASH');
  });

  it('creates, updates, publishes, snapshots revision, and rolls back a Studio page', async () => {
    const page = await service.createPage(
      'store_1',
      { slug: 'ramadan-drop', titleEn: 'Ramadan Drop', titleAr: 'عروض رمضان' },
      ownerUser as any,
    );
    expect(page.status).toBe('DRAFT');

    const updated = await service.updatePage(
      'store_1',
      page.id,
      {
        draftBlocks: [
          {
            id: 'blk_1',
            type: 'hero_banner',
            label: 'Hero',
            visible: true,
            props: { headlineEn: 'Ramadan 2026', headlineAr: 'رمضان 2026' },
          },
        ],
      },
      ownerUser as any,
    );
    expect(updated.draftBlocks.length).toBe(1);

    const { page: published, revision } = await service.publishPage(
      'store_1',
      page.id,
      { note: 'Initial launch' },
      ownerUser as any,
    );
    expect(published.status).toBe('PUBLISHED');
    expect(published.publishedVersion).toBe(1);
    expect(revision.version).toBe(1);
    expect(cache.delByPrefix).toHaveBeenCalledWith('storefront:');

    // Mutate draft then rollback to v1
    await service.updatePage('store_1', page.id, { draftBlocks: [] }, ownerUser as any);
    const rolledBack = await service.rollbackRevision('store_1', page.id, revision.id, ownerUser as any);
    expect(rolledBack.draftBlocks.length).toBe(1);
    expect(rolledBack.draftBlocks[0].id).toBe('blk_1');
  });

  it('prevents deleting the primary home page', async () => {
    const overview = await service.getStudioOverview('store_1', ownerUser as any);
    await expect(service.deletePage('store_1', overview.pages[0].id)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('validates POS config invariants (discount threshold and payment methods)', async () => {
    await expect(
      service.updatePosConfig(
        'store_1',
        { maxCashierDiscountPercent: 10, requireManagerPinAboveDiscountPercent: 20 },
        ownerUser as any,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.updatePosConfig('store_1', { enabledPaymentMethods: [] }, ownerUser as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('validates custom schema fields and enforces required/unique record constraints', async () => {
    const schema = await service.createSchema(
      'store_1',
      {
        slug: 'store_branches',
        nameEn: 'Store Branches',
        nameAr: 'فروع المتجر',
        fields: [
          { key: 'code', labelEn: 'Code', labelAr: 'الكود', type: 'text', required: true, unique: true },
          { key: 'city', labelEn: 'City', labelAr: 'المدينة', type: 'select', options: ['Cairo', 'Alexandria'], required: true },
        ],
      },
      ownerUser as any,
    );

    // Missing required field
    await expect(
      service.createRecord('store_1', schema.id, { data: { code: 'BR-01' } }, ownerUser as any),
    ).rejects.toThrow(BadRequestException);

    // Invalid select option
    await expect(
      service.createRecord('store_1', schema.id, { data: { code: 'BR-01', city: 'Mars' } }, ownerUser as any),
    ).rejects.toThrow(BadRequestException);

    // Valid creation
    const rec = await service.createRecord(
      'store_1',
      schema.id,
      { data: { code: 'BR-01', city: 'Cairo' } },
      ownerUser as any,
    );
    expect(rec.data.code).toBe('BR-01');

    // Duplicate unique field
    await expect(
      service.createRecord(
        'store_1',
        schema.id,
        { data: { code: 'BR-01', city: 'Alexandria' } },
        ownerUser as any,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('executes workflow conditions and creates a custom schema record when matched', async () => {
    const schema = await service.createSchema(
      'store_1',
      {
        slug: 'vip_alerts',
        nameEn: 'VIP Alerts',
        nameAr: 'تنبيهات كبار العملاء',
        fields: [
          { key: 'customer', labelEn: 'Customer', labelAr: 'العميل', type: 'text', required: true },
          { key: 'amount', labelEn: 'Amount', labelAr: 'المبلغ', type: 'number', required: true },
        ],
      },
      ownerUser as any,
    );

    const wf = await service.createWorkflow(
      'store_1',
      {
        nameEn: 'Flag High-Value Orders',
        nameAr: 'تنبيه الطلبات الكبيرة',
        trigger: 'order.created',
        conditionLogic: 'AND',
        conditions: [{ id: 'c1', field: 'order.total', operator: 'gte', value: 2000 }],
        actions: [
          {
            id: 'a1',
            type: 'create_record',
            label: 'Log VIP Alert',
            config: {
              schemaSlug: 'vip_alerts',
              fields: {
                customer: '{{order.customerName}}',
                amount: '{{order.total}}',
              },
            },
          },
        ],
      },
      ownerUser as any,
    );

    // Dry run that does not match
    const skippedRun = await service.executeWorkflow(
      'store_1',
      wf.id,
      { dryRun: true, payload: { order: { customerName: 'Omar', total: 500 } } },
      ownerUser as any,
    );
    expect(skippedRun.status).toBe('SKIPPED');
    expect(skippedRun.matched).toBe(false);

    // Live run that matches and inserts into vip_alerts
    const liveRun = await service.executeWorkflow(
      'store_1',
      wf.id,
      { dryRun: false, payload: { order: { customerName: 'Salma', total: 3500 } } },
      ownerUser as any,
    );
    expect(liveRun.status).toBe('SUCCESS');
    expect(liveRun.matched).toBe(true);
    expect(liveRun.stepResults[0].status).toBe('EXECUTED');

    const { records } = await service.listRecords('store_1', schema.id);
    expect(records.length).toBe(1);
    expect(records[0].data.customer).toBe('Salma');
    expect(records[0].data.amount).toBe(3500);
  });

  it('hydrates public published page with public custom collections only', async () => {
    const pubSchema = await service.createSchema(
      'store_1',
      {
        slug: 'faqs',
        nameEn: 'FAQs',
        nameAr: 'الأسئلة الشائعة',
        isPublicRead: true,
        fields: [{ key: 'q', labelEn: 'Question', labelAr: 'السؤال', type: 'text', required: true }],
      },
      ownerUser as any,
    );
    await service.createRecord('store_1', pubSchema.id, { data: { q: 'Shipping time?' } }, ownerUser as any);

    const page = await service.createPage(
      'store_1',
      {
        slug: 'help',
        titleEn: 'Help',
        titleAr: 'المساعدة',
        draftBlocks: [
          {
            id: 'blk_faq',
            type: 'custom_collection_view',
            label: 'FAQs',
            visible: true,
            props: { titleEn: 'FAQ' },
            dataBinding: { source: 'custom_schema', schemaSlug: 'faqs', limit: 10 },
          },
        ],
      },
      ownerUser as any,
    );
    // Draft page is not publicly readable
    await expect(service.getPublicPublishedPage('cairo-atelier', 'help')).rejects.toThrow(
      NotFoundException,
    );

    await service.publishPage('store_1', page.id, {}, ownerUser as any);
    const pub = await service.getPublicPublishedPage('cairo-atelier', 'help');
    expect(pub.boundCollections.faqs.records.length).toBe(1);
  });

  it('hydrates real live products and categories in overview and public published page', async () => {
    await firestore.set('Category', 'cat_1', { id: 'cat_1', storeId: 'store_1', name: 'Footwear', nameAr: 'أحذية' });
    await firestore.set('Product', 'prod_1', { id: 'prod_1', storeId: 'store_1', name: 'Desert Boot', price: 1450, stockQty: 12, categoryId: 'cat_1' });
    await firestore.set('Product', 'prod_del', { id: 'prod_del', storeId: 'store_1', name: 'Deleted', price: 100, stockQty: 0, deletedAt: '2026-01-01' });

    const overview = await service.getStudioOverview('store_1', ownerUser as any);
    expect(overview.liveProducts.length).toBe(1);
    expect(overview.liveProducts[0].name).toBe('Desert Boot');
    expect(overview.liveCategories.length).toBe(1);
    expect(overview.liveCategories[0].productCount).toBe(1);

    const pubHome = await service.getPublicPublishedPage('cairo-atelier', 'home');
    expect(pubHome.liveProducts.length).toBe(1);
    expect(pubHome.liveCategories.length).toBe(1);
  });

  it('duplicates a page and saves/deletes reusable section templates', async () => {
    const overview = await service.getStudioOverview('store_1', ownerUser as any);
    const home = overview.pages[0];
    const copy = await service.duplicatePage('store_1', home.id, { slug: 'home-v2', titleEn: 'Home V2' }, ownerUser as any);
    expect(copy.slug).toBe('home-v2');
    expect(copy.status).toBe('DRAFT');
    expect(copy.draftBlocks.length).toBe(home.draftBlocks.length);

    const tpl = await service.createTemplate(
      'store_1',
      { kind: 'section', nameEn: 'Hero Preset', nameAr: 'قالب بانر', blocks: [home.draftBlocks[0]] },
      ownerUser as any,
    );
    expect((await service.listTemplates('store_1')).length).toBe(1);
    await service.deleteTemplate('store_1', tpl.id);
    expect((await service.listTemplates('store_1')).length).toBe(0);
  });

  it('analyzes schema impact before destructive edits and supports bulk + CSV import with validation report', async () => {
    const schema = await service.createSchema(
      'store_1',
      {
        slug: 'brands',
        nameEn: 'Brands',
        nameAr: 'العلامات التجارية',
        fields: [
          { key: 'code', labelEn: 'Code', labelAr: 'الكود', type: 'text', required: true, unique: true, minLength: 2 },
          { key: 'email', labelEn: 'Email', labelAr: 'البريد', type: 'email' },
          { key: 'rating', labelEn: 'Rating', labelAr: 'التقييم', type: 'number', min: 1, max: 5 },
        ],
      },
      ownerUser as any,
    );

    // Dry-run CSV import with 2 valid rows and 2 invalid rows
    const dryReport = await service.importRecords(
      'store_1',
      schema.id,
      {
        dryRun: true,
        rows: [
          { code: 'BR1', email: 'hi@brand1.com', rating: 5 },
          { code: 'BR2', email: 'invalid-email', rating: 4 },
          { code: 'BR1', email: 'dupe@brand1.com', rating: 4 },
          { code: 'BR3', email: 'ok@brand3.com', rating: 3 },
        ],
      },
      ownerUser as any,
    );
    expect(dryReport.validCount).toBe(2);
    expect(dryReport.invalidCount).toBe(2);
    expect(dryReport.createdCount).toBe(0);

    // Live import
    const liveReport = await service.importRecords(
      'store_1',
      schema.id,
      {
        dryRun: false,
        rows: [
          { code: 'BR1', email: 'hi@brand1.com', rating: 5 },
          { code: 'BR3', email: 'ok@brand3.com', rating: 3 },
        ],
      },
      ownerUser as any,
    );
    expect(liveReport.createdCount).toBe(2);

    // Schema impact check: removing email field + changing rating type
    const impact = await service.analyzeSchemaImpact('store_1', schema.id, {
      fields: [
        { key: 'code', labelEn: 'Code', labelAr: 'الكود', type: 'text', required: true },
        { key: 'rating', labelEn: 'Rating', labelAr: 'التقييم', type: 'text' },
      ],
    });
    expect(impact.isDestructive).toBe(true);
    expect(impact.removedFields[0]).toEqual({ key: 'email', affectedRecords: 2 });
    expect(impact.typeChanges[0].key).toBe('rating');

    // Bulk status update & bulk delete
    const listed = await service.listRecords('store_1', schema.id);
    const ids = listed.records.map((r) => r.id);
    const bulkStatus = await service.bulkRecords('store_1', schema.id, { action: 'set_status', recordIds: ids, status: 'ARCHIVED' }, ownerUser as any);
    expect(bulkStatus.affectedCount).toBe(2);
    const bulkDel = await service.bulkRecords('store_1', schema.id, { action: 'delete', recordIds: [ids[0]] }, ownerUser as any);
    expect(bulkDel.affectedCount).toBe(1);
  });

  it('isolates draft theme and block edits from live storefront until publishPage is called', async () => {
    const overview = await service.getStudioOverview('store_1', ownerUser as any);
    const home = overview.pages[0];

    // Before merchant publishes, hasMerchantPublish is false
    const beforePub = await service.getPublicPublishedPage('cairo-atelier', 'home');
    expect(beforePub.hasMerchantPublish).toBe(false);

    // Edit draft blocks and draft themeTokens without publishing
    await service.updatePage(
      'store_1',
      home.id,
      {
        draftBlocks: [
          {
            id: 'blk_custom',
            type: 'hero_banner',
            label: 'Custom Hero',
            visible: true,
            props: { headlineEn: 'New Published Headline' },
          },
        ],
        themeTokens: { ...home.themeTokens, primaryColor: '#dc2626' },
      },
      ownerUser as any,
    );

    // Still not leaked to public published page
    const whileDraft = await service.getPublicPublishedPage('cairo-atelier', 'home');
    expect(whileDraft.blocks.some((b) => b.id === 'blk_custom')).toBe(false);

    // Publish live -> immediately reflected with publishedThemeTokens and hasMerchantPublish=true
    await service.publishPage('store_1', home.id, { note: 'Go live' }, ownerUser as any);
    const afterPub = await service.getPublicPublishedPage('cairo-atelier', 'home');
    expect(afterPub.hasMerchantPublish).toBe(true);
    expect(afterPub.blocks.length).toBe(1);
    expect(afterPub.blocks[0].id).toBe('blk_custom');
    expect(afterPub.themeTokens.primaryColor).toBe('#dc2626');
  });
});
