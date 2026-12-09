/**
 * Branded Responsive Bilingual (EN / AR) Email Templates for Matager SaaS
 *
 * Every template produces both a mobile-friendly HTML body (with RTL support for Arabic)
 * and a clean plain-text fallback. Dynamic values are HTML-escaped to prevent injection.
 */

export type MailLocale = 'en' | 'ar';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderBaseLayout(params: {
  locale: MailLocale;
  preheader: string;
  title: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}): string {
  const isAr = params.locale === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const align = isAr ? 'right' : 'left';
  const ctaHtml =
    params.ctaLabel && params.ctaUrl
      ? `<div style="margin:28px 0 12px;text-align:${align};">
          <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;padding:13px 26px;background:#0479E8;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="${params.locale}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(params.title)}</title>
</head>
<body style="margin:0;padding:0;background:#0b0f19;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#e5e7eb;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(params.preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b0f19;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#111827;border:1px solid #1f2937;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;background:linear-gradient(135deg,#0479E8,#1d4ed8);text-align:${align};">
              <div style="font-size:20px;font-weight:800;letter-spacing:0.5px;color:#ffffff;">MATAGER</div>
              <div style="font-size:12px;color:#dbeafe;margin-top:4px;">
                ${isAr ? 'منصة التجارة الموحدة ونقاط البيع' : 'Unified Commerce & POS Ecosystem'}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;text-align:${align};line-height:1.65;font-size:15px;color:#e5e7eb;">
              <h1 style="margin:0 0 16px;font-size:22px;color:#ffffff;font-weight:700;">${escapeHtml(params.title)}</h1>
              ${params.bodyHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#0d1322;border-top:1px solid #1f2937;text-align:${align};font-size:12px;color:#9ca3af;">
              ${escapeHtml(
                params.footerNote ||
                  (isAr
                    ? 'تم إرسال هذه الرسالة تلقائياً من منصة متاجر. إذا لم تطلب هذا الإجراء يمكنك تجاهل الرسالة.'
                    : 'This is an automated message from Matager. If you did not request this action, you may safely ignore it.'),
              )}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export const MailTemplates = {
  welcomeStoreOwner(params: {
    name: string;
    storeName: string;
    storeId: string;
    dashboardUrl: string;
    locale?: MailLocale;
  }): RenderedEmail {
    const locale = params.locale || 'en';
    const isAr = locale === 'ar';
    const subject = isAr
      ? `مرحباً بك في متاجر — تم تفعيل متجرك ${params.storeName}`
      : `Welcome to Matager — ${params.storeName} is Live`;
    const bodyHtml = isAr
      ? `<p>أهلاً <strong>${escapeHtml(params.name)}</strong>،</p>
         <p>تم إنشاء متجرك <strong>${escapeHtml(params.storeName)}</strong> بنجاح وتجهيز لوحة التحكم ونقاط البيع الخاصة بك.</p>
         <p style="background:#0b0f19;padding:12px 16px;border-radius:10px;border:1px solid #1f2937;">
           معرّف المتجر: <strong>${escapeHtml(params.storeId)}</strong>
         </p>`
      : `<p>Hi <strong>${escapeHtml(params.name)}</strong>,</p>
         <p>Your store <strong>${escapeHtml(params.storeName)}</strong> has been provisioned and your merchant dashboard and POS terminals are ready.</p>
         <p style="background:#0b0f19;padding:12px 16px;border-radius:10px;border:1px solid #1f2937;">
           Store ID: <strong>${escapeHtml(params.storeId)}</strong>
         </p>`;
    return {
      subject,
      html: renderBaseLayout({
        locale,
        preheader: subject,
        title: isAr ? 'مرحباً بك في متاجر!' : 'Welcome to Matager!',
        bodyHtml,
        ctaLabel: isAr ? 'افتح لوحة التحكم' : 'Open Merchant Dashboard',
        ctaUrl: params.dashboardUrl,
      }),
      text: isAr
        ? `أهلاً ${params.name}، تم تفعيل متجرك ${params.storeName} (${params.storeId}). لوحة التحكم: ${params.dashboardUrl}`
        : `Hi ${params.name}, your store ${params.storeName} (${params.storeId}) is ready. Open dashboard: ${params.dashboardUrl}`,
    };
  },

  welcomeWholesaler(params: {
    businessName: string;
    wholesalerId: string;
    consoleUrl: string;
    locale?: MailLocale;
  }): RenderedEmail {
    const locale = params.locale || 'en';
    const isAr = locale === 'ar';
    const subject = isAr
      ? `مرحباً بك كمورد جملة معتمد — ${params.businessName}`
      : `Welcome to Matager B2B — ${params.businessName}`;
    const bodyHtml = isAr
      ? `<p>أهلاً بفريق <strong>${escapeHtml(params.businessName)}</strong>،</p>
         <p>تم تفعيل حساب مورد الجملة الخاص بكم بنجاح. يمكنكم الآن إدارة كتالوج الجملة وتسعير الشرائح واستقبال طلبات عروض الأسعار من التجار.</p>`
      : `<p>Welcome <strong>${escapeHtml(params.businessName)}</strong>,</p>
         <p>Your Matager B2B Wholesaler console is now active. Start publishing your wholesale catalog, volume pricing tiers, and responding to merchant quote inquiries.</p>`;
    return {
      subject,
      html: renderBaseLayout({
        locale,
        preheader: subject,
        title: isAr ? 'تم تفعيل حساب الجملة' : 'Wholesaler Console Ready',
        bodyHtml,
        ctaLabel: isAr ? 'افتح لوحة الجملة' : 'Open Wholesaler Console',
        ctaUrl: params.consoleUrl,
      }),
      text: `${subject} (${params.wholesalerId}) — ${params.consoleUrl}`,
    };
  },

  welcomeCashier(params: {
    name: string;
    storeName: string;
    storeId: string;
    cashierUrl: string;
    locale?: MailLocale;
  }): RenderedEmail {
    const locale = params.locale || 'en';
    const isAr = locale === 'ar';
    const subject = isAr
      ? `تم تفعيل حساب الكاشير الخاص بك في ${params.storeName}`
      : `Your POS Cashier Account is Ready — ${params.storeName}`;
    const bodyHtml = isAr
      ? `<p>أهلاً <strong>${escapeHtml(params.name)}</strong>،</p>
         <p>تمت إضافتك إلى فريق نقاط البيع (POS) في متجر <strong>${escapeHtml(params.storeName)}</strong>.</p>
         <p style="background:#0b0f19;padding:12px 16px;border-radius:10px;border:1px solid #1f2937;">
           معرّف المتجر: <strong>${escapeHtml(params.storeId)}</strong>
         </p>`
      : `<p>Hi <strong>${escapeHtml(params.name)}</strong>,</p>
         <p>You have been added to the POS team for <strong>${escapeHtml(params.storeName)}</strong>. You can now sign in to your POS register terminal.</p>
         <p style="background:#0b0f19;padding:12px 16px;border-radius:10px;border:1px solid #1f2937;">
           Store ID: <strong>${escapeHtml(params.storeId)}</strong>
         </p>`;
    return {
      subject,
      html: renderBaseLayout({
        locale,
        preheader: subject,
        title: isAr ? 'حساب نقطة البيع جاهز' : 'POS Cashier Access Ready',
        bodyHtml,
        ctaLabel: isAr ? 'افتح نقطة البيع' : 'Open POS Terminal',
        ctaUrl: params.cashierUrl,
      }),
      text: `${subject} (${params.storeId}) — ${params.cashierUrl}`,
    };
  },

  emailVerification(params: {
    name: string;
    verificationUrl: string;
    expiresInHours?: number;
    locale?: MailLocale;
  }): RenderedEmail {
    const locale = params.locale || 'en';
    const isAr = locale === 'ar';
    const hours = params.expiresInHours ?? 24;
    const subject = isAr
      ? 'تأكيد بريدك الإلكتروني — منصة متاجر'
      : 'Verify Your Email Address — Matager';
    const bodyHtml = isAr
      ? `<p>مرحباً <strong>${escapeHtml(params.name)}</strong>،</p>
         <p>شكراً لانضمامك إلى منصة متاجر. يرجى النقر على الزر أدناه لتأكيد بريدك الإلكتروني وتأمين حسابك وتفعيل تنبيهات الطلبات والمدفوعات.</p>
         <p style="background:#0b0f19;padding:12px 16px;border-radius:10px;border:1px solid #1f2937;font-size:13px;color:#cbd5e1;">
           هذا الرابط صالح لمدة <strong>${hours} ساعة</strong> ويمكن استخدامه مرة واحدة فقط.
         </p>
         <p style="font-size:12px;color:#9ca3af;margin-top:16px;word-break:break-all;">
           إذا لم يعمل الزر أعلاه، يمكنك نسخ الرابط التالي ولصقه في متصفحك:<br/>
           <a href="${escapeHtml(params.verificationUrl)}" style="color:#60a5fa;text-decoration:underline;">${escapeHtml(params.verificationUrl)}</a>
         </p>`
      : `<p>Hi <strong>${escapeHtml(params.name)}</strong>,</p>
         <p>Thank you for joining Matager. Please confirm your email address by clicking the button below to secure your account and enable order, payout, and security notifications.</p>
         <p style="background:#0b0f19;padding:12px 16px;border-radius:10px;border:1px solid #1f2937;font-size:13px;color:#cbd5e1;">
           This verification link is valid for <strong>${hours} hours</strong> and can only be used once.
         </p>
         <p style="font-size:12px;color:#9ca3af;margin-top:16px;word-break:break-all;">
           If the button above doesn&apos;t work, copy and paste this link into your browser:<br/>
           <a href="${escapeHtml(params.verificationUrl)}" style="color:#60a5fa;text-decoration:underline;">${escapeHtml(params.verificationUrl)}</a>
         </p>`;
    return {
      subject,
      html: renderBaseLayout({
        locale,
        preheader: isAr
          ? `قم بتأكيد بريدك الإلكتروني لتأمين حسابك في متاجر (صالح لمدة ${hours} ساعة)`
          : `Confirm your email address to secure your Matager account (expires in ${hours}h)`,
        title: isAr ? 'تأكيد البريد الإلكتروني' : 'Verify Your Email',
        bodyHtml,
        ctaLabel: isAr ? 'تأكيد البريد الإلكتروني' : 'Verify Email Address',
        ctaUrl: params.verificationUrl,
      }),
      text: isAr
        ? `مرحباً ${params.name}، يرجى تأكيد بريدك الإلكتروني عبر الرابط التالي (صالح لمدة ${hours} ساعة): ${params.verificationUrl}`
        : `Hi ${params.name}, please verify your email address using this link (expires in ${hours} hours): ${params.verificationUrl}`,
    };
  },

  passwordReset(params: {
    email: string;
    resetUrl?: string;
    locale?: MailLocale;
  }): RenderedEmail {
    const locale = params.locale || 'en';
    const isAr = locale === 'ar';
    const subject = isAr
      ? 'إعادة تعيين كلمة المرور — منصة متاجر'
      : 'Password Reset Request — Matager';
    const bodyHtml = isAr
      ? `<p>تلقينا طلباً لإعادة تعيين كلمة المرور لحساب <strong>${escapeHtml(params.email)}</strong>.</p>
         <p>إذا لم تقم بهذا الطلب، يمكنك تجاهل هذه الرسالة بأمان ولن يتم تغيير كلمة مرورك.</p>`
      : `<p>We received a request to reset the password for <strong>${escapeHtml(params.email)}</strong>.</p>
         <p>If you did not request this, you can safely ignore this email and your password will remain unchanged.</p>`;
    return {
      subject,
      html: renderBaseLayout({
        locale,
        preheader: subject,
        title: isAr ? 'إعادة تعيين كلمة المرور' : 'Reset Your Password',
        bodyHtml,
        ctaLabel: params.resetUrl ? (isAr ? 'إعادة تعيين كلمة المرور' : 'Reset Password') : undefined,
        ctaUrl: params.resetUrl,
      }),
      text: `${subject}${params.resetUrl ? `: ${params.resetUrl}` : ''}`,
    };
  },

  orderConfirmation(params: {
    customerName: string;
    orderNumber: string;
    storeName: string;
    totalAmount: number;
    currency: string;
    itemsCount: number;
    trackUrl: string;
    locale?: MailLocale;
  }): RenderedEmail {
    const locale = params.locale || 'en';
    const isAr = locale === 'ar';
    const subject = isAr
      ? `تأكيد الطلب ${params.orderNumber} من ${params.storeName}`
      : `Order Confirmed ${params.orderNumber} — ${params.storeName}`;
    const bodyHtml = isAr
      ? `<p>مرحباً <strong>${escapeHtml(params.customerName)}</strong>،</p>
         <p>شكراً لطلبك من <strong>${escapeHtml(params.storeName)}</strong>.</p>
         <p style="background:#0b0f19;padding:12px 16px;border-radius:10px;border:1px solid #1f2937;">
           رقم الطلب: <strong>${escapeHtml(params.orderNumber)}</strong><br/>
           عدد المنتجات: <strong>${params.itemsCount}</strong><br/>
           الإجمالي: <strong>${params.totalAmount.toLocaleString()} ${escapeHtml(params.currency)}</strong>
         </p>`
      : `<p>Hi <strong>${escapeHtml(params.customerName)}</strong>,</p>
         <p>Thank you for your order from <strong>${escapeHtml(params.storeName)}</strong>.</p>
         <p style="background:#0b0f19;padding:12px 16px;border-radius:10px;border:1px solid #1f2937;">
           Order Number: <strong>${escapeHtml(params.orderNumber)}</strong><br/>
           Items: <strong>${params.itemsCount}</strong><br/>
           Total: <strong>${params.totalAmount.toLocaleString()} ${escapeHtml(params.currency)}</strong>
         </p>`;
    return {
      subject,
      html: renderBaseLayout({
        locale,
        preheader: subject,
        title: isAr ? 'تم استلام طلبك بنجاح' : 'Order Confirmation',
        bodyHtml,
        ctaLabel: isAr ? 'تتبع طلبك' : 'Track Your Order',
        ctaUrl: params.trackUrl,
      }),
      text: `${subject} — Total: ${params.totalAmount} ${params.currency}. Track: ${params.trackUrl}`,
    };
  },

  orderStatusUpdated(params: {
    customerName: string;
    orderNumber: string;
    status: string;
    trackUrl: string;
    locale?: MailLocale;
  }): RenderedEmail {
    const locale = params.locale || 'en';
    const isAr = locale === 'ar';
    const subject = isAr
      ? `تحديث حالة الطلب ${params.orderNumber}: ${params.status}`
      : `Order ${params.orderNumber} Status Updated: ${params.status}`;
    const bodyHtml = isAr
      ? `<p>مرحباً <strong>${escapeHtml(params.customerName)}</strong>،</p>
         <p>تم تحديث حالة طلبك رقم <strong>${escapeHtml(params.orderNumber)}</strong> إلى: <strong>${escapeHtml(params.status)}</strong>.</p>`
      : `<p>Hi <strong>${escapeHtml(params.customerName)}</strong>,</p>
         <p>Your order <strong>${escapeHtml(params.orderNumber)}</strong> status has been updated to: <strong>${escapeHtml(params.status)}</strong>.</p>`;
    return {
      subject,
      html: renderBaseLayout({
        locale,
        preheader: subject,
        title: isAr ? 'تحديث حالة الطلب' : 'Order Status Update',
        bodyHtml,
        ctaLabel: isAr ? 'عرض تفاصيل الطلب' : 'View Order Status',
        ctaUrl: params.trackUrl,
      }),
      text: `${subject} — ${params.trackUrl}`,
    };
  },

  storeStatusChanged(params: {
    storeName: string;
    previousStatus: string;
    newStatus: string;
    dashboardUrl: string;
    locale?: MailLocale;
  }): RenderedEmail {
    const locale = params.locale || 'en';
    const isAr = locale === 'ar';
    const subject = isAr
      ? `تحديث حالة متجرك ${params.storeName} إلى ${params.newStatus}`
      : `Store Status Update — ${params.storeName} is now ${params.newStatus}`;
    const bodyHtml = isAr
      ? `<p>تم تحديث حالة متجرك <strong>${escapeHtml(params.storeName)}</strong> من <strong>${escapeHtml(params.previousStatus)}</strong> إلى <strong>${escapeHtml(params.newStatus)}</strong>.</p>`
      : `<p>The status of your store <strong>${escapeHtml(params.storeName)}</strong> has changed from <strong>${escapeHtml(params.previousStatus)}</strong> to <strong>${escapeHtml(params.newStatus)}</strong>.</p>`;
    return {
      subject,
      html: renderBaseLayout({
        locale,
        preheader: subject,
        title: isAr ? 'تحديث حالة الحساب' : 'Account Status Notification',
        bodyHtml,
        ctaLabel: isAr ? 'الانتقال إلى لوحة التحكم' : 'Go to Dashboard',
        ctaUrl: params.dashboardUrl,
      }),
      text: `${subject} — ${params.dashboardUrl}`,
    };
  },

  wholesaleInquiryReceived(params: {
    wholesalerName: string;
    storeName: string;
    sku: string;
    qty: number;
    offeredPrice: number;
    note?: string | null;
    consoleUrl: string;
    locale?: MailLocale;
  }): RenderedEmail {
    const locale = params.locale || 'en';
    const isAr = locale === 'ar';
    const subject = isAr
      ? `طلب عرض سعر جديد (${params.sku}) من ${params.storeName}`
      : `New B2B Quote Inquiry (${params.sku}) from ${params.storeName}`;
    const bodyHtml = isAr
      ? `<p>أهلاً <strong>${escapeHtml(params.wholesalerName)}</strong>،</p>
         <p>استلمت طلب عرض سعر جديد من المتجر <strong>${escapeHtml(params.storeName)}</strong>:</p>
         <p style="background:#0b0f19;padding:12px 16px;border-radius:10px;border:1px solid #1f2937;">
           رمز المنتج: <strong>${escapeHtml(params.sku)}</strong><br/>
           الكمية المطلوبة: <strong>${params.qty}</strong><br/>
           سعر الشريحة المحسوب: <strong>${params.offeredPrice.toLocaleString()} EGP</strong>
           ${params.note ? `<br/>ملاحظة: ${escapeHtml(params.note)}` : ''}
         </p>`
      : `<p>Hi <strong>${escapeHtml(params.wholesalerName)}</strong>,</p>
         <p>You have received a new wholesale quote inquiry from <strong>${escapeHtml(params.storeName)}</strong>:</p>
         <p style="background:#0b0f19;padding:12px 16px;border-radius:10px;border:1px solid #1f2937;">
           SKU: <strong>${escapeHtml(params.sku)}</strong><br/>
           Quantity: <strong>${params.qty}</strong><br/>
           Tier Unit Price: <strong>${params.offeredPrice.toLocaleString()} EGP</strong>
           ${params.note ? `<br/>Note: ${escapeHtml(params.note)}` : ''}
         </p>`;
    return {
      subject,
      html: renderBaseLayout({
        locale,
        preheader: subject,
        title: isAr ? 'طلب عرض سعر جملة جديد' : 'New Wholesale Inquiry',
        bodyHtml,
        ctaLabel: isAr ? 'الرد على الطلب' : 'Review Inquiry',
        ctaUrl: params.consoleUrl,
      }),
      text: `${subject} — Qty: ${params.qty}, Unit Price: ${params.offeredPrice} EGP. ${params.consoleUrl}`,
    };
  },

  loginAlert(params: {
    name: string;
    deviceType: string;
    deviceSummary: string;
    loginTime: string;
    location: string;
    isp: string;
    ipAddress?: string;
    securityUrl: string;
    locale?: MailLocale;
  }): RenderedEmail {
    const locale = params.locale || 'en';
    const isAr = locale === 'ar';
    const subject = isAr
      ? 'تنبيه أمان: تسجيل دخول جديد إلى حسابك في متاجر'
      : 'Security Alert: New Sign-In to Your Matager Account';

    const rowStyle =
      'padding:10px 14px;border-bottom:1px solid #1f2937;font-size:14px;color:#e5e7eb;';
    const labelStyle =
      'padding:10px 14px;border-bottom:1px solid #1f2937;font-size:13px;color:#9ca3af;font-weight:600;white-space:nowrap;';

    const detailsTable = isAr
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b0f19;border:1px solid #1f2937;border-radius:10px;border-collapse:separate;margin:16px 0;overflow:hidden;">
           <tr>
             <td style="${labelStyle}">نوع الجهاز</td>
             <td style="${rowStyle}"><strong>${escapeHtml(params.deviceSummary)}</strong></td>
           </tr>
           <tr>
             <td style="${labelStyle}">التاريخ والوقت</td>
             <td style="${rowStyle}"><strong>${escapeHtml(params.loginTime)}</strong></td>
           </tr>
           <tr>
             <td style="${labelStyle}">الموقع الجغرافي</td>
             <td style="${rowStyle}"><strong>${escapeHtml(params.location)}</strong></td>
           </tr>
           <tr>
             <td style="${labelStyle}">مزود خدمة الإنترنت (ISP)</td>
             <td style="${rowStyle}"><strong>${escapeHtml(params.isp)}</strong></td>
           </tr>
           ${
             params.ipAddress
               ? `<tr>
                    <td style="padding:10px 14px;font-size:13px;color:#9ca3af;font-weight:600;white-space:nowrap;">عنوان IP</td>
                    <td style="padding:10px 14px;font-size:14px;color:#e5e7eb;"><strong>${escapeHtml(params.ipAddress)}</strong></td>
                  </tr>`
               : ''
           }
         </table>`
      : `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b0f19;border:1px solid #1f2937;border-radius:10px;border-collapse:separate;margin:16px 0;overflow:hidden;">
           <tr>
             <td style="${labelStyle}">Device</td>
             <td style="${rowStyle}"><strong>${escapeHtml(params.deviceSummary)}</strong></td>
           </tr>
           <tr>
             <td style="${labelStyle}">Date &amp; Time</td>
             <td style="${rowStyle}"><strong>${escapeHtml(params.loginTime)}</strong></td>
           </tr>
           <tr>
             <td style="${labelStyle}">Location</td>
             <td style="${rowStyle}"><strong>${escapeHtml(params.location)}</strong></td>
           </tr>
           <tr>
             <td style="${labelStyle}">ISP</td>
             <td style="${rowStyle}"><strong>${escapeHtml(params.isp)}</strong></td>
           </tr>
           ${
             params.ipAddress
               ? `<tr>
                    <td style="padding:10px 14px;font-size:13px;color:#9ca3af;font-weight:600;white-space:nowrap;">IP Address</td>
                    <td style="padding:10px 14px;font-size:14px;color:#e5e7eb;"><strong>${escapeHtml(params.ipAddress)}</strong></td>
                  </tr>`
               : ''
           }
         </table>`;

    const bodyHtml = isAr
      ? `<p>مرحباً <strong>${escapeHtml(params.name)}</strong>،</p>
         <p>تم تسجيل دخول جديد إلى حسابك على منصة متاجر بالتفاصيل التالية:</p>
         ${detailsTable}
         <p style="font-size:13px;color:#fca5a5;">إذا لم تكن أنت من قام بتسجيل الدخول، يرجى تغيير كلمة المرور فوراً وتأمين حسابك.</p>`
      : `<p>Hi <strong>${escapeHtml(params.name)}</strong>,</p>
         <p>A new sign-in to your Matager account was detected with the following details:</p>
         ${detailsTable}
         <p style="font-size:13px;color:#fca5a5;">If this wasn&apos;t you, please reset your password immediately to secure your account.</p>`;

    const text = isAr
      ? [
          `مرحباً ${params.name}،`,
          'تم تسجيل دخول جديد إلى حسابك على منصة متاجر:',
          `نوع الجهاز: ${params.deviceSummary}`,
          `التاريخ والوقت: ${params.loginTime}`,
          `الموقع الجغرافي: ${params.location}`,
          `مزود خدمة الإنترنت (ISP): ${params.isp}`,
          params.ipAddress ? `عنوان IP: ${params.ipAddress}` : null,
          `إذا لم تكن أنت، يرجى تغيير كلمة المرور فوراً: ${params.securityUrl}`,
        ]
          .filter(Boolean)
          .join('\n')
      : [
          `Hi ${params.name},`,
          'A new sign-in to your Matager account was detected:',
          `Device: ${params.deviceSummary}`,
          `Date & Time: ${params.loginTime}`,
          `Location: ${params.location}`,
          `ISP: ${params.isp}`,
          params.ipAddress ? `IP Address: ${params.ipAddress}` : null,
          `If this wasn't you, reset your password immediately: ${params.securityUrl}`,
        ]
          .filter(Boolean)
          .join('\n');

    return {
      subject,
      html: renderBaseLayout({
        locale,
        preheader: `${params.deviceSummary} — ${params.location}`,
        title: isAr ? 'تسجيل دخول جديد إلى حسابك' : 'New Sign-In Detected',
        bodyHtml,
        ctaLabel: isAr ? 'مراجعة أمان الحساب' : 'Secure Your Account',
        ctaUrl: params.securityUrl,
        footerNote: isAr
          ? 'تم إرسال هذا التنبيه الأمني تلقائياً من منصة متاجر لحماية حسابك.'
          : 'This security alert was sent automatically by Matager to help keep your account safe.',
      }),
      text,
    };
  },
};
