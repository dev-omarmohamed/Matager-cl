import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

export interface MatagerClientConfig {
  baseUrl: string;
  accessToken?: string;
  apiKey?: string;
  storeId?: string;
}

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
}

export function generatePkcePair(): PkcePair {
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge, codeChallengeMethod: 'S256' };
}

export function verifyWebhookSignature(params: {
  secret: string;
  timestamp: string;
  rawBody: string;
  signatureHeader: string;
}): boolean {
  const cleaned = params.signatureHeader.replace(/^v1=/, '').trim();
  const expected = createHmac('sha256', params.secret)
    .update(`${params.timestamp}.${params.rawBody}`)
    .digest('hex');
  const a = Buffer.from(cleaned, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export class MatagerClient {
  private readonly baseUrl: string;
  private readonly accessToken?: string;
  private readonly apiKey?: string;
  private readonly storeId?: string;

  constructor(config: MatagerClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.accessToken = config.accessToken;
    this.apiKey = config.apiKey;
    this.storeId = config.storeId;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    } else if (this.apiKey) {
      headers['X-Matager-Api-Key'] = this.apiKey;
      if (this.storeId) headers['X-Matager-Store-Id'] = this.storeId;
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error?.message || `Matager Open API HTTP ${res.status}`);
    }
    return (json?.data ?? json) as T;
  }

  getStore() {
    return this.request('GET', '/open-api/v1/store');
  }

  listProducts(params?: { limit?: number; search?: string }) {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.request('GET', `/open-api/v1/products${suffix}`);
  }

  createProduct(input: { name: string; price: number; sku?: string; stockQty?: number; description?: string }) {
    return this.request('POST', '/open-api/v1/products', input);
  }

  updateInventory(productId: string, stockQty: number) {
    return this.request('PATCH', `/open-api/v1/inventory/${encodeURIComponent(productId)}`, {
      stockQty,
    });
  }

  listOrders(params?: { status?: string; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.request('GET', `/open-api/v1/orders${suffix}`);
  }

  listCustomers(limit = 50) {
    return this.request('GET', `/open-api/v1/customers?limit=${limit}`);
  }

  listDiscounts() {
    return this.request('GET', '/open-api/v1/discounts');
  }
}
