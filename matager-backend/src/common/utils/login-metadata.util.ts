import { Request } from 'express';

export interface ParsedDeviceInfo {
  deviceType: 'Mobile' | 'Tablet' | 'Desktop' | 'Unknown';
  browser: string;
  os: string;
  summary: string;
}

export interface IpGeoInfo {
  ip: string;
  location: string;
  isp: string;
  timezone?: string;
}

export interface LoginMetadata {
  deviceType: string;
  deviceSummary: string;
  ipAddress: string;
  location: string;
  isp: string;
  loginTime: string;
  isoTimestamp: string;
}

/**
 * Extracts the best-effort client IP address from an Express request,
 * honoring common reverse proxy headers (`cf-connecting-ip`, `x-forwarded-for`, `x-real-ip`).
 */
export function extractClientIp(req: Request): string {
  const cfIp = headerFirstValue(req.headers['cf-connecting-ip']);
  if (cfIp) return normalizeIp(cfIp);

  const xff = headerFirstValue(req.headers['x-forwarded-for']);
  if (xff) {
    const first = xff
      .split(',')
      .map((s) => s.trim())
      .find(Boolean);
    if (first) return normalizeIp(first);
  }

  const realIp = headerFirstValue(req.headers['x-real-ip']);
  if (realIp) return normalizeIp(realIp);

  return normalizeIp(req.ip || req.socket?.remoteAddress || '');
}

function headerFirstValue(val: string | string[] | undefined): string {
  if (!val) return '';
  return Array.isArray(val) ? String(val[0] || '').trim() : String(val).trim();
}

export function normalizeIp(raw?: string | null): string {
  if (!raw) return '';
  let ip = raw.trim();
  // Strip IPv6-mapped IPv4 prefix
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  // Strip port if IPv4:port
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) {
    ip = ip.split(':')[0]!;
  }
  return ip;
}

export function isPrivateOrLoopbackIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === '0.0.0.0' || ip === 'localhost') {
    return true;
  }
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) {
    return true;
  }
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) {
    return true;
  }
  return false;
}

/**
 * Parses a User-Agent string into human-readable device type, browser, and OS.
 */
export function parseDeviceInfo(userAgent?: string | null): ParsedDeviceInfo {
  const ua = String(userAgent || '').trim();
  if (!ua) {
    return {
      deviceType: 'Unknown',
      browser: 'Unknown Browser',
      os: 'Unknown OS',
      summary: 'Unknown Device',
    };
  }

  // Device type detection
  let deviceType: ParsedDeviceInfo['deviceType'] = 'Desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    deviceType = 'Tablet';
  } else if (/mobile|iphone|ipod|android.*mobile|blackberry|iemobile|opera mini|windows phone/i.test(ua)) {
    deviceType = 'Mobile';
  } else if (/curl|postman|insomnia|powershell|python-requests|axios|node-fetch/i.test(ua)) {
    deviceType = 'Unknown';
  }

  // OS detection
  let os = 'Unknown OS';
  if (/windows nt/i.test(ua)) os = 'Windows';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/cros/i.test(ua)) os = 'ChromeOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  // Browser detection
  let browser = 'Unknown Browser';
  if (/edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/samsungbrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/chrome|crios/i.test(ua)) browser = 'Google Chrome';
  else if (/firefox|fxios/i.test(ua)) browser = 'Mozilla Firefox';
  else if (/safari/i.test(ua)) browser = 'Safari';
  else if (/postman/i.test(ua)) browser = 'Postman';
  else if (/curl/i.test(ua)) browser = 'cURL';
  else if (/powershell/i.test(ua)) browser = 'PowerShell';

  const summary =
    browser !== 'Unknown Browser' && os !== 'Unknown OS'
      ? `${deviceType} (${browser} on ${os})`
      : browser !== 'Unknown Browser'
        ? `${deviceType} (${browser})`
        : os !== 'Unknown OS'
          ? `${deviceType} (${os})`
          : deviceType;

  return { deviceType, browser, os, summary };
}

