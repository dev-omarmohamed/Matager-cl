import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class CreatePosTerminalDto {
  @ApiProperty() @IsString() @MinLength(2) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() branchName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() staffName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\d{4,8}$/) pin?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedCashierIds?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedPaymentMethods?: string[];
  @ApiPropertyOptional() @IsOptional() receiptConfig?: Record<string, unknown>;
  @ApiPropertyOptional() @IsOptional() hardwareConfig?: Record<string, unknown>;
}

export class UpdatePosTerminalDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() branchName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() staffName?: string;
  @ApiPropertyOptional({ enum: ['ACTIVE', 'OFFLINE', 'SUSPENDED'] })
  @IsOptional()
  @IsIn(['ACTIVE', 'OFFLINE', 'SUSPENDED'])
  status?: 'ACTIVE' | 'OFFLINE' | 'SUSPENDED';
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^\d{4,8}$/) pin?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedCashierIds?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedPaymentMethods?: string[];
  @ApiPropertyOptional() @IsOptional() receiptConfig?: Record<string, unknown>;
  @ApiPropertyOptional() @IsOptional() hardwareConfig?: Record<string, unknown>;
}

export class VerifyTerminalPinDto {
  @ApiProperty() @IsString() @Matches(/^\d{4,8}$/) pin!: string;
}
