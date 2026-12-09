import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';
import { MailTemplates } from './mail.templates';

describe('MailService & MailTemplates', () => {
  const buildCache = () => {
    const store = new Map<string, any>();
    return {
      get: jest.fn(async (k: string) => store.get(k) ?? null),
      set: jest.fn(async (k: string, v: any) => {
        store.set(k, v);
      }),
    } as any;
  };

  it('rejects invalid recipient emails safely without throwing', async () => {
    const config = new ConfigService({ MAIL_HOST: 'smtp.example.com', MAIL_USER: 'u', MAIL_PASSWORD: 'p' });
    const service = new MailService(config, buildCache());
    const res = await service.send({
      to: 'not-an-email',
      subject: 'Test',
      html: '<p>Hello</p>',
    });
    expect(res.sent).toBe(false);
    expect(res.error).toContain('Invalid recipient');
  });

  it('handles missing email configuration gracefully', async () => {
    const config = new ConfigService({});
    const service = new MailService(config, buildCache());
    expect(service.isConfigured).toBe(false);
    const res = await service.send({
      to: 'merchant@example.com',
      subject: 'Test',
      html: '<p>Hello</p>',
    });
    expect(res.sent).toBe(false);
    expect(res.provider).toBe('none');
  });

  it('prevents duplicate email notifications via dedupKey', async () => {
    const config = new ConfigService({ RESEND_API_KEY: 're_test_123', MAIL_FROM: 'Matager <no-reply@matager.com>' });
    const cache = buildCache();
    const service = new MailService(config, cache);

    const origFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ id: 'msg_123' }),
    })) as any;

    try {
      const first = await service.send({
        to: 'owner@example.com',
        subject: 'Welcome',
        html: '<p>Hi</p>',
        dedupKey: 'welcome:owner@example.com',
      });
      expect(first.sent).toBe(true);
      expect(first.provider).toBe('resend');

      const second = await service.send({
        to: 'owner@example.com',
        subject: 'Welcome',
        html: '<p>Hi</p>',
        dedupKey: 'welcome:owner@example.com',
      });
      expect(second.sent).toBe(false);
      expect(second.skippedDuplicate).toBe(true);
    } finally {
      global.fetch = origFetch;
    }
  });

  it('renders bilingual EN/AR templates with RTL support and HTML XSS escaping', () => {
    const en = MailTemplates.welcomeStoreOwner({
      name: '<script>alert(1)</script>',
      storeName: 'Peacock',
      storeId: 'store_1',
      dashboardUrl: 'https://matager.com/dashboard',
      locale: 'en',
    });
    expect(en.html).toContain('dir="ltr"');
    expect(en.html).not.toContain('<script>');
    expect(en.html).toContain('&lt;script&gt;');
    expect(en.text).toContain('Peacock');

    const ar = MailTemplates.orderConfirmation({
      customerName: 'أحمد',
      orderNumber: 'ORD-999',
      storeName: 'متجر بيكوك',
      totalAmount: 1200,
      currency: 'EGP',
      itemsCount: 3,
      trackUrl: 'https://matager.com/storefront?track=ORD-999',
      locale: 'ar',
    });
    expect(ar.html).toContain('dir="rtl"');
    expect(ar.subject).toContain('ORD-999');
  });

  it('renders loginAlert template with device, time, location, ISP, and XSS escaping', () => {
    const en = MailTemplates.loginAlert({
      name: 'Mahmoud <script>x</script>',
      deviceType: 'Desktop',
      deviceSummary: 'Desktop (Google Chrome on Windows)',
      loginTime: 'Dec 08, 2026, 01:15:00 PM GMT+2',
      location: 'Cairo, Egypt',
      isp: 'Telecom Egypt',
      ipAddress: '41.44.10.25',
      securityUrl: 'http://localhost:3000/reset-password',
      locale: 'en',
    });
    expect(en.subject).toContain('Sign-In');
    expect(en.html).toContain('Desktop (Google Chrome on Windows)');
    expect(en.html).toContain('Cairo, Egypt');
    expect(en.html).toContain('Telecom Egypt');
    expect(en.html).toContain('Dec 08, 2026, 01:15:00 PM GMT+2');
    expect(en.html).not.toContain('<script>');
    expect(en.text).toContain('ISP: Telecom Egypt');

    const ar = MailTemplates.loginAlert({
      name: 'محمود',
      deviceType: 'Mobile',
      deviceSummary: 'Mobile (Safari on iOS)',
      loginTime: '08 ديسمبر 2026',
      location: 'القاهرة، مصر',
      isp: 'WE',
      securityUrl: 'http://localhost:3000/reset-password',
      locale: 'ar',
    });
    expect(ar.html).toContain('dir="rtl"');
    expect(ar.html).toContain('WE');
  });

  it('does not lock dedupKey when email delivery fails', async () => {
    const config = new ConfigService({ RESEND_API_KEY: 're_test_123', MAIL_FROM: 'Matager <no-reply@matager.com>' });
    const cache = buildCache();
    const service = new MailService(config, cache);

    const origFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ message: 'Temporary provider outage' }),
    })) as any;

    try {
      const first = await service.send({
        to: 'owner@example.com',
        subject: 'Verify',
        html: '<p>Hi</p>',
        dedupKey: 'verify:owner@example.com',
      });
      expect(first.sent).toBe(false);
      expect(cache.set).not.toHaveBeenCalled();
    } finally {
      global.fetch = origFetch;
    }
  });

  it('renders bilingual emailVerification template with expiry notice and fallback URL', () => {
    const en = MailTemplates.emailVerification({
      name: 'Omar',
      verificationUrl: 'http://localhost:3000/verify-email?token=abc123',
      expiresInHours: 24,
      locale: 'en',
    });
    expect(en.html).toContain('24 hours');
    expect(en.html).toContain('http://localhost:3000/verify-email?token=abc123');

    const ar = MailTemplates.emailVerification({
      name: 'عمر',
      verificationUrl: 'http://localhost:3000/verify-email?token=abc123',
      expiresInHours: 24,
      locale: 'ar',
    });
    expect(ar.html).toContain('dir="rtl"');
    expect(ar.html).toContain('24 ساعة');
  });
});
