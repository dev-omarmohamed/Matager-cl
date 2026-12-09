/**
 * Server-Authoritative Egyptian Shipping, Delivery Zone & Payment Eligibility Calculator
 *
 * Uses merchant-configured `store.fulfillmentConfig` (deliveryZones, freeShippingThreshold,
 * onlinePayments) with safe defaults for Egyptian retail.
 */

import { normalizeSearchText } from './arabic-search.util';

export interface DeliveryZoneConfig {
  id: string;
  name: string;
  nameAr?: string;
  governorates?: string[];
  fee: number;
  eta: string;
  codAllowed?: boolean;
}

export interface AvailablePaymentMethod {
  id: 'Cash on Delivery' | 'Card' | 'Mobile Wallet' | 'InstaPay' | 'Bank Transfer';
  enabled: boolean;
  codFee?: number;
  reason?: string;
  instructions?: string;
}

export interface ShippingQuoteResult {
  zoneId: string | null;
  zoneName: string;
  eta: string;
  baseShippingFee: number;
  shippingFee: number;
  freeShippingApplied: boolean;
  freeShippingReason?: 'THRESHOLD' | 'PROMO_CODE' | 'ALL_ITEMS_FREE_DELIVERY' | 'PICKUP';
  freeShippingThreshold: number;
  freeShippingRemaining: number;
  codFee: number;
  availablePaymentMethods: AvailablePaymentMethod[];
  deliveryZones: DeliveryZoneConfig[];
}

export const DEFAULT_EGYPT_DELIVERY_ZONES: DeliveryZoneConfig[] = [
  {
    id: 'cairo-giza',
    name: 'Cairo & Giza',
    nameAr: 'القاهرة والجيزة',
    governorates: ['cairo', 'giza', 'القاهرة', 'الجيزة', 'القاهره', 'الجيزه'],
    fee: 65,
    eta: '24-48h',
    codAllowed: true,
  },
  {
    id: 'alex-delta',
    name: 'Alexandria & Delta',
    nameAr: 'الإسكندرية والدلتا',
    governorates: [
      'alexandria',
      'dakahlia',
      'sharqia',
      'gharbia',
      'monufia',
      'qalyubia',
      'beheira',
      'kafr el-sheikh',
      'damietta',
      'port said',
      'ismailia',
      'suez',
      'الاسكندريه',
      'الدقهليه',
      'الشرقيه',
      'الغربيه',
      'المنوفيه',
      'القليوبيه',
      'البحيره',
      'كفر الشيخ',
      'دمياط',
      'بورسعيد',
      'الاسماعيليه',
      'السويس',
    ],
    fee: 85,
    eta: '2-3 days',
    codAllowed: true,
  },
  {
    id: 'upper-egypt-sinai',
    name: 'Upper Egypt & Red Sea',
    nameAr: 'الصعيد والبحر الأحمر وسيناء',
    governorates: [
      'fayoum',
      'beni suef',
      'minya',
      'asyut',
      'sohag',
      'qena',
      'luxor',
      'aswan',
      'red sea',
      'matrouh',
      'new valley',
      'north sinai',
      'south sinai',
      'الفيوم',
      'بني سويف',
      'المنيا',
      'اسيوط',
      'سوهاج',
      'قنا',
      'الاقصر',
      'اسوان',
      'البحر الاحمر',
      'مطروح',
      'الوادي الجديد',
      'شمال سيناء',
      'جنوب سيناء',
    ],
    fee: 110,
    eta: '3-5 days',
    codAllowed: true,
  },
];

export function resolveStoreDeliveryZones(store: Record<string, any>): DeliveryZoneConfig[] {
  const ff = (store?.fulfillmentConfig || {}) as Record<string, any>;
  if (Array.isArray(ff.deliveryZones) && ff.deliveryZones.length > 0) {
    return ff.deliveryZones
      .filter((z: any) => z && typeof z === 'object' && z.name)
      .map((z: any) => ({
        id: String(z.id || z.name),
        name: String(z.name),
        nameAr: z.nameAr ? String(z.nameAr) : undefined,
        governorates: Array.isArray(z.governorates) ? z.governorates.map(String) : undefined,
        fee: Math.max(0, Number(z.fee || 0)),
        eta: String(z.eta || '2-3 days'),
        codAllowed: z.codAllowed !== false,
      }));
  }
  return DEFAULT_EGYPT_DELIVERY_ZONES;
}

export function matchDeliveryZone(
  zones: DeliveryZoneConfig[],
  opts: { deliveryZoneId?: string; governorate?: string; shippingAddress?: string },
): DeliveryZoneConfig | null {
  if (zones.length === 0) return null;

  if (opts.deliveryZoneId) {
    const exact = zones.find((z) => z.id === opts.deliveryZoneId);
    if (exact) return exact;
  }

  const probe = normalizeSearchText(opts.governorate || opts.shippingAddress || '');
  if (probe) {
    for (const zone of zones) {
      if (Array.isArray(zone.governorates)) {
        for (const gov of zone.governorates) {
          const normGov = normalizeSearchText(gov);
          if (normGov && probe.includes(normGov)) {
            return zone;
          }
        }
      }
      const normName = normalizeSearchText(zone.name);
      const normNameAr = normalizeSearchText(zone.nameAr);
      if ((normName && probe.includes(normName)) || (normNameAr && probe.includes(normNameAr))) {
        return zone;
      }
    }
  }

  return zones[0];
}

