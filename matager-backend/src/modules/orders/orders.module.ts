import { Module } from '@nestjs/common';
import { DiscountsModule } from '../discounts/discounts.module';
import { OrdersController, OrdersPublicController } from './orders.controller';
import { OrdersService } from './orders.service';
import { MailModule } from '../mail/mail.module';

@Module({
  imports: [DiscountsModule, MailModule],
  controllers: [OrdersController, OrdersPublicController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}

