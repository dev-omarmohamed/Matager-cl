import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const BLOCK_TYPES = [
  'announcement_bar',
  'header_nav',
  'footer_bar',
  'hero_banner',
  'featured_banner',
  'countdown_banner',
  'trust_badges',
  'newsletter_capture',
  'product_grid',
  'product_carousel',
  'category_strip',
  'collection_grid',
  'image_with_text',
  'faq_accordion',
  'testimonials_grid',
  'video_embed',
  'social_links',
  'custom_collection_view',
  'rich_text',
  'spacer_divider',
  'third_party_extension',
] as const;

const FIELD_TYPES = [
  'text',
  'richtext',
  'number',
  'decimal',
  'currency',
  'boolean',
  'date',
  'datetime',
  'select',
  'multiselect',
  'color',
  'image_url',
  'file_url',
  'url',
  'email',
  'phone',
  'json',
  'relation',
] as const;

const WORKFLOW_TRIGGERS = [
  'order.created',
  'order.status_changed',
  'pos.checkout_completed',
  'pos.shift_closed',
  'inventory.low_stock',
  'customer.created',
  'studio.record_created',
  'studio.record_updated',
  'manual.trigger',
] as const;

const CONDITION_OPERATORS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'in'] as const;

const ACTION_TYPES = [
  'create_record',
  'update_record',
  'add_tag',
  'send_notification',
  'webhook_dispatch',
  'apply_pos_alert',
  'log_audit',
] as const;

export class StudioThemeTokensDto {
  @IsString()
  @MaxLength(32)
  primaryColor!: string;

  @IsString()
  @MaxLength(32)
  accentColor!: string;

  @IsString()
  @MaxLength(32)
  canvasColor!: string;

  @IsString()
  @MaxLength(32)
  surfaceColor!: string;

  @IsString()
  @MaxLength(32)
  textColor!: string;

  @IsIn(['none', 'sm', 'md', 'lg', 'full'])
  radius!: 'none' | 'sm' | 'md' | 'lg' | 'full';

  @IsIn(['compact', 'comfortable', 'spacious'])
  density!: 'compact' | 'comfortable' | 'spacious';

  @IsIn(['jakarta', 'inter', 'ibm_arabic'])
  headingFont!: 'jakarta' | 'inter' | 'ibm_arabic';

  @IsIn(['inter', 'ibm_arabic', 'system'])
  bodyFont!: 'inter' | 'ibm_arabic' | 'system';

  @IsIn(['minimal', 'centered', 'split'])
  headerStyle!: 'minimal' | 'centered' | 'split';
}

export class StudioBlockDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  id!: string;

  @IsIn(BLOCK_TYPES)
  type!: (typeof BLOCK_TYPES)[number];

  @IsString()
  @MaxLength(120)
  label!: string;

  @IsBoolean()
  visible!: boolean;

  @IsOptional()
  @IsBoolean()
  locked?: boolean;

  @IsObject()
  props!: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  style?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  visibilityRule?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  dataBinding?: Record<string, unknown>;
}

export class CreateStudioPageDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  @Matches(/^[a-z0-9-]+$/, { message: 'Slug must contain lowercase letters, numbers, and hyphens only' })
  slug!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  titleEn!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  titleAr!: string;

  @IsOptional()
  @IsIn(['home', 'catalog', 'landing', 'about', 'contact', 'faq', 'custom'])
  pageType?: 'home' | 'catalog' | 'landing' | 'about' | 'contact' | 'faq' | 'custom';

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudioBlockDto)
  draftBlocks?: StudioBlockDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => StudioThemeTokensDto)
  themeTokens?: StudioThemeTokensDto;

  @IsOptional()
  @IsObject()
  seo?: Record<string, unknown>;
}

export class DuplicateStudioPageDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  @Matches(/^[a-z0-9-]+$/, { message: 'Slug must contain lowercase letters, numbers, and hyphens only' })
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  titleEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  titleAr?: string;
}

export class UpdateStudioPageDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  titleEn?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  titleAr?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudioBlockDto)
  draftBlocks?: StudioBlockDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => StudioThemeTokensDto)
  themeTokens?: StudioThemeTokensDto;

  @IsOptional()
  @IsObject()
  seo?: Record<string, unknown>;
}

export class PublishStudioPageDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class CreateStudioTemplateDto {
  @IsIn(['section', 'page'])
  kind!: 'section' | 'page';

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  nameEn!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  nameAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudioBlockDto)
  blocks!: StudioBlockDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => StudioThemeTokensDto)
  themeTokens?: StudioThemeTokensDto;
}

export class UpdateStudioPosConfigDto {
  @IsOptional()
  @IsIn(['grid_left', 'cart_left', 'compact_kiosk'])
  layoutMode?: 'grid_left' | 'cart_left' | 'compact_kiosk';

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(6)
  gridColumns?: number;

  @IsOptional()
  @IsIn(['compact', 'comfortable', 'touch_xl'])
  tileSize?: 'compact' | 'comfortable' | 'touch_xl';

  @IsOptional()
  @IsBoolean()
  showProductImages?: boolean;

  @IsOptional()
  @IsBoolean()
  showStockBadges?: boolean;

  @IsOptional()
  @IsBoolean()
  enableBarcodeFocusLock?: boolean;

