import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdatePosSettingsDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() defaultBranchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() defaultTerminalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() defaultCurrency?: string;
  @ApiPropertyOptional({ enum: ['ar', 'en'] }) @IsOptional() @IsIn(['ar', 'en']) defaultLanguage?: 'ar' | 'en';
  @ApiPropertyOptional() @IsOptional() @IsBoolean() taxInclusive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(50) taxRate?: number;
  @ApiPropertyOptional({ enum: ['NONE', 'NEAREST_0_25', 'NEAREST_0_50', 'NEAREST_1_00'] })
  @IsOptional()
  @IsIn(['NONE', 'NEAREST_0_25', 'NEAREST_0_50', 'NEAREST_1_00'])
  cashRounding?: 'NONE' | 'NEAREST_0_25' | 'NEAREST_0_50' | 'NEAREST_1_00';

  // Checkout policies
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireOpenShift?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireCustomer?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowAnonymousSales?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowNegativeStock?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowSuspendedSales?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowSplitPayments?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowCustomerCredit?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowCashierDiscounts?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) maxCashierDiscountPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowPriceOverride?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireApprovalForPriceOverride?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireApprovalForReturns?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) returnApprovalThreshold?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowNoReceiptReturns?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enforceBranchInventory?: boolean;

  // Offline policies
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowOfflineCashCheckout?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) maxOfflineOrderTotal?: number;

  // Shift & cash variance policies
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) cashVarianceThreshold?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireApprovalOnVariance?: boolean;

  // Loyalty settings
  @ApiPropertyOptional() @IsOptional() @IsBoolean() loyaltyEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) loyaltyPointsPerCurrency?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) loyaltyPointValue?: number;

  // Receipt settings
  @ApiPropertyOptional({ enum: ['58mm', '80mm', 'A4'] })
  @IsOptional()
  @IsIn(['58mm', '80mm', 'A4'])
  receiptPaperWidth?: '58mm' | '80mm' | 'A4';
  @ApiPropertyOptional() @IsOptional() @IsBoolean() autoPrintReceipt?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showTaxOnReceipt?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showQrOnReceipt?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() receiptHeader?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() receiptHeaderAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() receiptFooter?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() receiptFooterAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() returnPolicy?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() returnPolicyAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() taxRegistrationNumber?: string;
  @ApiPropertyOptional() @IsOptional() tenders?: Record<string, boolean>;
}
