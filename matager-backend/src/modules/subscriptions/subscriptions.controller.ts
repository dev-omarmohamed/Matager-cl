import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Public } from '../../common/decorators/auth.decorators';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { SubscriptionsService } from './subscriptions.service';

class CalculatePlanDto {
  @IsOptional()
  @IsString()
  planId?: string;

  @IsIn(['monthly', 'yearly'])
  billing!: 'monthly' | 'yearly';

  @IsNumber()
  @Min(0)
  @Max(50)
  posCount!: number;

  @IsOptional()
  @IsIn(['catalog', 'pos_only'])
  mode?: 'catalog' | 'pos_only';
}

@ApiTags('Subscriptions')
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly service: SubscriptionsService) {}

  @Public()
  @Get('plans')
  @ApiOperation({ summary: 'List active subscription plans' })
  listPlans() {
    return this.service.listPlans();
  }

  @Public()
  @Post('calculate')
  @ApiOperation({ summary: 'Authoritative server-side subscription pricing calculator' })
  calculate(@Body() dto: CalculatePlanDto) {
    return this.service.calculatePlanTotal(dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @Get('store/:storeId')
  @ApiOperation({ summary: 'Get store subscription history' })
  getStoreSubscriptions(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.service.getStoreSubscriptions(req.resolvedStore.id);
  }
}
