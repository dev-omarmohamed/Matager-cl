import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PosCartItemDto, POS_PAYMENT_METHODS, PosPaymentMethod } from './pos-checkout.dto';

export const RETURN_DISPOSITIONS = [
  'RESTOCK',
  'DAMAGED',
  'QUARANTINE',
  'RETURN_TO_SUPPLIER',
  'DO_NOT_RESTOCK',
] as const;
export type ReturnDisposition = (typeof RETURN_DISPOSITIONS)[number];

export const RETURN_REASONS = [
  'CUSTOMER_CHANGED_MIND',
  'DAMAGED',
  'DEFECTIVE',
  'WRONG_ITEM',
  'WRONG_SIZE_COLOR',
  'QUALITY_ISSUE',
  'OTHER',
] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];

export class PosReturnItemDto {
  @ApiPropertyOptional() @IsOptional() @IsString() productId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() variantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() skuSnapshot?: string;
  @ApiProperty() @IsNumber() @Min(0.001) quantity!: number;
  @ApiProperty({ enum: RETURN_DISPOSITIONS, default: 'RESTOCK' })
  @IsIn(RETURN_DISPOSITIONS)
  disposition!: ReturnDisposition;
  @ApiProperty({ enum: RETURN_REASONS, default: 'CUSTOMER_CHANGED_MIND' })
  @IsIn(RETURN_REASONS)
  reason!: ReturnReason;
  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
}

export class CreatePosReturnDto {
  @ApiProperty() @IsString() originalTransactionId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() terminalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() shiftId?: string;
  @ApiProperty({ enum: ['CASH', 'ORIGINAL_METHOD', 'STORE_CREDIT', 'BANK_TRANSFER'], default: 'CASH' })
  @IsIn(['CASH', 'ORIGINAL_METHOD', 'STORE_CREDIT', 'BANK_TRANSFER'])
  refundMethod!: 'CASH' | 'ORIGINAL_METHOD' | 'STORE_CREDIT' | 'BANK_TRANSFER';
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() idempotencyKey?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\d{4,8}$/) managerPin?: string;
  @ApiProperty({ type: [PosReturnItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PosReturnItemDto)
  items!: PosReturnItemDto[];
}

export class CreatePosExchangeDto {
  @ApiProperty() @IsString() originalTransactionId!: string;
  @ApiProperty() @IsString() terminalId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() shiftId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiProperty({ type: [PosReturnItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PosReturnItemDto)
  returnItems!: PosReturnItemDto[];
  @ApiProperty({ type: [PosCartItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PosCartItemDto)
  replacementItems!: PosCartItemDto[];
  @ApiPropertyOptional({ enum: POS_PAYMENT_METHODS, default: 'CASH' })
  @IsOptional()
  @IsIn(POS_PAYMENT_METHODS)
  differenceMethod?: PosPaymentMethod;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) amountTendered?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() idempotencyKey?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\d{4,8}$/) managerPin?: string;
}

export class VoidPosTransactionDto {
  @ApiProperty() @IsString() @MinLength(3) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\d{4,8}$/) managerPin?: string;
}
