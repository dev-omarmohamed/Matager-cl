import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { CacheService } from '../cache/cache.service';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import {
  buildDefaultHomeBlocks,
  buildDefaultPosConfig,
  DEFAULT_STUDIO_THEME_TOKENS,
  StudioBlock,
  StudioConditionOperator,
  StudioLiveCategorySummary,
  StudioLiveProductSummary,
  StudioMediaAssetSummary,
  StudioPageDocument,
  StudioPosConfigDocument,
  StudioRecordDocument,
  StudioRevisionDocument,
  StudioSchemaDocument,
  StudioSchemaField,
  StudioTemplateDocument,
  StudioWorkflowDocument,
  StudioWorkflowRunDocument,
  StudioWorkflowRunStepResult,
} from './studio.types';
import {
  BulkStudioRecordsDto,
  CreateStudioPageDto,
  CreateStudioRecordDto,
  CreateStudioSchemaDto,
  CreateStudioTemplateDto,
  CreateStudioWorkflowDto,
  DuplicateStudioPageDto,
  ExecuteStudioWorkflowDto,
  ImportStudioRecordsDto,
  PublishStudioPageDto,
  SchemaImpactCheckDto,
  UpdateStudioPageDto,
  UpdateStudioPosConfigDto,
  UpdateStudioRecordDto,
  UpdateStudioSchemaDto,
  UpdateStudioWorkflowDto,
} from './dto/studio.dto';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

function getByDotPath(obj: Record<string, unknown>, path: string): unknown {
  if (!path) return undefined;
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function interpolateTemplate(template: string, payload: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, path: string) => {
    const val = getByDotPath(payload, path);
    return val === undefined || val === null ? '' : String(val);
  });
}

function assertSafeWebhookUrl(rawUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BadRequestException('Webhook URL must be a valid URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new BadRequestException('Webhook URL must use HTTPS');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new BadRequestException('Webhook URL cannot target private or local network hosts');
  }
}

