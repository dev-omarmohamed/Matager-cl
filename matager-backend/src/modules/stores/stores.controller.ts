import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString, MinLength } from 'class-validator';
import { Public, StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { StoresService } from './stores.service';

class UpdateStoreDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() legalName?: string;
  @IsOptional() @IsString() tagline?: string;
  @IsOptional() @IsString() taglineAr?: string;
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() logoUrl?: string;
  @IsOptional() @IsString() bannerUrl?: string;
  @IsOptional() @IsObject() storefrontConfig?: Record<string, unknown>;
}

class CreateBranchDto {
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() phone?: string;
}

@ApiTags('Stores')
@Controller('stores')
export class StoresController {
  constructor(private readonly storesService: StoresService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'List public active storefronts' })
  listPublic() {
    return this.storesService.listPublicStores();
  }

  @Public()
  @Get('public/:storeKey')
  @ApiOperation({ summary: 'Get public storefront profile and active catalog' })
  getPublicStorefront(@Param('storeKey') storeKey: string) {
    return this.storesService.getPublicStorefront(storeKey);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @Get(':storeId')
  @ApiOperation({ summary: 'Get authenticated store dashboard overview & KPIs' })
  getOverview(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.storesService.getStoreOverview(req.resolvedStore.id);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Patch(':storeId')
  @ApiOperation({ summary: 'Update store profile and storefront configuration' })
  updateStore(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: UpdateStoreDto,
  ) {
    return this.storesService.updateStore(req.resolvedStore.id, dto as Record<string, unknown>);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @Get(':storeId/branches')
  @ApiOperation({ summary: 'List store branches and attached POS terminals' })
  listBranches(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.storesService.listBranches(req.resolvedStore.id);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post(':storeId/branches')
  @ApiOperation({ summary: 'Create a new store branch' })
  createBranch(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: CreateBranchDto,
  ) {
    return this.storesService.createBranch(req.resolvedStore.id, dto);
  }
}
