import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { MarketplaceConfigService } from './services/marketplace-config.service';
import { MarketplaceNotificationsService } from './services/marketplace-notifications.service';
import { RfqNegotiationService } from './services/rfq-negotiation.service';
import { WholesaleCommerceService } from './services/wholesale-commerce.service';
import {
  RfqVisibility,
  WholesaleDeliveryModel,
  WholesaleOrderStatus,
  WholesalePaymentMethod,
} from './wholesalers.enums';

function createInMemoryFirestore(seed: Record<string, Record<string, Record<string, unknown>>> = {}) {
  const db = new Map<string, Map<string, Record<string, unknown>>>();
  for (const [col, docs] of Object.entries(seed)) {
    const m = new Map<string, Record<string, unknown>>();
    for (const [id, data] of Object.entries(docs)) {
      m.set(id, { id, ...data });
    }
    db.set(col, m);
  }
  const getCol = (name: string) => {
    if (!db.has(name)) db.set(name, new Map());
    return db.get(name)!;
  };
  let seq = 1;
  return {
    db,
    getById: jest.fn(async (col: string, id: string) => {
      const doc = getCol(col).get(id);
      return doc ? { ...doc } : null;
    }),
    findOne: jest.fn(async (col: string, field: string, value: unknown) => {
      for (const doc of getCol(col).values()) {
        if (doc[field] === value) return { ...doc };
      }
      return null;
    }),
    set: jest.fn(async (col: string, id: string, data: Record<string, unknown>) => {
      const rec = { id, ...data, updatedAt: new Date().toISOString() };
      getCol(col).set(id, rec);
      return { ...rec };
    }),
    create: jest.fn(async (col: string, data: Record<string, unknown>) => {
      const id = `${col.toLowerCase()}_${seq++}`;
      const rec = { id, ...data, createdAt: new Date().toISOString() };
      getCol(col).set(id, rec);
      return { ...rec };
    }),
    update: jest.fn(async (col: string, id: string, updates: Record<string, unknown>) => {
      const prev = getCol(col).get(id) || { id };
      getCol(col).set(id, { ...prev, ...updates, updatedAt: new Date().toISOString() });
    }),
    delete: jest.fn(async (col: string, id: string) => {
      getCol(col).delete(id);
    }),
    query: jest.fn(async (col: string, opts?: { filters?: Array<{ field: string; op: string; value: unknown }> }) => {
      const all = Array.from(getCol(col).values());
      if (!opts?.filters) return all.map((d) => ({ ...d }));
      return all
        .filter((d) => opts.filters!.every((f) => f.op === '==' && d[f.field] === f.value))
        .map((d) => ({ ...d }));
    }),
  };
}

