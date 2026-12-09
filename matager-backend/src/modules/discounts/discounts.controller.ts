import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { Throttle } from '@nestjs/throttler';
import { Public, StoreRoles } from '../../common/decorators/auth.decorators';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { FIRESTORE_COLLECTIONS, UserRole } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { DiscountsService } from './discounts.service';

class CreateDiscountDto {
  @IsString() @MinLength(2) code!: string;
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsIn(['percentage', 'fixed', 'free_shipping']) type?: 'percentage' | 'fixed' | 'free_shipping';
  @IsNumber() @Min(0) value!: number;
  @IsOptional() @IsInt() @Min(1) maxUsage?: number;
  @IsOptional() @IsNumber() @Min(0) minOrderAmount?: number;
  @IsOptional() @IsString() expiresAt?: string;
}

class UpdateDiscountDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsIn(['percentage', 'fixed', 'free_shipping']) type?: 'percentage' | 'fixed' | 'free_shipping';
  @IsOptional() @IsNumber() @Min(0) value?: number;
  @IsOptional() @IsInt() @Min(1) maxUsage?: number;
  @IsOptional() @IsNumber() @Min(0) minOrderAmount?: number;
  @IsOptional() @IsString() expiresAt?: string;
  @IsOptional() @IsIn(['ACTIVE', 'PAUSED', 'EXPIRED']) status?: string;
}

class ValidateDiscountDto {
  @IsString() code!: string;
  @IsNumber() @Min(0) subtotal!: number;
}

@ApiTags('Discounts')
@Controller('stores/:storeId/discounts')
export class DiscountsController {
  constructor(
    private readonly discountsService: DiscountsService,
    private readonly firestore: FirestoreService,
  ) {}

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @Get()
  @ApiOperation({ summary: 'List store promo codes' })
  list(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.discountsService.list(req.resolvedStore.id);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post()
  @ApiOperation({ summary: 'Create a store promo code' })
  create(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: CreateDiscountDto,
  ) {
    return this.discountsService.create(req.resolvedStore.id, dto);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('validate')
  @ApiOperation({ summary: 'Validate a promo code and preview discount amount' })
  async validate(@Param('storeId') storeId: string, @Body() dto: ValidateDiscountDto) {
    const clean = storeId.replace(/^store_/, '').trim();
    const prefixed = storeId.startsWith('store_') ? storeId : `store_${clean}`;
    const store =
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId)) ||
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, clean)) ||
      (await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, prefixed)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'legacyId', clean)) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'subdomain', storeId.toLowerCase())) ||
      (await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.STORES, 'subdomain', clean.toLowerCase()));
    return this.discountsService.validateCode(store?.id || storeId, dto.code, dto.subtotal);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Patch(':discountId')
  @ApiOperation({ summary: 'Update or toggle a store promo code' })
  update(
    @Param('storeId') _storeId: string,
    @Param('discountId') discountId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: UpdateDiscountDto,
  ) {
    return this.discountsService.update(req.resolvedStore.id, discountId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Delete(':discountId')
  @ApiOperation({ summary: 'Delete a store promo code' })
  remove(
    @Param('storeId') _storeId: string,
    @Param('discountId') discountId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.discountsService.remove(req.resolvedStore.id, discountId);
  }
}
