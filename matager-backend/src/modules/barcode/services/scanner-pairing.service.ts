import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  MessageEvent,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { EventEmitter } from 'events';
import Redis from 'ioredis';
import { interval, merge, Observable, Subject } from 'rxjs';
import { map } from 'rxjs/operators';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import {
  generateOpaqueToken,
  sha256Hex,
  timingSafeEqualHex,
} from '../../../common/utils/crypto.util';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { CacheService } from '../../cache/cache.service';
import {
  BarcodeActor,
  ScanEventRecord,
  ScannerPairingSessionRecord,
} from '../barcode.types';
import {
  ClaimPairingSessionDto,
  CreatePairingSessionDto,
  SubmitRemoteScanDto,
} from '../dto/barcode.dto';
import { ScanProcessorService, ScanResolutionResult } from './scan-processor.service';

export interface ScannerStreamEvent {
  type:
    | 'session_state'
    | 'session_paired'
    | 'scan'
    | 'scan_ack'
    | 'heartbeat'
    | 'session_disconnected'
    | 'session_revoked'
    | 'ping';
  sessionId: string;
  timestamp: string;
  payload?: Record<string, unknown>;
}

const PAIRING_TTL_MS = 5 * 60 * 1000; // 5 minutes to scan pairing QR
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours active shift/session
const REDIS_CHANNEL_PREFIX = 'matager:scanner:session:';

