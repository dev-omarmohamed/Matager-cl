import { Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { CacheService } from '../cache/cache.service';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { CreateProductDto, UpdateProductDto } from './dto/product.dto';

@Injectable()
export class CatalogService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
  ) {}

  async listProducts(
    storeId: string,
    opts: { page: number; limit: number; search?: string; category?: string; channel?: string },
  ) {
    const filters: Array<{ field: string; op: FirebaseFirestore.WhereFilterOp; value: unknown }> = [
      { field: 'storeId', op: '==', value: storeId },
    ];
    if (opts.category && opts.category !== 'All') {
      filters.push({ field: 'category', op: '==', value: opts.category });
    }

    const all = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
      filters,
      limit: 1000,
    });

    let filtered = all.filter((p) => !p.deletedAt && p.isActive !== false);
    const normalizeChannel = (p: any) =>
      String(p.sellingChannel || p.channel || 'BOTH')
        .trim()
        .toUpperCase();

    if (opts.channel === 'pos') {
      filtered = filtered.filter((p) => {
        const ch = normalizeChannel(p);
        return (
          ch === 'BOTH' ||
          ch === 'POS' ||
          ch === 'CASHIER' ||
          ch === 'ALL' ||
          ch.includes('POS') ||
          ch.includes('CASHIER')
        );
      });
    } else if (opts.channel === 'storefront') {
      filtered = filtered.filter((p) => {
        const ch = normalizeChannel(p);
        return (
          ch === 'BOTH' ||
          ch === 'STOREFRONT' ||
          ch === 'ONLINE' ||
          ch === 'ALL' ||
          ch.includes('STOREFRONT') ||
          ch.includes('ONLINE')
        );
      });
    } else if (opts.channel === 'storefront_only') {
      filtered = filtered.filter((p) => {
        const ch = normalizeChannel(p);
        return ch === 'STOREFRONT' || ch === 'ONLINE';
      });
    }

    if (opts.search) {
      const q = opts.search.trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.nameAr || '').toLowerCase().includes(q) ||
          String(p.sku || '').toLowerCase().includes(q) ||
          String(p.barcode || '').toLowerCase().includes(q) ||
          (Array.isArray(p.barcodes) && p.barcodes.some((b: string) => String(b).toLowerCase().includes(q))) ||
          String(p.brand || '').toLowerCase().includes(q),
      );
    }

    filtered.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const total = filtered.length;
    const start = (opts.page - 1) * opts.limit;
    const items = filtered.slice(start, start + opts.limit);

    return { items, meta: buildPaginationMeta(opts.page, opts.limit, total) };
  }

  async createProduct(storeId: string, dto: CreateProductDto) {
    const sku = dto.sku?.trim() || `SKU-${Date.now().toString().slice(-6)}`;
    const slug =
      dto.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || sku.toLowerCase();

    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.PRODUCTS, {
      storeId,
      name: dto.name.trim(),
      nameAr: dto.nameAr?.trim() || null,
      nameLower: dto.name.trim().toLowerCase(),
      slug,
      sku,
      barcode: dto.barcode?.trim() || null,
      barcodes: Array.isArray(dto.barcodes) ? dto.barcodes.map((b) => b.trim()).filter(Boolean) : [],
      brand: dto.brand || null,
      category: dto.category || dto.subCategory || dto.baseCategory || 'General',
      baseCategory: dto.baseCategory || null,
      subCategory: dto.subCategory || null,
      description: dto.description || null,
      notes: dto.notes || null,
      price: Number(dto.price),
      originalPrice: dto.originalPrice ?? null,
      costPrice: dto.costPrice ?? null,
      currency: dto.currency || 'EGP',
      stockQty: dto.stockQty ?? 0,
      sellingChannel: (dto.sellingChannel || 'both').toUpperCase(),
      primaryImage: dto.primaryImage || dto.images?.[0] || null,
      images: dto.images || [],
      variants: dto.variants || null,
      bundlesEnabled: dto.bundlesEnabled ?? false,
      bundles: dto.bundles || null,
      promoCode: dto.promoCode || null,
      promoDiscountPercent: dto.promoDiscountPercent ?? null,
      freeDelivery: dto.freeDelivery ?? false,
      attachedManual: dto.attachedManual || null,
      hidePrice: dto.hidePrice ?? false,
      askForPrice: dto.askForPrice ?? false,
      isDraft: dto.isDraft ?? false,
      unitOfMeasure: dto.unitOfMeasure || 'piece',
      unitConversions: dto.unitConversions || [],
      branchStock: dto.branchStock || {},
      damagedStockQty: 0,
      minSellingPrice: dto.minSellingPrice ?? null,
      taxExempt: dto.taxExempt ?? false,
      taxRateOverride: dto.taxRateOverride ?? null,
      lowStockThreshold: dto.lowStockThreshold ?? 5,
      isActive: true,
      deletedAt: null,
    });

    await this.cache.delByPrefix('storefront:');
    return created;
  }

  async updateProduct(storeId: string, productId: string, dto: UpdateProductDto) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, productId);
    if (!existing || existing.storeId !== storeId || existing.deletedAt) {
      throw new NotFoundException('Product not found');
    }

    const updates: Record<string, unknown> = { ...dto };
    if (dto.name !== undefined) {
      updates.name = dto.name.trim();
      updates.nameLower = dto.name.trim().toLowerCase();
    }
    if (dto.sellingChannel !== undefined) {
      updates.sellingChannel = dto.sellingChannel.toUpperCase();
    }

    await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCTS, existing.id, updates);
    await this.cache.delByPrefix('storefront:');
    return this.firestore.getById(FIRESTORE_COLLECTIONS.PRODUCTS, existing.id);
  }

  async importToPos(storeId: string, productId: string) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, productId);
    if (!existing || existing.storeId !== storeId || existing.deletedAt) {
      throw new NotFoundException('Product not found');
    }
    await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCTS, existing.id, {
      sellingChannel: 'BOTH',
    });
    await this.cache.delByPrefix('storefront:');
    return this.firestore.getById(FIRESTORE_COLLECTIONS.PRODUCTS, existing.id);
  }

  async deleteProduct(storeId: string, productId: string) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, productId);
    if (!existing || existing.storeId !== storeId || existing.deletedAt) {
      throw new NotFoundException('Product not found');
    }
    await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCTS, existing.id, {
      deletedAt: new Date().toISOString(),
      isActive: false,
    });
    await this.cache.delByPrefix('storefront:');
    return { deleted: true, id: existing.id };
  }
}
