import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { CacheService } from '../cache/cache.service';
import { MailLocale, MailTemplates, RenderedEmail } from './mail.templates';

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  dedupKey?: string;
  dedupTtlSeconds?: number;
}

export interface SendMailResult {
  sent: boolean;
  provider: 'smtp' | 'resend' | 'none';
  messageId?: string;
  skippedDuplicate?: boolean;
  error?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Centralized Transactional Email Service (`MailService`)
 *
 * - Dual-provider delivery: Nodemailer SMTP primary (`MAIL_*`) with automatic fallback
 *   to Resend HTTP API (`RESEND_API_KEY`) if SMTP fails or is unconfigured.
 * - Redis/in-memory deduplication (`mail:dedup:<key>`) prevents duplicate emails on retries.
 * - Renders bilingual (EN / AR RTL), responsive, XSS-escaped HTML + plain-text templates
 *   from `MailTemplates` without ever leaking SMTP/API credentials in logs or responses.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private readonly smtpHost: string;
  private readonly smtpPort: number;
  private readonly smtpSecure: boolean;
  private readonly smtpUser: string;
  private readonly smtpPass: string;
  private readonly mailFrom: string;
  private readonly resendApiKey: string;
  private readonly frontendUrl: string;

  constructor(
    private readonly config: ConfigService,
    private readonly cache: CacheService,
  ) {
    this.smtpHost = config.get<string>('MAIL_HOST', '').trim();
    this.smtpPort = Number(config.get<number>('MAIL_PORT', 587));
    this.smtpSecure = config.get<string>('MAIL_SECURE', 'false') === 'true';
    this.smtpUser = config.get<string>('MAIL_USER', '').trim();
    this.smtpPass = config.get<string>('MAIL_PASSWORD', '').trim();
    this.mailFrom = config.get<string>('MAIL_FROM', 'Matager <no-reply@matager.com>').trim();
    this.resendApiKey = config.get<string>('RESEND_API_KEY', '').trim();
    this.frontendUrl = config.get<string>('FRONTEND_URL', 'http://localhost:3000').replace(/\/$/, '');
  }

  onModuleInit() {
    if (this.hasSmtpConfig && process.env.NODE_ENV !== 'test') {
      this.transporter = nodemailer.createTransport({
        host: this.smtpHost,
        port: this.smtpPort,
        secure: this.smtpSecure,
        auth: {
          user: this.smtpUser,
          pass: this.smtpPass,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      });
      this.logger.log(`SMTP mail transporter configured (host=${this.smtpHost}, port=${this.smtpPort})`);
    } else if (this.hasResendConfig) {
      this.logger.log('Resend HTTP email provider configured');
    } else {
      this.logger.warn('No email provider configured (set MAIL_* or RESEND_API_KEY)');
    }
  }

  get hasSmtpConfig(): boolean {
    return Boolean(this.smtpHost && this.smtpUser && this.smtpPass);
  }

  get hasResendConfig(): boolean {
    return Boolean(this.resendApiKey);
  }

  get isConfigured(): boolean {
    return this.hasSmtpConfig || this.hasResendConfig;
  }

  getStatus(): 'configured_smtp' | 'configured_resend' | 'not_configured' {
    if (this.hasSmtpConfig) return 'configured_smtp';
    if (this.hasResendConfig) return 'configured_resend';
    return 'not_configured';
  }

  getFrontendUrl(): string {
    return this.frontendUrl;
  }

  isValidEmail(email?: string | null): boolean {
    return Boolean(email && EMAIL_REGEX.test(email.trim()));
  }

  async verifyConnection(): Promise<{ ok: boolean; provider: string; error?: string }> {
    if (this.transporter) {
      try {
        await this.transporter.verify();
        return { ok: true, provider: 'smtp' };
      } catch (err: any) {
        return { ok: false, provider: 'smtp', error: err?.message || 'SMTP verify failed' };
      }
    }
    if (this.hasResendConfig) {
      return { ok: true, provider: 'resend' };
    }
    return { ok: false, provider: 'none', error: 'Email provider is not configured' };
  }

  async sendRendered(
    to: string,
    rendered: RenderedEmail,
    opts?: { dedupKey?: string; dedupTtlSeconds?: number },
  ): Promise<SendMailResult> {
    return this.send({
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      dedupKey: opts?.dedupKey,
      dedupTtlSeconds: opts?.dedupTtlSeconds,
    });
  }

  async send(options: SendMailOptions): Promise<SendMailResult> {
    const recipient = String(options.to || '').trim();
    if (!this.isValidEmail(recipient)) {
      this.logger.warn(`Skipping email delivery: invalid recipient address`);
      return { sent: false, provider: 'none', error: 'Invalid recipient email address' };
    }

    if (!this.isConfigured) {
      this.logger.warn(`Skipping email delivery to ${recipient}: no provider configured`);
      return { sent: false, provider: 'none', error: 'Email provider not configured' };
    }

    // Duplicate notification guard (prevents double-send on retries/double-clicks)
    const dedupCacheKey = options.dedupKey ? `mail:dedup:${options.dedupKey}` : null;
    if (dedupCacheKey) {
      const seen = await this.cache.get<boolean>(dedupCacheKey);
      if (seen) {
        return { sent: false, provider: 'none', skippedDuplicate: true };
      }
    }

    const markSent = async () => {
      if (dedupCacheKey) {
        await this.cache.set(dedupCacheKey, true, options.dedupTtlSeconds ?? 60);
      }
    };

    // Attempt 1: SMTP via Nodemailer
    if (this.transporter) {
      try {
        const info = await this.transporter.sendMail({
          from: this.mailFrom,
          to: recipient,
          subject: options.subject,
          html: options.html,
          text: options.text,
        });
        await markSent();
        this.logger.log(`Email sent via SMTP (messageId=${info.messageId})`);
        return { sent: true, provider: 'smtp', messageId: info.messageId };
      } catch (err: any) {
        this.logger.warn(`SMTP delivery failed (${err?.message || 'unknown'}); checking fallback`);
        if (!this.hasResendConfig) {
          return { sent: false, provider: 'smtp', error: err?.message || 'SMTP delivery failed' };
        }
      }
    }

    // Attempt 2: Resend REST API
    if (this.hasResendConfig) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: this.mailFrom,
            to: [recipient],
            subject: options.subject,
            html: options.html,
            text: options.text,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, any>;
        if (!res.ok) {
          const msg = data?.message || `Resend HTTP ${res.status}`;
          this.logger.warn(`Resend delivery failed: ${msg}`);
          return { sent: false, provider: 'resend', error: msg };
        }
        await markSent();
        this.logger.log(`Email sent via Resend (id=${data?.id || 'ok'})`);
        return { sent: true, provider: 'resend', messageId: data?.id };
      } catch (err: any) {
        this.logger.warn(`Resend delivery error: ${err?.message || 'network error'}`);
        return { sent: false, provider: 'resend', error: err?.message || 'Resend delivery failed' };
      }
    }

