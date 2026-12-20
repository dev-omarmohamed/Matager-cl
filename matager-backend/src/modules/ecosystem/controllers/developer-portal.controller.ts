import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../../common/decorators/auth.decorators';
import { DeveloperPortalService } from '../services/developer-portal.service';
import { AppPlatformService } from '../services/app-platform.service';
import { WebhookDispatcherService } from '../services/webhook-dispatcher.service';
import { MonetizationService } from '../services/monetization.service';
import { MarketplaceAppsService } from '../services/marketplace-apps.service';
import {
  CreateApiKeyDto,
  CreateAppVersionDto,
  CreateDeveloperOrgDto,
  CreateEcosystemAppDto,
  CreateServiceListingDto,
  CreateWebhookDto,
  InviteDeveloperOrgMemberDto,
  RegisterDeveloperDto,
  RequestPayoutDto,
  UpdateDeveloperProfileDto,
  UpdateEcosystemAppDto,
} from '../dto/ecosystem.dto';

@ApiTags('Developer Portal')
@ApiBearerAuth()
@Controller('developer')
export class DeveloperPortalController {
  constructor(
    private readonly portal: DeveloperPortalService,
    private readonly appPlatform: AppPlatformService,
    private readonly webhooks: WebhookDispatcherService,
    private readonly monetization: MonetizationService,
    private readonly marketplace: MarketplaceAppsService,
  ) {}

  @Get('account')
  async getAccount(@CurrentUser() user: AuthenticatedUser) {
    return this.portal.getMyAccount(user);
  }

  @Post('register')
  async register(@CurrentUser() user: AuthenticatedUser, @Body() dto: RegisterDeveloperDto) {
    return this.portal.registerDeveloper(user, dto);
  }

