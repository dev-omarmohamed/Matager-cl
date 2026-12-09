import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { PosInventoryService } from '../../pos/services/pos-inventory.service';
import {
  BarcodeActor,
  BarcodeEntityType,
  BarcodeFormat,
  ScanContext,
  ScanEventRecord,
  ScanSource,
} from '../barcode.types';
import { ProcessScanDto } from '../dto/barcode.dto';
import {
  detectBarcodeFormat,
  normalizeCode,
  verifySignedQrToken,
} from '../utils/barcode-validator.util';
import { BarcodeIdentifierService } from './barcode-identifier.service';

export interface ScanResolutionResult {
  eventId: string;
  clientEventId: string;
  found: boolean;
  status: 'RESOLVED' | 'NOT_FOUND' | 'INVALID' | 'DUPLICATE_IGNORED';
  rawValue: string;
  normalizedValue: string;
  detectedFormat: BarcodeFormat | 'UNKNOWN';
  context: ScanContext;
  source: ScanSource;
  entityType?: BarcodeEntityType;
  entityId?: string;
  label?: string;
  warnings: string[];
  error?: string;
  product?: Record<string, unknown> | null;
  matchedVariant?: Record<string, unknown> | null;
  matchedUnit?: string | null;
  order?: Record<string, unknown> | null;
  store?: Record<string, unknown> | null;
  posCartPreview?: {
    productId: string;
    variantId: string | null;
    name: string;
    nameAr: string;
    sku: string;
    barcode: string;
    unitOfMeasure: string;
    unitPrice: number;
    availableQty: number;
    isActive: boolean;
    sellingChannel: string;
  } | null;
}

