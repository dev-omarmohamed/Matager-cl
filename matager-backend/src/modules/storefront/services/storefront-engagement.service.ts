import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS, OrderStatus } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import {
  AnswerProductQuestionDto,
  BackInStockSubscribeDto,
  CreateProductQuestionDto,
  CreateProductReviewDto,
  ModerateReviewDto,
  NewsletterSubscribeDto,
  TrackStorefrontEventDto,
  UpdateReturnRequestStatusDto,
} from '../dto/storefront.dto';
import { StorefrontResolverService } from './storefront-resolver.service';

@Injectable()
export class StorefrontEngagementService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly resolver: StorefrontResolverService,
    @Optional() private readonly cache?: CacheService,
  ) {}

  // ─── Product Reviews & Merchant Moderation ─────────────────────────────────

  async listProductReviews(storeKey: string, productId: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const raw = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCT_REVIEWS, {
      filters: [
        { field: 'storeId', op: '==', value: store.id },
        { field: 'productId', op: '==', value: productId },
      ],
      limit: 100,
    });

    const approved = raw
      .filter((r) => String(r.status || 'APPROVED').toUpperCase() === 'APPROVED')
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const r of approved) {
      const rating = Math.min(5, Math.max(1, Math.round(Number(r.rating || 5))));
      distribution[rating] = (distribution[rating] || 0) + 1;
      sum += rating;
    }

    return {
      summary: {
        average: approved.length > 0 ? Number((sum / approved.length).toFixed(1)) : 0,
        count: approved.length,
        distribution,
      },
      items: approved.map((r) => ({
        id: r.id,
        authorName: r.authorName || 'Customer',
        rating: Number(r.rating || 5),
        title: r.title || null,
        body: r.body || r.comment || '',
        verifiedPurchase: Boolean(r.verifiedPurchase),
        merchantReply: r.merchantReply || null,
        repliedAt: r.repliedAt || null,
        createdAt: r.createdAt,
      })),
    };
  }

  async createProductReview(
    storeKey: string,
    productId: string,
    dto: CreateProductReviewDto,
    user?: { id?: string; email?: string; name?: string },
  ) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const product = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, productId);
    if (!product || product.storeId !== store.id || product.deletedAt) {
      throw new NotFoundException('Product not found in this store');
    }

    let verifiedPurchase = false;
    const storeOrders = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
      filters: [{ field: 'storeId', op: '==', value: store.id }],
      limit: 200,
    });

    const normDigits = (v?: string | null) => String(v || '').replace(/\D+/g, '');
    const inputPhone = normDigits(dto.customerPhone);
    for (const o of storeOrders) {
      const st = String(o.status || '').toUpperCase();
      if (st === OrderStatus.CANCELLED || st === OrderStatus.VOIDED) continue;
      const hasItem = Array.isArray(o.items) && o.items.some((i: any) => i.productId === product.id);
      if (!hasItem) continue;
      const matchesUser =
        (user?.id && o.customerId === user.id) ||
        (user?.email && o.customerEmail && user.email.toLowerCase() === o.customerEmail.toLowerCase()) ||
        (dto.orderNumber && String(o.orderNumber || '').toLowerCase() === dto.orderNumber.trim().toLowerCase()) ||
        (inputPhone.length >= 8 && normDigits(o.customerPhone).endsWith(inputPhone.slice(-9)));
      if (matchesUser) {
        verifiedPurchase = true;
        break;
      }
    }

    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.PRODUCT_REVIEWS, {
      storeId: store.id,
      productId: product.id,
      customerId: user?.id || null,
      authorName: dto.authorName?.trim() || user?.name || 'Customer',
      rating: dto.rating,
      title: dto.title?.trim() || null,
      body: dto.body.trim(),
      verifiedPurchase,
      status: 'APPROVED',
      merchantReply: null,
      repliedAt: null,
    });

    await this.recomputeProductRating(store.id, product.id);
    return created;
  }

  async listStoreReviewsForMerchant(storeId: string) {
    const rows = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCT_REVIEWS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 200,
    });
    return rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async moderateReview(storeId: string, reviewId: string, dto: ModerateReviewDto) {
    const existing = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.PRODUCT_REVIEWS,
      reviewId,
    );
    if (!existing || existing.storeId !== storeId) {
      throw new NotFoundException('Review not found');
    }
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = { updatedAt: now };
    if (dto.status !== undefined) patch.status = dto.status;
    if (dto.merchantReply !== undefined) {
      patch.merchantReply = dto.merchantReply.trim();
      patch.repliedAt = now;
    }
    await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCT_REVIEWS, existing.id, patch);
    await this.recomputeProductRating(storeId, existing.productId);
    return this.firestore.getById(FIRESTORE_COLLECTIONS.PRODUCT_REVIEWS, existing.id);
  }

  private async recomputeProductRating(storeId: string, productId: string) {
    const reviews = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCT_REVIEWS, {
      filters: [
        { field: 'storeId', op: '==', value: storeId },
        { field: 'productId', op: '==', value: productId },
      ],
      limit: 200,
    });
    const approved = reviews.filter((r) => String(r.status || 'APPROVED').toUpperCase() === 'APPROVED');
    const count = approved.length;
    const avg =
      count > 0
        ? Number((approved.reduce((s, r) => s + Number(r.rating || 0), 0) / count).toFixed(1))
        : 0;
    await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCTS, productId, {
      ratingAverage: avg,
      reviewCount: count,
    });
    if (this.cache) {
      await this.cache.delByPrefix('storefront:');
    }
  }

  // ─── Product Questions & Answers ───────────────────────────────────────────

  async listProductQuestions(storeKey: string, productId: string) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const rows = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCT_QUESTIONS, {
      filters: [
        { field: 'storeId', op: '==', value: store.id },
        { field: 'productId', op: '==', value: productId },
      ],
      limit: 50,
    });
    return rows
      .filter((q) => q.isPublic !== false)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .map((q) => ({
        id: q.id,
        authorName: q.authorName || 'Shopper',
        question: q.question,
        answer: q.answer || null,
        answeredAt: q.answeredAt || null,
        createdAt: q.createdAt,
      }));
  }

  async createProductQuestion(
    storeKey: string,
    productId: string,
    dto: CreateProductQuestionDto,
    user?: { id?: string; name?: string },
  ) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const product = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, productId);
    if (!product || product.storeId !== store.id || product.deletedAt) {
      throw new NotFoundException('Product not found in this store');
    }
    return this.firestore.create(FIRESTORE_COLLECTIONS.PRODUCT_QUESTIONS, {
      storeId: store.id,
      productId: product.id,
      customerId: user?.id || null,
      authorName: dto.authorName?.trim() || user?.name || 'Shopper',
      question: dto.question.trim(),
      answer: null,
      answeredAt: null,
      isPublic: true,
    });
  }

  async answerQuestion(storeId: string, questionId: string, dto: AnswerProductQuestionDto) {
    const existing = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.PRODUCT_QUESTIONS,
      questionId,
    );
    if (!existing || existing.storeId !== storeId) {
      throw new NotFoundException('Question not found');
    }
    const now = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCT_QUESTIONS, existing.id, {
      answer: dto.answer.trim(),
      answeredAt: now,
      ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
    });
    return this.firestore.getById(FIRESTORE_COLLECTIONS.PRODUCT_QUESTIONS, existing.id);
  }

  // ─── Merchant Return Requests Management ───────────────────────────────────

  async listStoreReturnsForMerchant(storeId: string) {
    const rows = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.STOREFRONT_RETURNS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 200,
    });
    return rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async updateReturnRequestStatus(
    storeId: string,
    returnId: string,
    dto: UpdateReturnRequestStatusDto,
  ) {
    const existing = await this.firestore.getById<any>(
      FIRESTORE_COLLECTIONS.STOREFRONT_RETURNS,
      returnId,
    );
    if (!existing || existing.storeId !== storeId) {
      throw new NotFoundException('Return request not found');
    }
    const now = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.STOREFRONT_RETURNS, existing.id, {
      status: dto.status,
      ...(dto.merchantNote !== undefined ? { merchantNote: dto.merchantNote.trim() } : {}),
      ...(dto.status === 'REFUNDED' ? { refundStatus: 'REFUNDED' } : {}),
      updatedAt: now,
    });
    return this.firestore.getById(FIRESTORE_COLLECTIONS.STOREFRONT_RETURNS, existing.id);
  }

  // ─── Newsletter, Back-in-Stock & Analytics ─────────────────────────────────

  async subscribeNewsletter(storeKey: string, dto: NewsletterSubscribeDto) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    const email = dto.email.trim().toLowerCase();
    const existing = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.NEWSLETTER_SUBSCRIBERS, {
      filters: [
        { field: 'storeId', op: '==', value: store.id },
        { field: 'email', op: '==', value: email },
      ],
      limit: 1,
    });
    if (existing.length > 0) {
      return { subscribed: true, alreadySubscribed: true, email };
    }
    await this.firestore.create(FIRESTORE_COLLECTIONS.NEWSLETTER_SUBSCRIBERS, {
      storeId: store.id,
      email,
      locale: dto.locale || 'ar',
      status: 'SUBSCRIBED',
    });
    return { subscribed: true, alreadySubscribed: false, email };
  }

  async subscribeBackInStock(storeKey: string, dto: BackInStockSubscribeDto) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    if (!dto.email && !dto.phone) {
      throw new BadRequestException('Please provide an email address or phone number');
    }
    return this.firestore.create(FIRESTORE_COLLECTIONS.BACK_IN_STOCK_ALERTS, {
      storeId: store.id,
      productId: dto.productId,
      variantId: dto.variantId || null,
      email: dto.email?.trim().toLowerCase() || null,
      phone: dto.phone?.trim() || null,
      notified: false,
    });
  }

  async trackEvent(storeKey: string, dto: TrackStorefrontEventDto) {
    const { store } = await this.resolver.resolvePublicStore(storeKey);
    await this.firestore.create(FIRESTORE_COLLECTIONS.STOREFRONT_EVENTS, {
      storeId: store.id,
      eventType: dto.eventType,
      productId: dto.productId || null,
      category: dto.category || null,
      searchQuery: dto.searchQuery || null,
      resultCount: typeof dto.resultCount === 'number' ? dto.resultCount : null,
      sessionId: dto.sessionId || null,
    });
    return { recorded: true };
  }

  async getStorefrontAnalyticsSummary(storeId: string) {
    const events = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.STOREFRONT_EVENTS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 1000,
    });
    const counts: Record<string, number> = {};
    const searchTerms = new Map<string, { count: number; zeroResults: number }>();
    const productViews = new Map<string, number>();

    for (const ev of events) {
      const type = String(ev.eventType || 'unknown');
      counts[type] = (counts[type] || 0) + 1;
      if (type === 'search' && ev.searchQuery) {
        const q = String(ev.searchQuery).trim().toLowerCase();
        const prev = searchTerms.get(q) || { count: 0, zeroResults: 0 };
        prev.count += 1;
        if (ev.resultCount === 0) prev.zeroResults += 1;
        searchTerms.set(q, prev);
      }
      if (type === 'product_view' && ev.productId) {
        productViews.set(ev.productId, (productViews.get(ev.productId) || 0) + 1);
      }
    }

    return {
      totalEvents: events.length,
      counts,
      topSearches: Array.from(searchTerms.entries())
        .map(([query, stat]) => ({ query, ...stat }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 15),
      topViewedProducts: Array.from(productViews.entries())
        .map(([productId, views]) => ({ productId, views }))
        .sort((a, b) => b.views - a.views)
        .slice(0, 15),
    };
  }
}
