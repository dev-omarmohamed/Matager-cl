import { Injectable } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS, OrderStatus } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { PosReportQueryDto } from '../dto/pos-report.dto';
import { roundMoney, subtractMoney, sumMoney } from '../utils/money.util';

@Injectable()
export class PosReportsService {
  constructor(private readonly firestore: FirestoreService) {}

  private inDateRange(iso: unknown, from?: string, to?: string): boolean {
    if (!from && !to) return true;
    const ts = typeof iso === 'string' ? Date.parse(iso) : NaN;
    if (Number.isNaN(ts)) return false;
    if (from) {
      const fTs = Date.parse(from);
      if (!Number.isNaN(fTs) && ts < fTs) return false;
    }
    if (to) {
      const normTo = to.length === 10 ? `${to}T23:59:59.999Z` : to;
      const tTs = Date.parse(normTo);
      if (!Number.isNaN(tTs) && ts > tTs) return false;
    }
    return true;
  }

  /**
   * Authoritative POS BI Summary:
   * - Gross Sales = sum(subtotal) of non-voided/cancelled POS sales
   * - Net Sales = sum(totalAmount) - sum(refunds)
   * - Collected Cash vs Non-Cash reconciled separately
   * - Gross Profit computed ONLY when costOfGoodsSold is reliably recorded
   */
  async getDashboardReport(storeId: string, query: PosReportQueryDto) {
    const [allTx, allShifts, allReturns, allMovements, allProducts] = await Promise.all([
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 1000,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.SHIFTS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 200,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_RETURNS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 500,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_CASH_MOVEMENTS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 500,
      }),
      this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 500,
      }),
    ]);

    let posTx = allTx.filter(
      (t) =>
        String(t.channel || '').toUpperCase() === 'POS' &&
        this.inDateRange(t.createdAt, query.from, query.to),
    );
    if (query.branchId) posTx = posTx.filter((t) => t.branchId === query.branchId);
    if (query.terminalId) posTx = posTx.filter((t) => t.terminalId === query.terminalId);
    if (query.cashierId) posTx = posTx.filter((t) => t.cashierId === query.cashierId);
    if (query.status) {
      posTx = posTx.filter((t) => String(t.status || '').toUpperCase() === query.status!.toUpperCase());
    }

    const excluded = new Set<string>([OrderStatus.CANCELLED, OrderStatus.VOIDED]);
    const activeTx = posTx.filter((t) => !excluded.has(String(t.status || '').toUpperCase()));
    const voidedTx = posTx.filter((t) => String(t.status || '').toUpperCase() === OrderStatus.VOIDED);

    const periodReturns = allReturns.filter((r) => this.inDateRange(r.createdAt, query.from, query.to));
    const periodMovements = allMovements.filter((m) => this.inDateRange(m.createdAt, query.from, query.to));
    const periodShifts = allShifts.filter((s) => this.inDateRange(s.openedAt, query.from, query.to));

    let grossSales = 0;
    let totalDiscounts = 0;
    let totalTax = 0;
    let totalCollected = 0;
    let totalCogs = 0;
    let costKnownSales = 0;
    let costIncompleteCount = 0;

    const paymentBreakdown: Record<string, { amount: number; count: number }> = {};
    const hourlySales: Record<string, { hour: number; sales: number; count: number }> = {};
    const cashierMap = new Map<string, { cashierId: string; cashierName: string; sales: number; count: number; discounts: number; items: number }>();
    const branchMap = new Map<string, { branchId: string; sales: number; count: number }>();
    const productMap = new Map<string, { productId: string; name: string; sku: string; qtySold: number; revenue: number }>();

    for (const tx of activeTx) {
      grossSales = sumMoney([grossSales, Number(tx.subtotal || tx.totalAmount || 0)]);
      totalDiscounts = sumMoney([totalDiscounts, Number(tx.discountAmount || 0)]);
      totalTax = sumMoney([totalTax, Number(tx.taxAmount || 0)]);
      totalCollected = sumMoney([totalCollected, Number(tx.totalAmount || 0)]);

      if (tx.costDataComplete && typeof tx.costOfGoodsSold === 'number') {
        totalCogs = sumMoney([totalCogs, tx.costOfGoodsSold]);
        costKnownSales = sumMoney([costKnownSales, Number(tx.taxableAmount || tx.totalAmount || 0)]);
      } else {
        costIncompleteCount += 1;
      }

      // Payment breakdown
      const allocs =
        Array.isArray(tx.paymentAllocations) && tx.paymentAllocations.length > 0
          ? tx.paymentAllocations
          : [{ method: tx.paymentMethod || 'CASH', amount: Number(tx.totalAmount || 0) }];
      for (const a of allocs) {
        const m = String(a.method || 'CASH').toUpperCase();
        if (!paymentBreakdown[m]) paymentBreakdown[m] = { amount: 0, count: 0 };
        paymentBreakdown[m].amount = sumMoney([paymentBreakdown[m].amount, Number(a.amount || 0)]);
        paymentBreakdown[m].count += 1;
      }

      // Hourly distribution
      const dt = new Date(tx.createdAt);
      if (!Number.isNaN(dt.getTime())) {
        const h = dt.getUTCHours();
        const key = String(h).padStart(2, '0');
        if (!hourlySales[key]) hourlySales[key] = { hour: h, sales: 0, count: 0 };
        hourlySales[key].sales = sumMoney([hourlySales[key].sales, Number(tx.totalAmount || 0)]);
        hourlySales[key].count += 1;
      }

      // Cashier performance
      const cId = tx.cashierId || tx.cashierName || 'unknown';
      const cPrev = cashierMap.get(cId) || {
        cashierId: cId,
        cashierName: tx.cashierName || 'Cashier',
        sales: 0,
        count: 0,
        discounts: 0,
        items: 0,
      };
      cPrev.sales = sumMoney([cPrev.sales, Number(tx.totalAmount || 0)]);
      cPrev.count += 1;
      cPrev.discounts = sumMoney([cPrev.discounts, Number(tx.discountAmount || 0)]);
      cPrev.items += (tx.items || []).reduce((acc: number, i: any) => acc + Number(i.quantity || 0), 0);
      cashierMap.set(cId, cPrev);

      // Branch performance
      const bId = tx.branchId || 'main';
      const bPrev = branchMap.get(bId) || { branchId: bId, sales: 0, count: 0 };
      bPrev.sales = sumMoney([bPrev.sales, Number(tx.totalAmount || 0)]);
      bPrev.count += 1;
      branchMap.set(bId, bPrev);

      // Product sales
      for (const item of tx.items || []) {
        const pId = item.productId || item.skuSnapshot || item.nameSnapshot;
        const pPrev = productMap.get(pId) || {
          productId: pId,
          name: item.nameSnapshot || 'Item',
          sku: item.skuSnapshot || '',
          qtySold: 0,
          revenue: 0,
        };
        pPrev.qtySold += Number(item.quantity || 0);
        pPrev.revenue = sumMoney([pPrev.revenue, Number(item.total || 0)]);
        productMap.set(pId, pPrev);
      }
    }

    const totalRefunds = sumMoney(periodReturns.map((r) => Number(r.refundTotal || 0)));
    const totalExpenses = sumMoney(
      periodMovements
        .filter((m) => String(m.type || '').toUpperCase() === 'EXPENSE')
        .map((m) => Number(m.amount || 0)),
    );
    const totalCashVariance = sumMoney(
      periodShifts
        .filter((s) => typeof s.variance === 'number')
        .map((s) => Number(s.variance || 0)),
    );

    const netSales = subtractMoney(totalCollected, totalRefunds);
    const avgTransactionValue = activeTx.length > 0 ? roundMoney(totalCollected / activeTx.length) : 0;

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 15);

    const activeProducts = allProducts.filter((p) => !p.deletedAt && p.isActive !== false);
    const lowStockProducts = activeProducts
      .filter((p) => Number(p.stockQty || 0) <= Number(p.lowStockThreshold ?? 5))
      .map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        stockQty: Number(p.stockQty || 0),
        lowStockThreshold: Number(p.lowStockThreshold ?? 5),
      }))
      .slice(0, 20);

    // Evidence-based operational insights (only emitted when backed by real data)
    const insights: Array<{ type: string; severity: 'info' | 'warning' | 'critical'; message: string; messageAr: string }> = [];

    const peakHourEntry = Object.values(hourlySales).sort((a, b) => b.sales - a.sales)[0];
    if (peakHourEntry && activeTx.length >= 3) {
      insights.push({
        type: 'PEAK_HOUR',
        severity: 'info',
        message: `Peak sales hour is ${String(peakHourEntry.hour).padStart(2, '0')}:00 (${peakHourEntry.count} transactions, ${peakHourEntry.sales} EGP).`,
        messageAr: `ساعة الذروة في المبيعات هي ${String(peakHourEntry.hour).padStart(2, '0')}:00 (${peakHourEntry.count} معاملة، ${peakHourEntry.sales} ج.م).`,
      });
    }

    const highVarianceShifts = periodShifts.filter((s) => s.varianceThresholdExceeded);
    if (highVarianceShifts.length > 0) {
      insights.push({
        type: 'CASH_VARIANCE_ALERT',
        severity: 'warning',
        message: `${highVarianceShifts.length} shift(s) closed with cash variance exceeding store threshold.`,
        messageAr: `تم إغلاق ${highVarianceShifts.length} وردية بفارق نقدي يتجاوز الحد المسموح به.`,
      });
    }

    if (lowStockProducts.length > 0) {
      insights.push({
        type: 'LOW_STOCK_ALERT',
        severity: 'warning',
        message: `${lowStockProducts.length} product(s) are at or below their low-stock threshold.`,
        messageAr: `يوجد ${lowStockProducts.length} منتج وصل للحد الأدنى للمخزون أو نفد.`,
      });
    }

    if (voidedTx.length >= 3) {
      insights.push({
        type: 'VOID_PATTERN_ALERT',
        severity: 'warning',
        message: `${voidedTx.length} voided POS transactions detected in this period.`,
        messageAr: `تم رصد ${voidedTx.length} معاملة ملغاة (Void) خلال هذه الفترة.`,
      });
    }

    return {
      kpis: {
        grossSales,
        netSales,
        totalCollected,
        totalDiscounts,
        totalTax,
        totalRefunds,
        totalExpenses,
        totalCashVariance,
        transactionCount: activeTx.length,
        voidedCount: voidedTx.length,
        returnCount: periodReturns.length,
        avgTransactionValue,
        grossProfit: costIncompleteCount === 0 && activeTx.length > 0 ? subtractMoney(costKnownSales, totalCogs) : null,
        costDataComplete: costIncompleteCount === 0,
      },
      paymentBreakdown,
      hourlySales: Object.values(hourlySales).sort((a, b) => a.hour - b.hour),
      cashierPerformance: Array.from(cashierMap.values()).sort((a, b) => b.sales - a.sales),
      branchPerformance: Array.from(branchMap.values()).sort((a, b) => b.sales - a.sales),
      topProducts,
      lowStockProducts,
      insights,
    };
  }
}
