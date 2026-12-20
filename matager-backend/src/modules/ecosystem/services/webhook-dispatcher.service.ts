import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { createHmac, randomBytes } from 'crypto';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import {
  decryptSensitiveString,
  encryptSensitiveString,
  generateOpaqueToken,
  timingSafeEqualHex,
} from '../../../common/utils/crypto.util';
import {
  AppEnvironment,
  EcosystemAppDocument,
  EcosystemWebhookDeliveryDocument,
  EcosystemWebhookDocument,
  EcosystemWebhookEvent,
} from '../ecosystem.types';
import { CreateWebhookDto } from '../dto/ecosystem.dto';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

export function assertSafeWebhookTargetUrl(rawUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BadRequestException('Webhook URL must be a valid URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new BadRequestException('Webhook URL must use HTTPS');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new BadRequestException('Webhook URL cannot target private or local network hosts');
  }
}

export function signWebhookPayload(secret: string, timestamp: string, rawBody: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

export function verifyWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
  signatureHex: string,
): boolean {
  const expected = signWebhookPayload(secret, timestamp, rawBody);
  return timingSafeEqualHex(expected, signatureHex);
}

@Injectable()
export class WebhookDispatcherService {
  private readonly logger = new Logger(WebhookDispatcherService.name);

  constructor(private readonly firestore: FirestoreService) {}

  async createWebhook(
    developerId: string,
    app: EcosystemAppDocument,
    dto: CreateWebhookDto,
  ): Promise<{ webhook: Omit<EcosystemWebhookDocument, 'secretEncrypted'>; signingSecret: string }> {
    assertSafeWebhookTargetUrl(dto.url);
    if (!dto.events || dto.events.length === 0) {
      throw new BadRequestException('At least one webhook event is required');
    }

    const rawSecret = `whsec_${generateOpaqueToken(24)}`;
    const id = genId('whk');
    const doc = await this.firestore.create<EcosystemWebhookDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOKS,
      {
        id,
        appId: app.id,
        developerId,
        storeId: dto.storeId || null,
        installationId: null,
        url: dto.url.trim(),
        events: Array.from(new Set(dto.events)),
        secretEncrypted: encryptSensitiveString(rawSecret),
        secretPrefix: rawSecret.slice(0, 12),
        apiVersion: '2026-01',
        environment: dto.environment,
        active: true,
        failureCount: 0,
        lastDeliveredAt: null,
      } as EcosystemWebhookDocument,
      id,
    );