@Injectable()
export class ScanProcessorService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly identifierService: BarcodeIdentifierService,
    private readonly posInventory: PosInventoryService,
  ) {}

  async processScan(
    storeId: string,
    dto: ProcessScanDto,
    actor: BarcodeActor,
    opts?: { deviceId?: string | null },
  ): Promise<ScanResolutionResult> {
    const source: ScanSource = dto.source || 'MANUAL';
    const context: ScanContext = dto.context || 'GENERAL';
    const clientEventId = dto.clientEventId || `evt_${crypto.randomBytes(8).toString('hex')}`;
    const normalizedValue = normalizeCode(dto.rawValue);
    const detectedFormat = detectBarcodeFormat(normalizedValue);

    if (!normalizedValue) {
      return this.recordAndReturn(storeId, actor, {
        clientEventId,
        sessionId: dto.sessionId || null,
        deviceId: opts?.deviceId || null,
        source,
        context,
        rawValue: dto.rawValue,
        normalizedValue: '',
        detectedFormat: 'UNKNOWN',
        status: 'INVALID',
        found: false,
        warnings: [],
        error: 'Scanned value is empty or unreadable.',
      });
    }

    // 1. Check for Matager Signed QR token (`MTG1.<payload>.<sig>`)
    if (normalizedValue.startsWith('MTG1.')) {
      const verified = verifySignedQrToken(normalizedValue, storeId);
      if (!verified.valid || !verified.payload) {
        return this.recordAndReturn(storeId, actor, {
          clientEventId,
          sessionId: dto.sessionId || null,
          deviceId: opts?.deviceId || null,
          source,
          context,
          rawValue: dto.rawValue,
          normalizedValue,
          detectedFormat: 'QR',
          status: 'INVALID',
          found: false,
          warnings: [],
          error: verified.error || 'Invalid QR code.',
        });
      }

      return this.resolveEntityByType(storeId, actor, {
        clientEventId,
        sessionId: dto.sessionId || null,
        deviceId: opts?.deviceId || null,
        source,
        context,
        rawValue: dto.rawValue,
        normalizedValue,
        detectedFormat: 'QR',
        entityType: verified.payload.t,
        entityId: verified.payload.id,
        productId: verified.payload.p || undefined,
        variantId: verified.payload.vid || undefined,
        branchId: dto.branchId,
      });
    }

    // 2. Check for Matager Storefront Product/Order URL QR
    const urlMatch = normalizedValue.match(/\/store\/[^/]+\/products\/([^/?#]+)(?:\?[^#]*variant=([^&#]+))?/i);
    if (urlMatch) {
      const productId = decodeURIComponent(urlMatch[1]);
      const variantId = urlMatch[2] ? decodeURIComponent(urlMatch[2]) : undefined;
      return this.resolveEntityByType(storeId, actor, {
        clientEventId,
        sessionId: dto.sessionId || null,
        deviceId: opts?.deviceId || null,
        source,
        context,
        rawValue: dto.rawValue,
        normalizedValue,
        detectedFormat: 'QR',
        entityType: variantId ? 'VARIANT' : 'PRODUCT',
        entityId: variantId || productId,
        productId,
        variantId,
        branchId: dto.branchId,
      });
    }

    // 3. Check centralized `BarcodeIdentifier` registry (tenant-scoped)
    const registered = await this.identifierService.findActiveByCode(storeId, normalizedValue);
    if (registered) {
      return this.resolveEntityByType(storeId, actor, {
        clientEventId,
        sessionId: dto.sessionId || null,
        deviceId: opts?.deviceId || null,
        source,
        context,
        rawValue: dto.rawValue,
        normalizedValue,
        detectedFormat: registered.format,
        entityType: registered.entityType,
        entityId: registered.entityId,
        productId: registered.productId || undefined,
        variantId: registered.variantId || undefined,
        unitOfMeasure: registered.unitOfMeasure || undefined,
        branchId: dto.branchId,
      });
    }

    // 4. If context is ORDER / FULFILLMENT / RETURN, check Transactions by orderNumber / receiptNumber / id
    if (context === 'ORDER' || context === 'FULFILLMENT' || context === 'RETURN') {
      const order = await this.findOrderByCode(storeId, normalizedValue);
      if (order) {
        return this.recordAndReturn(storeId, actor, {
          clientEventId,
          sessionId: dto.sessionId || null,
          deviceId: opts?.deviceId || null,
          source,
          context,
          rawValue: dto.rawValue,
          normalizedValue,
          detectedFormat,
          status: 'RESOLVED',
          found: true,
          entityType: 'ORDER',
          entityId: String(order.id),
          label: String(order.orderNumber || order.receiptNumber || order.id),
          warnings: [],
          order,
        });
      }
    }

    // 5. Fallback to legacy Product / Variant / UnitConversion barcode & SKU fields
    const legacyProduct = await this.findLegacyProductByCode(storeId, normalizedValue);
    if (legacyProduct) {
      return this.buildProductResolution(storeId, actor, {
        clientEventId,
        sessionId: dto.sessionId || null,
        deviceId: opts?.deviceId || null,
        source,
        context,
        rawValue: dto.rawValue,
        normalizedValue,
        detectedFormat,
        product: legacyProduct.product,
        variant: legacyProduct.variant,
        unitOfMeasure: legacyProduct.unitOfMeasure,
        branchId: dto.branchId,
      });
    }

    // 6. Final check: order lookup in GENERAL context
    if (context === 'GENERAL') {
      const order = await this.findOrderByCode(storeId, normalizedValue);
      if (order) {
        return this.recordAndReturn(storeId, actor, {
          clientEventId,
          sessionId: dto.sessionId || null,
          deviceId: opts?.deviceId || null,
          source,
          context,
          rawValue: dto.rawValue,
          normalizedValue,
          detectedFormat,
          status: 'RESOLVED',
          found: true,
          entityType: 'ORDER',
          entityId: String(order.id),
          label: String(order.orderNumber || order.receiptNumber || order.id),
          warnings: [],
          order,
        });
      }
    }

    return this.recordAndReturn(storeId, actor, {
      clientEventId,
      sessionId: dto.sessionId || null,
      deviceId: opts?.deviceId || null,
      source,
      context,
      rawValue: dto.rawValue,
      normalizedValue,
      detectedFormat,
      status: 'NOT_FOUND',
      found: false,
      warnings: [],
      error: `No matching item found for "${normalizedValue}".`,
    });
  }

  private async resolveEntityByType(
    storeId: string,
    actor: BarcodeActor,
    params: {
      clientEventId: string;
      sessionId: string | null;
      deviceId: string | null;
      source: ScanSource;
      context: ScanContext;
      rawValue: string;
      normalizedValue: string;
      detectedFormat: BarcodeFormat | 'UNKNOWN';
      entityType: BarcodeEntityType;
      entityId: string;
      productId?: string;
      variantId?: string;
      unitOfMeasure?: string;
      branchId?: string;
    },
  ): Promise<ScanResolutionResult> {
    if (
      params.entityType === 'PRODUCT' ||
      params.entityType === 'VARIANT' ||
      params.entityType === 'UNIT_CONVERSION' ||
      params.entityType === 'INVENTORY'
    ) {
      const pid = params.productId || params.entityId;
      const product = await this.firestore.getById<Record<string, unknown>>(
        FIRESTORE_COLLECTIONS.PRODUCTS,
        pid,
      );
      if (!product || product.storeId !== storeId || product.deletedAt) {
        return this.recordAndReturn(storeId, actor, {
          ...params,
          status: 'NOT_FOUND',
          found: false,
          warnings: [],
          error: 'Linked product no longer exists in this store.',
        });
      }

      let variant: Record<string, unknown> | null = null;
      if (params.variantId && Array.isArray(product.variants)) {
        variant =
          (product.variants as Array<Record<string, unknown>>).find(
            (v) => String(v?.id || v?.sku || '') === String(params.variantId),
          ) || null;
      }

      return this.buildProductResolution(storeId, actor, {
        ...params,
        product,
        variant,
        unitOfMeasure: params.unitOfMeasure || String(product.unitOfMeasure || 'piece'),
      });
    }

    if (params.entityType === 'ORDER' || params.entityType === 'SHIPMENT' || params.entityType === 'RETURN') {
      const order = await this.firestore.getById<Record<string, unknown>>(
        FIRESTORE_COLLECTIONS.TRANSACTIONS,
        params.entityId,
      );
      if (!order || order.storeId !== storeId) {
        return this.recordAndReturn(storeId, actor, {
          ...params,
          status: 'NOT_FOUND',
          found: false,
          warnings: [],
          error: 'Linked order was not found in this store.',
        });
      }
      return this.recordAndReturn(storeId, actor, {
        ...params,
        status: 'RESOLVED',
        found: true,
        entityType: params.entityType,
        entityId: String(order.id),
        label: String(order.orderNumber || order.receiptNumber || order.id),
        warnings: [],
        order,
      });
    }

    if (params.entityType === 'STORE') {
      const store = await this.firestore.getById<Record<string, unknown>>(
        FIRESTORE_COLLECTIONS.STORES,
        storeId,
      );
      return this.recordAndReturn(storeId, actor, {
        ...params,
        status: store ? 'RESOLVED' : 'NOT_FOUND',
        found: Boolean(store),
        entityType: 'STORE',
        entityId: storeId,
        label: String(store?.name || storeId),
        warnings: [],
        store: store || null,
      });
    }

    return this.recordAndReturn(storeId, actor, {
      ...params,
      status: 'NOT_FOUND',
      found: false,
      warnings: [],
      error: `Unsupported entity type "${params.entityType}".`,
    });
  }

  private async buildProductResolution(
    storeId: string,
    actor: BarcodeActor,
    params: {
      clientEventId: string;
      sessionId: string | null;
      deviceId: string | null;
      source: ScanSource;
      context: ScanContext;
      rawValue: string;
      normalizedValue: string;
      detectedFormat: BarcodeFormat | 'UNKNOWN';
      product: Record<string, unknown>;
      variant: Record<string, unknown> | null;
      unitOfMeasure: string;
      branchId?: string;
    },
  ): Promise<ScanResolutionResult> {
    const warnings: string[] = [];
    const isActive = params.product.isActive !== false && !params.product.isDraft;
    if (!isActive) {
      warnings.push('Product is currently inactive or in draft status.');
    }
    const sellingChannel = String(params.product.sellingChannel || 'BOTH');
    if (params.context === 'POS' && sellingChannel === 'STOREFRONT') {
      warnings.push('Product is configured for Storefront only and not POS.');
    }

    const resolved = this.posInventory.resolveProductPricingAndStock(params.product, {
      variantId: params.variant ? String(params.variant.id || params.variant.sku || '') : null,
      unitOfMeasure: params.unitOfMeasure,
      quantity: 1,
      branchId: params.branchId || null,
    });

    if (resolved.availableQty <= 0) {
      warnings.push('Product is currently out of stock.');
    }

    const variantLabel = params.variant
      ? String(params.variant.name || params.variant.label || params.variant.sku || '')
      : '';
    const displayLabel = variantLabel
      ? `${String(params.product.name || '')} (${variantLabel})`
      : String(params.product.name || params.product.sku || params.product.id);

    return this.recordAndReturn(storeId, actor, {
      clientEventId: params.clientEventId,
      sessionId: params.sessionId,
      deviceId: params.deviceId,
      source: params.source,
      context: params.context,
      rawValue: params.rawValue,
      normalizedValue: params.normalizedValue,
      detectedFormat: params.detectedFormat,
      status: 'RESOLVED',
      found: true,
      entityType: params.variant ? 'VARIANT' : 'PRODUCT',
      entityId: params.variant
        ? String(params.variant.id || params.variant.sku || params.product.id)
        : String(params.product.id),
      label: displayLabel,
      warnings,
      product: params.product,
      matchedVariant: params.variant,
      matchedUnit: resolved.unitOfMeasure,
      posCartPreview: {
        productId: String(params.product.id),
        variantId: params.variant ? String(params.variant.id || params.variant.sku || '') : null,
        name: String(params.product.name || ''),
        nameAr: String(params.product.nameAr || params.product.name || ''),
        sku: String((params.variant?.sku as string) || params.product.sku || ''),
        barcode: String((params.variant?.barcode as string) || params.product.barcode || params.normalizedValue),
        unitOfMeasure: resolved.unitOfMeasure,
        unitPrice: resolved.catalogUnitPrice,
        availableQty: resolved.availableQty,
        isActive,
        sellingChannel,
      },
    });
  }

  private async findLegacyProductByCode(storeId: string, normalizedValue: string) {
    const codeLower = normalizedValue.toLowerCase();
    const products = await this.firestore.query<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.PRODUCTS,
      {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 1000,
      },
    );

    for (const p of products) {
      if (p.deletedAt) continue;
      if (
        String(p.barcode || '').trim().toLowerCase() === codeLower ||
        String(p.sku || '').trim().toLowerCase() === codeLower ||
        (Array.isArray(p.barcodes) &&
          (p.barcodes as string[]).some((b) => String(b || '').trim().toLowerCase() === codeLower))
      ) {
        return { product: p, variant: null, unitOfMeasure: String(p.unitOfMeasure || 'piece') };
      }

      if (Array.isArray(p.variants)) {
        for (const v of p.variants as Array<Record<string, unknown>>) {
          if (
            String(v?.barcode || '').trim().toLowerCase() === codeLower ||
            String(v?.sku || '').trim().toLowerCase() === codeLower
          ) {
            return { product: p, variant: v, unitOfMeasure: String(p.unitOfMeasure || 'piece') };
          }
        }
      }

      if (Array.isArray(p.unitConversions)) {
        for (const uc of p.unitConversions as Array<Record<string, unknown>>) {
          if (uc?.barcode && String(uc.barcode).trim().toLowerCase() === codeLower) {
            return { product: p, variant: null, unitOfMeasure: String(uc.unit || 'piece') };
          }
        }
      }
    }
    return null;
  }

  private async findOrderByCode(storeId: string, normalizedValue: string) {
    const codeLower = normalizedValue.toLowerCase();
    const byId = await this.firestore.getById<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.TRANSACTIONS,
      normalizedValue,
    );
    if (byId && byId.storeId === storeId) return byId;

    const orders = await this.firestore.query<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.TRANSACTIONS,
      {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 300,
      },
    );
    return (
      orders.find(
        (o) =>
          String(o.orderNumber || '').trim().toLowerCase() === codeLower ||
          String(o.receiptNumber || '').trim().toLowerCase() === codeLower,
      ) || null
    );
  }

  private async recordAndReturn(
    storeId: string,
    actor: BarcodeActor,
    result: Omit<ScanResolutionResult, 'eventId'> & {
      sessionId: string | null;
      deviceId: string | null;
    },
  ): Promise<ScanResolutionResult> {
    const now = new Date().toISOString();
    const saved = await this.firestore.create<Omit<ScanEventRecord, 'id'>>(
      FIRESTORE_COLLECTIONS.SCAN_EVENTS,
      {
        clientEventId: result.clientEventId,
        storeId,
        sessionId: result.sessionId,
        deviceId: result.deviceId,
        actorId: actor.actorId,
        actorName: actor.actorName,
        source: result.source,
        context: result.context,
        rawValue: result.rawValue.slice(0, 512),
        normalizedValue: result.normalizedValue.slice(0, 512),
        detectedFormat: result.detectedFormat,
        status: result.status,
        resolvedEntityType: result.entityType || null,
        resolvedEntityId: result.entityId || null,
        resolvedLabel: result.label || null,
        acknowledged: result.source !== 'PHONE_REMOTE',
        acknowledgedAt: result.source !== 'PHONE_REMOTE' ? now : null,
        errorMessage: result.error || null,
        createdAt: now,
      },
    );

    return {
      eventId: saved.id,
      clientEventId: result.clientEventId,
      found: result.found,
      status: result.status,
      rawValue: result.rawValue,
      normalizedValue: result.normalizedValue,
      detectedFormat: result.detectedFormat,
      context: result.context,
      source: result.source,
      entityType: result.entityType,
      entityId: result.entityId,
      label: result.label,
      warnings: result.warnings,
      error: result.error,
      product: result.product,
      matchedVariant: result.matchedVariant,
      matchedUnit: result.matchedUnit,
      order: result.order,
      store: result.store,
      posCartPreview: result.posCartPreview,
    };
  }
}
