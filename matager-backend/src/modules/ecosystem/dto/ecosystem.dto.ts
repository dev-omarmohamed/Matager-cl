import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  AppEnvironment,
  DeveloperAccountType,
  DeveloperOrgRole,
  ECOSYSTEM_SCOPES,
  ECOSYSTEM_WEBHOOK_EVENTS,
  EcosystemAppCategory,
  EcosystemAppType,
  EcosystemPricingModel,
  EcosystemScope,
  EcosystemWebhookEvent,
  StudioExtensionManifest,
  ThemePackageManifest,
} from '../ecosystem.types';

export class RegisterDeveloperDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName!: string;

  @IsIn(['INDIVIDUAL', 'DEVELOPMENT_AGENCY', 'TECHNOLOGY_PARTNER', 'MARKETING_PARTNER', 'INTEGRATION_PROVIDER'])
  accountType!: DeveloperAccountType;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  companyName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  businessRegNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  taxId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  country!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  websiteUrl?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  portfolioUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bioEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bioAr?: string;

  @IsBoolean()
  acceptedTerms!: boolean;
}

export class UpdateDeveloperProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  companyName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  websiteUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  portfolioUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bioEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bioAr?: string;

  @IsOptional()
  @IsObject()
  payoutDetails?: {
    method: 'BANK_TRANSFER' | 'INSTAPAY' | 'WALLET';
    accountHolder: string;
    accountNumberMasked: string;
    bankName?: string;
  };
}

export class CreateDeveloperOrgDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  websiteUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string;
}

export class InviteDeveloperOrgMemberDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsIn(['ADMIN', 'DEVELOPER', 'ANALYST', 'BILLING'])
  role!: DeveloperOrgRole;
}

export class CreateEcosystemAppDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameEn!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameAr!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(180)
  taglineEn!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(180)
  taglineAr!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  descriptionEn!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  descriptionAr!: string;

  @IsIn([
    'BACKEND_INTEGRATION',
    'STOREFRONT_UI_EXTENSION',
    'THEME_PACKAGE',
    'MARKETING_APP',
    'DATA_ANALYTICS',
    'BUSINESS_MANAGEMENT',
    'AUTOMATION',
    'SHIPPING_LOGISTICS',
    'PAYMENT_INTEGRATION',
    'ERP_CRM',
  ])
  appType!: EcosystemAppType;

  @IsIn([
    'store_design',
    'themes',
    'ui_components',
    'marketing',
    'analytics',
    'customer_experience',
    'payments',
    'shipping',
    'inventory',
    'erp_crm',
    'automation',
    'productivity',
    'ai_apps',
    'business_management',
  ])
  category!: EcosystemAppCategory;

  @IsOptional()
  @IsString()
  orgId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  logoUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  screenshots?: string[];

  @IsOptional()
  @IsString()
  websiteUrl?: string;

  @IsOptional()
  @IsString()
  supportUrl?: string;

  @IsOptional()
  @IsString()
  docsUrl?: string;

  @IsOptional()
  @IsString()
  privacyPolicyUrl?: string;

  @IsOptional()
  @IsString()
  termsUrl?: string;

  @IsArray()
  @IsIn(ECOSYSTEM_SCOPES as unknown as string[], { each: true })
  requestedScopes!: EcosystemScope[];

  @IsIn([
    'FREE',
    'ONE_TIME',
    'MONTHLY_SUBSCRIPTION',
    'ANNUAL_SUBSCRIPTION',
    'USAGE_BASED',
    'TIERED',
    'FREEMIUM',
    'CUSTOM_SERVICE',
  ])
  pricingModel!: EcosystemPricingModel;

  @IsNumber()
  @Min(0)
  @Max(500000)
  priceEgp!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5000000)
  annualPriceEgp?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedLanguages?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  redirectUris?: string[];

  @IsOptional()
  @IsBoolean()
  allowClientCredentials?: boolean;

  @IsOptional()
  @IsObject()
  builderExtension?: StudioExtensionManifest;

  @IsOptional()
  @IsObject()
  themePackage?: ThemePackageManifest;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  securityDocSummary?: string;
}

