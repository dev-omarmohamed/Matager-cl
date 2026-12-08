import {
  decryptSensitiveString,
  encryptSensitiveString,
  generateOpaqueToken,
  hashSecret,
  sha256Hex,
  verifySecret,
} from './crypto.util';

describe('crypto.util', () => {
  it('hashes and verifies secrets using Argon2id', async () => {
    const hash = await hashSecret('Matager2026!');
    expect(hash).toContain('$argon2id$');
    expect(await verifySecret(hash, 'Matager2026!')).toBe(true);
    expect(await verifySecret(hash, 'WrongPassword')).toBe(false);
  });

  it('encrypts and decrypts sensitive strings with AES-256-GCM', () => {
    const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const token = 'EAA_META_CAPI_SECRET_TOKEN_12345';
    const encrypted = encryptSensitiveString(token, key);
    expect(encrypted).not.toContain(token);
    expect(decryptSensitiveString(encrypted, key)).toBe(token);
  });

  it('generates unique opaque tokens and deterministic SHA-256 hashes', () => {
    const a = generateOpaqueToken(32);
    const b = generateOpaqueToken(32);
    expect(a).not.toBe(b);
    expect(sha256Hex(a)).toHaveLength(64);
    expect(sha256Hex(a)).toBe(sha256Hex(a));
  });
});
