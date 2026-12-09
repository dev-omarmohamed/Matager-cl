import { Module } from '@nestjs/common';
import { AdminPermissionGuard } from '../../common/guards/admin-permission.guard';
import { MailModule } from '../mail/mail.module';
import { PaymentsModule } from '../payments/payments.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminAuditService } from './services/admin-audit.service';
import { AdminCommerceService } from './services/admin-commerce.service';
import { AdminFinanceService } from './services/admin-finance.service';
import { AdminMerchantsService } from './services/admin-merchants.service';
import { AdminOperationsService } from './services/admin-operations.service';
import { AdminOverviewService } from './services/admin-overview.service';
import { AdminRbacService } from './services/admin-rbac.service';
import { AdminSubscriptionsService } from './services/admin-subscriptions.service';

@Module({
  imports: [PaymentsModule, SubscriptionsModule, MailModule],
  controllers: [AdminController],
  providers: [
    AdminPermissionGuard,
    AdminService,
    AdminAuditService,
    AdminRbacService,
    AdminOverviewService,
    AdminMerchantsService,
    AdminSubscriptionsService,
    AdminFinanceService,
    AdminCommerceService,
    AdminOperationsService,
  ],
  exports: [AdminAuditService, AdminRbacService],
})
export class AdminModule {}