@Injectable()
export class ScannerPairingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ScannerPairingService.name);
  private readonly localBus = new EventEmitter();
  private redisPub: Redis | null = null;
  private redisSub: Redis | null = null;
  private redisPubSubReady = false;

  constructor(
    private readonly firestore: FirestoreService,
    private readonly cache: CacheService,
    private readonly config: ConfigService,
    private readonly scanProcessor: ScanProcessorService,
  ) {
    this.localBus.setMaxListeners(200);
  }

  async onModuleInit() {
    const enabled = this.config.get<string>('REDIS_ENABLED', 'true') === 'true';
    const redisUrl = this.config.get<string>('REDIS_URL');
    if (!enabled || !redisUrl || process.env.NODE_ENV === 'test') {
      return;
    }

    try {
      this.redisPub = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
        retryStrategy: (times) => (times > 3 ? null : Math.min(times * 250, 1500)),
      });
      this.redisSub = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
        retryStrategy: (times) => (times > 3 ? null : Math.min(times * 250, 1500)),
      });

      this.redisSub.on('pmessage', (_pattern, channel, message) => {
        if (!channel.startsWith(REDIS_CHANNEL_PREFIX)) return;
        const sessionId = channel.slice(REDIS_CHANNEL_PREFIX.length);
        try {
          const parsed = JSON.parse(message) as ScannerStreamEvent;
          this.localBus.emit(sessionId, parsed);
        } catch {
          // Ignore malformed message
        }
      });

      await Promise.all([this.redisPub.connect(), this.redisSub.connect()]);
      await this.redisSub.psubscribe(`${REDIS_CHANNEL_PREFIX}*`);
      this.redisPubSubReady = true;
      this.logger.log('Scanner real-time bus connected to Redis Pub/Sub');
    } catch {
      this.redisPubSubReady = false;
      this.logger.warn('Scanner real-time bus using in-process EventEmitter fallback');
    }
  }

  async onModuleDestroy() {
    if (this.redisSub) await this.redisSub.quit().catch(() => null);
    if (this.redisPub) await this.redisPub.quit().catch(() => null);
  }

  private async publishEvent(sessionId: string, event: ScannerStreamEvent): Promise<void> {
    if (this.redisPubSubReady && this.redisPub) {
      try {
        await this.redisPub.publish(`${REDIS_CHANNEL_PREFIX}${sessionId}`, JSON.stringify(event));
        return;
      } catch {
        // Fallback to local emitter
      }
    }
    this.localBus.emit(sessionId, event);
  }

  private generateHumanPairingCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.randomBytes(6);
    let out = '';
    for (let i = 0; i < 6; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return `${out.slice(0, 3)}-${out.slice(3, 6)}`;
  }

  private async writeAudit(
    storeId: string,
    actor: Partial<BarcodeActor>,
    action: string,
    sessionId: string,
    details?: Record<string, unknown>,
  ) {
    await this.firestore.create(FIRESTORE_COLLECTIONS.AUDIT_LOGS, {
      storeId,
      branchId: actor.branchId || null,
      terminalId: actor.terminalId || null,
      employeeId: actor.employeeId || null,
      userId: actor.userId || null,
      actorId: actor.actorId || 'remote-device',
      actorName: actor.actorName || 'Remote Scanner',
      actorRole: actor.actorRole || 'DEVICE',
      action,
      entityType: 'ScannerPairingSession',
      entityId: sessionId,
      newValues: details || null,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * Desktop creates a temporary, cryptographically secure pairing session.
   * Only the opaque sessionId + one-time pairingToken are placed in the QR URL — never JWTs or credentials.
   */
  async createPairingSession(
    storeId: string,
    storeName: string,
    dto: CreatePairingSessionDto,
    actor: BarcodeActor,
  ) {
    const pairingToken = generateOpaqueToken(32); // 256-bit cryptographic random token
    const pairingTokenHash = sha256Hex(pairingToken);
    const pairingCode = this.generateHumanPairingCode();
    const now = Date.now();
    const pairingExpiresAt = new Date(now + PAIRING_TTL_MS).toISOString();
    const expiresAt = new Date(now + SESSION_TTL_MS).toISOString();
    const nowIso = new Date(now).toISOString();

    const session = await this.firestore.create<Omit<ScannerPairingSessionRecord, 'id'>>(
      FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS,
      {
        storeId,
        storeName,
        branchId: dto.branchId || actor.branchId || null,
        terminalId: dto.terminalId || actor.terminalId || null,
        desktopUserId: actor.actorId,
        desktopActorName: actor.actorName,
        context: dto.context || 'POS',
        status: 'PENDING',
        pairingTokenHash,
        pairingCode,
        pairingExpiresAt,
        deviceTokenHash: null,
        deviceId: null,
        deviceName: null,
        deviceUserAgent: null,
        pairedByUserId: null,
        pairedAt: null,
        lastHeartbeatAt: null,
        expiresAt,
        revokedAt: null,
        revokedBy: null,
        scanCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    );

    const origin = (
      dto.appOrigin ||
      this.config.get<string>('FRONTEND_URL') ||
      'http://localhost:3000'
    ).replace(/\/$/, '');
    const pairingUrl = `${origin}/scanner/pair?sid=${encodeURIComponent(session.id)}&tok=${encodeURIComponent(pairingToken)}`;

    await this.writeAudit(storeId, actor, 'SCANNER_PAIRING_CREATED', session.id, {
      context: session.context,
      pairingExpiresAt,
    });

    return {
      sessionId: session.id,
      status: session.status,
      context: session.context,
      pairingCode,
      pairingUrl,
      qrPayload: pairingUrl,
      pairingExpiresAt,
      expiresAt,
    };
  }

  /**
   * Smartphone claims a pending pairing session via one-time QR token or 6-char pairing code.
   * Atomically consumes the pairing token and issues a revocable session-scoped deviceToken.
   */
  async claimPairingSession(
    dto: ClaimPairingSessionDto,
    meta: { ip?: string; userAgent?: string; userId?: string },
  ) {
    const rateBucket = `scanner-pair:${meta.ip || 'unknown'}`;
    const rl = await this.cache.checkRateLimit(rateBucket, 15, 60);
    if (!rl.allowed) {
      throw new HttpException(
        'Too many pairing attempts. Please wait a minute and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    let session: ScannerPairingSessionRecord | null = null;
    if (dto.sessionId && dto.pairingToken) {
      session = await this.firestore.getById<ScannerPairingSessionRecord>(
        FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS,
        dto.sessionId.trim(),
      );
      if (!session || !session.pairingTokenHash) {
        throw new UnauthorizedException('Invalid or already-used pairing session.');
      }
      const providedHash = sha256Hex(dto.pairingToken.trim());
      if (!timingSafeEqualHex(providedHash, session.pairingTokenHash)) {
        await this.writeAudit(session.storeId, {}, 'SCANNER_PAIRING_FAILED', session.id, {
          reason: 'INVALID_TOKEN',
          ip: meta.ip || null,
        });
        throw new UnauthorizedException('Invalid pairing token.');
      }
    } else if (dto.pairingCode) {
      const normalizedCode = dto.pairingCode.trim().toUpperCase();
      const matches = await this.firestore.query<ScannerPairingSessionRecord>(
        FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS,
        {
          filters: [{ field: 'pairingCode', op: '==', value: normalizedCode }],
          limit: 5,
        },
      );
      session = matches.find((s) => s.status === 'PENDING') || null;
      if (!session) {
        throw new UnauthorizedException('Invalid or expired pairing code.');
      }
    } else {
      throw new BadRequestException('Provide either (sessionId + pairingToken) or pairingCode.');
    }

    const nowMs = Date.now();
    if (session.status !== 'PENDING') {
      throw new UnauthorizedException(`Pairing session is no longer available (${session.status}).`);
    }
    if (new Date(session.pairingExpiresAt).getTime() < nowMs) {
      await this.firestore.update(FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS, session.id, {
        status: 'EXPIRED',
        pairingTokenHash: null,
        pairingCode: null,
        updatedAt: new Date(nowMs).toISOString(),
      });
      throw new UnauthorizedException('Pairing QR code has expired. Generate a new QR on desktop.');
    }

    const deviceToken = generateOpaqueToken(36);
    const deviceTokenHash = sha256Hex(deviceToken);
    const deviceId = `dev_${crypto.randomBytes(6).toString('hex')}`;
    const deviceName = (dto.deviceName || 'Smartphone Scanner').trim().slice(0, 100);
    const nowIso = new Date(nowMs).toISOString();

    // One-time consumption: clear pairingTokenHash & pairingCode immediately
    await this.firestore.update(FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS, session.id, {
      status: 'PAIRED',
      pairingTokenHash: null,
      pairingCode: null,
      deviceTokenHash,
      deviceId,
      deviceName,
      deviceUserAgent: (meta.userAgent || '').slice(0, 240) || null,
      pairedByUserId: meta.userId || null,
      pairedAt: nowIso,
      lastHeartbeatAt: nowIso,
      updatedAt: nowIso,
    });

    await this.cache.set(`scanner:devtok:${deviceTokenHash}`, session.id, 8 * 3600);

    await this.writeAudit(session.storeId, { userId: meta.userId }, 'SCANNER_DEVICE_PAIRED', session.id, {
      deviceId,
      deviceName,
    });

    await this.publishEvent(session.id, {
      type: 'session_paired',
      sessionId: session.id,
      timestamp: nowIso,
      payload: {
        deviceId,
        deviceName,
        pairedAt: nowIso,
      },
    });

    return {
      sessionId: session.id,
      storeId: session.storeId,
      storeName: session.storeName,
      context: session.context,
      deviceId,
      deviceName,
      deviceToken,
      expiresAt: session.expiresAt,
    };
  }

  /**
   * Resolves and validates an active paired session from the smartphone's `X-Scanner-Device-Token`.
   */
  private async resolvePairedSessionByDeviceToken(
    deviceToken: string,
  ): Promise<ScannerPairingSessionRecord> {
    const clean = String(deviceToken || '').trim();
    if (!clean) {
      throw new UnauthorizedException('Missing scanner device token.');
    }

    const tokenHash = sha256Hex(clean);
    let sessionId = await this.cache.get<string>(`scanner:devtok:${tokenHash}`);
    let session: ScannerPairingSessionRecord | null = null;

    if (sessionId) {
      session = await this.firestore.getById<ScannerPairingSessionRecord>(
        FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS,
        sessionId,
      );
    } else {
      const matches = await this.firestore.query<ScannerPairingSessionRecord>(
        FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS,
        {
          filters: [{ field: 'deviceTokenHash', op: '==', value: tokenHash }],
          limit: 2,
        },
      );
      session = matches[0] || null;
      if (session) {
        await this.cache.set(`scanner:devtok:${tokenHash}`, session.id, 3600);
      }
    }

    if (!session || !session.deviceTokenHash || !timingSafeEqualHex(tokenHash, session.deviceTokenHash)) {
      throw new UnauthorizedException('Invalid or revoked scanner session.');
    }

    if (session.status === 'REVOKED') {
      throw new UnauthorizedException('This scanner device was revoked by the desktop operator.');
    }

    if (new Date(session.expiresAt).getTime() < Date.now()) {
      await this.firestore.update(FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS, session.id, {
        status: 'EXPIRED',
        updatedAt: new Date().toISOString(),
      });
      throw new UnauthorizedException('Scanner session has expired. Please pair again.');
    }

    if (session.status === 'DISCONNECTED') {
      // Allow seamless reconnection if not expired/revoked
      const nowIso = new Date().toISOString();
      await this.firestore.update(FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS, session.id, {
        status: 'PAIRED',
        lastHeartbeatAt: nowIso,
        updatedAt: nowIso,
      });
      session.status = 'PAIRED';
      await this.publishEvent(session.id, {
        type: 'session_paired',
        sessionId: session.id,
        timestamp: nowIso,
        payload: {
          deviceId: session.deviceId,
          deviceName: session.deviceName,
          reconnected: true,
        },
      });
    }

    return session;
  }

  /**
   * Smartphone submits a scanned barcode/QR to its paired desktop session.
   * Server validates device token, enforces rate limit & replay dedup, runs unified ScanProcessor,
   * and broadcasts the resolved scan event to the desktop immediately.
   */
  async submitRemoteScan(
    deviceToken: string,
    dto: SubmitRemoteScanDto,
  ): Promise<{
    accepted: boolean;
    duplicate?: boolean;
    eventId: string;
    resolution: ScanResolutionResult;
  }> {
    const session = await this.resolvePairedSessionByDeviceToken(deviceToken);

    // Per-device rate limit: max 90 scans per minute
    const rl = await this.cache.checkRateLimit(`scanner-scan:${session.id}`, 90, 60);
    if (!rl.allowed) {
      throw new HttpException(
        'Scanning rate limit exceeded. Slow down briefly.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Replay & duplicate network-delivery protection via `clientEventId`
    const dedupKey = `scanner:evt:${session.id}:${dto.clientEventId}`;
    const alreadyProcessed = await this.cache.get<ScanResolutionResult>(dedupKey);
    if (alreadyProcessed) {
      return {
        accepted: true,
        duplicate: true,
        eventId: alreadyProcessed.eventId,
        resolution: alreadyProcessed,
      };
    }

    const resolution = await this.scanProcessor.processScan(
      session.storeId,
      {
        rawValue: dto.rawValue,
        source: 'PHONE_REMOTE',
        context: session.context,
        branchId: session.branchId || undefined,
        clientEventId: dto.clientEventId,
        sessionId: session.id,
      },
      {
        actorId: session.desktopUserId,
        actorName: `${session.deviceName || 'Phone'} (${session.desktopActorName})`,
        actorRole: 'REMOTE_SCANNER',
        branchId: session.branchId,
        terminalId: session.terminalId,
      },
      { deviceId: session.deviceId },
    );

    await this.cache.set(dedupKey, resolution, 300);

    const nowIso = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS, session.id, {
      lastHeartbeatAt: nowIso,
      scanCount: Number(session.scanCount || 0) + 1,
      updatedAt: nowIso,
    });

    await this.publishEvent(session.id, {
      type: 'scan',
      sessionId: session.id,
      timestamp: nowIso,
      payload: {
        eventId: resolution.eventId,
        clientEventId: resolution.clientEventId,
        rawValue: resolution.rawValue,
        normalizedValue: resolution.normalizedValue,
        detectedFormat: resolution.detectedFormat,
        found: resolution.found,
        status: resolution.status,
        entityType: resolution.entityType || null,
        entityId: resolution.entityId || null,
        label: resolution.label || null,
        warnings: resolution.warnings,
        error: resolution.error || null,
        posCartPreview: resolution.posCartPreview || null,
        order: resolution.order
          ? {
              id: resolution.order.id,
              orderNumber: resolution.order.orderNumber,
              status: resolution.order.status,
              totalAmount: resolution.order.totalAmount,
            }
          : null,
        deviceName: session.deviceName,
      },
    });

    return {
      accepted: true,
      eventId: resolution.eventId,
      resolution,
    };
  }

  async heartbeatDevice(deviceToken: string) {
    const session = await this.resolvePairedSessionByDeviceToken(deviceToken);
    const nowIso = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS, session.id, {
      lastHeartbeatAt: nowIso,
      updatedAt: nowIso,
    });
    return {
      sessionId: session.id,
      storeId: session.storeId,
      storeName: session.storeName,
      context: session.context,
      status: session.status,
      deviceName: session.deviceName,
      scanCount: session.scanCount,
      expiresAt: session.expiresAt,
      serverTime: nowIso,
    };
  }

  async disconnectDevice(deviceToken: string) {
    const session = await this.resolvePairedSessionByDeviceToken(deviceToken);
    const nowIso = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS, session.id, {
      status: 'DISCONNECTED',
      updatedAt: nowIso,
    });
    await this.writeAudit(session.storeId, {}, 'SCANNER_DEVICE_DISCONNECTED', session.id, {
      deviceId: session.deviceId,
      deviceName: session.deviceName,
    });
    await this.publishEvent(session.id, {
      type: 'session_disconnected',
      sessionId: session.id,
      timestamp: nowIso,
      payload: { deviceId: session.deviceId, deviceName: session.deviceName },
    });
    return { disconnected: true, sessionId: session.id };
  }

  async revokeSession(storeId: string, sessionId: string, actor: BarcodeActor) {
    const session = await this.firestore.getById<ScannerPairingSessionRecord>(
      FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS,
      sessionId,
    );
    if (!session || session.storeId !== storeId) {
      throw new NotFoundException('Scanner session not found.');
    }

    const nowIso = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS, session.id, {
      status: 'REVOKED',
      pairingTokenHash: null,
      pairingCode: null,
      deviceTokenHash: null,
      revokedAt: nowIso,
      revokedBy: actor.actorId,
      updatedAt: nowIso,
    });

    if (session.deviceTokenHash) {
      await this.cache.del(`scanner:devtok:${session.deviceTokenHash}`);
    }

    await this.writeAudit(storeId, actor, 'SCANNER_SESSION_REVOKED', session.id, {
      deviceId: session.deviceId,
      deviceName: session.deviceName,
    });

    await this.publishEvent(session.id, {
      type: 'session_revoked',
      sessionId: session.id,
      timestamp: nowIso,
      payload: { revokedBy: actor.actorName },
    });

    return { revoked: true, sessionId: session.id };
  }

  async acknowledgeScanEvent(
    storeId: string,
    sessionId: string,
    eventId: string,
    actor: BarcodeActor,
  ) {
    const event = await this.firestore.getById<ScanEventRecord>(
      FIRESTORE_COLLECTIONS.SCAN_EVENTS,
      eventId,
    );
    if (!event || event.storeId !== storeId || event.sessionId !== sessionId) {
      throw new NotFoundException('Scan event not found for this session.');
    }

    const nowIso = new Date().toISOString();
    await this.firestore.update(FIRESTORE_COLLECTIONS.SCAN_EVENTS, event.id, {
      acknowledged: true,
      acknowledgedAt: nowIso,
    });

    await this.publishEvent(sessionId, {
      type: 'scan_ack',
      sessionId,
      timestamp: nowIso,
      payload: { eventId: event.id, acknowledgedBy: actor.actorName },
    });

    return { acknowledged: true, eventId: event.id, acknowledgedAt: nowIso };
  }

  async getSessionStatus(storeId: string, sessionId: string) {
    const session = await this.firestore.getById<ScannerPairingSessionRecord>(
      FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS,
      sessionId,
    );
    if (!session || session.storeId !== storeId) {
      throw new NotFoundException('Scanner session not found.');
    }
    return this.sanitizeSession(session);
  }

  async listStoreSessions(storeId: string) {
    const sessions = await this.firestore.query<ScannerPairingSessionRecord>(
      FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS,
      {
        filters: [{ field: 'storeId', op: '==', value: storeId }],
        limit: 50,
      },
    );
    return sessions
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .map((s) => this.sanitizeSession(s));
  }

  async getSessionEvents(storeId: string, sessionId: string, sinceIso?: string) {
    const session = await this.firestore.getById<ScannerPairingSessionRecord>(
      FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS,
      sessionId,
    );
    if (!session || session.storeId !== storeId) {
      throw new NotFoundException('Scanner session not found.');
    }

    const events = await this.firestore.query<ScanEventRecord>(
      FIRESTORE_COLLECTIONS.SCAN_EVENTS,
      {
        filters: [
          { field: 'storeId', op: '==', value: storeId },
          { field: 'sessionId', op: '==', value: sessionId },
        ],
        limit: 100,
      },
    );

    return events
      .filter((e) => (!sinceIso ? true : String(e.createdAt || '') > sinceIso))
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  }

  /**
   * Returns a NestJS SSE Observable streaming real-time pairing & scan events for a desktop session.
   */
  async createSessionStream(
    storeId: string,
    sessionId: string,
  ): Promise<Observable<MessageEvent>> {
    const session = await this.firestore.getById<ScannerPairingSessionRecord>(
      FIRESTORE_COLLECTIONS.SCANNER_PAIRING_SESSIONS,
      sessionId,
    );
    if (!session || session.storeId !== storeId) {
      throw new ForbiddenException('Scanner session does not belong to this store.');
    }

    const subject = new Subject<ScannerStreamEvent>();
    const listener = (evt: ScannerStreamEvent) => subject.next(evt);
    this.localBus.on(sessionId, listener);

    const live$ = new Observable<MessageEvent>((subscriber) => {
      // Emit initial snapshot immediately
      subscriber.next({
        type: 'session_state',
        data: {
          type: 'session_state',
          sessionId,
          timestamp: new Date().toISOString(),
          payload: this.sanitizeSession(session),
        },
      });

      const sub = subject.subscribe({
        next: (evt) => subscriber.next({ type: evt.type, data: evt }),
        error: (err) => subscriber.error(err),
      });

      return () => {
        sub.unsubscribe();
        this.localBus.off(sessionId, listener);
      };
    });

    const keepalive$ = interval(20_000).pipe(
      map(
        (): MessageEvent => ({
          type: 'ping',
          data: { type: 'ping', sessionId, timestamp: new Date().toISOString() },
        }),
      ),
    );

    return merge(live$, keepalive$);
  }

  private sanitizeSession(s: ScannerPairingSessionRecord) {
    return {
      sessionId: s.id,
      storeId: s.storeId,
      storeName: s.storeName,
      branchId: s.branchId || null,
      terminalId: s.terminalId || null,
      desktopActorName: s.desktopActorName,
      context: s.context,
      status: s.status,
      deviceId: s.deviceId || null,
      deviceName: s.deviceName || null,
      pairedAt: s.pairedAt || null,
      lastHeartbeatAt: s.lastHeartbeatAt || null,
      pairingExpiresAt: s.pairingExpiresAt,
      expiresAt: s.expiresAt,
      revokedAt: s.revokedAt || null,
      scanCount: s.scanCount || 0,
      createdAt: s.createdAt,
    };
  }
}
