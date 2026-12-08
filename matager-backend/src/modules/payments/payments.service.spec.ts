import * as crypto from 'crypto';
import { KashierService } from './kashier.service';

describe('KashierService (Official HMAC-SHA256 Contract)', () => {
  const apiKey = 'kashier_test_payment_api_key_999';
  const merchantId = 'MID-12345-678';

  const configMock = {
    get: jest.fn((key: string, def?: any) => {
      const map: Record<string, any> = {
        KASHIER_MERCHANT_ID: merchantId,
        KASHIER_API_KEY: apiKey,
        KASHIER_SECRET_KEY: 'secret_key',
        KASHIER_API_BASE_URL: 'https://test-api.kashier.io',
        KASHIER_CHECKOUT_URL: 'https://checkout.kashier.io',
        KASHIER_MODE: 'test',
        KASHIER_WEBHOOK_URL: 'https://api.matager.eg/api/v1/payments/webhooks/kashier',
        FRONTEND_URL: 'http://localhost:3000',
      };
      return map[key] ?? def;
    }),
  } as any;

  const service = new KashierService(configMock);

  it('generates the canonical Kashier HPP order hash', () => {
    const res = service.generateOrderHash({
      orderId: 'ORD-1001',
      amount: 250,
      currency: 'EGP',
    });

    const expectedPath = `/?payment=${merchantId}.ORD-1001.250.00.EGP`;
    const expectedHash = crypto.createHmac('sha256', apiKey).update(expectedPath).digest('hex');

    expect(res.path).toBe(expectedPath);
    expect(res.amountFormatted).toBe('250.00');
    expect(res.hash).toBe(expectedHash);
  });

  it('builds a signed Kashier Hosted Payment Page checkout URL', () => {
    const session = service.createCheckoutSession({
      orderId: 'ORD-2002',
      amount: 1200.5,
      currency: 'EGP',
    });

    expect(session.checkoutUrl).toContain('https://checkout.kashier.io/?');
    expect(session.checkoutUrl).toContain(`merchantId=${merchantId}`);
    expect(session.checkoutUrl).toContain('orderId=ORD-2002');
    expect(session.checkoutUrl).toContain('amount=1200.50');
    expect(session.checkoutUrl).toContain(`hash=${session.hash}`);
  });

  it('verifies valid x-kashier-signature webhook payloads and rejects tampered signatures', () => {
    const data = {
      status: 'SUCCESS',
      merchantOrderId: 'ORD-3003',
      kashierOrderId: 'KSH-998877',
      transactionId: 'TX-445566',
      amount: 500,
      currency: 'EGP',
      signatureKeys: ['status', 'merchantOrderId', 'amount', 'currency', 'transactionId'],
    };

    const sortedKeys = [...data.signatureKeys].sort();
    const qs = sortedKeys
      .map((k) => `${k}=${encodeURIComponent(String((data as any)[k]))}`)
      .join('&');
    const validSig = crypto.createHmac('sha256', apiKey).update(qs).digest('hex');

    const ok = service.verifyWebhook({ event: 'pay', data }, validSig);
    expect(ok.valid).toBe(true);
    expect(ok.paymentStatus).toBe('CAPTURED');
    expect(ok.merchantOrderId).toBe('ORD-3003');

    const forged = service.verifyWebhook({ event: 'pay', data }, '0'.repeat(64));
    expect(forged.valid).toBe(false);
  });
});
