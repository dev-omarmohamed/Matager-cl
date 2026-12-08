import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { CacheService } from '../cache/cache.service';
import { MailService } from '../mail/mail.service';

@Injectable()
export class RequestsService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  async submitStoreOwnerRequest(
    ip: string,
    body: {
      name: string;
      phone: string;
      storeName?: string;
      email?: string;
      expectedProducts?: string;
      notes?: string;
      locale?: string;
      honeypot?: string;
    },
  ) {
    if (body.honeypot) return { received: true };

    const rl = await this.cache.checkRateLimit(`storeowner_req:${ip}`, 5, 900);
    if (!rl.allowed) {
      throw new HttpException('Too many requests. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const cleanPhone = (body.phone || '').replace(/[\s\-()]/g, '');
    if (cleanPhone.length < 7) throw new BadRequestException('Invalid phone number format');

    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.LEAD_REQUESTS, {
      type: 'STORE_OWNER_ENTERPRISE',
      name: body.name.trim(),
      phone: cleanPhone,
      storeName: body.storeName?.trim() || null,
      email: body.email?.trim() || null,
      expectedProducts: body.expectedProducts?.trim() || '550+ products',
      notes: body.notes?.trim() || null,
      locale: body.locale || 'en',
      source: 'pricing_enterprise_request',
      status: 'PENDING',
    });

    const notifyTo =
      this.config.get<string>('LEADS_NOTIFICATION_EMAIL') || this.config.get<string>('MAIL_USER');
    if (notifyTo) {
      void this.mail.sendLeadNotificationEmail({
        to: notifyTo,
        type: 'STORE_OWNER_ENTERPRISE',
        name: body.name.trim(),
        phone: cleanPhone,
        email: body.email?.trim() || null,
        storeName: body.storeName?.trim() || null,
        notes: [body.expectedProducts ? `expected=${body.expectedProducts}` : '', body.notes || '']
          .filter(Boolean)
          .join(' | '),
      });
    }

    return { received: true, id: created.id };
  }

  async submitWholesaleRequest(
    ip: string,
    body: { name: string; phone: string; locale?: string; source?: string; honeypot?: string },
  ) {
    if (body.honeypot) return { received: true };

    const rl = await this.cache.checkRateLimit(`wholesale_req:${ip}`, 5, 900);
    if (!rl.allowed) {
      throw new HttpException('Too many requests. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const cleanPhone = (body.phone || '').replace(/[\s\-()]/g, '');
    const egyptianRegex = /^((\+20|0020)|0)?1[0125]\d{8}$/;
    const intlRegex = /^\+?[1-9]\d{7,14}$/;
    if (!cleanPhone || (!egyptianRegex.test(cleanPhone) && !intlRegex.test(cleanPhone))) {
      throw new BadRequestException('Invalid phone number format');
    }

    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.LEAD_REQUESTS, {
      type: 'WHOLESALE_CONTACT',
      name: body.name.trim(),
      phone: cleanPhone,
      locale: body.locale || 'en',
      source: body.source || 'landing_wholesaler_cta',
      status: 'PENDING',
    });

    const webhookUrl = this.config.get<string>('WHOLESALE_WEBHOOK_URL');
    if (webhookUrl) {
      fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: created.id,
          name: created.name,
          phone: created.phone,
          locale: created.locale,
          source: created.source,
          timestamp: new Date().toISOString(),
        }),
      }).catch(() => null);
    }

    const notifyTo = this.config.get<string>('LEADS_NOTIFICATION_EMAIL') || this.config.get<string>('MAIL_USER');
    if (notifyTo) {
      void this.mail.sendLeadNotificationEmail({
        to: notifyTo,
        type: 'WHOLESALE_CONTACT',
        name: body.name.trim(),
        phone: cleanPhone,
        email: null,
        storeName: null,
        notes: `source=${body.source || 'landing_wholesaler_cta'}`,
      });
    }

    return { received: true, id: created.id };
  }
}


