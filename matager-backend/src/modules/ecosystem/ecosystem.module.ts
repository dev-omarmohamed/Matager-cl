import { Module } from '@nestjs/common';
import { DeveloperPortalService } from './services/developer-portal.service';
import { AppPlatformService } from './services/app-platform.service';
import { WebhookDispatcherService } from './services/webhook-dispatcher.service';
import { MarketplaceAppsService } from './services/marketplace-apps.service';
import { MonetizationService } from './services/monetization.service';
import { EcosystemAdminService } from './services/ecosystem-admin.service';
import { OAuthScopeGuard } from './guards/oauth-scope.guard';
import { DeveloperPortalController } from './controllers/developer-portal.controller';
import { OAuthOpenApiController } from './controllers/oauth-openapi.controller';
import { AppMarketplaceController } from './controllers/app-marketplace.controller';
import { EcosystemAdminController } from './controllers/ecosystem-admin.controller';

@Module({
  controllers: [
    DeveloperPortalController,
    OAuthOpenApiController,
    AppMarketplaceController,
    EcosystemAdminController,
  ],
  providers: [
    DeveloperPortalService,
    AppPlatformService,
    WebhookDispatcherService,
    MarketplaceAppsService,
    MonetizationService,
    EcosystemAdminService,
    OAuthScopeGuard,
  ],
  exports: [
    WebhookDispatcherService,
    MarketplaceAppsService,
    MonetizationService,
    AppPlatformService,
  ],
})
export class EcosystemModule {}
