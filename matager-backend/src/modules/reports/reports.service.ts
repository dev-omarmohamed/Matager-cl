import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { FeatureConfigService } from '../feature-config/feature-config.service';
import { GenerateReportDto, ReportType } from './dto/report.dto';
import {
  REPORT_TEMPLATES,
  REPORT_TEMPLATE_BY_TYPE,
  ReportColumnDef,
} from './report-templates';
import { drawPdfText, resolvePdfArabicFonts } from './pdf-arabic.util';

export interface ReportSummaryCard {
  key: string;
  label: string;
  labelAr: string;
  value: string | number;
  format: 'currency' | 'number' | 'percent' | 'text';
  tone?: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface GeneratedReportPayload {
  reportRef: string;
  reportType: ReportType;
  title: string;
  titleAr: string;
  subtitle: string;
  subtitleAr: string;
  locale: 'en' | 'ar';
  orientation: 'portrait' | 'landscape';
  paperSize: 'A4' | 'LETTER';
  generatedAt: string;
  dateRange: { from: string | null; to: string | null };
  filtersApplied: {
    channel: string;
    status: string | null;
    category: string | null;
  };
  store: {
    id: string;
    name: string;
    legalName?: string;
    currency: string;
    taxRate: number;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    country?: string;
    logoUrl?: string;
    subdomain?: string;
  };
  summaryCards: ReportSummaryCard[];
  columns: ReportColumnDef[];
  allColumns: ReportColumnDef[];
  rows: Record<string, unknown>[];
  totals: Record<string, number> | null;
  rowCount: number;
  notes: string | null;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly firestore: FirestoreService,
    @Optional() private readonly featureConfig?: FeatureConfigService,
  ) {}

  getTemplates() {
    return REPORT_TEMPLATES;
  }

