import { Module } from '@nestjs/common';
import { KashierService } from './kashier.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  controllers: [PaymentsController],
  providers: [KashierService, PaymentsService],
  exports: [KashierService, PaymentsService],
})
export class PaymentsModule {}
