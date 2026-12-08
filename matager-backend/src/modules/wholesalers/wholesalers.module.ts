import { Module } from '@nestjs/common';
import { WholesalersController } from './wholesalers.controller';
import { WholesalersService } from './wholesalers.service';

@Module({
  controllers: [WholesalersController],
  providers: [WholesalersService],
  exports: [WholesalersService],
})
export class WholesalersModule {}
