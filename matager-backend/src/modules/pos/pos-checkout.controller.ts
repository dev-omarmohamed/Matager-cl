import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import {
  HoldPosCartDto,
  OfflineSyncBatchDto,
  PosCartPreviewDto,
  PosCheckoutDto,
} from './dto/pos-checkout.dto';
import { PosCheckoutService } from './services/pos-checkout.service';
import { resolvePosActor } from './utils/pos-permissions.util';

@ApiTags('POS Checkout, Held Carts & Offline Sync')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/pos')
export class PosCheckoutController {
  constructor(private readonly checkoutService: PosCheckoutService) {}

  @Post('checkout/preview')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Server-authoritative cart pricing, discount, tax, and approval preview' })
  preview(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Body() dto: PosCartPreviewDto,
  ) {
    return this.checkoutService.previewCart(req.resolvedStore.id, dto, resolvePosActor(req));
  }

  @Post('checkout')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Execute idempotent atomic POS checkout with split payments & stock ledger' })
  checkout(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Body() dto: PosCheckoutDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.checkoutService.checkout(
      req.resolvedStore.id,
      dto,
      resolvePosActor(req),
      idempotencyKey,
    );
  }

  @Post('offline-sync')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Synchronize queued offline cash transactions with idempotency & conflict detection' })
  offlineSync(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Body() dto: OfflineSyncBatchDto,
  ) {
    return this.checkoutService.syncOfflineBatch(req.resolvedStore.id, dto, resolvePosActor(req));
  }

  @Get('held-carts')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'List active held/suspended POS carts' })
  listHeldCarts(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Query('terminalId') terminalId?: string,
  ) {
    return this.checkoutService.listHeldCarts(req.resolvedStore.id, terminalId);
  }

  @Post('held-carts')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Hold/suspend an active POS cart' })
  holdCart(@Param('storeId') _storeId: string, @Req() req: any, @Body() dto: HoldPosCartDto) {
    return this.checkoutService.holdCart(req.resolvedStore.id, dto, resolvePosActor(req));
  }

  @Post('held-carts/:heldId/resume')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Resume a held/suspended POS cart' })
  resumeHeldCart(
    @Param('storeId') _storeId: string,
    @Param('heldId') heldId: string,
    @Req() req: any,
  ) {
    return this.checkoutService.resumeHeldCart(req.resolvedStore.id, heldId);
  }

  @Delete('held-carts/:heldId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Discard a held POS cart' })
  discardHeldCart(
    @Param('storeId') _storeId: string,
    @Param('heldId') heldId: string,
    @Req() req: any,
  ) {
    return this.checkoutService.discardHeldCart(req.resolvedStore.id, heldId);
  }

  @Get('transactions/:transactionId/receipt')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.FINANCE)
  @ApiOperation({ summary: 'Get full bilingual POS receipt payload' })
  getReceipt(
    @Param('storeId') _storeId: string,
    @Param('transactionId') transactionId: string,
    @Req() req: any,
  ) {
    return this.checkoutService.getReceipt(req.resolvedStore.id, transactionId, false);
  }

  @Post('transactions/:transactionId/receipt/reprint')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Reprint a POS receipt (increments audit reprint counter)' })
  reprintReceipt(
    @Param('storeId') _storeId: string,
    @Param('transactionId') transactionId: string,
    @Req() req: any,
  ) {
    return this.checkoutService.getReceipt(
      req.resolvedStore.id,
      transactionId,
      true,
      resolvePosActor(req),
    );
  }
}
