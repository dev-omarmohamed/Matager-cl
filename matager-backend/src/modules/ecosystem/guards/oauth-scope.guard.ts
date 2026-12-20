import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { sha256Hex } from '../../../common/utils/crypto.util';
import {
  AppEnvironment,
  EcosystemApiKeyDocument,
  EcosystemAppDocument,
  EcosystemOAuthTokenDocument,
  EcosystemScope,
} from '../ecosystem.types';
import { AppPlatformService } from '../services/app-platform.service';

export const OAUTH_SCOPES_KEY = 'ecosystem_oauth_scopes';
export const RequireOAuthScopes = (...scopes: EcosystemScope[]) =>
  SetMetadata(OAUTH_SCOPES_KEY, scopes);

export interface EcosystemApiPrincipal {
  appId: string;
  developerId: string;
  storeId: string;
  scopes: EcosystemScope[];
  environment: AppEnvironment;
  authType: 'oauth_token' | 'api_key';
}

@Injectable()
export class OAuthScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly firestore: FirestoreService,
    private readonly appPlatform: AppPlatformService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredScopes =
      this.reflector.getAllAndOverride<EcosystemScope[]>(OAUTH_SCOPES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) || [];

    const req = context.switchToHttp().getRequest();
    const authHeader = String(req.headers['authorization'] || '');
    const apiKeyHeader = String(req.headers['x-matager-api-key'] || '').trim();
    const startedAt = Date.now();

    let principal: EcosystemApiPrincipal | null = null;

    if (authHeader.startsWith('Bearer mtg_tok_')) {
      const rawToken = authHeader.slice('Bearer '.length).trim();
      const tokenDoc = await this.firestore.findOne<EcosystemOAuthTokenDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_OAUTH_TOKENS,
        'accessTokenHash',
        sha256Hex(rawToken),
      );
      if (!tokenDoc || tokenDoc.revoked) {
        throw new UnauthorizedException('Invalid or revoked OAuth access token');
      }
      if (new Date(tokenDoc.expiresAt).getTime() < Date.now()) {
        throw new UnauthorizedException('OAuth access token has expired');
      }

      const app = await this.firestore.getById<EcosystemAppDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
        tokenDoc.appId,
      );
      if (!app || app.status === 'SUSPENDED') {
        throw new ForbiddenException('Application is suspended or unavailable');
      }

      await this.appPlatform.checkAppRateLimit(app.id, app.rateLimitPerMinute || 120);

      principal = {
        appId: app.id,
        developerId: app.developerId,
        storeId: tokenDoc.storeId,
        scopes: tokenDoc.scopes,
        environment: tokenDoc.environment,
        authType: 'oauth_token',
      };
    } else if (apiKeyHeader.startsWith('mtg_')) {
      const keyDoc = await this.firestore.findOne<EcosystemApiKeyDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_API_KEYS,
        'keyHash',
        sha256Hex(apiKeyHeader),
      );
      if (!keyDoc || keyDoc.revoked) {
        throw new UnauthorizedException('Invalid or revoked API key');
      }
      if (keyDoc.expiresAt && new Date(keyDoc.expiresAt).getTime() < Date.now()) {
        throw new UnauthorizedException('API key has expired');
      }
      const targetStoreId =
        keyDoc.storeId || String(req.headers['x-matager-store-id'] || req.query?.storeId || '').trim();
      if (!targetStoreId) {
        throw new ForbiddenException('Store context is required for this API key');
      }

      // Enforce sandbox isolation: non-production keys cannot access non-sandbox production stores
      if (keyDoc.environment !== 'production') {
        const store = await this.firestore.getById<Record<string, any>>(
          FIRESTORE_COLLECTIONS.STORES,
          targetStoreId,
        );
        if (store && !store.isSandbox) {
          throw new ForbiddenException(
            'Sandbox/development API keys cannot access production merchant stores',
          );
        }
      }

      const app = await this.firestore.getById<EcosystemAppDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
        keyDoc.appId,
      );
      if (!app || app.status === 'SUSPENDED') {
        throw new ForbiddenException('Application is suspended or unavailable');
      }

      await this.appPlatform.checkAppRateLimit(app.id, app.rateLimitPerMinute || 120);

      principal = {
        appId: app.id,
        developerId: app.developerId,
        storeId: targetStoreId,
        scopes: keyDoc.scopes,
        environment: keyDoc.environment,
        authType: 'api_key',
      };
    } else {
      throw new UnauthorizedException('Missing OAuth Bearer token or X-Matager-Api-Key header');
    }

    // Tenant isolation check if request explicitly specifies a storeId param
    const paramStoreId = req.params?.storeId;
    if (paramStoreId && paramStoreId !== principal.storeId) {
      throw new ForbiddenException('Cross-tenant access denied for this credential');
    }

    // Scope enforcement
    const missingScopes = requiredScopes.filter((s) => !principal!.scopes.includes(s));
    if (missingScopes.length > 0) {
      void this.appPlatform.recordApiLog({
        appId: principal.appId,
        developerId: principal.developerId,
        storeId: principal.storeId,
        method: req.method,
        path: req.originalUrl || req.url,
        statusCode: 403,
        durationMs: Date.now() - startedAt,
        environment: principal.environment,
        authType: principal.authType,
        scopeUsed: requiredScopes.join(','),
        errorCode: 'INSUFFICIENT_SCOPE',
      });
      throw new ForbiddenException(`Missing required OAuth scopes: ${missingScopes.join(', ')}`);
    }

    req.ecosystemPrincipal = principal;
    req.ecosystemStartedAt = startedAt;
    return true;
  }
}