  private toTimestamp(value: unknown): number | null {
    if (!value) return null;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? null : parsed;
    }
    if (typeof value === 'object' && value !== null && '_seconds' in (value as any)) {
      return Number((value as any)._seconds) * 1000;
    }
    return null;
  }

  private inDateRange(value: unknown, fromIso?: string, toIso?: string): boolean {
    if (!fromIso && !toIso) return true;
    const ts = this.toTimestamp(value);
    if (ts === null) return false;
    if (fromIso) {
      const fromTs = Date.parse(fromIso);
      if (!Number.isNaN(fromTs) && ts < fromTs) return false;
    }
    if (toIso) {
      // Include full end day if YYYY-MM-DD is provided
      const normalizedTo = toIso.length === 10 ? `${toIso}T23:59:59.999Z` : toIso;
      const toTs = Date.parse(normalizedTo);
      if (!Number.isNaN(toTs) && ts > toTs) return false;
    }
    return true;
  }

  private formatCellText(
    value: unknown,
    format: ReportColumnDef['format'],
    currency: string,
    locale: 'en' | 'ar' = 'en',
  ): string {
    if (value === null || value === undefined || value === '') return '—';
    const numLocale = 'en-US';
    if (format === 'currency') {
      const num = Number(value);
      if (!Number.isFinite(num)) return '—';
      return `${num.toLocaleString(numLocale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} ${currency}`;
    }
    if (format === 'number') {
      const num = Number(value);
      return Number.isFinite(num) ? num.toLocaleString(numLocale) : String(value);
    }
    if (format === 'percent') {
      const num = Number(value);
      return Number.isFinite(num) ? `${num.toFixed(1)}%` : String(value);
    }
    if (format === 'date') {
      const ts = this.toTimestamp(value);
      if (!ts) return String(value);
      return new Date(ts).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return String(value);
  }

  async generateReport(
    storeId: string,
    dto: GenerateReportDto,
  ): Promise<GeneratedReportPayload> {
    const store = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, storeId);
    if (!store || store.deletedAt) {
      throw new NotFoundException('Store not found');
    }

    const template = REPORT_TEMPLATE_BY_TYPE.get(dto.reportType);
    if (!template) {
      throw new NotFoundException(`Unknown report type: ${dto.reportType}`);
    }

    const currency = String(store.currency || 'EGP').toUpperCase();
    const locale = dto.locale || 'en';
    const orientation = dto.orientation || template.defaultOrientation;
    const paperSize = dto.paperSize || 'A4';
    const channelFilter = (dto.channel || 'ALL').toUpperCase();
    const statusFilter = dto.status ? dto.status.trim().toUpperCase() : null;
    const categoryFilter = dto.category ? dto.category.trim().toLowerCase() : null;

    let summaryCards: ReportSummaryCard[] = [];
    let rows: Record<string, unknown>[] = [];
    let totals: Record<string, number> | null = null;

    switch (dto.reportType) {
      case ReportType.EXECUTIVE_SUMMARY: {
        const [ordersRaw, productsRaw, posTerminals, employees] = await Promise.all([
          this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
            filters: [{ field: 'storeId', op: '==', value: storeId }],
            limit: 1000,
          }),
          this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
            filters: [{ field: 'storeId', op: '==', value: storeId }],
            limit: 1000,
          }),
          this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, {
            filters: [{ field: 'storeId', op: '==', value: storeId }],
            limit: 100,
          }),
          this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
            filters: [{ field: 'storeId', op: '==', value: storeId }],
            limit: 200,
          }),
        ]);

        const orders = ordersRaw.filter((o) => {
          if (!this.inDateRange(o.createdAt, dto.dateFrom, dto.dateTo)) return false;
          if (channelFilter !== 'ALL' && String(o.channel || 'ONLINE').toUpperCase() !== channelFilter)
            return false;
          return true;
        });

        const activeOrders = orders.filter(
          (o) => !['CANCELLED', 'CANCELED', 'RETURNED'].includes(String(o.status || '').toUpperCase()),
        );
        const totalRevenue = activeOrders.reduce((s, o) => s + Number(o.totalAmount || o.amount || 0), 0);
        const totalTax = activeOrders.reduce((s, o) => s + Number(o.taxAmount || 0), 0);
        const totalDiscounts = activeOrders.reduce((s, o) => s + Number(o.discountAmount || 0), 0);
        const onlineOrders = activeOrders.filter((o) => String(o.channel || '').toUpperCase() !== 'POS');
        const posOrders = activeOrders.filter((o) => String(o.channel || '').toUpperCase() === 'POS');
        const onlineRev = onlineOrders.reduce((s, o) => s + Number(o.totalAmount || o.amount || 0), 0);
        const posRev = posOrders.reduce((s, o) => s + Number(o.totalAmount || o.amount || 0), 0);
        const fulfilled = activeOrders.filter((o) =>
          ['DELIVERED', 'COMPLETED'].includes(String(o.status || '').toUpperCase()),
        ).length;
        const fulfillmentRate =
          activeOrders.length > 0 ? Math.round((fulfilled / activeOrders.length) * 1000) / 10 : 0;
        const avgOrder = activeOrders.length > 0 ? totalRevenue / activeOrders.length : 0;

        const activeProducts = productsRaw.filter((p) => !p.deletedAt && !p.isDraft);
        const inventoryValue = activeProducts.reduce(
          (s, p) => s + Math.max(0, Number(p.price || 0)) * Math.max(0, Number(p.stockQty ?? p.stock ?? 0)),
          0,
        );
        const lowStock = activeProducts.filter((p) => {
          const q = Number(p.stockQty ?? p.stock ?? 0);
          return q > 0 && q <= 5;
        }).length;
        const outOfStock = activeProducts.filter((p) => Number(p.stockQty ?? p.stock ?? 0) <= 0).length;

        summaryCards = [
          { key: 'revenue', label: 'Gross Revenue', labelAr: 'إجمالي الإيرادات', value: totalRevenue, format: 'currency', tone: 'positive' },
          { key: 'orders', label: 'Active Orders', labelAr: 'الطلبات النشطة', value: activeOrders.length, format: 'number' },
          { key: 'aov', label: 'Average Order Value', labelAr: 'متوسط قيمة الطلب', value: avgOrder, format: 'currency' },
          { key: 'fulfillment', label: 'Fulfillment Rate', labelAr: 'معدل التنفيذ', value: fulfillmentRate, format: 'percent', tone: fulfillmentRate >= 80 ? 'positive' : 'warning' },
        ];

        const onlineShare = totalRevenue > 0 ? `${((onlineRev / totalRevenue) * 100).toFixed(1)}%` : '0.0%';
        const posShare = totalRevenue > 0 ? `${((posRev / totalRevenue) * 100).toFixed(1)}%` : '0.0%';

        rows = [
          { metric: locale === 'ar' ? 'إجمالي الإيرادات الصافية' : 'Total Net Revenue', category: 'Finance', value: this.formatCellText(totalRevenue, 'currency', currency), share: '100%' },
          { metric: locale === 'ar' ? 'إيرادات المتجر الإلكتروني' : 'Online Storefront Revenue', category: 'Storefront', value: this.formatCellText(onlineRev, 'currency', currency), share: `${onlineShare} (${onlineOrders.length})` },
          { metric: locale === 'ar' ? 'إيرادات نقاط البيع (POS)' : 'Point of Sale (POS) Revenue', category: 'POS', value: this.formatCellText(posRev, 'currency', currency), share: `${posShare} (${posOrders.length})` },
          { metric: locale === 'ar' ? 'الضريبة المحصلة (VAT)' : 'Total VAT / Tax Collected', category: 'Tax', value: this.formatCellText(totalTax, 'currency', currency), share: `${store.taxRate ?? 14}%` },
          { metric: locale === 'ar' ? 'إجمالي الخصومات الممنوحة' : 'Total Discounts Granted', category: 'Promos', value: this.formatCellText(totalDiscounts, 'currency', currency), share: totalRevenue > 0 ? `${((totalDiscounts / totalRevenue) * 100).toFixed(1)}%` : '0%' },
          { metric: locale === 'ar' ? 'الطلبات المكتملة والمسلمة' : 'Fulfilled / Delivered Orders', category: 'Operations', value: String(fulfilled), share: `${fulfillmentRate}%` },
          { metric: locale === 'ar' ? 'قيمة المخزون البيعية' : 'Active Inventory Retail Value', category: 'Inventory', value: this.formatCellText(inventoryValue, 'currency', currency), share: `${activeProducts.length} SKUs` },
          { metric: locale === 'ar' ? 'منتجات منخفضة / نافدة المخزون' : 'Low Stock / Out-of-Stock Items', category: 'Inventory', value: `${lowStock} / ${outOfStock}`, share: activeProducts.length > 0 ? `${(((lowStock + outOfStock) / activeProducts.length) * 100).toFixed(1)}%` : '0%' },
          { metric: locale === 'ar' ? 'أجهزة نقاط البيع النشطة' : 'Active POS Terminals', category: 'POS', value: `${posTerminals.filter((t) => String(t.status || '').toUpperCase() === 'ACTIVE').length} / ${posTerminals.length}`, share: 'Terminals' },
          { metric: locale === 'ar' ? 'أعضاء فريق العمل النشطين' : 'Active Staff Members', category: 'Team', value: String(employees.filter((e) => !e.deletedAt && String(e.status || 'ACTIVE').toUpperCase() === 'ACTIVE').length), share: 'Team' },
        ];
        break;
      }

      case ReportType.SALES_ORDERS: {
        const ordersRaw = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
          filters: [{ field: 'storeId', op: '==', value: storeId }],
          limit: 1000,
        });

        const filtered = ordersRaw
          .filter((o) => {
            if (!this.inDateRange(o.createdAt, dto.dateFrom, dto.dateTo)) return false;
            if (channelFilter !== 'ALL' && String(o.channel || 'ONLINE').toUpperCase() !== channelFilter)
              return false;
            if (statusFilter && statusFilter !== 'ALL' && String(o.status || '').toUpperCase() !== statusFilter)
              return false;
            return true;
          })
          .sort((a, b) => (this.toTimestamp(b.createdAt) || 0) - (this.toTimestamp(a.createdAt) || 0));

        let sumSubtotal = 0;
        let sumDiscount = 0;
        let sumTax = 0;
        let sumTotal = 0;
        let sumItems = 0;

        rows = filtered.map((o) => {
          const subtotal = Number(o.subtotal ?? o.totalAmount ?? o.amount ?? 0);
          const discountAmount = Number(o.discountAmount || 0);
          const taxAmount = Number(o.taxAmount || 0);
          const totalAmount = Number(o.totalAmount ?? o.amount ?? 0);
          const itemsCount = Array.isArray(o.items)
            ? o.items.reduce((acc: number, it: any) => acc + Number(it.quantity || 1), 0)
            : Number(o.itemsCount || 1);

          sumSubtotal += subtotal;
          sumDiscount += discountAmount;
          sumTax += taxAmount;
          sumTotal += totalAmount;
          sumItems += itemsCount;

          return {
            orderNumber: o.orderNumber || o.id,
            createdAt: o.createdAt || '',
            customerName: o.customerName || 'Walk-in Customer',
            channel: String(o.channel || 'ONLINE').toUpperCase(),
            paymentMethod: o.paymentMethod || 'CASH',
            status: String(o.status || 'PENDING').toUpperCase(),
            itemsCount,
            subtotal,
            discountAmount,
            taxAmount,
            totalAmount,
          };
        });

        totals = {
          itemsCount: sumItems,
          subtotal: sumSubtotal,
          discountAmount: sumDiscount,
          taxAmount: sumTax,
          totalAmount: sumTotal,
        };

        summaryCards = [
          { key: 'count', label: 'Total Orders', labelAr: 'إجمالي الطلبات', value: rows.length, format: 'number' },
          { key: 'total', label: 'Total Sales', labelAr: 'إجمالي المبيعات', value: sumTotal, format: 'currency', tone: 'positive' },
          { key: 'tax', label: 'VAT / Tax', labelAr: 'الضريبة', value: sumTax, format: 'currency' },
          { key: 'discounts', label: 'Discounts', labelAr: 'الخصومات', value: sumDiscount, format: 'currency', tone: 'warning' },
        ];
        break;
      }

      case ReportType.INVENTORY_VALUATION: {
        const productsRaw = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PRODUCTS, {
          filters: [{ field: 'storeId', op: '==', value: storeId }],
          limit: 1000,
        });

        const filtered = productsRaw.filter((p) => {
          if (p.deletedAt) return false;
          const ch = String(p.sellingChannel || 'BOTH').toUpperCase();
          if (channelFilter === 'POS' && !['POS', 'BOTH'].includes(ch)) return false;
          if (channelFilter === 'ONLINE' && !['STOREFRONT', 'BOTH'].includes(ch)) return false;
          if (categoryFilter && String(p.category || '').toLowerCase() !== categoryFilter) return false;
          const qty = Number(p.stockQty ?? p.stock ?? 0);
          if (statusFilter === 'LOW_STOCK' && !(qty > 0 && qty <= 5)) return false;
          if (statusFilter === 'OUT_OF_STOCK' && qty > 0) return false;
          if (statusFilter === 'IN_STOCK' && qty <= 0) return false;
          return true;
        });

        let totalUnits = 0;
        let totalRetailValue = 0;
        let totalCostValue = 0;
        let lowOrOut = 0;

        rows = filtered.map((p) => {
          const stockQty = Math.max(0, Number(p.stockQty ?? p.stock ?? 0));
          const price = Math.max(0, Number(p.price || 0));
          const costPrice = Math.max(0, Number(p.costPrice || 0));
          const retailValue = stockQty * price;
          totalUnits += stockQty;
          totalRetailValue += retailValue;
          totalCostValue += stockQty * costPrice;

          let stockStatus = 'IN_STOCK';
          if (stockQty <= 0) {
            stockStatus = 'OUT_OF_STOCK';
            lowOrOut++;
          } else if (stockQty <= 5) {
            stockStatus = 'LOW_STOCK';
            lowOrOut++;
          }

          return {
            sku: p.sku || p.id.slice(0, 8).toUpperCase(),
            name: p.name || 'Unnamed Product',
            category: p.category || 'General',
            sellingChannel: String(p.sellingChannel || 'BOTH').toUpperCase(),
            stockQty,
            stockStatus,
            costPrice,
            price,
            retailValue,
          };
        });

        totals = {
          stockQty: totalUnits,
          retailValue: totalRetailValue,
        };

        summaryCards = [
          { key: 'skus', label: 'Total SKUs', labelAr: 'إجمالي المنتجات', value: rows.length, format: 'number' },
          { key: 'units', label: 'Units in Stock', labelAr: 'إجمالي الوحدات', value: totalUnits, format: 'number' },
          { key: 'retailVal', label: 'Retail Valuation', labelAr: 'القيمة البيعية', value: totalRetailValue, format: 'currency', tone: 'positive' },
          { key: 'alerts', label: 'Low / Out of Stock', labelAr: 'تنبيهات المخزون', value: lowOrOut, format: 'number', tone: lowOrOut > 0 ? 'warning' : 'positive' },
        ];
        break;
      }

      case ReportType.FINANCIAL_LEDGER: {
        const ordersRaw = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
          filters: [{ field: 'storeId', op: '==', value: storeId }],
          limit: 1000,
        });

        const filtered = ordersRaw
          .filter((o) => {
            if (!this.inDateRange(o.createdAt, dto.dateFrom, dto.dateTo)) return false;
            if (channelFilter !== 'ALL' && String(o.channel || 'ONLINE').toUpperCase() !== channelFilter)
              return false;
            if (statusFilter && statusFilter !== 'ALL' && String(o.paymentStatus || '').toUpperCase() !== statusFilter)
              return false;
            return true;
          })
          .sort((a, b) => (this.toTimestamp(b.createdAt) || 0) - (this.toTimestamp(a.createdAt) || 0));

        let sumGross = 0;
        let sumTax = 0;
        let sumGateway = 0;
        let sumCommission = 0;
        let sumNet = 0;

        rows = filtered.map((o) => {
          const grossAmount = Number(o.totalAmount ?? o.amount ?? 0);
          const taxAmount = Number(o.taxAmount || 0);
          const gatewayFee = Number(o.gatewayFee || 0);
          const commissionEarned = Number(o.commissionEarned || 0);
          const netMerchant = Math.max(0, grossAmount - gatewayFee - commissionEarned);

          sumGross += grossAmount;
          sumTax += taxAmount;
          sumGateway += gatewayFee;
          sumCommission += commissionEarned;
          sumNet += netMerchant;

          return {
            orderNumber: o.orderNumber || o.id,
            createdAt: o.createdAt || '',
            paymentMethod: o.paymentMethod || 'CASH',
            paymentStatus: String(o.paymentStatus || 'CAPTURED').toUpperCase(),
            grossAmount,
            taxAmount,
            gatewayFee,
            commissionEarned,
            netMerchant,
          };
        });

        totals = {
          grossAmount: sumGross,
          taxAmount: sumTax,
          gatewayFee: sumGateway,
          commissionEarned: sumCommission,
          netMerchant: sumNet,
        };

        summaryCards = [
          { key: 'gross', label: 'Gross Revenue', labelAr: 'إجمالي المبيعات', value: sumGross, format: 'currency' },
          { key: 'tax', label: 'VAT Collected', labelAr: 'الضريبة المحصلة', value: sumTax, format: 'currency' },
          { key: 'fees', label: 'Fees & Commission', labelAr: 'الرسوم والعمولات', value: sumGateway + sumCommission, format: 'currency', tone: 'warning' },
          { key: 'net', label: 'Net Merchant Proceeds', labelAr: 'صافي عائد التاجر', value: sumNet, format: 'currency', tone: 'positive' },
        ];
        break;
      }

      case ReportType.POS_SHIFTS: {
        const [shiftsRaw, terminalsRaw] = await Promise.all([
          this.firestore.query<any>(FIRESTORE_COLLECTIONS.SHIFTS, {
            filters: [{ field: 'storeId', op: '==', value: storeId }],
            limit: 500,
          }),
          this.firestore.query<any>(FIRESTORE_COLLECTIONS.POS_TERMINALS, {
            filters: [{ field: 'storeId', op: '==', value: storeId }],
            limit: 100,
          }),
        ]);

        const terminalMap = new Map(terminalsRaw.map((t) => [t.id, t]));
        const filtered = shiftsRaw
          .filter((s) => {
            if (!this.inDateRange(s.openedAt || s.createdAt, dto.dateFrom, dto.dateTo)) return false;
            if (statusFilter && statusFilter !== 'ALL' && String(s.status || '').toUpperCase() !== statusFilter)
              return false;
            return true;
          })
          .sort((a, b) => (this.toTimestamp(b.openedAt) || 0) - (this.toTimestamp(a.openedAt) || 0));

        let sumOpening = 0;
        let sumExpected = 0;
        let sumClosing = 0;
        let sumVariance = 0;

        rows = filtered.map((s) => {
          const term = terminalMap.get(s.terminalId);
          const openingFloat = Number(s.openingFloat || 0);
          const expectedCash = Number(s.expectedCash ?? openingFloat);
          const closingFloat = Number(s.closingFloat ?? 0);
          const variance = Number(s.variance ?? (s.status === 'CLOSED' ? closingFloat - expectedCash : 0));

          sumOpening += openingFloat;
          sumExpected += expectedCash;
          sumClosing += closingFloat;
          sumVariance += variance;

          return {
            terminalName: term?.name || s.terminalId || 'POS Terminal',
            staffName: s.staffName || term?.staffName || s.teamMemberId || 'Cashier',
            status: String(s.status || 'OPEN').toUpperCase(),
            openedAt: s.openedAt || s.createdAt || '',
            closedAt: s.closedAt || '',
            openingFloat,
            expectedCash,
            closingFloat,
            variance,
          };
        });

        totals = {
          openingFloat: sumOpening,
          expectedCash: sumExpected,
          closingFloat: sumClosing,
          variance: sumVariance,
        };

        summaryCards = [
          { key: 'shifts', label: 'Total Shifts', labelAr: 'إجمالي الورديات', value: rows.length, format: 'number' },
          { key: 'expected', label: 'Expected Cash', labelAr: 'النقد المتوقع', value: sumExpected, format: 'currency' },
          { key: 'closing', label: 'Counted Cash', labelAr: 'الجرد الفعلي', value: sumClosing, format: 'currency' },
          { key: 'variance', label: 'Net Variance', labelAr: 'صافي الفرق', value: sumVariance, format: 'currency', tone: sumVariance < 0 ? 'danger' : 'positive' },
        ];
        break;
      }

      case ReportType.CUSTOMERS_CRM: {
        const ordersRaw = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.TRANSACTIONS, {
          filters: [{ field: 'storeId', op: '==', value: storeId }],
          limit: 1000,
        });

        const map = new Map<
          string,
          { name: string; phone: string; email: string; ordersCount: number; totalSpent: number; lastOrderAt: string }
        >();

        for (const o of ordersRaw) {
          if (!this.inDateRange(o.createdAt, dto.dateFrom, dto.dateTo)) continue;
          if (channelFilter !== 'ALL' && String(o.channel || 'ONLINE').toUpperCase() !== channelFilter)
            continue;
          const key = String(o.customerPhone || o.customerEmail || o.customerName || 'walkin')
            .trim()
            .toLowerCase();
          const cur = map.get(key) || {
            name: o.customerName || 'Guest Customer',
            phone: o.customerPhone || '—',
            email: o.customerEmail || '—',
            ordersCount: 0,
            totalSpent: 0,
            lastOrderAt: '',
          };
          cur.ordersCount += 1;
          cur.totalSpent += Number(o.totalAmount ?? o.amount ?? 0);
          if (!cur.lastOrderAt || (this.toTimestamp(o.createdAt) || 0) > (this.toTimestamp(cur.lastOrderAt) || 0)) {
            cur.lastOrderAt = o.createdAt || '';
          }
          map.set(key, cur);
        }

        const list = Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
        let sumOrders = 0;
        let sumSpent = 0;
        let repeatBuyers = 0;

        rows = list.map((c) => {
          sumOrders += c.ordersCount;
          sumSpent += c.totalSpent;
          if (c.ordersCount > 1) repeatBuyers++;
          const avgOrderValue = c.ordersCount > 0 ? c.totalSpent / c.ordersCount : 0;
          const segment = c.ordersCount >= 5 ? 'VIP' : c.ordersCount >= 2 ? 'REPEAT' : 'NEW';
          return {
            name: c.name,
            phone: c.phone,
            email: c.email,
            ordersCount: c.ordersCount,
            totalSpent: c.totalSpent,
            avgOrderValue,
            segment,
            lastOrderAt: c.lastOrderAt,
          };
        });

        totals = {
          ordersCount: sumOrders,
          totalSpent: sumSpent,
        };

        summaryCards = [
          { key: 'customers', label: 'Unique Customers', labelAr: 'العملاء الفريدون', value: rows.length, format: 'number' },
          { key: 'repeat', label: 'Repeat Buyers', labelAr: 'العملاء المتكررون', value: repeatBuyers, format: 'number', tone: 'positive' },
          { key: 'spent', label: 'Lifetime Spend', labelAr: 'إجمالي الإنفاق', value: sumSpent, format: 'currency', tone: 'positive' },
          { key: 'avgLtv', label: 'Avg. Spend / Customer', labelAr: 'متوسط الإنفاق للعميل', value: rows.length > 0 ? sumSpent / rows.length : 0, format: 'currency' },
        ];
        break;
      }

      case ReportType.DISCOUNTS_PROMOS: {
        const promosRaw = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.PROMO_CODES, {
          filters: [{ field: 'storeId', op: '==', value: storeId }],
          limit: 300,
        });

        const filtered = promosRaw.filter((p) => {
          if (statusFilter && statusFilter !== 'ALL' && String(p.status || 'ACTIVE').toUpperCase() !== statusFilter)
            return false;
          return true;
        });

        let sumRedemptions = 0;
        let activeCount = 0;

        rows = filtered.map((p) => {
          const usedCount = Number(p.usedCount || 0);
          sumRedemptions += usedCount;
          if (String(p.status || 'ACTIVE').toUpperCase() === 'ACTIVE') activeCount++;
          return {
            code: p.code || '—',
            title: p.title || p.code || 'Promo',
            discountType: String(p.discountType || 'PERCENTAGE').toUpperCase(),
            discountValue: Number(p.discountValue || 0),
            usedCount,
            usageLimit: Number(p.usageLimit || 0),
            minOrderAmount: Number(p.minOrderAmount || 0),
            status: String(p.status || 'ACTIVE').toUpperCase(),
          };
        });

        totals = { usedCount: sumRedemptions };
        summaryCards = [
          { key: 'campaigns', label: 'Total Promo Codes', labelAr: 'إجمالي الأكواد', value: rows.length, format: 'number' },
          { key: 'active', label: 'Active Campaigns', labelAr: 'الحملات النشطة', value: activeCount, format: 'number', tone: 'positive' },
          { key: 'redemptions', label: 'Total Redemptions', labelAr: 'إجمالي الاستخدامات', value: sumRedemptions, format: 'number' },
        ];
        break;
      }

      case ReportType.TEAM_ACTIVITY: {
        const [employeesRaw, featureCfg] = await Promise.all([
          this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
            filters: [{ field: 'storeId', op: '==', value: storeId }],
            limit: 300,
          }),
          this.featureConfig ? this.featureConfig.getRawConfig(storeId) : Promise.resolve(null),
        ]);

        const filtered = employeesRaw.filter((e) => {
          if (e.deletedAt) return false;
          if (statusFilter && statusFilter !== 'ALL' && String(e.status || 'ACTIVE').toUpperCase() !== statusFilter)
            return false;
          return true;
        });

        let activeStaff = 0;
        let totalOverrides = 0;

        rows = filtered.map((e) => {
          const st = String(e.status || 'ACTIVE').toUpperCase();
          if (st === 'ACTIVE') activeStaff++;
          const overrideRec =
            featureCfg?.userOverrides?.[e.id] ||
            (e.employeeId ? featureCfg?.userOverrides?.[e.employeeId] : undefined) ||
            (e.userId ? featureCfg?.userOverrides?.[e.userId] : undefined);
          const customOverridesCount = overrideRec ? Object.keys(overrideRec.features || {}).length : 0;
          totalOverrides += customOverridesCount;

          return {
            employeeId: e.employeeId || e.id.slice(0, 8),
            name: e.name || 'Staff Member',
            email: e.email || '—',
            role: String(e.role || 'STAFF').toUpperCase(),
            posNodeScope: e.posNodeScope === 'dedicated' ? e.posNodeId || 'Dedicated' : 'All Terminals',
            shiftWindow: e.shiftStart && e.shiftEnd ? `${e.shiftStart} - ${e.shiftEnd}` : 'Flexible',
            customOverridesCount,
            status: st,
          };
        });

        totals = { customOverridesCount: totalOverrides };
        summaryCards = [
          { key: 'staff', label: 'Total Team Members', labelAr: 'إجمالي فريق العمل', value: rows.length, format: 'number' },
          { key: 'active', label: 'Active Accounts', labelAr: 'الحسابات النشطة', value: activeStaff, format: 'number', tone: 'positive' },
          { key: 'overrides', label: 'Custom Permission Rules', labelAr: 'قواعد صلاحيات مخصصة', value: totalOverrides, format: 'number' },
        ];
        break;
      }
    }

    const activeColumns =
      dto.selectedColumns && dto.selectedColumns.length > 0
        ? template.columns.filter((c) => dto.selectedColumns!.includes(c.key))
        : template.columns;

    const finalColumns = activeColumns.length > 0 ? activeColumns : template.columns;
    const reportRef = `RPT-${dto.reportType.slice(0, 4)}-${Date.now().toString(36).toUpperCase()}`;

    return {
      reportRef,
      reportType: dto.reportType,
      title: dto.customTitle?.trim() || template.title,
      titleAr: dto.customTitle?.trim() || template.titleAr,
      subtitle: template.subtitle,
      subtitleAr: template.subtitleAr,
      locale,
      orientation,
      paperSize,
      generatedAt: new Date().toISOString(),
      dateRange: {
        from: dto.dateFrom || null,
        to: dto.dateTo || null,
      },
      filtersApplied: {
        channel: channelFilter,
        status: statusFilter,
        category: dto.category || null,
      },
      store: {
        id: store.id,
        name: store.name || 'Matager Store',
        legalName: store.legalName || undefined,
        currency,
        taxRate: Number(store.taxRate ?? 14),
        phone: store.phone || undefined,
        email: store.email || undefined,
        address: store.address || undefined,
        city: store.city || undefined,
        country: store.country || undefined,
        logoUrl: store.logoUrl || undefined,
        subdomain: store.subdomain || undefined,
      },
      summaryCards: dto.includeSummary === false ? [] : summaryCards,
      columns: finalColumns,
      allColumns: template.columns,
      rows,
      totals,
      rowCount: rows.length,
      notes: dto.notes?.trim() || null,
    };
  }

  async exportExcel(storeId: string, dto: GenerateReportDto) {
    const report = await this.generateReport(storeId, dto);
    const isAr = report.locale === 'ar';
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Matager EG Reporting Engine';
    workbook.created = new Date();

    const colCount = Math.max(report.columns.length, 4);
    const title = isAr ? report.titleAr : report.title;
    const subtitle = isAr ? report.subtitleAr : report.subtitle;
    const rangeText =
      report.dateRange.from || report.dateRange.to
        ? `${report.dateRange.from || (isAr ? 'البداية' : 'Start')} — ${report.dateRange.to || (isAr ? 'الآن' : 'Present')}`
        : isAr
          ? 'كل الفترات'
          : 'All Time';
    const generatedText = new Date(report.generatedAt).toLocaleString(
      isAr ? 'ar-EG' : 'en-US',
      {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      },
    );

    // Unified Report Sheet matching the live on-screen report preview 1-to-1
    const sheet = workbook.addWorksheet(isAr ? 'التقرير' : 'Report', {
      views: [{ rightToLeft: isAr }],
      pageSetup: {
        paperSize: (report.paperSize === 'LETTER' ? 1 : 9) as ExcelJS.PaperSize,
        orientation: report.orientation,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    // Set column widths upfront to match report columns
    for (let i = 0; i < colCount; i++) {
      const colDef = report.columns[i];
      sheet.getColumn(i + 1).width = colDef ? Math.max(colDef.width || 18, 14) : 18;
    }

    // Row 1: Brand Header Banner (Store Name + Report Title)
    sheet.mergeCells(1, 1, 1, colCount);
    const r1 = sheet.getRow(1);
    r1.height = 30;
    const c1 = sheet.getCell(1, 1);
    c1.value = `${report.store.name} — ${title}`;
    c1.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    c1.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' };

    // Row 2: Subtitle & Reference
    sheet.mergeCells(2, 1, 2, colCount);
    const r2 = sheet.getRow(2);
    r2.height = 20;
    const c2 = sheet.getCell(2, 1);
    c2.value = `${subtitle}  |  ${report.reportRef}`;
    c2.font = { name: 'Arial', size: 10, color: { argb: 'FFCBD5E1' } };
    c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    c2.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' };

    // Row 3: Exact Metadata Strip matching ReportPrintPreview
    sheet.mergeCells(3, 1, 3, colCount);
    const r3 = sheet.getRow(3);
    r3.height = 22;
    const c3 = sheet.getCell(3, 1);
    c3.value = [
      `${isAr ? 'الفترة:' : 'Period:'} ${rangeText}`,
      `${isAr ? 'العملة:' : 'Currency:'} ${report.store.currency}`,
      `${isAr ? 'القناة:' : 'Channel:'} ${report.filtersApplied.channel}`,
      `${isAr ? 'السجلات:' : 'Records:'} ${report.rowCount}`,
      `${isAr ? 'تاريخ الإصدار:' : 'Generated:'} ${generatedText}`,
    ].join('   •   ');
    c3.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FF334155' } };
    c3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    c3.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' };

    let currentRow = 4;

    // Optional KPI Summary Cards (exact parity with displayed summaryCards)
    if (report.summaryCards.length > 0) {
      currentRow++; // blank spacer row
      const kpiLabelRow = sheet.getRow(currentRow);
      kpiLabelRow.height = 19;
      const kpiValueRow = sheet.getRow(currentRow + 1);
      kpiValueRow.height = 24;

      report.summaryCards.forEach((card, idx) => {
        const colIdx = idx + 1;
        const lblCell = kpiLabelRow.getCell(colIdx);
        lblCell.value = isAr ? card.labelAr : card.label;
        lblCell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF64748B' } };
        lblCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        lblCell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' };
        lblCell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };

        const valCell = kpiValueRow.getCell(colIdx);
        if (card.format === 'currency' && Number.isFinite(Number(card.value))) {
          valCell.value = Number(card.value);
          valCell.numFmt = `#,##0.00 "${report.store.currency}"`;
        } else if (card.format === 'number' && Number.isFinite(Number(card.value))) {
          valCell.value = Number(card.value);
          valCell.numFmt = '#,##0';
        } else if (card.format === 'percent' && Number.isFinite(Number(card.value))) {
          valCell.value = Number(card.value) / 100;
          valCell.numFmt = '0.0%';
        } else {
          valCell.value = String(card.value ?? '—');
        }
        valCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF0F172A' } };
        valCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        valCell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' };
        valCell.border = {
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      });

      currentRow += 2;
    }

    currentRow++; // blank spacer before table

    // Table Header Row (exact visible columns in exact order)
    const tableHeaderRowIdx = currentRow;
    const headerRow = sheet.getRow(tableHeaderRowIdx);
    headerRow.height = 26;
    report.columns.forEach((col, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = isAr ? col.labelAr : col.label;
      cell.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          col.align === 'right'
            ? isAr
              ? 'left'
              : 'right'
            : col.align === 'center'
              ? 'center'
              : isAr
                ? 'right'
                : 'left',
      };
      cell.border = {
        bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      };
    });
    currentRow++;

    // Data Rows (exact parity with ReportPrintPreview)
    if (report.rows.length === 0) {
      sheet.mergeCells(currentRow, 1, currentRow, report.columns.length);
      const emptyCell = sheet.getCell(currentRow, 1);
      emptyCell.value = isAr
        ? 'لا توجد بيانات مطابقة للفلاتر المختارة.'
        : 'No records match the selected filters.';
      emptyCell.font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF64748B' } };
      emptyCell.alignment = { vertical: 'middle', horizontal: 'center' };
      sheet.getRow(currentRow).height = 26;
      currentRow++;
    } else {
      report.rows.forEach((row, idx) => {
        const added = sheet.getRow(currentRow);
        added.height = 21;
        report.columns.forEach((col, cIdx) => {
          const cell = added.getCell(cIdx + 1);
          const raw = row[col.key];
          if (col.format === 'currency') {
            const num = Number(raw);
            cell.value = Number.isFinite(num) ? num : 0;
            cell.numFmt = `#,##0.00 "${report.store.currency}"`;
          } else if (col.format === 'number') {
            const num = Number(raw);
            cell.value = Number.isFinite(num) ? num : 0;
            cell.numFmt = '#,##0';
          } else if (col.format === 'percent') {
            const num = Number(raw);
            cell.value = Number.isFinite(num) ? num / 100 : 0;
            cell.numFmt = '0.0%';
          } else if (col.format === 'date') {
            cell.value = this.formatCellText(raw, 'date', report.store.currency, report.locale);
          } else {
            cell.value = raw === null || raw === undefined || raw === '' ? '—' : String(raw);
          }

          cell.font = { name: 'Arial', size: 10, color: { argb: 'FF0F172A' } };
          cell.alignment = {
            vertical: 'middle',
            horizontal:
              col.align === 'right'
                ? isAr
                  ? 'left'
                  : 'right'
                : col.align === 'center'
                  ? 'center'
                  : isAr
                    ? 'right'
                    : 'left',
          };
          if (idx % 2 === 1) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          }
          cell.border = {
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          };
        });
        currentRow++;
      });
    }

    // Exact Totals Row
    if (report.totals) {
      const totalRow = sheet.getRow(currentRow);
      totalRow.height = 24;
      report.columns.forEach((col, i) => {
        const cell = totalRow.getCell(i + 1);
        if (i === 0) {
          cell.value = isAr ? 'الإجمالي' : 'TOTAL';
        } else if (col.key in report.totals!) {
          const num = report.totals![col.key];
          if (col.format === 'currency') {
            cell.value = num;
            cell.numFmt = `#,##0.00 "${report.store.currency}"`;
          } else if (col.format === 'number') {
            cell.value = num;
            cell.numFmt = '#,##0';
          } else if (col.format === 'percent') {
            cell.value = num / 100;
            cell.numFmt = '0.0%';
          } else {
            cell.value = num;
          }
        } else {
          cell.value = '';
        }
        cell.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
        cell.alignment = {
          vertical: 'middle',
          horizontal:
            col.align === 'right'
              ? isAr
                ? 'left'
                : 'right'
              : col.align === 'center'
                ? 'center'
                : isAr
                  ? 'right'
                  : 'left',
        };
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF94A3B8' } },
          bottom: { style: 'medium', color: { argb: 'FF94A3B8' } },
        };
      });
      currentRow++;
    }

    // Exact Notes Row (when present)
    if (report.notes) {
      currentRow++;
      sheet.mergeCells(currentRow, 1, currentRow, report.columns.length);
      const notesCell = sheet.getCell(currentRow, 1);
      notesCell.value = `${isAr ? 'ملاحظات:' : 'Notes:'} ${report.notes}`;
      notesCell.font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF334155' } };
      notesCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      notesCell.alignment = { vertical: 'middle', horizontal: isAr ? 'right' : 'left' };
      sheet.getRow(currentRow).height = 24;
    }

    // Auto-filter on the exact data table range
    if (report.rows.length > 0) {
      sheet.autoFilter = {
        from: { row: tableHeaderRowIdx, column: 1 },
        to: { row: tableHeaderRowIdx + report.rows.length, column: report.columns.length },
      };
    }

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const safeSlug = report.reportType.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const dateStamp = new Date().toISOString().slice(0, 10);

    return {
      buffer,
      filename: `matager_${safeSlug}_${dateStamp}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }

  async exportPdf(storeId: string, dto: GenerateReportDto) {
    const report = await this.generateReport(storeId, dto);
    const isAr = report.locale === 'ar';
    const baseDir: 'ltr' | 'rtl' = isAr ? 'rtl' : 'ltr';
    const fonts = resolvePdfArabicFonts();

    const title = isAr ? report.titleAr : report.title;
    const subtitle = isAr ? report.subtitleAr : report.subtitle;

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: report.paperSize,
        layout: report.orientation,
        margin: 36,
        bufferPages: true,
        info: {
          Title: `${report.store.name} - ${title}`,
          Author: 'Matager EG Reporting Engine',
          Subject: subtitle,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Register bundled Arabic + Latin TTF fonts (Tajawal) so Arabic text renders properly
      let fontRegular = 'Helvetica';
      let fontBold = 'Helvetica-Bold';
      if (fonts.regular) {
        doc.registerFont('MatagerRegular', fonts.regular);
        fontRegular = 'MatagerRegular';
      }
      if (fonts.bold) {
        doc.registerFont('MatagerBold', fonts.bold);
        fontBold = 'MatagerBold';
      } else {
        fontBold = fontRegular;
      }

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const startX = doc.page.margins.left;
      const defaultAlign: 'left' | 'right' = isAr ? 'right' : 'left';
      const oppositeAlign: 'left' | 'right' = isAr ? 'left' : 'right';

      // Brand Header Banner (mirrored for RTL)
      doc.rect(startX, 30, pageWidth, 62).fill('#0F172A');

      const primaryBlockX = isAr ? startX + pageWidth * 0.38 : startX + 14;
      const primaryBlockW = pageWidth * 0.6 - 14;
      const metaBlockX = isAr ? startX + 14 : startX + pageWidth * 0.62;
      const metaBlockW = pageWidth * 0.35;

      doc.fillColor('#FFFFFF').font(fontBold).fontSize(15);
      drawPdfText(doc, report.store.name, primaryBlockX, 38, {
        width: primaryBlockW,
        align: defaultAlign,
        baseDirection: baseDir,
        ellipsis: true,
        lineBreak: false,
      });
      doc.fillColor('#CBD5E1').font(fontRegular).fontSize(10);
      drawPdfText(doc, title, primaryBlockX, 58, {
        width: primaryBlockW,
        align: defaultAlign,
        baseDirection: baseDir,
        ellipsis: true,
        lineBreak: false,
      });
      doc.fillColor('#94A3B8').font(fontRegular).fontSize(7.5);
      drawPdfText(doc, subtitle, primaryBlockX, 74, {
        width: primaryBlockW,
        align: defaultAlign,
        baseDirection: baseDir,
        ellipsis: true,
        lineBreak: false,
      });

      const generatedLabel = isAr
        ? `الإصدار: ${report.generatedAt.slice(0, 16).replace('T', ' ')}`
        : `Generated: ${report.generatedAt.slice(0, 16).replace('T', ' ')} UTC`;

      doc.fillColor('#E2E8F0').font(fontBold).fontSize(9);
      drawPdfText(doc, report.reportRef, metaBlockX, 40, {
        width: metaBlockW,
        align: oppositeAlign,
        baseDirection: 'ltr',
        ellipsis: true,
        lineBreak: false,
      });
      doc.fillColor('#94A3B8').font(fontRegular).fontSize(8);
      drawPdfText(doc, generatedLabel, metaBlockX, 56, {
        width: metaBlockW,
        align: oppositeAlign,
        baseDirection: baseDir,
        ellipsis: true,
        lineBreak: false,
      });

      let cursorY = 104;

      // Date Range & Store Metadata Line
      const rangeLabel =
        report.dateRange.from || report.dateRange.to
          ? isAr
            ? `الفترة: ${report.dateRange.from || 'البداية'} — ${report.dateRange.to || 'الآن'}`
            : `Period: ${report.dateRange.from || 'Start'} to ${report.dateRange.to || 'Present'}`
          : isAr
            ? 'الفترة: كل الفترات'
            : 'Period: All Time';

      const metaParts = isAr
        ? [
            rangeLabel,
            `العملة: ${report.store.currency}`,
            `القناة: ${report.filtersApplied.channel}`,
            `السجلات: ${report.rowCount}`,
          ]
        : [
            rangeLabel,
            `Currency: ${report.store.currency}`,
            `Channel: ${report.filtersApplied.channel}`,
            `Records: ${report.rowCount}`,
          ];

      doc.fillColor('#475569').font(fontRegular).fontSize(8.5);
      drawPdfText(doc, metaParts.join('   |   '), startX, cursorY, {
        width: pageWidth,
        align: defaultAlign,
        baseDirection: baseDir,
        ellipsis: true,
        lineBreak: false,
      });
      cursorY += 18;

      // KPI Summary Cards (right-to-left order when Arabic)
      if (report.summaryCards.length > 0) {
        const cards = report.summaryCards.slice(0, 4);
        const orderedCards = isAr ? [...cards].reverse() : cards;
        const gap = 10;
        const cardW = (pageWidth - gap * (orderedCards.length - 1)) / orderedCards.length;
        const cardH = 46;

        orderedCards.forEach((card, idx) => {
          const x = startX + idx * (cardW + gap);
          doc.roundedRect(x, cursorY, cardW, cardH, 4).fillAndStroke('#F8FAFC', '#CBD5E1');
          const lbl = isAr ? card.labelAr : card.label.toUpperCase();
          doc.fillColor('#64748B').font(fontRegular).fontSize(7.5);
          drawPdfText(doc, lbl, x + 8, cursorY + 7, {
            width: cardW - 16,
            align: defaultAlign,
            baseDirection: baseDir,
            ellipsis: true,
            lineBreak: false,
          });
          const valText = this.formatCellText(
            card.value,
            card.format,
            report.store.currency,
            report.locale,
          );
          doc.fillColor('#0F172A').font(fontBold).fontSize(10.5);
          drawPdfText(doc, valText, x + 8, cursorY + 22, {
            width: cardW - 16,
            align: defaultAlign,
            baseDirection: baseDir,
            ellipsis: true,
            lineBreak: false,
          });
        });

        cursorY += cardH + 16;
      }

      // Table Rendering (columns reversed visually for RTL so col 0 appears on the right)
      const displayCols = isAr ? [...report.columns].reverse() : report.columns;
      const totalWeight = displayCols.reduce((s, c) => s + (c.width || 16), 0);
      const colWidths = displayCols.map((c) => ((c.width || 16) / totalWeight) * pageWidth);
      const rowHeight = 22;

      const resolveColAlign = (col: ReportColumnDef): 'left' | 'right' | 'center' => {
        if (col.align === 'center') return 'center';
        if (col.align === 'right') return isAr ? 'left' : 'right';
        return defaultAlign;
      };

      const drawTableHeader = (y: number) => {
        doc.rect(startX, y, pageWidth, 24).fill('#1E293B');
        let x = startX;
        displayCols.forEach((col, i) => {
          doc.fillColor('#FFFFFF').font(fontBold).fontSize(8);
          drawPdfText(doc, isAr ? col.labelAr : col.label, x + 4, y + 7, {
            width: colWidths[i] - 8,
            align: resolveColAlign(col),
            baseDirection: baseDir,
            ellipsis: true,
            lineBreak: false,
          });
          x += colWidths[i];
        });
        return y + 24;
      };

      cursorY = drawTableHeader(cursorY);
      const maxY = doc.page.height - doc.page.margins.bottom - 36;

      report.rows.forEach((row, rIdx) => {
        if (cursorY + rowHeight > maxY) {
          doc.addPage();
          cursorY = doc.page.margins.top;
          cursorY = drawTableHeader(cursorY);
        }

        if (rIdx % 2 === 1) {
          doc.rect(startX, cursorY, pageWidth, rowHeight).fill('#F8FAFC');
        }
        doc
          .moveTo(startX, cursorY + rowHeight)
          .lineTo(startX + pageWidth, cursorY + rowHeight)
          .strokeColor('#E2E8F0')
          .lineWidth(0.5)
          .stroke();

        let x = startX;
        displayCols.forEach((col, i) => {
          const text = this.formatCellText(
            row[col.key],
            col.format,
            report.store.currency,
            report.locale,
          );
          doc.fillColor('#0F172A').font(fontRegular).fontSize(7.8);
          drawPdfText(doc, text, x + 4, cursorY + 6, {
            width: colWidths[i] - 8,
            align: resolveColAlign(col),
            baseDirection: baseDir,
            ellipsis: true,
            lineBreak: false,
          });
          x += colWidths[i];
        });

        cursorY += rowHeight;
      });

      // Totals Row
      if (report.totals) {
        if (cursorY + 26 > maxY) {
          doc.addPage();
          cursorY = doc.page.margins.top;
        }
        doc.rect(startX, cursorY, pageWidth, 24).fill('#E2E8F0');
        const firstColKey = report.columns[0]?.key;
        let x = startX;
        displayCols.forEach((col, i) => {
          let text = '';
          if (col.key === firstColKey) text = isAr ? 'الإجمالي' : 'TOTAL';
          else if (col.key in report.totals!) {
            text = this.formatCellText(
              report.totals![col.key],
              col.format,
              report.store.currency,
              report.locale,
            );
          }
          doc.fillColor('#0F172A').font(fontBold).fontSize(8);
          drawPdfText(doc, text, x + 4, cursorY + 7, {
            width: colWidths[i] - 8,
            align: resolveColAlign(col),
            baseDirection: baseDir,
            ellipsis: true,
            lineBreak: false,
          });
          x += colWidths[i];
        });
        cursorY += 28;
      }

      if (report.notes) {
        if (cursorY + 34 > maxY) {
          doc.addPage();
          cursorY = doc.page.margins.top;
        }
        doc.fillColor('#334155').font(fontBold).fontSize(8.5);
        drawPdfText(doc, isAr ? 'ملاحظات:' : 'Notes:', startX, cursorY, {
          width: pageWidth,
          align: defaultAlign,
          baseDirection: baseDir,
          lineBreak: false,
        });
        doc.fillColor('#475569').font(fontRegular).fontSize(8.5);
        drawPdfText(doc, report.notes, startX, cursorY + 13, {
          width: pageWidth,
          align: defaultAlign,
          baseDirection: baseDir,
          lineBreak: true,
        });
      }

      // Page Numbers Footer
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const footerY = doc.page.height - 26;
        const brandFooter = isAr
          ? `${report.store.name} • نظام تقارير متاجر • مستند رسمي`
          : `${report.store.name} • Powered by Matager EG • Confidential`;
        const pageFooter = isAr
          ? `صفحة ${i + 1} من ${range.count}`
          : `Page ${i + 1} of ${range.count}`;

        doc.fillColor('#94A3B8').font(fontRegular).fontSize(7.5);
        drawPdfText(
          doc,
          brandFooter,
          isAr ? startX + pageWidth * 0.3 : startX,
          footerY,
          {
            width: pageWidth * 0.7,
            align: defaultAlign,
            baseDirection: baseDir,
            ellipsis: true,
            lineBreak: false,
          },
        );
        drawPdfText(
          doc,
          pageFooter,
          isAr ? startX : startX + pageWidth * 0.7,
          footerY,
          {
            width: pageWidth * 0.3,
            align: oppositeAlign,
            baseDirection: baseDir,
            ellipsis: true,
            lineBreak: false,
          },
        );
      }

      doc.end();
    });

    const safeSlug = report.reportType.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const dateStamp = new Date().toISOString().slice(0, 10);

    return {
      buffer,
      filename: `matager_${safeSlug}_${dateStamp}.pdf`,
      mimeType: 'application/pdf',
    };
  }
}
