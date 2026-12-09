import { Module } from '@nestjs/common';
import { FeatureConfigModule } from '../feature-config/feature-config.module';
import { StoresController } from './stores.controller';
import { StoresService } from './stores.service';

@Module({
  imports: [FeatureConfigModule],
  controllers: [StoresController],
  providers: [StoresService],
  exports: [StoresService],
})
export class StoresModule {}
