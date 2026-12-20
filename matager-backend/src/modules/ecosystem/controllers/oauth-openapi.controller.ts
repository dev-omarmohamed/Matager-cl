import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedUser, CurrentUser, Public } from '../../../common/decorators/auth.decorators';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { AppPlatformService } from '../services/app-platform.service';
import {
  EcosystemApiPrincipal,
  OAuthScopeGuard,
  RequireOAuthScopes,
} from '../guards/oauth-scope.guard';
import { OAuthAuthorizeDto, OAuthTokenDto } from '../dto/ecosystem.dto';
import { ECOSYSTEM_SCOPES, ECOSYSTEM_WEBHOOK_EVENTS } from '../ecosystem.types';

@ApiTags('OAuth 2.0 & Open API v1')
@Controller()
export class OAuthOpenApiController {
  constructor(
    private readonly appPlatform: AppPlatformService,
    private readonly firestore: FirestoreService,
  ) {}

  // =========================================================================
  // OAuth 2.0 Endpoints
  // =========================================================================

  @ApiBearerAuth()
  @Post('oauth/authorize')
  async authorize(@CurrentUser() user: AuthenticatedUser, @Body() dto: OAuthAuthorizeDto) {
    return this.appPlatform.createAuthorizationCode(user, dto);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('oauth/token')
  async token(@Body() dto: OAuthTokenDto) {
    return this.appPlatform.exchangeOAuthToken(dto);
  }

  @Public()
  @Post('oauth/revoke')
  async revoke(@Body() body: { token: string }) {
    if (!body?.token) throw new BadRequestException('token is required');
    return this.appPlatform.revokeToken(body.token);
  }

  // =========================================================================
  // Interactive Open API Reference Metadata (matches exact implemented routes)
  // =========================================================================

  @Public()
  @Get('open-api/v1/docs')
  getApiReference() {
    return {
      version: '2026-01',
      basePath: '/api/v1/open-api/v1',
      authMethods: [
        { type: 'OAuth 2.0 Authorization Code + PKCE (S256)', header: 'Authorization: Bearer mtg_tok_<token>' },
        { type: 'OAuth 2.0 Client Credentials', header: 'Authorization: Bearer mtg_tok_<token>' },
        { type: 'Scoped API Key', header: 'X-Matager-Api-Key: mtg_live_<key> + X-Matager-Store-Id: <storeId>' },
      ],
      scopes: ECOSYSTEM_SCOPES,
      webhookEvents: ECOSYSTEM_WEBHOOK_EVENTS,
      endpoints: [
        { method: 'GET', path: '/open-api/v1/store', scope: 'storefront:read', summary: 'Read authorized store profile & storefront config' },
        { method: 'GET', path: '/open-api/v1/products', scope: 'products:read', summary: 'List store products (supports limit, search)' },
        { method: 'POST', path: '/open-api/v1/products', scope: 'products:write', summary: 'Create a product in the authorized store' },
        { method: 'PATCH', path: '/open-api/v1/inventory/:productId', scope: 'inventory:write', summary: 'Adjust product stock quantity' },
        { method: 'GET', path: '/open-api/v1/orders', scope: 'orders:read', summary: 'List store orders (supports status, limit)' },
        { method: 'GET', path: '/open-api/v1/customers', scope: 'customers:read', summary: 'List store customers' },
        { method: 'GET', path: '/open-api/v1/discounts', scope: 'marketing:read', summary: 'List store promo codes & discounts' },
      ],
    };
  }

  // =========================================================================
  // Scoped Open API v1 Resources (Tenant-Isolated via OAuthScopeGuard)
  // =========================================================================

  private async logSuccess(req: any, scope: string, statusCode = 200) {
    const principal: EcosystemApiPrincipal | undefined = req.ecosystemPrincipal;
    if (!principal) return;
    void this.appPlatform.recordApiLog({
      appId: principal.appId,
      developerId: principal.developerId,
      storeId: principal.storeId,
      method: req.method,
      path: req.originalUrl || req.url,
      statusCode,
      durationMs: Date.now() - (req.ecosystemStartedAt || Date.now()),
      environment: principal.environment,
      authType: principal.authType,
      scopeUsed: scope,
    });
  }

  @Public()
  @UseGuards(OAuthScopeGuard)
  @RequireOAuthScopes('storefront:read')
  @Get('open-api/v1/store')
  async getStore(@Req() req: any) {
    const p: EcosystemApiPrincipal = req.ecosystemPrincipal;
    const store = await this.firestore.getById<Record<string, any>>(
      FIRESTORE_COLLECTIONS.STORES,
      p.storeId,
    );
    await this.logSuccess(req, 'storefront:read');
    return store
      ? {
          id: store.id,
          name: store.name,
          subdomain: store.subdomain,
          currency: store.currency || 'EGP',
          status: store.status,
          isSandbox: Boolean(store.isSandbox),
          storefrontConfig: store.storefrontConfig || {},
        }
      : null;
  }

  @Public()
  @UseGuards(OAuthScopeGuard)
  @RequireOAuthScopes('products:read')
  @Get('open-api/v1/products')
  async listProducts(@Req() req: any, @Query('limit') limitRaw?: string, @Query('search') search?: string) {
    const p: EcosystemApiPrincipal = req.ecosystemPrincipal;
    const limit = Math.min(100, Math.max(1, Number(limitRaw) || 50));
    const items = await this.firestore.query<Record<string, any>>(FIRESTORE_COLLECTIONS.PRODUCTS, {
      filters: [{ field: 'storeId', op: '==', value: p.storeId }],
      limit: 200,
    });
    let filtered = items.filter((item) => !item.deletedAt);
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (item) =>
          String(item.name || '').toLowerCase().includes(q) ||
          String(item.sku || '').toLowerCase().includes(q),
      );
    }
    await this.logSuccess(req, 'products:read');
    return {
      items: filtered.slice(0, limit),
      total: filtered.length,
    };
  }

  @Public()
  @UseGuards(OAuthScopeGuard)
  @RequireOAuthScopes('products:write')
  @Post('open-api/v1/products')
  async createProduct(
    @Req() req: any,
    @Body()
    body: {
      name: string;
      price: number;
      sku?: string;
      stockQty?: number;
      description?: string;
    },
  ) {
    const p: EcosystemApiPrincipal = req.ecosystemPrincipal;
    if (!body?.name || typeof body.price !== 'number' || body.price < 0) {
      throw new BadRequestException('name and non-negative numeric price are required');
    }
    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.PRODUCTS, {
      storeId: p.storeId,
      name: body.name.trim(),
      price: body.price,
      sku: body.sku?.trim() || `EXT-${Date.now().toString(36).toUpperCase()}`,
      stockQty: typeof body.stockQty === 'number' ? Math.max(0, Math.floor(body.stockQty)) : 0,
      description: body.description?.trim() || '',
      isActive: true,
      createdViaAppId: p.appId,
    });
    await this.logSuccess(req, 'products:write', 201);
    return created;
  }

  @Public()
  @UseGuards(OAuthScopeGuard)
  @RequireOAuthScopes('inventory:write')
  @Patch('open-api/v1/inventory/:productId')
  async updateInventory(
    @Req() req: any,
    @Param('productId') productId: string,
    @Body() body: { stockQty: number },
  ) {
    const p: EcosystemApiPrincipal = req.ecosystemPrincipal;
    if (typeof body?.stockQty !== 'number' || body.stockQty < 0) {
      throw new BadRequestException('stockQty must be a non-negative number');
    }
    const prod = await this.firestore.getById<Record<string, any>>(
      FIRESTORE_COLLECTIONS.PRODUCTS,
      productId,
    );
    if (!prod || prod.storeId !== p.storeId) {
      throw new BadRequestException('Product not found in authorized store');
    }
    await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCTS, productId, {
      stockQty: Math.floor(body.stockQty),
    });
    await this.logSuccess(req, 'inventory:write');
    return { productId, stockQty: Math.floor(body.stockQty) };
  }

  @Public()
  @UseGuards(OAuthScopeGuard)
  @RequireOAuthScopes('orders:read')
  @Get('open-api/v1/orders')
  async listOrders(@Req() req: any, @Query('status') status?: string, @Query('limit') limitRaw?: string) {
    const p: EcosystemApiPrincipal = req.ecosystemPrincipal;
    const limit = Math.min(100, Math.max(1, Number(limitRaw) || 50));
    const orders = await this.firestore.query<Record<string, any>>(
      FIRESTORE_COLLECTIONS.TRANSACTIONS,
      { filters: [{ field: 'storeId', op: '==', value: p.storeId }], limit: 200 },
    );
    const filtered = status ? orders.filter((o) => o.status === status) : orders;
    await this.logSuccess(req, 'orders:read');
    return {
      items: filtered.slice(0, limit),
      total: filtered.length,
    };
  }

  @Public()
  @UseGuards(OAuthScopeGuard)
  @RequireOAuthScopes('customers:read')
  @Get('open-api/v1/customers')
  async listCustomers(@Req() req: any, @Query('limit') limitRaw?: string) {
    const p: EcosystemApiPrincipal = req.ecosystemPrincipal;
    const limit = Math.min(100, Math.max(1, Number(limitRaw) || 50));
    const customers = await this.firestore.query<Record<string, any>>(
      FIRESTORE_COLLECTIONS.POS_CUSTOMERS,
      { filters: [{ field: 'storeId', op: '==', value: p.storeId }], limit: 200 },
    );
    await this.logSuccess(req, 'customers:read');
    return { items: customers.slice(0, limit), total: customers.length };
  }

  @Public()
  @UseGuards(OAuthScopeGuard)
  @RequireOAuthScopes('marketing:read')
  @Get('open-api/v1/discounts')
  async listDiscounts(@Req() req: any) {
    const p: EcosystemApiPrincipal = req.ecosystemPrincipal;
    const promos = await this.firestore.query<Record<string, any>>(
      FIRESTORE_COLLECTIONS.PROMO_CODES,
      { filters: [{ field: 'storeId', op: '==', value: p.storeId }], limit: 100 },
    );
    await this.logSuccess(req, 'marketing:read');
    return { items: promos, total: promos.length };
  }
}
