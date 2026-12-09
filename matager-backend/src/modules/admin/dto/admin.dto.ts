import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  AccountStatus,
  AdminPermission,
  StoreStatus,
  UserRole,
} from '../../../common/enums/domain.enums';

export class ProvisionStoreDto {
  @IsString() @MinLength(2) @MaxLength(120) storeName!: string;
  @IsOptional() @IsString() @MaxLength(80) subdomain?: string;
  @IsString() @MinLength(2) @MaxLength(120) ownerName!: string;
  @IsEmail() ownerEmail!: string;
  @IsOptional() @IsString() @MaxLength(30) ownerPhone?: string;
  @IsOptional() @IsString() @MaxLength(60) country?: string;
  @IsOptional() @IsString() @MaxLength(60) city?: string;
  @IsOptional() @IsString() @MaxLength(40) plan?: string;
  @IsOptional() @IsInt() @Min(1) @Max(20) posNodesCount?: number;
}

export class UpdateStoreStatusDto {
  @IsIn(['ACTIVE', 'TRIAL', 'PAST_DUE', 'SUSPENDED', 'PENDING'])
  status!: StoreStatus;

  @IsOptional() @IsString() @MaxLength(500) reason?: string;
  @IsOptional() @IsIn(['FULL', 'STOREFRONT_ONLY', 'POS_ONLY', 'MARKETPLACE_ONLY'])
  suspensionScope?: string;
  @IsOptional() @IsString() suspensionExpiresAt?: string;
  @IsOptional() @IsString() @MaxLength(1000) internalNote?: string;
  @IsOptional() @IsBoolean() notifyMerchant?: boolean;
}

export class UpdateStoreProfileDto {
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(60) city?: string;
  @IsOptional() @IsString() @MaxLength(60) governorate?: string;
  @IsOptional() @IsString() @MaxLength(60) country?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsString() @MaxLength(80) commercialRegister?: string;
  @IsOptional() @IsString() @MaxLength(80) taxId?: string;
  @IsOptional() @IsString() @MaxLength(120) customDomain?: string;
  @IsOptional() @IsBoolean() customDomainVerified?: boolean;
  @IsOptional() @IsBoolean() isPublished?: boolean;
}

export class UpdateCommissionDto {
  @IsNumber() @Min(0) @Max(50) commissionRate!: number;
  @IsOptional() @IsString() @MaxLength(400) reason?: string;
}

export class CreateMerchantNoteDto {
  @IsIn(['GENERAL', 'SUCCESS_FOLLOWUP', 'RISK', 'FINANCE', 'SUPPORT'])
  category!: 'GENERAL' | 'SUCCESS_FOLLOWUP' | 'RISK' | 'FINANCE' | 'SUPPORT';

  @IsString() @MinLength(2) @MaxLength(2000) content!: string;
  @IsOptional() @IsString() followUpDate?: string;
}

export class StartImpersonationDto {
  @IsString() @MinLength(5) @MaxLength(500) reason!: string;
  @IsOptional() @IsIn(['READ_ONLY', 'ELEVATED']) mode?: 'READ_ONLY' | 'ELEVATED';
  @IsOptional() @IsInt() @Min(5) @Max(60) durationMinutes?: number;
}

export class CreateAdminRoleDto {
  @IsString() @MinLength(2) @MaxLength(80) nameEn!: string;
  @IsString() @MinLength(2) @MaxLength(80) nameAr!: string;
  @IsOptional() @IsString() @MaxLength(300) descriptionEn?: string;
  @IsOptional() @IsString() @MaxLength(300) descriptionAr?: string;
  @IsArray() @IsEnum(AdminPermission, { each: true }) permissions!: AdminPermission[];
}

export class UpdateAdminRoleDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) nameEn?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) nameAr?: string;
  @IsOptional() @IsString() @MaxLength(300) descriptionEn?: string;
  @IsOptional() @IsString() @MaxLength(300) descriptionAr?: string;
  @IsOptional() @IsArray() @IsEnum(AdminPermission, { each: true }) permissions?: AdminPermission[];
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateAdminUserDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsIn([
    UserRole.SUPER_ADMIN,
    UserRole.PLATFORM_OPS,
    UserRole.FINANCE,
    UserRole.SUPPORT,
    UserRole.MARKETPLACE_ADMIN,
    UserRole.SECURITY_ADMIN,
  ])
  role!: UserRole;
  @IsOptional() @IsString() adminRoleId?: string;
  @IsOptional() @IsArray() @IsEnum(AdminPermission, { each: true }) adminPermissions?: AdminPermission[];
  @IsOptional() @IsString() @MinLength(8) @MaxLength(72) initialPassword?: string;
}

