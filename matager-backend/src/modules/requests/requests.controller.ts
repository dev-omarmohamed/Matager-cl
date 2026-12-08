import { Body, Controller, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Request } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import { RequestsService } from './requests.service';

class StoreOwnerRequestDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsString() @MinLength(7) phone!: string;
  @IsOptional() @IsString() storeName?: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsString() expectedProducts?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsString() locale?: string;
  @IsOptional() @IsString() honeypot?: string;
}

class WholesaleRequestDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsString() @MinLength(7) phone!: string;
  @IsOptional() @IsString() locale?: string;
  @IsOptional() @IsString() source?: string;
  @IsOptional() @IsString() honeypot?: string;
}

@ApiTags('Public Lead Requests')
@Controller('requests')
export class RequestsController {
  constructor(private readonly service: RequestsService) {}

  @Public()
  @Post('storeowners')
  @ApiOperation({ summary: 'Submit enterprise store owner onboarding inquiry (Redis rate-limited)' })
  storeOwner(@Req() req: Request, @Body() dto: StoreOwnerRequestDto) {
    return this.service.submitStoreOwnerRequest(req.ip || '127.0.0.1', dto);
  }

  @Public()
  @Post('wholesalers')
  @ApiOperation({ summary: 'Submit wholesale supply contact inquiry (Redis rate-limited)' })
  wholesaler(@Req() req: Request, @Body() dto: WholesaleRequestDto) {
    return this.service.submitWholesaleRequest(req.ip || '127.0.0.1', dto);
  }
}
