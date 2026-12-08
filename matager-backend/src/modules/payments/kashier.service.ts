import * as crypto from 'crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface KashierOrderHashInput {
  orderId: string;
  amount: number;
  currency: string;
  customerReference?: string;
}

export interface KashierCheckoutSession {
  merchantId: string;
  orderId: string;
  amount: string;
  currency: string;
  hash: string;
  mode: string;
  checkoutUrl: string;
}

export interface KashierWebhookVerificationResult {
  valid: boolean;
  event: string;
  merchantOrderId: string;
  kashierOrderId: string;
  transactionId: string;
  amount: number;
  currency: string;
  paymentStatus: 'CAPTURED' | 'FAILED' | 'REFUNDED' | 'CANCELLED' | 'PENDING';
}

/**
 * Official Kashier Payment Gateway Integration Service (Backend-Only).
 *
 * Implements:
 * - Official Kashier HPP Order Hash: HMAC-SHA256 over `/?payment=mid.orderId.amount.currency[.customerReference]`
 *   signed with KASHIER_API_KEY (Payment API Key).
 * - Official Kashier Webhook Signature Verification (`x-kashier-signature`):
 *   HMAC-SHA256 over canonical query string built from `data.signatureKeys` signed with KASHIER_API_KEY,
 *   compared via `crypto.timingSafeEqual`.
 */
@Injectable()
export class KashierService {
  private readonly merchantId: string;
  private readonly apiKey: string;
  private readonly secretKey: string;
  private readonly apiBaseUrl: string;
  private readonly checkoutBaseUrl: string;
  private readonly mode: string;
  private readonly webhookUrl: string;
  private readonly frontendUrl: string;

  constructor(config: ConfigService) {
    this.merchantId = config.get<string>('KASHIER_MERCHANT_ID', '');
    this.apiKey = config.get<string>('KASHIER_API_KEY', '');
    this.secretKey = config.get<string>('KASHIER_SECRET_KEY', '');
    this.apiBaseUrl = config.get<string>('KASHIER_API_BASE_URL', 'https://test-api.kashier.io').replace(/\/$/, '');
    this.checkoutBaseUrl = config.get<string>('KASHIER_CHECKOUT_URL', 'https://checkout.kashier.io').replace(/\/$/, '');
    this.mode = config.get<string>('KASHIER_MODE', 'test');
    this.webhookUrl = config.get<string>('KASHIER_WEBHOOK_URL', '');
    this.frontendUrl = config.get<string>('FRONTEND_URL', 'http://localhost:3000').replace(/\/$/, '');
  }

  get isConfigured(): boolean {
    return Boolean(this.merchantId && this.apiKey);
  }

  private ensureConfigured(): void {
    if (!this.isConfigured) {
      throw new ServiceUnavailableException(
        'Kashier payment gateway is awaiting credentials (KASHIER_MERCHANT_ID, KASHIER_API_KEY).',
      );
    }
  }

  /**
   * Computes the official Kashier order hash:
   * path = `/?payment=${mid}.${orderId}.${amount}.${currency}[.${customerReference}]`
   * hash = HMAC-SHA256(path, KASHIER_API_KEY).digest('hex')
   */
  generateOrderHash(input: KashierOrderHashInput): { amountFormatted: string; path: string; hash: string } {
    this.ensureConfigured();
    const amountFormatted = Number(input.amount).toFixed(2);
    const currency = (input.currency || 'EGP').toUpperCase();
    const refPart = input.customerReference ? `.${input.customerReference}` : '';
    const path = `/?payment=${this.merchantId}.${input.orderId}.${amountFormatted}.${currency}${refPart}`;
    const hash = crypto.createHmac('sha256', this.apiKey).update(path).digest('hex');
    return { amountFormatted, path, hash };
  }

