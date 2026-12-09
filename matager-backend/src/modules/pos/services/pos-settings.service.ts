import { Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { UpdatePosSettingsDto } from '../dto/pos-settings.dto';
import { CashRoundingMode } from '../utils/money.util';
import { PosActorContext } from '../utils/pos-permissions.util';

export interface PosSettingsConfig {
  enabled: boolean;
  defaultBranchId: string | null;
  defaultTerminalId: string | null;
  defaultCurrency: string;
  defaultLanguage: 'ar' | 'en';
  taxInclusive: boolean;
  taxRate: number; // Percentage 0..50 (e.g. 14 for Egypt VAT)
  cashRounding: CashRoundingMode;
  requireOpenShift: boolean;
  requireCustomer: boolean;
  allowAnonymousSales: boolean;
  allowNegativeStock: boolean;
  allowSuspendedSales: boolean;
  allowSplitPayments: boolean;
  allowCustomerCredit: boolean;
  allowCashierDiscounts: boolean;
  maxCashierDiscountPercent: number;
  allowPriceOverride: boolean;
  requireApprovalForPriceOverride: boolean;
  requireApprovalForReturns: boolean;
  returnApprovalThreshold: number;
  allowNoReceiptReturns: boolean;
  enforceBranchInventory: boolean;
  allowOfflineCashCheckout: boolean;
  maxOfflineOrderTotal: number;
  cashVarianceThreshold: number;
  requireApprovalOnVariance: boolean;
  loyaltyEnabled: boolean;
  loyaltyPointsPerCurrency: number;
  loyaltyPointValue: number;
  receiptPaperWidth: '58mm' | '80mm' | 'A4';
  autoPrintReceipt: boolean;
  showTaxOnReceipt: boolean;
  showQrOnReceipt: boolean;
  receiptHeader: string;
  receiptHeaderAr: string;
  receiptFooter: string;
  receiptFooterAr: string;
  returnPolicy: string;
  returnPolicyAr: string;
  taxRegistrationNumber: string;
  tenders: {
    cash: boolean;
    card: boolean;
    kashier: boolean;
    wallet: boolean;
    instapay: boolean;
    bankTransfer: boolean;
    storeCredit: boolean;
    deferredCredit: boolean;
  };
}

export const DEFAULT_POS_SETTINGS: PosSettingsConfig = {
  enabled: true,
  defaultBranchId: null,
  defaultTerminalId: null,
  defaultCurrency: 'EGP',
  defaultLanguage: 'ar',
  taxInclusive: false,
  taxRate: 14,
  cashRounding: 'NONE',
  requireOpenShift: true,
  requireCustomer: false,
  allowAnonymousSales: true,
  allowNegativeStock: false,
  allowSuspendedSales: true,
  allowSplitPayments: true,
  allowCustomerCredit: false,
  allowCashierDiscounts: true,
  maxCashierDiscountPercent: 10,
  allowPriceOverride: true,
  requireApprovalForPriceOverride: true,
  requireApprovalForReturns: true,
  returnApprovalThreshold: 500,
  allowNoReceiptReturns: false,
  enforceBranchInventory: false,
  allowOfflineCashCheckout: true,
  maxOfflineOrderTotal: 5000,
  cashVarianceThreshold: 50,
  requireApprovalOnVariance: true,
  loyaltyEnabled: true,
  loyaltyPointsPerCurrency: 0.1, // 1 point per 10 EGP
  loyaltyPointValue: 1, // 1 point = 1 EGP
  receiptPaperWidth: '80mm',
  autoPrintReceipt: false,
  showTaxOnReceipt: true,
  showQrOnReceipt: true,
  receiptHeader: '',
  receiptHeaderAr: '',
  receiptFooter: 'Thank you for shopping with us!',
  receiptFooterAr: 'شكراً لتسوقكم معنا!',
  returnPolicy: 'Returns accepted within 14 days with original receipt in unused condition.',
  returnPolicyAr: 'الاسترجاع والاستبدال خلال 14 يوماً بأصل الفاتورة وفي الحالة الأصلية.',
  taxRegistrationNumber: '',
  tenders: {
    cash: true,
    card: true,
    kashier: true,
    wallet: true,
    instapay: true,
    bankTransfer: true,
    storeCredit: true,
    deferredCredit: false,
  },
};

@Injectable()
export class PosSettingsService {
  constructor(private readonly firestore: FirestoreService) {}

  async getSettings(storeId: string): Promise<PosSettingsConfig> {
    const store = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) {
      throw new NotFoundException('Store not found');
    }

    const saved = (store.posConfig && typeof store.posConfig === 'object' ? store.posConfig : {}) as Partial<PosSettingsConfig>;
    const storeTaxRate =
      typeof saved.taxRate === 'number'
        ? saved.taxRate
        : typeof store.taxRate === 'number'
          ? store.taxRate <= 1
            ? Math.round(store.taxRate * 10000) / 100
            : store.taxRate
          : DEFAULT_POS_SETTINGS.taxRate;

    return {
      ...DEFAULT_POS_SETTINGS,
      ...saved,
      defaultCurrency: saved.defaultCurrency || store.currency || DEFAULT_POS_SETTINGS.defaultCurrency,
      taxRate: storeTaxRate,
      tenders: {
        ...DEFAULT_POS_SETTINGS.tenders,
        ...(saved.tenders || {}),
      },
    };
  }

  async updateSettings(
    storeId: string,
    dto: UpdatePosSettingsDto,
    actor: PosActorContext,
  ): Promise<PosSettingsConfig> {
    const current = await this.getSettings(storeId);
    const merged: PosSettingsConfig = {
      ...current,
      ...dto,
      tenders: {
        ...current.tenders,
        ...((dto.tenders as Partial<PosSettingsConfig['tenders']>) || {}),
      },
    };

    const now = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.STORES, storeId, {
      posConfig: merged,
      ...(dto.taxRate !== undefined ? { taxRate: dto.taxRate } : {}),
      updatedAt: now,
    });

    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      storeId,
      action: 'POS_SETTINGS_UPDATED',
      entityType: 'Store',
      entityId: storeId,
      actorId: actor.actorId,
      actorUserId: actor.user.id,
      actorRole: actor.effectiveRole,
      previousValues: current,
      newValues: merged,
      createdAt: now,
    });

    return merged;
  }
}