  @Patch('profile')
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateDeveloperProfileDto,
  ) {
    return this.portal.updateProfile(user, dto);
  }

  @Post('sandbox/provision')
  async provisionSandbox(@CurrentUser() user: AuthenticatedUser) {
    return this.portal.provisionSandboxStore(user);
  }

  @Get('dashboard')
  async getDashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.portal.getDashboardAnalytics(user);
  }

  // Organizations
  @Get('organizations')
  async listOrganizations(@CurrentUser() user: AuthenticatedUser) {
    return this.portal.listOrganizations(user);
  }

  @Post('organizations')
  async createOrganization(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateDeveloperOrgDto,
  ) {
    return this.portal.createOrganization(user, dto);
  }

  @Post('organizations/:orgId/members')
  async inviteMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId') orgId: string,
    @Body() dto: InviteDeveloperOrgMemberDto,
  ) {
    return this.portal.inviteOrgMember(user, orgId, dto);
  }

  @Delete('organizations/:orgId/members/:memberId')
  async revokeMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId') orgId: string,
    @Param('memberId') memberId: string,
  ) {
    await this.portal.revokeOrgMember(user, orgId, memberId);
    return { revoked: true };
  }

  // Applications
  @Get('apps')
  async listApps(@CurrentUser() user: AuthenticatedUser) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.listDeveloperApps(dev.id);
  }

  @Post('apps')
  async createApp(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateEcosystemAppDto) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.createApp(dev, dto);
  }

  @Patch('apps/:appId')
  async updateApp(
    @CurrentUser() user: AuthenticatedUser,
    @Param('appId') appId: string,
    @Body() dto: UpdateEcosystemAppDto,
  ) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.updateApp(dev.id, appId, dto);
  }

  @Post('apps/:appId/submit')
  async submitApp(@CurrentUser() user: AuthenticatedUser, @Param('appId') appId: string) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.submitForReview(dev.id, appId);
  }

  @Post('apps/:appId/publish')
  async publishApp(@CurrentUser() user: AuthenticatedUser, @Param('appId') appId: string) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.publishApprovedApp(dev.id, appId);
  }

  @Post('apps/:appId/unpublish')
  async unpublishApp(@CurrentUser() user: AuthenticatedUser, @Param('appId') appId: string) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.unpublishApp(dev.id, appId);
  }

  @Post('apps/:appId/rotate-secret')
  async rotateSecret(@CurrentUser() user: AuthenticatedUser, @Param('appId') appId: string) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.rotateClientSecret(dev.id, appId);
  }

  // Versions
  @Get('apps/:appId/versions')
  async listVersions(@CurrentUser() user: AuthenticatedUser, @Param('appId') appId: string) {
    const dev = await this.portal.requireDeveloperAccount(user);
    await this.appPlatform.requireOwnedApp(dev.id, appId);
    return this.appPlatform.listVersions(appId);
  }

  @Post('apps/:appId/versions')
  async createVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('appId') appId: string,
    @Body() dto: CreateAppVersionDto,
  ) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.createVersion(dev.id, user.id, appId, dto);
  }

  @Post('apps/:appId/versions/:versionId/deprecate')
  async deprecateVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('appId') appId: string,
    @Param('versionId') versionId: string,
  ) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.deprecateVersion(dev.id, appId, versionId);
  }

  // API Keys & Logs
  @Get('apps/:appId/api-keys')
  async listApiKeys(@CurrentUser() user: AuthenticatedUser, @Param('appId') appId: string) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.listApiKeys(dev.id, appId);
  }

  @Post('apps/:appId/api-keys')
  async createApiKey(
    @CurrentUser() user: AuthenticatedUser,
    @Param('appId') appId: string,
    @Body() dto: CreateApiKeyDto,
  ) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.createApiKey(dev.id, user.id, appId, dto);
  }

  @Delete('apps/:appId/api-keys/:keyId')
  async revokeApiKey(
    @CurrentUser() user: AuthenticatedUser,
    @Param('appId') appId: string,
    @Param('keyId') keyId: string,
  ) {
    const dev = await this.portal.requireDeveloperAccount(user);
    await this.appPlatform.revokeApiKey(dev.id, appId, keyId);
    return { revoked: true };
  }

  @Get('apps/:appId/api-logs')
  async listApiLogs(@CurrentUser() user: AuthenticatedUser, @Param('appId') appId: string) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.appPlatform.listApiLogs(dev.id, appId);
  }

  // Webhooks
  @Get('apps/:appId/webhooks')
  async listWebhooks(@CurrentUser() user: AuthenticatedUser, @Param('appId') appId: string) {
    const dev = await this.portal.requireDeveloperAccount(user);
    await this.appPlatform.requireOwnedApp(dev.id, appId);
    return this.webhooks.listWebhooksForApp(dev.id, appId);
  }

  @Post('apps/:appId/webhooks')
  async createWebhook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('appId') appId: string,
    @Body() dto: CreateWebhookDto,
  ) {
    const dev = await this.portal.requireDeveloperAccount(user);
    const app = await this.appPlatform.requireOwnedApp(dev.id, appId);
    return this.webhooks.createWebhook(dev.id, app, dto);
  }

  @Delete('webhooks/:webhookId')
  async deleteWebhook(@CurrentUser() user: AuthenticatedUser, @Param('webhookId') webhookId: string) {
    const dev = await this.portal.requireDeveloperAccount(user);
    await this.webhooks.deleteWebhook(dev.id, webhookId);
    return { deleted: true };
  }

  @Get('apps/:appId/webhook-deliveries')
  async listDeliveries(@CurrentUser() user: AuthenticatedUser, @Param('appId') appId: string) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.webhooks.listDeliveries(dev.id, appId);
  }

  @Post('webhook-deliveries/:deliveryId/retry')
  async retryDelivery(
    @CurrentUser() user: AuthenticatedUser,
    @Param('deliveryId') deliveryId: string,
  ) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.webhooks.manualRetry(dev.id, deliveryId);
  }

  // Agency Services
  @Post('services')
  async createService(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateServiceListingDto,
  ) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.marketplace.createServiceListing(dev, dto);
  }

  // Monetization & Payouts
  @Get('finance')
  async getFinance(@CurrentUser() user: AuthenticatedUser) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.monetization.getDeveloperFinancialSummary(dev.id);
  }

  @Post('payouts')
  async requestPayout(@CurrentUser() user: AuthenticatedUser, @Body() dto: RequestPayoutDto) {
    const dev = await this.portal.requireDeveloperAccount(user);
    return this.monetization.requestPayout(dev.id, dto);
  }
}
