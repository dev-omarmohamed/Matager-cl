import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';

export interface UnitConversionDef {
  unit: string;
  factor: number; // How many base units are consumed per 1 of this selling unit
  price?: number;
  barcode?: string;
}

export interface ResolvedProductLine {
  product: Record<string, any>;
  variant: Record<string, any> | null;
  unitOfMeasure: string;
  conversionFactor: number;
  baseUnitQuantity: number;
  catalogUnitPrice: number;
  costPrice: number | null;
  availableQty: number;
}

@Injectable()
export class PosInventoryService {
  constructor(
    private readonly firestore: FirestoreService,
    @Optional() private readonly cache?: CacheService,
  ) {}

  /**
   * Lookup a product (and optional matching variant or unit conversion) by barcode or SKU.
   */
  async lookupByBarcode(storeId: string, rawCode: string) {
    const code = rawCode.trim();
    if (!code) throw new BadRequestException('Barcode is required');
    const codeLower = code.toLowerCase();

    const products = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 1000,
    });

    for (const p of products) {
      if (p.deletedAt || p.isActive === false) continue;

      if (
        String(p.barcode || '').trim().toLowerCase() === codeLower ||
        String(p.sku || '').trim().toLowerCase() === codeLower ||
        (Array.isArray(p.barcodes) &&
          p.barcodes.some((b: string) => String(b || '').trim().toLowerCase() === codeLower))
      ) {
        return { product: p, matchedVariant: null, matchedUnit: p.unitOfMeasure || 'piece' };
      }

      if (Array.isArray(p.variants)) {
        for (const v of p.variants) {
          if (
            String(v?.barcode || '').trim().toLowerCase() === codeLower ||
            String(v?.sku || '').trim().toLowerCase() === codeLower
          ) {
            return { product: p, matchedVariant: v, matchedUnit: p.unitOfMeasure || 'piece' };
          }
        }
      }

      if (Array.isArray(p.unitConversions)) {
        for (const uc of p.unitConversions as UnitConversionDef[]) {
          if (uc?.barcode && String(uc.barcode).trim().toLowerCase() === codeLower) {
            return { product: p, matchedVariant: null, matchedUnit: uc.unit };
          }
        }
      }
    }

    throw new NotFoundException(`No product found matching barcode "${code}"`);
  }

  /**
   * Associate or register a new barcode on an existing product or variant.
   */
  async registerBarcode(
    storeId: string,
    productId: string,
    barcode: string,
    opts?: { variantId?: string; setPrimary?: boolean },
  ) {
    const clean = barcode.trim();
    if (!clean) throw new BadRequestException('Barcode cannot be empty');

    const product = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.PRODUCTS, productId);
    if (!product || product.storeId !== storeId || product.deletedAt) {
      throw new NotFoundException('Product not found');
    }

    const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (opts?.variantId && Array.isArray(product.variants)) {
      patch.variants = product.variants.map((v: any) =>
        String(v.id || v.sku) === opts.variantId ? { ...v, barcode: clean } : v,
      );
    } else {
      const existingList: string[] = Array.isArray(product.barcodes) ? [...product.barcodes] : [];
      if (!existingList.includes(clean)) existingList.push(clean);
      patch.barcodes = existingList;
      if (opts?.setPrimary || !product.barcode) {
        patch.barcode = clean;
      }
    }

    await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCTS, product.id, patch);
    await this.invalidateStorefrontCache();
    return this.firestore.getById(FIRESTORE_COLLECTIONS.PRODUCTS, product.id);
  }

  /**
   * Resolves unit conversion factor, variant pricing, and available stock for a product.
   */
  resolveProductPricingAndStock(
    product: Record<string, any>,
    opts: {
      variantId?: string | null;
      unitOfMeasure?: string | null;
      quantity: number;
      branchId?: string | null;
      enforceBranchInventory?: boolean;
    },
  ): ResolvedProductLine {
    let variant: Record<string, any> | null = null;
    if (opts.variantId && Array.isArray(product.variants)) {
      variant =
        product.variants.find(
          (v: any) => String(v?.id || v?.sku || '') === String(opts.variantId),
        ) || null;
    }

    const baseUnit = String(product.unitOfMeasure || 'piece').trim();
    const requestedUnit = String(opts.unitOfMeasure || baseUnit).trim();
    let conversionFactor = 1;
    let unitPriceOverride: number | null = null;

    if (requestedUnit.toLowerCase() !== baseUnit.toLowerCase() && Array.isArray(product.unitConversions)) {
      const match = (product.unitConversions as UnitConversionDef[]).find(
        (u) => String(u?.unit || '').trim().toLowerCase() === requestedUnit.toLowerCase(),
      );
      if (!match || !Number.isFinite(Number(match.factor)) || Number(match.factor) <= 0) {
        throw new BadRequestException(
          `Unit "${requestedUnit}" is not configured for product "${product.name}"`,
        );
      }
      conversionFactor = Number(match.factor);
      if (typeof match.price === 'number' && match.price >= 0) {
        unitPriceOverride = match.price;
      }
    }

    const basePrice =
      variant && typeof variant.price === 'number' && variant.price >= 0
        ? Number(variant.price)
        : Number(product.price || 0);
    const promoPct = Number(product.promoDiscountPercent || 0);
    const effectiveBasePrice =
      promoPct > 0 ? Math.round(basePrice * (1 - promoPct / 100) * 100) / 100 : basePrice;

    const catalogUnitPrice =
      unitPriceOverride !== null
        ? unitPriceOverride
        : Math.round(effectiveBasePrice * conversionFactor * 100) / 100;

    const baseUnitQuantity = Math.round(opts.quantity * conversionFactor * 1000) / 1000;

    let availableQty = Number(product.stockQty || 0);
    if (variant && typeof variant.stockQty === 'number') {
      availableQty = Number(variant.stockQty);
    }
    if (
      opts.enforceBranchInventory &&
      opts.branchId &&
      product.branchStock &&
      typeof product.branchStock === 'object' &&
      opts.branchId in product.branchStock
    ) {
      availableQty = Number(product.branchStock[opts.branchId] || 0);
    }

    const rawCost =
      variant && typeof variant.costPrice === 'number'
        ? Number(variant.costPrice)
        : typeof product.costPrice === 'number'
          ? Number(product.costPrice)
          : null;

    return {
      product,
      variant,
      unitOfMeasure: requestedUnit,
      conversionFactor,
      baseUnitQuantity,
      catalogUnitPrice,
      costPrice: rawCost !== null ? Math.round(rawCost * conversionFactor * 100) / 100 : null,
      availableQty,
    };
  }

  /**
   * Builds an immutable `InventoryMovement` ledger record inside a Firestore transaction.
   */
  recordMovementInTx(
    tx: admin.firestore.Transaction,
    params: {
      storeId: string;
      branchId?: string | null;
      productId: string;
      variantId?: string | null;
      type:
        | 'POS_SALE'
        | 'POS_RETURN'
        | 'POS_EXCHANGE'
        | 'POS_VOID'
        | 'DAMAGED'
        | 'QUARANTINE'
        | 'ADJUSTMENT'
        | 'RECEIVING'
        | 'STOCK_COUNT'
        | 'TRANSFER_OUT'
        | 'TRANSFER_IN';
      quantityDelta: number;
      unitOfMeasure: string;
      qtyBefore: number;
      qtyAfter: number;
      referenceId: string;
      referenceType: string;
      employeeId: string;
      reason: string;
      createdAt: string;
    },
  ) {
    const movRef = this.firestore.collection(FIRESTORE_COLLECTIONS.INVENTORY_MOVEMENTS).doc();
    tx.set(movRef, {
      id: movRef.id,
      ...params,
      branchId: params.branchId || null,
      variantId: params.variantId || null,
    });
  }

  async listMovements(storeId: string, opts?: { productId?: string; branchId?: string; limit?: number }) {
    const filters: Array<{ field: string; op: FirebaseFirestore.WhereFilterOp; value: unknown }> = [
      { field: 'storeId', op: '==', value: storeId },
    ];
    if (opts?.productId) {
      filters.push({ field: 'productId', op: '==', value: opts.productId });
    }
    const items = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.INVENTORY_MOVEMENTS, {
      filters,
      limit: opts?.limit || 100,
    });
    const filtered = opts?.branchId
      ? items.filter((m) => String(m.branchId || '') === opts.branchId)
      : items;
    return filtered.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async invalidateStorefrontCache() {
    if (this.cache) {
      await this.cache.delByPrefix('storefront:');
    }
  }

  /**
   * Authoritative transactional stock mutation used by scan-driven inventory operations:
   * adjustment, receiving intake, stock count reconciliation, and inter-branch transfers.
   */
  async executeInventoryOperation(
    storeId: string,
    params: {
      operation: 'ADJUSTMENT' | 'DAMAGED' | 'QUARANTINE' | 'RECEIVING' | 'STOCK_COUNT' | 'TRANSFER';
      items: Array<{
        productId: string;
        variantId?: string | null;
        quantity: number; // Delta for ADJUSTMENT/DAMAGED/QUARANTINE; positive qty for RECEIVING/TRANSFER; exact counted qty for STOCK_COUNT
        expectedQuantity?: number;
      }>;
      branchId?: string | null;
      destinationBranchId?: string | null;
      referenceId?: string;
      reason?: string;
      employeeId: string;
    },
  ) {
    if (!Array.isArray(params.items) || params.items.length === 0) {
      throw new BadRequestException('At least one inventory item is required.');
    }
    if (params.operation === 'TRANSFER') {
      if (!params.branchId || !params.destinationBranchId) {
        throw new BadRequestException('Source branchId and destinationBranchId are required for transfer.');
      }
      if (params.branchId === params.destinationBranchId) {
        throw new BadRequestException('Source and destination branches must be different.');
      }
    }

    const now = new Date().toISOString();
    const refId = params.referenceId || `inv_${Date.now()}`;
    const results: Array<{
      productId: string;
      variantId: string | null;
      qtyBefore: number;
      qtyAfter: number;
      delta: number;
      variance?: number;
    }> = [];

    await this.firestore.runTransaction(async (tx) => {
      for (const item of params.items) {
        const prodRef = this.firestore.collection(FIRESTORE_COLLECTIONS.PRODUCTS).doc(item.productId);
        const snap = await tx.get(prodRef);
        const product = snap.data() as Record<string, any> | undefined;
        if (!snap.exists || !product || product.storeId !== storeId || product.deletedAt) {
          throw new NotFoundException(`Product "${item.productId}" not found.`);
        }

        const variantId = item.variantId || null;
        let variants: Array<Record<string, any>> | null = Array.isArray(product.variants)
          ? [...product.variants]
          : null;
        let variantIdx = -1;
        if (variantId && variants) {
          variantIdx = variants.findIndex(
            (v) => String(v?.id || v?.sku || '') === String(variantId),
          );
          if (variantIdx < 0) {
            throw new NotFoundException(`Variant "${variantId}" not found on product "${product.name}".`);
          }
        }

        const currentStock =
          variantIdx >= 0 && variants && typeof variants[variantIdx].stockQty === 'number'
            ? Number(variants[variantIdx].stockQty)
            : Number(product.stockQty || 0);

        const branchStock: Record<string, number> =
          product.branchStock && typeof product.branchStock === 'object'
            ? { ...product.branchStock }
            : {};

        if (params.operation === 'TRANSFER') {
          const transferQty = Math.abs(Number(item.quantity || 0));
          if (transferQty <= 0) {
            throw new BadRequestException('Transfer quantity must be greater than 0.');
          }
          const srcBefore = Number(branchStock[params.branchId!] ?? currentStock);
          if (srcBefore < transferQty) {
            throw new BadRequestException(
              `Insufficient stock in source branch for "${product.name}" (available: ${srcBefore}).`,
            );
          }
          const dstBefore = Number(branchStock[params.destinationBranchId!] ?? 0);
          branchStock[params.branchId!] = srcBefore - transferQty;
          branchStock[params.destinationBranchId!] = dstBefore + transferQty;

          tx.update(prodRef, { branchStock, updatedAt: now });
          this.recordMovementInTx(tx, {
            storeId,
            branchId: params.branchId,
            productId: item.productId,
            variantId,
            type: 'TRANSFER_OUT',
            quantityDelta: -transferQty,
            unitOfMeasure: String(product.unitOfMeasure || 'piece'),
            qtyBefore: srcBefore,
            qtyAfter: srcBefore - transferQty,
            referenceId: refId,
            referenceType: 'BRANCH_TRANSFER',
            employeeId: params.employeeId,
            reason: params.reason || `Transfer to branch ${params.destinationBranchId}`,
            createdAt: now,
          });
          this.recordMovementInTx(tx, {
            storeId,
            branchId: params.destinationBranchId,
            productId: item.productId,
            variantId,
            type: 'TRANSFER_IN',
            quantityDelta: transferQty,
            unitOfMeasure: String(product.unitOfMeasure || 'piece'),
            qtyBefore: dstBefore,
            qtyAfter: dstBefore + transferQty,
            referenceId: refId,
            referenceType: 'BRANCH_TRANSFER',
            employeeId: params.employeeId,
            reason: params.reason || `Transfer from branch ${params.branchId}`,
            createdAt: now,
          });

          results.push({
            productId: item.productId,
            variantId,
            qtyBefore: srcBefore,
            qtyAfter: srcBefore - transferQty,
            delta: -transferQty,
          });
          continue;
        }

        let delta = 0;
        let nextStock = currentStock;
        if (params.operation === 'STOCK_COUNT') {
          nextStock = Math.max(0, Number(item.quantity || 0));
          delta = nextStock - currentStock;
        } else if (params.operation === 'RECEIVING') {
          delta = Math.abs(Number(item.quantity || 0));
          nextStock = currentStock + delta;
        } else if (params.operation === 'DAMAGED' || params.operation === 'QUARANTINE') {
          delta = -Math.abs(Number(item.quantity || 0));
          nextStock = Math.max(0, currentStock + delta);
        } else {
          delta = Number(item.quantity || 0);
          nextStock = Math.max(0, currentStock + delta);
        }

        const patch: Record<string, unknown> = { updatedAt: now };
        if (variantIdx >= 0 && variants) {
          variants[variantIdx] = { ...variants[variantIdx], stockQty: nextStock };
          patch.variants = variants;
          patch.stockQty = variants.reduce((sum, v) => sum + Number(v.stockQty || 0), 0);
        } else {
          patch.stockQty = nextStock;
        }

        if (params.operation === 'DAMAGED') {
          patch.damagedStockQty = Number(product.damagedStockQty || 0) + Math.abs(delta);
        }

        if (params.branchId) {
          const prevBranchQty = Number(branchStock[params.branchId] ?? currentStock);
          branchStock[params.branchId] = Math.max(0, prevBranchQty + delta);
          patch.branchStock = branchStock;
        }

        tx.update(prodRef, patch);
        this.recordMovementInTx(tx, {
          storeId,
          branchId: params.branchId || null,
          productId: item.productId,
          variantId,
          type: params.operation,
          quantityDelta: delta,
          unitOfMeasure: String(product.unitOfMeasure || 'piece'),
          qtyBefore: currentStock,
          qtyAfter: nextStock,
          referenceId: refId,
          referenceType: params.operation,
          employeeId: params.employeeId,
          reason: params.reason || `${params.operation} via barcode scan`,
          createdAt: now,
        });

        results.push({
          productId: item.productId,
          variantId,
          qtyBefore: currentStock,
          qtyAfter: nextStock,
          delta,
          ...(typeof item.expectedQuantity === 'number'
            ? { variance: Number(item.quantity) - item.expectedQuantity }
            : {}),
        });
      }
    });

    await this.invalidateStorefrontCache();
    return { referenceId: refId, operation: params.operation, items: results, processedAt: now };
  }
}
