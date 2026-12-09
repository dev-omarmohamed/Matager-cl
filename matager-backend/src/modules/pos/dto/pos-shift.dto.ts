import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNumber, IsOptional, IsString, Matches, Min, MinLength } from 'class-validator';

export class OpenPosShiftDto {
  @ApiProperty() @IsString() terminalId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() teamMemberId?: string;
  @ApiProperty() @IsNumber() @Min(0) openingFloat!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() openingNotes?: string;
}

export class ClosePosShiftDto {
  @ApiProperty() @IsNumber() @Min(0) closingFloat!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() closingNotes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\d{4,8}$/) managerPin?: string;
}

export class ReopenPosShiftDto {
  @ApiProperty() @IsString() @MinLength(3) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\d{4,8}$/) managerPin?: string;
}

export const CASH_MOVEMENT_TYPES = [
  'CASH_IN',
  'CASH_OUT',
  'EXPENSE',
  'CASH_DROP',
  'SAFE_TRANSFER',
  'ADJUSTMENT',
] as const;
export type CashMovementType = (typeof CASH_MOVEMENT_TYPES)[number];

export class CreateCashMovementDto {
  @ApiProperty({ enum: CASH_MOVEMENT_TYPES })
  @IsIn(CASH_MOVEMENT_TYPES)
  type!: CashMovementType;

  @ApiProperty() @IsNumber() @Min(0.01) amount!: number;
  @ApiProperty() @IsString() @MinLength(2) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() attachmentUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\d{4,8}$/) managerPin?: string;
}