describe('B2B Wholesale Marketplace Workflows & Security', () => {
  const buyerUser: AuthenticatedUser = {
    id: 'buyer_u1',
    email: 'buyer@shop.eg',
    name: 'Cairo Mart',
    role: UserRole.STORE_OWNER,
    storeIds: ['store_1'],
  };
  const attackerUser: AuthenticatedUser = {
    id: 'attacker_u2',
    email: 'evil@shop.eg',
    name: 'Attacker',
    role: UserRole.STORE_OWNER,
    storeIds: ['store_2'],
  };
  const supplier1User: AuthenticatedUser = {
    id: 'sup_u1',
    email: 'sales@nilefoods.eg',
    name: 'Nile Foods Wholesale',
    role: UserRole.WHOLESALER,
    wholesalerId: 'wh_1',
  };
  const supplier2User: AuthenticatedUser = {
    id: 'sup_u2',
    email: 'sales@deltapack.eg',
    name: 'Delta Packaging',
    role: UserRole.WHOLESALER,
    wholesalerId: 'wh_2',
  };

  function setup() {
    const fs = createInMemoryFirestore({
      Store: {
        store_1: { name: 'Cairo Mart', ownerId: 'buyer_u1', deletedAt: null },
        store_2: { name: 'Other Store', ownerId: 'attacker_u2', deletedAt: null },
      },
      Wholesaler: {
        wh_1: {
          userId: 'sup_u1',
          name: 'Nile Foods Wholesale',
          status: 'active',
          verificationStatus: 'APPROVED',
          minOrderValue: 1000,
          currency: 'EGP',
        },
        wh_2: {
          userId: 'sup_u2',
          name: 'Delta Packaging',
          status: 'active',
          verificationStatus: 'APPROVED',
          minOrderValue: 500,
          currency: 'EGP',
        },
      },
      WholesalerProduct: {
        prod_1: {
          wholesalerId: 'wh_1',
          sku: 'OIL-12PK',
          name: 'Cooking Oil Carton',
          category: 'food-beverages',
          basePrice: 1000,
          msrp: 1300,
          moq: 2,
          unit: 'carton',
          unitsPerPack: 12,
          stepMultiple: 1,
          tiers: [{ minQty: 5, price: 900 }],
          stock: 50,
          status: 'active',
        },
        prod_2: {
          wholesalerId: 'wh_2',
          sku: 'BOX-100',
          name: 'Shipping Cartons Bundle',
          category: 'packaging-supplies',
          basePrice: 600,
          msrp: 800,
          moq: 1,
          unit: 'bundle',
          unitsPerPack: 100,
          stepMultiple: 1,
          tiers: [],
          stock: 30,
          status: 'active',
        },
      },
      Product: {
        existing_store_prod: {
          storeId: 'store_1',
          sku: 'OIL-12PK',
          name: 'Cooking Oil 1L Bottle',
          price: 115,
          costPrice: 80,
          stockQty: 10,
        },
      },
    });
    const configService = new MarketplaceConfigService(fs as never);
    const notifService = new MarketplaceNotificationsService(fs as never);
    const rfqService = new RfqNegotiationService(fs as never, configService, notifService);
    const commerceService = new WholesaleCommerceService(fs as never, configService, notifService);
    return { fs, rfqService, commerceService };
  }

  it('runs multi-supplier cart -> split checkout (with idempotency) -> fulfillment -> receive into Matager inventory', async () => {
    const { fs, commerceService } = setup();

    // Add items from two different suppliers
    await commerceService.addOrUpdateCartItem(buyerUser, {
      storeId: 'store_1',
      productId: 'prod_1',
      quantity: 5, // triggers tier price 900 EGP * 5 = 4500 EGP
    });
    const cart = await commerceService.addOrUpdateCartItem(buyerUser, {
      storeId: 'store_1',
      productId: 'prod_2',
      quantity: 2, // 600 * 2 = 1200 EGP
    });
    expect(cart.groups).toHaveLength(2);
    expect(cart.summary.canCheckout).toBe(true);

    // Multi-supplier checkout splits into 2 supplier-isolated orders
    const checkout = await commerceService.checkoutCart(buyerUser, {
      storeId: 'store_1',
      paymentMethod: WholesalePaymentMethod.COD,
      deliveryModel: WholesaleDeliveryModel.SUPPLIER_DELIVERY,
      deliveryAddress: {
        recipientName: 'Ahmed',
        phone: '01012345678',
        governorate: 'Cairo',
        city: 'Nasr City',
        addressLine: '10 Abbas El Akkad St',
      },
      idempotencyKey: 'idem-checkout-1',
    });
    expect(checkout.orders).toHaveLength(2);

    // Idempotency replay returns same orders without duplicating
    const replay = await commerceService.checkoutCart(buyerUser, {
      storeId: 'store_1',
      paymentMethod: WholesalePaymentMethod.COD,
      deliveryModel: WholesaleDeliveryModel.SUPPLIER_DELIVERY,
      deliveryAddress: {
        recipientName: 'Ahmed',
        phone: '01012345678',
        governorate: 'Cairo',
        city: 'Nasr City',
        addressLine: '10 Abbas El Akkad St',
      },
      idempotencyKey: 'idem-checkout-1',
    });
    expect((replay as { idempotentReplay?: boolean }).idempotentReplay).toBe(true);

    const oilOrder = checkout.orders.find((o) => o!.wholesalerId === 'wh_1')!;
    expect(oilOrder.subtotal).toBe(4500);
    expect(oilOrder.commissionAmount).toBeGreaterThan(0);
    expect(oilOrder.supplierPayableAmount).toBe(4500 - oilOrder.commissionAmount);

    // Buyer cannot mark order as SHIPPED
    await expect(
      commerceService.updateOrderStatus(buyerUser, oilOrder.id, {
        status: WholesaleOrderStatus.SHIPPED,
      }),
    ).rejects.toThrow(ForbiddenException);

    // Supplier walks order through valid state machine to DELIVERED
    await commerceService.updateOrderStatus(supplier1User, oilOrder.id, {
      status: WholesaleOrderStatus.CONFIRMED,
    });
    await commerceService.updateOrderStatus(supplier1User, oilOrder.id, {
      status: WholesaleOrderStatus.PREPARING,
    });
    await commerceService.updateOrderStatus(supplier1User, oilOrder.id, {
      status: WholesaleOrderStatus.SHIPPED,
      shipment: { carrier: 'Nile Fleet', trackingNumber: 'NF-991' },
    });
    await commerceService.updateOrderStatus(supplier1User, oilOrder.id, {
      status: WholesaleOrderStatus.DELIVERED,
    });

    // Buyer receives delivered order into Matager store inventory (5 cartons * 12 = +60 pieces)
    const received = await commerceService.receiveOrderIntoStoreInventory(buyerUser, oilOrder.id, {});
    expect(received.receivedIntoInventory).toBe(true);
    expect(received.receivedSummary[0].unitsAdded).toBe(60);

    // Existing store product stock increased from 10 -> 70, retail price preserved at 115!
    const updatedStoreProd = await fs.getById('Product', 'existing_store_prod');
    expect(updatedStoreProd?.stockQty).toBe(70);
    expect(updatedStoreProd?.price).toBe(115);
    expect(updatedStoreProd?.costPrice).toBe(75); // 900 / 12
  });

  it('runs RFQ -> Supplier Quotation -> Revision -> Comparison -> Accept & Convert to Order, with privacy isolation', async () => {
    const { rfqService } = setup();

    // Buyer creates an invited-suppliers RFQ only for wh_1
    const rfq = await rfqService.createRfq(buyerUser, {
      storeId: 'store_1',
      title: 'Monthly Cooking Oil Supply',
      category: 'food-beverages',
      items: [
        {
          productName: 'Cooking Oil 1L',
          quantity: 20,
          preferredUnit: 'carton',
          targetUnitPrice: 880,
        },
      ],
      deliveryGovernorate: 'Cairo',
      visibility: RfqVisibility.INVITED_SUPPLIERS,
      invitedSupplierIds: ['wh_1'],
    });

    // Uninvited supplier (wh_2) is blocked from quoting on private RFQ
    await expect(
      rfqService.submitOrReviseQuotation(supplier2User, rfq.id, {
        items: [{ rfqItemId: 'item_1', productName: 'Cooking Oil 1L', unitPrice: 870, quantity: 20 }],
        shippingFee: 100,
        leadTimeDays: 2,
      }),
    ).rejects.toThrow(ForbiddenException);

    // Invited supplier (wh_1) submits quotation and revises it
    await rfqService.submitOrReviseQuotation(supplier1User, rfq.id, {
      items: [
        {
          rfqItemId: 'item_1',
          productName: 'Cooking Oil 1L',
          unitPrice: 890,
          quantity: 20,
          unitsPerPack: 12,
        },
      ],
      shippingFee: 200,
      leadTimeDays: 2,
    });
    const revised = await rfqService.submitOrReviseQuotation(supplier1User, rfq.id, {
      items: [
        {
          rfqItemId: 'item_1',
          productName: 'Cooking Oil 1L',
          unitPrice: 860,
          quantity: 20,
          unitsPerPack: 12,
        },
      ],
      shippingFee: 100,
      leadTimeDays: 1,
      notes: 'Revised discount for 20 cartons',
    });
    expect(revised.revisionNumber).toBe(2);
    expect(revised.totalAmount).toBe(17300);

    // Cross-tenant attacker cannot compare another store's RFQ quotations
    await expect(rfqService.compareQuotations(attackerUser, rfq.id)).rejects.toThrow(
      ForbiddenException,
    );

    const comparison = await rfqService.compareQuotations(buyerUser, rfq.id);
    expect(comparison.comparisons).toHaveLength(1);
    expect(comparison.comparisons[0].landedCostPerBaseUnit).toBeCloseTo(17300 / 240, 2);

    // Accept quotation and convert to wholesale order
    const converted = await rfqService.acceptQuotationAndConvertToOrder(buyerUser, revised.id, {
      paymentMethod: WholesalePaymentMethod.BANK_TRANSFER,
      deliveryAddress: {
        recipientName: 'Ahmed',
        phone: '01012345678',
        governorate: 'Cairo',
        city: 'Maadi',
        addressLine: 'Street 9',
      },
    });
    expect(converted.order.totalAmount).toBe(17300);
    expect(converted.order.quotationId).toBe(revised.id);

    // Subsequent revision after acceptance is blocked
    await expect(
      rfqService.submitOrReviseQuotation(supplier1User, rfq.id, {
        items: [{ rfqItemId: 'item_1', productName: 'Cooking Oil 1L', unitPrice: 999, quantity: 20 }],
        shippingFee: 0,
        leadTimeDays: 1,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
