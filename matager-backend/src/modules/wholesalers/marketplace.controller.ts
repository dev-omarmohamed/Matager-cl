import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  Roles,
} from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import {
  RfqVisibility,
  SupplierBusinessType,
  SupplierVerificationLevel,
  SupplierVerificationStatus,
  WholesaleDeliveryModel,
  WholesaleDisputeCategory,
  WholesaleDisputeStatus,
  WholesaleOfferStatus,
  WholesaleOfferType,
  WholesaleOrderStatus,
  WholesalePaymentMethod,
  WholesaleProductStatus,
} from './wholesalers.enums';
import {
  MarketplaceConfig,
  PriceTier,
  SupplierVerificationDocument,
  WholesaleOrder,
  WholesaleProduct,
  WholesalerProfile,
} from './wholesalers.types';
import { MarketplaceAdminService } from './services/marketplace-admin.service';
import { MarketplaceConfigService } from './services/marketplace-config.service';
import { MarketplaceDiscoveryService } from './services/marketplace-discovery.service';
import { MarketplaceNotificationsService } from './services/marketplace-notifications.service';
import { RfqNegotiationService } from './services/rfq-negotiation.service';
import { SupplierManagementService } from './services/supplier-management.service';
import { WholesaleCommerceService } from './services/wholesale-commerce.service';

@ApiTags('Wholesale Marketplace (B2B)')
@Controller('marketplace')
export class MarketplaceController {
  constructor(
    private readonly discovery: MarketplaceDiscoveryService,
    private readonly supplierMgmt: SupplierManagementService,
    private readonly rfqService: RfqNegotiationService,
    private readonly commerce: WholesaleCommerceService,
    private readonly adminService: MarketplaceAdminService,
    private readonly configService: MarketplaceConfigService,
    private readonly notifications: MarketplaceNotificationsService,
  ) {}

  // ── PUBLIC DISCOVERY ─────────────────────────────────────────────────────────

