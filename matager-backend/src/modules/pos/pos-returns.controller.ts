import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import {
  CreatePosExchangeDto,
  CreatePosReturnDto,
  VoidPosTransactionDto,
} from './dto/pos-return.dto';
import { PosReturnsService } from './services/pos-returns.service';
import { resolvePosActor } from './utils/pos-permissions.util';

@ApiTags('POS Returns, Exchanges & Voids')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/pos')
export class PosReturnsController {
  constructor(private readonly returnsService: PosReturnsService) {}

  @Get('returns')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.FINANCE)
  @ApiOperation({ summary: 'List POS returns and exchanges' })
  listReturns(@Param('storeId') _storeId: string, @Req() req: any) {
    return this.returnsService.listReturns(req.resolvedStore.id);
  }

  @Post('returns')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Process a full or partial POS return with explicit inventory disposition' })
  createReturn(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Body() dto: CreatePosReturnDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.returnsService.createReturn(
      req.resolvedStore.id,
      dto,
      resolvePosActor(req),
      idempotencyKey,
    );
  }

  @Post('exchanges')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Process a POS product exchange with difference settlement' })
  createExchange(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Body() dto: CreatePosExchangeDto,
  ) {
    return this.returnsService.createExchange(req.resolvedStore.id, dto, resolvePosActor(req));
  }

  @Post('transactions/:transactionId/void')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Void a POS transaction (requires Manager/Owner PIN approval)' })
  voidTransaction(
    @Param('storeId') _storeId: string,
    @Param('transactionId') transactionId: string,
    @Req() req: any,
    @Body() dto: VoidPosTransactionDto,
  ) {
    return this.returnsService.voidTransaction(
      req.resolvedStore.id,
      transactionId,
      dto,
      resolvePosActor(req),
    );
  }
}
