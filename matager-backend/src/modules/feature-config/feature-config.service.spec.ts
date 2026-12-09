import { BadRequestException } from '@nestjs/common';
import { UserRole } from '../../common/enums/domain.enums';
import { FeatureConfigService } from './feature-config.service';

describe('FeatureConfigService', () => {
  const createMocks = (storedDoc: any = null, employees: any[] = []) => {
    const firestore: any = {
      getById: jest.fn().mockResolvedValue(storedDoc),
      query: jest.fn().mockResolvedValue(employees),
      set: jest.fn().mockResolvedValue(undefined),
      create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };
    const cache: any = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
      delByPrefix: jest.fn().mockResolvedValue(undefined),
    };
    return {
      firestore,
      cache,
      service: new FeatureConfigService(firestore, cache),
    };
  };

  const ownerActor = {
    id: 'owner-1',
    email: 'owner@store.eg',
    name: 'Store Owner',
    role: UserRole.STORE_OWNER,
  };

  it('resolves role defaults and individual user overrides with global disable precedence', async () => {
    const stored = {
      id: 'store-1',
      storeId: 'store-1',
      version: 2,
      globalFeatures: {
        'storefront.promo_codes': false,
        'dashboard.finance': true,
      },
      rolePermissions: {
        CASHIER: {
          'dashboard.finance': false,
          'pos.discounts': true,
        },
      },
      userOverrides: {
        'emp-doc-1': {
          displayName: 'Ahmed Cashier',
          role: 'CASHIER',
          features: {
            'dashboard.finance': true, // explicitly allowed override
            'pos.discounts': false, // explicitly hidden override
            'storefront.promo_codes': true, // still blocked by global disable
          },
        },
      },
    };

    const { service } = createMocks(stored);
    const result = await service.getEffectivePermissions(
      'store-1',
      { id: 'u-2', email: 'c@store.eg', name: 'Ahmed', role: UserRole.CASHIER },
      { id: 'emp-doc-1', role: 'CASHIER' },
      { id: 'store-1', ownerId: 'owner-1' },
    );

    expect(result.effectiveFeatures['dashboard.finance']).toBe(true);
    expect(result.sourceMap['dashboard.finance']).toBe('user_override');

    expect(result.effectiveFeatures['pos.discounts']).toBe(false);
    expect(result.sourceMap['pos.discounts']).toBe('user_override');

    expect(result.effectiveFeatures['storefront.promo_codes']).toBe(false);
    expect(result.sourceMap['storefront.promo_codes']).toBe('global_disabled');
  });

  it('cascades parent section disables to child features', async () => {
    const stored = {
      id: 'store-1',
      storeId: 'store-1',
      version: 1,
      globalFeatures: {
        'storefront.enabled': false,
      },
      rolePermissions: {},
      userOverrides: {},
    };

    const { service } = createMocks(stored);
    const publicFeatures = await service.getPublicStorefrontFeatures('store-1');

    expect(publicFeatures['storefront.enabled']).toBe(false);
    expect(publicFeatures['storefront.cart_checkout']).toBe(false);
    expect(publicFeatures['storefront.search']).toBe(false);
  });

  it('rejects unknown feature keys on update', async () => {
    const { service } = createMocks(null);
    await expect(
      service.updateFeatureConfig('store-1', ownerActor, {
        globalFeatures: { 'nonexistent.feature': false },
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('persists updates, increments version, invalidates cache, and writes an AuditLog', async () => {
    const { service, firestore, cache } = createMocks(null);
    const updated = await service.updateFeatureConfig('store-1', ownerActor, {
      globalFeatures: { 'pos.held_orders': false },
      rolePermissions: { CASHIER: { 'pos.discounts': false } },
    });

    expect(updated.version).toBe(2);
    expect(updated.globalFeatures['pos.held_orders']).toBe(false);
    expect(updated.rolePermissions.CASHIER['pos.discounts']).toBe(false);
    expect(firestore.set).toHaveBeenCalledTimes(1);
    expect(firestore.create).toHaveBeenCalledTimes(1);
    expect(cache.delByPrefix).toHaveBeenCalledWith('storefront:');
  });
});
