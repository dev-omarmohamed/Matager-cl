import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsObject, IsOptional, IsString } from 'class-validator';

export class UpdateFeatureConfigDto {
  @ApiPropertyOptional({
    description: 'Store-wide feature toggles (featureKey -> boolean)',
    example: { 'storefront.promo_codes': false, 'pos.held_orders': true },
  })
  @IsOptional()
  @IsObject()
  globalFeatures?: Record<string, boolean>;

  @ApiPropertyOptional({
    description: 'Role-based permission matrix (role -> featureKey -> boolean)',
    example: { CASHIER: { 'pos.discounts': false } },
  })
  @IsOptional()
  @IsObject()
  rolePermissions?: Record<string, Record<string, boolean>>;

  @ApiPropertyOptional({
    description:
      'Individual user/employee overrides (memberId -> { displayName?, role?, features: { featureKey: boolean | null } })',
  })
  @IsOptional()
  @IsObject()
  userOverrides?: Record<
    string,
    {
      displayName?: string;
      role?: string;
      features: Record<string, boolean | null>;
    }
  >;
}

export class UpdateRolePermissionsDto {
  @ApiProperty({
    description: 'Feature toggles for the specified role (featureKey -> boolean)',
    example: { 'dashboard.finance': false, 'dashboard.orders': true },
  })
  @IsObject()
  permissions!: Record<string, boolean>;
}

export class UpdateUserOverridesDto {
  @ApiProperty({
    description:
      'Per-feature overrides for this user/employee: true = force allow, false = force deny, null = inherit from role',
    example: { 'dashboard.finance': true, 'pos.discounts': false, 'dashboard.orders': null },
  })
  @IsObject()
  features!: Record<string, boolean | null>;

  @ApiPropertyOptional({ description: 'Optional display name snapshot for audit clarity' })
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiPropertyOptional({ description: 'Optional role snapshot for audit clarity' })
  @IsOptional()
  @IsString()
  role?: string;
}

export class ResetFeatureConfigDto {
  @ApiPropertyOptional({
    enum: ['all', 'global', 'roles', 'users'],
    default: 'all',
  })
  @IsOptional()
  @IsIn(['all', 'global', 'roles', 'users'])
  scope?: 'all' | 'global' | 'roles' | 'users';
}