export class UpdateUserAccessDto {
  @IsOptional() @IsEnum(AccountStatus) status?: AccountStatus;
  @IsOptional() @IsEnum(UserRole) role?: UserRole;
  @IsOptional() @IsString() adminRoleId?: string | null;
  @IsOptional() @IsArray() @IsEnum(AdminPermission, { each: true }) adminPermissions?: AdminPermission[];
  @IsOptional() @IsString() @MaxLength(400) reason?: string;
}

export class UpsertSubscriptionPlanDto {
  @IsString() @MinLength(2) @MaxLength(40) code!: string;
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsOptional() @IsString() @MaxLength(100) nameAr?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(500) descriptionAr?: string;
  @IsOptional() @IsString() @MaxLength(40) productRange?: string;
  @IsNumber() @Min(0) monthlyBasePrice!: number;
  @IsOptional() @IsNumber() @Min(0) yearlyPrice?: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsInt() @Min(0) @Max(90) trialDays?: number;
  @IsOptional() @IsInt() @Min(0) @Max(50) freePosCount?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) maxStores?: number;
  @IsOptional() @IsInt() @Min(1) @Max(500) maxUsers?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100000) maxProducts?: number;
  @IsOptional() @IsInt() @Min(50) @Max(100000) maxStorageMb?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) features?: string[];
  @IsOptional() @IsBoolean() posEnabled?: boolean;
  @IsOptional() @IsBoolean() storefrontEnabled?: boolean;
  @IsOptional() @IsBoolean() marketplaceEnabled?: boolean;
  @IsOptional() @IsBoolean() customDomainEnabled?: boolean;
  @IsOptional() @IsBoolean() advancedReportsEnabled?: boolean;
  @IsOptional() @IsString() supportLevel?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(999) displayOrder?: number;
}

