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
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString } from 'class-validator';
import { Public, StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { OrdersService } from './orders.service';
import {
  CreatePosOrderDto,
  CreateStorefrontOrderDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';

class ListOrdersQueryDto extends PaginationQueryDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() channel?: string;
}

@ApiTags('Orders')
@Controller('stores/:storeId/orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @Get()
  @ApiOperation({ summary: 'List store orders with pagination, status, channel, and search filters' })
  list(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Query() query: ListOrdersQueryDto,
  ) {
    return this.ordersService.listOrders(req.resolvedStore.id, {
      page: query.page,
      limit: query.limit,
      status: query.status,
      channel: query.channel,
      search: query.search,
    });
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @Get('customers')
  @ApiOperation({ summary: 'List aggregated store customers derived from orders' })
  listCustomers(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.ordersService.listStoreCustomers(req.resolvedStore.id);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @Get(':orderId')
  @ApiOperation({ summary: 'Get order details with items and payments' })
  getOne(
    @Param('storeId') _storeId: string,
    @Param('orderId') orderId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.ordersService.getOrder(req.resolvedStore.id, orderId);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('storefront')
  @ApiOperation({ summary: 'Submit a public storefront order (server-validated pricing, shipping, variants & stock)' })
  createStorefront(
    @Param('storeId') storeId: string,
    @Body() dto: CreateStorefrontOrderDto,
    @Headers('idempotency-key') idempotencyKey?: string,
    @Req() req?: { user?: { id?: string } },
  ) {
    return this.ordersService.createStorefrontOrder(storeId, dto, {
      idempotencyKey: idempotencyKey?.trim() || undefined,
      customerId: req?.user?.id || undefined,
    });
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @Post('pos')
  @ApiOperation({ summary: 'Submit an authenticated POS Cashier order with atomic stock decrement' })
  createPos(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: CreatePosOrderDto,
  ) {
    return this.ordersService.createPosOrder(req.resolvedStore.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @Patch(':orderId/status')
  @ApiOperation({ summary: 'Update order fulfillment status' })
  updateStatus(
    @Param('storeId') _storeId: string,
    @Param('orderId') orderId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(req.resolvedStore.id, orderId, dto.status as any);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Delete(':orderId')
  @ApiOperation({ summary: 'Delete an order record' })
  remove(
    @Param('storeId') _storeId: string,
    @Param('orderId') orderId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.ordersService.deleteOrder(req.resolvedStore.id, orderId);
  }
}

@ApiTags('Orders')
@Controller('orders')
export class OrdersPublicController {
  constructor(private readonly ordersService: OrdersService) {}

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get('track/:orderNumber')
  @ApiOperation({ summary: 'Public sanitized order status & timeline lookup by order number' })
  track(
    @Param('orderNumber') orderNumber: string,
    @Query('phone') phone?: string,
    @Query('token') token?: string,
  ) {
    return this.ordersService.trackPublicOrder(orderNumber, { phone, token });
  }
}
