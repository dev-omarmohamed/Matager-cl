import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { BarcodeGeneratorService } from './services/barcode-generator.service';
import { BarcodeIdentifierService } from './services/barcode-identifier.service';
import { ScanProcessorService } from './services/scan-processor.service';
import { ScannerPairingService } from './services/scanner-pairing.service';
import {
  buildSignedQrToken,
  computeGs1CheckDigit,
  detectBarcodeFormat,
  generateValidBarcodeValue,
  validateBarcodeValue,
  verifySignedQrToken,
} from './utils/barcode-validator.util';
import { ONE_D_BARCODE_FORMATS } from './barcode.types';

/**
 * In-memory Firestore mock supporting create, getById, update, delete, query, and runTransaction.
 */
function createMockFirestore() {
  const store = new Map<string, Map<string, Record<string, any>>>();
  let seq = 1;

  const ensureCol = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name)!;
  };

  return {
    _store: store,
    create: jest.fn(async (col: string, data: Record<string, any>, customId?: string) => {
      const id = customId || `${col}_${seq++}`;
      const record = { id, ...data };
      ensureCol(col).set(id, record);
      return record;
    }),
    getById: jest.fn(async (col: string, id: string) => {
      return ensureCol(col).get(id) || null;
    }),
    update: jest.fn(async (col: string, id: string, patch: Record<string, any>) => {
      const existing = ensureCol(col).get(id) || { id };
      const updated = { ...existing, ...patch };
      ensureCol(col).set(id, updated);
      return updated;
    }),
    delete: jest.fn(async (col: string, id: string) => {
      ensureCol(col).delete(id);
    }),
    query: jest.fn(async (col: string, opts?: { filters?: Array<{ field: string; op: string; value: any }>; limit?: number }) => {
      let items = Array.from(ensureCol(col).values());
      if (opts?.filters) {
        for (const f of opts.filters) {
          if (f.op === '==') {
            items = items.filter((item) => item[f.field] === f.value);
          }
        }
      }
      return opts?.limit ? items.slice(0, opts.limit) : items;
    }),
  };
}

function createMockCache() {
  const map = new Map<string, any>();
  const rl = new Map<string, number>();
  return {
    get: jest.fn(async (k: string) => map.get(k) ?? null),
    set: jest.fn(async (k: string, v: any) => {
      map.set(k, v);
    }),
    del: jest.fn(async (k: string) => {
      map.delete(k);
    }),
    delByPrefix: jest.fn(async () => undefined),
    checkRateLimit: jest.fn(async (key: string, limit: number) => {
      const next = (rl.get(key) || 0) + 1;
      rl.set(key, next);
      return { allowed: next <= limit, remaining: Math.max(0, limit - next) };
    }),
  };
}

const ACTOR = {
  actorId: 'user_1',
  actorName: 'Ahmed Merchant',
  actorRole: 'STORE_OWNER',
  userId: 'user_1',
};

