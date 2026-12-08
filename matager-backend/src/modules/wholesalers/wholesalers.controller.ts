import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { WholesalerInquiryStatus } from '../../common/enums/domain.enums';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { WholesalersService } from './wholesalers.service';

class TierDto {
  @IsInt() @Min(1) minQty!: number;
  @IsNumber() @Min(0.01) price!: number;
}

class UpsertWholesaleProductDto {
  @IsString() sku!: string;
  @IsString() name!: string;
  @IsOptional() @IsString() nameAr?: string;
  @IsOptional() @IsString() imageUrl?: string;
  @IsString() category!: string;
  @IsNumber() @Min(0) basePrice!: number;
  @IsNumber() @Min(0) msrp!: number;
  @IsInt() @Min(1) moq!: number;
  @IsOptional() @IsIn(['piece', 'pack', 'carton']) unit?: string;
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TierDto)
  tiers?: TierDto[];
  @IsInt() @Min(0) stock!: number;
  @IsOptional() @IsIn(['active', 'paused']) status?: string;
}

class CreateInquiryDto {
  @IsString() storeId!: string;
  @IsString() wholesalerId!: string;
  @IsOptional() @IsString() productId?: string;
  @IsString() sku!: string;
  @IsInt() @Min(1) qty!: number;
  @IsOptional() @IsString() note?: string;
}

class UpdateInquiryStatusDto {
  @IsIn(['NEW', 'QUOTED', 'ACCEPTED', 'DECLINED'])
  status!: WholesalerInquiryStatus;
}

class UpdateWholesalerProfileDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() nameAr?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() descriptionAr?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() whatsapp?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsNumber() @Min(0) minOrderValue?: number;
  @IsOptional() @IsString() paymentTerms?: string;
}

@ApiTags('Wholesalers (B2B)')
@ApiBearerAuth()
@Controller('wholesalers')
export class WholesalersController {
  constructor(private readonly service: WholesalersService) {}

  @Get()
  @ApiOperation({ summary: 'List wholesalers (category-gated + allow-list filtered when storeId is passed)' })
  list(@Query('storeId') storeId?: string) {
    return this.service.listWholesalers(storeId);
  }

  @Get(':wholesalerId')
  @ApiOperation({ summary: 'Get wholesaler profile and wholesale catalog' })
  getOne(@Param('wholesalerId') wholesalerId: string) {
    return this.service.getById(wholesalerId);
  }

  @Patch(':wholesalerId')
  @ApiOperation({ summary: 'Update wholesaler business profile (owner or Super Admin)' })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
    @Body() dto: UpdateWholesalerProfileDto,
  ) {
    return this.service.updateProfile(user, wholesalerId, dto as Record<string, unknown>);
  }

  @Post(':wholesalerId/products')
  @ApiOperation({ summary: 'Add or update a wholesale product with validated volume tier pricing' })
  upsertProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
    @Body() dto: UpsertWholesaleProductDto,
  ) {
    return this.service.upsertProduct(user, wholesalerId, dto);
  }

  @Delete(':wholesalerId/products/:productId')
  @ApiOperation({ summary: 'Delete a wholesale product (owner or Super Admin)' })
  deleteProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
    @Param('productId') productId: string,
  ) {
    return this.service.deleteProduct(user, wholesalerId, productId);
  }

  @Post('inquiries')
  @ApiOperation({ summary: 'Submit a B2B quote inquiry with server-computed tier pricing (store ownership verified)' })
  createInquiry(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateInquiryDto) {
    return this.service.createInquiry(user, dto);
  }

  @UseGuards(StoreAccessGuard)
  @Get('inquiries/store/:storeId')
  @ApiOperation({ summary: 'List B2B quote inquiries sent by a store' })
  listStoreInquiries(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.service.listStoreInquiries(req.resolvedStore.id);
  }

  @Get(':wholesalerId/inquiries')
  @ApiOperation({ summary: 'List quote inquiries for a wholesaler' })
  listInquiries(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wholesalerId') wholesalerId: string,
  ) {
    return this.service.listInquiries(user, wholesalerId);
  }

  @Patch('inquiries/:inquiryId/status')
  @ApiOperation({ summary: 'Update quote inquiry status' })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('inquiryId') inquiryId: string,
    @Body() dto: UpdateInquiryStatusDto,
  ) {
    return this.service.updateInquiryStatus(user, inquiryId, dto.status);
  }
}
