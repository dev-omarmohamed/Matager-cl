import * as crypto from 'crypto';
import * as argon2 from 'argon2';

export async function hashSecret(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function verifySecret(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateOpaqueToken(bytes = 48): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hmacSha256Base64Url(value: string, secret?: string): string {
  const key =
    secret ||
    process.env.QR_SIGNING_SECRET ||
    process.env.JWT_ACCESS_SECRET ||
    'matager-qr-signing-dev-secret';
  return crypto.createHmac('sha256', key).update(value).digest('base64url');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

function resolveAesKey(hexKey?: string): Buffer {
  const keyStr =
    hexKey && /^[0-9a-fA-F]{64}$/.test(hexKey)
      ? hexKey
      : crypto
          .createHash('sha256')
          .update(process.env.ENCRYPTION_KEY || process.env.JWT_ACCESS_SECRET || 'matager-dev-key')
          .digest('hex');
  return Buffer.from(keyStr, 'hex');
}

export function encryptSensitiveString(plaintext: string, hexKey?: string): string {
  const key = resolveAesKey(hexKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptSensitiveString(payload: string, hexKey?: string): string {
  const [ivB64, tagB64, dataB64] = payload.split('.');
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Invalid encrypted payload format');
  }
  const key = resolveAesKey(hexKey);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
