import { Module } from '@nestjs/common';
import { FeatureConfigController } from './feature-config.controller';
import { FeatureConfigService } from './feature-config.service';

@Module({
  controllers: [FeatureConfigController],
  providers: [FeatureConfigService],
  exports: [FeatureConfigService],
})
export class FeatureConfigModule {}
