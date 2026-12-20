import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnv } from './config/env.validation';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseTransformInterceptor } from './common/interceptors/response-transform.interceptor';
import { JwtAuthGuard, RolesGuard } from './common/guards/auth.guards';
import { FirebaseModule } from './infrastructure/firebase/firebase.module';
import { CacheModule } from './modules/cache/cache.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { StoresModule } from './modules/stores/stores.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PosModule } from './modules/pos/pos.module';
import { DiscountsModule } from './modules/discounts/discounts.module';
import { TeamModule } from './modules/team/team.module';
import { WholesalersModule } from './modules/wholesalers/wholesalers.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { StorageModule } from './modules/storage/storage.module';
import { TrackingModule } from './modules/tracking/tracking.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { RequestsModule } from './modules/requests/requests.module';
import { SearchModule } from './modules/search/search.module';
import { AdminModule } from './modules/admin/admin.module';
import { MailModule } from './modules/mail/mail.module';
import { FeatureConfigModule } from './modules/feature-config/feature-config.module';
import { ReportsModule } from './modules/reports/reports.module';
import { StorefrontModule } from './modules/storefront/storefront.module';
import { BarcodeModule } from './modules/barcode/barcode.module';
import { StudioModule } from './modules/studio/studio.module';
import { EcosystemModule } from './modules/ecosystem/ecosystem.module';
import { MarketingModule } from './modules/marketing/marketing.module';

/**
 * Root NestJS Modular Monolith (`AppModule`)
 *
 * Global Execution Order:
 * 1. `ThrottlerGuard` — baseline 120 req/min rate limiting (overridden per route via @Throttle)
 * 2. `JwtAuthGuard` — denies all routes by default unless decorated with `@Public()`
 * 3. `RolesGuard` — enforces global `@Roles(...)` (SUPER_ADMIN bypasses)
 * 4. Route-level `StoreAccessGuard` — resolves store tenant & enforces `@StoreRoles(...)`
 * 5. `ResponseTransformInterceptor` — wraps all responses in `{ success: true, data, meta? }`
 * 6. `GlobalExceptionFilter` — normalizes errors into `{ success: false, error: { code, message } }`
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    FirebaseModule,
    CacheModule,
    HealthModule,
    AuthModule,
    StoresModule,
    CatalogModule,
    OrdersModule,
    PosModule,
    DiscountsModule,
    TeamModule,
    WholesalersModule,
    PaymentsModule,
    StorageModule,
    TrackingModule,
    SubscriptionsModule,
    RequestsModule,
    SearchModule,
    AdminModule,
    MailModule,
    FeatureConfigModule,
    ReportsModule,
    StorefrontModule,
    BarcodeModule,
    StudioModule,
    EcosystemModule,
    MarketingModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseTransformInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}