    const { secretEncrypted: _secret, ...safe } = doc;
    return { webhook: safe, signingSecret: rawSecret };
  }

  async listWebhooksForApp(developerId: string, appId: string) {
    const hooks = await this.firestore.query<EcosystemWebhookDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOKS,
      { filters: [{ field: 'appId', op: '==', value: appId }], limit: 100 },
    );
    return hooks
      .filter((h) => h.developerId === developerId)
      .map(({ secretEncrypted: _s, ...safe }) => safe);
  }

  async deleteWebhook(developerId: string, webhookId: string): Promise<void> {
    const hook = await this.firestore.getById<EcosystemWebhookDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOKS,
      webhookId,
    );
    if (!hook) throw new NotFoundException('Webhook not found');
    if (hook.developerId !== developerId) {
      throw new ForbiddenException('Not authorized to delete this webhook');
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOKS, webhookId);
  }

  async listDeliveries(developerId: string, appId: string) {
    const app = await this.firestore.getById<EcosystemAppDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_APPS,
      appId,
    );
    if (!app || app.developerId !== developerId) {
      throw new ForbiddenException('Not authorized to view deliveries for this application');
    }
    const items = await this.firestore.query<EcosystemWebhookDeliveryDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOK_DELIVERIES,
      { filters: [{ field: 'appId', op: '==', value: appId }], limit: 150 },
    );
    return items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  /**
   * Non-blocking event dispatcher called by core commerce services (Orders, Catalog, Payments, Discounts).
   * Enforces idempotency per (webhookId, eventId) and exponential backoff retries on failure.
   */
  async emitEvent(params: {
    storeId: string;
    event: EcosystemWebhookEvent;
    eventId?: string;
    environment?: AppEnvironment;
    data: Record<string, unknown>;
  }): Promise<{ queued: number }> {
    const eventId = params.eventId || genId('evt');
    const env = params.environment || 'production';

    const hooks = await this.firestore.query<EcosystemWebhookDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOKS,
      { filters: [{ field: 'active', op: '==', value: true }], limit: 250 },
    );

    const matching = hooks.filter(
      (h) =>
        h.events.includes(params.event) &&
        h.environment === env &&
        (!h.storeId || h.storeId === params.storeId),
    );

    let queued = 0;
    for (const hook of matching) {
      const idempotencyKey = `${hook.id}:${eventId}`;
      const duplicate = await this.firestore.findOne<EcosystemWebhookDeliveryDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOK_DELIVERIES,
        'idempotencyKey',
        idempotencyKey,
      );
      if (duplicate) continue;

      const deliveryId = genId('whdel');
      const payload = {
        id: eventId,
        event: params.event,
        apiVersion: hook.apiVersion,
        storeId: params.storeId,
        createdAt: new Date().toISOString(),
        data: params.data,
      };

      const delivery = await this.firestore.create<EcosystemWebhookDeliveryDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOK_DELIVERIES,
        {
          id: deliveryId,
          webhookId: hook.id,
          appId: hook.appId,
          storeId: params.storeId,
          event: params.event,
          eventId,
          idempotencyKey,
          url: hook.url,
          payload,
          status: 'PENDING',
          attempts: 0,
          maxAttempts: 5,
          httpStatus: null,
          responseSnippet: null,
          errorMessage: null,
          nextRetryAt: null,
          deliveredAt: null,
        } as unknown as EcosystemWebhookDeliveryDocument,
        deliveryId,
      );

      queued++;
      // Fire-and-forget asynchronous delivery so core commerce is never blocked
      void this.deliverNow(hook, delivery).catch((err) => {
        this.logger.warn(`Webhook delivery ${delivery.id} error: ${err?.message || err}`);
      });
    }

    return { queued };
  }

  async deliverNow(
    hook: EcosystemWebhookDocument,
    delivery: EcosystemWebhookDeliveryDocument,
  ): Promise<EcosystemWebhookDeliveryDocument> {
    const secret = decryptSensitiveString(hook.secretEncrypted);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const rawBody = JSON.stringify(delivery.payload);
    const signature = signWebhookPayload(secret, timestamp, rawBody);
    const attempt = (delivery.attempts || 0) + 1;

    let status: EcosystemWebhookDeliveryDocument['status'] = 'FAILED';
    let httpStatus: number | null = null;
    let responseSnippet: string | null = null;
    let errorMessage: string | null = null;
    let nextRetryAt: string | null = null;
    let deliveredAt: string | null = null;

    try {
      assertSafeWebhookTargetUrl(hook.url);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(hook.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Matager-Webhooks/2026-01',
            'X-Matager-Event': delivery.event,
            'X-Matager-Delivery-Id': delivery.id,
            'X-Matager-Timestamp': timestamp,
            'X-Matager-Signature': `v1=${signature}`,
          },
          body: rawBody,
          signal: controller.signal,
        });
        httpStatus = res.status;
        const text = await res.text().catch(() => '');
        responseSnippet = text.slice(0, 300);
        if (res.ok) {
          status = 'DELIVERED';
          deliveredAt = new Date().toISOString();
        } else {
          errorMessage = `HTTP ${res.status}`;
        }
      } finally {
        clearTimeout(timer);
      }
    } catch (err: any) {
      errorMessage = String(err?.message || 'Network delivery error').slice(0, 300);
    }

    if (status !== 'DELIVERED') {
      if (attempt < delivery.maxAttempts) {
        status = 'RETRYING';
        // Exponential backoff: 30s, 2m, 8m, 32m
        const backoffSec = 30 * Math.pow(4, attempt - 1);
        nextRetryAt = new Date(Date.now() + backoffSec * 1000).toISOString();
      } else {
        status = 'FAILED';
      }
      await this.firestore.update<EcosystemWebhookDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOKS,
        hook.id,
        { failureCount: (hook.failureCount || 0) + 1 },
      );
    } else {
      await this.firestore.update<EcosystemWebhookDocument>(
        FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOKS,
        hook.id,
        { failureCount: 0, lastDeliveredAt: deliveredAt },
      );
    }

    await this.firestore.update<EcosystemWebhookDeliveryDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOK_DELIVERIES,
      delivery.id,
      {
        status,
        attempts: attempt,
        httpStatus,
        responseSnippet,
        errorMessage,
        nextRetryAt,
        deliveredAt,
      },
    );

    const updated = await this.firestore.getById<EcosystemWebhookDeliveryDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOK_DELIVERIES,
      delivery.id,
    );
    return updated || { ...delivery, status, attempts: attempt, httpStatus, errorMessage };
  }

  async manualRetry(developerId: string, deliveryId: string): Promise<EcosystemWebhookDeliveryDocument> {
    const delivery = await this.firestore.getById<EcosystemWebhookDeliveryDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOK_DELIVERIES,
      deliveryId,
    );
    if (!delivery) throw new NotFoundException('Webhook delivery not found');

    const hook = await this.firestore.getById<EcosystemWebhookDocument>(
      FIRESTORE_COLLECTIONS.ECOSYSTEM_WEBHOOKS,
      delivery.webhookId,
    );
    if (!hook || hook.developerId !== developerId) {
      throw new ForbiddenException('Not authorized to retry this delivery');
    }

    return this.deliverNow(hook, delivery);
  }
}