describe('Centralized Barcode & QR System', () => {
  describe('A. Barcode Generation, Format Validation & Checksums', () => {
    it.each(ONE_D_BARCODE_FORMATS)('generates and validates a valid %s barcode', (format) => {
      const generated = generateValidBarcodeValue(format);
      const result = validateBarcodeValue(generated, format);
      expect(result.valid).toBe(true);
      expect(result.normalizedCode).toBe(generated);
    });

    it('rejects EAN-13 with invalid check digit and reports expected digit', () => {
      const valid = generateValidBarcodeValue('EAN13');
      const badLast = String((Number(valid[12]) + 1) % 10);
      const invalid = valid.slice(0, 12) + badLast;
      const res = validateBarcodeValue(invalid, 'EAN13');
      expect(res.valid).toBe(false);
      expect(res.error).toContain(`expected ${computeGs1CheckDigit(valid.slice(0, 12))}`);
    });

    it('validates UPC-A, EAN-8, UPC-E, ITF-14, Code 39, Code 128, and GS1-128', () => {
      expect(validateBarcodeValue('036000291452', 'UPCA').valid).toBe(true);
      expect(validateBarcodeValue('036000291459', 'UPCA').valid).toBe(false);
      expect(validateBarcodeValue('96385074', 'EAN8').valid).toBe(true);
      expect(validateBarcodeValue('ABC-1234', 'CODE39').valid).toBe(true);
      expect(validateBarcodeValue('abc-lowercase', 'CODE39').normalizedCode).toBe('ABC-LOWERCASE');
      expect(validateBarcodeValue('INVALID@CHAR', 'CODE39').valid).toBe(false);
      expect(validateBarcodeValue('(01)12001234567891(10)B01', 'GS1_128').valid).toBe(false);
      const validGs1 = generateValidBarcodeValue('GS1_128', { batch: 'LOT42' });
      expect(validateBarcodeValue(validGs1, 'GS1_128').valid).toBe(true);
    });

    it('auto-detects barcode and QR formats accurately', () => {
      expect(detectBarcodeFormat(generateValidBarcodeValue('EAN13'))).toBe('EAN13');
      expect(detectBarcodeFormat(generateValidBarcodeValue('UPCA'))).toBe('UPCA');
      expect(detectBarcodeFormat(generateValidBarcodeValue('ITF14'))).toBe('ITF14');
      expect(detectBarcodeFormat('https://matager.eg/store/demo/products/p1')).toBe('QR');
      expect(detectBarcodeFormat('MTG1.abc.def')).toBe('QR');
    });

    it('renders SVG and PNG images for all supported formats via bwip-js', async () => {
      const generator = new BarcodeGeneratorService();
      for (const format of ONE_D_BARCODE_FORMATS) {
        const code = generateValidBarcodeValue(format);
        const svg = generator.renderSvg({ code, format });
        expect(svg).toContain('<svg');
      }
      const qrPng = await generator.renderPng({
        code: 'https://matager.eg/store/demo',
        format: 'QR',
        ecLevel: 'H',
      });
      expect(Buffer.isBuffer(qrPng)).toBe(true);
      expect(qrPng.length).toBeGreaterThan(100);
    });
  });

  describe('B. Signed QR Codes & Tamper/Tenant Protection', () => {
    it('builds and verifies tenant-scoped signed QR tokens', () => {
      const token = buildSignedQrToken({
        storeId: 'store_A',
        entityType: 'ORDER',
        entityId: 'ord_99',
        expiresInSeconds: 300,
      });
      const ok = verifySignedQrToken(token, 'store_A');
      expect(ok.valid).toBe(true);
      expect(ok.payload?.t).toBe('ORDER');
      expect(ok.payload?.id).toBe('ord_99');

      // Cross-tenant check must fail
      const wrongTenant = verifySignedQrToken(token, 'store_B');
      expect(wrongTenant.valid).toBe(false);
      expect(wrongTenant.error).toContain('different store');

      // Tampered signature must fail
      const tampered = `${token.slice(0, -3)}XXX`;
      expect(verifySignedQrToken(tampered, 'store_A').valid).toBe(false);
    });

    it('rejects expired signed QR tokens', () => {
      const token = buildSignedQrToken({
        storeId: 'store_A',
        entityType: 'ORDER',
        entityId: 'ord_old',
        expiresInSeconds: -10,
      });
      const res = verifySignedQrToken(token, 'store_A');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('expired');
    });
  });

  describe('C. Identifier Registry, Variant Isolation & Duplicate Detection', () => {
    it('assigns product & variant barcodes, blocks duplicates in same tenant, allows in different tenant, and deactivates cleanly', async () => {
      const firestore = createMockFirestore();
      const cache = createMockCache();
      const config = { get: jest.fn(() => 'https://matager.eg') } as unknown as ConfigService;
      const service = new BarcodeIdentifierService(firestore as any, config, cache as any);

      await firestore.create(
        FIRESTORE_COLLECTIONS.PRODUCTS,
        {
          storeId: 'store_A',
          name: 'Cotton T-Shirt',
          sku: 'TSHIRT-1',
          price: 250,
          stockQty: 20,
          variants: [
            { id: 'var_red_s', name: 'Small / Red', sku: 'TS-RS', stockQty: 10 },
            { id: 'var_red_m', name: 'Medium / Red', sku: 'TS-RM', stockQty: 10 },
          ],
        },
        'prod_1',
      );
      await firestore.create(
        FIRESTORE_COLLECTIONS.PRODUCTS,
        { storeId: 'store_B', name: 'Other Store Shirt', sku: 'OTHER-1', price: 300, stockQty: 5 },
        'prod_b1',
      );

      const ean1 = generateValidBarcodeValue('EAN13');
      const assigned = await service.assignIdentifier(
        'store_A',
        { code: ean1, format: 'EAN13', entityType: 'VARIANT', entityId: 'var_red_s', productId: 'prod_1', variantId: 'var_red_s' },
        ACTOR,
      );
      expect(assigned.code).toBe(ean1);

      // Duplicate on another variant in the same store MUST fail
      await expect(
        service.assignIdentifier(
          'store_A',
          { code: ean1, format: 'EAN13', entityType: 'VARIANT', entityId: 'var_red_m', productId: 'prod_1', variantId: 'var_red_m' },
          ACTOR,
        ),
      ).rejects.toThrow(ConflictException);

      // Same barcode in a DIFFERENT tenant is allowed (multi-tenant isolation)
      const assignedB = await service.assignIdentifier(
        'store_B',
        { code: ean1, format: 'EAN13', entityType: 'PRODUCT', entityId: 'prod_b1' },
        ACTOR,
      );
      expect(assignedB.storeId).toBe('store_B');

      // Deactivating frees the barcode for reassignment
      await service.deactivateIdentifier('store_A', assigned.id, 'Replaced label', ACTOR);
      const reassigned = await service.assignIdentifier(
        'store_A',
        { code: ean1, format: 'EAN13', entityType: 'VARIANT', entityId: 'var_red_m', productId: 'prod_1', variantId: 'var_red_m' },
        ACTOR,
      );
      expect(reassigned.variantId).toBe('var_red_m');
    });
  });

  describe('D. Smartphone Wireless Pairing, Real-Time Scan Delivery & Security', () => {
    it('completes end-to-end pairing, delivers scanned product to desktop, deduplicates replays, and enforces revocation', async () => {
      const firestore = createMockFirestore();
      const cache = createMockCache();
      const config = { get: jest.fn(() => 'https://app.matager.eg') } as unknown as ConfigService;

      const identifiers = new BarcodeIdentifierService(firestore as any, config, cache as any);
      const posInventory = {
        resolveProductPricingAndStock: jest.fn((p: any, opts: any) => ({
          product: p,
          variant: null,
          unitOfMeasure: opts.unitOfMeasure || 'piece',
          conversionFactor: 1,
          baseUnitQuantity: 1,
          catalogUnitPrice: Number(p.price || 0),
          costPrice: 50,
          availableQty: Number(p.stockQty || 0),
        })),
      };
      const scanProcessor = new ScanProcessorService(
        firestore as any,
        identifiers,
        posInventory as any,
      );
      const pairing = new ScannerPairingService(
        firestore as any,
        cache as any,
        config,
        scanProcessor,
      );

      // Seed a product in store_A
      const productBarcode = generateValidBarcodeValue('EAN13');
      await firestore.create(
        FIRESTORE_COLLECTIONS.PRODUCTS,
        {
          storeId: 'store_A',
          name: 'Espresso Beans 1kg',
          nameAr: 'حبوب قهوة اسبريسو 1 كجم',
          sku: 'ESP-1KG',
          barcode: productBarcode,
          price: 420,
          stockQty: 15,
          isActive: true,
        },
        'prod_coffee',
      );

      // 1. Desktop creates pairing session
      const created = await pairing.createPairingSession(
        'store_A',
        'Cairo Roasters',
        { context: 'POS', appOrigin: 'https://app.matager.eg' },
        ACTOR,
      );
      expect(created.pairingUrl).toContain(`/scanner/pair?sid=${created.sessionId}&tok=`);
      const url = new URL(created.pairingUrl);
      const pairingToken = url.searchParams.get('tok')!;

      // 2. Wrong token must fail
      await expect(
        pairing.claimPairingSession(
          { sessionId: created.sessionId, pairingToken: 'wrong-token', deviceName: 'Rogue' },
          { ip: '1.2.3.4' },
        ),
      ).rejects.toThrow(UnauthorizedException);

      // 3. Smartphone claims session with valid one-time token
      const claimed = await pairing.claimPairingSession(
        { sessionId: created.sessionId, pairingToken, deviceName: 'iPhone 15 Pro' },
        { ip: '1.2.3.4' },
      );
      expect(claimed.deviceToken).toBeTruthy();
      expect(claimed.storeId).toBe('store_A');

      // 4. Reusing one-time pairing token must fail
      await expect(
        pairing.claimPairingSession(
          { sessionId: created.sessionId, pairingToken, deviceName: 'Replay Phone' },
          { ip: '1.2.3.4' },
        ),
      ).rejects.toThrow(UnauthorizedException);

      // 5. Smartphone scans real product barcode -> resolved & delivered
      const scan1 = await pairing.submitRemoteScan(claimed.deviceToken, {
        rawValue: productBarcode,
        clientEventId: 'evt_phone_001',
      });
      expect(scan1.accepted).toBe(true);
      expect(scan1.resolution.found).toBe(true);
      expect(scan1.resolution.posCartPreview?.productId).toBe('prod_coffee');
      expect(scan1.resolution.posCartPreview?.unitPrice).toBe(420);

      // 6. Duplicate network delivery with same clientEventId is deduplicated
      const scan1Dup = await pairing.submitRemoteScan(claimed.deviceToken, {
        rawValue: productBarcode,
        clientEventId: 'evt_phone_001',
      });
      expect(scan1Dup.duplicate).toBe(true);
      expect(scan1Dup.eventId).toBe(scan1.eventId);

      // 7. Desktop acknowledges scan
      const ack = await pairing.acknowledgeScanEvent('store_A', created.sessionId, scan1.eventId, ACTOR);
      expect(ack.acknowledged).toBe(true);

      // 8. Desktop revokes session -> subsequent phone scans are rejected
      await pairing.revokeSession('store_A', created.sessionId, ACTOR);
      await expect(
        pairing.submitRemoteScan(claimed.deviceToken, {
          rawValue: productBarcode,
          clientEventId: 'evt_phone_002',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
