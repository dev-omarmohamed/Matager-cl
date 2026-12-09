import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import { FeatureConfigService } from '../../feature-config/feature-config.service';
import { isStorePubliclyActive } from '../utils/storefront-sanitizer.util';

@Injectable()
export class StorefrontResolverService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
    @Optional() private readonly featureConfig?: FeatureConfigService,
  ) {}

  /**
   * Resolves a public storefront tenant by storeId, legacyId, subdomain, or customDomain.
   * Enforces active status and optional feature-flag checks.
   */
  async resolvePublicStore(
    rawStoreKey: string,
    opts?: { requireStorefrontEnabled?: boolean; requiredFeature?: string },
  ): Promise<{ store: Record<string, any>; features: Record<string, boolean> }> {
    const key = String(rawStoreKey || '').trim();
    if (!key) {
      throw new NotFoundException('Store identifier is required');
    }

    const clean = key.replace(/^store_/, '').trim();
    const prefixed = key.startsWith('store_') ? key : `store_${clean}`;
    const cacheKey = `storefront:resolved:${clean.toLowerCase()}`;

    let store = await this.cache.get<Record<string, any>>(cacheKey);
    if (!store) {
      store =
        (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, key)) ||
        (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, clean)) ||
        (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, prefixed)) ||
        (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', key)) ||
        (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', clean)) ||
        (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'ownerId', clean)) ||
        (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'subdomain', key.toLowerCase())) ||
        (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'subdomain', clean.toLowerCase())) ||
        (await this.firestore.findOne<any>(
          FIRESTORE_COLLECTIONS.STORES,
          'subdomain',
          `${clean.toLowerCase()}.matager.com`,
        ));

      if (!store) {
        const allStores = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.STORES, { limit: 200 });
        const keyLower = key.toLowerCase();
        const cleanLower = clean.toLowerCase();
        const prefixedLower = prefixed.toLowerCase();
        store =
          allStores.find((s) => {
            if (s.deletedAt) return false;
            const idL = String(s.id || '').toLowerCase();
            const legacyL = String(s.legacyId || '').toLowerCase();
            const ownerL = String(s.ownerId || '').toLowerCase();
            const subL = String(s.subdomain || '').toLowerCase();
            const subSlug = subL.split('.')[0];
            const customDomL = String(s.storefrontConfig?.customDomain || '').toLowerCase();
            return (
              idL === keyLower ||
              idL === cleanLower ||
              idL === prefixedLower ||
              legacyL === keyLower ||
              legacyL === cleanLower ||
              legacyL === prefixedLower ||
              ownerL === cleanLower ||
              subL === keyLower ||
              subL === cleanLower ||
              (customDomL && (customDomL === keyLower || customDomL === cleanLower)) ||
              (subSlug && (subSlug === keyLower || subSlug === cleanLower))
            );
          }) || null;
      }

      if (store && !store.deletedAt) {
        await this.cache.set(cacheKey, store, 60);
      }
    }

    if (!isStorePubliclyActive(store)) {
      throw new NotFoundException(`Store "${rawStoreKey}" was not found or is currently unavailable`);
    }

    const features = this.featureConfig
      ? await this.featureConfig.getPublicStorefrontFeatures(store!.id)
      : { 'storefront.enabled': true };

    if (opts?.requireStorefrontEnabled !== false && features['storefront.enabled'] === false) {
      throw new ForbiddenException('This storefront is temporarily paused by the merchant');
    }
    if (opts?.requiredFeature && features[opts.requiredFeature] === false) {
      throw new ForbiddenException(`Feature "${opts.requiredFeature}" is disabled for this store`);
    }

    return { store: store!, features };
  }
}