@Injectable()
export class StudioService {
  private readonly logger = new Logger(StudioService.name);

  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
  ) {}

  private async getStoreDoc(storeId: string): Promise<Record<string, any> | null> {
    return this.firestore.getById<Record<string, any>>(FIRESTORE_COLLECTIONS.STORES, storeId);
  }

  private async getStoreName(storeId: string): Promise<string> {
    const store = await this.getStoreDoc(storeId);
    return String(store?.name || 'Matager Store');
  }

  private async getLiveCatalogContext(storeId: string): Promise<{
    products: StudioLiveProductSummary[];
    categories: StudioLiveCategorySummary[];
  }> {
    const [rawProducts, rawCategories] = await Promise.all([
      this.firestore.query<Record<string, any>>(FIRESTORE_COLLECTIONS.PRODUCTS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 80,
      }),
      this.firestore.query<Record<string, any>>(FIRESTORE_COLLECTIONS.CATEGORIES, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 40,
      }),
    ]);

    const catMap = new Map<string, string>();
    const catCount = new Map<string, number>();

    const activeProducts = rawProducts.filter((p) => !p.deletedAt && p.isActive !== false);
    for (const p of activeProducts) {
      if (p.categoryId) {
        catCount.set(String(p.categoryId), (catCount.get(String(p.categoryId)) || 0) + 1);
      }
    }

    const categories: StudioLiveCategorySummary[] = rawCategories
      .filter((c) => !c.deletedAt)
      .map((c) => {
        const name = String(c.name || c.title || 'Category');
        catMap.set(c.id, name);
        return {
          id: c.id,
          name,
          nameAr: c.nameAr ? String(c.nameAr) : undefined,
          slug: c.slug ? String(c.slug) : undefined,
          productCount: catCount.get(c.id) || 0,
        };
      });

    const products: StudioLiveProductSummary[] = activeProducts.map((p) => {
      const images = Array.isArray(p.images) ? p.images : [];
      const imageUrl =
        typeof p.imageUrl === 'string' && p.imageUrl
          ? p.imageUrl
          : typeof p.image === 'string' && p.image
            ? p.image
            : typeof images[0] === 'string'
              ? images[0]
              : images[0]?.url || null;
      return {
        id: p.id,
        name: String(p.name || p.title || 'Product'),
        nameAr: p.nameAr ? String(p.nameAr) : undefined,
        sku: p.sku ? String(p.sku) : undefined,
        price: Number(p.price ?? 0),
        compareAtPrice: p.compareAtPrice != null ? Number(p.compareAtPrice) : null,
        stockQty: Number(p.stockQty ?? p.stock ?? 0),
        categoryId: p.categoryId ? String(p.categoryId) : null,
        categoryName: p.categoryId ? catMap.get(String(p.categoryId)) || null : null,
        imageUrl,
        featured: Boolean(p.featured || p.isFeatured),
      };
    });

    return { products, categories };
  }

  async listMediaAssets(storeId: string): Promise<StudioMediaAssetSummary[]> {
    const files = await this.firestore.query<Record<string, any>>(
      FIRESTORE_COLLECTIONS.STORED_FILES,
      {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 100,
      },
    );
    return files
      .filter((f) => !f.deletedAt && f.publicUrl)
      .map((f) => ({
        id: f.id,
        fileName: String(f.originalName || f.fileName || f.objectKey || 'asset'),
        publicUrl: String(f.publicUrl),
        mimeType: String(f.mimeType || 'image/jpeg'),
        sizeBytes: Number(f.sizeBytes || 0),
        folder: f.folder ? String(f.folder) : undefined,
        createdAt: String(f.createdAt || new Date().toISOString()),
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private async ensureDefaultHomePage(storeId: string, actorId?: string): Promise<StudioPageDocument> {
    const existing = await this.firestore.query<StudioPageDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'slug', op: '==', value: 'home' },
        ],
        limit: 1,
      },
    );
    if (existing.length > 0) return existing[0];

    const storeName = await this.getStoreName(storeId);
    const now = new Date().toISOString();
    const blocks = buildDefaultHomeBlocks(storeName);
    const page: StudioPageDocument = {
      id: genId('page'),
      storeId,
      slug: 'home',
      titleEn: 'Storefront Home',
      titleAr: 'الصفحة الرئيسية للمتجر',
      pageType: 'home',
      status: 'PUBLISHED',
      version: 1,
      publishedVersion: 1,
      themeTokens: { ...DEFAULT_STUDIO_THEME_TOKENS },
      publishedThemeTokens: { ...DEFAULT_STUDIO_THEME_TOKENS },
      draftBlocks: blocks,
      publishedBlocks: blocks,
      seo: {
        metaTitleEn: storeName,
        metaTitleAr: storeName,
      },
      updatedBy: actorId || 'system',
      publishedBy: 'system',
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_PAGES, page.id, page);
    return page;
  }

  async getStudioOverview(storeId: string, user: AuthenticatedUser) {
    await this.ensureDefaultHomePage(storeId, user.id);

    const [storeDoc, pages, posConfig, schemas, workflows, recentRuns, templates, liveCatalog, mediaAssets] =
      await Promise.all([
        this.getStoreDoc(storeId),
        this.listPages(storeId),
        this.getPosConfig(storeId),
        this.listSchemas(storeId),
        this.listWorkflows(storeId),
        this.listWorkflowRuns(storeId, undefined, 25),
        this.listTemplates(storeId),
        this.getLiveCatalogContext(storeId),
        this.listMediaAssets(storeId),
      ]);

    // Hydrate top active records per custom schema for live preview inside UI Builder
    const schemaRecordsPreview: Record<string, StudioRecordDocument[]> = {};
    await Promise.all(
      schemas.slice(0, 12).map(async (s) => {
        const recs = await this.firestore.query<StudioRecordDocument>(
          FIRESTORE_COLLECTIONS.STUDIO_RECORDS,
          {
            filters: [
              { field: 'storeId', op: '==', value: storeId },
              { field: 'schemaId', op: '==', value: s.id },
              { field: 'status', op: '==', value: 'ACTIVE' },
            ],
            limit: 12,
          },
        );
        schemaRecordsPreview[s.slug] = recs;
      }),
    );

    return {
      storeId,
      storeName: String(storeDoc?.name || 'Matager Store'),
      storeSubdomain: storeDoc?.subdomain ? String(storeDoc.subdomain) : storeId,
      currency: String(storeDoc?.currency || 'EGP'),
      pages,
      posConfig,
      schemas,
      workflows,
      recentRuns,
      templates,
      liveProducts: liveCatalog.products,
      liveCategories: liveCatalog.categories,
      schemaRecordsPreview,
      mediaAssets,
      stats: {
        totalPages: pages.length,
        publishedPages: pages.filter((p) => p.status === 'PUBLISHED').length,
        totalSchemas: schemas.length,
        totalRecords: schemas.reduce((sum, s) => sum + (s.recordCount || 0), 0),
        totalWorkflows: workflows.length,
        activeWorkflows: workflows.filter((w) => w.isActive).length,
      },
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PILLAR 1: VISUAL STOREFRONT UI BUILDER (PAGES, TEMPLATES, REVISIONS)
  // ═══════════════════════════════════════════════════════════════════════════

  async listPages(storeId: string): Promise<StudioPageDocument[]> {
    const pages = await this.firestore.query<StudioPageDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 100,
      },
    );
    return pages.sort((a, b) => {
      if (a.slug === 'home') return -1;
      if (b.slug === 'home') return 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }

  async createPage(
    storeId: string,
    dto: CreateStudioPageDto,
    user: AuthenticatedUser,
  ): Promise<StudioPageDocument> {
    const slug = dto.slug.trim().toLowerCase();
    const dupes = await this.firestore.query<StudioPageDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'slug', op: '==', value: slug },
        ],
        limit: 1,
      },
    );
    if (dupes.length > 0) {
      throw new ConflictException(`A page with slug "${slug}" already exists in this store`);
    }

    const now = new Date().toISOString();
    const page: StudioPageDocument = {
      id: genId('page'),
      storeId,
      slug,
      titleEn: dto.titleEn.trim(),
      titleAr: dto.titleAr.trim(),
      pageType: dto.pageType || 'custom',
      status: 'DRAFT',
      version: 1,
      publishedVersion: 0,
      themeTokens: dto.themeTokens ? { ...dto.themeTokens } : { ...DEFAULT_STUDIO_THEME_TOKENS },
      draftBlocks: (dto.draftBlocks as StudioBlock[]) || [],
      publishedBlocks: [],
      seo: dto.seo || { metaTitleEn: dto.titleEn.trim(), metaTitleAr: dto.titleAr.trim() },
      updatedBy: user.id,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_PAGES, page.id, page);
    return page;
  }

  async duplicatePage(
    storeId: string,
    pageId: string,
    dto: DuplicateStudioPageDto,
    user: AuthenticatedUser,
  ): Promise<StudioPageDocument> {
    const source = await this.firestore.getById<StudioPageDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      pageId,
    );
    if (!source || source.storeId !== storeId) {
      throw new NotFoundException('Studio page not found');
    }

    const slug = dto.slug.trim().toLowerCase();
    const dupes = await this.firestore.query<StudioPageDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'slug', op: '==', value: slug },
        ],
        limit: 1,
      },
    );
    if (dupes.length > 0) {
      throw new ConflictException(`A page with slug "${slug}" already exists in this store`);
    }

    const now = new Date().toISOString();
    const clonedBlocks: StudioBlock[] = JSON.parse(JSON.stringify(source.draftBlocks || [])).map(
      (b: StudioBlock) => ({ ...b, id: genId('blk') }),
    );
    const copy: StudioPageDocument = {
      id: genId('page'),
      storeId,
      slug,
      titleEn: dto.titleEn?.trim() || `${source.titleEn} (Copy)`,
      titleAr: dto.titleAr?.trim() || `${source.titleAr} (نسخة)`,
      pageType: source.pageType === 'home' ? 'custom' : source.pageType,
      status: 'DRAFT',
      version: 1,
      publishedVersion: 0,
      themeTokens: { ...source.themeTokens },
      draftBlocks: clonedBlocks,
      publishedBlocks: [],
      seo: source.seo ? { ...source.seo } : {},
      updatedBy: user.id,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_PAGES, copy.id, copy);
    return copy;
  }

  async updatePage(
    storeId: string,
    pageId: string,
    dto: UpdateStudioPageDto,
    user: AuthenticatedUser,
  ): Promise<StudioPageDocument> {
    const page = await this.firestore.getById<StudioPageDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      pageId,
    );
    if (!page || page.storeId !== storeId) {
      throw new NotFoundException('Studio page not found');
    }

    const updated: StudioPageDocument = {
      ...page,
      titleEn: dto.titleEn !== undefined ? dto.titleEn.trim() : page.titleEn,
      titleAr: dto.titleAr !== undefined ? dto.titleAr.trim() : page.titleAr,
      draftBlocks:
        dto.draftBlocks !== undefined
          ? (dto.draftBlocks as StudioBlock[])
          : page.draftBlocks,
      themeTokens:
        dto.themeTokens !== undefined ? { ...dto.themeTokens } : page.themeTokens,
      seo: dto.seo !== undefined ? { ...(page.seo || {}), ...dto.seo } : page.seo,
      version: (page.version || 1) + 1,
      updatedBy: user.id,
      updatedAt: new Date().toISOString(),
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_PAGES, pageId, updated);
    return updated;
  }

  async publishPage(
    storeId: string,
    pageId: string,
    dto: PublishStudioPageDto,
    user: AuthenticatedUser,
  ): Promise<{ page: StudioPageDocument; revision: StudioRevisionDocument }> {
    const page = await this.firestore.getById<StudioPageDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      pageId,
    );
    if (!page || page.storeId !== storeId) {
      throw new NotFoundException('Studio page not found');
    }

    const now = new Date().toISOString();
    const nextPublishedVersion = (page.publishedVersion || 0) + 1;
    const updated: StudioPageDocument = {
      ...page,
      status: 'PUBLISHED',
      publishedVersion: nextPublishedVersion,
      publishedThemeTokens: { ...page.themeTokens },
      publishedBlocks: JSON.parse(JSON.stringify(page.draftBlocks || [])),
      publishedBy: user.id,
      publishedAt: now,
      updatedBy: user.id,
      updatedAt: now,
    };

    const revision: StudioRevisionDocument = {
      id: genId('rev'),
      storeId,
      pageId: page.id,
      slug: page.slug,
      version: nextPublishedVersion,
      note: dto.note?.trim() || `Published v${nextPublishedVersion}`,
      themeTokens: { ...updated.themeTokens },
      blocks: updated.publishedBlocks,
      createdBy: user.id,
      createdAt: now,
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_PAGES, pageId, updated);
    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_REVISIONS, revision.id, revision);

    try {
      await this.cache.delByPrefix('storefront:');
    } catch (err) {
      this.logger.warn(`Cache invalidation warning on studio publish: ${String(err)}`);
    }

    return { page: updated, revision };
  }

  async listRevisions(storeId: string, pageId: string): Promise<StudioRevisionDocument[]> {
    const page = await this.firestore.getById<StudioPageDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      pageId,
    );
    if (!page || page.storeId !== storeId) {
      throw new NotFoundException('Studio page not found');
    }

    const revisions = await this.firestore.query<StudioRevisionDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_REVISIONS,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'pageId', op: '==', value: pageId },
        ],
        limit: 50,
      },
    );
    return revisions.sort((a, b) => b.version - a.version);
  }

  async rollbackRevision(
    storeId: string,
    pageId: string,
    revisionId: string,
    user: AuthenticatedUser,
  ): Promise<StudioPageDocument> {
    const [page, revision] = await Promise.all([
      this.firestore.getById<StudioPageDocument>(FIRESTORE_COLLECTIONS.STUDIO_PAGES, pageId),
      this.firestore.getById<StudioRevisionDocument>(
        FIRESTORE_COLLECTIONS.STUDIO_REVISIONS,
        revisionId,
      ),
    ]);

    if (!page || page.storeId !== storeId) {
      throw new NotFoundException('Studio page not found');
    }
    if (!revision || revision.storeId !== storeId || revision.pageId !== pageId) {
      throw new NotFoundException('Studio revision not found');
    }

    const updated: StudioPageDocument = {
      ...page,
      draftBlocks: JSON.parse(JSON.stringify(revision.blocks || [])),
      themeTokens: { ...revision.themeTokens },
      version: (page.version || 1) + 1,
      updatedBy: user.id,
      updatedAt: new Date().toISOString(),
    };
    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_PAGES, pageId, updated);
    return updated;
  }

  async deletePage(storeId: string, pageId: string): Promise<{ deleted: true; id: string }> {
    const page = await this.firestore.getById<StudioPageDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      pageId,
    );
    if (!page || page.storeId !== storeId) {
      throw new NotFoundException('Studio page not found');
    }
    if (page.slug === 'home') {
      throw new BadRequestException('The primary home page cannot be deleted');
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.STUDIO_PAGES, pageId);
    return { deleted: true, id: pageId };
  }

  // Reusable Section / Page Templates
  async listTemplates(storeId: string): Promise<StudioTemplateDocument[]> {
    const list = await this.firestore.query<StudioTemplateDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_TEMPLATES,
      {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 80,
      },
    );
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async createTemplate(
    storeId: string,
    dto: CreateStudioTemplateDto,
    user: AuthenticatedUser,
  ): Promise<StudioTemplateDocument> {
    const now = new Date().toISOString();
    const tpl: StudioTemplateDocument = {
      id: genId('tpl'),
      storeId,
      kind: dto.kind,
      nameEn: dto.nameEn.trim(),
      nameAr: dto.nameAr.trim(),
      category: dto.category?.trim() || 'custom',
      blocks: (dto.blocks as StudioBlock[]) || [],
      themeTokens: dto.themeTokens ? { ...dto.themeTokens } : undefined,
      createdBy: user.id,
      createdAt: now,
      updatedAt: now,
    };
    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_TEMPLATES, tpl.id, tpl);
    return tpl;
  }

  async deleteTemplate(storeId: string, templateId: string): Promise<{ deleted: true; id: string }> {
    const tpl = await this.firestore.getById<StudioTemplateDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_TEMPLATES,
      templateId,
    );
    if (!tpl || tpl.storeId !== storeId) {
      throw new NotFoundException('Studio template not found');
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.STUDIO_TEMPLATES, templateId);
    return { deleted: true, id: templateId };
  }

  async getPublicPublishedPage(storeKey: string, slug: string) {
    const normalizedKey = storeKey.trim();
    let store = await this.firestore.getById<Record<string, any>>(
      FIRESTORE_COLLECTIONS.STORES,
      normalizedKey,
    );
    if (!store) {
      const bySubdomain = await this.firestore.query<Record<string, any>>(
        FIRESTORE_COLLECTIONS.STORES,
        {
          filters: [{ field: 'subdomain', op: '==', value: normalizedKey.toLowerCase() }],
          limit: 1,
        },
      );
      store = bySubdomain[0] || null;
    }
    if (!store) {
      const byLegacyId = await this.firestore.query<Record<string, any>>(
        FIRESTORE_COLLECTIONS.STORES,
        {
          filters: [{ field: 'legacyId', op: '==', value: normalizedKey }],
          limit: 1,
        },
      );
      store = byLegacyId[0] || null;
    }
    if (!store || store.deletedAt) {
      throw new NotFoundException('Store not found');
    }

    const pages = await this.firestore.query<StudioPageDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      {
        filters: [
          { field: 'storeId', op: '==', value: store.id },
          { field: 'slug', op: '==', value: slug.trim().toLowerCase() },
        ],
        limit: 1,
      },
    );
    const page = pages[0];
    if (!page || page.status !== 'PUBLISHED') {
      throw new NotFoundException('Published Studio page not found');
    }

    // Hydrate real live products & categories for storefront blocks
    const liveCatalog = await this.getLiveCatalogContext(store.id);

    // Hydrate any public custom schema collections bound to blocks
    const boundSlugs = Array.from(
      new Set(
        (page.publishedBlocks || [])
          .filter((b) => b.visible && b.dataBinding?.source === 'custom_schema' && b.dataBinding?.schemaSlug)
          .map((b) => String(b.dataBinding!.schemaSlug)),
      ),
    );

    const boundCollections: Record<string, { schema: StudioSchemaDocument; records: StudioRecordDocument[] }> = {};
    for (const schemaSlug of boundSlugs) {
      const schemas = await this.firestore.query<StudioSchemaDocument>(
        FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
        {
          filters: [
            { field: 'storeId', op: '==', value: store.id },
            { field: 'slug', op: '==', value: schemaSlug },
          ],
          limit: 1,
        },
      );
      const schema = schemas[0];
      if (schema && schema.isPublicRead) {
        const records = await this.firestore.query<StudioRecordDocument>(
          FIRESTORE_COLLECTIONS.STUDIO_RECORDS,
          {
            filters: [
              { field: 'storeId', op: '==', value: store.id },
              { field: 'schemaId', op: '==', value: schema.id },
              { field: 'status', op: '==', value: 'ACTIVE' },
            ],
            limit: 50,
          },
        );
        boundCollections[schemaSlug] = { schema, records };
      }
    }

    return {
      storeId: store.id,
      storeName: store.name,
      storeSubdomain: store.subdomain || store.id,
      currency: store.currency || 'EGP',
      slug: page.slug,
      titleEn: page.titleEn,
      titleAr: page.titleAr,
      publishedVersion: page.publishedVersion,
      publishedAt: page.publishedAt,
      hasMerchantPublish: page.publishedBy !== 'system' || (page.publishedVersion || 0) > 1,
      themeTokens: page.publishedThemeTokens || page.themeTokens,
      blocks: page.publishedBlocks,
      seo: page.seo || {},
      liveProducts: liveCatalog.products,
      liveCategories: liveCatalog.categories,
      boundCollections,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PILLAR 2: POS OPERATIONS STUDIO (LAYOUT, RULES, RECEIPT TEMPLATE)
  // ═══════════════════════════════════════════════════════════════════════════

  async getPosConfig(storeId: string): Promise<StudioPosConfigDocument> {
    const docId = `pos_cfg_${storeId}`;
    const existing = await this.firestore.getById<StudioPosConfigDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_POS_CONFIGS,
      docId,
    );
    if (existing) {
      return {
        ...existing,
        quickTiles: Array.isArray(existing.quickTiles) ? existing.quickTiles : [],
        quickCashDenominations: Array.isArray(existing.quickCashDenominations)
          ? existing.quickCashDenominations
          : [],
        enabledPaymentMethods: Array.isArray(existing.enabledPaymentMethods)
          ? existing.enabledPaymentMethods
          : ['CASH'],
      };
    }

    const storeName = await this.getStoreName(storeId);
    const created = buildDefaultPosConfig(storeId, storeName);
    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_POS_CONFIGS, docId, created);
    return created;
  }

  async updatePosConfig(
    storeId: string,
    dto: UpdateStudioPosConfigDto,
    user: AuthenticatedUser,
  ): Promise<StudioPosConfigDocument> {
    const current = await this.getPosConfig(storeId);

    const nextMaxDiscount =
      dto.maxCashierDiscountPercent !== undefined
        ? dto.maxCashierDiscountPercent
        : current.maxCashierDiscountPercent;
    const nextPinThreshold =
      dto.requireManagerPinAboveDiscountPercent !== undefined
        ? dto.requireManagerPinAboveDiscountPercent
        : current.requireManagerPinAboveDiscountPercent;

    if (nextPinThreshold > nextMaxDiscount) {
      throw new BadRequestException(
        'Manager PIN discount threshold cannot exceed maximum cashier discount percent',
      );
    }
    if (dto.enabledPaymentMethods && dto.enabledPaymentMethods.length === 0) {
      throw new BadRequestException('At least one POS payment method must remain enabled');
    }

    const updated: StudioPosConfigDocument = {
      ...current,
      layoutMode: dto.layoutMode ?? current.layoutMode,
      gridColumns: dto.gridColumns ?? current.gridColumns,
      tileSize: dto.tileSize ?? current.tileSize,
      showProductImages: dto.showProductImages ?? current.showProductImages,
      showStockBadges: dto.showStockBadges ?? current.showStockBadges,
      enableBarcodeFocusLock: dto.enableBarcodeFocusLock ?? current.enableBarcodeFocusLock,
      enableSoundFeedback: dto.enableSoundFeedback ?? current.enableSoundFeedback,
      autoPrintReceipt: dto.autoPrintReceipt ?? current.autoPrintReceipt,
      blindShiftClose: dto.blindShiftClose ?? current.blindShiftClose,
      requireManagerPinAboveDiscountPercent: nextPinThreshold,
      maxCashierDiscountPercent: nextMaxDiscount,
      quickCashDenominations: dto.quickCashDenominations ?? current.quickCashDenominations,
      enabledPaymentMethods: dto.enabledPaymentMethods ?? current.enabledPaymentMethods,
      enabledActions: dto.enabledActions
        ? { ...current.enabledActions, ...(dto.enabledActions as StudioPosConfigDocument['enabledActions']) }
        : current.enabledActions,
      quickTiles:
        dto.quickTiles !== undefined
          ? (dto.quickTiles as unknown as StudioPosConfigDocument['quickTiles'])
          : current.quickTiles,
      receipt: dto.receipt
        ? { ...current.receipt, ...(dto.receipt as unknown as StudioPosConfigDocument['receipt']) }
        : current.receipt,
      updatedBy: user.id,
      updatedAt: new Date().toISOString(),
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_POS_CONFIGS, current.id, updated);
    await this.syncPosConfigToStoreSettings(storeId, updated);
    return updated;
  }

  async resetPosConfig(storeId: string, user: AuthenticatedUser): Promise<StudioPosConfigDocument> {
    const storeName = await this.getStoreName(storeId);
    const fresh = buildDefaultPosConfig(storeId, storeName);
    fresh.updatedBy = user.id;
    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_POS_CONFIGS, fresh.id, fresh);
    await this.syncPosConfigToStoreSettings(storeId, fresh);
    return fresh;
  }

  /**
   * Propagates operational Studio POS Designer settings into `Store.posConfig`
   * so `PosSettingsService`, `PosCheckoutService`, and receipt generation stay 100% aligned.
   */
  private async syncPosConfigToStoreSettings(
    storeId: string,
    cfg: StudioPosConfigDocument,
  ): Promise<void> {
    const store = await this.firestore.getById<Record<string, any>>(
      FIRESTORE_COLLECTIONS.STORES,
      storeId,
    );
    if (!store) return;

    const existingPosConfig =
      store.posConfig && typeof store.posConfig === 'object' ? store.posConfig : {};
    const existingTenders =
      existingPosConfig.tenders && typeof existingPosConfig.tenders === 'object'
        ? existingPosConfig.tenders
        : {};

    const methods = new Set(Array.isArray(cfg.enabledPaymentMethods) ? cfg.enabledPaymentMethods : ['CASH']);
    const actions = cfg.enabledActions || ({} as StudioPosConfigDocument['enabledActions']);
    const receipt = cfg.receipt || ({} as StudioPosConfigDocument['receipt']);

    const mergedPosConfig = {
      ...existingPosConfig,
      autoPrintReceipt: Boolean(cfg.autoPrintReceipt),
      maxCashierDiscountPercent: Number(cfg.maxCashierDiscountPercent ?? 10),
      allowCashierDiscounts: actions.applyDiscount !== false,
      allowSplitPayments: actions.splitPayment !== false && (methods.has('SPLIT') || methods.size > 1),
      allowSuspendedSales: actions.holdCart !== false,
      allowPriceOverride: Boolean(actions.customPriceOverride),
      receiptPaperWidth: receipt.paperWidth || existingPosConfig.receiptPaperWidth || '80mm',
      showTaxOnReceipt: receipt.showTaxBreakdown !== false,
      showQrOnReceipt: receipt.showQrCode !== false,
      receiptHeader: receipt.headerEn ?? existingPosConfig.receiptHeader ?? '',
      receiptHeaderAr: receipt.headerAr ?? existingPosConfig.receiptHeaderAr ?? '',
      receiptFooter: receipt.footerEn ?? existingPosConfig.receiptFooter ?? '',
      receiptFooterAr: receipt.footerAr ?? existingPosConfig.receiptFooterAr ?? '',
      returnPolicy: receipt.legalNoticeEn ?? existingPosConfig.returnPolicy ?? '',
      returnPolicyAr: receipt.legalNoticeAr ?? existingPosConfig.returnPolicyAr ?? '',
      tenders: {
        ...existingTenders,
        cash: methods.has('CASH'),
        card: methods.has('CARD'),
        kashier: methods.has('CARD') || methods.has('WALLET'),
        wallet: methods.has('WALLET'),
        instapay: methods.has('INSTAPAY'),
      },
    };

    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, storeId, {
      posConfig: mergedPosConfig,
      updatedAt: new Date().toISOString(),
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PILLAR 3: DATA BUILDER & DATA MANAGEMENT (SCHEMAS, IMPACT, BULK, CSV)
  // ═══════════════════════════════════════════════════════════════════════════

  private validateSchemaFields(fields: StudioSchemaField[]): void {
    if (!fields || fields.length === 0) {
      throw new BadRequestException('A data schema must define at least one field');
    }
    const seen = new Set<string>();
    for (const f of fields) {
      const normalized = f.key.trim();
      if (seen.has(normalized)) {
        throw new BadRequestException(`Duplicate field key "${normalized}" in schema`);
      }
      seen.add(normalized);
      if ((f.type === 'select' || f.type === 'multiselect') && (!f.options || f.options.length === 0)) {
        throw new BadRequestException(`Selection field "${normalized}" must define at least one option`);
      }
    }
  }

  private validateRecordAgainstSchema(
    schema: StudioSchemaDocument,
    data: Record<string, unknown>,
  ): Record<string, unknown> {
    const sanitized: Record<string, unknown> = {};
    for (const field of schema.fields) {
      const raw = data[field.key];
      const isEmpty =
        raw === undefined ||
        raw === null ||
        raw === '' ||
        (Array.isArray(raw) && raw.length === 0);

      if (isEmpty) {
        if (field.required) {
          throw new BadRequestException(`Field "${field.labelEn}" (${field.key}) is required`);
        }
        if (field.defaultValue !== undefined) {
          sanitized[field.key] = field.defaultValue;
        }
        continue;
      }

      switch (field.type) {
        case 'number':
        case 'decimal':
        case 'currency': {
          const num = Number(raw);
          if (Number.isNaN(num)) {
            throw new BadRequestException(`Field "${field.key}" must be a valid number`);
          }
          if (field.min !== undefined && num < field.min) {
            throw new BadRequestException(`Field "${field.key}" must be at least ${field.min}`);
          }
          if (field.max !== undefined && num > field.max) {
            throw new BadRequestException(`Field "${field.key}" must be at most ${field.max}`);
          }
          sanitized[field.key] = num;
          break;
        }
        case 'boolean': {
          if (typeof raw === 'string') {
            sanitized[field.key] = ['true', '1', 'yes'].includes(raw.trim().toLowerCase());
          } else {
            sanitized[field.key] = Boolean(raw);
          }
          break;
        }
        case 'select': {
          const strVal = String(raw);
          if (field.options && field.options.length > 0 && !field.options.includes(strVal)) {
            throw new BadRequestException(
              `Field "${field.key}" must be one of: ${field.options.join(', ')}`,
            );
          }
          sanitized[field.key] = strVal;
          break;
        }
        case 'multiselect': {
          const arr = Array.isArray(raw)
            ? raw.map((v) => String(v).trim()).filter(Boolean)
            : String(raw)
                .split(',')
                .map((v) => v.trim())
                .filter(Boolean);
          if (field.options && field.options.length > 0) {
            const invalid = arr.filter((v) => !field.options!.includes(v));
            if (invalid.length > 0) {
              throw new BadRequestException(
                `Field "${field.key}" contains invalid option(s): ${invalid.join(', ')}`,
              );
            }
          }
          sanitized[field.key] = arr;
          break;
        }
        case 'email': {
          const email = String(raw).trim();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw new BadRequestException(`Field "${field.key}" must be a valid email address`);
          }
          sanitized[field.key] = email;
          break;
        }
        case 'url':
        case 'image_url':
        case 'file_url': {
          const urlVal = String(raw).trim();
          if (urlVal && !/^https?:\/\/|^\/api\/|^\//.test(urlVal)) {
            throw new BadRequestException(`Field "${field.key}" must be a valid http(s) or asset URL`);
          }
          sanitized[field.key] = urlVal;
          break;
        }
        case 'json': {
          if (typeof raw === 'string') {
            try {
              sanitized[field.key] = JSON.parse(raw);
            } catch {
              throw new BadRequestException(`Field "${field.key}" must be valid JSON`);
            }
          } else {
            sanitized[field.key] = raw;
          }
          break;
        }
        default: {
          const strVal = String(raw);
          if (field.minLength !== undefined && strVal.length < field.minLength) {
            throw new BadRequestException(
              `Field "${field.key}" must be at least ${field.minLength} characters`,
            );
          }
          if (field.maxLength !== undefined && strVal.length > field.maxLength) {
            throw new BadRequestException(
              `Field "${field.key}" must be at most ${field.maxLength} characters`,
            );
          }
          sanitized[field.key] = strVal;
          break;
        }
      }
    }
    return sanitized;
  }

  async listSchemas(storeId: string): Promise<StudioSchemaDocument[]> {
    const schemas = await this.firestore.query<StudioSchemaDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
      {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 100,
      },
    );

    const enriched = await Promise.all(
      schemas.map(async (schema) => {
        const records = await this.firestore.query<StudioRecordDocument>(
          FIRESTORE_COLLECTIONS.STUDIO_RECORDS,
          {
            filters: [
              { field: 'storeId', op: '==', value: storeId },
              { field: 'schemaId', op: '==', value: schema.id },
            ],
            limit: 200,
          },
        );
        return { ...schema, recordCount: records.length };
      }),
    );

    return enriched.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async createSchema(
    storeId: string,
    dto: CreateStudioSchemaDto,
    user: AuthenticatedUser,
  ): Promise<StudioSchemaDocument> {
    const slug = dto.slug.trim().toLowerCase();
    this.validateSchemaFields(dto.fields as StudioSchemaField[]);

    const dupes = await this.firestore.query<StudioSchemaDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'slug', op: '==', value: slug },
        ],
        limit: 1,
      },
    );
    if (dupes.length > 0) {
      throw new ConflictException(`A data schema with slug "${slug}" already exists`);
    }

    const now = new Date().toISOString();
    const schema: StudioSchemaDocument = {
      id: genId('sch'),
      storeId,
      slug,
      nameEn: dto.nameEn.trim(),
      nameAr: dto.nameAr.trim(),
      descriptionEn: dto.descriptionEn?.trim() || '',
      descriptionAr: dto.descriptionAr?.trim() || '',
      icon: dto.icon || 'Database',
      isPublicRead: dto.isPublicRead ?? true,
      version: 1,
      fields: dto.fields as StudioSchemaField[],
      recordCount: 0,
      createdBy: user.id,
      updatedBy: user.id,
      createdAt: now,
      updatedAt: now,
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS, schema.id, schema);
    return schema;
  }

  async analyzeSchemaImpact(
    storeId: string,
    schemaId: string,
    dto: SchemaImpactCheckDto,
  ) {
    const schema = await this.firestore.getById<StudioSchemaDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
      schemaId,
    );
    if (!schema || schema.storeId !== storeId) {
      throw new NotFoundException('Data schema not found');
    }

    const records = await this.firestore.query<StudioRecordDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_RECORDS,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'schemaId', op: '==', value: schemaId },
        ],
        limit: 250,
      },
    );

    const nextByKey = new Map(dto.fields.map((f) => [f.key, f]));
    const removedFields: Array<{ key: string; affectedRecords: number }> = [];
    const typeChanges: Array<{ key: string; from: string; to: string; affectedRecords: number }> = [];
    const newlyRequired: Array<{ key: string; missingInRecords: number }> = [];

    for (const prev of schema.fields) {
      const next = nextByKey.get(prev.key);
      if (!next) {
        const affected = records.filter(
          (r) => r.data[prev.key] !== undefined && r.data[prev.key] !== null && r.data[prev.key] !== '',
        ).length;
        removedFields.push({ key: prev.key, affectedRecords: affected });
      } else if (next.type !== prev.type) {
        const affected = records.filter((r) => r.data[prev.key] !== undefined).length;
        typeChanges.push({ key: prev.key, from: prev.type, to: next.type, affectedRecords: affected });
      }
    }

    for (const next of dto.fields) {
      const prev = schema.fields.find((f) => f.key === next.key);
      if (next.required && (!prev || !prev.required)) {
        const missing = records.filter(
          (r) => r.data[next.key] === undefined || r.data[next.key] === null || r.data[next.key] === '',
        ).length;
        if (missing > 0) {
          newlyRequired.push({ key: next.key, missingInRecords: missing });
        }
      }
    }

    return {
      totalRecords: records.length,
      isDestructive:
        removedFields.some((r) => r.affectedRecords > 0) ||
        typeChanges.some((t) => t.affectedRecords > 0) ||
        newlyRequired.length > 0,
      removedFields,
      typeChanges,
      newlyRequired,
    };
  }

  async updateSchema(
    storeId: string,
    schemaId: string,
    dto: UpdateStudioSchemaDto,
    user: AuthenticatedUser,
  ): Promise<StudioSchemaDocument> {
    const schema = await this.firestore.getById<StudioSchemaDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
      schemaId,
    );
    if (!schema || schema.storeId !== storeId) {
      throw new NotFoundException('Data schema not found');
    }

    if (dto.fields) {
      this.validateSchemaFields(dto.fields as StudioSchemaField[]);
    }

    const updated: StudioSchemaDocument = {
      ...schema,
      nameEn: dto.nameEn !== undefined ? dto.nameEn.trim() : schema.nameEn,
      nameAr: dto.nameAr !== undefined ? dto.nameAr.trim() : schema.nameAr,
      descriptionEn:
        dto.descriptionEn !== undefined ? dto.descriptionEn.trim() : schema.descriptionEn,
      descriptionAr:
        dto.descriptionAr !== undefined ? dto.descriptionAr.trim() : schema.descriptionAr,
      icon: dto.icon !== undefined ? dto.icon : schema.icon,
      isPublicRead: dto.isPublicRead !== undefined ? dto.isPublicRead : schema.isPublicRead,
      version: (schema.version || 1) + 1,
      fields: dto.fields !== undefined ? (dto.fields as StudioSchemaField[]) : schema.fields,
      updatedBy: user.id,
      updatedAt: new Date().toISOString(),
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS, schemaId, updated);
    return updated;
  }

  async deleteSchema(storeId: string, schemaId: string): Promise<{ deleted: true; id: string }> {
    const schema = await this.firestore.getById<StudioSchemaDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
      schemaId,
    );
    if (!schema || schema.storeId !== storeId) {
      throw new NotFoundException('Data schema not found');
    }

    const records = await this.firestore.query<StudioRecordDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_RECORDS,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'schemaId', op: '==', value: schemaId },
        ],
        limit: 250,
      },
    );

    await Promise.all(
      records.map((rec) => this.firestore.delete(FIRESTORE_COLLECTIONS.STUDIO_RECORDS, rec.id)),
    );
    await this.firestore.delete(FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS, schemaId);
    return { deleted: true, id: schemaId };
  }

  async listRecords(
    storeId: string,
    schemaId: string,
    search?: string,
    status?: string,
    sortBy?: string,
    sortDir?: 'asc' | 'desc',
    page = 1,
    pageSize = 50,
  ): Promise<{
    schema: StudioSchemaDocument;
    records: StudioRecordDocument[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const schema = await this.firestore.getById<StudioSchemaDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
      schemaId,
    );
    if (!schema || schema.storeId !== storeId) {
      throw new NotFoundException('Data schema not found');
    }

    let records = await this.firestore.query<StudioRecordDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_RECORDS,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'schemaId', op: '==', value: schemaId },
        ],
        limit: 250,
      },
    );

    if (status && status !== 'ALL') {
      records = records.filter((r) => r.status === status);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      records = records.filter((r) => JSON.stringify(r.data).toLowerCase().includes(q));
    }

    const dir = sortDir === 'asc' ? 1 : -1;
    records.sort((a, b) => {
      if (sortBy && sortBy !== 'updatedAt') {
        const av = String(a.data[sortBy] ?? '');
        const bv = String(b.data[sortBy] ?? '');
        return av.localeCompare(bv) * dir;
      }
      return a.updatedAt.localeCompare(b.updatedAt) * dir;
    });

    const total = records.length;
    const safePage = Math.max(1, Number(page) || 1);
    const safeSize = Math.min(Math.max(1, Number(pageSize) || 50), 100);
    const start = (safePage - 1) * safeSize;
    const paged = records.slice(start, start + safeSize);

    return { schema, records: paged, total, page: safePage, pageSize: safeSize };
  }

  async createRecord(
    storeId: string,
    schemaId: string,
    dto: CreateStudioRecordDto,
    user: AuthenticatedUser,
  ): Promise<StudioRecordDocument> {
    const schema = await this.firestore.getById<StudioSchemaDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
      schemaId,
    );
    if (!schema || schema.storeId !== storeId) {
      throw new NotFoundException('Data schema not found');
    }

    const sanitizedData = this.validateRecordAgainstSchema(schema, dto.data || {});

    const uniqueFields = schema.fields.filter((f) => f.unique);
    if (uniqueFields.length > 0) {
      const existingRecords = await this.firestore.query<StudioRecordDocument>(
        FIRESTORE_COLLECTIONS.STUDIO_RECORDS,
        {
          filters: [
            { field: 'storeId', op: '==', value: storeId },
            { field: 'schemaId', op: '==', value: schemaId },
          ],
          limit: 250,
        },
      );
      for (const uf of uniqueFields) {
        const val = sanitizedData[uf.key];
        if (val !== undefined && existingRecords.some((r) => r.data[uf.key] === val)) {
          throw new ConflictException(`Field "${uf.key}" must be unique; "${String(val)}" already exists`);
        }
      }
    }

    const now = new Date().toISOString();
    const record: StudioRecordDocument = {
      id: genId('rec'),
      storeId,
      schemaId: schema.id,
      schemaSlug: schema.slug,
      status: dto.status || 'ACTIVE',
      data: sanitizedData,
      createdBy: user.id,
      updatedBy: user.id,
      createdAt: now,
      updatedAt: now,
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_RECORDS, record.id, record);

    this.dispatchEventWorkflows(storeId, 'studio.record_created', {
      schemaSlug: schema.slug,
      recordId: record.id,
      record: record.data,
    }, user).catch((err) => this.logger.warn(`Workflow dispatch warning: ${String(err)}`));

    return record;
  }

  async updateRecord(
    storeId: string,
    schemaId: string,
    recordId: string,
    dto: UpdateStudioRecordDto,
    user: AuthenticatedUser,
  ): Promise<StudioRecordDocument> {
    const [schema, record] = await Promise.all([
      this.firestore.getById<StudioSchemaDocument>(FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS, schemaId),
      this.firestore.getById<StudioRecordDocument>(FIRESTORE_COLLECTIONS.STUDIO_RECORDS, recordId),
    ]);

    if (!schema || schema.storeId !== storeId) {
      throw new NotFoundException('Data schema not found');
    }
    if (!record || record.storeId !== storeId || record.schemaId !== schemaId) {
      throw new NotFoundException('Record not found');
    }

    const mergedRaw = dto.data ? { ...record.data, ...dto.data } : record.data;
    const sanitizedData = this.validateRecordAgainstSchema(schema, mergedRaw);

    const updated: StudioRecordDocument = {
      ...record,
      status: dto.status ?? record.status,
      data: sanitizedData,
      updatedBy: user.id,
      updatedAt: new Date().toISOString(),
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_RECORDS, recordId, updated);
    return updated;
  }

  async deleteRecord(
    storeId: string,
    schemaId: string,
    recordId: string,
  ): Promise<{ deleted: true; id: string }> {
    const record = await this.firestore.getById<StudioRecordDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_RECORDS,
      recordId,
    );
    if (!record || record.storeId !== storeId || record.schemaId !== schemaId) {
      throw new NotFoundException('Record not found');
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.STUDIO_RECORDS, recordId);
    return { deleted: true, id: recordId };
  }

  async bulkRecords(
    storeId: string,
    schemaId: string,
    dto: BulkStudioRecordsDto,
    user: AuthenticatedUser,
  ): Promise<{ affectedCount: number; action: string }> {
    const schema = await this.firestore.getById<StudioSchemaDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
      schemaId,
    );
    if (!schema || schema.storeId !== storeId) {
      throw new NotFoundException('Data schema not found');
    }
    if (!dto.recordIds || dto.recordIds.length === 0) {
      throw new BadRequestException('No record IDs provided');
    }

    let affectedCount = 0;
    const now = new Date().toISOString();
    for (const id of dto.recordIds.slice(0, 100)) {
      const rec = await this.firestore.getById<StudioRecordDocument>(
        FIRESTORE_COLLECTIONS.STUDIO_RECORDS,
        id,
      );
      if (!rec || rec.storeId !== storeId || rec.schemaId !== schemaId) continue;

      if (dto.action === 'delete') {
        await this.firestore.delete(FIRESTORE_COLLECTIONS.STUDIO_RECORDS, id);
        affectedCount++;
      } else if (dto.action === 'set_status' && dto.status) {
        await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_RECORDS, id, {
          ...rec,
          status: dto.status,
          updatedBy: user.id,
          updatedAt: now,
        });
        affectedCount++;
      }
    }
    return { affectedCount, action: dto.action };
  }

  async importRecords(
    storeId: string,
    schemaId: string,
    dto: ImportStudioRecordsDto,
    user: AuthenticatedUser,
  ): Promise<{
    dryRun: boolean;
    totalRows: number;
    validCount: number;
    invalidCount: number;
    createdCount: number;
    errors: Array<{ rowIndex: number; message: string }>;
  }> {
    const schema = await this.firestore.getById<StudioSchemaDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
      schemaId,
    );
    if (!schema || schema.storeId !== storeId) {
      throw new NotFoundException('Data schema not found');
    }

    const dryRun = Boolean(dto.dryRun);
    const rows = (dto.rows || []).slice(0, 200);
    const uniqueFields = schema.fields.filter((f) => f.unique);

    const existingRecords =
      uniqueFields.length > 0
        ? await this.firestore.query<StudioRecordDocument>(FIRESTORE_COLLECTIONS.STUDIO_RECORDS, {
            filters: [
              { field: 'storeId', op: '==', value: storeId },
              { field: 'schemaId', op: '==', value: schemaId },
            ],
            limit: 250,
          })
        : [];

    const seenUnique = new Map<string, Set<string>>();
    for (const uf of uniqueFields) {
      const set = new Set<string>();
      for (const r of existingRecords) {
        if (r.data[uf.key] !== undefined && r.data[uf.key] !== null) {
          set.add(String(r.data[uf.key]));
        }
      }
      seenUnique.set(uf.key, set);
    }

    const errors: Array<{ rowIndex: number; message: string }> = [];
    const validSanitized: Array<Record<string, unknown>> = [];

    rows.forEach((rawRow, idx) => {
      try {
        const sanitized = this.validateRecordAgainstSchema(schema, rawRow);
        for (const uf of uniqueFields) {
          const val = sanitized[uf.key];
          if (val !== undefined && val !== null) {
            const keySet = seenUnique.get(uf.key)!;
            if (keySet.has(String(val))) {
              throw new Error(`Duplicate unique value "${String(val)}" for field "${uf.key}"`);
            }
            keySet.add(String(val));
          }
        }
        validSanitized.push(sanitized);
      } catch (err) {
        errors.push({
          rowIndex: idx + 1,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    });

    let createdCount = 0;
    if (!dryRun && validSanitized.length > 0) {
      const now = new Date().toISOString();
      for (const data of validSanitized) {
        const rec: StudioRecordDocument = {
          id: genId('rec'),
          storeId,
          schemaId: schema.id,
          schemaSlug: schema.slug,
          status: 'ACTIVE',
          data,
          createdBy: user.id,
          updatedBy: user.id,
          createdAt: now,
          updatedAt: now,
        };
        await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_RECORDS, rec.id, rec);
        createdCount++;
      }
    }

    return {
      dryRun,
      totalRows: rows.length,
      validCount: validSanitized.length,
      invalidCount: errors.length,
      createdCount,
      errors,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PILLAR 4: VISUAL DATA WORKFLOWS & AUTOMATION ENGINE
  // ═══════════════════════════════════════════════════════════════════════════

  private validateWorkflowActions(actions: StudioWorkflowDocument['actions']): void {
    for (const action of actions) {
      if (action.type === 'webhook_dispatch') {
        const url = String(action.config?.url || '');
        if (!url) {
          throw new BadRequestException(`Webhook action "${action.label}" requires a target URL`);
        }
        assertSafeWebhookUrl(url);
      }
    }
  }

  async listWorkflows(storeId: string): Promise<StudioWorkflowDocument[]> {
    const workflows = await this.firestore.query<StudioWorkflowDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_WORKFLOWS,
      {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 100,
      },
    );
    return workflows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async createWorkflow(
    storeId: string,
    dto: CreateStudioWorkflowDto,
    user: AuthenticatedUser,
  ): Promise<StudioWorkflowDocument> {
    this.validateWorkflowActions(dto.actions as StudioWorkflowDocument['actions']);

    const now = new Date().toISOString();
    const workflow: StudioWorkflowDocument = {
      id: genId('wf'),
      storeId,
      nameEn: dto.nameEn.trim(),
      nameAr: dto.nameAr.trim(),
      descriptionEn: dto.descriptionEn?.trim() || '',
      descriptionAr: dto.descriptionAr?.trim() || '',
      trigger: dto.trigger,
      triggerSchemaSlug: dto.triggerSchemaSlug?.trim() || undefined,
      conditionLogic: dto.conditionLogic || 'AND',
      conditions: dto.conditions || [],
      actions: dto.actions || [],
      isActive: dto.isActive ?? true,
      runCount: 0,
      lastRunAt: null,
      lastRunStatus: null,
      createdBy: user.id,
      updatedBy: user.id,
      createdAt: now,
      updatedAt: now,
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_WORKFLOWS, workflow.id, workflow);
    return workflow;
  }

  async updateWorkflow(
    storeId: string,
    workflowId: string,
    dto: UpdateStudioWorkflowDto,
    user: AuthenticatedUser,
  ): Promise<StudioWorkflowDocument> {
    const workflow = await this.firestore.getById<StudioWorkflowDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_WORKFLOWS,
      workflowId,
    );
    if (!workflow || workflow.storeId !== storeId) {
      throw new NotFoundException('Workflow not found');
    }

    if (dto.actions) {
      this.validateWorkflowActions(dto.actions as StudioWorkflowDocument['actions']);
    }

    const updated: StudioWorkflowDocument = {
      ...workflow,
      nameEn: dto.nameEn !== undefined ? dto.nameEn.trim() : workflow.nameEn,
      nameAr: dto.nameAr !== undefined ? dto.nameAr.trim() : workflow.nameAr,
      descriptionEn:
        dto.descriptionEn !== undefined ? dto.descriptionEn.trim() : workflow.descriptionEn,
      descriptionAr:
        dto.descriptionAr !== undefined ? dto.descriptionAr.trim() : workflow.descriptionAr,
      trigger: dto.trigger ?? workflow.trigger,
      triggerSchemaSlug:
        dto.triggerSchemaSlug !== undefined ? dto.triggerSchemaSlug : workflow.triggerSchemaSlug,
      conditionLogic: dto.conditionLogic ?? workflow.conditionLogic,
      conditions: dto.conditions ?? workflow.conditions,
      actions: dto.actions ?? workflow.actions,
      isActive: dto.isActive ?? workflow.isActive,
      updatedBy: user.id,
      updatedAt: new Date().toISOString(),
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_WORKFLOWS, workflowId, updated);
    return updated;
  }

  async deleteWorkflow(storeId: string, workflowId: string): Promise<{ deleted: true; id: string }> {
    const workflow = await this.firestore.getById<StudioWorkflowDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_WORKFLOWS,
      workflowId,
    );
    if (!workflow || workflow.storeId !== storeId) {
      throw new NotFoundException('Workflow not found');
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.STUDIO_WORKFLOWS, workflowId);
    return { deleted: true, id: workflowId };
  }

  private evaluateCondition(
    actual: unknown,
    operator: StudioConditionOperator,
    expected: unknown,
  ): boolean {
    switch (operator) {
      case 'eq':
        return String(actual ?? '') === String(expected ?? '');
      case 'neq':
        return String(actual ?? '') !== String(expected ?? '');
      case 'gt':
        return Number(actual) > Number(expected);
      case 'gte':
        return Number(actual) >= Number(expected);
      case 'lt':
        return Number(actual) < Number(expected);
      case 'lte':
        return Number(actual) <= Number(expected);
      case 'contains':
        return String(actual ?? '')
          .toLowerCase()
          .includes(String(expected ?? '').toLowerCase());
      case 'in': {
        const list = String(expected ?? '')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        return list.includes(String(actual ?? '').toLowerCase());
      }
      default:
        return false;
    }
  }

  async executeWorkflow(
    storeId: string,
    workflowId: string,
    dto: ExecuteStudioWorkflowDto,
    user: AuthenticatedUser,
  ): Promise<StudioWorkflowRunDocument> {
    const workflow = await this.firestore.getById<StudioWorkflowDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_WORKFLOWS,
      workflowId,
    );
    if (!workflow || workflow.storeId !== storeId) {
      throw new NotFoundException('Workflow not found');
    }

    const startMs = Date.now();
    const dryRun = dto.dryRun ?? true;
    const payload = dto.payload || {};

    const conditionResults = (workflow.conditions || []).map((cond) => {
      const actual = getByDotPath(payload, cond.field);
      const passed = this.evaluateCondition(actual, cond.operator, cond.value);
      return {
        conditionId: cond.id,
        field: cond.field,
        operator: cond.operator,
        expected: cond.value,
        actual: actual ?? null,
        passed,
      };
    });

    const matched =
      conditionResults.length === 0
        ? true
        : workflow.conditionLogic === 'OR'
          ? conditionResults.some((c) => c.passed)
          : conditionResults.every((c) => c.passed);

    const stepResults: StudioWorkflowRunStepResult[] = [];
    let hasFailure = false;

    if (matched) {
      for (const action of workflow.actions || []) {
        try {
          if (action.type === 'create_record') {
            const targetSlug = String(action.config?.schemaSlug || '');
            const rawFields = (action.config?.fields as Record<string, unknown>) || {};
            const resolvedFields: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(rawFields)) {
              resolvedFields[k] = typeof v === 'string' ? interpolateTemplate(v, payload) : v;
            }

            if (dryRun) {
              stepResults.push({
                actionId: action.id,
                type: action.type,
                label: action.label,
                status: 'SIMULATED',
                output: { schemaSlug: targetSlug, resolvedFields },
              });
            } else {
              const schemas = await this.firestore.query<StudioSchemaDocument>(
                FIRESTORE_COLLECTIONS.STUDIO_SCHEMAS,
                {
                  filters: [
                    { field: 'storeId', op: '==', value: storeId },
                    { field: 'slug', op: '==', value: targetSlug },
                  ],
                  limit: 1,
                },
              );
              const schema = schemas[0];
              if (!schema) {
                throw new Error(`Target schema "${targetSlug}" not found`);
              }
              const sanitized = this.validateRecordAgainstSchema(schema, resolvedFields);
              const now = new Date().toISOString();
              const rec: StudioRecordDocument = {
                id: genId('rec'),
                storeId,
                schemaId: schema.id,
                schemaSlug: schema.slug,
                status: 'ACTIVE',
                data: sanitized,
                createdBy: `workflow:${workflow.id}`,
                updatedBy: `workflow:${workflow.id}`,
                createdAt: now,
                updatedAt: now,
              };
              await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_RECORDS, rec.id, rec);
              stepResults.push({
                actionId: action.id,
                type: action.type,
                label: action.label,
                status: 'EXECUTED',
                output: { recordId: rec.id, schemaSlug: schema.slug },
              });
            }
          } else if (action.type === 'webhook_dispatch') {
            const url = String(action.config?.url || '');
            assertSafeWebhookUrl(url);
            stepResults.push({
              actionId: action.id,
              type: action.type,
              label: action.label,
              status: dryRun ? 'SIMULATED' : 'EXECUTED',
              output: {
                url,
                method: String(action.config?.method || 'POST'),
                previewBody: interpolateTemplate(
                  String(action.config?.bodyTemplate || '{"event":"{{trigger}}"}'),
                  payload,
                ),
              },
            });
          } else {
            const message = interpolateTemplate(
              String(action.config?.message || action.config?.tag || action.label),
              payload,
            );
            stepResults.push({
              actionId: action.id,
              type: action.type,
              label: action.label,
              status: dryRun ? 'SIMULATED' : 'EXECUTED',
              output: { message, config: action.config },
            });
          }
        } catch (err) {
          hasFailure = true;
          stepResults.push({
            actionId: action.id,
            type: action.type,
            label: action.label,
            status: 'FAILED',
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    const status: StudioWorkflowRunDocument['status'] = !matched
      ? 'SKIPPED'
      : hasFailure
        ? 'FAILED'
        : 'SUCCESS';

    const now = new Date().toISOString();
    const runDoc: StudioWorkflowRunDocument = {
      id: genId('wfr'),
      storeId,
      workflowId: workflow.id,
      workflowNameEn: workflow.nameEn,
      trigger: workflow.trigger,
      dryRun,
      matched,
      status,
      inputPayload: payload,
      conditionResults,
      stepResults,
      durationMs: Math.max(1, Date.now() - startMs),
      executedBy: user.id,
      createdAt: now,
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_WORKFLOW_RUNS, runDoc.id, runDoc);

    await this.firestore.set(FIRESTORE_COLLECTIONS.STUDIO_WORKFLOWS, workflow.id, {
      ...workflow,
      runCount: (workflow.runCount || 0) + 1,
      lastRunAt: now,
      lastRunStatus: status,
      updatedAt: now,
    });

    return runDoc;
  }

  async dispatchEventWorkflows(
    storeId: string,
    trigger: StudioWorkflowDocument['trigger'],
    payload: Record<string, unknown>,
    user: AuthenticatedUser,
  ): Promise<void> {
    const workflows = await this.firestore.query<StudioWorkflowDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_WORKFLOWS,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'trigger', op: '==', value: trigger },
          { field: 'isActive', op: '==', value: true },
        ],
        limit: 20,
      },
    );

    for (const wf of workflows) {
      if (wf.triggerSchemaSlug && payload.schemaSlug && wf.triggerSchemaSlug !== payload.schemaSlug) {
        continue;
      }
      await this.executeWorkflow(storeId, wf.id, { dryRun: false, payload }, user);
    }
  }

  async listWorkflowRuns(
    storeId: string,
    workflowId?: string,
    limit = 30,
  ): Promise<StudioWorkflowRunDocument[]> {
    const filters: Array<{ field: string; op: '=='; value: unknown }> = [
      { field: 'storeId', op: '==', value: storeId },
    ];
    if (workflowId) {
      filters.push({ field: 'workflowId', op: '==', value: workflowId });
    }
    const runs = await this.firestore.query<StudioWorkflowRunDocument>(
      FIRESTORE_COLLECTIONS.STUDIO_WORKFLOW_RUNS,
      {
        filters,
        limit: Math.min(Math.max(limit, 1), 100),
      },
    );
    return runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}
