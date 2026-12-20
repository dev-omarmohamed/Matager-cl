import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { AppPlatformService } from './services/app-platform.service';
import {
  assertSafeWebhookTargetUrl,
  signWebhookPayload,
  verifyWebhookSignature,
} from './services/webhook-dispatcher.service';
import { MonetizationService } from './services/monetization.service';
import { OAuthScopeGuard } from './guards/oauth-scope.guard';
import { MarketplaceAppsService } from './services/marketplace-apps.service';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';

function createInMemoryFirestore() {
  const db = new Map<string, Map<string, any>>();
  const col = (name: string) => {
    if (!db.has(name)) db.set(name, new Map());
    return db.get(name)!;
  };
  return {
    getById: jest.fn(async (c: string, id: string) => col(c).get(id) || null),
    create: jest.fn(async (c: string, data: any, customId?: string) => {
      const id = customId || data.id || `id_${Math.random().toString(36).slice(2)}`;
      const now = new Date().toISOString();
      const doc = { ...data, id, createdAt: now, updatedAt: now };
      col(c).set(id, doc);
      return doc;
    }),
    update: jest.fn(async (c: string, id: string, updates: any) => {
      const existing = col(c).get(id);
      if (existing) col(c).set(id, { ...existing, ...updates, updatedAt: new Date().toISOString() });
    }),
    delete: jest.fn(async (c: string, id: string) => {
      col(c).delete(id);
    }),
    findOne: jest.fn(async (c: string, field: string, value: any) => {
      for (const doc of col(c).values()) {
        if (doc[field] === value) return doc;
      }
      return null;
    }),
    query: jest.fn(async (c: string, opts?: any) => {
      let items = Array.from(col(c).values());
      for (const f of opts?.filters || []) {
        if (f.op === '==') items = items.filter((d) => d[f.field] === f.value);
      }
      return items;
    }),
  };
}

function createInMemoryCache() {
  const map = new Map<string, any>();
  return {
    get: jest.fn(async (k: string) => map.get(k) ?? null),
    set: jest.fn(async (k: string, v: any) => {
      map.set(k, v);
    }),
    delByPrefix: jest.fn(async () => {}),
  };
}

