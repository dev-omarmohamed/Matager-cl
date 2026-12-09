import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as admin from 'firebase-admin';

export interface FirebaseSignInResult {
  localId: string;
  email: string;
  displayName?: string;
  idToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface FirebaseResetPasswordResult {
  email: string;
}

/**
 * Normalizes a PEM private key loaded from environment variables:
 * - Strips accidental outer single/double quotes
 * - Converts escaped `\n` sequences into real newlines
 * - Normalizes Windows `\r\n` line endings
 */
export function normalizeFirebasePrivateKey(raw?: string | null): string {
  if (!raw) return '';
  let key = raw.trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim();
}

@Injectable()
export class FirebaseAdminService implements OnModuleInit {
  private readonly logger = new Logger(FirebaseAdminService.name);
  private app: admin.app.App | null = null;
  private readonly projectId: string;
  private readonly webApiKey: string;
  private readonly databaseUrl: string;
  private readonly storageBucket: string;
  private readonly authEmulatorHost: string;
  private readonly firestoreEmulatorHost: string;
  private configured = false;
  private emulatorMode = false;
  private rtdbFallback = false;

  constructor(private readonly config: ConfigService) {
    const nodeEnv = this.config.get<string>('NODE_ENV', 'development');
    const isProduction = nodeEnv === 'production';

    this.projectId = this.config.get<string>('FIREBASE_PROJECT_ID', '').trim();
    this.webApiKey = this.config.get<string>('FIREBASE_WEB_API_KEY', '').trim();
    this.databaseUrl = this.config.get<string>('FIREBASE_DATABASE_URL', '').trim();
    this.storageBucket = this.config.get<string>('FIREBASE_STORAGE_BUCKET', '').trim();

    // Never allow Firebase Emulators to activate in production
    this.authEmulatorHost = isProduction
      ? ''
      : (
          this.config.get<string>('FIREBASE_AUTH_EMULATOR_HOST', '') ||
          process.env.FIREBASE_AUTH_EMULATOR_HOST ||
          ''
        )
          .trim()
          .replace(/^https?:\/\//, '');

    this.firestoreEmulatorHost = isProduction
      ? ''
      : (
          this.config.get<string>('FIRESTORE_EMULATOR_HOST', '') ||
          process.env.FIRESTORE_EMULATOR_HOST ||
          ''
        )
          .trim()
          .replace(/^https?:\/\//, '');
  }

  async onModuleInit() {
    const nodeEnv = this.config.get<string>('NODE_ENV', 'development');
    const hasEmulator = Boolean(this.authEmulatorHost || this.firestoreEmulatorHost);

    // Ensure process.env has the emulator hosts so firebase-admin SDK picks them up automatically
    if (this.authEmulatorHost && !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = this.authEmulatorHost;
    }
    if (this.firestoreEmulatorHost && !process.env.FIRESTORE_EMULATOR_HOST) {
      process.env.FIRESTORE_EMULATOR_HOST = this.firestoreEmulatorHost;
    }

    const { projectId, clientEmail, privateKey } = this.resolveServiceAccountCredentials();
    const hasServiceAccount = Boolean(projectId && clientEmail && privateKey);

    // Skip live initialization in unit tests unless explicit emulator or credentials are provided
    if (nodeEnv === 'test' && !hasEmulator && !hasServiceAccount) {
      return;
    }

    if (admin.apps.length > 0) {
      this.app = admin.apps[0]!;
      this.configured = true;
      this.emulatorMode = hasEmulator;
      if (!hasEmulator) {
        await this.probeFirestoreAvailability(projectId || 'default');
      }
      return;
    }

    if (hasEmulator) {
      const emuProjectId = projectId || 'demo-matager-test';
      try {
        this.app = admin.initializeApp({
          projectId: emuProjectId,
          databaseURL: this.databaseUrl || undefined,
          storageBucket: this.storageBucket || undefined,
        });
        this.configured = true;
        this.emulatorMode = true;
        this.logger.log(
          `Firebase Admin SDK initialized in EMULATOR mode for project "${emuProjectId}" (auth=${this.authEmulatorHost || 'off'}, firestore=${this.firestoreEmulatorHost || 'off'})`,
        );
        return;
      } catch (err) {
        this.logger.error('Failed to initialize Firebase Admin SDK in emulator mode', err as Error);
        return;
      }
    }

    if (hasServiceAccount) {
      try {
        this.app = admin.initializeApp({
          credential: admin.credential.cert({
            projectId,
            clientEmail,
            privateKey,
          }),
          databaseURL: this.databaseUrl || undefined,
          storageBucket: this.storageBucket || undefined,
        });
        this.configured = true;
        this.logger.log(`Firebase Admin SDK initialized for project "${projectId}"`);
        await this.probeFirestoreAvailability(projectId);
        return;
      } catch (err) {
        this.logger.error(
          'Failed to initialize Firebase Admin SDK with service account credentials (verify FIREBASE_PRIVATE_KEY PEM format and FIREBASE_CLIENT_EMAIL).',
          err instanceof Error ? err.message : String(err),
        );
        return;
      }
    }

    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      try {
        this.app = admin.initializeApp({
          credential: admin.credential.applicationDefault(),
          projectId: projectId || undefined,
          databaseURL: this.databaseUrl || undefined,
          storageBucket: this.storageBucket || undefined,
        });
        this.configured = true;
        this.logger.log(
          `Firebase Admin SDK initialized via Application Default Credentials${projectId ? ` for project "${projectId}"` : ''}`,
        );
        await this.probeFirestoreAvailability(projectId || 'default');
        return;
      } catch (err) {
        this.logger.error(
          'Failed to initialize Firebase Admin SDK via GOOGLE_APPLICATION_CREDENTIALS.',
          err instanceof Error ? err.message : String(err),
        );
        return;
      }
    }

    const missing: string[] = [];
    if (!projectId) missing.push('FIREBASE_PROJECT_ID');
    if (!clientEmail) missing.push('FIREBASE_CLIENT_EMAIL');
    if (!privateKey) missing.push('FIREBASE_PRIVATE_KEY');

    this.logger.warn(
      `Firebase Admin service account credentials incomplete (missing: ${missing.join(', ')}) — awaiting credentials before live Firestore/Auth Admin calls.`,
    );
  }

  private async probeFirestoreAvailability(projectId: string): Promise<void> {
    if (!this.app || !this.databaseUrl) return;
    try {
      await this.app.firestore().collection('_matager_probe').limit(1).get();
      this.rtdbFallback = false;
    } catch (err: any) {
      const code = String(err?.code ?? '');
      if (code === '5' || code === 'not-found' || String(err?.message || '').includes('NOT_FOUND')) {
        this.rtdbFallback = true;
        this.logger.warn(
          `Cloud Firestore "(default)" database is not provisioned in project "${projectId}" — automatically persisting documents to live Firebase Realtime Database (${this.databaseUrl}) under /matager_backend/*.`,
        );
      }
    }
  }

  private resolveServiceAccountCredentials(): {
    projectId: string;
    clientEmail: string;
    privateKey: string;
  } {
    const rawJson = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_JSON', '').trim();
    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson) as {
          project_id?: string;
          client_email?: string;
          private_key?: string;
        };
        return {
          projectId: (parsed.project_id || this.projectId || '').trim(),
          clientEmail: (parsed.client_email || '').trim(),
          privateKey: normalizeFirebasePrivateKey(parsed.private_key),
        };
      } catch {
        this.logger.error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.');
      }
    }

