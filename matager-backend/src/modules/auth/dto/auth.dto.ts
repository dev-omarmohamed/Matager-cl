import {
  IsArray,
  IsEmail,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'mohamed@peacockstore.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  password!: string;
}

export class RegisterStoreOwnerDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  storeName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ownerName?: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(7)
  phone!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiPropertyOptional({ default: 'clothing' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ enum: ['hybrid', 'online', 'pos'], default: 'hybrid' })
  @IsOptional()
  @IsIn(['hybrid', 'online', 'pos'])
  salesChannel?: 'hybrid' | 'online' | 'pos';

  @ApiPropertyOptional({ default: 'Egypt' })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional({ default: 'Cairo' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ default: 'starter' })
  @IsOptional()
  @IsString()
  selectedPlan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expectedVolume?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  tierPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  posCount?: number;

  @ApiPropertyOptional({ default: 'EGP' })
  @IsOptional()
  @IsString()
  currency?: string;
}

export class RegisterWholesalerDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  businessName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  businessNameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  crNumber?: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  categories!: string[];

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(7)
  phone!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  whatsapp?: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiPropertyOptional({ default: 'Egypt' })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional({ default: 'Cairo' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ default: 3000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderValue?: number;

  @ApiPropertyOptional({ default: 'Net-30' })
  @IsOptional()
  @IsString()
  paymentTerms?: string;
}

export class RegisterCashierDto {
  @ApiProperty()
  @IsString()
  storeId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  password!: string;

  @ApiProperty({ example: '1234' })
  @IsString()
  @Matches(/^\d{4,8}$/, { message: 'PIN must be 4 to 8 digits' })
  pin!: string;

  @ApiPropertyOptional({ enum: ['all', 'dedicated'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'dedicated'])
  posNodeScope?: 'all' | 'dedicated';

  @ApiPropertyOptional({ default: 'ALL' })
  @IsOptional()
  @IsString()
  posNodeId?: string;

  @ApiPropertyOptional({ default: '09:00' })
  @IsOptional()
  @IsString()
  shiftStart?: string;

  @ApiPropertyOptional({ default: '17:00' })
  @IsOptional()
  @IsString()
  shiftEnd?: string;
}

export class VerifyCashierDto {
  @ApiProperty()
  @IsString()
  storeId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  password?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  employeeIdOrEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\d{4,8}$/, { message: 'PIN must be 4 to 8 digits' })
  pin?: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @IsEmail()
  email!: string;
}

export class VerifyResetCodeDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  token!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  token!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  newPassword!: string;
}

export class FirebaseExchangeDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  idToken!: string;
}