describe('Ecosystem Security & Core Platform Suite', () => {
  it('blocks SSRF private/local URLs for webhooks and validates HMAC-SHA256 signatures', () => {
    expect(() => assertSafeWebhookTargetUrl('http://example.com/hook')).toThrow();
    expect(() => assertSafeWebhookTargetUrl('https://127.0.0.1/hook')).toThrow();
    expect(() => assertSafeWebhookTargetUrl('https://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => assertSafeWebhookTargetUrl('https://10.0.0.5/internal')).toThrow();
    expect(() => assertSafeWebhookTargetUrl('https://hooks.partner.io/matager')).not.toThrow();

    const secret = 'whsec_test_secret_12345';
    const ts = '1760000000';
    const body = JSON.stringify({ event: 'order.created', storeId: 'store_1' });
    const sig = signWebhookPayload(secret, ts, body);

    expect(verifyWebhookSignature(secret, ts, body, sig)).toBe(true);
    expect(verifyWebhookSignature(secret, ts, body + 'tampered', sig)).toBe(false);
    expect(verifyWebhookSignature('wrong_secret', ts, body, sig)).toBe(false);
  });

  it('enforces OAuth 2.0 PKCE (S256), scope limits, cross-tenant isolation, and uninstall revocation', async () => {
    const firestore = createInMemoryFirestore();
    const cache = createInMemoryCache();
    const appPlatform = new AppPlatformService(firestore as any, cache as any);
    const monetization = new MonetizationService(firestore as any);
    const marketplace = new MarketplaceAppsService(firestore as any, cache as any, monetization);

    // Seed developer & create app
    const dev: any = {
      id: 'dev_1',
      userId: 'user_dev',
      displayName: 'Cairo Dev Studio',
      canSubmitApps: true,
    };
    const { app } = await appPlatform.createApp(dev, {
      nameEn: 'ERP Sync Pro',
      nameAr: 'مزامنة ERP',
      taglineEn: 'Real-time ERP stock sync',
      taglineAr: 'مزامنة المخزون',
      descriptionEn: 'Syncs products and inventory securely.',
      descriptionAr: 'مزامنة المنتجات والمخزون بأمان.',
      appType: 'ERP_CRM',
      category: 'erp_crm',
      requestedScopes: ['products:read', 'inventory:write'],
      pricingModel: 'MONTHLY_SUBSCRIPTION',
      priceEgp: 500,
      redirectUris: ['https://erp.partner.io/callback'],
    });

    // Mark published
    await firestore.update(FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS, app.id, {
      status: 'PUBLISHED',
      approvedScopes: ['products:read', 'inventory:write'],
    });

    // Install on store_A
    const merchant: any = { id: 'merchant_1', email: 'owner@storea.eg', role: 'STORE_OWNER' };
    const inst = await marketplace.installApp('store_A', app.id, merchant, {
      grantedScopes: ['products:read', 'inventory:write'],
    });
    expect(inst.status).toBe('ACTIVE');

    // PKCE Authorize + Exchange
    const verifier = 'my_secure_pkce_verifier_string_1234567890';
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const auth = await appPlatform.createAuthorizationCode(merchant, {
      clientId: app.oauthClientId,
      storeId: 'store_A',
      redirectUri: 'https://erp.partner.io/callback',
      scopes: ['products:read'],
      codeChallenge: challenge,
      codeChallengeMethod: 'S256',
      environment: 'production',
    });

    // Wrong verifier must fail
    await expect(
      appPlatform.exchangeOAuthToken({
        grantType: 'authorization_code',
        clientId: app.oauthClientId,
        code: auth.code,
        redirectUri: 'https://erp.partner.io/callback',
        codeVerifier: 'wrong_verifier',
      }),
    ).rejects.toThrow(UnauthorizedException);

    // Valid verifier succeeds
    const tokenRes = await appPlatform.exchangeOAuthToken({
      grantType: 'authorization_code',
      clientId: app.oauthClientId,
      code: auth.code,
      redirectUri: 'https://erp.partner.io/callback',
      codeVerifier: verifier,
    });
    expect(tokenRes.access_token).toMatch(/^mtg_tok_/);

    // OAuthScopeGuard: allows products:read on store_A, blocks orders:write, blocks store_B
    const makeCtx = (scopes: string[], params: Record<string, string> = {}) => {
      const reflector = { getAllAndOverride: () => scopes };
      const guard = new OAuthScopeGuard(reflector as any, firestore as any, appPlatform);
      const req: any = {
        headers: { authorization: `Bearer ${tokenRes.access_token}` },
        params,
        method: 'GET',
        url: '/open-api/v1/products',
      };
      const ctx: any = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => req }),
      };
      return { guard, ctx };
    };

    const allowed = makeCtx(['products:read'], { storeId: 'store_A' });
    await expect(allowed.guard.canActivate(allowed.ctx)).resolves.toBe(true);

    const wrongScope = makeCtx(['orders:write'], { storeId: 'store_A' });
    await expect(wrongScope.guard.canActivate(wrongScope.ctx)).rejects.toThrow(ForbiddenException);

    const crossTenant = makeCtx(['products:read'], { storeId: 'store_B' });
    await expect(crossTenant.guard.canActivate(crossTenant.ctx)).rejects.toThrow(ForbiddenException);

    // Uninstalling app revokes token immediately
    const uninst = await marketplace.uninstallApp('store_A', inst.id, merchant);
    expect(uninst.revokedTokens).toBe(1);

    const afterUninstall = makeCtx(['products:read'], { storeId: 'store_A' });
    await expect(afterUninstall.guard.canActivate(afterUninstall.ctx)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('computes decimal-safe integer piastre commission splits accurately', () => {
    const firestore = createInMemoryFirestore();
    const monetization = new MonetizationService(firestore as any);
    const split = monetization.computeSplitPiastres(299.99, 15);
    expect(split.grossAmountPiastres).toBe(29999);
    expect(split.platformCommissionPiastres).toBe(4500);
    expect(split.netDeveloperPiastres).toBe(25499);
    expect(split.platformCommissionPiastres + split.netDeveloperPiastres).toBe(
      split.grossAmountPiastres,
    );
  });
});
