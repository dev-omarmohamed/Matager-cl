import {
  extractClientIp,
  formatLoginTimestamp,
  isPrivateOrLoopbackIp,
  parseDeviceInfo,
} from './login-metadata.util';

describe('login-metadata.util', () => {
  it('parses desktop, mobile, and tablet user agents accurately', () => {
    const desktop = parseDeviceInfo(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    );
    expect(desktop.deviceType).toBe('Desktop');
    expect(desktop.browser).toBe('Google Chrome');
    expect(desktop.os).toBe('Windows');
    expect(desktop.summary).toBe('Desktop (Google Chrome on Windows)');

    const mobile = parseDeviceInfo(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    );
    expect(mobile.deviceType).toBe('Mobile');
    expect(mobile.os).toBe('iOS');
    expect(mobile.browser).toBe('Safari');

    const tablet = parseDeviceInfo(
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    );
    expect(tablet.deviceType).toBe('Tablet');
    expect(tablet.os).toBe('iOS');
  });

  it('extracts client IP prioritizing proxy headers and normalizing IPv6-mapped IPv4', () => {
    const req1 = {
      headers: { 'x-forwarded-for': '41.44.10.25, 10.0.0.1' },
      ip: '::ffff:127.0.0.1',
    } as any;
    expect(extractClientIp(req1)).toBe('41.44.10.25');

    const req2 = {
      headers: {},
      ip: '::ffff:127.0.0.1',
    } as any;
    expect(extractClientIp(req2)).toBe('127.0.0.1');
    expect(isPrivateOrLoopbackIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrLoopbackIp('41.44.10.25')).toBe(false);
  });

  it('formats login timestamps cleanly with timezone', () => {
    const formatted = formatLoginTimestamp(new Date('2026-12-08T11:11:10.000Z'), 'Africa/Cairo', 'en');
    expect(formatted).toContain('2026');
    expect(formatted).toContain('Dec');
  });
});
