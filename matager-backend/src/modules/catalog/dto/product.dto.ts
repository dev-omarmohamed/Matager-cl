import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateProductDto {
  @ApiProperty() @IsString() @MinLength(1) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() sku?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() barcode?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) barcodes?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() brand?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() baseCategory?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() subCategory?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
  @ApiProperty() @IsNumber() @Min(0) price!: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) originalPrice?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) costPrice?: number;
  @ApiPropertyOptional({ default: 'EGP' }) @IsOptional() @IsString() currency?: string;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsInt() @Min(0) stockQty?: number;
  @ApiPropertyOptional({ enum: ['both', 'pos', 'storefront'], default: 'both' })
  @IsOptional()
  @IsIn(['both', 'pos', 'storefront'])
  sellingChannel?: 'both' | 'pos' | 'storefront';
  @ApiPropertyOptional() @IsOptional() @IsString() primaryImage?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) images?: string[];
  @ApiPropertyOptional() @IsOptional() variants?: unknown;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() bundlesEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() bundles?: unknown;
  @ApiPropertyOptional() @IsOptional() @IsString() promoCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) promoDiscountPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() freeDelivery?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() attachedManual?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hidePrice?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() askForPrice?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDraft?: boolean;
  @ApiPropertyOptional({ default: 'piece' }) @IsOptional() @IsString() unitOfMeasure?: string;
  @ApiPropertyOptional() @IsOptional() unitConversions?: unknown;
  @ApiPropertyOptional() @IsOptional() branchStock?: Record<string, number>;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minSellingPrice?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() taxExempt?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) taxRateOverride?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) lowStockThreshold?: number;
}

export class UpdateProductDto {
  @IsOptional() @IsString() @MinLength(1) name?: string;
  @IsOptional() @IsString() nameAr?: string;
  @IsOptional() @IsString() sku?: string;
  @IsOptional() @IsString() barcode?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) barcodes?: string[];
  @IsOptional() @IsString() brand?: string;
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsString() baseCategory?: string;
  @IsOptional() @IsString() subCategory?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsNumber() @Min(0) price?: number;
  @IsOptional() @IsNumber() @Min(0) originalPrice?: number;
  @IsOptional() @IsNumber() @Min(0) costPrice?: number;
  @IsOptional() @IsInt() @Min(0) stockQty?: number;
  @IsOptional() @IsIn(['both', 'pos', 'storefront']) sellingChannel?: 'both' | 'pos' | 'storefront';
  @IsOptional() @IsString() primaryImage?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) images?: string[];
  @IsOptional() variants?: unknown;
  @IsOptional() @IsBoolean() bundlesEnabled?: boolean;
  @IsOptional() bundles?: unknown;
  @IsOptional() @IsString() promoCode?: string;
  @IsOptional() @IsNumber() @Min(0) promoDiscountPercent?: number;
  @IsOptional() @IsBoolean() freeDelivery?: boolean;
  @IsOptional() @IsBoolean() hidePrice?: boolean;
  @IsOptional() @IsBoolean() askForPrice?: boolean;
  @IsOptional() @IsBoolean() isDraft?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsString() unitOfMeasure?: string;
  @IsOptional() unitConversions?: unknown;
  @IsOptional() branchStock?: Record<string, number>;
  @IsOptional() @IsNumber() @Min(0) minSellingPrice?: number;
  @IsOptional() @IsBoolean() taxExempt?: boolean;
  @IsOptional() @IsNumber() @Min(0) taxRateOverride?: number;
  @IsOptional() @IsInt() @Min(0) lowStockThreshold?: number;
}
