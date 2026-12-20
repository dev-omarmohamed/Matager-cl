import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { MarketingSegmentsService } from './services/marketing-segments.service';
import { MarketingCampaignsService } from './services/marketing-campaigns.service';
import { MarketingAutomationService } from './services/marketing-automation.service';
import { MarketingAffiliatesService } from './services/marketing-affiliates.service';
import { MarketingAnalyticsService } from './services/marketing-analytics.service';
import { MarketingController } from './marketing.controller';

@Module({
  imports: [MailModule],
  controllers: [MarketingController],
  providers: [
    MarketingSegmentsService,
    MarketingCampaignsService,
    MarketingAutomationService,
    MarketingAffiliatesService,
    MarketingAnalyticsService,
  ],
  exports: [
    MarketingSegmentsService,
    MarketingCampaignsService,
    MarketingAutomationService,
    MarketingAffiliatesService,
    MarketingAnalyticsService,
  ],
})
export class MarketingModule {}
