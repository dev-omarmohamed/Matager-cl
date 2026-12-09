import { Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import {
  DEFAULT_SCANNER_SETTINGS,
  LabelTemplateRecord,
  ScannerSettingsConfig,
} from '../barcode.types';
import { UpdateScannerSettingsDto, UpsertLabelTemplateDto } from '../dto/barcode.dto';

export const SYSTEM_LABEL_PRESETS: Omit<LabelTemplateRecord, 'storeId' | 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'preset-small-product',
    presetKey: 'small-product',
    name: 'Small Product Label (38×25mm)',
    nameAr: 'ملصق منتج صغير (38×25 مم)',
    widthMm: 38,
    heightMm: 25,
    pageFormat: 'THERMAL',
    columns: 1,
    rows: 1,
    gapMm: 2,
    marginMm: 2,
    fontSizePt: 7,
    showStoreLogo: false,
    showProductName: true,
    showVariantName: true,
    showSku: false,
    showBarcode: true,
    showQrCode: false,
    showPrice: true,
    showCurrency: true,
    barcodeFormat: 'CODE128',
    customFooter: null,
    isDefault: false,
    isSystemPreset: true,
  },
  {
    id: 'preset-standard-retail',
    presetKey: 'standard-retail',
    name: 'Standard Retail Label (50×30mm)',
    nameAr: 'ملصق بيع بالتجزئة قياسي (50×30 مم)',
    widthMm: 50,
    heightMm: 30,
    pageFormat: 'THERMAL',
    columns: 1,
    rows: 1,
    gapMm: 2,
    marginMm: 2.5,
    fontSizePt: 8,
    showStoreLogo: true,
    showProductName: true,
    showVariantName: true,
    showSku: true,
    showBarcode: true,
    showQrCode: false,
    showPrice: true,
    showCurrency: true,
    barcodeFormat: 'EAN13',
    customFooter: null,
    isDefault: true,
    isSystemPreset: true,
  },
  {
    id: 'preset-large-warehouse',
    presetKey: 'large-warehouse',
    name: 'Large Warehouse Label (100×60mm)',
    nameAr: 'ملصق مخزن كبير (100×60 مم)',
    widthMm: 100,
    heightMm: 60,
    pageFormat: 'THERMAL',
    columns: 1,
    rows: 1,
    gapMm: 3,
    marginMm: 4,
    fontSizePt: 11,
    showStoreLogo: true,
    showProductName: true,
    showVariantName: true,
    showSku: true,
    showBarcode: true,
    showQrCode: true,
    showPrice: true,
    showCurrency: true,
    barcodeFormat: 'CODE128',
    customFooter: null,
    isDefault: false,
    isSystemPreset: true,
  },
  {
    id: 'preset-qr-only',
    presetKey: 'qr-only',
    name: 'QR-Only Label (40×40mm)',
    nameAr: 'ملصق رمز QR فقط (40×40 مم)',
    widthMm: 40,
    heightMm: 40,
    pageFormat: 'THERMAL',
    columns: 1,
    rows: 1,
    gapMm: 2,
    marginMm: 2.5,
    fontSizePt: 7.5,
    showStoreLogo: false,
    showProductName: true,
    showVariantName: true,
    showSku: true,
    showBarcode: false,
    showQrCode: true,
    showPrice: true,
    showCurrency: true,
    barcodeFormat: 'QR',
    customFooter: null,
    isDefault: false,
    isSystemPreset: true,
  },
  {
    id: 'preset-barcode-only',
    presetKey: 'barcode-only',
    name: 'Barcode-Only Label (50×20mm)',
    nameAr: 'ملصق باركود فقط (50×20 مم)',
    widthMm: 50,
    heightMm: 20,
    pageFormat: 'THERMAL',
    columns: 1,
    rows: 1,
    gapMm: 1.5,
    marginMm: 1.5,
    fontSizePt: 7,
    showStoreLogo: false,
    showProductName: false,
    showVariantName: false,
    showSku: false,
    showBarcode: true,
    showQrCode: false,
    showPrice: false,
    showCurrency: false,
    barcodeFormat: 'CODE128',
    customFooter: null,
    isDefault: false,
    isSystemPreset: true,
  },
  {
    id: 'preset-a4-retail-24',
    presetKey: 'a4-retail-24',
    name: 'A4 Sheet — 24 Labels (3×8)',
    nameAr: 'ورقة A4 — 24 ملصق (3×8)',
    widthMm: 63.5,
    heightMm: 33.9,
    pageFormat: 'A4',
    columns: 3,
    rows: 8,
    gapMm: 2.5,
    marginMm: 8,
    fontSizePt: 8,
    showStoreLogo: true,
    showProductName: true,
    showVariantName: true,
    showSku: true,
    showBarcode: true,
    showQrCode: false,
    showPrice: true,
    showCurrency: true,
    barcodeFormat: 'CODE128',
    customFooter: null,
    isDefault: false,
    isSystemPreset: true,
  },
  {
    id: 'preset-a4-small-40',
    presetKey: 'a4-small-40',
    name: 'A4 Sheet — 40 Small Labels (4×10)',
    nameAr: 'ورقة A4 — 40 ملصق صغير (4×10)',
    widthMm: 48,
    heightMm: 26,
    pageFormat: 'A4',
    columns: 4,
    rows: 10,
    gapMm: 2,
    marginMm: 6,
    fontSizePt: 7,
    showStoreLogo: false,
    showProductName: true,
    showVariantName: true,
    showSku: false,
    showBarcode: true,
    showQrCode: false,
    showPrice: true,
    showCurrency: true,
    barcodeFormat: 'CODE128',
    customFooter: null,
    isDefault: false,
    isSystemPreset: true,
  },
];

