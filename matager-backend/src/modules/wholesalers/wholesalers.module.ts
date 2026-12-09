import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { MarketplaceController } from './marketplace.controller';
import { MarketplaceAdminService } from './services/marketplace-admin.service';
import { MarketplaceConfigService } from './services/marketplace-config.service';
import { MarketplaceDiscoveryService } from './services/marketplace-discovery.service';
import { MarketplaceNotificationsService } from './services/marketplace-notifications.service';
import { RfqNegotiationService } from './services/rfq-negotiation.service';
import { SupplierManagementService } from './services/supplier-management.service';
import { WholesaleCommerceService } from './services/wholesale-commerce.service';
import { WholesalersController } from './wholesalers.controller';
import { WholesalersService } from './wholesalers.service';

@Module({
  imports: [PaymentsModule],
  controllers: [WholesalersController, MarketplaceController],
  providers: [
    WholesalersService,
    MarketplaceConfigService,
    MarketplaceNotificationsService,
    MarketplaceDiscoveryService,
    SupplierManagementService,
    RfqNegotiationService,
    WholesaleCommerceService,
    MarketplaceAdminService,
  ],
  exports: [
    WholesalersService,
    MarketplaceConfigService,
    MarketplaceDiscoveryService,
    SupplierManagementService,
    RfqNegotiationService,
    WholesaleCommerceService,
    MarketplaceAdminService,
  ],
})
export class WholesalersModule {}
