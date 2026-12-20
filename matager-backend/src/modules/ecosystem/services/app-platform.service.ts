import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import {
  generateOpaqueToken,
  sha256Hex,
  timingSafeEqualHex,
} from '../../../common/utils/crypto.util';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';
import {
  AppEnvironment,
  DeveloperAccountDocument,
  EcosystemApiKeyDocument,
  EcosystemApiLogDocument,
  EcosystemAppDocument,
  EcosystemAppVersionDocument,
  EcosystemOAuthCodeDocument,
  EcosystemOAuthTokenDocument,
  EcosystemScope,
  SENSITIVE_ECOSYSTEM_SCOPES,
} from '../ecosystem.types';
import {
  CreateApiKeyDto,
  CreateAppVersionDto,
  CreateEcosystemAppDto,
  OAuthAuthorizeDto,
  OAuthTokenDto,
  UpdateEcosystemAppDto,
} from '../dto/ecosystem.dto';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || `app-${Date.now().toString(36)}`
  );
}

function base64UrlSha256(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

export function sanitizeAppForPublic(app: EcosystemAppDocument) {
  const {
    oauthClientSecretHash: _hash,
    ...rest
  } = app;
  return rest;
}

@Injectable()
export class AppPlatformService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
  ) {}

  async createApp(
    developer: DeveloperAccountDocument,
    dto: CreateEcosystemAppDto,
  ): Promise<{ app: ReturnType<typeof sanitizeAppForPublic>; clientSecret: string }> {
    if (!developer.canSubmitApps) {
      throw new ForbiddenException('Your developer account is not permitted to create applications');
    }

    const appId = genId('app');
    const clientId = `mtg_cli_${randomBytes(12).toString('hex')}`;
    const rawSecret = `mtg_sec_${generateOpaqueToken(28)}`;
    const hasSensitiveScopes = dto.requestedScopes.some((s) =>
      SENSITIVE_ECOSYSTEM_SCOPES.includes(s),
    );

    const redirectUris = (dto.redirectUris || []).map((u) => u.trim()).filter(Boolean);

    const doc: Omit<EcosystemAppDocument, 'createdAt' | 'updatedAt'> = {
      id: appId,
      slug: `${slugify(dto.nameEn)}-${randomBytes(2).toString('hex')}`,
      developerId: developer.id,
      developerUserId: developer.userId,
      developerName: developer.companyName || developer.displayName,
      orgId: dto.orgId || null,
      nameEn: dto.nameEn.trim(),
      nameAr: dto.nameAr.trim(),
      taglineEn: dto.taglineEn.trim(),
      taglineAr: dto.taglineAr.trim(),
      descriptionEn: dto.descriptionEn.trim(),
      descriptionAr: dto.descriptionAr.trim(),
      logoUrl: dto.logoUrl?.trim(),
      screenshots: dto.screenshots || [],
      appType: dto.appType,
      category: dto.category,
      status: 'DRAFT',
      featured: false,
      websiteUrl: dto.websiteUrl?.trim(),
      supportUrl: dto.supportUrl?.trim(),
      docsUrl: dto.docsUrl?.trim(),
      privacyPolicyUrl: dto.privacyPolicyUrl?.trim(),
      termsUrl: dto.termsUrl?.trim(),
      requestedScopes: Array.from(new Set(dto.requestedScopes)),
      approvedScopes: [],
      hasSensitiveScopes,
      pricingModel: dto.pricingModel,
      priceEgp: dto.pricingModel === 'FREE' ? 0 : dto.priceEgp,
      annualPriceEgp: dto.annualPriceEgp,
      supportedLanguages: dto.supportedLanguages?.length ? dto.supportedLanguages : ['en', 'ar'],
      minPlatformVersion: '1.0.0',
      currentVersion: '1.0.0',
      environments: {
        development: { redirectUris, enabled: true },
        sandbox: { redirectUris, enabled: true },
        production: { redirectUris, enabled: false },
      },
      oauthClientId: clientId,
      oauthClientSecretHash: sha256Hex(rawSecret),
      oauthClientSecretPrefix: rawSecret.slice(0, 14),
      allowClientCredentials: Boolean(dto.allowClientCredentials),
      rateLimitPerMinute: 120,
      builderExtension: dto.builderExtension || null,
      themePackage: dto.themePackage || null,
      installCount: 0,
      activeInstallCount: 0,
      ratingAvg: 0,
      reviewCount: 0,
      reviewNotes: null,
      securityDocSummary: dto.securityDocSummary?.trim() || null,
      submittedAt: null,
      publishedAt: null,
    };

    const created = await this.firestore.create<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      doc as EcosystemAppDocument,
      appId,
    );

    // Create initial version 1.0.0
    const verId = genId('ver');
    await this.firestore.create<EcosystemAppVersionDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_VERSIONS,
      {
        id: verId,
        appId,
        version: '1.0.0',
        releaseNotesEn: 'Initial release',
        releaseNotesAr: 'الإصدار الأولي',
        scopes: created.requestedScopes,
        builderExtension: created.builderExtension || null,
        themePackage: created.themePackage || null,
        status: 'DRAFT',
        breakingChange: false,
        publishedAt: null,
        createdBy: developer.userId,
      } as EcosystemAppVersionDocument,
      verId,
    );

    return { app: sanitizeAppForPublic(created), clientSecret: rawSecret };
  }

  async listDeveloperApps(developerId: string) {
    const apps = await this.firestore.query<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      { filters: [{ field: 'developerId', op: '==', value: developerId }], limit: 100 },
    );
    return apps
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .map(sanitizeAppForPublic);
  }

  async requireOwnedApp(developerId: string, appId: string): Promise<EcosystemAppDocument> {
    const app = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    if (!app) throw new NotFoundException('Application not found');
    if (app.developerId !== developerId) {
      throw new ForbiddenException('You do not own this application');
    }
    return app;
  }

  async updateApp(
    developerId: string,
    appId: string,
    dto: UpdateEcosystemAppDto,
  ) {
    const app = await this.requireOwnedApp(developerId, appId);
    const nextScopes = dto.requestedScopes
      ? Array.from(new Set(dto.requestedScopes))
      : app.requestedScopes;
    const hasSensitiveScopes = nextScopes.some((s) => SENSITIVE_ECOSYSTEM_SCOPES.includes(s));

    await this.firestore.update<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
      {
        ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn.trim() } : {}),
        ...(dto.nameAr !== undefined ? { nameAr: dto.nameAr.trim() } : {}),
        ...(dto.taglineEn !== undefined ? { taglineEn: dto.taglineEn.trim() } : {}),
        ...(dto.taglineAr !== undefined ? { taglineAr: dto.taglineAr.trim() } : {}),
        ...(dto.descriptionEn !== undefined ? { descriptionEn: dto.descriptionEn.trim() } : {}),
        ...(dto.descriptionAr !== undefined ? { descriptionAr: dto.descriptionAr.trim() } : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl } : {}),
        ...(dto.screenshots !== undefined ? { screenshots: dto.screenshots } : {}),
        ...(dto.websiteUrl !== undefined ? { websiteUrl: dto.websiteUrl } : {}),
        ...(dto.supportUrl !== undefined ? { supportUrl: dto.supportUrl } : {}),
        ...(dto.docsUrl !== undefined ? { docsUrl: dto.docsUrl } : {}),
        ...(dto.privacyPolicyUrl !== undefined ? { privacyPolicyUrl: dto.privacyPolicyUrl } : {}),
        ...(dto.termsUrl !== undefined ? { termsUrl: dto.termsUrl } : {}),
        ...(dto.pricingModel !== undefined ? { pricingModel: dto.pricingModel } : {}),
        ...(dto.priceEgp !== undefined ? { priceEgp: dto.priceEgp } : {}),
        ...(dto.environments !== undefined ? { environments: dto.environments } : {}),
        ...(dto.builderExtension !== undefined ? { builderExtension: dto.builderExtension } : {}),
        ...(dto.themePackage !== undefined ? { themePackage: dto.themePackage } : {}),
        ...(dto.securityDocSummary !== undefined ? { securityDocSummary: dto.securityDocSummary } : {}),
        requestedScopes: nextScopes,
        hasSensitiveScopes,
      },
    );

    const updated = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    return sanitizeAppForPublic(updated!);
  }

  async submitForReview(developerId: string, appId: string) {
    const app = await this.requireOwnedApp(developerId, appId);
    if (!['DRAFT', 'CHANGES_REQUESTED', 'UNPUBLISHED'].includes(app.status)) {
      throw new BadRequestException(`Cannot submit application in status ${app.status}`);
    }
    if (app.hasSensitiveScopes && (!app.securityDocSummary || app.securityDocSummary.length < 15)) {
      throw new BadRequestException(
        'Applications requesting sensitive write/webhook scopes must include a security documentation summary',
      );
    }

    await this.firestore.update<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
      {
        status: 'IN_REVIEW',
        submittedAt: new Date().toISOString(),
      },
    );
    const updated = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    return sanitizeAppForPublic(updated!);
  }

  async publishApprovedApp(developerId: string, appId: string) {
    const app = await this.requireOwnedApp(developerId, appId);
    if (!['APPROVED', 'UNPUBLISHED'].includes(app.status)) {
      throw new BadRequestException('Only approved or unpublished apps can be published');
    }
    await this.firestore.update<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
      {
        status: 'PUBLISHED',
        publishedAt: new Date().toISOString(),
        environments: {
          ...app.environments,
          production: { ...app.environments.production, enabled: true },
        },
      },
    );
    const updated = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    return sanitizeAppForPublic(updated!);
  }

  async unpublishApp(developerId: string, appId: string) {
    const app = await this.requireOwnedApp(developerId, appId);
    if (app.status !== 'PUBLISHED') {
      throw new BadRequestException('Only published apps can be unpublished');
    }
    await this.firestore.update<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
      { status: 'UNPUBLISHED' },
    );
    const updated = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    return sanitizeAppForPublic(updated!);
  }

  async rotateClientSecret(
    developerId: string,
    appId: string,
  ): Promise<{ clientId: string; clientSecret: string; prefix: string }> {
    const app = await this.requireOwnedApp(developerId, appId);
    const rawSecret = `mtg_sec_${generateOpaqueToken(28)}`;
    const prefix = rawSecret.slice(0, 14);

    await this.firestore.update<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
      {
        oauthClientSecretHash: sha256Hex(rawSecret),
        oauthClientSecretPrefix: prefix,
      },
    );

    return { clientId: app.oauthClientId, clientSecret: rawSecret, prefix };
  }

  async createVersion(
    developerId: string,
    userId: string,
    appId: string,
    dto: CreateAppVersionDto,
  ): Promise<EcosystemAppVersionDocument> {
    const app = await this.requireOwnedApp(developerId, appId);
    const existing = await this.firestore.query<EcosystemAppVersionDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_VERSIONS,
      { filters: [{ field: 'appId', op: '==', value: appId }], limit: 100 },
    );
    if (existing.some((v) => v.version === dto.version.trim())) {
      throw new ConflictException(`Version ${dto.version} already exists`);
    }

    const verId = genId('ver');
    const created = await this.firestore.create<EcosystemAppVersionDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_VERSIONS,
      {
        id: verId,
        appId,
        version: dto.version.trim(),
        releaseNotesEn: dto.releaseNotesEn.trim(),
        releaseNotesAr: dto.releaseNotesAr.trim(),
        compatibilityNote: dto.compatibilityNote?.trim(),
        scopes: dto.scopes || app.requestedScopes,
        builderExtension: dto.builderExtension || app.builderExtension || null,
        themePackage: dto.themePackage || app.themePackage || null,
        status: 'PUBLISHED',
        breakingChange: Boolean(dto.breakingChange),
        publishedAt: new Date().toISOString(),
        createdBy: userId,
      } as EcosystemAppVersionDocument,
      verId,
    );

    // Non-breaking updates advance currentVersion while existing installations stay pinned until merchant updates
    await this.firestore.update<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
      {
        currentVersion: created.version,
        ...(dto.builderExtension ? { builderExtension: dto.builderExtension } : {}),
        ...(dto.themePackage ? { themePackage: dto.themePackage } : {}),
      },
    );

    return created;
  }

  async listVersions(appId: string): Promise<EcosystemAppVersionDocument[]> {
    const list = await this.firestore.query<EcosystemAppVersionDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_VERSIONS,
      { filters: [{ field: 'appId', op: '==', value: appId }], limit: 100 },
    );
    return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async deprecateVersion(developerId: string, appId: string, versionId: string) {
    await this.requireOwnedApp(developerId, appId);
    const ver = await this.firestore.getById<EcosystemAppVersionDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_VERSIONS,
      versionId,
    );
    if (!ver || ver.appId !== appId) throw new NotFoundException('Version not found');
    await this.firestore.update<EcosystemAppVersionDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APP_VERSIONS,
      versionId,
      { status: 'DEPRECATED' },
    );
    return { ...ver, status: 'DEPRECATED' as const };
  }

  // =========================================================================
  // API Keys (Scoped, Hashed, One-Time Secret Reveal)
  // =========================================================================

  async createApiKey(
    developerId: string,
    userId: string,
    appId: string,
    dto: CreateApiKeyDto,
  ): Promise<{ keyRecord: Omit<EcosystemApiKeyDocument, 'keyHash'>; apiKey: string }> {
    const app = await this.requireOwnedApp(developerId, appId);

    // Ensure requested key scopes are a subset of app's requested/approved scopes
    const allowedScopes = app.approvedScopes.length > 0 ? app.approvedScopes : app.requestedScopes;
    const unauthorized = dto.scopes.filter((s) => !allowedScopes.includes(s));
    if (unauthorized.length > 0) {
      throw new ForbiddenException(`Scopes not permitted for this app: ${unauthorized.join(', ')}`);
    }

    const prefixTag = dto.environment === 'production' ? 'mtg_live_' : 'mtg_test_';
    const rawKey = `${prefixTag}${generateOpaqueToken(30)}`;
    const id = genId('key');
    const expiresAt = dto.expiresInDays
      ? new Date(Date.now() + dto.expiresInDays * 86400 * 1000).toISOString()
      : null;

    const created = await this.firestore.create<EcosystemApiKeyDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_API_KEYS,
      {
        id,
        appId,
        developerId,
        storeId: dto.storeId || null,
        name: dto.name.trim(),
        keyHash: sha256Hex(rawKey),
        keyPrefix: rawKey.slice(0, 16),
        scopes: Array.from(new Set(dto.scopes)),
        environment: dto.environment,
        revoked: false,
        revokedAt: null,
        lastUsedAt: null,
        expiresAt,
        createdBy: userId,
      } as EcosystemApiKeyDocument,
      id,
    );

    const { keyHash: _h, ...safe } = created;
    return { keyRecord: safe, apiKey: rawKey };
  }

  async listApiKeys(developerId: string, appId: string) {
    await this.requireOwnedApp(developerId, appId);
    const keys = await this.firestore.query<EcosystemApiKeyDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_API_KEYS,
      { filters: [{ field: 'appId', op: '==', value: appId }], limit: 100 },
    );
    return keys
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .map(({ keyHash: _h, ...safe }) => safe);
  }

  async revokeApiKey(developerId: string, appId: string, keyId: string): Promise<void> {
    await this.requireOwnedApp(developerId, appId);
    const key = await this.firestore.getById<EcosystemApiKeyDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_API_KEYS,
      keyId,
    );
    if (!key || key.appId !== appId) throw new NotFoundException('API key not found');
    await this.firestore.update<EcosystemApiKeyDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_API_KEYS,
      keyId,
      { revoked: true, revokedAt: new Date().toISOString() },
    );
  }

  // =========================================================================
  // OAuth 2.0 Authorization Code + PKCE (S256) & Client Credentials
  // =========================================================================

  async createAuthorizationCode(
    user: AuthenticatedUser,
    dto: OAuthAuthorizeDto,
  ): Promise<{ code: string; redirectUri: string; expiresIn: number }> {
    const app = await this.firestore.findOne<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      'oauthClientId',
      dto.clientId,
    );
    if (!app) throw new NotFoundException('OAuth client not found');
    if (app.status === 'SUSPENDED') {
      throw new ForbiddenException('Application is suspended');
    }

    const env: AppEnvironment = dto.environment || 'production';
    const envConfig = app.environments[env];
    if (envConfig?.redirectUris?.length && !envConfig.redirectUris.includes(dto.redirectUri)) {
      throw new BadRequestException('Invalid redirect_uri for this application environment');
    }

    const allowedScopes = app.approvedScopes.length > 0 ? app.approvedScopes : app.requestedScopes;
    const disallowed = dto.scopes.filter((s) => !allowedScopes.includes(s));
    if (disallowed.length > 0) {
      throw new ForbiddenException(`Requested scopes not allowed: ${disallowed.join(', ')}`);
    }

    const rawCode = `mtg_code_${generateOpaqueToken(24)}`;
    const id = genId('ocode');
    await this.firestore.create<EcosystemOAuthCodeDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_CODES,
      {
        id,
        codeHash: sha256Hex(rawCode),
        appId: app.id,
        clientId: app.oauthClientId,
        storeId: dto.storeId,
        userId: user.id,
        redirectUri: dto.redirectUri,
        scopes: Array.from(new Set(dto.scopes)),
        codeChallenge: dto.codeChallenge || null,
        codeChallengeMethod: dto.codeChallenge ? dto.codeChallengeMethod || 'S256' : null,
        environment: env,
        used: false,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      } as EcosystemOAuthCodeDocument,
      id,
    );

    return { code: rawCode, redirectUri: dto.redirectUri, expiresIn: 600 };
  }

  async exchangeOAuthToken(dto: OAuthTokenDto): Promise<{
    access_token: string;
    refresh_token?: string;
    token_type: 'Bearer';
    expires_in: number;
    scope: string;
    store_id: string;
  }> {
    const app = await this.firestore.findOne<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      'oauthClientId',
      dto.clientId,
    );
    if (!app) throw new UnauthorizedException('Invalid OAuth client_id');
    if (app.status === 'SUSPENDED') {
      throw new ForbiddenException('Application is suspended');
    }

    if (dto.grantType === 'authorization_code') {
      if (!dto.code || !dto.redirectUri) {
        throw new BadRequestException('code and redirectUri are required');
      }
      const codeDoc = await this.firestore.findOne<EcosystemOAuthCodeDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_CODES,
        'codeHash',
        sha256Hex(dto.code),
      );
      if (!codeDoc || codeDoc.clientId !== app.oauthClientId || codeDoc.used) {
        throw new UnauthorizedException('Invalid or already-used authorization code');
      }
      if (new Date(codeDoc.expiresAt).getTime() < Date.now()) {
        throw new UnauthorizedException('Authorization code has expired');
      }
      if (codeDoc.redirectUri !== dto.redirectUri) {
        throw new UnauthorizedException('redirect_uri mismatch');
      }

      // Verify PKCE S256 or clientSecret
      if (codeDoc.codeChallenge) {
        if (!dto.codeVerifier) {
          throw new UnauthorizedException('PKCE code_verifier is required');
        }
        const computed = base64UrlSha256(dto.codeVerifier);
        if (computed !== codeDoc.codeChallenge) {
          throw new UnauthorizedException('Invalid PKCE code_verifier');
        }
      } else {
        if (!dto.clientSecret || !timingSafeEqualHex(sha256Hex(dto.clientSecret), app.oauthClientSecretHash)) {
          throw new UnauthorizedException('Invalid client_secret');
        }
      }

      await this.firestore.update<EcosystemOAuthCodeDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_CODES,
        codeDoc.id,
        { used: true },
      );

      return this.issueTokenPair({
        app,
        storeId: codeDoc.storeId,
        scopes: codeDoc.scopes,
        environment: codeDoc.environment,
        grantType: 'authorization_code',
      });
    }

    if (dto.grantType === 'client_credentials') {
      if (!app.allowClientCredentials) {
        throw new ForbiddenException('client_credentials grant is not enabled for this app');
      }
      if (!dto.clientSecret || !timingSafeEqualHex(sha256Hex(dto.clientSecret), app.oauthClientSecretHash)) {
        throw new UnauthorizedException('Invalid client_secret');
      }
      if (!dto.storeId) {
        throw new BadRequestException('storeId is required for client_credentials grant');
      }
      const allowedScopes = app.approvedScopes.length > 0 ? app.approvedScopes : app.requestedScopes;
      const requested = dto.scopes?.length ? dto.scopes : allowedScopes;
      const invalid = requested.filter((s) => !allowedScopes.includes(s));
      if (invalid.length > 0) {
        throw new ForbiddenException(`Disallowed scopes: ${invalid.join(', ')}`);
      }
      return this.issueTokenPair({
        app,
        storeId: dto.storeId,
        scopes: requested,
        environment: 'production',
        grantType: 'client_credentials',
      });
    }

    if (dto.grantType === 'refresh_token') {
      if (!dto.refreshToken) {
        throw new BadRequestException('refreshToken is required');
      }
      const existing = await this.firestore.findOne<EcosystemOAuthTokenDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_TOKENS,
        'refreshTokenHash',
        sha256Hex(dto.refreshToken),
      );
      if (!existing || existing.revoked || existing.clientId !== app.oauthClientId) {
        throw new UnauthorizedException('Invalid or revoked refresh token');
      }
      if (existing.refreshExpiresAt && new Date(existing.refreshExpiresAt).getTime() < Date.now()) {
        throw new UnauthorizedException('Refresh token has expired');
      }

      // Rotate old token
      await this.firestore.update<EcosystemOAuthTokenDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_TOKENS,
        existing.id,
        { revoked: true, revokedAt: new Date().toISOString() },
      );

      return this.issueTokenPair({
        app,
        storeId: existing.storeId,
        scopes: existing.scopes,
        environment: existing.environment,
        grantType: 'refresh_token',
      });
    }

    throw new BadRequestException('Unsupported grant_type');
  }

  private async issueTokenPair(params: {
    app: EcosystemAppDocument;
    storeId: string;
    scopes: EcosystemScope[];
    environment: AppEnvironment;
    grantType: EcosystemOAuthTokenDocument['grantType'];
  }) {
    const accessToken = `mtg_tok_${generateOpaqueToken(32)}`;
    const refreshToken =
      params.grantType !== 'client_credentials' ? `mtg_rtk_${generateOpaqueToken(32)}` : undefined;
    const expiresIn = 3600; // 1 hour short-lived access token
    const id = genId('otok');

    await this.firestore.create<EcosystemOAuthTokenDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_TOKENS,
      {
        id,
        accessTokenHash: sha256Hex(accessToken),
        refreshTokenHash: refreshToken ? sha256Hex(refreshToken) : null,
        appId: params.app.id,
        clientId: params.app.oauthClientId,
        storeId: params.storeId,
        installationId: null,
        grantType: params.grantType,
        scopes: params.scopes,
        environment: params.environment,
        revoked: false,
        revokedAt: null,
        expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
        refreshExpiresAt: refreshToken
          ? new Date(Date.now() + 30 * 86400 * 1000).toISOString()
          : null,
        lastUsedAt: null,
      } as EcosystemOAuthTokenDocument,
      id,
    );

    return {
      access_token: accessToken,
      ...(refreshToken ? { refresh_token: refreshToken } : {}),
      token_type: 'Bearer' as const,
      expires_in: expiresIn,
      scope: params.scopes.join(' '),
      store_id: params.storeId,
    };
  }

  async revokeToken(rawToken: string): Promise<{ revoked: boolean }> {
    const hash = sha256Hex(rawToken);
    const byAccess = await this.firestore.findOne<EcosystemOAuthTokenDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_TOKENS,
      'accessTokenHash',
      hash,
    );
    const target =
      byAccess ||
      (await this.firestore.findOne<EcosystemOAuthTokenDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_TOKENS,
        'refreshTokenHash',
        hash,
      ));
    if (!target) return { revoked: false };

    await this.firestore.update<EcosystemOAuthTokenDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_TOKENS,
      target.id,
      { revoked: true, revokedAt: new Date().toISOString() },
    );
    return { revoked: true };
  }

  async listApiLogs(developerId: string, appId: string) {
    await this.requireOwnedApp(developerId, appId);
    const logs = await this.firestore.query<EcosystemApiLogDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_API_LOGS,
      { filters: [{ field: 'appId', op: '==', value: appId }], limit: 150 },
    );
    return logs.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async checkAppRateLimit(appId: string, limitPerMinute: number): Promise<void> {
    const bucket = Math.floor(Date.now() / 60000);
    const key = `rl:eco_app:${appId}:${bucket}`;
    const current = (await this.cache.get<number>(key)) || 0;
    if (current >= limitPerMinute) {
      throw new ForbiddenException('Application API rate limit exceeded');
    }
    await this.cache.set(key, current + 1, 70);
  }

  async recordApiLog(entry: Omit<EcosystemApiLogDocument, 'id' | 'createdAt'>): Promise<void> {
    const id = genId('alog');
    await this.firestore.create<EcosystemApiLogDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_API_LOGS,
      { id, ...entry } as EcosystemApiLogDocument,
      id,
    );
  }
}
