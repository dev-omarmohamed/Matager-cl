import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireAdminPermissions,
} from '../../../common/decorators/auth.decorators';
import { AdminPermission } from '../../../common/enums/domain.enums';
import { AdminPermissionGuard } from '../../../common/guards/admin-permission.guard';
import { EcosystemAdminService } from '../services/ecosystem-admin.service';
import { MonetizationService } from '../services/monetization.service';
import {
  AdminReviewAppDto,
  AdminReviewDeveloperDto,
  AdminReviewPayoutDto,
  AdminUpsertCommissionRuleDto,
} from '../dto/ecosystem.dto';

@ApiTags('Super Admin — Ecosystem Control Center')
@ApiBearerAuth()
@UseGuards(AdminPermissionGuard)
@Controller('admin/ecosystem')
export class EcosystemAdminController {
  constructor(
    private readonly adminService: EcosystemAdminService,
    private readonly monetization: MonetizationService,
  ) {}

  @RequireAdminPermissions(AdminPermission.MARKETPLACE_VIEW)
  @Get('overview')
  async getOverview() {
    return this.adminService.getOverview();
  }

  @RequireAdminPermissions(AdminPermission.MARKETPLACE_VIEW)
  @Get('developers')
  async listDevelopers(@Query('status') status?: string) {
    return this.adminService.listDevelopers(status);
  }

  @RequireAdminPermissions(AdminPermission.MARKETPLACE_MANAGE)
  @Patch('developers/:developerId/review')
  async reviewDeveloper(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('developerId') developerId: string,
    @Body() dto: AdminReviewDeveloperDto,
  ) {
    return this.adminService.reviewDeveloper(admin, developerId, dto);
  }

  @RequireAdminPermissions(AdminPermission.MARKETPLACE_VIEW)
  @Get('apps')
  async listApps(@Query('status') status?: string) {
    return this.adminService.listAllApps(status);
  }

  @RequireAdminPermissions(AdminPermission.MARKETPLACE_MANAGE)
  @Patch('apps/:appId/review')
  async reviewApp(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('appId') appId: string,
    @Body() dto: AdminReviewAppDto,
  ) {
    return this.adminService.reviewApp(admin, appId, dto);
  }

  @RequireAdminPermissions(AdminPermission.MARKETPLACE_MANAGE)
  @Patch('apps/:appId/featured')
  async toggleFeatured(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('appId') appId: string,
    @Body() body: { featured: boolean },
  ) {
    return this.adminService.toggleAppFeatured(admin, appId, Boolean(body?.featured));
  }

  @RequireAdminPermissions(AdminPermission.MARKETPLACE_MANAGE)
  @Patch('reviews/:reviewId/moderate')
  async moderateReview(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('reviewId') reviewId: string,
    @Body() body: { status: 'PUBLISHED' | 'HIDDEN' | 'FLAGGED' },
  ) {
    return this.adminService.moderateReview(admin, reviewId, body.status);
  }

  @RequireAdminPermissions(AdminPermission.COMMISSIONS_VIEW)
  @Get('commission-rules')
  async listCommissionRules() {
    return this.monetization.listCommissionRules();
  }

  @RequireAdminPermissions(AdminPermission.COMMISSIONS_MANAGE)
  @Post('commission-rules')
  async upsertCommissionRule(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: AdminUpsertCommissionRuleDto,
  ) {
    return this.monetization.upsertCommissionRule(admin.id, dto);
  }

  @RequireAdminPermissions(AdminPermission.PAYMENTS_VIEW)
  @Get('payouts')
  async listPayouts() {
    return this.adminService.listPayouts();
  }

  @RequireAdminPermissions(AdminPermission.FINANCE_ADJUST)
  @Patch('payouts/:payoutId/review')
  async reviewPayout(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('payoutId') payoutId: string,
    @Body() dto: AdminReviewPayoutDto,
  ) {
    return this.monetization.reviewPayout(admin.id, payoutId, dto);
  }

  @RequireAdminPermissions(AdminPermission.AUDIT_VIEW)
  @Get('audit-logs')
  async listAuditLogs() {
    return this.adminService.listEcosystemAuditLogs();
  }
}