    const clientEmail = this.config.get<string>('FIREBASE_CLIENT_EMAIL', '').trim();
    const privateKeyRaw = this.config.get<string>('FIREBASE_PRIVATE_KEY', '');
    const privateKey = normalizeFirebasePrivateKey(privateKeyRaw);

    return {
      projectId: this.projectId,
      clientEmail,
      privateKey,
    };
  }

  get isConfigured(): boolean {
    return this.configured && this.app !== null;
  }

  get isEmulatorMode(): boolean {
    return this.emulatorMode;
  }

  get isAuthEmulatorOnly(): boolean {
    return (
      this.emulatorMode &&
      Boolean(this.authEmulatorHost) &&
      !this.firestoreEmulatorHost &&
      process.env.NODE_ENV !== 'production'
    );
  }

  get isUsingRtdbFallback(): boolean {
    return this.rtdbFallback && Boolean(this.databaseUrl);
  }

  get canUseRtdbFallback(): boolean {
    return Boolean(this.databaseUrl && !this.emulatorMode);
  }

  /**
   * Switches storage engine to Firebase Realtime Database fallback at runtime
   * when Cloud Firestore "(default)" returns gRPC NOT_FOUND (code 5).
   */
  activateRtdbFallback(reason?: string): boolean {
    if (!this.canUseRtdbFallback) return false;
    if (!this.rtdbFallback) {
      this.rtdbFallback = true;
      this.logger.warn(
        `Cloud Firestore "(default)" unavailable${reason ? ` (${reason})` : ''} — switching to Firebase Realtime Database (${this.databaseUrl}) under /matager_backend/*.`,
      );
    }
    return true;
  }

  get hasWebApiKey(): boolean {
    return Boolean(this.webApiKey || this.authEmulatorHost);
  }

  private getIdentityToolkitBaseUrl(): string {
    if (this.authEmulatorHost) {
      return `http://${this.authEmulatorHost}/identitytoolkit.googleapis.com/v1`;
    }
    return 'https://identitytoolkit.googleapis.com/v1';
  }

  private getIdentityToolkitApiKey(): string {
    if (this.webApiKey) return this.webApiKey;
    if (this.authEmulatorHost) return 'fake-emulator-api-key';
    return '';
  }

  private ensureApp(): admin.app.App {
    if (!this.app) {
      throw new ServiceUnavailableException(
        'Firebase Admin SDK is awaiting service account credentials (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).',
      );
    }
    return this.app;
  }

  get auth(): admin.auth.Auth {
    return this.ensureApp().auth();
  }

  get firestore(): admin.firestore.Firestore {
    return this.ensureApp().firestore();
  }

  get storage(): admin.storage.Storage {
    return this.ensureApp().storage();
  }

  get database(): admin.database.Database {
    return this.ensureApp().database();
  }

  /**
   * Authenticates email + password securely via the official Firebase Auth REST API
   * (or Firebase Auth Emulator REST endpoint when FIREBASE_AUTH_EMULATOR_HOST is configured).
   */
  async signInWithEmailPassword(email: string, password: string): Promise<FirebaseSignInResult> {
    const apiKey = this.getIdentityToolkitApiKey();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'FIREBASE_WEB_API_KEY is required on the backend to authenticate email/password against Firebase Auth.',
      );
    }

    const baseUrl = this.getIdentityToolkitBaseUrl();
    const res = await fetch(
      `${baseUrl}/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          returnSecureToken: true,
        }),
      },
    );

    const data = (await res.json()) as any;
    if (!res.ok) {
      const code = String(data?.error?.message || '');
      if (
        code.includes('INVALID_PASSWORD') ||
        code.includes('EMAIL_NOT_FOUND') ||
        code.includes('INVALID_LOGIN_CREDENTIALS')
      ) {
        throw new UnauthorizedException('Invalid email or password');
      }
      if (code.includes('USER_DISABLED')) {
        throw new UnauthorizedException('Account has been suspended');
      }
      if (code.includes('TOO_MANY_ATTEMPTS_TRY_LATER')) {
        throw new UnauthorizedException('Too many failed sign-in attempts. Please try again later.');
      }
      throw new UnauthorizedException('Firebase authentication failed');
    }

    return data as FirebaseSignInResult;
  }

  /**
   * Triggers Firebase Auth password reset email via Identity Toolkit REST API.
   */
  async sendPasswordResetEmail(email: string): Promise<void> {
    const apiKey = this.getIdentityToolkitApiKey();
    if (!apiKey) {
      throw new ServiceUnavailableException('FIREBASE_WEB_API_KEY is not configured');
    }
    const baseUrl = this.getIdentityToolkitBaseUrl();
    const res = await fetch(
      `${baseUrl}/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: 'PASSWORD_RESET',
          email: email.trim().toLowerCase(),
        }),
      },
    );
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as any;
      const errMsg = String(data?.error?.message || '');
      if (errMsg === 'EMAIL_NOT_FOUND') {
        throw new NotFoundException({
          code: 'ACCOUNT_NOT_FOUND',
          message: 'No account found with this email address.',
        });
      }
      throw new ServiceUnavailableException('Failed to send password reset email.');
    }
  }

  /**
   * Verifies a Firebase Auth password reset oobCode without consuming it.
   */
  async verifyPasswordResetCode(oobCode: string): Promise<FirebaseResetPasswordResult> {
    const apiKey = this.getIdentityToolkitApiKey();
    if (!apiKey) {
      throw new ServiceUnavailableException('FIREBASE_WEB_API_KEY is not configured');
    }
    const baseUrl = this.getIdentityToolkitBaseUrl();
    const res = await fetch(
      `${baseUrl}/accounts:resetPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oobCode }),
      },
    );
    const data = (await res.json().catch(() => null)) as any;
    if (!res.ok || !data?.email) {
      throw new UnauthorizedException('Invalid or expired password reset link');
    }
    return { email: String(data.email).trim().toLowerCase() };
  }

  /**
   * Confirms a Firebase Auth password reset oobCode via Identity Toolkit REST API
   * and returns the affected account email so active sessions can be revoked.
   */
  async confirmPasswordReset(
    oobCode: string,
    newPassword: string,
  ): Promise<FirebaseResetPasswordResult> {
    const apiKey = this.getIdentityToolkitApiKey();
    if (!apiKey) {
      throw new ServiceUnavailableException('FIREBASE_WEB_API_KEY is not configured');
    }
    const baseUrl = this.getIdentityToolkitBaseUrl();
    const res = await fetch(
      `${baseUrl}/accounts:resetPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oobCode, newPassword }),
      },
    );
    const data = (await res.json().catch(() => null)) as any;
    if (!res.ok) {
      throw new UnauthorizedException('Invalid or expired password reset code');
    }
    return { email: String(data?.email || '').trim().toLowerCase() };
  }

  /**
   * Confirms a legacy Firebase Auth email verification oobCode via Identity Toolkit REST API.
   */
  async applyEmailVerificationCode(
    oobCode: string,
  ): Promise<{ email: string; localId?: string }> {
    const apiKey = this.getIdentityToolkitApiKey();
    if (!apiKey) {
      throw new ServiceUnavailableException('FIREBASE_WEB_API_KEY is not configured');
    }
    const baseUrl = this.getIdentityToolkitBaseUrl();
    const res = await fetch(
      `${baseUrl}/accounts:update?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oobCode }),
      },
    );
    const data = (await res.json().catch(() => null)) as any;
    if (!res.ok || !data?.email) {
      throw new UnauthorizedException('Invalid or expired email verification link');
    }
    return {
      email: String(data.email).trim().toLowerCase(),
      localId: data.localId ? String(data.localId) : undefined,
    };
  }
}