  @Public()
  @Get('home')
  @ApiOperation({ summary: 'Get configurable B2B marketplace homepage data' })
  getHome() {
    return this.discovery.getHomepage();
  }

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'Get public marketplace categories, governorates, and policies' })
  async getPublicConfig() {
    const config = await this.configService.getConfig();
    return {
      categories: config.categories.filter((c) => c.active),
      banners: config.banners.filter((b) => b.active),
      enabledPaymentMethods: config.enabledPaymentMethods,
      enabledDeliveryModels: config.enabledDeliveryModels,
      vatEnabled: config.vatEnabled,
      defaultVatRate: config.vatEnabled ? config.defaultVatRate : 0,
      returnWindowDays: config.returnWindowDays,
      governorates: this.configService.getGovernorates(),
    };
  }

  @Public()
  @Get('products')
  @ApiOperation({ summary: 'Search and filter wholesale products with Arabic/English support' })
  searchProducts(
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('subCategory') subCategory?: string,
    @Query('wholesalerId') wholesalerId?: string,
    @Query('verifiedOnly') verifiedOnly?: string,
    @Query('brand') brand?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('maxMoq') maxMoq?: string,
    @Query('inStockOnly') inStockOnly?: string,
    @Query('hasTiers') hasTiers?: string,
    @Query('hasActiveOffer') hasActiveOffer?: string,
    @Query('originCountry') originCountry?: string,
    @Query('governorate') governorate?: string,
    @Query('sort') sort?: 'relevance' | 'price_asc' | 'price_desc' | 'moq_asc' | 'newest' | 'popular',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.discovery.searchProducts({
      q,
      category,
      subCategory,
      wholesalerId,
      verifiedOnly: verifiedOnly === 'true',
      brand,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      maxMoq: maxMoq ? Number(maxMoq) : undefined,
      inStockOnly: inStockOnly === 'true',
      hasTiers: hasTiers === 'true',
      hasActiveOffer: hasActiveOffer === 'true',
      originCountry,
      governorate,
      sort,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 24,
    });
  }

  @Public()
  @Get('products/:productId')
  @ApiOperation({ summary: 'Get wholesale product details, volume tiers, offers, and supplier info' })
  getProductDetail(@Param('productId') productId: string) {
    return this.discovery.getProductDetail(productId);
  }

  @Public()
  @Get('suppliers')
  @ApiOperation({ summary: 'Discover verified suppliers, distributors, and factories' })
  listSuppliers(
    @Query('q') q?: string,
    @Query('businessType') businessType?: SupplierBusinessType,
    @Query('verifiedOnly') verifiedOnly?: string,
    @Query('category') category?: string,
    @Query('governorate') governorate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.discovery.listSuppliers({
      q,
      businessType,
      verifiedOnly: verifiedOnly === 'true',
      category,
      governorate,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Public()
  @Get('suppliers/:supplierId')
  @ApiOperation({ summary: 'Get public supplier profile, trust metrics, catalog, offers, and reviews' })
  getSupplierProfile(@Param('supplierId') supplierId: string) {
    return this.discovery.getSupplierPublicProfile(supplierId);
  }

  // ── BUYER CART & MULTI-SUPPLIER CHECKOUT ─────────────────────────────────────

  @ApiBearerAuth()
  @Get('cart')
  @ApiOperation({ summary: 'Get multi-supplier wholesale cart with live backend pricing validation' })
  getCart(
    @CurrentUser() user: AuthenticatedUser,
    @Query('storeId') storeId: string,
    @Query('governorate') governorate?: string,
    @Query('deliveryModel') deliveryModel?: WholesaleDeliveryModel,
  ) {
    return this.commerce.getEnrichedCart(user, storeId, governorate, deliveryModel);
  }

  @ApiBearerAuth()
  @Post('cart/items')
  @ApiOperation({ summary: 'Add or update a wholesale cart item with MOQ and stock validation' })
  upsertCartItem(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      storeId: string;
      productId: string;
      variantId?: string;
      quantity: number;
      offerId?: string;
    },
  ) {
    return this.commerce.addOrUpdateCartItem(user, body);
  }

  @ApiBearerAuth()
  @Delete('cart/items/:itemKey')
  @ApiOperation({ summary: 'Remove an item from the wholesale cart' })
  removeCartItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('itemKey') itemKey: string,
    @Query('storeId') storeId: string,
  ) {
    return this.commerce.removeCartItem(user, storeId, decodeURIComponent(itemKey));
  }

  @ApiBearerAuth()
  @Post('checkout')
  @ApiOperation({ summary: 'Create supplier-split wholesale orders with idempotency and Kashier/Bank/COD' })
  checkout(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body()
    body: {
      storeId: string;
      paymentMethod: WholesalePaymentMethod;
      deliveryModel: WholesaleDeliveryModel;
      deliveryAddress: WholesaleOrder['deliveryAddress'];
      idempotencyKey?: string;
    },
  ) {
    return this.commerce.checkoutCart(user, {
      ...body,
      idempotencyKey: body.idempotencyKey || idempotencyKey,
    });
  }

  // ── BUYER ORDERS, RECEIVING, REORDER, FAVORITES, REVIEWS, DISPUTES ───────────

  @ApiBearerAuth()
  @Get('orders/buyer/:storeId')
  @ApiOperation({ summary: 'List wholesale orders placed by a buyer store' })
  listBuyerOrders(@CurrentUser() user: AuthenticatedUser, @Param('storeId') storeId: string) {
    return this.commerce.listBuyerOrders(user, storeId);
  }

  @ApiBearerAuth()
  @Get('analytics/buyer/:storeId')
  @ApiOperation({ summary: 'Get buyer purchasing analytics and spending breakdown' })
  getBuyerAnalytics(@CurrentUser() user: AuthenticatedUser, @Param('storeId') storeId: string) {
    return this.commerce.getBuyerPurchasingAnalytics(user, storeId);
  }

  @ApiBearerAuth()
  @Patch('orders/:orderId/status')
  @ApiOperation({ summary: 'Update wholesale order status with state-machine validation' })
  updateOrderStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId') orderId: string,
    @Body()
    body: {
      status: WholesaleOrderStatus;
      note?: string;
      shipment?: {
        carrier?: string;
        trackingNumber?: string;
        driverPhone?: string;
        items?: Array<{ sku: string; quantity: number }>;
      };
    },
  ) {
    return this.commerce.updateOrderStatus(user, orderId, body);
  }

  @ApiBearerAuth()
  @Post('orders/:orderId/payment-proof')
  @ApiOperation({ summary: 'Submit bank transfer payment reference/proof for a wholesale order' })
  submitPaymentProof(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId') orderId: string,
    @Body() body: { reference: string; proofUrl?: string },
  ) {
    return this.commerce.submitBankTransferProof(user, orderId, body);
  }

  @ApiBearerAuth()
  @Post('orders/:orderId/receive-to-inventory')
  @ApiOperation({ summary: 'Receive delivered wholesale order items into Matager store inventory' })
  receiveToInventory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId') orderId: string,
    @Body()
    body: {
      branchId?: string;
      mappings?: Array<{
        sku: string;
        targetStoreProductId?: string;
        retailPrice?: number;
        receivedQty?: number;
      }>;
    },
  ) {
    return this.commerce.receiveOrderIntoStoreInventory(user, orderId, body);
  }

  @ApiBearerAuth()
  @Post('orders/:orderId/reorder')
  @ApiOperation({ summary: 'Revalidate and add items from a past wholesale order to cart' })
  reorder(@CurrentUser() user: AuthenticatedUser, @Param('orderId') orderId: string) {
    return this.commerce.reorderToCart(user, orderId);
  }

  @ApiBearerAuth()
  @Post('favorites/toggle')
  @ApiOperation({ summary: 'Save or unsave a wholesale product or supplier' })
  toggleFavorite(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { storeId: string; targetType: 'PRODUCT' | 'SUPPLIER'; targetId: string },
  ) {
    return this.commerce.toggleFavorite(user, body);
  }

  @ApiBearerAuth()
  @Get('favorites/:storeId')
  @ApiOperation({ summary: 'List saved wholesale products and favorite suppliers' })
  listFavorites(@CurrentUser() user: AuthenticatedUser, @Param('storeId') storeId: string) {
    return this.commerce.listFavorites(user, storeId);
  }

  @ApiBearerAuth()
  @Post('reviews')
  @ApiOperation({ summary: 'Submit a verified buyer review for a delivered/completed wholesale order' })
  submitReview(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      orderId: string;
      productId?: string;
      overallRating: number;
      qualityRating: number;
      accuracyRating: number;
      packagingRating: number;
      deliveryRating: number;
      communicationRating: number;
      comment: string;
    },
  ) {
    return this.commerce.submitReview(user, body);
  }

  @ApiBearerAuth()
  @Post('disputes')
  @ApiOperation({ summary: 'Open a B2B dispute on a wholesale order' })
  openDispute(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      orderId: string;
      category: WholesaleDisputeCategory;
      description: string;
      requestedResolution: string;
      evidenceUrls?: string[];
    },
  ) {
    return this.commerce.openDispute(user, body);
  }

  @ApiBearerAuth()
  @Get('disputes/buyer/:storeId')
  @ApiOperation({ summary: 'List disputes for a buyer store' })
  listBuyerDisputes(@CurrentUser() user: AuthenticatedUser, @Param('storeId') storeId: string) {
    return this.commerce.listBuyerDisputes(user, storeId);
  }

  // ── RFQ, QUOTATIONS & NEGOTIATION ────────────────────────────────────────────

  @ApiBearerAuth()
  @Post('rfqs')
  @ApiOperation({ summary: 'Create and publish a B2B Request for Quotation (RFQ)' })
  createRfq(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      storeId: string;
      title: string;
      category: string;
      items: Array<{
        productId?: string;
        productName: string;
        category?: string;
        specifications?: string;
        quantity: number;
        preferredUnit?: string;
        targetUnitPrice?: number;
      }>;
      deliveryGovernorate: string;
      deliveryCity?: string;
      requiredDeliveryDate?: string;
      additionalRequirements?: string;
      attachments?: string[];
      visibility?: RfqVisibility;
      invitedSupplierIds?: string[];
      expiresAt?: string;
      publishImmediately?: boolean;
    },
  ) {
    return this.rfqService.createRfq(user, body);
  }

  @ApiBearerAuth()
  @Get('rfqs/buyer/:storeId')
  @ApiOperation({ summary: 'List RFQs and incoming quotations for a buyer store' })
  listBuyerRfqs(@CurrentUser() user: AuthenticatedUser, @Param('storeId') storeId: string) {
    return this.rfqService.listBuyerRfqs(user, storeId);
  }

  @ApiBearerAuth()
  @Get('rfqs/supplier')
  @ApiOperation({ summary: 'List eligible open RFQs for the authenticated supplier' })
  listSupplierRfqs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('wholesalerId') wholesalerId?: string,
    @Query('category') category?: string,
  ) {
    return this.rfqService.listSupplierEligibleRfqs(user, wholesalerId, category);
  }

  @ApiBearerAuth()
  @Post('rfqs/:rfqId/quotations')
  @ApiOperation({ summary: 'Submit or revise a supplier quotation for an RFQ' })
  submitQuotation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('rfqId') rfqId: string,
    @Body()
    body: {
      wholesalerId?: string;
      items: Array<{
        rfqItemId: string;
        productName: string;
        unitPrice: number;
        quantity: number;
        unit?: string;
        unitsPerPack?: number;
        moq?: number;
        inStock?: boolean;
      }>;
      shippingFee: number;
      leadTimeDays: number;
      deliveryModel?: WholesaleDeliveryModel;
      paymentTerms?: string;
      validUntil?: string;
      notes?: string;
    },
  ) {
    return this.rfqService.submitOrReviseQuotation(user, rfqId, body);
  }

  @ApiBearerAuth()
  @Get('rfqs/:rfqId/compare')
  @ApiOperation({ summary: 'Compare supplier quotations side-by-side normalized by landed cost' })
  compareQuotations(@CurrentUser() user: AuthenticatedUser, @Param('rfqId') rfqId: string) {
    return this.rfqService.compareQuotations(user, rfqId);
  }

  @ApiBearerAuth()
  @Post('quotations/:quotationId/accept')
  @ApiOperation({ summary: 'Accept a supplier quotation and convert it into a wholesale order' })
  acceptQuotation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('quotationId') quotationId: string,
    @Body()
    body: {
      paymentMethod: WholesalePaymentMethod;
      deliveryAddress: WholesaleOrder['deliveryAddress'];
    },
  ) {
    return this.rfqService.acceptQuotationAndConvertToOrder(user, quotationId, body);
  }

  @ApiBearerAuth()
  @Post('quotations/:quotationId/reject')
  @ApiOperation({ summary: 'Reject a supplier quotation' })
  rejectQuotation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('quotationId') quotationId: string,
  ) {
    return this.rfqService.rejectQuotation(user, quotationId);
  }

  @ApiBearerAuth()
  @Post('messages')
  @ApiOperation({ summary: 'Send a contextual B2B negotiation message (RFQ, quotation, or order)' })
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      threadType: 'RFQ' | 'QUOTATION' | 'ORDER' | 'DISPUTE';
      threadId: string;
      buyerStoreId: string;
      wholesalerId: string;
      body: string;
      attachmentUrl?: string;
    },
  ) {
    return this.rfqService.sendMessage(user, body);
  }

  @ApiBearerAuth()
  @Get('messages/:threadId')
  @ApiOperation({ summary: 'List messages for a negotiation thread with participant authorization' })
  listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('threadId') threadId: string,
    @Query('wholesalerId') wholesalerId?: string,
    @Query('buyerStoreId') buyerStoreId?: string,
  ) {
    return this.rfqService.listThreadMessages(user, threadId, wholesalerId, buyerStoreId);
  }

  // ── SUPPLIER WORKSPACE ───────────────────────────────────────────────────────

  @ApiBearerAuth()
  @Get('supplier/:wholesalerId/workspace')
  @ApiOperation({ summary: 'Get authenticated supplier workspace profile and catalog' })
  getSupplierWorkspace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
  ) {
    return this.supplierMgmt.getSupplierWorkspaceProfile(user, wholesalerId);
  }

  @ApiBearerAuth()
  @Patch('supplier/:wholesalerId/profile')
  @ApiOperation({ summary: 'Update supplier business profile, policies, and delivery zones' })
  updateSupplierProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
    @Body() body: Partial<WholesalerProfile>,
  ) {
    return this.supplierMgmt.updateSupplierProfile(user, wholesalerId, body);
  }

  @ApiBearerAuth()
  @Post('supplier/:wholesalerId/verification')
  @ApiOperation({ summary: 'Submit supplier verification documents for admin review' })
  submitVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
    @Body()
    body: {
      crNumber?: string;
      taxNumber?: string;
      businessType?: string;
      contactPerson?: string;
      governorate?: string;
      city?: string;
      address?: string;
      documents: SupplierVerificationDocument[];
      notes?: string;
    },
  ) {
    return this.supplierMgmt.submitVerification(user, wholesalerId, body);
  }

  @ApiBearerAuth()
  @Post('supplier/:wholesalerId/products')
  @ApiOperation({ summary: 'Create or update a full B2B wholesale product with variants & tiers' })
  upsertSupplierProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
    @Body()
    body: Partial<WholesaleProduct> & {
      sku: string;
      name: string;
      category: string;
      basePrice: number;
      moq: number;
      stock: number;
    },
  ) {
    return this.supplierMgmt.upsertCatalogProduct(user, wholesalerId, body);
  }

  @ApiBearerAuth()
  @Post('supplier/:wholesalerId/products/bulk')
  @ApiOperation({ summary: 'Bulk update wholesale product prices, stock, MOQ, or status' })
  bulkUpdateProducts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
    @Body()
    body: {
      updates: Array<{
        productId: string;
        basePrice?: number;
        stock?: number;
        moq?: number;
        status?: WholesaleProductStatus;
      }>;
    },
  ) {
    return this.supplierMgmt.bulkUpdateProducts(user, wholesalerId, body.updates || []);
  }

  @ApiBearerAuth()
  @Get('supplier/:wholesalerId/offers')
  @ApiOperation({ summary: 'List wholesale offers for a supplier' })
  listOffers(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
  ) {
    return this.supplierMgmt.listOffers(user, wholesalerId);
  }

  @ApiBearerAuth()
  @Post('supplier/:wholesalerId/offers')
  @ApiOperation({ summary: 'Create a wholesale commercial offer or promotion' })
  createOffer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
    @Body()
    body: {
      title: string;
      titleAr?: string;
      type: WholesaleOfferType;
      productId: string;
      variantId?: string;
      availableQty?: number;
      moq: number;
      maxOrderQty?: number;
      promoPrice?: number;
      tiers?: PriceTier[];
      targetStoreIds?: string[];
      startsAt: string;
      endsAt: string;
      status?: WholesaleOfferStatus;
      deliveryConditions?: string;
      packagingNotes?: string;
      terms?: string;
    },
  ) {
    return this.supplierMgmt.createOffer(user, wholesalerId, body);
  }

  @ApiBearerAuth()
  @Patch('supplier/:wholesalerId/offers/:offerId/status')
  @ApiOperation({ summary: 'Update wholesale offer status' })
  updateOfferStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
    @Param('offerId') offerId: string,
    @Body() body: { status: WholesaleOfferStatus },
  ) {
    return this.supplierMgmt.updateOfferStatus(user, wholesalerId, offerId, body.status);
  }

  @ApiBearerAuth()
  @Get('supplier/:wholesalerId/orders')
  @ApiOperation({ summary: 'List incoming wholesale orders for a supplier' })
  listSupplierOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
  ) {
    return this.commerce.listSupplierOrders(user, wholesalerId);
  }

  @ApiBearerAuth()
  @Get('supplier/:wholesalerId/analytics')
  @ApiOperation({ summary: 'Get real data-driven KPIs and analytics for a supplier' })
  getSupplierAnalytics(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
  ) {
    return this.supplierMgmt.getSupplierAnalytics(user, wholesalerId);
  }

  // ── NOTIFICATIONS ────────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @Get('notifications')
  @ApiOperation({ summary: 'List marketplace notifications for the current user' })
  listNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    return this.notifications.listForUser(user.id, unreadOnly === 'true');
  }

  @ApiBearerAuth()
  @Patch('notifications/:notificationId/read')
  @ApiOperation({ summary: 'Mark a marketplace notification as read' })
  markNotificationRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('notificationId') notificationId: string,
  ) {
    return this.notifications.markRead(user.id, notificationId);
  }

  @ApiBearerAuth()
  @Post('notifications/read-all')
  @ApiOperation({ summary: 'Mark all marketplace notifications as read' })
  markAllNotificationsRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.markAllRead(user.id);
  }

  // ── SUPER ADMIN GOVERNANCE ───────────────────────────────────────────────────

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MARKETPLACE_ADMIN)
  @Get('admin/overview')
  @ApiOperation({ summary: '[Super Admin] Marketplace-wide KPI overview' })
  adminOverview() {
    return this.adminService.getMarketplaceOverview();
  }

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MARKETPLACE_ADMIN)
  @Get('admin/suppliers')
  @ApiOperation({ summary: '[Super Admin] List all suppliers and verification applications' })
  adminListSuppliers(@Query('verificationStatus') verificationStatus?: SupplierVerificationStatus) {
    return this.adminService.listAllSuppliers(verificationStatus);
  }

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MARKETPLACE_ADMIN)
  @Patch('admin/suppliers/:wholesalerId/review')
  @ApiOperation({ summary: '[Super Admin] Approve, reject, suspend, feature, or set commission for supplier' })
  adminReviewSupplier(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
    @Body()
    body: {
      verificationStatus: SupplierVerificationStatus;
      verificationLevel?: SupplierVerificationLevel;
      featured?: boolean;
      status?: 'active' | 'pending' | 'suspended';
      commissionRateOverride?: number | null;
      notes?: string;
      rejectionReason?: string;
    },
  ) {
    return this.adminService.reviewSupplierVerification(admin, wholesalerId, body);
  }

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MARKETPLACE_ADMIN)
  @Get('admin/products')
  @ApiOperation({ summary: '[Super Admin] List wholesale products for moderation' })
  adminListProducts(@Query('status') status?: WholesaleProductStatus) {
    return this.adminService.listProductsForModeration(status);
  }

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MARKETPLACE_ADMIN)
  @Patch('admin/products/:productId/moderate')
  @ApiOperation({ summary: '[Super Admin] Approve, reject, or pause a wholesale product' })
  adminModerateProduct(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('productId') productId: string,
    @Body() body: { status: WholesaleProductStatus; moderationNotes?: string },
  ) {
    return this.adminService.moderateProduct(admin, productId, body);
  }

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MARKETPLACE_ADMIN)
  @Get('admin/orders')
  @ApiOperation({ summary: '[Super Admin] Monitor all marketplace wholesale orders' })
  adminListOrders() {
    return this.adminService.listAllOrders();
  }

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MARKETPLACE_ADMIN)
  @Get('admin/disputes')
  @ApiOperation({ summary: '[Super Admin] List all B2B disputes' })
  adminListDisputes() {
    return this.adminService.listAllDisputes();
  }

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MARKETPLACE_ADMIN)
  @Patch('admin/disputes/:disputeId/resolve')
  @ApiOperation({ summary: '[Super Admin] Update or resolve a B2B dispute' })
  adminResolveDispute(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('disputeId') disputeId: string,
    @Body() body: { status: WholesaleDisputeStatus; resolutionNotes: string; refundAmount?: number },
  ) {
    return this.adminService.resolveDispute(admin, disputeId, body);
  }

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MARKETPLACE_ADMIN)
  @Get('admin/config')
  @ApiOperation({ summary: '[Super Admin] Get full marketplace configuration' })
  adminGetConfig() {
    return this.configService.getConfig();
  }

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.MARKETPLACE_ADMIN)
  @Patch('admin/config')
  @ApiOperation({ summary: '[Super Admin] Update marketplace categories, commissions, VAT, and policies' })
  adminUpdateConfig(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() body: Partial<MarketplaceConfig>,
  ) {
    return this.configService.updateConfig(body, admin.id);
  }
}