@Injectable()
export class LabelTemplateService {
  constructor(private readonly firestore: FirestoreService) {}

  async listTemplates(storeId: string): Promise<LabelTemplateRecord[]> {
    const custom = await this.firestore.query<LabelTemplateRecord>(
      FIRESTORE_COLLECTIONS.BARCODE_LABEL_TEMPLATES,
      {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 50,
      },
    );

    const hasCustomDefault = custom.some((t) => t.isDefault);
    const now = new Date(0).toISOString();
    const presets: LabelTemplateRecord[] = SYSTEM_LABEL_PRESETS.map((p) => ({
      ...p,
      storeId,
      isDefault: hasCustomDefault ? false : p.isDefault,
      createdAt: now,
      updatedAt: now,
    }));

    return [...presets, ...custom];
  }

  async createTemplate(storeId: string, dto: UpsertLabelTemplateDto): Promise<LabelTemplateRecord> {
    const now = new Date().toISOString();
    return this.firestore.create<Omit<LabelTemplateRecord, 'id'>>(
      FIRESTORE_COLLECTIONS.BARCODE_LABEL_TEMPLATES,
      {
        storeId,
        presetKey: null,
        name: dto.name.trim(),
        nameAr: (dto.nameAr || dto.name).trim(),
        widthMm: dto.widthMm,
        heightMm: dto.heightMm,
        pageFormat: dto.pageFormat,
        columns: dto.columns,
        rows: dto.rows,
        gapMm: dto.gapMm ?? 2,
        marginMm: dto.marginMm ?? 3,
        fontSizePt: dto.fontSizePt ?? 8,
        showStoreLogo: dto.showStoreLogo ?? true,
        showProductName: dto.showProductName ?? true,
        showVariantName: dto.showVariantName ?? true,
        showSku: dto.showSku ?? true,
        showBarcode: dto.showBarcode ?? true,
        showQrCode: dto.showQrCode ?? false,
        showPrice: dto.showPrice ?? true,
        showCurrency: dto.showCurrency ?? true,
        barcodeFormat: dto.barcodeFormat ?? 'CODE128',
        customFooter: dto.customFooter?.trim() || null,
        isDefault: dto.isDefault ?? false,
        isSystemPreset: false,
        createdAt: now,
        updatedAt: now,
      },
    );
  }

  async deleteTemplate(storeId: string, templateId: string): Promise<{ deleted: boolean }> {
    const existing = await this.firestore.getById<LabelTemplateRecord>(
      FIRESTORE_COLLECTIONS.BARCODE_LABEL_TEMPLATES,
      templateId,
    );
    if (!existing || existing.storeId !== storeId) {
      throw new NotFoundException('Custom label template not found.');
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.BARCODE_LABEL_TEMPLATES, templateId);
    return { deleted: true };
  }

  async getScannerSettings(storeId: string): Promise<ScannerSettingsConfig> {
    const store = await this.firestore.getById<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.STORES,
      storeId,
    );
    if (!store) throw new NotFoundException('Store not found.');
    const saved = (store.scannerConfig as Partial<ScannerSettingsConfig>) || {};
    return { ...DEFAULT_SCANNER_SETTINGS, ...saved };
  }

  async updateScannerSettings(
    storeId: string,
    dto: UpdateScannerSettingsDto,
  ): Promise<ScannerSettingsConfig> {
    const current = await this.getScannerSettings(storeId);
    const merged: ScannerSettingsConfig = {
      ...current,
      ...Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)),
    };
    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, storeId, {
      scannerConfig: merged,
      updatedAt: new Date().toISOString(),
    });
    return merged;
  }
}