export function calculateStorefrontShippingAndPayments(params: {
  store: Record<string, any>;
  subtotalAfterDiscount: number;
  allItemsFreeDelivery: boolean;
  promoIsFreeShipping: boolean;
  deliveryMethod?: 'DELIVERY' | 'PICKUP';
  deliveryZoneId?: string;
  governorate?: string;
  shippingAddress?: string;
  paymentMethod?: string;
}): ShippingQuoteResult {
  const ff = (params.store?.fulfillmentConfig || {}) as Record<string, any>;
  const payCfg = (ff.onlinePayments || {}) as Record<string, any>;
  const zones = resolveStoreDeliveryZones(params.store);
  const freeShippingThreshold = Math.max(0, Number(ff.freeShippingThreshold || 0));

  const isPickup = params.deliveryMethod === 'PICKUP' && Boolean(ff.pickupEnabled);
  const matchedZone = isPickup
    ? null
    : matchDeliveryZone(zones, {
        deliveryZoneId: params.deliveryZoneId,
        governorate: params.governorate,
        shippingAddress: params.shippingAddress,
      });

  const baseShippingFee = isPickup ? 0 : matchedZone ? matchedZone.fee : 0;
  let shippingFee = baseShippingFee;
  let freeShippingApplied = false;
  let freeShippingReason: ShippingQuoteResult['freeShippingReason'];

  if (isPickup) {
    shippingFee = 0;
    freeShippingApplied = true;
    freeShippingReason = 'PICKUP';
  } else if (params.promoIsFreeShipping) {
    shippingFee = 0;
    freeShippingApplied = true;
    freeShippingReason = 'PROMO_CODE';
  } else if (params.allItemsFreeDelivery && params.subtotalAfterDiscount > 0) {
    shippingFee = 0;
    freeShippingApplied = true;
    freeShippingReason = 'ALL_ITEMS_FREE_DELIVERY';
  } else if (freeShippingThreshold > 0 && params.subtotalAfterDiscount >= freeShippingThreshold) {
    shippingFee = 0;
    freeShippingApplied = true;
    freeShippingReason = 'THRESHOLD';
  }

  const freeShippingRemaining =
    freeShippingThreshold > 0 && !freeShippingApplied
      ? Math.max(0, freeShippingThreshold - params.subtotalAfterDiscount)
      : 0;

  const codEnabledInStore = payCfg.cod !== false;
  const codAllowedInZone = isPickup || (matchedZone ? matchedZone.codAllowed !== false : true);
  const codMaxAmount = Number(payCfg.codMaxAmount || 0);
  const codExceedsLimit = codMaxAmount > 0 && params.subtotalAfterDiscount > codMaxAmount;
  const codFeeAmount = Math.max(0, Number(payCfg.codFee || 0));
  const codEnabled = codEnabledInStore && codAllowedInZone && !codExceedsLimit;

  const availablePaymentMethods: AvailablePaymentMethod[] = [
    {
      id: 'Cash on Delivery',
      enabled: codEnabled,
      codFee: codFeeAmount,
      ...(codExceedsLimit
        ? { reason: `Cash on Delivery is unavailable for orders above ${codMaxAmount}` }
        : !codAllowedInZone
          ? { reason: 'Cash on Delivery is not available for this delivery zone' }
          : {}),
    },
    {
      id: 'Card',
      enabled: payCfg.kashier !== false,
    },
    {
      id: 'Mobile Wallet',
      enabled: payCfg.wallet !== false,
    },
    {
      id: 'InstaPay',
      enabled: Boolean(payCfg.instapay),
      ...(payCfg.instapayHandle ? { instructions: String(payCfg.instapayHandle) } : {}),
    },
    {
      id: 'Bank Transfer',
      enabled: Boolean(payCfg.bankTransfer),
      ...(payCfg.bankTransferDetails ? { instructions: String(payCfg.bankTransferDetails) } : {}),
    },
  ];

  const isCodSelected =
    String(params.paymentMethod || '')
      .trim()
      .toLowerCase()
      .includes('cash') ||
    String(params.paymentMethod || '')
      .trim()
      .toLowerCase() === 'cod';
  const codFee = isCodSelected && codEnabled ? codFeeAmount : 0;

  return {
    zoneId: matchedZone?.id || null,
    zoneName: isPickup ? 'Store Pickup' : matchedZone?.name || 'Standard Delivery',
    eta: isPickup ? 'Ready in 2-4 hours' : matchedZone?.eta || '2-3 days',
    baseShippingFee,
    shippingFee,
    freeShippingApplied,
    freeShippingReason,
    freeShippingThreshold,
    freeShippingRemaining,
    codFee,
    availablePaymentMethods,
    deliveryZones: zones,
  };
}