export class UpdateSubscriptionDto {
  @IsOptional() @IsString() planCode?: string;
  @IsOptional() @IsIn(['TRIAL', 'ACTIVE', 'PENDING_PAYMENT', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED'])
  status?: string;
  @IsOptional() @IsIn(['monthly', 'yearly']) billingCycle?: 'monthly' | 'yearly';
  @IsOptional() @IsInt() @Min(1) @Max(90) extendTrialDays?: number;
  @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}

export class AdminRefundDto {
  @IsString() @MinLength(3) @MaxLength(500) reason!: string;
  @IsOptional() @IsNumber() @Min(1) amount?: number;
}

export class CreateFinancialAdjustmentDto {
  @IsString() storeId!: string;
  @IsIn(['CREDIT', 'DEBIT', 'FEE_WAIVER', 'SETTLEMENT_CORRECTION'])
  type!: 'CREDIT' | 'DEBIT' | 'FEE_WAIVER' | 'SETTLEMENT_CORRECTION';
  @IsNumber() @Min(0.01) amount!: number;
  @IsOptional() @IsString() currency?: string;
  @IsString() @MinLength(3) @MaxLength(500) reason!: string;
  @IsOptional() @IsString() @MaxLength(120) supportingReference?: string;
}

export class ResolveReconciliationDto {
  @IsIn(['MATCHED', 'RESOLVED', 'DISCREPANCY'])
  status!: 'MATCHED' | 'RESOLVED' | 'DISCREPANCY';
  @IsString() @MinLength(3) @MaxLength(500) notes!: string;
}

export class CreateCommissionRuleDto {
  @IsString() @MinLength(2) @MaxLength(100) nameEn!: string;
  @IsString() @MinLength(2) @MaxLength(100) nameAr!: string;
  @IsIn(['GLOBAL', 'MARKETPLACE', 'CATEGORY', 'SUPPLIER', 'STORE'])
  scope!: 'GLOBAL' | 'MARKETPLACE' | 'CATEGORY' | 'SUPPLIER' | 'STORE';
  @IsOptional() @IsString() targetId?: string;
  @IsNumber() @Min(0) @Max(50) ratePercent!: number;
  @IsOptional() @IsNumber() @Min(0) minCommissionEgp?: number;
  @IsOptional() @IsNumber() @Min(0) maxCommissionEgp?: number;
  @IsString() effectiveFrom!: string;
  @IsOptional() @IsString() effectiveTo?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ModerateProductDto {
  @IsIn(['APPROVED', 'PENDING', 'REJECTED', 'SUSPENDED'])
  moderationStatus!: 'APPROVED' | 'PENDING' | 'REJECTED' | 'SUSPENDED';
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class CreateCampaignDto {
  @IsString() @MinLength(2) @MaxLength(120) nameEn!: string;
  @IsString() @MinLength(2) @MaxLength(120) nameAr!: string;
  @IsOptional() @IsString() @MaxLength(600) descriptionEn?: string;
  @IsOptional() @IsString() @MaxLength(600) descriptionAr?: string;
  @IsIn(['PLATFORM_BANNER', 'MARKETPLACE_HERO', 'FEATURED_SUPPLIER', 'CATEGORY_SPOTLIGHT', 'ANNOUNCEMENT'])
  placement!: 'PLATFORM_BANNER' | 'MARKETPLACE_HERO' | 'FEATURED_SUPPLIER' | 'CATEGORY_SPOTLIGHT' | 'ANNOUNCEMENT';
  @IsIn(['ALL', 'MERCHANTS', 'SUPPLIERS', 'BUYERS'])
  targetAudience!: 'ALL' | 'MERCHANTS' | 'SUPPLIERS' | 'BUYERS';
  @IsString() startDate!: string;
  @IsString() endDate!: string;
  @IsOptional() @IsInt() @Min(0) @Max(100) priority?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(100) discountCapPercent?: number;
  @IsOptional() @IsIn(['PLATFORM', 'SHARED', 'MERCHANT']) fundingSource?: 'PLATFORM' | 'SHARED' | 'MERCHANT';
}

export class UpdateLeadRequestDto {
  @IsIn(['PENDING', 'CONTACTED', 'APPROVED', 'REJECTED'])
  status!: 'PENDING' | 'CONTACTED' | 'APPROVED' | 'REJECTED';
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class CreateSupportTicketDto {
  @IsOptional() @IsString() storeId?: string;
  @IsString() @MinLength(2) @MaxLength(120) requesterName!: string;
  @IsEmail() requesterEmail!: string;
  @IsString() @MaxLength(60) category!: string;
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  priority!: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  @IsString() @MinLength(3) @MaxLength(200) subject!: string;
  @IsString() @MinLength(3) @MaxLength(4000) description!: string;
  @IsOptional() @IsString() relatedModule?: string;
  @IsOptional() @IsString() relatedEntityId?: string;
}

export class UpdateSupportTicketDto {
  @IsOptional()
  @IsIn(['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_MERCHANT', 'WAITING_INTERNAL', 'ESCALATED', 'RESOLVED', 'CLOSED'])
  status?: 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'WAITING_MERCHANT' | 'WAITING_INTERNAL' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';
  @IsOptional() @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']) priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  @IsOptional() @IsString() assignedToId?: string;
  @IsOptional() @IsString() assignedToName?: string;
  @IsOptional() @IsString() @MaxLength(2000) resolution?: string;
}

export class ReplySupportTicketDto {
  @IsString() @MinLength(1) @MaxLength(4000) message!: string;
  @IsOptional() @IsBoolean() isInternal?: boolean;
}

export class SendAdminNotificationDto {
  @IsString() @MinLength(2) @MaxLength(160) titleEn!: string;
  @IsString() @MinLength(2) @MaxLength(160) titleAr!: string;
  @IsString() @MinLength(2) @MaxLength(3000) bodyEn!: string;
  @IsString() @MinLength(2) @MaxLength(3000) bodyAr!: string;
  @IsString() @MaxLength(60) category!: string;
  @IsArray() @IsIn(['IN_APP', 'EMAIL'], { each: true }) channels!: string[];
  @IsOptional() @IsBoolean() targetAll?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) planCodes?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) storeStatuses?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) storeIds?: string[];
  @IsOptional() @IsString() @MaxLength(120) dedupKey?: string;
}

export class CreateFeatureFlagDto {
  @IsString() @MinLength(2) @MaxLength(80) key!: string;
  @IsString() @MinLength(2) @MaxLength(120) nameEn!: string;
  @IsOptional() @IsString() @MaxLength(120) nameAr?: string;
  @IsOptional() @IsString() @MaxLength(400) description?: string;
  @IsOptional() @IsBoolean() isEnabled?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100) rolloutPercentage?: number;
  @IsOptional() @IsIn(['GLOBAL', 'PLAN', 'MERCHANT', 'ENVIRONMENT']) scope?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) targetPlans?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) targetStoreIds?: string[];
}