export class UpdateEcosystemAppDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameEn?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  taglineEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  taglineAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  descriptionEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  descriptionAr?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  screenshots?: string[];

  @IsOptional()
  @IsString()
  websiteUrl?: string;

  @IsOptional()
  @IsString()
  supportUrl?: string;

  @IsOptional()
  @IsString()
  docsUrl?: string;

  @IsOptional()
  @IsString()
  privacyPolicyUrl?: string;

  @IsOptional()
  @IsString()
  termsUrl?: string;

  @IsOptional()
  @IsArray()
  @IsIn(ECOSYSTEM_SCOPES as unknown as string[], { each: true })
  requestedScopes?: EcosystemScope[];

  @IsOptional()
  @IsIn([
    'FREE',
    'ONE_TIME',
    'MONTHLY_SUBSCRIPTION',
    'ANNUAL_SUBSCRIPTION',
    'USAGE_BASED',
    'TIERED',
    'FREEMIUM',
    'CUSTOM_SERVICE',
  ])
  pricingModel?: EcosystemPricingModel;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priceEgp?: number;

  @IsOptional()
  @IsObject()
  environments?: {
    development: { redirectUris: string[]; appUrl?: string; enabled: boolean };
    sandbox: { redirectUris: string[]; appUrl?: string; enabled: boolean };
    production: { redirectUris: string[]; appUrl?: string; enabled: boolean };
  };

  @IsOptional()
  @IsObject()
  builderExtension?: StudioExtensionManifest | null;

  @IsOptional()
  @IsObject()
  themePackage?: ThemePackageManifest | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  securityDocSummary?: string;
}

export class CreateAppVersionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  version!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(2000)
  releaseNotesEn!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(2000)
  releaseNotesAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  compatibilityNote?: string;

  @IsOptional()
  @IsBoolean()
  breakingChange?: boolean;

  @IsOptional()
  @IsArray()
  @IsIn(ECOSYSTEM_SCOPES as unknown as string[], { each: true })
  scopes?: EcosystemScope[];

  @IsOptional()
  @IsObject()
  builderExtension?: StudioExtensionManifest;

  @IsOptional()
  @IsObject()
  themePackage?: ThemePackageManifest;
}

export class CreateApiKeyDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsArray()
  @IsIn(ECOSYSTEM_SCOPES as unknown as string[], { each: true })
  scopes!: EcosystemScope[];

  @IsIn(['development', 'sandbox', 'production'])
  environment!: AppEnvironment;

  @IsOptional()
  @IsString()
  storeId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  expiresInDays?: number;
}

export class OAuthAuthorizeDto {
  @IsString()
  clientId!: string;

  @IsString()
  storeId!: string;

  @IsString()
  redirectUri!: string;

  @IsArray()
  @IsIn(ECOSYSTEM_SCOPES as unknown as string[], { each: true })
  scopes!: EcosystemScope[];

  @IsOptional()
  @IsString()
  codeChallenge?: string;

  @IsOptional()
  @IsIn(['S256'])
  codeChallengeMethod?: 'S256';

  @IsOptional()
  @IsIn(['development', 'sandbox', 'production'])
  environment?: AppEnvironment;
}

export class OAuthTokenDto {
  @IsIn(['authorization_code', 'client_credentials', 'refresh_token'])
  grantType!: 'authorization_code' | 'client_credentials' | 'refresh_token';

  @IsString()
  clientId!: string;

  @IsOptional()
  @IsString()
  clientSecret?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  redirectUri?: string;

  @IsOptional()
  @IsString()
  codeVerifier?: string;

  @IsOptional()
  @IsString()
  refreshToken?: string;

  @IsOptional()
  @IsString()
  storeId?: string;

  @IsOptional()
  @IsArray()
  @IsIn(ECOSYSTEM_SCOPES as unknown as string[], { each: true })
  scopes?: EcosystemScope[];
}

export class CreateWebhookDto {
  @IsString()
  url!: string;

  @IsArray()
  @IsIn(ECOSYSTEM_WEBHOOK_EVENTS as unknown as string[], { each: true })
  events!: EcosystemWebhookEvent[];

  @IsIn(['development', 'sandbox', 'production'])
  environment!: AppEnvironment;

