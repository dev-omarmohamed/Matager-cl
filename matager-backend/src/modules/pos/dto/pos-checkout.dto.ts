import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

export const POS_PAYMENT_METHODS = [
  'CASH',
  'CARD_TERMINAL',
  'KASHIER_CARD',
  'KASHIER_WALLET',
  'WALLET_MANUAL',
  'INSTAPAY',
  'BANK_TRANSFER',
  'STORE_CREDIT',
  'LOYALTY',
  'DEFERRED_CREDIT',
] as const;
export type PosPaymentMethod = (typeof POS_PAYMENT_METHODS)[number];

export class PosCartItemDto {
  @ApiPropertyOptional() @IsOptional() @IsString() productId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() variantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() barcode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() sku?: string;
  @ApiProperty() @IsNumber() @Min(0.001) quantity!: number;
  @ApiPropertyOptional({ default: 'piece' }) @IsOptional() @IsString() unitOfMeasure?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() size?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() color?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) priceOverride?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) discountAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) discountPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
}

export class PosPaymentAllocationDto {
  @ApiProperty({ enum: POS_PAYMENT_METHODS })
  @IsIn(POS_PAYMENT_METHODS)
  method!: PosPaymentMethod;

  @ApiProperty() @IsNumber() @Min(0.01) amount!: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) amountTendered?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() dueDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() redirectUrl?: string;
}

export class PosCartPreviewDto {
  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() terminalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() promoCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) cartDiscountAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) cartDiscountPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) serviceCharge?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) deliveryCharge?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) redeemLoyaltyPoints?: number;
  @ApiProperty({ type: [PosCartItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PosCartItemDto)
  items!: PosCartItemDto[];
}

export class PosCheckoutDto extends PosCartPreviewDto {
  @ApiProperty() @IsString() declare terminalId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() shiftId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerEmail?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() discountReason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\d{4,8}$/) managerPin?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() idempotencyKey?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() offlineClientId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() offlineCreatedAt?: string;
  @ApiPropertyOptional({ default: 'ar' }) @IsOptional() @IsIn(['ar', 'en']) locale?: 'ar' | 'en';
  @ApiProperty({ type: [PosPaymentAllocationDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PosPaymentAllocationDto)
  payments!: PosPaymentAllocationDto[];
}

export class HoldPosCartDto {
  @ApiPropertyOptional() @IsOptional() @IsString() terminalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() label?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() customerPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() promoCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) cartDiscountAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) cartDiscountPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
  @ApiProperty({ type: [PosCartItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PosCartItemDto)
  items!: PosCartItemDto[];
}

export class OfflineSyncBatchDto {
  @ApiProperty() @IsString() terminalId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() shiftId?: string;
  @ApiProperty({ type: [PosCheckoutDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PosCheckoutDto)
  transactions!: PosCheckoutDto[];
}

export class RegisterProductBarcodeDto {
  @ApiProperty() @IsString() barcode!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() variantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() setPrimary?: boolean;
}
