import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';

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
    expect(mockFirestore.update).toHaveBeenCalledWith('User', 'u1', { emailVerified: true });
  });

  it('sends branded verification email via MailService on resendVerificationEmail', async () => {
    const mockFirebase: any = {
      isConfigured: true,
      auth: {
        generateEmailVerificationLink: jest.fn(async () => 'https://firebase.example/verify?oob=abc'),
      },
    };
    const mockFirestore: any = {
      getById: jest.fn(async () => ({
        id: 'u1',
        email: 'merchant@example.com',
        name: 'Merchant',
        emailVerified: false,
      })),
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

    const res = await service.resendVerificationEmail('u1');
    expect(res.sent).toBe(true);
    expect(mockMail.sendVerificationEmail).toHaveBeenCalledWith({
      to: 'merchant@example.com',
      name: 'Merchant',
      verificationUrl: 'https://firebase.example/verify?oob=abc',
    });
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
