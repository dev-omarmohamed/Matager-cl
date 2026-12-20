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
} from '../../common/decorators/auth.decorators';
import { FIRESTORE_COLLECTIONS, UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { MarketingSegmentsService } from './services/marketing-segments.service';
import { MarketingCampaignsService } from './services/marketing-campaigns.service';
import { MarketingAutomationService } from './services/marketing-automation.service';
import { MarketingAffiliatesService } from './services/marketing-affiliates.service';
import { MarketingAnalyticsService } from './services/marketing-analytics.service';
import {
  CreateAffiliateProgramDto,
  CreateAutomationDto,
  CreateCampaignDto,
  CreateSegmentDto,
  InviteAffiliateDto,
  TrackUtmDto,
  TriggerAutomationTestDto,
  UpdateCampaignStatusDto,
  UpsertConsentDto,
} from './dto/marketing.dto';

@ApiTags('Advanced Marketing Ecosystem')
@Controller()
export class MarketingController {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly segments: MarketingSegmentsService,
    private readonly campaigns: MarketingCampaignsService,
    private readonly automations: MarketingAutomationService,
    private readonly affiliates: MarketingAffiliatesService,
    private readonly analytics: MarketingAnalyticsService,
  ) {}

  // =========================================================================
  // Public Storefront Marketing Hooks (Unsubscribe, Affiliate Click, UTM)
  // =========================================================================

  @Public()
  @Post('marketing/public/unsubscribe/:token')
  async unsubscribe(@Param('token') token: string) {
    return this.campaigns.unsubscribeByToken(token);
  }

  @Public()
  @Post('marketing/public/:storeKey/ref/:referralCode')
  async trackAffiliateClick(
    @Param('storeKey') storeKey: string,
    @Param('referralCode') referralCode: string,
    @Req() req: any,
  ) {
    const store =
      (await this.firestore.getById<Record<string, any>>(FIRESTORE_COLLECTIONS.STORES, storeKey)) ||
      (await this.firestore.findOne<Record<string, any>>(
        FIRESTORE_COLLECTIONS.STORES,
        'subdomain',
        storeKey,
      ));
    if (!store) return { tracked: false };
    return this.affiliates.recordClick(store.id, referralCode, req.ip);
  }

  @Public()
  @Post('marketing/public/:storeKey/track-utm')
  async trackUtm(@Param('storeKey') storeKey: string, @Body() dto: TrackUtmDto) {
    const store =
      (await this.firestore.getById<Record<string, any>>(FIRESTORE_COLLECTIONS.STORES, storeKey)) ||
      (await this.firestore.findOne<Record<string, any>>(
        FIRESTORE_COLLECTIONS.STORES,
        'subdomain',
        storeKey,
      ));
    if (!store) return { tracked: false };
    return this.analytics.recordUtmVisit(store.id, dto);
  }

  // =========================================================================
  // Store-Scoped Merchant Marketing Console
  // =========================================================================

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/marketing/overview')
  async getOverview(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.analytics.getDashboardOverview(storeId);
  }

  // Campaigns
  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/marketing/campaigns')
  async listCampaigns(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.campaigns.listCampaigns(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/marketing/campaigns')
  async createCampaign(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCampaignDto,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.campaigns.createCampaign(storeId, user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Patch('stores/:storeId/marketing/campaigns/:campaignId/status')
  async updateCampaignStatus(
    @Req() req: any,
    @Param('campaignId') campaignId: string,
    @Body() dto: UpdateCampaignStatusDto,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.campaigns.updateCampaignStatus(storeId, campaignId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/marketing/campaigns/:campaignId/launch')
  async launchCampaign(@Req() req: any, @Param('campaignId') campaignId: string) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.campaigns.launchCampaign(storeId, campaignId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/marketing/campaigns/:campaignId/duplicate')
  async duplicateCampaign(
    @Req() req: any,
    @Param('campaignId') campaignId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.campaigns.duplicateCampaign(storeId, campaignId, user.id);
  }

  // Segments
  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/marketing/segments')
  async listSegments(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.segments.listSegments(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/marketing/segments')
  async createSegment(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSegmentDto,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.segments.createSegment(storeId, user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/marketing/segments/:segmentId/evaluate')
  async evaluateSegment(@Req() req: any, @Param('segmentId') segmentId: string) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.segments.evaluateSegment(storeId, segmentId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Delete('stores/:storeId/marketing/segments/:segmentId')
  async deleteSegment(@Req() req: any, @Param('segmentId') segmentId: string) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.segments.deleteSegment(storeId, segmentId);
  }

  // Automations
  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/marketing/automations')
  async listAutomations(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.automations.listAutomations(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/marketing/automations')
  async createAutomation(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAutomationDto,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.automations.createAutomation(storeId, user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Patch('stores/:storeId/marketing/automations/:automationId/toggle')
  async toggleAutomation(
    @Req() req: any,
    @Param('automationId') automationId: string,
    @Body() body: { active: boolean },
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.automations.toggleAutomation(storeId, automationId, Boolean(body?.active));
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/marketing/automations/:automationId/test')
  async testAutomation(
    @Req() req: any,
    @Param('automationId') automationId: string,
    @Body() dto: TriggerAutomationTestDto,
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.automations.testAutomation(storeId, automationId, dto.customerEmail, dto.payload);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/marketing/automation-runs')
  async listAutomationRuns(@Req() req: any, @Query('automationId') automationId?: string) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.automations.listRuns(storeId, automationId);
  }

  // Consents & Suppression
  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/marketing/consents')
  async listConsents(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.campaigns.listConsents(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/marketing/consents')
  async upsertConsent(@Req() req: any, @Body() dto: UpsertConsentDto) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.campaigns.upsertConsent(storeId, dto);
  }

  // Affiliates & Referrals
  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/marketing/affiliate-programs')
  async listAffiliatePrograms(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.affiliates.listPrograms(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/marketing/affiliate-programs')
  async createAffiliateProgram(@Req() req: any, @Body() dto: CreateAffiliateProgramDto) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.affiliates.createProgram(storeId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/marketing/affiliates')
  async listAffiliates(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.affiliates.listAffiliates(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/marketing/affiliates')
  async inviteAffiliate(@Req() req: any, @Body() dto: InviteAffiliateDto) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.affiliates.inviteAffiliate(storeId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/marketing/affiliate-events')
  async listAffiliateEvents(@Req() req: any) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.affiliates.listEvents(storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Patch('stores/:storeId/marketing/affiliate-events/:eventId/approve')
  async approveAffiliateEvent(
    @Req() req: any,
    @Param('eventId') eventId: string,
    @Body() body: { markPaid?: boolean },
  ) {
    const storeId = req.resolvedStore?.id || req.params.storeId;
    return this.affiliates.approveCommissionEvent(storeId, eventId, Boolean(body?.markPaid));
  }
}
