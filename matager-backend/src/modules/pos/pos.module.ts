import { Module } from '@nestjs/common';
import { DiscountsModule } from '../discounts/discounts.module';
import { PaymentsModule } from '../payments/payments.module';
import { PosCheckoutController } from './pos-checkout.controller';
import { PosController } from './pos.controller';
import { PosCustomersController } from './pos-customers.controller';
import { PosReportsController } from './pos-reports.controller';
import { PosReturnsController } from './pos-returns.controller';
import { PosService } from './pos.service';
import { PosApprovalService } from './services/pos-approval.service';
import { PosCheckoutService } from './services/pos-checkout.service';
import { PosCustomerService } from './services/pos-customer.service';
import { PosInventoryService } from './services/pos-inventory.service';
import { PosReportsService } from './services/pos-reports.service';
import { PosReturnsService } from './services/pos-returns.service';
import { PosSettingsService } from './services/pos-settings.service';
import { PosShiftService } from './services/pos-shift.service';
import { PosTerminalService } from './services/pos-terminal.service';

@Module({
  imports: [DiscountsModule, PaymentsModule],
  controllers: [
    PosController,
    PosCheckoutController,
    PosReturnsController,
    PosCustomersController,
    PosReportsController,
  ],
  providers: [
    PosService,
    PosSettingsService,
    PosApprovalService,
    PosInventoryService,
    PosTerminalService,
    PosShiftService,
    PosCheckoutService,
    PosReturnsService,
    PosCustomerService,
    PosReportsService,
  ],
  exports: [
    PosService,
    PosSettingsService,
    PosInventoryService,
    PosTerminalService,
    PosShiftService,
    PosCheckoutService,
    PosReturnsService,
    PosCustomerService,
    PosReportsService,
  ],
})
export class PosModule {}
