import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AdminPermission } from '../../common/enums/domain.enums';
import {
  AuthenticatedUser,
  CurrentUser,
  RequireAdminPermissions,
} from '../../common/decorators/auth.decorators';
import { AdminPermissionGuard } from '../../common/guards/admin-permission.guard';
import { AdminAuditService } from './services/admin-audit.service';
import { AdminCommerceService } from './services/admin-commerce.service';
import { AdminFinanceService } from './services/admin-finance.service';
import { AdminMerchantsService } from './services/admin-merchants.service';
import { AdminOperationsService } from './services/admin-operations.service';
import { AdminOverviewService } from './services/admin-overview.service';
import { AdminRbacService } from './services/admin-rbac.service';
import { AdminSubscriptionsService } from './services/admin-subscriptions.service';
import {
  AdminRefundDto,
  CreateAdminRoleDto,
  CreateAdminUserDto,
  CreateCampaignDto,
  CreateCommissionRuleDto,
  CreateFeatureFlagDto,
  CreateFinancialAdjustmentDto,
  CreateIncidentDto,
  CreateMerchantNoteDto,
  CreateSupportTicketDto,
  ModerateProductDto,
  ProvisionStoreDto,
  RecordOrderInterventionDto,
  ReplySupportTicketDto,
  ResolveReconciliationDto,
  ReviewApprovalDto,
  SendAdminNotificationDto,
  StartImpersonationDto,
  UpdateAdminRoleDto,
  UpdateCommissionDto,
  UpdateFeatureFlagDto,
  UpdateIncidentDto,
  UpdateLeadRequestDto,
  UpdatePlatformSettingsDto,
  UpdateStoreProfileDto,
  UpdateStoreStatusDto,
  UpdateSubscriptionDto,
  UpdateSupportTicketDto,
  UpdateUserAccessDto,
  UpsertSubscriptionPlanDto,
} from './dto/admin.dto';

