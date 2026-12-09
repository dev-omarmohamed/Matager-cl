import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../common/decorators/auth.decorators';
import { StorefrontResolverService } from '../services/storefront-resolver.service';
import { StorefrontCatalogService } from '../services/storefront-catalog.service';
import { StorefrontCustomerService } from '../services/storefront-customer.service';
import { StorefrontEngagementService } from '../services/storefront-engagement.service';
import { sanitizePublicStore } from '../utils/storefront-sanitizer.util';
import {
  BackInStockSubscribeDto,
  CancelCustomerOrderDto,
  CreateProductQuestionDto,
  CreateProductReviewDto,
  CreateReturnRequestDto,
  NewsletterSubscribeDto,
  StorefrontCatalogQueryDto,
  StorefrontCheckoutQuoteDto,
  TrackStorefrontEventDto,
} from '../dto/storefront.dto';

@ApiTags('Storefront Public')
@Controller('storefront/:storeKey')
export class StorefrontPublicController {
  constructor(
    private readonly resolver: StorefrontResolverService,
    private readonly catalog: StorefrontCatalogService,
    private readonly customer: StorefrontCustomerService,
    private readonly engagement: StorefrontEngagementService,
  ) {}

  @Public()
  @Get('resolve')
  @ApiOperation({ summary: 'Resolve public storefront tenant metadata by ID, slug, subdomain, or custom domain' })
  async resolve(@Param('storeKey') storeKey: string) {
    const { store, features } = await this.resolver.resolvePublicStore(storeKey, {
      requireStorefrontEnabled: false,
    });
    return sanitizePublicStore(store, { storefrontFeatures: features });
  }

  @Public()
  @Throttle({ default: { limit: 90, ttl: 60000 } })
  @Get('products')
  @ApiOperation({ summary: 'Paginated, filtered, Arabic-normalized public store catalog' })
  listProducts(@Param('storeKey') storeKey: string, @Query() query: StorefrontCatalogQueryDto) {
    return this.catalog.listProducts(storeKey, query);
  }

  @Public()
  @Throttle({ default: { limit: 90, ttl: 60000 } })
  @Get('products/:productIdOrSlug')
  @ApiOperation({ summary: 'Single sanitized product detail with variants, reviews, Q&A, and related products' })
  getProduct(
    @Param('storeKey') storeKey: string,
    @Param('productIdOrSlug') productIdOrSlug: string,
  ) {
    return this.catalog.getProductDetail(storeKey, productIdOrSlug);
  }

  @Public()
  @Throttle({ default: { limit: 90, ttl: 60000 } })
  @Get('categories')
  @ApiOperation({ summary: 'List store categories with product counts and representative images' })
  listCategories(@Param('storeKey') storeKey: string) {
    return this.catalog.listCategories(storeKey);
  }

  @Public()
  @Throttle({ default: { limit: 90, ttl: 60000 } })
  @Get('search/suggest')
  @ApiOperation({ summary: 'Fast bilingual search autocomplete for products and categories' })
  searchSuggest(@Param('storeKey') storeKey: string, @Query('q') q = '') {
    return this.catalog.searchSuggest(storeKey, q);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post('checkout/quote')
  @ApiOperation({ summary: 'Server-authoritative checkout pricing, shipping fee, COD fee, promo & VAT quote' })
  quoteCheckout(
    @Param('storeKey') storeKey: string,
    @Body() dto: StorefrontCheckoutQuoteDto,
  ) {
    return this.catalog.calculateCheckoutQuote(storeKey, dto);
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post('orders/:orderNumber/cancel')
  @ApiOperation({ summary: 'Customer/guest order cancellation (requires auth owner or guestAccessToken/phone)' })
  cancelOrder(
    @Param('storeKey') storeKey: string,
    @Param('orderNumber') orderNumber: string,
    @Body() dto: CancelCustomerOrderDto,
    @Req() req?: { user?: { id?: string; email?: string } },
  ) {
    return this.customer.cancelOrder(storeKey, orderNumber, dto, req?.user);
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post('orders/:orderNumber/returns')
  @ApiOperation({ summary: 'Submit a customer return request for a delivered order' })
  createReturnRequest(
    @Param('storeKey') storeKey: string,
    @Param('orderNumber') orderNumber: string,
    @Body() dto: CreateReturnRequestDto,
    @Req() req?: { user?: { id?: string; email?: string } },
  ) {
    return this.customer.createReturnRequest(storeKey, orderNumber, dto, req?.user);
  }

  @Public()
  @Get('products/:productId/reviews')
  @ApiOperation({ summary: 'List approved reviews and genuine rating summary for a product' })
  listReviews(@Param('storeKey') storeKey: string, @Param('productId') productId: string) {
    return this.engagement.listProductReviews(storeKey, productId);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('products/:productId/reviews')
  @ApiOperation({ summary: 'Submit a product review (automatically verifies purchase against store orders)' })
  createReview(
    @Param('storeKey') storeKey: string,
    @Param('productId') productId: string,
    @Body() dto: CreateProductReviewDto,
    @Req() req?: { user?: { id?: string; email?: string; name?: string } },
  ) {
    return this.engagement.createProductReview(storeKey, productId, dto, req?.user);
  }

  @Public()
  @Get('products/:productId/questions')
  @ApiOperation({ summary: 'List public Q&A for a product' })
  listQuestions(@Param('storeKey') storeKey: string, @Param('productId') productId: string) {
    return this.engagement.listProductQuestions(storeKey, productId);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('products/:productId/questions')
  @ApiOperation({ summary: 'Ask a product question' })
  createQuestion(
    @Param('storeKey') storeKey: string,
    @Param('productId') productId: string,
    @Body() dto: CreateProductQuestionDto,
    @Req() req?: { user?: { id?: string; name?: string } },
  ) {
    return this.engagement.createProductQuestion(storeKey, productId, dto, req?.user);
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post('newsletter')
  @ApiOperation({ summary: 'Opt-in to store newsletter' })
  subscribeNewsletter(
    @Param('storeKey') storeKey: string,
    @Body() dto: NewsletterSubscribeDto,
  ) {
    return this.engagement.subscribeNewsletter(storeKey, dto);
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post('back-in-stock')
  @ApiOperation({ summary: 'Request back-in-stock notification for an unavailable product' })
  subscribeBackInStock(
    @Param('storeKey') storeKey: string,
    @Body() dto: BackInStockSubscribeDto,
  ) {
    return this.engagement.subscribeBackInStock(storeKey, dto);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post('events')
  @ApiOperation({ summary: 'Record tenant-scoped storefront analytics event' })
  trackEvent(@Param('storeKey') storeKey: string, @Body() dto: TrackStorefrontEventDto) {
    return this.engagement.trackEvent(storeKey, dto);
  }
}
