import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  ALL_BARCODE_FORMATS,
  BarcodeEntityType,
  BarcodeFormat,
  ONE_D_BARCODE_FORMATS,
  QrErrorCorrectionLevel,
  ScanContext,
  ScanSource,
} from '../barcode.types';

const ENTITY_TYPES: BarcodeEntityType[] = [
  'PRODUCT',
  'VARIANT',
  'UNIT_CONVERSION',
  'INVENTORY',
  'ORDER',
  'SHIPMENT',
  'STORE',
  'RECEIVING',
  'RETURN',
];

const SCAN_SOURCES: ScanSource[] = ['CAMERA', 'PHONE_REMOTE', 'KEYBOARD_WEDGE', 'MANUAL'];

const SCAN_CONTEXTS: ScanContext[] = [
  'POS',
  'INVENTORY',
  'RECEIVING',
  'STOCK_COUNT',
  'TRANSFER',
  'ORDER',
  'FULFILLMENT',
  'RETURN',
  'PRODUCT',
  'GENERAL',
];

export class GenerateBarcodeDto {
  @ApiProperty({ enum: ONE_D_BARCODE_FORMATS, default: 'EAN13' })
  @IsIn(ONE_D_BARCODE_FORMATS)
  format!: Exclude<BarcodeFormat, 'QR'>;

  @ApiProperty({ enum: ENTITY_TYPES, default: 'PRODUCT' })
  @IsIn(ENTITY_TYPES)
  entityType!: BarcodeEntityType;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  entityId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  productId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  variantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  unitOfMeasure?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(16)
  prefix?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  setPrimary?: boolean;
}

export class GenerateQrDto {
  @ApiProperty({ enum: ENTITY_TYPES })
  @IsIn(ENTITY_TYPES)
  entityType!: BarcodeEntityType;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  entityId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  productId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  variantId?: string;

  @ApiPropertyOptional({ enum: ['SIGNED_TOKEN', 'STOREFRONT_URL'], default: 'SIGNED_TOKEN' })
  @IsOptional()
  @IsIn(['SIGNED_TOKEN', 'STOREFRONT_URL'])
  mode?: 'SIGNED_TOKEN' | 'STOREFRONT_URL';

  @ApiPropertyOptional({ description: 'Optional expiry in seconds for signed QR tokens' })
  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(31536000)
  expiresInSeconds?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  forceRegenerate?: boolean;
}

export class AssignBarcodeDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  code!: string;

  @ApiProperty({ enum: ALL_BARCODE_FORMATS })
  @IsIn(ALL_BARCODE_FORMATS)
  format!: BarcodeFormat;

  @ApiProperty({ enum: ENTITY_TYPES })
  @IsIn(ENTITY_TYPES)
  entityType!: BarcodeEntityType;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  entityId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  productId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  variantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  unitOfMeasure?: string;

  @ApiPropertyOptional({ enum: ['GENERATED', 'MANUAL', 'EXTERNAL'], default: 'MANUAL' })
  @IsOptional()
  @IsIn(['GENERATED', 'MANUAL', 'EXTERNAL'])
  source?: 'GENERATED' | 'MANUAL' | 'EXTERNAL';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  setPrimary?: boolean;
}

export class UpdateBarcodeIdentifierDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  code?: string;

  @ApiPropertyOptional({ enum: ALL_BARCODE_FORMATS })
  @IsOptional()
  @IsIn(ALL_BARCODE_FORMATS)
  format?: BarcodeFormat;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  reason?: string;
}

export class DeactivateBarcodeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  reason?: string;
}

export class RenderBarcodeQueryDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  code!: string;

  @ApiProperty({ enum: ALL_BARCODE_FORMATS })
  @IsIn(ALL_BARCODE_FORMATS)
  format!: BarcodeFormat;

  @ApiPropertyOptional({ enum: ['png', 'svg'], default: 'svg' })
  @IsOptional()
  @IsIn(['png', 'svg'])
  output?: 'png' | 'svg';

  @ApiPropertyOptional({ default: 3 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  scale?: number;

  @ApiPropertyOptional({ default: 14 })
  @IsOptional()
  @IsNumber()
  @Min(4)
  @Max(60)
  height?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  includeText?: boolean;

  @ApiPropertyOptional({ enum: ['L', 'M', 'Q', 'H'], default: 'M' })
  @IsOptional()
  @IsIn(['L', 'M', 'Q', 'H'])
  ecLevel?: QrErrorCorrectionLevel;
}

export class ProcessScanDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  rawValue!: string;

  @ApiPropertyOptional({ enum: SCAN_SOURCES, default: 'MANUAL' })
  @IsOptional()
  @IsIn(SCAN_SOURCES)
  source?: ScanSource;

  @ApiPropertyOptional({ enum: SCAN_CONTEXTS, default: 'GENERAL' })
  @IsOptional()
  @IsIn(SCAN_CONTEXTS)
  context?: ScanContext;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  clientEventId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  sessionId?: string;
}