  @IsOptional()
  @IsString()
  storeId?: string;
}

export class InstallAppDto {
  @IsArray()
  @IsIn(ECOSYSTEM_SCOPES as unknown as string[], { each: true })
  grantedScopes!: EcosystemScope[];

  @IsOptional()
  @IsObject()
  configPublic?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  configSecrets?: Record<string, string>;
}

export class UpdateInstallationDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: 'ACTIVE' | 'DISABLED';

  @IsOptional()
  @IsObject()
  configPublic?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  configSecrets?: Record<string, string>;
}

export class CreateAppReviewDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsString()
  @MinLength(4)
  @MaxLength(1200)
  comment!: string;
}

export class ConnectIntegrationDto {
  @IsString()
  providerKey!: string;

  @IsOptional()
  @IsObject()
  configPublic?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, string>;

  @IsOptional()
  @IsBoolean()
  syncEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(1440)
  syncIntervalMinutes?: number;
}

export class CreateServiceListingDto {
  @IsString()
  @MinLength(3)
  @MaxLength(140)
  titleEn!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(140)
  titleAr!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(3000)
  descriptionEn!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(3000)
  descriptionAr!: string;

  @IsIn([
    'storefront_design',
    'store_redesign',
    'landing_page',
    'theme_customization',
    'cro_optimization',
    'store_migration',
    'performance',
    'branding',
    'custom_integration',
  ])
  serviceCategory!:
    | 'storefront_design'
    | 'store_redesign'
    | 'landing_page'
    | 'theme_customization'
    | 'cro_optimization'
    | 'store_migration'
    | 'performance'
    | 'branding'
    | 'custom_integration';

  @IsNumber()
  @Min(100)
  @Max(1000000)
  startingPriceEgp!: number;

  @IsInt()
  @Min(1)
  @Max(180)
  deliveryDays!: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  portfolioUrls?: string[];

  @IsOptional()
  @IsArray()
  packages?: Array<{
    id: string;
    nameEn: string;
    nameAr: string;
    priceEgp: number;
    deliveryDays: number;
    deliverablesEn: string[];
    deliverablesAr: string[];
  }>;
}

export class CreateServiceOrderDto {
  @IsString()
  serviceId!: string;

  @IsOptional()
  @IsString()
  packageId?: string;

  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  brief!: string;
}

export class RequestPayoutDto {
  @IsNumber()
  @Min(50)
  amountEgp!: number;

  @IsIn(['BANK_TRANSFER', 'INSTAPAY', 'WALLET'])
  method!: 'BANK_TRANSFER' | 'INSTAPAY' | 'WALLET';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class AdminReviewDeveloperDto {
  @IsIn(['VERIFIED', 'REJECTED', 'SUSPENDED'])
  status!: 'VERIFIED' | 'REJECTED' | 'SUSPENDED';

  @IsOptional()
  @IsString()
  @MaxLength(600)
  reason?: string;
}

export class AdminReviewAppDto {
  @IsIn(['APPROVED', 'CHANGES_REQUESTED', 'SUSPENDED', 'PUBLISHED'])
  decision!: 'APPROVED' | 'CHANGES_REQUESTED' | 'SUSPENDED' | 'PUBLISHED';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsArray()
  @IsIn(ECOSYSTEM_SCOPES as unknown as string[], { each: true })
  approvedScopes?: EcosystemScope[];
}

export class AdminUpsertCommissionRuleDto {
  @IsIn(['GLOBAL', 'CATEGORY', 'DEVELOPER', 'PROMOTIONAL'])
  scope!: 'GLOBAL' | 'CATEGORY' | 'DEVELOPER' | 'PROMOTIONAL';

  @IsOptional()
  @IsString()
  targetKey?: string;

  @IsNumber()
  @Min(0)
  @Max(50)
  commissionRatePercent!: number;

  @IsBoolean()
  active!: boolean;

  @IsOptional()
  @IsString()
  validUntil?: string;
}

export class AdminReviewPayoutDto {
  @IsIn(['APPROVED', 'PAID', 'REJECTED'])
  status!: 'APPROVED' | 'PAID' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  payoutReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
