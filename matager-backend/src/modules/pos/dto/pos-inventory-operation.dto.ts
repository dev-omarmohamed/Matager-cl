import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class InventoryOperationItemDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  productId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  variantId?: string | null;

  @ApiProperty()
  @IsNumber()
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  expectedQuantity?: number;
}

export class ExecuteInventoryOperationDto {
  @ApiProperty({
    enum: ['ADJUSTMENT', 'DAMAGED', 'QUARANTINE', 'RECEIVING', 'STOCK_COUNT', 'TRANSFER'],
  })
  @IsIn(['ADJUSTMENT', 'DAMAGED', 'QUARANTINE', 'RECEIVING', 'STOCK_COUNT', 'TRANSFER'])
  operation!: 'ADJUSTMENT' | 'DAMAGED' | 'QUARANTINE' | 'RECEIVING' | 'STOCK_COUNT' | 'TRANSFER';

  @ApiProperty({ type: [InventoryOperationItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InventoryOperationItemDto)
  items!: InventoryOperationItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  branchId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  destinationBranchId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  referenceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  reason?: string;
}