    return { sent: false, provider: 'none', error: 'No active email transport available' };
  }

  // =========================================================================
  // HIGH-LEVEL SAAS DOMAIN EMAIL HELPERS
  // =========================================================================

  sendWelcomeEmail(params: {
    to: string;
    name: string;
    role?: string;
    storeName?: string;
    storeId?: string;
    wholesalerId?: string;
    locale?: MailLocale;
  }): Promise<SendMailResult> {
    const role = String(params.role || 'store_owner').toLowerCase();
    if (role === 'wholesaler') {
      const wid = params.wholesalerId || 'console';
      return this.sendRendered(
        params.to,
        MailTemplates.welcomeWholesaler({
          businessName: params.storeName || params.name,
          wholesalerId: wid,
          consoleUrl: `${this.frontendUrl}/wholesaler?wholesalerId=${encodeURIComponent(wid)}`,
          locale: params.locale,
        }),
        { dedupKey: `welcome_wholesaler:${params.to.toLowerCase()}`, dedupTtlSeconds: 300 },
      );
    }
    if (role === 'cashier') {
      const sid = params.storeId || 'store';
      return this.sendRendered(
        params.to,
        MailTemplates.welcomeCashier({
          name: params.name,
          storeName: params.storeName || 'Matager Store',
          storeId: sid,
          cashierUrl: `${this.frontendUrl}/cashier?storeId=${encodeURIComponent(sid)}`,
          locale: params.locale,
        }),
        { dedupKey: `welcome_cashier:${params.to.toLowerCase()}`, dedupTtlSeconds: 300 },
      );
    }
    return this.sendRendered(
      params.to,
      MailTemplates.welcomeStoreOwner({
        name: params.name,
        storeName: params.storeName || 'Your Matager Store',
        storeId: params.storeId || 'store',
        dashboardUrl: `${this.frontendUrl}/dashboard`,
        locale: params.locale,
      }),
      { dedupKey: `welcome_owner:${params.to.toLowerCase()}`, dedupTtlSeconds: 300 },
    );
  }

  sendVerificationEmail(params: {
    to: string;
    name: string;
    verificationUrl: string;
    expiresInHours?: number;
    locale?: MailLocale;
    skipDedup?: boolean;
  }): Promise<SendMailResult> {
    return this.sendRendered(
      params.to,
      MailTemplates.emailVerification({
        name: params.name,
        verificationUrl: params.verificationUrl,
        expiresInHours: params.expiresInHours,
        locale: params.locale,
      }),
      params.skipDedup
        ? undefined
        : { dedupKey: `verify_email:${params.to.toLowerCase()}`, dedupTtlSeconds: 60 },
    );
  }

  sendPasswordResetEmail(params: {
    to: string;
    name?: string;
    resetUrl?: string;
    locale?: MailLocale;
  }): Promise<SendMailResult> {
    return this.sendRendered(
      params.to,
      MailTemplates.passwordReset({
        email: params.to,
        resetUrl: params.resetUrl,
        locale: params.locale,
      }),
      { dedupKey: `pw_reset:${params.to.toLowerCase()}`, dedupTtlSeconds: 60 },
    );
  }

  sendOrderConfirmationEmail(params: {
    to: string;
    customerName: string;
    orderNumber: string;
    totalAmount: number;
    currency: string;
    items: Array<{ name: string; quantity: number; unitPrice: number }>;
    storeName?: string;
    locale?: MailLocale;
  }): Promise<SendMailResult> {
    return this.sendRendered(
      params.to,
      MailTemplates.orderConfirmation({
        customerName: params.customerName,
        orderNumber: params.orderNumber,
        storeName: params.storeName || 'Matager Store',
        totalAmount: params.totalAmount,
        currency: params.currency,
        itemsCount: params.items.reduce((sum, i) => sum + Number(i.quantity || 1), 0),
        trackUrl: `${this.frontendUrl}/storefront?track=${encodeURIComponent(params.orderNumber)}`,
        locale: params.locale,
      }),
      { dedupKey: `order_confirm:${params.orderNumber}`, dedupTtlSeconds: 300 },
    );
  }

  sendOrderStatusEmail(params: {
    to: string;
    customerName: string;
    orderNumber: string;
    status: string;
    locale?: MailLocale;
  }): Promise<SendMailResult> {
    return this.sendRendered(
      params.to,
      MailTemplates.orderStatusUpdated({
        customerName: params.customerName,
        orderNumber: params.orderNumber,
        status: params.status,
        trackUrl: `${this.frontendUrl}/storefront?track=${encodeURIComponent(params.orderNumber)}`,
        locale: params.locale,
      }),
      { dedupKey: `order_status:${params.orderNumber}:${params.status}`, dedupTtlSeconds: 120 },
    );
  }

  sendStoreStatusEmail(params: {
    to: string;
    storeName: string;
    previousStatus: string;
    newStatus: string;
    locale?: MailLocale;
  }): Promise<SendMailResult> {
    return this.sendRendered(
      params.to,
      MailTemplates.storeStatusChanged({
        storeName: params.storeName,
        previousStatus: params.previousStatus,
        newStatus: params.newStatus,
        dashboardUrl: `${this.frontendUrl}/dashboard`,
        locale: params.locale,
      }),
      { dedupKey: `store_status:${params.to}:${params.newStatus}`, dedupTtlSeconds: 120 },
    );
  }

  sendWholesaleInquiryEmail(params: {
    to: string;
    wholesalerName: string;
    wholesalerId: string;
    storeName: string;
    sku: string;
    qty: number;
    offeredPrice: number;
    note?: string | null;
    locale?: MailLocale;
  }): Promise<SendMailResult> {
    return this.sendRendered(
      params.to,
      MailTemplates.wholesaleInquiryReceived({
        wholesalerName: params.wholesalerName,
        storeName: params.storeName,
        sku: params.sku,
        qty: params.qty,
        offeredPrice: params.offeredPrice,
        note: params.note,
        consoleUrl: `${this.frontendUrl}/wholesaler?wholesalerId=${encodeURIComponent(params.wholesalerId)}`,
        locale: params.locale,
      }),
      { dedupKey: `b2b_inq:${params.wholesalerId}:${params.sku}:${params.qty}`, dedupTtlSeconds: 60 },
    );
  }

  sendLeadNotificationEmail(params: {
    to: string;
    type: string;
    name: string;
    phone: string;
    email?: string | null;
    storeName?: string | null;
    notes?: string | null;
  }): Promise<SendMailResult> {
    const subject = `[Matager Lead] ${params.type} — ${params.name}`;
    const text = [
      `Type: ${params.type}`,
      `Name: ${params.name}`,
      `Phone: ${params.phone}`,
      params.email ? `Email: ${params.email}` : null,
      params.storeName ? `Store: ${params.storeName}` : null,
      params.notes ? `Notes: ${params.notes}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    const esc = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const html = `<div style="font-family:sans-serif;padding:16px;"><h2>${esc(subject)}</h2><pre style="background:#f3f4f6;padding:12px;border-radius:8px;white-space:pre-wrap;">${esc(text)}</pre></div>`;
    return this.send({
      to: params.to,
      subject,
      html,
      text,
      dedupKey: `lead:${params.type}:${params.phone}`,
      dedupTtlSeconds: 120,
    });
  }

  sendLoginNotificationEmail(params: {
    to: string;
    name: string;
    deviceType: string;
    deviceSummary: string;
    loginTime: string;
    location: string;
    isp: string;
    ipAddress?: string;
    locale?: MailLocale;
  }): Promise<SendMailResult> {
    return this.sendRendered(
      params.to,
      MailTemplates.loginAlert({
        name: params.name,
        deviceType: params.deviceType,
        deviceSummary: params.deviceSummary,
        loginTime: params.loginTime,
        location: params.location,
        isp: params.isp,
        ipAddress: params.ipAddress,
        securityUrl: `${this.frontendUrl}/reset-password`,
        locale: params.locale,
      }),
    );
  }
}
