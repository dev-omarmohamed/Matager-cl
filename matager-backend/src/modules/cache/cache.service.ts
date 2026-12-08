import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private client: Redis | null = null;
  private isConnected = false;
  private readonly fallback = new Map<string, MemoryEntry>();

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const enabled = this.config.get<string>('REDIS_ENABLED', 'true') === 'true';
    const redisUrl = this.config.get<string>('REDIS_URL');
    if (!enabled || !redisUrl || process.env.NODE_ENV === 'test') {
      this.logger.warn('Redis disabled or test mode active — using bounded in-memory fallback');
      return;
    }

    try {
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
        lazyConnect: true,
        retryStrategy: (times) => (times > 3 ? null : Math.min(times * 250, 1500)),
      });

      this.client.on('ready', () => {
        this.isConnected = true;
        this.logger.log('Connected to Redis cache');
      });

      this.client.on('error', (err) => {
        if (this.isConnected) {
          this.logger.warn(`Redis connection lost (${err.message}); degrading gracefully`);
        }
        this.isConnected = false;
      });

      await this.client.connect().catch(() => {
        this.logger.warn('Redis unavailable at startup; degrading gracefully to memory fallback');
        this.isConnected = false;
      });
    } catch {
      this.isConnected = false;
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit().catch(() => null);
    }
  }

  getStatus(): 'connected' | 'degraded' {
    return this.isConnected ? 'connected' : 'degraded';
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.client && this.isConnected) {
      try {
        const raw = await this.client.get(key);
        return raw ? (JSON.parse(raw) as T) : null;
      } catch {
        // Fallback below
      }
    }
    const entry = this.fallback.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.fallback.delete(key);
      return null;
    }
    return JSON.parse(entry.value) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
    const serialized = JSON.stringify(value);
    if (this.client && this.isConnected) {
      try {
        await this.client.set(key, serialized, 'EX', ttlSeconds);
        return;
      } catch {
        // Fallback below
      }
    }
    if (this.fallback.size > 1000) {
      const oldestKey = this.fallback.keys().next().value;
      if (oldestKey) this.fallback.delete(oldestKey);
    }
    this.fallback.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async del(key: string): Promise<void> {
    if (this.client && this.isConnected) {
      try {
        await this.client.del(key);
      } catch {
        // Ignore
      }
    }
    this.fallback.delete(key);
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (this.client && this.isConnected) {
      try {
        let cursor = '0';
        const pattern = `${prefix}*`;
        do {
          const [nextCursor, keys] = await this.client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
          cursor = nextCursor;
          if (keys.length > 0) {
            await this.client.del(...keys);
          }
        } while (cursor !== '0');
      } catch {
        // Ignore
      }
    }
    for (const k of Array.from(this.fallback.keys())) {
      if (k.startsWith(prefix)) this.fallback.delete(k);
    }
  }

  /**
   * Sliding-window counter for distributed rate limiting (e.g., lead forms, auth).
   */
  async checkRateLimit(
    bucketKey: string,
    limit: number,
    windowSeconds: number,
  ): Promise<{ allowed: boolean; remaining: number }> {
    const key = `rl:${bucketKey}`;
    if (this.client && this.isConnected) {
      try {
        const count = await this.client.incr(key);
        if (count === 1) {
          await this.client.expire(key, windowSeconds);
        }
        return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
      } catch {
        // Fall through to memory fallback
      }
    }

    const now = Date.now();
    const existing = this.fallback.get(key);
    if (!existing || now > existing.expiresAt) {
      this.fallback.set(key, { value: '1', expiresAt: now + windowSeconds * 1000 });
      return { allowed: true, remaining: Math.max(0, limit - 1) };
    }
    const nextCount = Number(existing.value) + 1;
    existing.value = String(nextCount);
    return { allowed: nextCount <= limit, remaining: Math.max(0, limit - nextCount) };
  }
}
