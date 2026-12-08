import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Public } from '../../common/decorators/auth.decorators';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { SearchService } from './search.service';

class ProductSearchQueryDto {
  @IsOptional() @IsString() q?: string;
  @IsOptional() @IsString() storeId?: string;
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsString() channel?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minPrice?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxPrice?: number;
  @IsOptional() @IsIn(['price_asc', 'price_desc', 'newest']) sortBy?: 'price_asc' | 'price_desc' | 'newest';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 20;
}

@ApiTags('Search')
@Throttle({ default: { limit: 60, ttl: 60000 } })
@Controller()
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Public()
  @Get('search')
  @ApiOperation({ summary: 'Global backend-controlled search across products and categories' })
  globalSearch(@Query('q') q = '', @Query('storeId') storeId?: string) {
    return this.searchService.globalSearch({ q, storeId });
  }

  @Public()
  @Get('products/search')
  @ApiOperation({ summary: 'Filter, sort, and paginate products via backend Firestore query' })
  searchProducts(@Query() query: ProductSearchQueryDto) {
    return this.searchService.searchProducts(query);
  }

  @Public()
  @Get('categories/search')
  @ApiOperation({ summary: 'Search active product categories' })
  searchCategories(@Query('q') q?: string, @Query('storeId') storeId?: string) {
    return this.searchService.searchCategories(q, storeId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @Get('stores/:storeId/orders/search')
  @ApiOperation({ summary: 'Authenticated store-scoped order search' })
  searchOrders(
    @Req() req: { resolvedStore: { id: string } },
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('channel') channel?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.searchService.searchOrders(req.resolvedStore.id, {
      q,
      status,
      channel,
      page: Number(page) || 1,
      limit: Math.min(50, Number(limit) || 20),
    });
  }
}