export class UpdateFeatureFlagDto {
  @IsOptional() @IsBoolean() isEnabled?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100) rolloutPercentage?: number;
  @IsOptional() @IsIn(['GLOBAL', 'PLAN', 'MERCHANT', 'ENVIRONMENT']) scope?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) targetPlans?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) targetStoreIds?: string[];
  @IsOptional() @IsString() @MaxLength(400) reason?: string;
}

export class UpdatePlatformSettingsDto {
  @IsOptional() @IsString() @MaxLength(100) platformNameEn?: string;
  @IsOptional() @IsString() @MaxLength(100) platformNameAr?: string;
  @IsOptional() @IsEmail() supportEmail?: string;
  @IsOptional() @IsString() @MaxLength(30) supportPhone?: string;
  @IsOptional() @IsString() @MaxLength(10) defaultCurrency?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(50) defaultVatRate?: number;
  @IsOptional() @IsBoolean() vatEnabled?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(50) defaultStoreCommissionRate?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(50) defaultMarketplaceCommissionRate?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) maxUploadSizeMb?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) maxPosTerminalsPerStore?: number;
  @IsOptional() @IsBoolean() maintenanceMode?: boolean;
  @IsOptional() @IsString() @MaxLength(500) maintenanceMessageEn?: string;
  @IsOptional() @IsString() @MaxLength(500) maintenanceMessageAr?: string;
  @IsOptional() @IsNumber() @Min(0) refundApprovalThresholdEgp?: number;
  @IsOptional() @IsNumber() @Min(0) adjustmentApprovalThresholdEgp?: number;
  @IsOptional() @IsInt() @Min(5) @Max(120) impersonationMaxMinutes?: number;
  @IsOptional() @IsString() @MaxLength(400) reason?: string;
}

export class CreateIncidentDto {
  @IsString() @MinLength(3) @MaxLength(160) title!: string;
  @IsString() @MaxLength(60) module!: string;
  @IsString() @MaxLength(60) category!: string;
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']) severity!: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  @IsOptional() @IsString() affectedStoreId?: string;
  @IsOptional() @IsString() correlationId?: string;
  @IsString() @MinLength(3) @MaxLength(2000) summary!: string;
}

export class UpdateIncidentDto {
  @IsOptional() @IsIn(['OPEN', 'INVESTIGATING', 'MITIGATED', 'RESOLVED'])
  status?: 'OPEN' | 'INVESTIGATING' | 'MITIGATED' | 'RESOLVED';
  @IsOptional() @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']) severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  @IsOptional() @IsString() assignedToId?: string;
  @IsOptional() @IsString() @MaxLength(2000) postMortem?: string;
}

export class ReviewApprovalDto {
  @IsIn(['APPROVED', 'REJECTED']) decision!: 'APPROVED' | 'REJECTED';
  @IsString() @MinLength(3) @MaxLength(500) reviewNote!: string;
}

export class RecordOrderInterventionDto {
  @IsIn(['ESCALATE', 'NOTE', 'NOTIFY_MERCHANT', 'REQUEST_REVIEW'])
  action!: 'ESCALATE' | 'NOTE' | 'NOTIFY_MERCHANT' | 'REQUEST_REVIEW';
  @IsString() @MinLength(3) @MaxLength(1000) note!: string;
}

export class ReviewOrderFilterDto {
  @IsOptional() @IsObject() filters?: Record<string, unknown>;
}
