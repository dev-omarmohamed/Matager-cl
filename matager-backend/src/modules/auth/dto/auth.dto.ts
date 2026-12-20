import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const AUTH_SURFACES = ['dashboard', 'cashier', 'wholesaler', 'admin', 'storefront'] as const;
export type AuthSurface = (typeof AUTH_SURFACES)[number];

export class RegisterCustomerDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(7)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  storeId?: string;
}

export class LoginDto {
  @ApiProperty({ example: 'mohamed@peacockstore.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6)
  password!: string;

  @ApiPropertyOptional({
    description: 'Persist session cookie for 30 days on this trusted device; when false, issues a browser-session cookie capped at 12 hours',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  rememberDevice?: boolean;

  @ApiPropertyOptional({
    description: 'Optional human-friendly device label (e.g. "Maadi Flagship Counter")',
    maxLength: 64,
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  deviceLabel?: string;

  @ApiPropertyOptional({ enum: AUTH_SURFACES })
  @IsOptional()
  @IsIn(AUTH_SURFACES)
  surface?: AuthSurface;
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

  @ApiPropertyOptional({ default: 'tier_3' })
  @IsOptional()
  @IsString()
  selectedPlan?: string;

  @ApiPropertyOptional({ enum: ['catalog', 'pos_only'], default: 'catalog' })
  @IsOptional()
  @IsIn(['catalog', 'pos_only'])
  pricingMode?: 'catalog' | 'pos_only';

  @ApiPropertyOptional({ enum: ['monthly', 'yearly'], default: 'monthly' })
  @IsOptional()
  @IsIn(['monthly', 'yearly'])
  billingCycle?: 'monthly' | 'yearly';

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

  @ApiPropertyOptional({
    description: 'Remember this POS terminal for 30 days; defaults to false for shared POS safety',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  rememberDevice?: boolean;

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  deviceLabel?: string;
}

export class UpdateSessionDto {
  @ApiPropertyOptional({
    description: 'Custom human-friendly label for this device/terminal',
    maxLength: 64,
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  deviceLabel?: string;

  @ApiPropertyOptional({
    description: 'Promote a temporary session to a 30-day remembered device, or downgrade a remembered device to a temporary session',
  })
  @IsOptional()
  @IsBoolean()
  rememberDevice?: boolean;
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

export class ConfirmEmailVerificationDto {
  @ApiPropertyOptional({ description: 'First-party opaque email verification token' })
  @IsOptional()
  @IsString()
  @MinLength(16)
  token?: string;

  @ApiPropertyOptional({ description: 'Legacy Firebase Auth email verification oobCode' })
  @IsOptional()
  @IsString()
  @MinLength(16)
  oobCode?: string;
}

export class RequestEmailVerificationDto {
  @ApiProperty({ example: 'merchant@example.com' })
  @IsEmail()
  email!: string;
}
