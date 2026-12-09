import { Module } from '@nestjs/common';
import { DiscountsModule } from '../discounts/discounts.module';
import { OrdersModule } from '../orders/orders.module';
import { FeatureConfigModule } from '../feature-config/feature-config.module';
import { StorefrontResolverService } from './services/storefront-resolver.service';
import { StorefrontCatalogService } from './services/storefront-catalog.service';
import { StorefrontCustomerService } from './services/storefront-customer.service';
import { StorefrontEngagementService } from './services/storefront-engagement.service';
import { StorefrontPublicController } from './controllers/storefront-public.controller';
import { StorefrontCustomerController } from './controllers/storefront-customer.controller';
import { StorefrontMerchantController } from './controllers/storefront-merchant.controller';

@Module({
  imports: [DiscountsModule, OrdersModule, FeatureConfigModule],
  controllers: [
    StorefrontPublicController,
    StorefrontCustomerController,
    StorefrontMerchantController,
  ],
  providers: [
    StorefrontResolverService,
    StorefrontCatalogService,
    StorefrontCustomerService,
    StorefrontEngagementService,
  ],
  exports: [StorefrontResolverService, StorefrontCatalogService],
})
export class StorefrontModule {}