@ApiTags('Super Admin Control Center')
@ApiBearerAuth()
@UseGuards(AdminPermissionGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly overviewService: AdminOverviewService,
    private readonly merchantsService: AdminMerchantsService,
    private readonly rbacService: AdminRbacService,
    private readonly subscriptionsService: AdminSubscriptionsService,
    private readonly financeService: AdminFinanceService,
    private readonly commerceService: AdminCommerceService,
    private readonly operationsService: AdminOperationsService,
    private readonly auditService: AdminAuditService,
  ) {}

  // ── Profile & Global Search ──────────────────────────────────────────────

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated administrator profile & effective permissions' })
  getMyAdminProfile(@CurrentUser() admin: AuthenticatedUser) {
    return this.rbacService.getMyAdminProfile(admin);
  }

  @Get('search')
  @ApiOperation({ summary: 'Permission-aware global administrative search across platform entities' })
  globalSearch(@CurrentUser() admin: AuthenticatedUser, @Query('q') q = '') {
    return this.operationsService.globalSearch(admin, q);
  }

  // ── Executive Dashboard ──────────────────────────────────────────────────

  @Get('overview')
  @RequireAdminPermissions(AdminPermission.OVERVIEW_VIEW)
  @ApiOperation({ summary: 'Executive platform-wide KPIs, charts, and operational alerts' })
  overview(
    @Query('range') range?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('refresh') refresh?: string,
  ) {
    return this.overviewService.getExecutiveOverview({
      range,
      from,
      to,
      refresh: refresh === 'true',
    });
  }

  // ── Merchants, Stores & Domains ──────────────────────────────────────────

  @Get('stores')
  @RequireAdminPermissions(AdminPermission.STORES_VIEW)
  @ApiOperation({ summary: 'List all platform stores/merchants with filtering, sorting & pagination' })
  listStores(
    @Query('status') status?: string,
    @Query('country') country?: string,
    @Query('plan') plan?: string,
    @Query('search') search?: string,
    @Query('sortBy') sortBy?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.merchantsService.listStores({
      status,
      country,
      plan,
      search,
      sortBy,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('stores/:storeId')
  @RequireAdminPermissions(AdminPermission.MERCHANTS_VIEW)
  @ApiOperation({ summary: 'Get comprehensive Merchant 360 profile (stores, users, subscription, payments, orders, health)' })
  getMerchantProfile(@Param('storeId') storeId: string) {
    return this.merchantsService.getMerchantProfile(storeId);
  }

  @Post('stores')
  @RequireAdminPermissions(AdminPermission.STORES_MANAGE)
  @ApiOperation({ summary: 'Provision a new multi-tenant store from Super Admin' })
  provision(@CurrentUser() admin: AuthenticatedUser, @Body() dto: ProvisionStoreDto) {
    return this.merchantsService.provisionStore(admin, dto);
  }

  @Patch('stores/:storeId/status')
  @RequireAdminPermissions(AdminPermission.MERCHANTS_SUSPEND)
  @ApiOperation({ summary: 'Update a tenant store status with suspension controls & audit trail' })
  updateStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: UpdateStoreStatusDto,
  ) {
    return this.merchantsService.updateStoreStatus(admin, storeId, dto);
  }

  @Patch('stores/:storeId/profile')
  @RequireAdminPermissions(AdminPermission.MERCHANTS_MANAGE)
  @ApiOperation({ summary: 'Update permitted store profile, Egyptian business info, and domain settings' })
  updateStoreProfile(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: UpdateStoreProfileDto,
  ) {
    return this.merchantsService.updateStoreProfile(admin, storeId, dto);
  }

  @Patch('stores/:storeId/commission')
  @RequireAdminPermissions(AdminPermission.COMMISSIONS_MANAGE)
  @ApiOperation({ summary: 'Update a tenant store platform commission rate' })
  updateCommission(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: UpdateCommissionDto,
  ) {
    return this.merchantsService.updateStoreCommission(admin, storeId, dto.commissionRate, dto.reason);
  }

  @Delete('stores/:storeId')
  @RequireAdminPermissions(AdminPermission.MERCHANTS_SUSPEND)
  @ApiOperation({ summary: 'Soft-delete a tenant store while preserving historical data' })
  remove(@CurrentUser() admin: AuthenticatedUser, @Param('storeId') storeId: string) {
    return this.merchantsService.deleteStore(admin, storeId);
  }

  @Post('stores/:storeId/notes')
  @RequireAdminPermissions(AdminPermission.MERCHANTS_MANAGE)
  @ApiOperation({ summary: 'Add an internal administrative note or follow-up to a merchant' })
  addMerchantNote(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: CreateMerchantNoteDto,
  ) {
    return this.merchantsService.addMerchantNote(admin, storeId, dto);
  }

  @Get('merchant-success')
  @RequireAdminPermissions(AdminPermission.MERCHANTS_VIEW)
  @ApiOperation({ summary: 'Merchant health scores, onboarding completion, and retention board' })
  getMerchantSuccessBoard() {
    return this.merchantsService.getMerchantSuccessBoard();
  }

  // ── Controlled Support Impersonation ─────────────────────────────────────

  @Post('stores/:storeId/impersonate')
  @RequireAdminPermissions(AdminPermission.IMPERSONATION_USE)
  @ApiOperation({ summary: 'Start a time-limited, reason-logged support impersonation session' })
  startImpersonation(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: StartImpersonationDto,
  ) {
    return this.merchantsService.startImpersonation(admin, storeId, dto);
  }

  @Get('impersonation-sessions')
  @RequireAdminPermissions(AdminPermission.SECURITY_VIEW)
  @ApiOperation({ summary: 'List active and historical administrative impersonation sessions' })
  listImpersonationSessions() {
    return this.merchantsService.listImpersonationSessions();
  }

  @Post('impersonation-sessions/:sessionId/revoke')
  @RequireAdminPermissions(AdminPermission.IMPERSONATION_USE)
  @ApiOperation({ summary: 'Immediately revoke an active impersonation session' })
  revokeImpersonation(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('sessionId') sessionId: string,
  ) {
    return this.merchantsService.revokeImpersonation(admin, sessionId);
  }

  // ── Users, Admin Staff & Custom RBAC Roles ───────────────────────────────

  @Get('roles')
  @RequireAdminPermissions(AdminPermission.ADMINS_MANAGE)
  @ApiOperation({ summary: 'List built-in and custom administrative roles and permission catalog' })
  listRoles() {
    return this.rbacService.listRoles();
  }

  @Post('roles')
  @RequireAdminPermissions(AdminPermission.ADMINS_MANAGE)
  @ApiOperation({ summary: 'Create a custom administrative role' })
  createRole(@CurrentUser() admin: AuthenticatedUser, @Body() dto: CreateAdminRoleDto) {
    return this.rbacService.createRole(admin, dto);
  }

  @Patch('roles/:roleId')
  @RequireAdminPermissions(AdminPermission.ADMINS_MANAGE)
  @ApiOperation({ summary: 'Update a custom administrative role and its permissions' })
  updateRole(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('roleId') roleId: string,
    @Body() dto: UpdateAdminRoleDto,
  ) {
    return this.rbacService.updateRole(admin, roleId, dto);
  }

  @Delete('roles/:roleId')
  @RequireAdminPermissions(AdminPermission.ADMINS_MANAGE)
  @ApiOperation({ summary: 'Soft-delete a custom administrative role' })
  deleteRole(@CurrentUser() admin: AuthenticatedUser, @Param('roleId') roleId: string) {
    return this.rbacService.deleteRole(admin, roleId);
  }

  @Get('users')
  @RequireAdminPermissions(AdminPermission.USERS_VIEW)
  @ApiOperation({ summary: 'List platform users or Matager administrative staff' })
  listUsers(
    @Query('scope') scope?: 'all' | 'admins' | 'merchants',
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.rbacService.listUsers({
      scope,
      role,
      status,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('admin-users')
  @RequireAdminPermissions(AdminPermission.ADMINS_MANAGE)
  @ApiOperation({ summary: 'Create a new Matager platform administrator account' })
  createAdminUser(@CurrentUser() admin: AuthenticatedUser, @Body() dto: CreateAdminUserDto) {
    return this.rbacService.createAdminUser(admin, dto);
  }

  @Patch('users/:userId/access')
  @RequireAdminPermissions(AdminPermission.USERS_MANAGE)
  @ApiOperation({ summary: 'Update user status, role, or administrative permissions' })
  updateUserAccess(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('userId') userId: string,
    @Body() dto: UpdateUserAccessDto,
  ) {
    return this.rbacService.updateUserAccess(admin, userId, dto);
  }

  @Post('users/:userId/revoke-sessions')
  @RequireAdminPermissions(AdminPermission.USERS_MANAGE)
  @ApiOperation({ summary: 'Force-revoke all refresh tokens and Firebase sessions for a user' })
  revokeUserSessions(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('userId') userId: string,
    @Body() body?: { reason?: string },
  ) {
    return this.rbacService.revokeUserSessions(admin, userId, body?.reason);
  }

  // ── Subscriptions & Plans ────────────────────────────────────────────────

  @Get('plans')
  @RequireAdminPermissions(AdminPermission.SUBSCRIPTIONS_VIEW)
  @ApiOperation({ summary: 'List SaaS subscription plans' })
  listPlans() {
    return this.subscriptionsService.listPlans();
  }

  @Post('plans')
  @RequireAdminPermissions(AdminPermission.SUBSCRIPTIONS_MANAGE)
  @ApiOperation({ summary: 'Create or update a SaaS subscription plan' })
  upsertPlan(@CurrentUser() admin: AuthenticatedUser, @Body() dto: UpsertSubscriptionPlanDto) {
    return this.subscriptionsService.upsertPlan(admin, dto);
  }

  @Get('subscriptions')
  @RequireAdminPermissions(AdminPermission.SUBSCRIPTIONS_VIEW)
  @ApiOperation({ summary: 'List all merchant subscriptions with filters and pagination' })
  listSubscriptions(
    @Query('status') status?: string,
    @Query('planCode') planCode?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.subscriptionsService.listSubscriptions({
      status,
      planCode,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Patch('subscriptions/:subscriptionId')
  @RequireAdminPermissions(AdminPermission.SUBSCRIPTIONS_MANAGE)
  @ApiOperation({ summary: 'Change subscription plan, status, billing cycle, or extend trial' })
  updateSubscription(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('subscriptionId') subscriptionId: string,
    @Body() dto: UpdateSubscriptionDto,
  ) {
    return this.subscriptionsService.updateSubscription(admin, subscriptionId, dto);
  }

  @Get('stores/:storeId/entitlements')
  @RequireAdminPermissions(AdminPermission.SUBSCRIPTIONS_VIEW)
  @ApiOperation({ summary: 'Inspect backend-authoritative feature entitlements for a store' })
  getStoreEntitlements(@Param('storeId') storeId: string) {
    return this.subscriptionsService.getStoreEntitlements(storeId);
  }

  // ── Billing, Payments, Kashier, Reconciliation & Commissions ─────────────

  @Get('finance/revenue')
  @RequireAdminPermissions(AdminPermission.COMMISSIONS_VIEW)
  @ApiOperation({ summary: 'Platform revenue vs merchant GMV vs marketplace commissions breakdown' })
  getRevenueBreakdown() {
    return this.financeService.getRevenueBreakdown();
  }

  @Get('finance/payments')
  @RequireAdminPermissions(AdminPermission.PAYMENTS_VIEW)
  @ApiOperation({ summary: 'List all platform & merchant payments with multi-facet filtering' })
  listPayments(
    @Query('storeId') storeId?: string,
    @Query('provider') provider?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('minAmount') minAmount?: string,
    @Query('maxAmount') maxAmount?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.financeService.listPayments({
      storeId,
      provider,
      status,
      search,
      minAmount: minAmount ? Number(minAmount) : undefined,
      maxAmount: maxAmount ? Number(maxAmount) : undefined,
      from,
      to,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('finance/kashier-webhooks')
  @RequireAdminPermissions(AdminPermission.PAYMENTS_VIEW)
  @ApiOperation({ summary: 'Inspect Kashier webhook events and signature/processing status' })
  listKashierWebhooks(@Query('limit') limit?: string) {
    return this.financeService.listKashierWebhooks(limit ? Number(limit) : 100);
  }

  @Get('finance/reconciliation')
  @RequireAdminPermissions(AdminPermission.PAYMENTS_RECONCILE)
  @ApiOperation({ summary: 'Run payment reconciliation check across payments and Kashier webhooks' })
  getReconciliationReport() {
    return this.financeService.getReconciliationReport();
  }

  @Patch('finance/reconciliation/:paymentId')
  @RequireAdminPermissions(AdminPermission.PAYMENTS_RECONCILE)
  @ApiOperation({ summary: 'Record investigation status and resolution notes for a payment discrepancy' })
  resolveReconciliation(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('paymentId') paymentId: string,
    @Body() dto: ResolveReconciliationDto,
  ) {
    return this.financeService.resolveReconciliation(admin, paymentId, dto);
  }

  @Post('finance/payments/:paymentId/refund')
  @RequireAdminPermissions(AdminPermission.PAYMENTS_REFUND)
  @ApiOperation({ summary: 'Initiate an audited refund (routes to dual-control approval above threshold)' })
  initiateRefund(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('paymentId') paymentId: string,
    @Body() dto: AdminRefundDto,
  ) {
    return this.financeService.initiateRefund(admin, paymentId, dto);
  }

  @Get('finance/adjustments')
  @RequireAdminPermissions(AdminPermission.PAYMENTS_VIEW)
  @ApiOperation({ summary: 'List auditable compensating financial adjustments' })
  listAdjustments() {
    return this.financeService.listFinancialAdjustments();
  }

  @Post('finance/adjustments')
  @RequireAdminPermissions(AdminPermission.FINANCE_ADJUST)
  @ApiOperation({ summary: 'Create an auditable compensating financial adjustment' })
  createAdjustment(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: CreateFinancialAdjustmentDto,
  ) {
    return this.financeService.createFinancialAdjustment(admin, dto);
  }

  @Get('finance/commission-rules')
  @RequireAdminPermissions(AdminPermission.COMMISSIONS_VIEW)
  @ApiOperation({ summary: 'List platform and marketplace commission rules' })
  listCommissionRules() {
    return this.financeService.listCommissionRules();
  }

  @Post('finance/commission-rules')
  @RequireAdminPermissions(AdminPermission.COMMISSIONS_MANAGE)
  @ApiOperation({ summary: 'Create a new scoped commission rule with effective dates' })
  createCommissionRule(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: CreateCommissionRuleDto,
  ) {
    return this.financeService.createCommissionRule(admin, dto);
  }

  // ── Commerce, Catalog, Inventory, POS, Storefronts, Orders & Logistics ───

  @Get('commerce/catalog')
  @RequireAdminPermissions(AdminPermission.CATALOG_VIEW)
  @ApiOperation({ summary: 'Centralized product catalog oversight & data-integrity scanner' })
  getCatalog(
    @Query('storeId') storeId?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('integrityOnly') integrityOnly?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.commerceService.getCatalogOverview({
      storeId,
      category,
      status,
      integrityOnly: integrityOnly === 'true',
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Patch('commerce/catalog/:productId/moderate')
  @RequireAdminPermissions(AdminPermission.CATALOG_MODERATE)
  @ApiOperation({ summary: 'Moderate or suspend a product listing with audit trail' })
  moderateProduct(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('productId') productId: string,
    @Body() dto: ModerateProductDto,
  ) {
    return this.commerceService.moderateProduct(admin, productId, dto);
  }

  @Get('commerce/inventory')
  @RequireAdminPermissions(AdminPermission.INVENTORY_VIEW)
  @ApiOperation({ summary: 'Read-only inventory and stock movement monitoring across tenants' })
  getInventory(
    @Query('storeId') storeId?: string,
    @Query('lowStockOnly') lowStockOnly?: string,
  ) {
    return this.commerceService.getInventoryMonitor({
      storeId,
      lowStockOnly: lowStockOnly === 'true',
    });
  }

  @Get('commerce/pos')
  @RequireAdminPermissions(AdminPermission.POS_VIEW)
  @ApiOperation({ summary: 'POS terminals, shifts, cash variance alerts, and POS transaction monitor' })
  getPosMonitor(@Query('storeId') storeId?: string) {
    return this.commerceService.getPosMonitor({ storeId });
  }

  @Get('commerce/storefronts')
  @RequireAdminPermissions(AdminPermission.STOREFRONT_VIEW)
  @ApiOperation({ summary: 'Customer storefronts, custom domains, and health monitor' })
  getStorefrontMonitor() {
    return this.commerceService.getStorefrontMonitor();
  }

  @Get('commerce/orders')
  @RequireAdminPermissions(AdminPermission.ORDERS_VIEW)
  @ApiOperation({ summary: 'Unified orders monitoring across POS, Storefront, and B2B Marketplace' })
  listUnifiedOrders(
    @Query('channel') channel?: string,
    @Query('status') status?: string,
    @Query('storeId') storeId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.commerceService.listUnifiedOrders({
      channel,
      status,
      storeId,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('commerce/orders/:orderId/intervention')
  @RequireAdminPermissions(AdminPermission.ORDERS_MANAGE)
  @ApiOperation({ summary: 'Record an audited administrative order escalation or note' })
  recordOrderIntervention(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('orderId') orderId: string,
    @Body() dto: RecordOrderInterventionDto,
  ) {
    return this.commerceService.recordOrderIntervention(admin, orderId, dto);
  }

  @Get('commerce/shipping')
  @RequireAdminPermissions(AdminPermission.SHIPPING_VIEW)
  @ApiOperation({ summary: 'Shipping oversight and Egyptian logistics carrier integration status' })
  getShippingOverview() {
    return this.commerceService.getShippingOverview();
  }

  @Get('marketing/campaigns')
  @RequireAdminPermissions(AdminPermission.MARKETING_VIEW)
  @ApiOperation({ summary: 'List platform and marketplace promotional campaigns' })
  listCampaigns() {
    return this.commerceService.listCampaigns();
  }

  @Post('marketing/campaigns')
  @RequireAdminPermissions(AdminPermission.MARKETING_MANAGE)
  @ApiOperation({ summary: 'Create a platform or marketplace promotional campaign' })
  createCampaign(@CurrentUser() admin: AuthenticatedUser, @Body() dto: CreateCampaignDto) {
    return this.commerceService.createCampaign(admin, dto);
  }

  @Patch('marketing/campaigns/:campaignId/toggle')
  @RequireAdminPermissions(AdminPermission.MARKETING_MANAGE)
  @ApiOperation({ summary: 'Activate or deactivate a promotional campaign' })
  toggleCampaign(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('campaignId') campaignId: string,
    @Body() body: { isActive: boolean },
  ) {
    return this.commerceService.toggleCampaign(admin, campaignId, Boolean(body?.isActive));
  }

  // ── Lead Requests ────────────────────────────────────────────────────────

  @Get('requests')
  @RequireAdminPermissions(AdminPermission.SUPPORT_VIEW)
  @ApiOperation({ summary: 'List enterprise store-owner and wholesaler lead requests' })
  listRequests(@Query('status') status?: string) {
    return this.commerceService.listLeadRequests(status);
  }

  @Patch('requests/:leadId')
  @RequireAdminPermissions(AdminPermission.SUPPORT_MANAGE)
  @ApiOperation({ summary: 'Update lead request workflow status and notes' })
  updateLeadRequest(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('leadId') leadId: string,
    @Body() dto: UpdateLeadRequestDto,
  ) {
    return this.commerceService.updateLeadRequest(admin, leadId, dto);
  }

  // ── Support Tickets & Notifications ──────────────────────────────────────

  @Get('tickets')
  @RequireAdminPermissions(AdminPermission.SUPPORT_VIEW)
  @ApiOperation({ summary: 'List merchant & marketplace support tickets' })
  listTickets(
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('search') search?: string,
  ) {
    return this.operationsService.listTickets({ status, priority, search });
  }

  @Post('tickets')
  @RequireAdminPermissions(AdminPermission.SUPPORT_MANAGE)
  @ApiOperation({ summary: 'Create a new support ticket' })
  createTicket(@CurrentUser() admin: AuthenticatedUser, @Body() dto: CreateSupportTicketDto) {
    return this.operationsService.createTicket(admin, dto);
  }

  @Patch('tickets/:ticketId')
  @RequireAdminPermissions(AdminPermission.SUPPORT_MANAGE)
  @ApiOperation({ summary: 'Update ticket status, priority, assignment, or resolution' })
  updateTicket(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('ticketId') ticketId: string,
    @Body() dto: UpdateSupportTicketDto,
  ) {
    return this.operationsService.updateTicket(admin, ticketId, dto);
  }

  @Post('tickets/:ticketId/replies')
  @RequireAdminPermissions(AdminPermission.SUPPORT_MANAGE)
  @ApiOperation({ summary: 'Add a merchant-facing reply or private internal note to a ticket' })
  replyToTicket(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('ticketId') ticketId: string,
    @Body() dto: ReplySupportTicketDto,
  ) {
    return this.operationsService.replyToTicket(admin, ticketId, dto);
  }

  @Get('notifications')
  @RequireAdminPermissions(AdminPermission.NOTIFICATIONS_VIEW)
  @ApiOperation({ summary: 'List sent platform announcements and broadcast notifications' })
  listNotifications() {
    return this.operationsService.listNotifications();
  }

  @Post('notifications/send')
  @RequireAdminPermissions(AdminPermission.NOTIFICATIONS_SEND)
  @ApiOperation({ summary: 'Send targeted bilingual EN/AR notification to merchant segments' })
  sendNotification(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: SendAdminNotificationDto,
  ) {
    return this.operationsService.sendNotification(admin, dto);
  }

  // ── Security, Audit Logs & Dual-Control Approvals ────────────────────────

  @Get('security/overview')
  @RequireAdminPermissions(AdminPermission.SECURITY_VIEW)
  @ApiOperation({ summary: 'Security monitoring summary, anomalies, and privileged activity' })
  getSecurityOverview() {
    return this.auditService.getSecurityOverview();
  }

  @Get('audit-logs')
  @RequireAdminPermissions(AdminPermission.AUDIT_VIEW)
  @ApiOperation({ summary: 'Searchable, filterable, paginated immutable Super Admin audit logs' })
  listAuditLogs(
    @Query('actorId') actorId?: string,
    @Query('action') action?: string,
    @Query('entityType') entityType?: string,
    @Query('targetStoreId') targetStoreId?: string,
    @Query('result') result?: string,
    @Query('search') search?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.auditService.queryAuditLogs({
      actorId,
      action,
      entityType,
      targetStoreId,
      result,
      search,
      from,
      to,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('audit-logs/export')
  @RequireAdminPermissions(AdminPermission.AUDIT_EXPORT)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({ summary: 'Export filtered audit logs as CSV' })
  async exportAuditLogs(
    @CurrentUser() admin: AuthenticatedUser,
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('action') action?: string,
    @Query('actorId') actorId?: string,
  ) {
    const csv = await this.auditService.exportAuditLogsCsv(admin, { from, to, action, actorId });
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="matager-audit-logs-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    res.send(csv);
  }

  @Get('approvals')
  @RequireAdminPermissions(AdminPermission.APPROVALS_MANAGE)
  @ApiOperation({ summary: 'List dual-control approval requests for sensitive operations' })
  listApprovals(@Query('status') status?: string) {
    return this.operationsService.listApprovals(status);
  }

  @Post('approvals/:approvalId/review')
  @RequireAdminPermissions(AdminPermission.APPROVALS_MANAGE)
  @ApiOperation({ summary: 'Approve or reject a pending sensitive action' })
  reviewApproval(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('approvalId') approvalId: string,
    @Body() dto: ReviewApprovalDto,
  ) {
    return this.operationsService.reviewApproval(admin, approvalId, dto);
  }

  // ── System Health, Incidents, Feature Flags, Settings & Reports ──────────

  @Get('system/health')
  @RequireAdminPermissions(AdminPermission.HEALTH_VIEW)
  @ApiOperation({ summary: 'Live backend runtime, Firebase, Redis, Kashier, Mail health & incidents' })
  getSystemHealth() {
    return this.operationsService.getSystemHealth();
  }

  @Post('system/incidents')
  @RequireAdminPermissions(AdminPermission.HEALTH_VIEW)
  @ApiOperation({ summary: 'Create an operational incident record' })
  createIncident(@CurrentUser() admin: AuthenticatedUser, @Body() dto: CreateIncidentDto) {
    return this.operationsService.createIncident(admin, dto);
  }

  @Patch('system/incidents/:incidentId')
  @RequireAdminPermissions(AdminPermission.HEALTH_VIEW)
  @ApiOperation({ summary: 'Update operational incident status, assignment, or post-mortem' })
  updateIncident(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('incidentId') incidentId: string,
    @Body() dto: UpdateIncidentDto,
  ) {
    return this.operationsService.updateIncident(admin, incidentId, dto);
  }

  @Get('feature-flags')
  @RequireAdminPermissions(AdminPermission.FLAGS_VIEW)
  @ApiOperation({ summary: 'List platform feature flags' })
  listFeatureFlags() {
    return this.operationsService.listFeatureFlags();
  }

  @Post('feature-flags')
  @RequireAdminPermissions(AdminPermission.FLAGS_MANAGE)
  @ApiOperation({ summary: 'Create a scoped platform feature flag' })
  createFeatureFlag(@CurrentUser() admin: AuthenticatedUser, @Body() dto: CreateFeatureFlagDto) {
    return this.operationsService.createFeatureFlag(admin, dto);
  }

  @Patch('feature-flags/:id')
  @RequireAdminPermissions(AdminPermission.FLAGS_MANAGE)
  @ApiOperation({ summary: 'Toggle or adjust rollout percentage for a feature flag' })
  updateFlag(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateFeatureFlagDto,
  ) {
    return this.operationsService.updateFeatureFlag(admin, id, dto);
  }

  @Get('settings')
  @RequireAdminPermissions(AdminPermission.CONFIG_VIEW)
  @ApiOperation({ summary: 'Get platform-wide configuration settings' })
  getPlatformSettings() {
    return this.operationsService.getPlatformSettings();
  }

  @Patch('settings')
  @RequireAdminPermissions(AdminPermission.CONFIG_MANAGE)
  @ApiOperation({ summary: 'Update platform-wide configuration settings with audit trail' })
  updatePlatformSettings(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: UpdatePlatformSettingsDto,
  ) {
    return this.operationsService.updatePlatformSettings(admin, dto);
  }

  @Get('reports/export/:reportType')
  @RequireAdminPermissions(AdminPermission.REPORTS_EXPORT)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({ summary: 'Export platform report CSV (merchants, payments, orders, subscriptions, tickets)' })
  async exportReport(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('reportType') reportType: 'merchants' | 'payments' | 'orders' | 'subscriptions' | 'tickets',
    @Res() res: Response,
  ) {
    const allowed = new Set(['merchants', 'payments', 'orders', 'subscriptions', 'tickets']);
    const safeType = allowed.has(reportType) ? reportType : 'merchants';
    const { filename, csv } = await this.operationsService.generateReportCsv(admin, safeType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }
}