/**
 * Resolves geographical location, ISP, and timezone for an IP address.
 * - For public IPs: queries ip-api.com (with ipwho.is fallback) under a strict timeout.
 * - For loopback/local IPs (e.g. local development): resolves the host's public egress
 *   location & ISP so local login notifications still show real location/ISP data.
 * - Never throws; gracefully falls back to safe defaults on network errors or in test env.
 */
export async function lookupIpGeoAndIsp(rawIp?: string | null): Promise<IpGeoInfo> {
  const ip = normalizeIp(rawIp);
  const isLocal = isPrivateOrLoopbackIp(ip);

  if (process.env.NODE_ENV === 'test') {
    return {
      ip: ip || 'Unknown',
      location: isLocal ? 'Local Network' : 'Unknown Location',
      isp: isLocal ? 'Local Network' : 'Unknown ISP',
    };
  }

  const targetSegment = isLocal ? '' : encodeURIComponent(ip);

  // Provider 1: ip-api.com (free, fast, includes ISP & timezone)
  try {
    const url = `http://ip-api.com/json/${targetSegment}?fields=status,country,regionName,city,isp,org,timezone,query`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      const data = (await res.json()) as Record<string, any>;
      if (data?.status === 'success') {
        const parts = [data.city, data.regionName, data.country].filter(Boolean);
        return {
          ip: String(data.query || ip || 'Unknown'),
          location: parts.length > 0 ? parts.join(', ') : 'Unknown Location',
          isp: String(data.isp || data.org || 'Unknown ISP'),
          timezone: data.timezone ? String(data.timezone) : undefined,
        };
      }
    }
  } catch {
    // Fall through to secondary provider
  }

  // Provider 2: ipwho.is (HTTPS fallback, includes connection.isp & timezone)
  try {
    const url = isLocal
      ? 'https://ipwho.is/'
      : `https://ipwho.is/${encodeURIComponent(ip)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      const data = (await res.json()) as Record<string, any>;
      if (data?.success !== false) {
        const parts = [data.city, data.region, data.country].filter(Boolean);
        return {
          ip: String(data.ip || ip || 'Unknown'),
          location: parts.length > 0 ? parts.join(', ') : 'Unknown Location',
          isp: String(data.connection?.isp || data.connection?.org || 'Unknown ISP'),
          timezone: data.timezone?.id ? String(data.timezone.id) : undefined,
        };
      }
    }
  } catch {
    // Fall through to safe defaults
  }

  return {
    ip: ip || 'Unknown',
    location: isLocal ? 'Local Network' : 'Unknown Location',
    isp: isLocal ? 'Local Network' : 'Unknown ISP',
  };
}

/**
 * Formats a login timestamp in the detected timezone (falling back to UTC).
 */
export function formatLoginTimestamp(date: Date, timeZone?: string, locale: 'en' | 'ar' = 'en'): string {
  const intlLocale = locale === 'ar' ? 'ar-EG' : 'en-US';
  const tz = timeZone || 'UTC';
  try {
    return new Intl.DateTimeFormat(intlLocale, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone: tz,
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return `${date.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
  }
}

/**
 * Resolves full login metadata (device, date/time, location, ISP) for notification emails.
 */
export async function resolveLoginMetadata(params: {
  userAgent?: string | null;
  ipAddress?: string | null;
  locale?: 'en' | 'ar';
  at?: Date;
}): Promise<LoginMetadata> {
  const now = params.at || new Date();
  const device = parseDeviceInfo(params.userAgent);
  const geo = await lookupIpGeoAndIsp(params.ipAddress);

  return {
    deviceType: device.deviceType,
    deviceSummary: device.summary,
    ipAddress: geo.ip,
    location: geo.location,
    isp: geo.isp,
    loginTime: formatLoginTimestamp(now, geo.timezone, params.locale || 'en'),
    isoTimestamp: now.toISOString(),
  };
}
