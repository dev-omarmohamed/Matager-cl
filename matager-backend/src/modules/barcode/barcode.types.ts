export type BarcodeFormat =
  | 'EAN13'
  | 'EAN8'
  | 'UPCA'
  | 'UPCE'
  | 'CODE128'
  | 'CODE39'
  | 'ITF14'
  | 'GS1_128'
  | 'QR';

export const ALL_BARCODE_FORMATS: BarcodeFormat[] = [
  'EAN13',
  'EAN8',
  'UPCA',
  'UPCE',
  'CODE128',
  'CODE39',
  'ITF14',
  'GS1_128',
  'QR',
];

export const ONE_D_BARCODE_FORMATS: Exclude<BarcodeFormat, 'QR'>[] = [
  'EAN13',
  'EAN8',
  'UPCA',
  'UPCE',
  'CODE128',
  'CODE39',
  'ITF14',
  'GS1_128',
];

export type BarcodeEntityType =
  | 'PRODUCT'
  | 'VARIANT'
  | 'UNIT_CONVERSION'
  | 'INVENTORY'
  | 'ORDER'
  | 'SHIPMENT'
  | 'STORE'
  | 'RECEIVING'
  | 'RETURN';

export type IdentifierKind = 'BARCODE' | 'QR';
export type IdentifierSource = 'GENERATED' | 'MANUAL' | 'EXTERNAL';
export type IdentifierStatus = 'ACTIVE' | 'INACTIVE' | 'REVOKED';

export type ScanSource = 'CAMERA' | 'PHONE_REMOTE' | 'KEYBOARD_WEDGE' | 'MANUAL';

export type ScanContext =
  | 'POS'
  | 'INVENTORY'
  | 'RECEIVING'
  | 'STOCK_COUNT'
  | 'TRANSFER'
  | 'ORDER'
  | 'FULFILLMENT'
  | 'RETURN'
  | 'PRODUCT'
  | 'GENERAL';

export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export interface BarcodeActor {
  actorId: string;
  actorName: string;
  actorRole: string;
  userId?: string | null;
  employeeId?: string | null;
  branchId?: string | null;
  terminalId?: string | null;
}

export interface BarcodeIdentifierRecord {
  id: string;
  storeId: string;
  code: string;
  normalizedCode: string;
  kind: IdentifierKind;
  format: BarcodeFormat;
  source: IdentifierSource;
  entityType: BarcodeEntityType;
  entityId: string;
  productId?: string | null;
  variantId?: string | null;
  unitOfMeasure?: string | null;
  isPrimary: boolean;
  status: IdentifierStatus;
  qrPayload?: string | null;
  qrMode?: 'SIGNED_TOKEN' | 'STOREFRONT_URL' | null;
  expiresAt?: string | null;
  metadata?: Record<string, unknown>;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  deactivatedAt?: string | null;
  deactivatedBy?: string | null;
  deactivationReason?: string | null;
}

export type PairingSessionStatus =
  | 'PENDING'
  | 'PAIRED'
  | 'DISCONNECTED'
  | 'EXPIRED'
  | 'REVOKED';

export interface ScannerPairingSessionRecord {
  id: string;
  storeId: string;
  storeName: string;
  branchId?: string | null;
  terminalId?: string | null;
  desktopUserId: string;
  desktopActorName: string;
  context: ScanContext;
  status: PairingSessionStatus;
  pairingTokenHash?: string | null;
  pairingCode?: string | null;
  pairingExpiresAt: string;
  deviceTokenHash?: string | null;
  deviceId?: string | null;
  deviceName?: string | null;
  deviceUserAgent?: string | null;
  pairedByUserId?: string | null;
  pairedAt?: string | null;
  lastHeartbeatAt?: string | null;
  expiresAt: string;
  revokedAt?: string | null;
  revokedBy?: string | null;
  scanCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ScanEventRecord {
  id: string;
  clientEventId: string;
  storeId: string;
  sessionId?: string | null;
  deviceId?: string | null;
  actorId: string;
  actorName: string;
  source: ScanSource;
  context: ScanContext;
  rawValue: string;
  normalizedValue: string;
  detectedFormat: BarcodeFormat | 'UNKNOWN';
  status: 'RECEIVED' | 'RESOLVED' | 'NOT_FOUND' | 'INVALID' | 'DUPLICATE_IGNORED' | 'ERROR';
  resolvedEntityType?: BarcodeEntityType | null;
  resolvedEntityId?: string | null;
  resolvedLabel?: string | null;
  acknowledged: boolean;
  acknowledgedAt?: string | null;
  errorMessage?: string | null;
  createdAt: string;
}

export interface LabelTemplateRecord {
  id: string;
  storeId: string;
  presetKey?: string | null;
  name: string;
  nameAr: string;
  widthMm: number;
  heightMm: number;
  pageFormat: 'THERMAL' | 'A4' | 'LETTER';
  columns: number;
  rows: number;
  gapMm: number;
  marginMm: number;
  fontSizePt: number;
  showStoreLogo: boolean;
  showProductName: boolean;
  showVariantName: boolean;
  showSku: boolean;
  showBarcode: boolean;
  showQrCode: boolean;
  showPrice: boolean;
  showCurrency: boolean;
  barcodeFormat: BarcodeFormat;
  customFooter?: string | null;
  isDefault: boolean;
  isSystemPreset?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ScannerSettingsConfig {
  defaultMethod: 'CAMERA' | 'PHONE_REMOTE' | 'KEYBOARD_WEDGE' | 'MANUAL';
  enabledFormats: BarcodeFormat[];
  soundFeedback: boolean;
  vibrationFeedback: boolean;
  continuousScanning: boolean;
  duplicateScanBehavior: 'INCREMENT_QUANTITY' | 'IGNORE_WITHIN_COOLDOWN' | 'PROMPT';
  duplicateCooldownMs: number;
  keyboardWedgeEnabled: boolean;
  keyboardWedgeTerminator: 'ENTER' | 'TAB' | 'BOTH';
  keyboardWedgeMaxCharIntervalMs: number;
  phoneAutoReconnect: boolean;
  defaultLabelTemplateId: string;
  defaultBarcodeFormat: Exclude<BarcodeFormat, 'QR'>;
}

export const DEFAULT_SCANNER_SETTINGS: ScannerSettingsConfig = {
  defaultMethod: 'KEYBOARD_WEDGE',
  enabledFormats: ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'CODE128', 'CODE39', 'ITF14', 'GS1_128', 'QR'],
  soundFeedback: true,
  vibrationFeedback: true,
  continuousScanning: true,
  duplicateScanBehavior: 'INCREMENT_QUANTITY',
  duplicateCooldownMs: 1200,
  keyboardWedgeEnabled: true,
  keyboardWedgeTerminator: 'ENTER',
  keyboardWedgeMaxCharIntervalMs: 80,
  phoneAutoReconnect: true,
  defaultLabelTemplateId: 'preset-standard-retail',
  defaultBarcodeFormat: 'EAN13',
};

export interface SignedQrPayload {
  v: 1;
  s: string; // storeId
  t: BarcodeEntityType;
  id: string; // entityId
  p?: string; // productId (optional)
  vid?: string; // variantId (optional)
  iat: number; // issued-at unix seconds
  exp?: number; // optional expiry unix seconds
}
