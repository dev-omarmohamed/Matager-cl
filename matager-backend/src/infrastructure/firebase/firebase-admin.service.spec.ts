import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as admin from 'firebase-admin';
import {
  FirebaseAdminService,
  normalizeFirebasePrivateKey,
} from './firebase-admin.service';

describe('FirebaseAdminService', () => {
  afterEach(async () => {
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    delete process.env.FIRESTORE_EMULATOR_HOST;
    await Promise.all(admin.apps.map((app) => app?.delete().catch(() => null)));
  });

  describe('normalizeFirebasePrivateKey', () => {
    it('converts escaped \\n sequences and strips surrounding quotes', () => {
      const raw = '"-----BEGIN PRIVATE KEY-----\\nLINE1\\nLINE2\\n-----END PRIVATE KEY-----\\n"';
      const normalized = normalizeFirebasePrivateKey(raw);
      expect(normalized).toBe(
        '-----BEGIN PRIVATE KEY-----\nLINE1\nLINE2\n-----END PRIVATE KEY-----',
      );
    });

    it('normalizes CRLF line endings', () => {
      const raw = '-----BEGIN PRIVATE KEY-----\r\nABC\r\n-----END PRIVATE KEY-----';
      expect(normalizeFirebasePrivateKey(raw)).toBe(
        '-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----',
      );
    });

    it('returns empty string for missing input', () => {
      expect(normalizeFirebasePrivateKey('')).toBe('');
      expect(normalizeFirebasePrivateKey(undefined)).toBe('');
    });
  });

  it('throws actionable ServiceUnavailableException when credentials are missing', () => {
    const config = new ConfigService({
      NODE_ENV: 'development',
      FIREBASE_PROJECT_ID: 'matager-egv01',
    });
    const service = new FirebaseAdminService(config);
    service.onModuleInit();

    expect(service.isConfigured).toBe(false);
    expect(() => service.auth).toThrow(ServiceUnavailableException);
    expect(() => service.firestore).toThrow(ServiceUnavailableException);
  });

  it('initializes in emulator mode when FIREBASE_AUTH_EMULATOR_HOST is set in non-production', () => {
    const config = new ConfigService({
      NODE_ENV: 'test',
      FIREBASE_PROJECT_ID: 'demo-matager-test',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
    });
    const service = new FirebaseAdminService(config);
    service.onModuleInit();

    expect(service.isConfigured).toBe(true);
    expect(service.isEmulatorMode).toBe(true);
    expect(service.hasWebApiKey).toBe(true);
    expect(admin.apps.length).toBe(1);

    // Calling onModuleInit again must reuse singleton and not create a second app
    const second = new FirebaseAdminService(config);
    second.onModuleInit();
    expect(admin.apps.length).toBe(1);
    expect(second.isConfigured).toBe(true);
  });

  it('never enables emulator mode when NODE_ENV=production', () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const config = new ConfigService({
        NODE_ENV: 'production',
        FIREBASE_PROJECT_ID: 'matager-egv01',
        FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
        FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      });
      const service = new FirebaseAdminService(config);
      service.onModuleInit();

      expect(service.isEmulatorMode).toBe(false);
      expect(service.isConfigured).toBe(false);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });
});