  @IsOptional()
  @IsBoolean()
  enableSoundFeedback?: boolean;

  @IsOptional()
  @IsBoolean()
  autoPrintReceipt?: boolean;

  @IsOptional()
  @IsBoolean()
  blindShiftClose?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  requireManagerPinAboveDiscountPercent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  maxCashierDiscountPercent?: number;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  quickCashDenominations?: number[];

  @IsOptional()
  @IsArray()
  @IsIn(['CASH', 'CARD', 'WALLET', 'INSTAPAY', 'SPLIT'], { each: true })
  enabledPaymentMethods?: Array<'CASH' | 'CARD' | 'WALLET' | 'INSTAPAY' | 'SPLIT'>;

  @IsOptional()
  @IsObject()
  enabledActions?: Record<string, boolean>;

  @IsOptional()
  @IsArray()
  quickTiles?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsObject()
  receipt?: Record<string, unknown>;
}

export class StudioSchemaFieldDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  @Matches(/^[a-zA-Z][a-zA-Z0-9_]*$/, {
    message: 'Field key must start with a letter and contain only letters, numbers, and underscores',
  })
  key!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  labelEn!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  labelAr!: string;

  @IsIn(FIELD_TYPES)
  type!: (typeof FIELD_TYPES)[number];

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsBoolean()
  unique?: boolean;

  @IsOptional()
  @IsBoolean()
  searchable?: boolean;

  @IsOptional()
  @IsBoolean()
  showInTable?: boolean;

  @IsOptional()
  @IsBoolean()
  localized?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(60)
  relationTarget?: string;

  @IsOptional()
  @IsIn(['one_to_one', 'one_to_many', 'many_to_many'])
  relationCardinality?: 'one_to_one' | 'one_to_many' | 'many_to_many';

  @IsOptional()
  @IsNumber()
  min?: number;

  @IsOptional()
  @IsNumber()
  max?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  minLength?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxLength?: number;

  @IsOptional()
  defaultValue?: unknown;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  placeholderEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  placeholderAr?: string;
}

export class CreateStudioSchemaDto {
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[a-z0-9_]+$/, { message: 'Schema slug must be lowercase snake_case' })
  slug!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  nameEn!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  nameAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  descriptionEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  descriptionAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  icon?: string;

  @IsOptional()
  @IsBoolean()
  isPublicRead?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudioSchemaFieldDto)
  fields!: StudioSchemaFieldDto[];
}

export class UpdateStudioSchemaDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  nameEn?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  nameAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  descriptionEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  descriptionAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  icon?: string;

  @IsOptional()
  @IsBoolean()
  isPublicRead?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudioSchemaFieldDto)
  fields?: StudioSchemaFieldDto[];
}

export class SchemaImpactCheckDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudioSchemaFieldDto)
  fields!: StudioSchemaFieldDto[];
}

export class CreateStudioRecordDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'DRAFT', 'ARCHIVED'])
  status?: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';

  @IsObject()
  data!: Record<string, unknown>;
}

export class UpdateStudioRecordDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'DRAFT', 'ARCHIVED'])
  status?: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';

  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;
}

export class BulkStudioRecordsDto {
  @IsIn(['delete', 'set_status'])
  action!: 'delete' | 'set_status';

  @IsArray()
  @IsString({ each: true })
  recordIds!: string[];

  @IsOptional()
  @IsIn(['ACTIVE', 'DRAFT', 'ARCHIVED'])
  status?: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
}

export class ImportStudioRecordsDto {
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @IsArray()
  @IsObject({ each: true })
  rows!: Array<Record<string, unknown>>;
}

export class StudioWorkflowConditionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  field!: string;

  @IsIn(CONDITION_OPERATORS)
  operator!: (typeof CONDITION_OPERATORS)[number];

  @IsOptional()
  value!: string | number | boolean;
}

export class StudioWorkflowActionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  id!: string;

  @IsIn(ACTION_TYPES)
  type!: (typeof ACTION_TYPES)[number];

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label!: string;

  @IsObject()
  config!: Record<string, unknown>;
}

export class CreateStudioWorkflowDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  nameEn!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  nameAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  descriptionEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  descriptionAr?: string;

  @IsIn(WORKFLOW_TRIGGERS)
  trigger!: (typeof WORKFLOW_TRIGGERS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(60)
  triggerSchemaSlug?: string;

  @IsOptional()
  @IsIn(['AND', 'OR'])
  conditionLogic?: 'AND' | 'OR';

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudioWorkflowConditionDto)
  conditions!: StudioWorkflowConditionDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudioWorkflowActionDto)
  actions!: StudioWorkflowActionDto[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateStudioWorkflowDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  nameEn?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  nameAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  descriptionEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  descriptionAr?: string;

  @IsOptional()
  @IsIn(WORKFLOW_TRIGGERS)
  trigger?: (typeof WORKFLOW_TRIGGERS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(60)
  triggerSchemaSlug?: string;

  @IsOptional()
  @IsIn(['AND', 'OR'])
  conditionLogic?: 'AND' | 'OR';

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudioWorkflowConditionDto)
  conditions?: StudioWorkflowConditionDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudioWorkflowActionDto)
  actions?: StudioWorkflowActionDto[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ExecuteStudioWorkflowDto {
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;

  @IsObject()
  payload!: Record<string, unknown>;
}
