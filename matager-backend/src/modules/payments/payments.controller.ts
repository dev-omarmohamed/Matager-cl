import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { AuthenticatedUser, CurrentUser, Public, Roles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { PaymentsService } from './payments.service';

class InitiatePaymentDto {
  @IsString() orderId!: string;
  @IsOptional() @IsIn(['KASHIER', 'CASH']) provider?: 'KASHIER' | 'CASH';
  @IsOptional() @IsString() redirectUrl?: string;
  @IsOptional() @IsIn(['en', 'ar']) display?: 'en' | 'ar';
}

class SubmitManualTransferDto {
  @IsString() orderId!: string;
  @IsString() reference!: string;
  @IsOptional() @IsString() proofUrl?: string;
  @IsOptional() @IsString() note?: string;
}

@ApiTags('Payments (Kashier Gateway)')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Public()
  @Post('initiate')
  @ApiOperation({ summary: 'Initiate server-validated Kashier or Cash payment session with Idempotency-Key' })
  initiate(
    @Body() dto: InitiatePaymentDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.paymentsService.initiatePayment({
      orderId: dto.orderId,
      provider: dto.provider || 'KASHIER',
      idempotencyKey,
      redirectUrl: dto.redirectUrl,
      display: dto.display,
    });
  }

  @Public()
  @Post('manual-transfer')
  @ApiOperation({ summary: 'Submit InstaPay or Bank Transfer reference for merchant verification (never auto-marks paid)' })
  manualTransfer(@Body() dto: SubmitManualTransferDto) {
    return this.paymentsService.submitManualTransfer(dto);
  }

  @Public()
  @Post('webhooks/kashier')
  @ApiOperation({ summary: 'Kashier server-to-server webhook receiver with x-kashier-signature verification' })
  kashierWebhook(
    @Body() payload: Record<string, any>,
    @Headers('x-kashier-signature') signature?: string,
  ) {
    return this.paymentsService.handleKashierWebhook(payload, signature);
  }

  @Public()
  @Get('callbacks/kashier')
  @ApiOperation({ summary: 'Verify Kashier browser redirect callback signature and return server-verified status' })
  kashierCallback(@Query() query: Record<string, string>) {
    return this.paymentsService.verifyKashierCallback(query);
  }

  @ApiBearerAuth()
  @Get(':paymentId')
  @ApiOperation({ summary: 'Get server-verified payment status (store ownership verified)' })
  getOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('paymentId') paymentId: string,
  ) {
    return this.paymentsService.getPaymentForUser(user, paymentId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @Get('store/:storeId')
  @ApiOperation({ summary: 'Get store payment and payout ledger' })
  getLedger(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.paymentsService.getStoreLedger(req.resolvedStore.id);
  }

  @ApiBearerAuth()
  @Roles(UserRole.SUPER_ADMIN, UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.FINANCE)
  @Post(':paymentId/refund')
  @ApiOperation({ summary: 'Refund a captured payment (role & store ownership verified)' })
  refund(
    @CurrentUser() user: AuthenticatedUser,
    @Param('paymentId') paymentId: string,
  ) {
    return this.paymentsService.refundPayment(user, paymentId);
  }
}
