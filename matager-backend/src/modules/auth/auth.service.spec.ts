import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { sha256Hex } from '../../common/utils/crypto.util';

describe('AuthService (Email Verification Lifecycle)', () => {
  it('does not blindly mark email verified when Firebase Auth reports unverified', async () => {
    const mockFirebase: any = {
      isConfigured: true,
      auth: {
        getUser: jest.fn(async () => ({ uid: 'u1', emailVerified: false })),
      },
    };
    const mockFirestore: any = {
      update: jest.fn(),
    };
    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      {} as any,
    );

    const res = await service.verifyEmail('u1');
    expect(res.verified).toBe(false);
    expect(mockFirestore.update).not.toHaveBeenCalled();
  });

  it('syncs emailVerified=true to Firestore when Firebase Auth confirms verification', async () => {
    const mockFirebase: any = {
      isConfigured: true,
      auth: {
        getUser: jest.fn(async () => ({ uid: 'u1', emailVerified: true })),
      },
    };
    const mockFirestore: any = {
      getById: jest.fn(async () => ({ id: 'u1', emailVerified: false })),
      update: jest.fn(async () => undefined),
    };
    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      {} as any,
    );

    const res = await service.verifyEmail('u1');
    expect(res.verified).toBe(true);
    expect(mockFirestore.update).toHaveBeenCalledWith(
      'User',
      'u1',
      expect.objectContaining({ emailVerified: true }),
    );
  });

  it('issues first-party token, revokes prior active tokens, and sends branded verification email on resendVerificationEmail', async () => {
    const mockFirebase: any = {
      isConfigured: true,
      auth: {
        getUser: jest.fn(async () => ({ uid: 'u1', emailVerified: false })),
      },
    };
    const mockFirestore: any = {
      getById: jest.fn(async () => ({
        id: 'u1',
        email: 'merchant@example.com',
        name: 'Merchant',
        emailVerified: false,
      })),
      query: jest.fn(async () => [
        {
          id: 'old_hash',
          userId: 'u1',
          usedAt: null,
          revokedAt: null,
          createdAt: new Date(Date.now() - 120_000).toISOString(),
        },
      ]),
      set: jest.fn(async () => undefined),
      update: jest.fn(async () => undefined),
    };
    const mockMail: any = {
      getFrontendUrl: () => 'http://localhost:3000',
      sendVerificationEmail: jest.fn(async () => ({ sent: true, provider: 'smtp', messageId: 'm1' })),
    };
    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      mockMail,
    );

    const res = await service.resendVerificationEmail('u1', 'en');
    expect(res.sent).toBe(true);
    expect(res.retryAfterSeconds).toBe(60);
    // Revoked the previous active token
    expect(mockFirestore.update).toHaveBeenCalledWith(
      'EmailVerificationToken',
      'old_hash',
      expect.objectContaining({ revokedAt: expect.any(String) }),
    );
    // Stored hashed new token
    expect(mockFirestore.set).toHaveBeenCalledWith(
      'EmailVerificationToken',
      expect.any(String),
      expect.objectContaining({ userId: 'u1', email: 'merchant@example.com' }),
    );
    // Sent first-party /verify-email?token=... link
    expect(mockMail.sendVerificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'merchant@example.com',
        name: 'Merchant',
        verificationUrl: expect.stringMatching(/^http:\/\/localhost:3000\/verify-email\?token=/),
        expiresInHours: 24,
        locale: 'en',
        skipDedup: true,
      }),
    );
  });

  it('enforces 60-second cooldown on resendVerificationEmail', async () => {
    const mockFirebase: any = { isConfigured: false };
    const mockFirestore: any = {
      getById: jest.fn(async () => ({
        id: 'u1',
        email: 'merchant@example.com',
        name: 'Merchant',
        emailVerified: false,
      })),
      query: jest.fn(async () => [
        {
          id: 'recent_hash',
          userId: 'u1',
          usedAt: null,
          revokedAt: null,
          deliveryFailed: false,
          createdAt: new Date(Date.now() - 15_000).toISOString(),
        },
      ]),
    };
    const mockMail: any = {
      getFrontendUrl: () => 'http://localhost:3000',
      sendVerificationEmail: jest.fn(),
    };
    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      mockMail,
    );

    const res = await service.resendVerificationEmail('u1');
    expect(res.sent).toBe(false);
    expect(res.retryAfterSeconds).toBeGreaterThan(0);
    expect(res.retryAfterSeconds).toBeLessThanOrEqual(60);
    expect(mockMail.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it('confirms a valid email verification token, marks Firestore + Firebase Auth verified, and handles re-clicks idempotently', async () => {
    const rawToken = 'a'.repeat(48);
    const tokenHash = sha256Hex(rawToken);
    let userVerified = false;
    let tokenUsedAt: string | null = null;

    const mockFirebase: any = {
      isConfigured: true,
      auth: {
        updateUser: jest.fn(async () => undefined),
      },
    };
    const mockFirestore: any = {
      getById: jest.fn(async (col: string, id: string) => {
        if (col === 'EmailVerificationToken' && id === tokenHash) {
          return {
            id: tokenHash,
            userId: 'u1',
            email: 'merchant@example.com',
            expiresAt: new Date(Date.now() + 3600_000).toISOString(),
            usedAt: tokenUsedAt,
            revokedAt: null,
          };
        }
        if (col === 'User' && id === 'u1') {
          return {
            id: 'u1',
            email: 'merchant@example.com',
            role: 'STORE_OWNER',
            emailVerified: userVerified,
          };
        }
        return null;
      }),
      update: jest.fn(async (col: string, _id: string, data: any) => {
        if (col === 'EmailVerificationToken' && data.usedAt) tokenUsedAt = data.usedAt;
        if (col === 'User' && data.emailVerified) userVerified = true;
      }),
    };
    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      {} as any,
    );

    const first = await service.confirmEmailVerification({ token: rawToken });
    expect(first).toEqual(
      expect.objectContaining({
        verified: true,
        alreadyVerified: false,
        email: 'merchant@example.com',
        role: 'STORE_OWNER',
      }),
    );
    expect(mockFirebase.auth.updateUser).toHaveBeenCalledWith('u1', { emailVerified: true });

    // Re-clicking the same link should be idempotent
    const second = await service.confirmEmailVerification({ token: rawToken });
    expect(second.verified).toBe(true);
    expect(second.alreadyVerified).toBe(true);
  });

  it('rejects expired and superseded verification tokens with specific error codes', async () => {
    const expiredRaw = 'b'.repeat(48);
    const supersededRaw = 'c'.repeat(48);
    const expiredHash = sha256Hex(expiredRaw);
    const supersededHash = sha256Hex(supersededRaw);

    const mockFirestore: any = {
      getById: jest.fn(async (col: string, id: string) => {
        if (col === 'EmailVerificationToken' && id === expiredHash) {
          return {
            id: expiredHash,
            userId: 'u1',
            email: 'merchant@example.com',
            expiresAt: new Date(Date.now() - 10_000).toISOString(),
            usedAt: null,
            revokedAt: null,
          };
        }
        if (col === 'EmailVerificationToken' && id === supersededHash) {
          return {
            id: supersededHash,
            userId: 'u1',
            email: 'merchant@example.com',
            expiresAt: new Date(Date.now() + 3600_000).toISOString(),
            usedAt: null,
            revokedAt: new Date().toISOString(),
          };
        }
        if (col === 'User' && id === 'u1') {
          return { id: 'u1', email: 'merchant@example.com', emailVerified: false };
        }
        return null;
      }),
    };
    const service = new AuthService(
      { isConfigured: false } as any,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      {} as any,
    );

    await expect(service.confirmEmailVerification({ token: expiredRaw })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.confirmEmailVerification({ token: supersededRaw })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.confirmEmailVerification({ token: 'x'.repeat(48) })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('returns generic non-enumerating success on requestPublicVerificationResend', async () => {
    const mockFirestore: any = {
      findOne: jest.fn(async () => null),
    };
    const mockMail: any = {
      getFrontendUrl: () => 'http://localhost:3000',
      sendVerificationEmail: jest.fn(),
    };
    const service = new AuthService(
      { isConfigured: false } as any,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      mockMail,
    );

    const res = await service.requestPublicVerificationResend({ email: 'nobody@example.com' });
    expect(res.sent).toBe(true);
    expect(mockMail.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it('revokes all active sessions after confirming a password reset', async () => {
    const batchUpdate = jest.fn();
    const batchCommit = jest.fn(async () => undefined);
    const mockFirebase: any = {
      isConfigured: true,
      confirmPasswordReset: jest.fn(async () => ({ email: 'merchant@example.com' })),
      auth: {
        revokeRefreshTokens: jest.fn(async () => undefined),
      },
    };
    const mockFirestore: any = {
      findOne: jest.fn(async () => ({ id: 'u1', email: 'merchant@example.com' })),
      query: jest.fn(async () => [{ id: 'tok1', userId: 'u1', revokedAt: null }]),
      batch: jest.fn(() => ({ update: batchUpdate, commit: batchCommit })),
      collection: jest.fn(() => ({ doc: (id: string) => ({ id }) })),
    };
    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      {} as any,
    );

    const res = await service.resetPassword({
      token: 'valid-oob-code-1234567890',
      newPassword: 'NewStrongPassword!123',
    });
    expect(res).toEqual({ reset: true });
    expect(mockFirebase.confirmPasswordReset).toHaveBeenCalledWith(
      'valid-oob-code-1234567890',
      'NewStrongPassword!123',
    );
    expect(batchUpdate).toHaveBeenCalledTimes(1);
    expect(batchCommit).toHaveBeenCalledTimes(1);
    expect(mockFirebase.auth.revokeRefreshTokens).toHaveBeenCalledWith('u1');
  });

  it('throws NotFoundException when forgotPassword is called for a non-existent account', async () => {
    const mockFirebase: any = {
      isConfigured: true,
      isEmulatorMode: false,
      auth: {
        getUserByEmail: jest.fn(async () => {
          throw new Error('auth/user-not-found');
        }),
        generatePasswordResetLink: jest.fn(),
      },
      sendPasswordResetEmail: jest.fn(),
    };
    const mockFirestore: any = {
      findOne: jest.fn(async () => null),
    };
    const mockMail: any = {
      isConfigured: true,
      getFrontendUrl: () => 'http://localhost:3000',
      sendPasswordResetEmail: jest.fn(),
    };
    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      mockMail,
    );

    await expect(
      service.forgotPassword({ email: 'missing@example.com' }),
    ).rejects.toThrow(NotFoundException);

    expect(mockFirebase.auth.generatePasswordResetLink).not.toHaveBeenCalled();
    expect(mockMail.sendPasswordResetEmail).not.toHaveBeenCalled();
    expect(mockFirebase.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when forgotPassword is called for a soft-deleted account', async () => {
    const mockFirebase: any = {
      isConfigured: true,
      isEmulatorMode: false,
      auth: {
        getUserByEmail: jest.fn(async () => ({ uid: 'u1', email: 'deleted@example.com' })),
        generatePasswordResetLink: jest.fn(),
      },
    };
    const mockFirestore: any = {
      findOne: jest.fn(async () => ({
        id: 'u1',
        email: 'deleted@example.com',
        deletedAt: '2026-01-01T00:00:00.000Z',
      })),
    };
    const mockMail: any = {
      isConfigured: true,
      getFrontendUrl: () => 'http://localhost:3000',
      sendPasswordResetEmail: jest.fn(),
    };
    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      mockMail,
    );

    await expect(
      service.forgotPassword({ email: 'deleted@example.com' }),
    ).rejects.toThrow(NotFoundException);

    expect(mockMail.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('sends password reset email when the account exists', async () => {
    const mockFirebase: any = {
      isConfigured: true,
      isEmulatorMode: false,
      auth: {
        getUserByEmail: jest.fn(async () => ({ uid: 'u1', email: 'merchant@example.com' })),
        generatePasswordResetLink: jest.fn(
          async () => 'https://firebase.example/action?mode=resetPassword&oobCode=reset123',
        ),
      },
    };
    const mockFirestore: any = {
      findOne: jest.fn(async () => ({
        id: 'u1',
        email: 'merchant@example.com',
        name: 'Merchant',
      })),
    };
    const mockMail: any = {
      isConfigured: true,
      getFrontendUrl: () => 'http://localhost:3000',
      sendPasswordResetEmail: jest.fn(async () => ({ sent: true, provider: 'smtp', messageId: 'm2' })),
    };
    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      {} as any,
      new ConfigService({}),
      mockMail,
    );

    const res = await service.forgotPassword({ email: '  Merchant@Example.com  ' });
    expect(res).toEqual({
      sent: true,
      email: 'merchant@example.com',
      message: 'Password reset link has been sent to your email address.',
    });
    expect(mockMail.sendPasswordResetEmail).toHaveBeenCalledWith({
      to: 'merchant@example.com',
      name: 'Merchant',
      resetUrl: 'http://localhost:3000/reset-password?oobCode=reset123',
    });
  });

  it('dispatches a login notification email with device, time, location, and ISP on successful login', async () => {
    const mockFirebase: any = {
      signInWithEmailPassword: jest.fn(async () => ({
        localId: 'u1',
        email: 'merchant@example.com',
      })),
      auth: {
        getUser: jest.fn(async () => ({
          uid: 'u1',
          email: 'merchant@example.com',
          displayName: 'Merchant',
          disabled: false,
          emailVerified: true,
          customClaims: { role: 'STORE_OWNER' },
        })),
      },
    };
    const mockFirestore: any = {
      getById: jest.fn(async () => ({
        id: 'u1',
        email: 'merchant@example.com',
        name: 'Merchant',
        role: 'STORE_OWNER',
        status: 'ACTIVE',
        storeId: 'store_u1',
      })),
      set: jest.fn(async (_col: string, _id: string, data: any) => data),
      update: jest.fn(async () => undefined),
    };
    const mockJwt: any = {
      signAsync: jest.fn(async () => 'signed.jwt.token'),
    };
    const mockMail: any = {
      sendLoginNotificationEmail: jest.fn(async () => ({ sent: true, provider: 'smtp', messageId: 'm-login' })),
    };

    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      mockJwt,
      new ConfigService({}),
      mockMail,
    );

    const session = await service.login(
      { email: 'merchant@example.com', password: 'Password123!' },
      {
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        ipAddress: '127.0.0.1',
        locale: 'en',
      },
    );

    expect(session.accessToken).toBe('signed.jwt.token');
    expect(session.user.email).toBe('merchant@example.com');

    // Allow fire-and-forget notification microtasks to settle
    await new Promise((r) => setImmediate(r));

    expect(mockMail.sendLoginNotificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'merchant@example.com',
        name: 'Merchant',
        deviceType: 'Desktop',
        deviceSummary: 'Desktop (Google Chrome on Windows)',
        location: expect.any(String),
        isp: expect.any(String),
        loginTime: expect.any(String),
      }),
    );
  });
});

describe('AuthService (Remember Device & Active Sessions)', () => {
  function createLoginFixture() {
    const storedTokens = new Map<string, any>();
    const mockFirebase: any = {
      isConfigured: true,
      signInWithEmailPassword: jest.fn(async () => ({
        localId: 'u1',
        email: 'merchant@example.com',
      })),
      auth: {
        getUser: jest.fn(async () => ({
          uid: 'u1',
          email: 'merchant@example.com',
          displayName: 'Merchant',
          disabled: false,
          emailVerified: true,
          customClaims: { role: 'STORE_OWNER' },
        })),
        revokeRefreshTokens: jest.fn(async () => undefined),
      },
    };

    const userDoc = {
      id: 'u1',
      email: 'merchant@example.com',
      name: 'Merchant',
      role: 'STORE_OWNER',
      status: 'ACTIVE',
      storeId: 'store_u1',
    };

    const mockFirestore: any = {
      getById: jest.fn(async (col: string, id: string) => {
        if (col === 'User' && id === 'u1') return userDoc;
        if (col === 'RefreshToken') return storedTokens.get(id) || null;
        return null;
      }),
      set: jest.fn(async (col: string, id: string, data: any) => {
        if (col === 'RefreshToken') storedTokens.set(id, { id, ...data });
        return data;
      }),
      update: jest.fn(async (col: string, id: string, patch: any) => {
        if (col === 'RefreshToken' && storedTokens.has(id)) {
          storedTokens.set(id, { ...storedTokens.get(id), ...patch });
        }
      }),
      query: jest.fn(async (col: string, opts?: any) => {
        if (col !== 'RefreshToken') return [];
        const all = Array.from(storedTokens.values());
        const filters = opts?.filters || [];
        return all.filter((item) =>
          filters.every((f: any) => item[f.field] === f.value),
        );
      }),
      collection: jest.fn(() => ({
        doc: (id: string) => ({ id }),
      })),
      batch: jest.fn(() => {
        const ops: Array<() => void> = [];
        return {
          update: (ref: { id: string }, patch: any) => {
            ops.push(() => {
              if (storedTokens.has(ref.id)) {
                storedTokens.set(ref.id, { ...storedTokens.get(ref.id), ...patch });
              }
            });
          },
          commit: async () => {
            for (const op of ops) op();
          },
        };
      }),
    };

    const mockJwt: any = {
      signAsync: jest.fn(async () => 'signed.jwt.token'),
    };

    const service = new AuthService(
      mockFirebase,
      mockFirestore,
      mockJwt,
      new ConfigService({ JWT_REFRESH_TTL_DAYS: 30, JWT_SESSION_TTL_HOURS: 12 }),
      {} as any,
    );

    return { service, storedTokens, mockFirestore };
  }

  it('issues a 30-day persistent session when rememberDevice=true and a 12-hour temporary session when rememberDevice=false', async () => {
    const { service } = createLoginFixture();

    const remembered = await service.login(
      { email: 'merchant@example.com', password: 'Password123!', rememberDevice: true, surface: 'dashboard' },
      { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', ipAddress: '1.2.3.4' },
    );
    const temporary = await service.login(
      { email: 'merchant@example.com', password: 'Password123!', rememberDevice: false, surface: 'dashboard' },
      { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1', ipAddress: '5.6.7.8' },
    );

    expect(remembered.session.rememberDevice).toBe(true);
    expect(temporary.session.rememberDevice).toBe(false);

    const remDays = (new Date(remembered.session.expiresAt).getTime() - Date.now()) / 86_400_000;
    const tempHours = (new Date(temporary.session.expiresAt).getTime() - Date.now()) / 3_600_000;

    expect(remDays).toBeGreaterThan(29.5);
    expect(remDays).toBeLessThanOrEqual(30.1);
    expect(tempHours).toBeGreaterThan(11.5);
    expect(tempHours).toBeLessThanOrEqual(12.1);
  });

  it('defaults omitted rememberDevice to a temporary 12-hour session', async () => {
    const { service } = createLoginFixture();
    const session = await service.login(
      { email: 'merchant@example.com', password: 'Password123!' },
      { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0' },
    );

    const remainingHours = (new Date(session.session.expiresAt).getTime() - Date.now()) / 3_600_000;
    expect(session.session.rememberDevice).toBe(false);
    expect(remainingHours).toBeGreaterThan(11.5);
    expect(remainingHours).toBeLessThanOrEqual(12.1);
  });

  it('preserves rememberDevice=false and absoluteExpiresAt across refresh token rotation', async () => {
    const { service } = createLoginFixture();

    const initial = await service.login(
      { email: 'merchant@example.com', password: 'Password123!', rememberDevice: false, deviceLabel: 'Shared PC' },
      { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', ipAddress: '1.2.3.4' },
    );

    const rotated = await service.refreshTokens(initial.refreshToken, {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0',
      ipAddress: '1.2.3.4',
    });

    expect(rotated.session.rememberDevice).toBe(false);
    expect(rotated.session.expiresAt).toBe(initial.session.expiresAt);
    expect(rotated.session.familyId).toBe(initial.session.familyId);
    expect(rotated.session.deviceLabel).toBe('Shared PC');
  });

  it('lists active sessions, renames/toggles trust, and revokes other devices without killing the current session', async () => {
    const { service } = createLoginFixture();

    const devA = await service.login(
      { email: 'merchant@example.com', password: 'Password123!', rememberDevice: true, deviceLabel: 'Office Mac' },
      { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/131.0', ipAddress: '10.0.0.1' },
    );
    const devB = await service.login(
      { email: 'merchant@example.com', password: 'Password123!', rememberDevice: false },
      { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1', ipAddress: '10.0.0.2' },
    );

    const listed = await service.listActiveSessions('u1', devA.refreshToken);
    expect(listed.sessions).toHaveLength(2);
    expect(listed.rememberedCount).toBe(1);
    expect(listed.temporaryCount).toBe(1);
    expect(listed.sessions[0].isCurrent).toBe(true);
    expect(listed.sessions[0].familyId).toBe(devA.session.familyId);

    // Promote devB to remembered and label it
    const updated = await service.updateSession(
      'u1',
      devB.session.familyId,
      { deviceLabel: 'Maadi Counter iPad', rememberDevice: true },
      devA.refreshToken,
    );
    expect(updated.isCurrent).toBe(false);
    expect(updated.session.deviceLabel).toBe('Maadi Counter iPad');
    expect(updated.session.rememberDevice).toBe(true);

    // Revoke all other devices from devA
    const revokedOthers = await service.revokeOtherSessions('u1', devA.refreshToken);
    expect(revokedOthers.revokedCount).toBe(1);

    const after = await service.listActiveSessions('u1', devA.refreshToken);
    expect(after.sessions).toHaveLength(1);
    expect(after.sessions[0].familyId).toBe(devA.session.familyId);
  });
});
