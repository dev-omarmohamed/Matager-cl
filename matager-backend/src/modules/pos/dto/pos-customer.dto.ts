import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsIn, IsNumber, IsOptional, IsString, Matches, Min, MinLength } from 'class-validator';

export class CreatePosCustomerDto {
  @ApiProperty() @IsString() @MinLength(2) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameAr?: string;
  @ApiProperty() @IsString() @MinLength(7) phone!: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;
  @ApiPropertyOptional({ enum: ['REGULAR', 'SILVER', 'GOLD', 'VIP'], default: 'REGULAR' })
  @IsOptional()
  @IsIn(['REGULAR', 'SILVER', 'GOLD', 'VIP'])
  tier?: 'REGULAR' | 'SILVER' | 'GOLD' | 'VIP';
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() creditEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) creditLimit?: number;
}

export class UpdatePosCustomerDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(7) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;
  @ApiPropertyOptional({ enum: ['REGULAR', 'SILVER', 'GOLD', 'VIP'] })
  @IsOptional()
  @IsIn(['REGULAR', 'SILVER', 'GOLD', 'VIP'])
  tier?: 'REGULAR' | 'SILVER' | 'GOLD' | 'VIP';
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() creditEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) creditLimit?: number;
}

export class RecordCreditRepaymentDto {
  @ApiProperty() @IsNumber() @Min(0.01) amount!: number;
  @ApiProperty({ enum: ['CASH', 'CARD_TERMINAL', 'INSTAPAY', 'BANK_TRANSFER'], default: 'CASH' })
  @IsIn(['CASH', 'CARD_TERMINAL', 'INSTAPAY', 'BANK_TRANSFER'])
  method!: 'CASH' | 'CARD_TERMINAL' | 'INSTAPAY' | 'BANK_TRANSFER';
  @ApiPropertyOptional() @IsOptional() @IsString() shiftId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() terminalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}

export class VerifyManagerApprovalDto {
  @ApiProperty() @IsString() @Matches(/^\d{4,8}$/) managerPin!: string;
  @ApiProperty() @IsString() action!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() reason?: string;
}
