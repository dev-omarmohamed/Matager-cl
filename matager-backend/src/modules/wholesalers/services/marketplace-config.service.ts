import { Injectable } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import { MarketplaceConfig } from '../wholesalers.types';
import { DEFAULT_MARKETPLACE_CONFIG, EGYPT_GOVERNORATES } from '../utils/marketplace-defaults.util';

const CONFIG_CACHE_KEY = 'marketplace:config:default';
const CONFIG_TTL_SECONDS = 300;

@Injectable()
export class MarketplaceConfigService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache?: CacheService,
  ) {}

  async getConfig(): Promise<MarketplaceConfig> {
    if (this.cache) {
      const cached = await this.cache.get<MarketplaceConfig>(CONFIG_CACHE_KEY);
      if (cached) return cached;
    }

    const stored = await this.firestore.getById<Partial<MarketplaceConfig>>(
      FIRESTORE_COLLECTIONS.MARKETPLACE_CONFIG,
      'default',
    );

    const merged: MarketplaceConfig = {
      ...DEFAULT_MARKETPLACE_CONFIG,
      ...(stored || {}),
      id: 'default',
      categories:
        Array.isArray(stored?.categories) && stored.categories.length > 0
          ? stored.categories
          : DEFAULT_MARKETPLACE_CONFIG.categories,
      banners:
        Array.isArray(stored?.banners) && stored.banners.length > 0
          ? stored.banners
          : DEFAULT_MARKETPLACE_CONFIG.banners,
      enabledPaymentMethods:
        Array.isArray(stored?.enabledPaymentMethods) && stored.enabledPaymentMethods.length > 0
          ? stored.enabledPaymentMethods
          : DEFAULT_MARKETPLACE_CONFIG.enabledPaymentMethods,
      enabledDeliveryModels:
        Array.isArray(stored?.enabledDeliveryModels) && stored.enabledDeliveryModels.length > 0
          ? stored.enabledDeliveryModels
          : DEFAULT_MARKETPLACE_CONFIG.enabledDeliveryModels,
    };

    if (this.cache) {
      await this.cache.set(CONFIG_CACHE_KEY, merged, CONFIG_TTL_SECONDS);
    }
    return merged;
  }

  async updateConfig(
    updates: Partial<MarketplaceConfig>,
    actorId: string,
  ): Promise<MarketplaceConfig> {
    const current = await this.getConfig();
    const next: MarketplaceConfig = {
      ...current,
      ...updates,
      id: 'default',
      updatedAt: new Date().toISOString(),
    };

    await this.firestore.set(FIRESTORE_COLLECTIONS.MARKETPLACE_CONFIG, 'default', next, true);
    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId,
      action: 'MARKETPLACE_CONFIG_UPDATED',
      targetStoreId: null,
      details: { updatedKeys: Object.keys(updates) },
    });

    if (this.cache) {
      await this.cache.del(CONFIG_CACHE_KEY);
      await this.cache.delByPrefix('marketplace:home');
    }
    return next;
  }

  getGovernorates() {
    return EGYPT_GOVERNORATES;
  }
}
