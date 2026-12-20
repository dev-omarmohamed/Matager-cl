import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  StoreRoles,
} from '../../../common/decorators/auth.decorators';
import { UserRole } from '../../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../../common/guards/store-access.guard';
import { MarketplaceAppsService } from '../services/marketplace-apps.service';
import {
  ConnectIntegrationDto,
  CreateAppReviewDto,
  CreateServiceOrderDto,
  InstallAppDto,
  UpdateInstallationDto,
} from '../dto/ecosystem.dto';

@ApiTags('App Marketplace & Integration Hub')
@Controller()
export class AppMarketplaceController {
  constructor(private readonly marketplace: MarketplaceAppsService) {}

  // =========================================================================
  // Public Discovery Catalog (Apps, Themes, UI Components, Integrations, Services)
  // =========================================================================

  @Public()
  @Get('app-marketplace/apps')
  async discoverApps(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('appType') appType?: string,
    @Query('pricing') pricing?: 'free' | 'paid' | 'all',
    @Query('featured') featured?: string,
    @Query('sort') sort?: 'popular' | 'newest' | 'rating',
  ) {
    return this.marketplace.discoverApps({
      search,
      category,
      appType,
      pricing,
      featured: featured === 'true',
      sort,
    });
  }

  @Public()
  @Get('app-marketplace/apps/:appIdOrSlug')
  async getAppDetails(@Param('appIdOrSlug') appIdOrSlug: string) {
    return this.marketplace.getAppDetails(appIdOrSlug);
  }

  @Public()
  @Get('app-marketplace/integrations/catalog')
  getIntegrationCatalog() {
    return this.marketplace.listIntegrationCatalog();
  }

  @Public()
  @Get('app-marketplace/services')
  async listServices(@Query('category') category?: string) {
    return this.marketplace.listServices(category);
  }

  // =========================================================================
  // Store-Scoped Merchant Installations, Builder Extensions, Themes & Integrations
  // =========================================================================

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/apps')
  async listInstalledApps(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.listStoreInstallations(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/apps/builder-extensions')
  async listBuilderExtensions(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.listInstalledBuilderExtensions(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/apps/:appId/install')
  async installApp(
    @Req() req: any,
    @Param('appId') appId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: InstallAppDto,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.installApp(storeId, appId, user, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Patch('stores/:storeId/apps/:installationId')
  async updateInstallation(
    @Req() req: any,
    @Param('installationId') installationId: string,
    @Body() dto: UpdateInstallationDto,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.updateInstallation(storeId, installationId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Delete('stores/:storeId/apps/:installationId')
  async uninstallApp(
    @Req() req: any,
    @Param('installationId') installationId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.uninstallApp(storeId, installationId, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/apps/:appId/apply-theme')
  async applyTheme(
    @Req() req: any,
    @Param('appId') appId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.applyInstalledThemeToStudio(storeId, appId, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/apps/:appId/reviews')
  async reviewApp(
    @Req() req: any,
    @Param('appId') appId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAppReviewDto,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.submitAppReview(storeId, appId, user, dto);
  }

  // Third-Party Integrations
  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/integrations')
  async listStoreIntegrations(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.listStoreIntegrations(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/integrations/connect')
  async connectIntegration(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ConnectIntegrationDto,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.connectIntegration(storeId, user, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/integrations/:integrationId/test')
  async testIntegration(@Req() req: any, @Param('integrationId') integrationId: string) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.testIntegrationConnection(storeId, integrationId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Delete('stores/:storeId/integrations/:integrationId')
  async disconnectIntegration(@Req() req: any, @Param('integrationId') integrationId: string) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.disconnectIntegration(storeId, integrationId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/integrations/logs')
  async listIntegrationLogs(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.listIntegrationLogs(storeId);
  }

  // Design Services Orders
  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/services/orders')
  async listServiceOrders(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.listStoreServiceOrders(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/services/orders')
  async createServiceOrder(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateServiceOrderDto,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.marketplace.createServiceOrder(storeId, user, dto);
  }
}
