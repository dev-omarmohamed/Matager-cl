import { Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import {
  MarketingSegmentDocument,
  SegmentCondition,
  SegmentRuleGroup,
} from '../marketing.types';
import { CreateSegmentDto } from '../dto/marketing.dto';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

export interface EvaluatedCustomerProfile {
  email: string;
  name: string;
  phone?: string;
  city?: string;
  totalSpent: number;
  orderCount: number;
  avgOrderValue: number;
  daysSinceLastOrder: number;
  tags: string[];
  categoriesPurchased: string[];
  emailSubscribed: boolean;
  hasAbandonedCart: boolean;
}

export function evaluateCondition(
  profile: EvaluatedCustomerProfile,
  cond: SegmentCondition,
): boolean {
  let actual: unknown;
  switch (cond.field) {
    case 'totalSpent':
      actual = profile.totalSpent;
      break;
    case 'orderCount':
      actual = profile.orderCount;
      break;
    case 'avgOrderValue':
      actual = profile.avgOrderValue;
      break;
    case 'daysSinceLastOrder':
      actual = profile.daysSinceLastOrder;
      break;
    case 'city':
      actual = (profile.city || '').toLowerCase();
      break;
    case 'tag':
      actual = profile.tags.map((t) => t.toLowerCase());
      break;
    case 'categoryPurchased':
      actual = profile.categoriesPurchased.map((c) => c.toLowerCase());
      break;
    case 'emailSubscribed':
      actual = profile.emailSubscribed;
      break;
    case 'hasAbandonedCart':
      actual = profile.hasAbandonedCart;
      break;
    default:
      return false;
  }

  const target = typeof cond.value === 'string' ? cond.value.toLowerCase() : cond.value;

  if (Array.isArray(actual)) {
    if (cond.operator === 'contains' || cond.operator === 'eq') {
      return actual.includes(String(target));
    }
    if (cond.operator === 'neq') {
      return !actual.includes(String(target));
    }
    if (cond.operator === 'in' && Array.isArray(target)) {
      return target.some((t) => actual.includes(String(t).toLowerCase()));
    }
    return false;
  }

  switch (cond.operator) {
    case 'eq':
      return actual === target;
    case 'neq':
      return actual !== target;
    case 'gt':
      return Number(actual) > Number(target);
    case 'gte':
      return Number(actual) >= Number(target);
    case 'lt':
      return Number(actual) < Number(target);
    case 'lte':
      return Number(actual) <= Number(target);
    case 'contains':
      return String(actual).includes(String(target));
    case 'in':
      return Array.isArray(target) && target.map((v) => String(v).toLowerCase()).includes(String(actual));
    default:
      return false;
  }
}

export function evaluateRuleGroup(
  profile: EvaluatedCustomerProfile,
  group: SegmentRuleGroup,
): boolean {
  const condResults = (group.conditions || []).map((c) => evaluateCondition(profile, c));
  const nestedResults = (group.groups || []).map((g) => evaluateRuleGroup(profile, g));
  const all = [...condResults, ...nestedResults];
  if (all.length === 0) return true;
  return group.logic === 'OR' ? all.some(Boolean) : all.every(Boolean);
}

@Injectable()
export class MarketingSegmentsService {
  constructor(private readonly firestore: FirestoreService) {}

  /**
   * Builds live, real customer profiles by aggregating store orders, POS customers,
   * newsletter subscribers, and storefront carts.
   */
  async buildStoreCustomerProfiles(storeId: string): Promise<EvaluatedCustomerProfile[]> {
    const [orders, posCustomers, subscribers, carts] = await Promise.all([
      this.firestore.query<Record<string, any>>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 250,
      }),
      this.firestore.query<Record<string, any>>(FIRESTORE_COLLECTIONS.POS_CUSTOMERS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 250,
      }),
      this.firestore.query<Record<string, any>>(FIRESTORE_COLLECTIONS.NEWSLETTER_SUBSCRIBERS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 250,
      }),
      this.firestore.query<Record<string, any>>(FIRESTORE_COLLECTIONS.STOREFRONT_CARTS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 150,
      }),
    ]);

    const map = new Map<string, EvaluatedCustomerProfile & { lastOrderMs: number }>();
    const ensure = (emailRaw: string, name?: string, phone?: string, city?: string) => {
      const email = emailRaw.trim().toLowerCase();
      if (!email) return null;
      let entry = map.get(email);
      if (!entry) {
        entry = {
          email,
          name: name || email.split('@')[0],
          phone,
          city,
          totalSpent: 0,
          orderCount: 0,
          avgOrderValue: 0,
          daysSinceLastOrder: 9999,
          tags: [],
          categoriesPurchased: [],
          emailSubscribed: false,
          hasAbandonedCart: false,
          lastOrderMs: 0,
        };
        map.set(email, entry);
      } else {
        if (name && entry.name === email.split('@')[0]) entry.name = name;
        if (phone && !entry.phone) entry.phone = phone;
        if (city && !entry.city) entry.city = city;
      }
      return entry;
    };

    for (const c of posCustomers) {
      if (!c.email) continue;
      const p = ensure(String(c.email), c.name, c.phone, c.city);
      if (p && Array.isArray(c.tags)) {
        p.tags = Array.from(new Set([...p.tags, ...c.tags.map(String)]));
      }
    }

    for (const s of subscribers) {
      if (!s.email) continue;
      const p = ensure(String(s.email), s.name);
      if (p && s.status !== 'UNSUBSCRIBED') {
        p.emailSubscribed = true;
      }
    }

    for (const cart of carts) {
      const email = cart.customerEmail || cart.email;
      if (!email) continue;
      const items = Array.isArray(cart.items) ? cart.items : [];
      if (items.length > 0) {
        const p = ensure(String(email));
        if (p) p.hasAbandonedCart = true;
      }
    }

    const nowMs = Date.now();
    for (const o of orders) {
      if (o.status === 'CANCELLED' || o.status === 'VOIDED') continue;
      const email = o.customerEmail || o.customer?.email;
      if (!email) continue;
      const p = ensure(
        String(email),
        o.customerName || o.customer?.name,
        o.customerPhone || o.customer?.phone,
        o.shippingAddress?.city || o.governorate,
      );
      if (!p) continue;
      const total = Number(o.totalAmount || o.total || 0);
      p.totalSpent += total;
      p.orderCount += 1;
      const createdMs = o.createdAt ? new Date(o.createdAt).getTime() : nowMs;
      if (createdMs > p.lastOrderMs) p.lastOrderMs = createdMs;
      if (Array.isArray(o.items)) {
        for (const item of o.items) {
          if (item.categoryName) {
            p.categoriesPurchased.push(String(item.categoryName));
          }
        }
      }
    }

    return Array.from(map.values()).map(({ lastOrderMs, ...profile }) => ({
      ...profile,
      totalSpent: Number(profile.totalSpent.toFixed(2)),
      avgOrderValue:
        profile.orderCount > 0 ? Number((profile.totalSpent / profile.orderCount).toFixed(2)) : 0,
      daysSinceLastOrder:
        lastOrderMs > 0 ? Math.max(0, Math.floor((nowMs - lastOrderMs) / (86400 * 1000))) : 9999,
      categoriesPurchased: Array.from(new Set(profile.categoriesPurchased)),
    }));
  }

  async createSegment(
    storeId: string,
    userId: string,
    dto: CreateSegmentDto,
  ): Promise<MarketingSegmentDocument> {
    const members = await this.evaluateRaw(storeId, dto.mode, dto.ruleGroup, dto.manualCustomerEmails);
    const id = genId('seg');
    return this.firestore.create<MarketingSegmentDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_SEGMENTS,
      {
        id,
        storeId,
        nameEn: dto.nameEn.trim(),
        nameAr: dto.nameAr.trim(),
        description: dto.description?.trim(),
        mode: dto.mode,
        ruleGroup: dto.mode === 'DYNAMIC' ? dto.ruleGroup || { logic: 'AND', conditions: [] } : null,
        manualCustomerEmails:
          dto.mode === 'MANUAL'
            ? Array.from(new Set((dto.manualCustomerEmails || []).map((e) => e.trim().toLowerCase())))
            : [],
        estimatedCount: members.length,
        lastEvaluatedAt: new Date().toISOString(),
        createdBy: userId,
      } as MarketingSegmentDocument,
      id,
    );
  }

  async listSegments(storeId: string) {
    const list = await this.firestore.query<MarketingSegmentDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_SEGMENTS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 100 },
    );
    return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async evaluateSegment(storeId: string, segmentId: string) {
    const seg = await this.firestore.getById<MarketingSegmentDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_SEGMENTS,
      segmentId,
    );
    if (!seg || seg.storeId !== storeId) {
      throw new NotFoundException('Customer segment not found');
    }

    const members = await this.evaluateRaw(
      storeId,
      seg.mode,
      seg.ruleGroup || undefined,
      seg.manualCustomerEmails,
    );
    await this.firestore.update<MarketingSegmentDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_SEGMENTS,
      segmentId,
      {
        estimatedCount: members.length,
        lastEvaluatedAt: new Date().toISOString(),
      },
    );
    return { segment: seg, count: members.length, members };
  }

  async deleteSegment(storeId: string, segmentId: string) {
    const seg = await this.firestore.getById<MarketingSegmentDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_SEGMENTS,
      segmentId,
    );
    if (!seg || seg.storeId !== storeId) {
      throw new NotFoundException('Customer segment not found');
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.MARKETING_SEGMENTS, segmentId);
    return { deleted: true };
  }

  private async evaluateRaw(
    storeId: string,
    mode: 'DYNAMIC' | 'MANUAL',
    ruleGroup?: SegmentRuleGroup,
    manualEmails?: string[],
  ): Promise<EvaluatedCustomerProfile[]> {
    const profiles = await this.buildStoreCustomerProfiles(storeId);
    if (mode === 'MANUAL') {
      const set = new Set((manualEmails || []).map((e) => e.trim().toLowerCase()));
      return profiles.filter((p) => set.has(p.email));
    }
    if (!ruleGroup) return profiles;
    return profiles.filter((p) => evaluateRuleGroup(p, ruleGroup));
  }
}
