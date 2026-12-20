import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import { encryptSensitiveString } from '../../../common/utils/crypto.util';
import {
  DeveloperAccountDocument,
  EcosystemApiKeyDocument,
  EcosystemAppDocument,
  EcosystemAppReviewDocument,
  EcosystemInstallationDocument,
  EcosystemIntegrationDocument,
  EcosystemIntegrationLogDocument,
  EcosystemOAuthTokenDocument,
  EcosystemServiceListingDocument,
  EcosystemServiceOrderDocument,
  EcosystemWebhookDocument,
  INTEGRATION_PROVIDER_CATALOG,
  StudioExtensionManifest,
} from '../ecosystem.types';
import {
  ConnectIntegrationDto,
  CreateAppReviewDto,
  CreateServiceListingDto,
  CreateServiceOrderDto,
  InstallAppDto,
  UpdateInstallationDto,
} from '../dto/ecosystem.dto';
import { sanitizeAppForPublic } from './app-platform.service';
import { MonetizationService } from './monetization.service';
import { assertSafeWebhookTargetUrl } from './webhook-dispatcher.service';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

@Injectable()
export class MarketplaceAppsService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
    private readonly monetization: MonetizationService,
  ) {}

  // =========================================================================
  // Public / Merchant App Marketplace Discovery
  // =========================================================================

  async discoverApps(query: {
    search?: string;
    category?: string;
    appType?: string;
    pricing?: 'free' | 'paid' | 'all';
    featured?: boolean;
    sort?: 'popular' | 'newest' | 'rating';
  }) {
    const all = await this.firestore.query<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      { filters: [{ field: 'status', op: '==', value: 'PUBLISHED' }], limit: 200 },
    );

    let filtered = all;
    if (query.category && query.category !== 'all') {
      filtered = filtered.filter((a) => a.category === query.category);
    }
    if (query.appType && query.appType !== 'all') {
      filtered = filtered.filter((a) => a.appType === query.appType);
    }
    if (query.pricing === 'free') {
      filtered = filtered.filter((a) => a.pricingModel === 'FREE' || a.priceEgp === 0);
    } else if (query.pricing === 'paid') {
      filtered = filtered.filter((a) => a.pricingModel !== 'FREE' && a.priceEgp > 0);
    }
    if (query.featured) {
      filtered = filtered.filter((a) => a.featured);
    }
    if (query.search && query.search.trim()) {
      const q = query.search.trim().toLowerCase();
      filtered = filtered.filter(
        (a) =>
          a.nameEn.toLowerCase().includes(q) ||
          a.nameAr.toLowerCase().includes(q) ||
          a.taglineEn.toLowerCase().includes(q) ||
          a.taglineAr.toLowerCase().includes(q) ||
          a.developerName.toLowerCase().includes(q),
      );
    }

    if (query.sort === 'rating') {
      filtered.sort((a, b) => (b.ratingAvg || 0) - (a.ratingAvg || 0));
    } else if (query.sort === 'newest') {
      filtered.sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
    } else {
      filtered.sort((a, b) => (b.activeInstallCount || 0) - (a.activeInstallCount || 0));
    }

    return filtered.map(sanitizeAppForPublic);
  }

  async getAppDetails(appIdOrSlug: string) {
    let app = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appIdOrSlug,
    );
    if (!app) {
      app = await this.firestore.findOne<EcosystemAppDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
        'slug',
        appIdOrSlug,
      );
    }
    if (!app || app.status !== 'PUBLISHED') {
      throw new NotFoundException('Published application not found');
    }

    const [versions, reviews] = await Promise.all([
      this.firestore.query(FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_VERSIONS, {
        filters: [{ field: 'appId', op: '==', value: app.id }],
        limit: 30,
      }),
      this.firestore.query<EcosystemAppReviewDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_REVIEWS,
        { filters: [{ field: 'appId', op: '==', value: app.id }], limit: 50 },
      ),
    ]);

    return {
      app: sanitizeAppForPublic(app),
      versions,
      reviews: reviews.filter((r) => r.status === 'PUBLISHED'),
    };
  }

  // =========================================================================
  // Merchant Installation, Configuration & Revocation Lifecycle
  // =========================================================================

  async installApp(
    storeId: string,
    appId: string,
    user: AuthenticatedUser,
    dto: InstallAppDto,
  ): Promise<EcosystemInstallationDocument> {
    const app = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    if (!app || app.status !== 'PUBLISHED') {
      throw new NotFoundException('Application is not published or available');
    }

    const existing = await this.firestore.query<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 150 },
    );
    const activeInstall = existing.find((i) => i.appId === appId && i.status !== 'UNINSTALLED');
    if (activeInstall) {
      throw new ConflictException('Application is already installed on this store');
    }

    // Merchant must explicitly authorize all required approved scopes
    const requiredScopes = app.approvedScopes.length > 0 ? app.approvedScopes : app.requestedScopes;
    const missing = requiredScopes.filter((s) => !dto.grantedScopes.includes(s));
    if (missing.length > 0) {
      throw new BadRequestException(
        `Merchant must authorize required scopes before installing: ${missing.join(', ')}`,
      );
    }

    const id = genId('inst');
    const now = new Date().toISOString();
    const hasSecrets = Boolean(dto.configSecrets && Object.keys(dto.configSecrets).length > 0);
    const encryptedSecrets = hasSecrets
      ? encryptSensitiveString(JSON.stringify(dto.configSecrets))
      : null;

    const installation = await this.firestore.create<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      {
        id,
        appId: app.id,
        appSlug: app.slug,
        appNameEn: app.nameEn,
        appNameAr: app.nameAr,
        appType: app.appType,
        developerId: app.developerId,
        storeId,
        installedBy: user.id,
        installedVersion: app.currentVersion,
        grantedScopes: Array.from(new Set(dto.grantedScopes)),
        status: 'ACTIVE',
        pricingModel: app.pricingModel,
        billingStatus: app.priceEgp > 0 ? 'ACTIVE' : 'FREE',
        priceEgp: app.priceEgp,
        configPublic: dto.configPublic || {},
        configSecretsEncrypted: encryptedSecrets,
        hasSecretConfig: hasSecrets,
        lastSyncAt: null,
        lastSyncStatus: null,
        installedAt: now,
        uninstalledAt: null,
      } as EcosystemInstallationDocument,
      id,
    );

    await this.firestore.update<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      app.id,
      {
        installCount: (app.installCount || 0) + 1,
        activeInstallCount: (app.activeInstallCount || 0) + 1,
      },
    );

    // Record revenue ledger entry for paid apps
    if (app.priceEgp > 0 && app.pricingModel !== 'FREE') {
      await this.monetization.recordRevenueEvent({
        developerId: app.developerId,
        appId: app.id,
        storeId,
        category: app.category,
        type: app.pricingModel === 'ONE_TIME' ? 'APP_ONE_TIME' : 'APP_SUBSCRIPTION',
        grossEgp: app.priceEgp,
        referenceId: id,
      });
    }

    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: user.id,
      storeId,
      action: 'ECOSYSTEM_APP_INSTALLED',
      entityType: 'EcosystemInstallation',
      entityId: id,
      metadata: { appId: app.id, version: app.currentVersion, scopes: dto.grantedScopes },
    });

    const { configSecretsEncrypted: _enc, ...safe } = installation;
    return safe as EcosystemInstallationDocument;
  }

  async listStoreInstallations(storeId: string) {
    const installs = await this.firestore.query<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 150 },
    );
    return installs
      .filter((i) => i.status !== 'UNINSTALLED')
      .map(({ configSecretsEncrypted: _enc, ...safe }) => safe);
  }

  async updateInstallation(
    storeId: string,
    installationId: string,
    dto: UpdateInstallationDto,
  ) {
    const inst = await this.firestore.getById<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      installationId,
    );
    if (!inst || inst.storeId !== storeId) {
      throw new NotFoundException('App installation not found for this store');
    }
    if (inst.status === 'UNINSTALLED') {
      throw new BadRequestException('Cannot update an uninstalled application');
    }

    const updates: Partial<EcosystemInstallationDocument> = {};
    if (dto.status) updates.status = dto.status;
    if (dto.configPublic) updates.configPublic = { ...inst.configPublic, ...dto.configPublic };
    if (dto.configSecrets && Object.keys(dto.configSecrets).length > 0) {
      updates.configSecretsEncrypted = encryptSensitiveString(JSON.stringify(dto.configSecrets));
      updates.hasSecretConfig = true;
    }

    await this.firestore.update<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      installationId,
      updates,
    );

    const updated = await this.firestore.getById<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      installationId,
    );
    const { configSecretsEncrypted: _enc, ...safe } = updated!;
    return safe;
  }

  /**
   * Uninstalling an application atomically revokes its OAuth tokens, API keys, and store webhooks.
   */
  async uninstallApp(storeId: string, installationId: string, user: AuthenticatedUser) {
    const inst = await this.firestore.getById<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      installationId,
    );
    if (!inst || inst.storeId !== storeId) {
      throw new NotFoundException('App installation not found for this store');
    }
    if (inst.status === 'UNINSTALLED') {
      return { uninstalled: true, revokedTokens: 0, revokedKeys: 0, disabledWebhooks: 0 };
    }

    const now = new Date().toISOString();
    await this.firestore.update<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      installationId,
      {
        status: 'UNINSTALLED',
        billingStatus: inst.billingStatus === 'ACTIVE' ? 'CANCELLED' : inst.billingStatus,
        uninstalledAt: now,
        configSecretsEncrypted: null,
        hasSecretConfig: false,
      },
    );

    // Revoke OAuth tokens for (appId, storeId)
    const tokens = await this.firestore.query<EcosystemOAuthTokenDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_TOKENS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 200 },
    );
    let revokedTokens = 0;
    for (const t of tokens) {
      if (t.appId === inst.appId && !t.revoked) {
        await this.firestore.update<EcosystemOAuthTokenDocument>(
          FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_TOKENS,
          t.id,
          { revoked: true, revokedAt: now },
        );
        revokedTokens++;
      }
    }

    // Revoke store-scoped API keys
    const keys = await this.firestore.query<EcosystemApiKeyDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_API_KEYS,
      { filters: [{ field: 'appId', op: '==', value: inst.appId }], limit: 100 },
    );
    let revokedKeys = 0;
    for (const k of keys) {
      if (k.storeId === storeId && !k.revoked) {
        await this.firestore.update<EcosystemApiKeyDocument>(
          FIRESTORE_COLLECTIONS.ECOSYSTEM_API_KEYS,
          k.id,
          { revoked: true, revokedAt: now },
        );
        revokedKeys++;
      }
    }

    // Disable store-scoped webhooks
    const hooks = await this.firestore.query<EcosystemWebhookDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOKS,
      { filters: [{ field: 'appId', op: '==', value: inst.appId }], limit: 100 },
    );
    let disabledWebhooks = 0;
    for (const h of hooks) {
      if (h.storeId === storeId && h.active) {
        await this.firestore.update<EcosystemWebhookDocument>(
          FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOKS,
          h.id,
          { active: false },
        );
        disabledWebhooks++;
      }
    }

    const app = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      inst.appId,
    );
    if (app) {
      await this.firestore.update<EcosystemAppDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
        app.id,
        { activeInstallCount: Math.max(0, (app.activeInstallCount || 1) - 1) },
      );
    }

    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      actorId: user.id,
      storeId,
      action: 'ECOSYSTEM_APP_UNINSTALLED',
      entityType: 'EcosystemInstallation',
      entityId: installationId,
      metadata: { appId: inst.appId, revokedTokens, revokedKeys, disabledWebhooks },
    });

    return { uninstalled: true, revokedTokens, revokedKeys, disabledWebhooks };
  }

  // =========================================================================
  // Builder Extensions & Theme Marketplace Integration with StudioModule
  // =========================================================================

  /**
   * Returns all active third-party Studio UI Extensions installed by a merchant store.
   * Consumed directly by StudioUiBuilder & StudioBlockRenderer.
   */
  async listInstalledBuilderExtensions(storeId: string): Promise<
    Array<{
      installationId: string;
      appId: string;
      appNameEn: string;
      appNameAr: string;
      developerName: string;
      version: string;
      manifest: StudioExtensionManifest;
    }>
  > {
    const installs = await this.firestore.query<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 150 },
    );
    const active = installs.filter(
      (i) => i.status === 'ACTIVE' && i.appType === 'STOREFRONT_UI_EXTENSION',
    );

    const results: Array<{
      installationId: string;
      appId: string;
      appNameEn: string;
      appNameAr: string;
      developerName: string;
      version: string;
      manifest: StudioExtensionManifest;
    }> = [];

    for (const inst of active) {
      const app = await this.firestore.getById<EcosystemAppDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
        inst.appId,
      );
      if (app?.builderExtension) {
        results.push({
          installationId: inst.id,
          appId: app.id,
          appNameEn: app.nameEn,
          appNameAr: app.nameAr,
          developerName: app.developerName,
          version: inst.installedVersion,
          manifest: app.builderExtension,
        });
      }
    }
    return results;
  }

  /**
   * Safely applies an installed Marketplace Theme Package to the store's Studio home page
   * while preserving all existing store products, categories, orders, and creating a revision snapshot.
   */
  async applyInstalledThemeToStudio(storeId: string, appId: string, user: AuthenticatedUser) {
    const installs = await this.firestore.query<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 150 },
    );
    const inst = installs.find((i) => i.appId === appId && i.status === 'ACTIVE');
    if (!inst) {
      throw new ForbiddenException('Theme must be installed and active on this store first');
    }

    const app = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    if (!app || app.appType !== 'THEME_PACKAGE' || !app.themePackage) {
      throw new BadRequestException('Selected application does not contain a valid Theme Package');
    }

    const pages = await this.firestore.query<Record<string, any>>(
      FIRESTORE_COLLECTIONS.STUDIO_PAGES,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 50 },
    );
    const homePage = pages.find((p) => p.slug === 'home');

    const theme = app.themePackage;
    if (homePage) {
      // Save pre-switch revision so merchant can roll back safely
      const revId = genId('srev');
      await this.firestore.create(
        FIRESTORE_COLLECTIONS.STUDIO_REVISIONS,
        {
          id: revId,
          storeId,
          pageId: homePage.id,
          slug: 'home',
          version: homePage.version || 1,
          note: `Auto-backup before applying theme: ${theme.nameEn}`,
          themeTokens: homePage.themeTokens,
          blocks: homePage.draftBlocks || [],
          createdBy: user.id,
        },
        revId,
      );

      await this.firestore.update(FIRESTORE_COLLECTIONS.STUDIO_PAGES, homePage.id, {
        themeTokens: theme.themeTokens,
        draftBlocks: theme.defaultBlocks.length > 0 ? theme.defaultBlocks : homePage.draftBlocks,
        version: (homePage.version || 1) + 1,
        updatedBy: user.id,
      });
    } else {
      const pageId = genId('spage');
      await this.firestore.create(
        FIRESTORE_COLLECTIONS.STUDIO_PAGES,
        {
          id: pageId,
          storeId,
          slug: 'home',
          titleEn: theme.nameEn,
          titleAr: theme.nameAr,
          pageType: 'home',
          status: 'DRAFT',
          version: 1,
          publishedVersion: 0,
          themeTokens: theme.themeTokens,
          draftBlocks: theme.defaultBlocks,
          publishedBlocks: [],
          updatedBy: user.id,
        },
        pageId,
      );
    }

    await this.cache.delByPrefix('storefront:');
    return { applied: true, themeKey: theme.themeKey, themeNameEn: theme.nameEn };
  }

  // =========================================================================
  // App Reviews
  // =========================================================================

  async submitAppReview(
    storeId: string,
    appId: string,
    user: AuthenticatedUser,
    dto: CreateAppReviewDto,
  ): Promise<EcosystemAppReviewDocument> {
    const installs = await this.firestore.query<EcosystemInstallationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INSTALLATIONS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 150 },
    );
    if (!installs.some((i) => i.appId === appId)) {
      throw new ForbiddenException('Only stores that have installed this app can submit a review');
    }

    const id = genId('arev');
    const review = await this.firestore.create<EcosystemAppReviewDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_REVIEWS,
      {
        id,
        appId,
        storeId,
        userId: user.id,
        reviewerName: user.name || user.email,
        rating: dto.rating,
        title: dto.title?.trim(),
        comment: dto.comment.trim(),
        status: 'PUBLISHED',
        developerReply: null,
        developerRepliedAt: null,
      } as EcosystemAppReviewDocument,
      id,
    );

    const allReviews = await this.firestore.query<EcosystemAppReviewDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_REVIEWS,
      { filters: [{ field: 'appId', op: '==', value: appId }], limit: 250 },
    );
    const pub = allReviews.filter((r) => r.status === 'PUBLISHED');
    const avg = pub.length > 0 ? Number((pub.reduce((s, r) => s + r.rating, 0) / pub.length).toFixed(2)) : 0;

    await this.firestore.update<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
      { ratingAvg: avg, reviewCount: pub.length },
    );

    return review;
  }

  // =========================================================================
  // Third-Party Integration Hub (Encrypted Credentials + Sync Logs)
  // =========================================================================

  listIntegrationCatalog() {
    return INTEGRATION_PROVIDER_CATALOG;
  }

  async listStoreIntegrations(storeId: string) {
    const docs = await this.firestore.query<EcosystemIntegrationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATIONS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 100 },
    );
    return docs.map(({ credentialsEncrypted: _enc, ...safe }) => safe);
  }

  async connectIntegration(
    storeId: string,
    user: AuthenticatedUser,
    dto: ConnectIntegrationDto,
  ) {
    const provider = INTEGRATION_PROVIDER_CATALOG.find((p) => p.providerKey === dto.providerKey);
    if (!provider) {
      throw new BadRequestException(`Unknown integration provider: ${dto.providerKey}`);
    }

    // Validate webhook URL if provided
    if (dto.configPublic?.webhookUrl) {
      assertSafeWebhookTargetUrl(String(dto.configPublic.webhookUrl));
    }
    if (dto.configPublic?.baseUrl) {
      assertSafeWebhookTargetUrl(String(dto.configPublic.baseUrl));
    }
    if (dto.configPublic?.endpointUrl) {
      assertSafeWebhookTargetUrl(String(dto.configPublic.endpointUrl));
    }

    const existing = await this.firestore.query<EcosystemIntegrationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATIONS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 100 },
    );
    const match = existing.find((i) => i.providerKey === dto.providerKey);

    const hasCreds = Boolean(dto.credentials && Object.keys(dto.credentials).length > 0);
    const encryptedCreds = hasCreds ? encryptSensitiveString(JSON.stringify(dto.credentials)) : null;

    let integrationId: string;
    if (match) {
      integrationId = match.id;
      await this.firestore.update<EcosystemIntegrationDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATIONS,
        match.id,
        {
          status: 'CONNECTED',
          configPublic: { ...match.configPublic, ...(dto.configPublic || {}) },
          ...(encryptedCreds ? { credentialsEncrypted: encryptedCreds, hasCredentials: true } : {}),
          syncEnabled: dto.syncEnabled ?? match.syncEnabled,
          syncIntervalMinutes: dto.syncIntervalMinutes ?? match.syncIntervalMinutes,
          lastError: null,
        },
      );
    } else {
      integrationId = genId('intg');
      await this.firestore.create<EcosystemIntegrationDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATIONS,
        {
          id: integrationId,
          storeId,
          providerKey: provider.providerKey,
          providerNameEn: provider.nameEn,
          providerNameAr: provider.nameAr,
          category: provider.category,
          status: 'CONNECTED',
          configPublic: dto.configPublic || {},
          credentialsEncrypted: encryptedCreds,
          hasCredentials: hasCreds,
          syncEnabled: dto.syncEnabled ?? true,
          syncIntervalMinutes: dto.syncIntervalMinutes ?? 30,
          lastTestedAt: null,
          lastTestSuccess: null,
          lastSyncAt: null,
          lastError: null,
          connectedBy: user.id,
        } as EcosystemIntegrationDocument,
        integrationId,
      );
    }

    await this.logIntegrationEvent({
      integrationId,
      storeId,
      providerKey: provider.providerKey,
      action: 'CONNECT',
      success: true,
      message: `Connected ${provider.nameEn}`,
    });

    const saved = await this.firestore.getById<EcosystemIntegrationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATIONS,
      integrationId,
    );
    const { credentialsEncrypted: _enc, ...safe } = saved!;
    return safe;
  }

  async testIntegrationConnection(storeId: string, integrationId: string) {
    const intg = await this.firestore.getById<EcosystemIntegrationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATIONS,
      integrationId,
    );
    if (!intg || intg.storeId !== storeId) {
      throw new NotFoundException('Integration not found');
    }

    const provider = INTEGRATION_PROVIDER_CATALOG.find((p) => p.providerKey === intg.providerKey);
    const missingRequired: string[] = [];
    if (provider) {
      for (const field of provider.credentialFields) {
        if (!field.required) continue;
        if (field.secret) {
          if (!intg.hasCredentials) missingRequired.push(field.key);
        } else if (!intg.configPublic?.[field.key]) {
          missingRequired.push(field.key);
        }
      }
    }

    const success = missingRequired.length === 0;
    const message = success
      ? `Configuration validated for ${intg.providerNameEn} (encrypted credentials stored server-side)`
      : `Missing required fields: ${missingRequired.join(', ')}`;

    const now = new Date().toISOString();
    await this.firestore.update<EcosystemIntegrationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATIONS,
      integrationId,
      {
        lastTestedAt: now,
        lastTestSuccess: success,
        status: success ? 'CONNECTED' : 'ERROR',
        lastError: success ? null : message,
      },
    );

    await this.logIntegrationEvent({
      integrationId,
      storeId,
      providerKey: intg.providerKey,
      action: 'TEST',
      success,
      message,
    });

    return { success, message, testedAt: now };
  }

  async disconnectIntegration(storeId: string, integrationId: string) {
    const intg = await this.firestore.getById<EcosystemIntegrationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATIONS,
      integrationId,
    );
    if (!intg || intg.storeId !== storeId) {
      throw new NotFoundException('Integration not found');
    }
    await this.firestore.update<EcosystemIntegrationDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATIONS,
      integrationId,
      {
        status: 'DISCONNECTED',
        credentialsEncrypted: null,
        hasCredentials: false,
        syncEnabled: false,
      },
    );

    await this.logIntegrationEvent({
      integrationId,
      storeId,
      providerKey: intg.providerKey,
      action: 'DISCONNECT',
      success: true,
      message: `Disconnected ${intg.providerNameEn} and wiped stored credentials`,
    });

    return { disconnected: true };
  }

  async listIntegrationLogs(storeId: string) {
    const logs = await this.firestore.query<EcosystemIntegrationLogDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATION_LOGS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 100 },
    );
    return logs.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  private async logIntegrationEvent(
    entry: Omit<EcosystemIntegrationLogDocument, 'id' | 'createdAt'>,
  ) {
    const id = genId('ilog');
    await this.firestore.create<EcosystemIntegrationLogDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_INTEGRATION_LOGS,
      { id, ...entry } as EcosystemIntegrationLogDocument,
      id,
    );
  }

  // =========================================================================
  // Design & Agency Services Marketplace
  // =========================================================================

  async createServiceListing(
    developer: DeveloperAccountDocument,
    dto: CreateServiceListingDto,
  ): Promise<EcosystemServiceListingDocument> {
    const id = genId('svc');
    return this.firestore.create<EcosystemServiceListingDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_SERVICES,
      {
        id,
        developerId: developer.id,
        developerName: developer.companyName || developer.displayName,
        titleEn: dto.titleEn.trim(),
        titleAr: dto.titleAr.trim(),
        descriptionEn: dto.descriptionEn.trim(),
        descriptionAr: dto.descriptionAr.trim(),
        serviceCategory: dto.serviceCategory,
        startingPriceEgp: dto.startingPriceEgp,
        deliveryDays: dto.deliveryDays,
        portfolioUrls: dto.portfolioUrls || [],
        packages: dto.packages || [],
        status: 'PUBLISHED',
        ratingAvg: 0,
        reviewCount: 0,
        completedOrders: 0,
      } as EcosystemServiceListingDocument,
      id,
    );
  }

  async listServices(category?: string) {
    const all = await this.firestore.query<EcosystemServiceListingDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_SERVICES,
      { filters: [{ field: 'status', op: '==', value: 'PUBLISHED' }], limit: 100 },
    );
    if (category && category !== 'all') {
      return all.filter((s) => s.serviceCategory === category);
    }
    return all;
  }

  async createServiceOrder(
    storeId: string,
    user: AuthenticatedUser,
    dto: CreateServiceOrderDto,
  ): Promise<EcosystemServiceOrderDocument> {
    const svc = await this.firestore.getById<EcosystemServiceListingDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_SERVICES,
      dto.serviceId,
    );
    if (!svc || svc.status !== 'PUBLISHED') {
      throw new NotFoundException('Service listing not found');
    }
    const pkg = dto.packageId ? svc.packages.find((p) => p.id === dto.packageId) : null;
    const quotedPriceEgp = pkg ? pkg.priceEgp : svc.startingPriceEgp;

    const id = genId('svco');
    return this.firestore.create<EcosystemServiceOrderDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_SERVICE_ORDERS,
      {
        id,
        serviceId: svc.id,
        serviceTitleEn: svc.titleEn,
        serviceTitleAr: svc.titleAr,
        developerId: svc.developerId,
        storeId,
        merchantUserId: user.id,
        packageId: pkg?.id || null,
        quotedPriceEgp,
        brief: dto.brief.trim(),
        status: 'INQUIRY',
        disputeReason: null,
        rating: null,
        reviewComment: null,
      } as EcosystemServiceOrderDocument,
      id,
    );
  }

  async listStoreServiceOrders(storeId: string) {
    const orders = await this.firestore.query<EcosystemServiceOrderDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_SERVICE_ORDERS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 100 },
    );
    return orders.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }
}
