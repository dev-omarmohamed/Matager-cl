import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class StorefrontCatalogQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() q?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() brand?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minPrice?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxPrice?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() inStock?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() onSale?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() color?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() size?: string;
  @ApiPropertyOptional({
    enum: ['featured', 'newest', 'price_asc', 'price_desc', 'discount', 'highest_rated', 'best_selling'],
  })
  @IsOptional()
  @IsIn(['featured', 'newest', 'price_asc', 'price_desc', 'discount', 'highest_rated', 'best_selling'])
  sortBy?: 'featured' | 'newest' | 'price_asc' | 'price_desc' | 'discount' | 'highest_rated' | 'best_selling';
}

export class CheckoutQuoteItemDto {
  @ApiProperty() @IsString() productId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() variantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() size?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() color?: string;
  @ApiProperty() @IsInt() @Min(1) quantity!: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) clientUnitPrice?: number;
}

export class StorefrontCheckoutQuoteDto {
  @ApiProperty({ type: [CheckoutQuoteItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CheckoutQuoteItemDto)
  items!: CheckoutQuoteItemDto[];

  @ApiPropertyOptional() @IsOptional() @IsString() promoCode?: string;
  @ApiPropertyOptional({ enum: ['DELIVERY', 'PICKUP'] })
  @IsOptional()
  @IsIn(['DELIVERY', 'PICKUP'])
  deliveryMethod?: 'DELIVERY' | 'PICKUP';
  @ApiPropertyOptional() @IsOptional() @IsString() deliveryZoneId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() governorate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() shippingAddress?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() paymentMethod?: string;
}

export class UpdateCustomerProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(7) @MaxLength(25) phone?: string;
  @ApiPropertyOptional({ enum: ['en', 'ar'] }) @IsOptional() @IsIn(['en', 'ar']) preferredLocale?: 'en' | 'ar';
}

export class CustomerAddressDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) label?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) recipientName!: string;
  @ApiProperty() @IsString() @MinLength(7) @MaxLength(25) phone!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(60) governorate!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(60) city!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) district?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(160) street!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) building?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) floor?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) apartment?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) landmark?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(250) instructions?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDefault?: boolean;
}

export class CartItemInputDto {
  @ApiProperty() @IsString() productId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() variantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() size?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() color?: string;
  @ApiProperty() @IsInt() @Min(1) @Max(99) quantity!: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) unitPriceSnapshot?: number;
}

export class SyncCartDto {
  @ApiProperty({ type: [CartItemInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CartItemInputDto)
  items!: CartItemInputDto[];
}

export class SyncWishlistDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  productIds!: string[];
}

export class CancelCustomerOrderDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(250) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() guestAccessToken?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerPhone?: string;
}

export class ReturnItemInputDto {
  @ApiProperty() @IsString() productId!: string;
  @ApiProperty() @IsString() nameSnapshot!: string;
  @ApiProperty() @IsInt() @Min(1) quantity!: number;
}

export class CreateReturnRequestDto {
  @ApiProperty({ type: [ReturnItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReturnItemInputDto)
  items!: ReturnItemInputDto[];

  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) description?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) images?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() guestAccessToken?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerPhone?: string;
}

export class CreateProductReviewDto {
  @ApiProperty() @IsInt() @Min(1) @Max(5) rating!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) title?: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(1000) body!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) authorName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() orderNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerPhone?: string;
}

export class ModerateReviewDto {
  @ApiPropertyOptional({ enum: ['APPROVED', 'REJECTED', 'PENDING'] })
  @IsOptional()
  @IsIn(['APPROVED', 'REJECTED', 'PENDING'])
  status?: 'APPROVED' | 'REJECTED' | 'PENDING';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(600) merchantReply?: string;
}

export class CreateProductQuestionDto {
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(500) question!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) authorName?: string;
}

export class AnswerProductQuestionDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(1000) answer!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPublic?: boolean;
}

export class UpdateReturnRequestStatusDto {
  @ApiProperty({ enum: ['PENDING', 'APPROVED', 'REJECTED', 'REFUNDED'] })
  @IsIn(['PENDING', 'APPROVED', 'REJECTED', 'REFUNDED'])
  status!: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REFUNDED';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) merchantNote?: string;
}

export class NewsletterSubscribeDto {
  @ApiProperty() @IsEmail() email!: string;
  @ApiPropertyOptional({ enum: ['en', 'ar'] }) @IsOptional() @IsIn(['en', 'ar']) locale?: 'en' | 'ar';
}

export class BackInStockSubscribeDto {
  @ApiProperty() @IsString() productId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() variantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() phone?: string;
}

export class TrackStorefrontEventDto {
  @ApiProperty({
    enum: [
      'store_view',
      'product_view',
      'search',
      'search_click',
      'category_view',
      'add_to_wishlist',
      'add_to_cart',
      'checkout_start',
      'checkout_complete',
    ],
  })
  @IsIn([
    'store_view',
    'product_view',
    'search',
    'search_click',
    'category_view',
    'add_to_wishlist',
    'add_to_cart',
    'checkout_start',
    'checkout_complete',
  ])
  eventType!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() productId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) searchQuery?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) resultCount?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) sessionId?: string;
}
