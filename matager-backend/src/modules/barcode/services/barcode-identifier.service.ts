import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import {
  BarcodeActor,
  BarcodeEntityType,
  BarcodeFormat,
  BarcodeIdentifierRecord,
} from '../barcode.types';
import {
  AssignBarcodeDto,
  GenerateBarcodeDto,
  GenerateQrDto,
  UpdateBarcodeIdentifierDto,
} from '../dto/barcode.dto';
import {
  buildSignedQrToken,
  generateValidBarcodeValue,
  normalizeCode,
  validateBarcodeValue,
  verifySignedQrToken,
} from '../utils/barcode-validator.util';

@Injectable()
export class BarcodeIdentifierService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly config: ConfigService,
    @Optional() private readonly cache?: CacheService,
  ) {}

  private async writeAudit(
    storeId: string,
    actor: BarcodeActor,
    action: string,
    entityId: string,
    details: { previousValues?: unknown; newValues?: unknown; reason?: string },
  ) {
    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      storeId,
      branchId: actor.branchId || null,
      terminalId: actor.terminalId || null,
      employeeId: actor.employeeId || null,
      userId: actor.userId || null,
      actorId: actor.actorId,
      actorName: actor.actorName,
      actorRole: actor.actorRole,
      action,
      entityType: 'BarcodeIdentifier',
      entityId,
      previousValues: details.previousValues ?? null,
      newValues: details.newValues ?? null,
      reason: details.reason ?? null,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * Checks whether `normalizedCode` is already assigned to any ACTIVE identifier or product/variant
   * within the same tenant (`storeId`).
   */
  async assertUniqueInStore(
    storeId: string,
    normalizedCode: string,
    excludeIdentifierId?: string,
  ): Promise<void> {
    const lower = normalizedCode.toLowerCase();
    const existing = await this.firestore.query<BarcodeIdentifierRecord>(
      FIRESTORE_COLLECTIONS.BARCODE_IDENTIFIERS,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'normalizedCode', op: '==', value: normalizedCode },
        ],
        limit: 10,
      },
    );

    const activeConflict = existing.find(
      (rec) => rec.status === 'ACTIVE' && rec.id !== excludeIdentifierId,
    );
    if (activeConflict) {
      throw new ConflictException(
        `Barcode "${normalizedCode}" is already assigned to ${activeConflict.entityType} (${activeConflict.entityId}) in this store.`,
      );
    }

    // Also guard against legacy Product/Variant barcodes not yet indexed in BarcodeIdentifier
    const products = await this.firestore.query<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.PRODUCTS,
      {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 1000,
      },
    );

    for (const p of products) {
      if (p.deletedAt) continue;
      const pid = String(p.id || '');
      const pBarcode = String(p.barcode || '').trim().toLowerCase();
      const pBarcodes = Array.isArray(p.barcodes)
        ? (p.barcodes as string[]).map((b) => String(b || '').trim().toLowerCase())
        : [];

      if (pBarcode === lower || pBarcodes.includes(lower)) {
        const sameRegistered = existing.find(
          (r) => r.id === excludeIdentifierId && (r.productId === pid || r.entityId === pid),
        );
        if (!sameRegistered) {
          throw new ConflictException(
            `Barcode "${normalizedCode}" is already in use by product "${String(p.name || pid)}".`,
          );
        }
      }

      if (Array.isArray(p.variants)) {
        for (const v of p.variants as Array<Record<string, unknown>>) {
          if (String(v?.barcode || '').trim().toLowerCase() === lower) {
            const vid = String(v?.id || v?.sku || '');
            const sameRegistered = existing.find(
              (r) => r.id === excludeIdentifierId && r.variantId === vid,
            );
            if (!sameRegistered) {
              throw new ConflictException(
                `Barcode "${normalizedCode}" is already in use by variant "${vid}" of product "${String(p.name || pid)}".`,
              );
            }
          }
        }
      }
    }
  }

  /**
   * Synchronizes active barcode identifiers onto the underlying `Product` document
   * to maintain 100% backward compatibility with POS, storefront search, and catalog APIs.
   */
  private async syncProductBarcodes(
    storeId: string,
    productId: string,
    opts: {
      addCode?: string;
      removeCode?: string;
      variantId?: string | null;
      unitOfMeasure?: string | null;
      setPrimary?: boolean;
    },
  ): Promise<void> {
    const product = await this.firestore.getById<Record<string, unknown>>(
      FIRESTORE_COLLECTIONS.PRODUCTS,
      productId,
    );
    if (!product || product.storeId !== storeId || product.deletedAt) return;

    const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };

    if (opts.variantId && Array.isArray(product.variants)) {
      patch.variants = (product.variants as Array<Record<string, unknown>>).map((v) => {
        const matches = String(v?.id || v?.sku || '') === String(opts.variantId);
        if (!matches) return v;
        if (opts.addCode) return { ...v, barcode: opts.addCode };
        if (opts.removeCode && String(v?.barcode || '') === opts.removeCode) {
          return { ...v, barcode: '' };
        }
        return v;
      });
    } else if (opts.unitOfMeasure && Array.isArray(product.unitConversions)) {
      patch.unitConversions = (product.unitConversions as Array<Record<string, unknown>>).map((uc) => {
        const matches =
          String(uc?.unit || '').trim().toLowerCase() === opts.unitOfMeasure!.trim().toLowerCase();
        if (!matches) return uc;
        if (opts.addCode) return { ...uc, barcode: opts.addCode };
        if (opts.removeCode && String(uc?.barcode || '') === opts.removeCode) {
          return { ...uc, barcode: '' };
        }
        return uc;
      });
    } else {
      const currentList: string[] = Array.isArray(product.barcodes)
        ? [...(product.barcodes as string[])]
        : [];
      if (opts.addCode && !currentList.includes(opts.addCode)) {
        currentList.push(opts.addCode);
      }
      if (opts.removeCode) {
        const idx = currentList.indexOf(opts.removeCode);
        if (idx >= 0) currentList.splice(idx, 1);
      }
      patch.barcodes = currentList;

      if (opts.addCode && (opts.setPrimary || !product.barcode)) {
        patch.barcode = opts.addCode;
      } else if (opts.removeCode && String(product.barcode || '') === opts.removeCode) {
        patch.barcode = currentList[0] || '';
      }
    }

    await this.firestore.update(FIRESTORE_COLLECTIONS.PRODUCTS, productId, patch);
    if (this.cache) {
      await this.cache.delByPrefix('storefront:');
    }
  }

  private async verifyEntityBelongsToStore(
    storeId: string,
    entityType: BarcodeEntityType,
    entityId: string,
    productId?: string,
    variantId?: string,
  ): Promise<void> {
    if (entityType === 'STORE') {
      if (entityId !== storeId) {
        throw new BadRequestException('Store entityId must match the active store.');
      }
      return;
    }

    if (entityType === 'PRODUCT' || entityType === 'VARIANT' || entityType === 'UNIT_CONVERSION' || entityType === 'INVENTORY') {
      const pid = productId || entityId;
      const product = await this.firestore.getById<Record<string, unknown>>(
        FIRESTORE_COLLECTIONS.PRODUCTS,
        pid,
      );
      if (!product || product.storeId !== storeId || product.deletedAt) {
        throw new NotFoundException(`Product "${pid}" not found in this store.`);
      }
      if (entityType === 'VARIANT') {
        const vid = variantId || entityId;
        const variants = Array.isArray(product.variants)
          ? (product.variants as Array<Record<string, unknown>>)
          : [];
        const found = variants.some((v) => String(v?.id || v?.sku || '') === String(vid));
        if (!found) {
          throw new NotFoundException(`Variant "${vid}" not found on product "${pid}".`);
        }
      }
      return;
    }

    if (entityType === 'ORDER' || entityType === 'SHIPMENT' || entityType === 'RETURN') {
      const tx = await this.firestore.getById<Record<string, unknown>>(
        FIRESTORE_COLLECTIONS.TRANSACTIONS,
        entityId,
      );
      if (!tx || tx.storeId !== storeId) {
        throw new NotFoundException(`Order/Transaction "${entityId}" not found in this store.`);
      }
    }
  }

  async listIdentifiers(
    storeId: string,
    filters?: {
      entityType?: BarcodeEntityType;
      entityId?: string;
      productId?: string;
      status?: 'ACTIVE' | 'INACTIVE' | 'REVOKED';
      kind?: 'BARCODE' | 'QR';
      limit?: number;
    },
  ): Promise<BarcodeIdentifierRecord[]> {
    const queryFilters: Array<{ field: string; op: FirebaseFirestore.WhereFilterOp; value: unknown }> = [
      { field: 'storeId', op: '==', value: storeId },
    ];
    if (filters?.productId) {
      queryFilters.push({ field: 'productId', op: '==', value: filters.productId });
    } else if (filters?.entityId) {
      queryFilters.push({ field: 'entityId', op: '==', value: filters.entityId });
    }

    const records = await this.firestore.query<BarcodeIdentifierRecord>(
      FIRESTORE_COLLECTIONS.BARCODE_IDENTIFIERS,
      {
        filters: queryFilters,
        limit: filters?.limit || 200,
      },
    );

    return records
      .filter((r) => {
        if (filters?.entityType && r.entityType !== filters.entityType) return false;
        if (filters?.status && r.status !== filters.status) return false;
        if (filters?.kind && r.kind !== filters.kind) return false;
        return true;
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async assignIdentifier(
    storeId: string,
    dto: AssignBarcodeDto,
    actor: BarcodeActor,
  ): Promise<BarcodeIdentifierRecord> {
    const validation = validateBarcodeValue(dto.code, dto.format);
    if (!validation.valid) {
      throw new BadRequestException(validation.error);
    }

    const resolvedProductId =
      dto.productId ||
      (dto.entityType === 'PRODUCT' || dto.entityType === 'INVENTORY' ? dto.entityId : null);
    const resolvedVariantId =
      dto.variantId || (dto.entityType === 'VARIANT' ? dto.entityId : null);

    await this.verifyEntityBelongsToStore(
      storeId,
      dto.entityType,
      dto.entityId,
      resolvedProductId || undefined,
      resolvedVariantId || undefined,
    );

    await this.assertUniqueInStore(storeId, validation.normalizedCode);

    const now = new Date().toISOString();
    const isPrimary = dto.setPrimary !== false;

    const created = await this.firestore.create<Omit<BarcodeIdentifierRecord, 'id'>>(
      FIRESTORE_COLLECTIONS.BARCODE_IDENTIFIERS,
      {
        storeId,
        code: validation.normalizedCode,
        normalizedCode: validation.normalizedCode,
        kind: dto.format === 'QR' ? 'QR' : 'BARCODE',
        format: dto.format,
        source: dto.source || 'MANUAL',
        entityType: dto.entityType,
        entityId: dto.entityId,
        productId: resolvedProductId,
        variantId: resolvedVariantId,
        unitOfMeasure: dto.unitOfMeasure || null,
        isPrimary,
        status: 'ACTIVE',
        qrPayload: dto.format === 'QR' ? validation.normalizedCode : null,
        qrMode: null,
        expiresAt: null,
        createdBy: actor.actorId,
        createdByName: actor.actorName,
        createdAt: now,
        updatedAt: now,
      },
    );

    if (resolvedProductId && dto.format !== 'QR') {
      await this.syncProductBarcodes(storeId, resolvedProductId, {
        addCode: validation.normalizedCode,
        variantId: resolvedVariantId,
        unitOfMeasure: dto.unitOfMeasure || null,
        setPrimary: isPrimary,
      });
    }

    await this.writeAudit(storeId, actor, 'BARCODE_ASSIGNED', created.id, {
      newValues: {
        code: created.code,
        format: created.format,
        source: created.source,
        entityType: created.entityType,
        entityId: created.entityId,
        variantId: created.variantId,
      },
    });

    return created;
  }

  async generateBarcodeForEntity(
    storeId: string,
    dto: GenerateBarcodeDto,
    actor: BarcodeActor,
  ): Promise<BarcodeIdentifierRecord> {
    let candidate = '';
    for (let attempt = 0; attempt < 10; attempt++) {
      const value = generateValidBarcodeValue(dto.format, { prefix: dto.prefix });
      try {
        await this.assertUniqueInStore(storeId, value);
        candidate = value;
        break;
      } catch (err) {
        if (!(err instanceof ConflictException)) throw err;
      }
    }

    if (!candidate) {
      throw new ConflictException('Unable to generate a unique barcode after 10 attempts.');
    }

    return this.assignIdentifier(
      storeId,
      {
        code: candidate,
        format: dto.format,
        entityType: dto.entityType,
        entityId: dto.entityId,
        productId: dto.productId,
        variantId: dto.variantId,
        unitOfMeasure: dto.unitOfMeasure,
        source: 'GENERATED',
        setPrimary: dto.setPrimary ?? true,
      },
      actor,
    );
  }

  async generateQrForEntity(
    storeId: string,
    dto: GenerateQrDto,
    actor: BarcodeActor,
  ): Promise<BarcodeIdentifierRecord> {
    const mode = dto.mode || 'SIGNED_TOKEN';
    const resolvedProductId =
      dto.productId ||
      (dto.entityType === 'PRODUCT' || dto.entityType === 'INVENTORY' ? dto.entityId : null);
    const resolvedVariantId =
      dto.variantId || (dto.entityType === 'VARIANT' ? dto.entityId : null);

    await this.verifyEntityBelongsToStore(
      storeId,
      dto.entityType,
      dto.entityId,
      resolvedProductId || undefined,
      resolvedVariantId || undefined,
    );

    // Reuse existing active QR of same mode unless forceRegenerate is requested
    if (!dto.forceRegenerate) {
      const existing = await this.listIdentifiers(storeId, {
        entityType: dto.entityType,
        entityId: dto.entityId,
        status: 'ACTIVE',
        kind: 'QR',
      });
      const reusable = existing.find(
        (r) =>
          r.qrMode === mode &&
          (!r.expiresAt || new Date(r.expiresAt).getTime() > Date.now() + 60_000),
      );
      if (reusable) return reusable;
    }

    let qrPayload: string;
    let expiresAt: string | null = null;

    if (mode === 'STOREFRONT_URL') {
      const store = await this.firestore.getById<Record<string, unknown>>(
        FIRESTORE_COLLECTIONS.STORES,
        storeId,
      );
      const slug = String(store?.subdomain || store?.legacyId || storeId);
      const baseOrigin = (
        this.config.get<string>('FRONTEND_URL') ||
        this.config.get<string>('APP_URL') ||
        'https://matager.eg'
      ).replace(/\/$/, '');

      if (dto.entityType === 'STORE') {
        qrPayload = `${baseOrigin}/store/${encodeURIComponent(slug)}`;
      } else if (dto.entityType === 'PRODUCT' || dto.entityType === 'VARIANT') {
        const pid = resolvedProductId || dto.entityId;
        const variantParam = resolvedVariantId
          ? `?variant=${encodeURIComponent(resolvedVariantId)}`
          : '';
        qrPayload = `${baseOrigin}/store/${encodeURIComponent(slug)}/products/${encodeURIComponent(pid)}${variantParam}`;
      } else {
        throw new BadRequestException(
          `STOREFRONT_URL QR mode is supported for STORE, PRODUCT, and VARIANT entities only.`,
        );
      }
    } else {
      qrPayload = buildSignedQrToken({
        storeId,
        entityType: dto.entityType,
        entityId: dto.entityId,
        productId: resolvedProductId || undefined,
        variantId: resolvedVariantId || undefined,
        expiresInSeconds: dto.expiresInSeconds,
      });
      if (dto.expiresInSeconds) {
        expiresAt = new Date(Date.now() + dto.expiresInSeconds * 1000).toISOString();
      }
    }

    const now = new Date().toISOString();
    const created = await this.firestore.create<Omit<BarcodeIdentifierRecord, 'id'>>(
      FIRESTORE_COLLECTIONS.BARCODE_IDENTIFIERS,
      {
        storeId,
        code: qrPayload,
        normalizedCode: qrPayload,
        kind: 'QR',
        format: 'QR',
        source: 'GENERATED',
        entityType: dto.entityType,
        entityId: dto.entityId,
        productId: resolvedProductId,
        variantId: resolvedVariantId,
        unitOfMeasure: null,
        isPrimary: false,
        status: 'ACTIVE',
        qrPayload,
        qrMode: mode,
        expiresAt,
        createdBy: actor.actorId,
        createdByName: actor.actorName,
        createdAt: now,
        updatedAt: now,
      },
    );

    await this.writeAudit(storeId, actor, 'QR_GENERATED', created.id, {
      newValues: {
        entityType: created.entityType,
        entityId: created.entityId,
        qrMode: mode,
        expiresAt,
      },
    });

    return created;
  }

  verifySignedQr(storeId: string, token: string) {
    return verifySignedQrToken(token, storeId);
  }

  async updateIdentifier(
    storeId: string,
    identifierId: string,
    dto: UpdateBarcodeIdentifierDto,
    actor: BarcodeActor,
  ): Promise<BarcodeIdentifierRecord> {
    const existing = await this.firestore.getById<BarcodeIdentifierRecord>(
      FIRESTORE_COLLECTIONS.BARCODE_IDENTIFIERS,
      identifierId,
    );
    if (!existing || existing.storeId !== storeId) {
      throw new NotFoundException('Barcode identifier not found.');
    }

    const nextFormat = dto.format || existing.format;
    const nextRaw = dto.code ?? existing.code;
    const validation = validateBarcodeValue(nextRaw, nextFormat);
    if (!validation.valid) {
      throw new BadRequestException(validation.error);
    }

    if (validation.normalizedCode !== existing.normalizedCode) {
      await this.assertUniqueInStore(storeId, validation.normalizedCode, existing.id);
    }

    const now = new Date().toISOString();
    const patch: Partial<BarcodeIdentifierRecord> = {
      code: validation.normalizedCode,
      normalizedCode: validation.normalizedCode,
      format: nextFormat,
      isPrimary: dto.isPrimary ?? existing.isPrimary,
      updatedAt: now,
    };

    await this.firestore.update(FIRESTORE_COLLECTIONS.BARCODE_IDENTIFIERS, existing.id, patch);

    if (existing.productId && existing.kind === 'BARCODE') {
      if (validation.normalizedCode !== existing.normalizedCode) {
        await this.syncProductBarcodes(storeId, existing.productId, {
          removeCode: existing.code,
          addCode: validation.normalizedCode,
          variantId: existing.variantId,
          unitOfMeasure: existing.unitOfMeasure,
          setPrimary: patch.isPrimary,
        });
      } else if (dto.isPrimary) {
        await this.syncProductBarcodes(storeId, existing.productId, {
          addCode: existing.code,
          variantId: existing.variantId,
          unitOfMeasure: existing.unitOfMeasure,
          setPrimary: true,
        });
      }
    }

    await this.writeAudit(storeId, actor, 'BARCODE_UPDATED', existing.id, {
      previousValues: { code: existing.code, format: existing.format, isPrimary: existing.isPrimary },
      newValues: { code: patch.code, format: patch.format, isPrimary: patch.isPrimary },
      reason: dto.reason,
    });

    return { ...existing, ...patch };
  }

  async deactivateIdentifier(
    storeId: string,
    identifierId: string,
    reason: string | undefined,
    actor: BarcodeActor,
  ): Promise<BarcodeIdentifierRecord> {
    const existing = await this.firestore.getById<BarcodeIdentifierRecord>(
      FIRESTORE_COLLECTIONS.BARCODE_IDENTIFIERS,
      identifierId,
    );
    if (!existing || existing.storeId !== storeId) {
      throw new NotFoundException('Barcode identifier not found.');
    }

    const now = new Date().toISOString();
    const patch: Partial<BarcodeIdentifierRecord> = {
      status: 'INACTIVE',
      isPrimary: false,
      deactivatedAt: now,
      deactivatedBy: actor.actorId,
      deactivationReason: reason || null,
      updatedAt: now,
    };

    await this.firestore.update(FIRESTORE_COLLECTIONS.BARCODE_IDENTIFIERS, existing.id, patch);

    if (existing.productId && existing.kind === 'BARCODE') {
      await this.syncProductBarcodes(storeId, existing.productId, {
        removeCode: existing.code,
        variantId: existing.variantId,
        unitOfMeasure: existing.unitOfMeasure,
      });
    }

    await this.writeAudit(storeId, actor, 'BARCODE_DEACTIVATED', existing.id, {
      previousValues: { code: existing.code, status: existing.status },
      newValues: { status: 'INACTIVE' },
      reason,
    });

    return { ...existing, ...patch };
  }

  async getEntityHistory(storeId: string, entityId: string) {
    const [identifiers, audits] = await Promise.all([
      this.listIdentifiers(storeId, { entityId, limit: 100 }),
      this.firestore.query<Record<string, unknown>>(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 200,
      }),
    ]);

    const idSet = new Set(identifiers.map((i) => i.id));
    const relatedAudits = audits
      .filter(
        (a) =>
          a.entityType === 'BarcodeIdentifier' &&
          (idSet.has(String(a.entityId || '')) || String(a.entityId || '') === entityId),
      )
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    return { identifiers, history: relatedAudits };
  }

  /**
   * Direct lookup by normalized code inside `BarcodeIdentifier` collection (tenant-scoped).
   */
  async findActiveByCode(
    storeId: string,
    rawCode: string,
  ): Promise<BarcodeIdentifierRecord | null> {
    const trimmed = normalizeCode(rawCode);
    if (!trimmed) return null;
    const matches = await this.firestore.query<BarcodeIdentifierRecord>(
      FIRESTORE_COLLECTIONS.BARCODE_IDENTIFIERS,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'normalizedCode', op: '==', value: trimmed },
        ],
        limit: 5,
      },
    );
    return matches.find((m) => m.status === 'ACTIVE') || null;
  }
}
