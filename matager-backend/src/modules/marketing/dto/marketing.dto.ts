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
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  AutomationNode,
  AutomationTriggerType,
  MarketingCampaignType,
  MarketingChannel,
  SegmentRuleGroup,
} from '../marketing.types';

export class CreateSegmentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nameEn!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nameAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsIn(['DYNAMIC', 'MANUAL'])
  mode!: 'DYNAMIC' | 'MANUAL';

  @IsOptional()
  @IsObject()
  ruleGroup?: SegmentRuleGroup;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  manualCustomerEmails?: string[];
}

export class CreateCampaignDto {
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  nameEn!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(140)
  nameAr!: string;

  @IsIn([
    'PRODUCT_PROMOTION',
    'SEASONAL',
    'DISCOUNT',
    'NEW_PRODUCT_LAUNCH',
    'FLASH_SALE',
    'ABANDONED_CART',
    'CUSTOMER_RETENTION',
    'CUSTOMER_REACTIVATION',
    'UPSELL',
    'CROSS_SELL',
    'LOYALTY',
  ])
  type!: MarketingCampaignType;

  @IsArray()
  @IsIn(['EMAIL', 'SMS', 'WHATSAPP', 'PUSH', 'SOCIAL', 'ADS'], { each: true })
  channels!: MarketingChannel[];

  @IsOptional()
  @IsString()
  segmentId?: string;

  @IsOptional()
  @IsString()
  promoCode?: string;

  @IsOptional()
  @IsString()
  landingPageSlug?: string;

  @IsOptional()
  @IsString()
  utmSource?: string;

  @IsOptional()
  @IsString()
  utmMedium?: string;

  @IsOptional()
  @IsString()
  utmCampaign?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  subjectEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  subjectAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  bodyEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  bodyAr?: string;

  @IsOptional()
  @IsString()
  scheduledAt?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  budgetEgp?: number;
}

export class UpdateCampaignStatusDto {
  @IsIn(['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'])
  status!: 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED';
}

export class CreateAutomationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  nameEn!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(140)
  nameAr!: string;

  @IsIn([
    'cart.abandoned',
    'customer.created',
    'order.created',
    'order.paid',
    'payment.failed',
    'first_purchase',
    'customer.inactive',
    'back_in_stock',
  ])
  trigger!: AutomationTriggerType;

  @IsArray()
  nodes!: AutomationNode[];

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  maxExecutionsPerCustomerPerDay?: number;
}

export class TriggerAutomationTestDto {
  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @IsObject()
  payload!: Record<string, unknown>;
}

export class UpsertConsentDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsBoolean()
  emailOptIn?: boolean;

  @IsOptional()
  @IsBoolean()
  smsOptIn?: boolean;

  @IsOptional()
  @IsBoolean()
  whatsappOptIn?: boolean;

  @IsOptional()
  @IsBoolean()
  pushOptIn?: boolean;

  @IsOptional()
  @IsBoolean()
  suppressed?: boolean;
}

export class CreateAffiliateProgramDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nameEn!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nameAr!: string;

  @IsIn(['PERCENTAGE', 'FIXED_EGP'])
  commissionType!: 'PERCENTAGE' | 'FIXED_EGP';

  @IsNumber()
  @Min(1)
  @Max(10000)
  commissionValue!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(180)
  cookieWindowDays?: number;

  @IsOptional()
  @IsNumber()
  @Min(10)
  minPayoutEgp?: number;
}

export class InviteAffiliateDto {
  @IsString()
  programId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  linkedPromoCode?: string;
}

export class TrackUtmDto {
  @IsString()
  utmSource!: string;

  @IsString()
  utmMedium!: string;

  @IsString()
  utmCampaign!: string;

  @IsOptional()
  @IsString()
  landingPath?: string;
}
