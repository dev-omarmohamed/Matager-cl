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
import { IsOptional, IsString } from 'class-validator';
import { StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { CatalogService } from './catalog.service';
import { CreateProductDto, UpdateProductDto } from './dto/product.dto';

class ListProductsQueryDto extends PaginationQueryDto {
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsString() channel?: string;
}

@ApiTags('Catalog')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/products')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get()
  @ApiOperation({ summary: 'List store products with pagination, category, channel, and search filters' })
  list(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Query() query: ListProductsQueryDto,
  ) {
    return this.catalogService.listProducts(req.resolvedStore.id, {
      page: query.page,
      limit: query.limit,
      search: query.search,
      category: query.category,
      channel: query.channel,
    });
  }

  @Post()
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Create a product in the store catalog' })
  create(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: CreateProductDto,
  ) {
    return this.catalogService.createProduct(req.resolvedStore.id, dto);
  }

  @Patch(':productId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Update a store product' })
  update(
    @Param('storeId') _storeId: string,
    @Param('productId') productId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: UpdateProductDto,
  ) {
    return this.catalogService.updateProduct(req.resolvedStore.id, productId, dto);
  }

  @Post(':productId/import-to-pos')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Enable a storefront-only product on POS Cashier terminals' })
  importToPos(
    @Param('storeId') _storeId: string,
    @Param('productId') productId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.catalogService.importToPos(req.resolvedStore.id, productId);
  }

  @Delete(':productId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Soft-delete a product' })
  remove(
    @Param('storeId') _storeId: string,
    @Param('productId') productId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.catalogService.deleteProduct(req.resolvedStore.id, productId);
  }
}