export class CreatePairingSessionDto {
  @ApiPropertyOptional({ enum: SCAN_CONTEXTS, default: 'POS' })
  @IsOptional()
  @IsIn(SCAN_CONTEXTS)
  context?: ScanContext;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  terminalId?: string;

  @ApiPropertyOptional({ description: 'Frontend origin used to build the mobile pairing URL' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  appOrigin?: string;
}

export class ClaimPairingSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  sessionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(256)
  pairingToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(16)
  pairingCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;
}

export class SubmitRemoteScanDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  rawValue!: string;

  @ApiProperty()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  clientEventId!: string;

  @ApiPropertyOptional({ enum: ALL_BARCODE_FORMATS })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  detectedFormat?: string;
}

export class UpsertLabelTemplateDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  nameAr?: string;

  @ApiProperty()
  @IsNumber()
  @Min(15)
  @Max(210)
  widthMm!: number;

  @ApiProperty()
  @IsNumber()
  @Min(10)
  @Max(297)
  heightMm!: number;

  @ApiProperty({ enum: ['THERMAL', 'A4', 'LETTER'] })
  @IsIn(['THERMAL', 'A4', 'LETTER'])
  pageFormat!: 'THERMAL' | 'A4' | 'LETTER';

  @ApiProperty({ default: 1 })
  @IsInt()
  @Min(1)
  @Max(10)
  columns!: number;

  @ApiProperty({ default: 1 })
  @IsInt()
  @Min(1)
  @Max(20)
  rows!: number;

  @ApiPropertyOptional({ default: 2 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(20)
  gapMm?: number;

  @ApiPropertyOptional({ default: 3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(30)
  marginMm?: number;

  @ApiPropertyOptional({ default: 8 })
  @IsOptional()
  @IsNumber()
  @Min(5)
  @Max(24)
  fontSizePt?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showStoreLogo?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showProductName?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showVariantName?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showSku?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showBarcode?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  showQrCode?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showPrice?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showCurrency?: boolean;

  @ApiPropertyOptional({ enum: ALL_BARCODE_FORMATS, default: 'CODE128' })
  @IsOptional()
  @IsIn(ALL_BARCODE_FORMATS)
  barcodeFormat?: BarcodeFormat;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  customFooter?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateScannerSettingsDto {
  @ApiPropertyOptional({ enum: ['CAMERA', 'PHONE_REMOTE', 'KEYBOARD_WEDGE', 'MANUAL'] })
  @IsOptional()
  @IsIn(['CAMERA', 'PHONE_REMOTE', 'KEYBOARD_WEDGE', 'MANUAL'])
  defaultMethod?: 'CAMERA' | 'PHONE_REMOTE' | 'KEYBOARD_WEDGE' | 'MANUAL';

  @ApiPropertyOptional({ isArray: true, enum: ALL_BARCODE_FORMATS })
  @IsOptional()
  @IsArray()
  @IsIn(ALL_BARCODE_FORMATS, { each: true })
  enabledFormats?: BarcodeFormat[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  soundFeedback?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  vibrationFeedback?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  continuousScanning?: boolean;

  @ApiPropertyOptional({ enum: ['INCREMENT_QUANTITY', 'IGNORE_WITHIN_COOLDOWN', 'PROMPT'] })
  @IsOptional()
  @IsIn(['INCREMENT_QUANTITY', 'IGNORE_WITHIN_COOLDOWN', 'PROMPT'])
  duplicateScanBehavior?: 'INCREMENT_QUANTITY' | 'IGNORE_WITHIN_COOLDOWN' | 'PROMPT';

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(200)
  @Max(10000)
  duplicateCooldownMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  keyboardWedgeEnabled?: boolean;

  @ApiPropertyOptional({ enum: ['ENTER', 'TAB', 'BOTH'] })
  @IsOptional()
  @IsIn(['ENTER', 'TAB', 'BOTH'])
  keyboardWedgeTerminator?: 'ENTER' | 'TAB' | 'BOTH';

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(20)
  @Max(300)
  keyboardWedgeMaxCharIntervalMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  phoneAutoReconnect?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  defaultLabelTemplateId?: string;

  @ApiPropertyOptional({ enum: ONE_D_BARCODE_FORMATS })
  @IsOptional()
  @IsIn(ONE_D_BARCODE_FORMATS)
  defaultBarcodeFormat?: Exclude<BarcodeFormat, 'QR'>;
}
