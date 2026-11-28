import type { Request, Response, NextFunction } from 'express';
import { buildRenderRedisConnectionOptions } from './render-queue.ts';

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  remaining: number;
}

export interface RateLimiterBackend {
  readonly mode: 'redis' | 'in_memory';
  check(key: string, max: number, windowMs: number): Promise<RateLimitResult>;
  close(): Promise<void>;
}

export class InMemoryRateLimiter implements RateLimiterBackend {
  readonly mode = 'in_memory' as const;
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();
  private readonly cleanupTimer: NodeJS.Timeout;

  constructor() {
    this.cleanupTimer = setInterval(() => {
      const t = Date.now();
      for (const [k, v] of this.buckets) {
        if (v.resetAt < t) this.buckets.delete(k);
      }
    }, 60_000);
    this.cleanupTimer.unref();
  }

  async check(key: string, max: number, windowMs: number): Promise<RateLimitResult> {
    const nowMs = Date.now();
    const b = this.buckets.get(key);
    if (!b || b.resetAt < nowMs) {
      this.buckets.set(key, { count: 1, resetAt: nowMs + windowMs });
      return { allowed: true, count: 1, remaining: Math.max(0, max - 1) };
    }
    b.count += 1;
    return { allowed: b.count <= max, count: b.count, remaining: Math.max(0, max - b.count) };
  }

  async close(): Promise<void> {
    clearInterval(this.cleanupTimer);
    this.buckets.clear();
  }
}

export class RedisRateLimiter implements RateLimiterBackend {
  readonly mode = 'redis' as const;
  private readonly redisUrl: string;
  private readonly nodeEnv: string | undefined;
  private redisPromise: Promise<any> | null = null;

  constructor(redisUrl: string, nodeEnv = process.env.NODE_ENV) {
    // Validate URL & TLS/ACL policy eagerly at startup
    buildRenderRedisConnectionOptions(redisUrl, 'producer', nodeEnv);
    this.redisUrl = redisUrl;
    this.nodeEnv = nodeEnv;
  }

  private async getClient(): Promise<any> {
    if (!this.redisPromise) {
      this.redisPromise = (async () => {
        const bullmq: any = await import('bullmq');
        const opts = buildRenderRedisConnectionOptions(this.redisUrl, 'producer', this.nodeEnv);
        const queue = new bullmq.Queue('framora-ratelimit-conn', { connection: opts, prefix: 'framora' });
        return await queue.client;
      })();
    }
    return this.redisPromise;
  }

  async check(key: string, max: number, windowMs: number): Promise<RateLimitResult> {
    const client = await this.getClient();
    const fullKey = `framora:rl:${key}`;
    const lua = `
      local c = redis.call('INCR', KEYS[1])
      if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
      return c
    `;
    const count = Number(await client.eval(lua, 1, fullKey, String(windowMs)));
    return { allowed: count <= max, count, remaining: Math.max(0, max - count) };
  }

  async close(): Promise<void> {
    if (this.redisPromise) {
      try {
        const client = await this.redisPromise;
        await client.quit?.();
      } catch {}
      this.redisPromise = null;
    }
  }
}

export function createApiRateLimiter(env: NodeJS.ProcessEnv = process.env): RateLimiterBackend {
  const isProd = env.NODE_ENV === 'production';
  const redisUrl = env.REDIS_URL?.trim();
  if (isProd && !redisUrl) {
    throw new Error('Production rate limiter requires REDIS_URL; in-memory fallback is prohibited.');
  }
  if (redisUrl) {
    return new RedisRateLimiter(redisUrl, env.NODE_ENV);
  }
  return new InMemoryRateLimiter();
}

export function rateLimitMiddleware(
  backend: RateLimiterBackend,
  name: string,
  max: number,
  windowMs: number,
  isProd = process.env.NODE_ENV === 'production',
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const key = `${name}:${req.user?.id ?? req.ip}`;
    try {
      const result = await backend.check(key, max, windowMs);
      if (!result.allowed) {
        return res.status(429).json({ error: 'Too many requests — slow down and try again shortly' });
      }
      return next();
    } catch {
      // Fail closed in production when Redis rate limiter is unreachable
      if (isProd) {
        return res.status(503).json({ error: 'Rate limiting service unavailable' });
      }
      return next();
    }
  };
}
