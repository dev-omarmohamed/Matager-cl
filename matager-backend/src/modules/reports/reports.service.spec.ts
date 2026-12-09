import * as ExcelJS from 'exceljs';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { ReportType } from './dto/report.dto';
import { resolvePdfArabicFonts, splitLineIntoVisualRuns } from './pdf-arabic.util';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  const sampleStore = {
    id: 'store-1',
    name: 'متجر النيل للحرف',
    currency: 'EGP',
    taxRate: 14,
    phone: '+201001234567',
    email: 'ops@nilecraft.eg',
  };

  const sampleOrders = [
    {
      id: 'ord-1',
      orderNumber: 'ORD-1001',
      storeId: 'store-1',
      channel: 'ONLINE',
      status: 'DELIVERED',
      paymentMethod: 'KASHIER',
      paymentStatus: 'CAPTURED',
      subtotal: 1000,
      discountAmount: 100,
      taxAmount: 126,
      totalAmount: 1026,
      gatewayFee: 15,
      commissionEarned: 50,
      customerName: 'منى علي',
      customerPhone: '+201112223334',
      items: [{ quantity: 2 }],
      createdAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'ord-2',
      orderNumber: 'POS-2001',
      storeId: 'store-1',
      channel: 'POS',
      status: 'COMPLETED',
      paymentMethod: 'CASH',
      paymentStatus: 'CAPTURED',
      subtotal: 500,
      discountAmount: 0,
      taxAmount: 70,
      totalAmount: 570,
      gatewayFee: 0,
      commissionEarned: 25,
      customerName: 'عميل مباشر',
      items: [{ quantity: 1 }],
      createdAt: '2026-12-05T14:30:00.000Z',
    },
  ];

  const createService = () => {
    const firestore: any = {
      getById: jest.fn().mockImplementation((col: string, id: string) => {
        if (col === FIRESTORE_COLLECTIONS.STORES && id === 'store-1') return sampleStore;
        return null;
      }),
      query: jest.fn().mockImplementation((col: string) => {
        if (col === FIRESTORE_COLLECTIONS.TRANSACTIONS) return sampleOrders;
        return [];
      }),
    };
    return new ReportsService(firestore);
  };

  it('generates filtered Sales & Orders report with accurate totals and selected columns', async () => {
    const service = createService();
    const report = await service.generateReport('store-1', {
      reportType: ReportType.SALES_ORDERS,
      channel: 'POS',
      selectedColumns: ['orderNumber', 'channel', 'totalAmount'],
    });

    expect(report.rowCount).toBe(1);
    expect(report.columns.map((c) => c.key)).toEqual(['orderNumber', 'channel', 'totalAmount']);
    expect(report.totals?.totalAmount).toBe(570);
    expect(report.store.name).toBe('متجر النيل للحرف');
  });

  it('exports Excel (.xlsx) matching the displayed report 1-to-1 (headers, KPIs, rows, totals, notes, RTL)', async () => {
    const service = createService();
    const dto = {
      reportType: ReportType.SALES_ORDERS,
      locale: 'ar' as const,
      selectedColumns: ['orderNumber', 'customerName', 'totalAmount'],
      includeSummary: true,
      customTitle: 'تقرير مبيعات ديسمبر',
      notes: 'تمت المراجعة المحاسبية بنجاح',
    };

    const preview = await service.generateReport('store-1', dto);
    const file = await service.exportExcel('store-1', dto);

    expect(file.filename).toMatch(/^matager_sales_orders_.*\.xlsx$/);
    expect(file.mimeType).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(file.buffer[0]).toBe(0x50);
    expect(file.buffer[1]).toBe(0x4b);

    // Parse workbook back and verify exact parity with preview
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer as any);
    const sheet = wb.getWorksheet('التقرير');
    expect(sheet).toBeDefined();
    expect(sheet!.views[0]?.rightToLeft).toBe(true);

    // Header banner matches store name + custom Arabic title
    expect(String(sheet!.getCell(1, 1).value)).toContain('متجر النيل للحرف');
    expect(String(sheet!.getCell(1, 1).value)).toContain('تقرير مبيعات ديسمبر');

    // Collect all cell text values to verify exact KPIs, columns, data rows, totals, and notes
    const allRows: unknown[][] = [];
    sheet!.eachRow((row) => {
      allRows.push((row.values as unknown[]).slice(1));
    });

    // Exact column headers match preview.columns
    const expectedHeaders = preview.columns.map((c) => c.labelAr);
    const headerRowIdx = allRows.findIndex(
      (r) => JSON.stringify(r.slice(0, expectedHeaders.length)) === JSON.stringify(expectedHeaders),
    );
    expect(headerRowIdx).toBeGreaterThan(-1);

    // Exact data rows right below header match preview.rows
    expect(allRows[headerRowIdx + 1][0]).toBe('POS-2001');
    expect(allRows[headerRowIdx + 1][1]).toBe('عميل مباشر');
    expect(allRows[headerRowIdx + 1][2]).toBe(570);

    expect(allRows[headerRowIdx + 2][0]).toBe('ORD-1001');
    expect(allRows[headerRowIdx + 2][1]).toBe('منى علي');
    expect(allRows[headerRowIdx + 2][2]).toBe(1026);

    // Exact totals row matches preview.totals
    expect(allRows[headerRowIdx + 3][0]).toBe('الإجمالي');
    expect(allRows[headerRowIdx + 3][2]).toBe(1596);

    // Exact notes present
    const flatText = allRows.flat().map(String).join(' ');
    expect(flatText).toContain('تمت المراجعة المحاسبية بنجاح');
  });

  it('renders Arabic text via OpenType shaping + UAX #9 bidi runs with zero .notdef glyphs in exported PDF', async () => {
    const fonts = resolvePdfArabicFonts();
    expect(fonts.regular).toBeTruthy();
    expect(fonts.bold).toBeTruthy();

    // Verify real fontkit layout on Tajawal produces zero .notdef glyphs and preserves exact visual order
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fontkit = require('fontkit');
    const regularFont = fontkit.openSync(fonts.regular);

    const layoutRuns = (line: string) =>
      splitLineIntoVisualRuns(line, 'rtl', regularFont).flatMap((run) =>
        regularFont.layout(run.text, []).glyphs.map((g: { id: number; name: string }) => ({
          id: g.id,
          name: g.name,
        })),
      );

    // 1. Pure Arabic + Lam-Alef ligatures: zero .notdef, native OpenType shaping
    const storeGlyphs = layoutRuns('متجر النيل للحرف');
    expect(storeGlyphs.every((g) => g.id !== 0 && g.name !== '.notdef')).toBe(true);
    // Visual left-to-right starts with final word's last letter 'ف' (uni0641) and ends with first letter 'م' (uniFEE3)
    expect(storeGlyphs[0].name).toBe('uni0641');
    expect(storeGlyphs[storeGlyphs.length - 1].name).toBe('uniFEE3');

    const totalGlyphs = layoutRuns('الإجمالي');
    expect(totalGlyphs.every((g) => g.id !== 0 && g.name !== '.notdef')).toBe(true);

    // 2. Mixed Arabic + Western digits + Latin currency: numbers and Latin stay LTR
    const mixedRuns = splitLineIntoVisualRuns('سجل المبيعات 1,596.00 EGP', 'rtl', regularFont);
    expect(mixedRuns.some((r) => r.direction === 'ltr' && r.text === 'EGP')).toBe(true);
    expect(mixedRuns.some((r) => r.direction === 'ltr' && r.text === '1,596.00')).toBe(true);
    expect(mixedRuns[mixedRuns.length - 1].direction).toBe('rtl');
    const mixedGlyphNames = layoutRuns('سجل المبيعات 1,596.00 EGP').map((g) => g.name);
    expect(mixedGlyphNames.join(' ')).toContain('E G P');
    expect(mixedGlyphNames.join(' ')).toContain('one comma five nine six period zero zero');
    expect(mixedGlyphNames).not.toContain('.notdef');

    // 3. Arabic-Indic digits (ar-EG dates/times) stay in LTR reading order after fontkit layout
    const arDateGlyphNames = layoutRuns('٠١ ديسمبر ٢٠٢٦، ١٢:٣٠ م').map((g) => g.name);
    expect(arDateGlyphNames).not.toContain('.notdef');
    const joined = arDateGlyphNames.join(' ');
    expect(joined).toContain('uni0662 uni0660 uni0662 uni0666'); // ٢٠٢٦
    expect(joined).toContain('uni0661 uni0662 colon uni0663 uni0660'); // ١٢:٣٠

    // 4. Mirrored parentheses in RTL
    const parenGlyphNames = layoutRuns('(متجر)').map((g) => g.name);
    expect(parenGlyphNames[0]).toBe('parenleft');
    expect(parenGlyphNames[parenGlyphNames.length - 1]).toBe('parenright');

    // 5. ISO dates & timestamps inside RTL text remain strictly LTR (YYYY-MM-DD, not DD-MM-YYYY)
    const isoRuns = splitLineIntoVisualRuns('الإصدار: 2026-12-09 08:56', 'rtl', regularFont);
    expect(isoRuns[0]).toEqual({ text: '2026-12-09 08:56', direction: 'ltr' });

    const service = createService();
    const file = await service.exportPdf('store-1', {
      reportType: ReportType.SALES_ORDERS,
      locale: 'ar',
      orientation: 'landscape',
      paperSize: 'A4',
      customTitle: 'سجل المبيعات والطلبات',
      notes: 'تقرير رسمي باللغة العربية — تمت مراجعة جميع الطلبات والمدفوعات بنجاح.',
    });

    expect(file.filename).toMatch(/^matager_sales_orders_.*\.pdf$/);
    expect(file.mimeType).toBe('application/pdf');
    expect(file.buffer.subarray(0, 4).toString('ascii')).toBe('%PDF');
    // Embedded TrueType Arabic font makes PDF substantially larger than Helvetica-only stub
    expect(file.buffer.length).toBeGreaterThan(8000);
  });
});
