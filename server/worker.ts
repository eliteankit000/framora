/**
 * FRAMORA — Dedicated Background Worker Entrypoint
 *
 * Runs independently from the API server process (`server/index.ts`).
 * Responsible for:
 * - Validating worker-specific configuration and production security guards
 * - Initializing database connectivity and AI planning provider
 * - Running transactional outbox dispatcher -> BullMQ -> claimRenderJobById worker pipeline
 * - Graceful shutdown on SIGINT / SIGTERM
 */

import { uid, closeDatabase } from './db.ts';
import {
  startWorker,
  stopWorker,
  startCreditRecoveryLoop,
  processBullMqRenderJob,
} from './lib/jobs.ts';
import { validateDatabasePasswordStrength } from './lib/startup-check.ts';
import { initDefaultProvider } from './lib/scene-planner/ai-provider.ts';
import { BullMqRenderQueue } from './lib/render-queue.ts';
import { dispatchRenderOutboxBatch } from './lib/render-outbox.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED } from './lib/render-capability.ts';
import { scrubSecrets } from './lib/security/log-scrubber.ts';

const nodeEnv = process.env.NODE_ENV;
const isProd = nodeEnv === 'production';

async function startWorkerProcess(): Promise<void> {
  // Preserve production release hold until security and infrastructure gates pass.
  if (isProd) {
    throw new Error('Production worker startup is blocked pending security remediation and configuration.');
  }

  if (nodeEnv !== 'development' && nodeEnv !== 'test') {
    throw new Error('NODE_ENV must be explicitly set to development, test, or production.');
  }

  validateDatabasePasswordStrength(process.env.DATABASE_URL_WORKER || process.env.DATABASE_URL, nodeEnv);

  const aiProvider = initDefaultProvider();
  console.log(`[worker] AI planning provider initialized: ${aiProvider.providerId}`);

  const workerId = `worker_${process.pid}_${uid('wrk').slice(0, 8)}`;
  let bullWorkerHandle: { close(): Promise<void> } | null = null;
  let bullQueue: BullMqRenderQueue | null = null;
  let outboxTimer: ReturnType<typeof setInterval> | null = null;

  if (process.env.REDIS_URL) {
    bullQueue = await BullMqRenderQueue.connect(process.env);
    bullWorkerHandle = await bullQueue.startWorker(async (message) => {
      if (!CLOUD_RENDER_WORKER_CONFIGURED && process.env.FRAMORA_ALLOW_TEST_BULLMQ !== '1') {
        console.log(`[worker] Cloud render disabled; skipping BullMQ job ${message.renderJobId}`);
        return;
      }
      const outcome = await processBullMqRenderJob(message.renderJobId, { workerId });
      console.log(
        `[worker] BullMQ render job processed: job=${message.renderJobId} claimed=${outcome.claimed} status=${outcome.finalStatus ?? 'n/a'}`,
      );
    });

    outboxTimer = setInterval(() => {
      if (!bullQueue) return;
      void dispatchRenderOutboxBatch({
        queue: bullQueue,
        dispatcherId: workerId,
        batchSize: 10,
      }).catch((err: any) => {
        console.warn('[worker] Outbox dispatch error:', scrubSecrets(err?.message ?? String(err)));
      });
    }, 2000);
    if (typeof outboxTimer.unref === 'function') outboxTimer.unref();

    console.log('[worker] BullMQ render queue consumer and outbox dispatcher connected');
  } else {
    console.log('[worker] REDIS_URL not configured; BullMQ consumer and outbox dispatcher inactive');
  }

  const stopRecovery = startCreditRecoveryLoop(60_000);
  startWorker();
  console.log(
    `[worker] Worker process ready (${nodeEnv}, cloudRenderConfigured=${CLOUD_RENDER_WORKER_CONFIGURED})`,
  );

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[worker] Received ${signal}, shutting down gracefully...`);
    stopRecovery();
    stopWorker();
    if (outboxTimer) {
      clearInterval(outboxTimer);
      outboxTimer = null;
    }
    try {
      if (bullWorkerHandle) await bullWorkerHandle.close();
      if (bullQueue) await bullQueue.close();
    } catch (err: any) {
      console.error('[worker] Error closing queue:', scrubSecrets(err?.message ?? String(err)));
    }
    try {
      await closeDatabase();
    } catch (err: any) {
      console.error('[worker] Error closing database:', scrubSecrets(err?.message ?? String(err)));
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

if (process.env.NODE_ENV !== 'test' || process.env.FRAMORA_RUN_WORKER === '1') {
  void startWorkerProcess().catch((err: any) => {
    console.error('[worker] startup failed:', scrubSecrets(err?.message ?? String(err)));
    process.exitCode = 1;
  });
}

export { startWorkerProcess };
