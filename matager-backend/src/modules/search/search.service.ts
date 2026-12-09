import { Injectable } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { normalizeSearchText, scoreProductMatch } from '../storefront/utils/arabic-search.util';
import {
  isProductStorefrontVisible,
  sanitizePublicProduct,
} from '../storefront/utils/storefront-sanitizer.util';

export interface ProductSearchOptions {
  q?: string;
  storeId?: string;
  category?: string;
  channel?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: 'price_asc' | 'price_desc' | 'newest';
  page: number;
  limit: number;
}

@Injectable()
export class SearchService {
  constructor(private readonly firestore: FirestoreService) {}

  async searchProducts(opts: ProductSearchOptions) {
    const filters: Array<{ field: string; op: FirebaseFirestore.WhereFilterOp; value: unknown }> = [];
    if (opts.storeId) {
      filters.push({ field: 'storeId', op: '==', value: opts.storeId });
    }
    if (opts.category && opts.category !== 'All') {
      filters.push({ field: 'category', op: '==', value: opts.category });
    }

    // Bounded Firestore query (never unrestricted full-collection dump)
    const raw = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
      filters,
      limit: 250,
    });

    const term = (opts.q || '').trim();
    let results = raw.filter((p) => {
      if (!opts.channel || opts.channel === 'storefront' || opts.channel === 'online') {
        return isProductStorefrontVisible(p);
      }
      return !p.deletedAt && !p.isDraft && p.isActive !== false;
    });

    const scoreMap = new Map<string, number>();
    if (term) {
      results = results.filter((p) => {
        const s = scoreProductMatch(p, term);
        if (s > 0) {
          scoreMap.set(String(p.id), s);
          return true;
        }
        return false;
      });
    }
    if (opts.channel && opts.channel !== 'all') {
      results = results.filter((p) => {
        const ch = String(p.sellingChannel || 'BOTH').toUpperCase();
        return ch === 'BOTH' || ch === opts.channel!.toUpperCase();
      });
    }
    if (typeof opts.minPrice === 'number') {
      results = results.filter((p) => Number(p.price || 0) >= opts.minPrice!);
    }
    if (typeof opts.maxPrice === 'number') {
      results = results.filter((p) => Number(p.price || 0) <= opts.maxPrice!);
    }

    if (opts.sortBy === 'price_asc') {
      results.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    } else if (opts.sortBy === 'price_desc') {
      results.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    } else if (term && !opts.sortBy) {
      results.sort((a, b) => (scoreMap.get(String(b.id)) || 0) - (scoreMap.get(String(a.id)) || 0));
    } else {
      results.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    }

    const total = results.length;
    const start = (opts.page - 1) * opts.limit;
    return {
      items: results.slice(start, start + opts.limit).map((p) => sanitizePublicProduct(p)),
      meta: buildPaginationMeta(opts.page, opts.limit, total),
    };
  }

  async searchCategories(q?: string, storeId?: string) {
    const filters: Array<{ field: string; op: FirebaseFirestore.WhereFilterOp; value: unknown }> = [];
    if (storeId) filters.push({ field: 'storeId', op: '==', value: storeId });

    const products = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
      filters,
      limit: 250,
    });
    const uniqueCats = Array.from(
      new Set(products.filter((p) => !p.deletedAt).map((p) => String(p.category || 'General'))),
    );
    const term = normalizeSearchText(q);
    const filtered = term
      ? uniqueCats.filter((c) => normalizeSearchText(c).includes(term))
      : uniqueCats;
    return filtered.map((name) => ({ name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') }));
  }

  async searchOrders(
    storeId: string,
    opts: { q?: string; status?: string; channel?: string; page: number; limit: number },
  ) {
    const raw = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 250,
    });

    const term = (opts.q || '').trim().toLowerCase();
    let results = raw;
    if (opts.status && opts.status !== 'all') {
      results = results.filter((o) => String(o.status).toUpperCase() === opts.status!.toUpperCase());
    }
    if (opts.channel && opts.channel !== 'all') {
      results = results.filter((o) => String(o.channel).toUpperCase() === opts.channel!.toUpperCase());
    }
    if (term) {
      results = results.filter(
        (o) =>
          String(o.orderNumber || o.id || '').toLowerCase().includes(term) ||
          String(o.customerName || '').toLowerCase().includes(term) ||
          String(o.customerPhone || '').toLowerCase().includes(term),
      );
    }

    results.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const total = results.length;
    const start = (opts.page - 1) * opts.limit;
    return {
      items: results.slice(start, start + opts.limit),
      meta: buildPaginationMeta(opts.page, opts.limit, total),
    };
  }

  async globalSearch(opts: { q: string; storeId?: string; limit?: number }) {
    const limit = Math.min(20, opts.limit || 10);
    const [products, categories] = await Promise.all([
      this.searchProducts({ q: opts.q, storeId: opts.storeId, page: 1, limit }),
      this.searchCategories(opts.q, opts.storeId),
    ]);
    return {
      query: opts.q,
      products: products.items,
      categories: categories.slice(0, limit),
    };
  }
}
