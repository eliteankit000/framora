import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { z } from 'zod';

export const RENDER_QUEUE_NAME = 'framora-render-v1';
export const RENDER_JOB_NAME = 'render';

/** Redis carries an opaque job reference only; job data and credentials stay out of the queue. */
export const renderQueueMessageSchema = z.object({
  contractVersion: z.literal(1),
  renderJobId: z.string().regex(/^[A-Za-z0-9_-]{6,128}$/),
}).strict();

export type RenderQueueMessage = z.infer<typeof renderQueueMessageSchema>;
export type RenderQueueRole = 'producer' | 'worker';
export type RenderQueueHandler = (message: RenderQueueMessage) => Promise<void>;

export interface RenderQueuePort {
  enqueue(message: RenderQueueMessage): Promise<{ queueJobId: string }>;
  health(): Promise<{ ready: boolean; waiting: number; active: number; failed: number }>;
  close(): Promise<void>;
}

export interface RenderWorkerPort {
  startWorker(handler: RenderQueueHandler, options?: { concurrency?: number }): Promise<{
    health(): { running: boolean };
    close(): Promise<void>;
  }>;
}

export function parseRenderQueueMessage(value: unknown): RenderQueueMessage {
  return renderQueueMessageSchema.parse(value);
}

/**
 * Parse an explicitly configured Redis URL into BullMQ/ioredis options.
 * Do not rely on BullMQ's localhost default, and never surface the URL in errors.
 */
export function buildRenderRedisConnectionOptions(
  redisUrl: string,
  role: RenderQueueRole,
  nodeEnvironment = process.env.NODE_ENV,
): ConnectionOptions {
  let url: URL;
  try {
    url = new URL(redisUrl);
  } catch {
    throw new Error('Render queue Redis configuration is invalid.');
  }
  if (!['redis:', 'rediss:'].includes(url.protocol) || !url.hostname || url.search || url.hash) {
    throw new Error('Render queue Redis configuration is invalid.');
  }
  if (nodeEnvironment === 'production' && (url.protocol !== 'rediss:' || !url.username || !url.password)) {
    throw new Error('Production render queue requires TLS and ACL credentials.');
  }
  const dbPath = url.pathname.replace(/^\//, '');
  if (dbPath && !/^\d{1,2}$/.test(dbPath)) throw new Error('Render queue Redis database is invalid.');
  const database = dbPath ? Number(dbPath) : 0;
  if (database > 15) throw new Error('Render queue Redis database is invalid.');

  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : url.protocol === 'rediss:' ? 6380 : 6379,
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    db: database,
    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
    // Producer requests should fail promptly; BullMQ workers must remain connected.
    maxRetriesPerRequest: role === 'worker' ? null : 1,
  };
}

const DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 5_000 },
  removeOnComplete: { age: 30 * 24 * 60 * 60, count: 10_000 },
  removeOnFail: { age: 30 * 24 * 60 * 60, count: 10_000 },
};

/** Host-neutral port implementation for the approved BullMQ + Redis queue direction. */
export class BullMqRenderQueue implements RenderQueuePort, RenderWorkerPort {
  private readonly queue: Queue<RenderQueueMessage, void, typeof RENDER_JOB_NAME>;
  private readonly redisUrl: string;
  private readonly nodeEnvironment: string | undefined;

  private constructor(redisUrl: string, nodeEnvironment: string | undefined) {
    this.redisUrl = redisUrl;
    this.nodeEnvironment = nodeEnvironment;
    this.queue = new Queue<RenderQueueMessage, void, typeof RENDER_JOB_NAME>(RENDER_QUEUE_NAME, {
      connection: buildRenderRedisConnectionOptions(redisUrl, 'producer', nodeEnvironment),
      prefix: 'framora',
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
  }

  static async connect(env: NodeJS.ProcessEnv = process.env): Promise<BullMqRenderQueue> {
    const redisUrl = env.REDIS_URL;
    if (!redisUrl) throw new Error('Render queue is unavailable: REDIS_URL is not configured.');
    const adapter = new BullMqRenderQueue(redisUrl, env.NODE_ENV);
    try {
      await adapter.queue.waitUntilReady();
      return adapter;
    } catch {
      await adapter.close();
      throw new Error('Render queue is unavailable: Redis connection failed.');
    }
  }

  async enqueue(value: RenderQueueMessage): Promise<{ queueJobId: string }> {
    const message = parseRenderQueueMessage(value);
    const job = await this.queue.add(RENDER_JOB_NAME, message, { jobId: message.renderJobId });
    return { queueJobId: job.id ?? message.renderJobId };
  }

  async health() {
    const counts = await this.queue.getJobCounts('waiting', 'active', 'failed');
    return {
      ready: true,
      waiting: counts.waiting ?? 0,
      active: counts.active ?? 0,
      failed: counts.failed ?? 0,
    };
  }

  async startWorker(handler: RenderQueueHandler, options: { concurrency?: number } = {}) {
    const concurrency = options.concurrency ?? 1;
    if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) {
      throw new Error('Render worker concurrency must be between 1 and 4.');
    }
    const worker = new Worker<RenderQueueMessage, void, typeof RENDER_JOB_NAME>(
      RENDER_QUEUE_NAME,
      async (job) => {
        if (job.name !== RENDER_JOB_NAME) throw new Error('Unsupported render queue job type.');
        await handler(parseRenderQueueMessage(job.data));
      },
      {
        connection: buildRenderRedisConnectionOptions(this.redisUrl, 'worker', this.nodeEnvironment),
        prefix: 'framora',
        concurrency,
        lockDuration: 30_000,
        maxStalledCount: 1,
      },
    );
    try {
      await worker.waitUntilReady();
    } catch {
      await worker.close(true);
      throw new Error('Render worker is unavailable: Redis connection failed.');
    }
    return {
      health: () => ({ running: worker.isRunning() }),
      close: () => worker.close(),
    };
  }

  async close() {
    await this.queue.close();
  }
}