  /**
   * Generates a signed Kashier Hosted Payment Page (HPP) checkout session URL.
   */
  createCheckoutSession(params: {
    orderId: string;
    amount: number;
    currency: string;
    redirectUrl?: string;
    customerReference?: string;
    display?: 'en' | 'ar';
  }): KashierCheckoutSession {
    this.ensureConfigured();
    const { amountFormatted, hash } = this.generateOrderHash(params);
    const currency = (params.currency || 'EGP').toUpperCase();
    const merchantRedirect =
      params.redirectUrl || `${this.frontendUrl}/storefront?payment_callback=kashier`;

    const query = new URLSearchParams({
      merchantId: this.merchantId,
      orderId: params.orderId,
      amount: amountFormatted,
      currency,
      hash,
      mode: this.mode,
      merchantRedirect,
      display: params.display || 'en',
      allowedMethods: 'card,wallet',
      failureRedirect: 'true',
    });

    if (this.webhookUrl) {
      query.set('serverWebhook', this.webhookUrl);
    }
    if (params.customerReference) {
      query.set('customerReference', params.customerReference);
    }

    return {
      merchantId: this.merchantId,
      orderId: params.orderId,
      amount: amountFormatted,
      currency,
      hash,
      mode: this.mode,
      checkoutUrl: `${this.checkoutBaseUrl}/?${query.toString()}`,
    };
  }

  /**
   * Verifies incoming Kashier webhook `x-kashier-signature` header using `data.signatureKeys`
   * and HMAC-SHA256 keyed by KASHIER_API_KEY with constant-time comparison.
   */
  verifyWebhook(
    payload: Record<string, any>,
    signatureHeader?: string,
  ): KashierWebhookVerificationResult {
    this.ensureConfigured();
    const data = (payload?.data || payload || {}) as Record<string, any>;
    const signatureKeys: string[] = Array.isArray(data.signatureKeys) ? [...data.signatureKeys] : [];

    if (!signatureHeader || signatureKeys.length === 0) {
      return {
        valid: false,
        event: String(payload?.event || 'unknown'),
        merchantOrderId: String(data.merchantOrderId || ''),
        kashierOrderId: String(data.kashierOrderId || ''),
        transactionId: String(data.transactionId || ''),
        amount: Number(data.amount || 0),
        currency: String(data.currency || 'EGP'),
        paymentStatus: 'FAILED',
      };
    }

    // Kashier canonical webhook query string: sorted signatureKeys joined as key=value&...
    signatureKeys.sort();
    const queryString = signatureKeys
      .map((key) => `${key}=${encodeURIComponent(String(data[key] ?? ''))}`)
      .join('&');

    const computed = crypto
      .createHmac('sha256', this.apiKey)
      .update(queryString)
      .digest('hex');

    const sigBuf = Buffer.from(signatureHeader.trim(), 'utf8');
    const compBuf = Buffer.from(computed, 'utf8');
    const valid = sigBuf.length === compBuf.length && crypto.timingSafeEqual(sigBuf, compBuf);

    const rawStatus = String(data.status || payload?.event || '').toUpperCase();
    let paymentStatus: KashierWebhookVerificationResult['paymentStatus'] = 'PENDING';
    if (rawStatus.includes('SUCCESS') || rawStatus === 'CAPTURED' || rawStatus === 'PAID') {
      paymentStatus = 'CAPTURED';
    } else if (rawStatus.includes('REFUND')) {
      paymentStatus = 'REFUNDED';
    } else if (rawStatus.includes('CANCEL')) {
      paymentStatus = 'CANCELLED';
    } else if (rawStatus.includes('FAIL') || rawStatus.includes('DECLINE')) {
      paymentStatus = 'FAILED';
    }

    return {
      valid,
      event: String(payload?.event || 'pay'),
      merchantOrderId: String(data.merchantOrderId || ''),
      kashierOrderId: String(data.kashierOrderId || ''),
      transactionId: String(data.transactionId || data.kashierOrderId || ''),
      amount: Number(data.amount || 0),
      currency: String(data.currency || 'EGP').toUpperCase(),
      paymentStatus,
    };
  }

  /**
   * Verifies Kashier browser redirect callback query parameters using HMAC-SHA256.
   */
  verifyCallbackQuery(query: Record<string, string>): boolean {
    this.ensureConfigured();
    const received = query.signature;
    if (!received) return false;

    const queryString = Object.keys(query)
      .filter((k) => k !== 'signature' && k !== 'mode' && k !== 'payment_callback')
      .map((k) => `${k}=${query[k]}`)
      .join('&');

    const computed = crypto
      .createHmac('sha256', this.apiKey)
      .update(queryString)
      .digest('hex');

    const a = Buffer.from(received, 'utf8');
    const b = Buffer.from(computed, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
}
