/**
 * FRAMORA — Dedicated Background Worker Entrypoint
 *
 * Runs independently from the API server process (`server/index.ts`).
 * Responsible for:
 * - Validating worker-specific configuration and production security guards
 * - Initializing database connectivity and AI planning provider
 * - Starting durable job polling (`startWorker`) and optional BullMQ consumer
 * - Graceful shutdown on SIGINT / SIGTERM
 */

import { closeDatabase } from './db.ts';
import { startWorker, stopWorker, startCreditRecoveryLoop } from './lib/jobs.ts';
import { validateDatabasePasswordStrength } from './lib/startup-check.ts';
import { initDefaultProvider } from './lib/scene-planner/ai-provider.ts';
import { BullMqRenderQueue } from './lib/render-queue.ts';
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

  // Validate worker database credentials outside local development.
  validateDatabasePasswordStrength(process.env.DATABASE_URL_WORKER || process.env.DATABASE_URL, nodeEnv);

  // Initialize AI planning provider in worker process only (respects default-deny).
  const aiProvider = initDefaultProvider();
  console.log(`[worker] AI planning provider initialized: ${aiProvider.providerId}`);

  // Connect BullMQ render queue consumer if REDIS_URL is explicitly configured.
  let bullWorkerHandle: { close(): Promise<void> } | null = null;
  let bullQueue: BullMqRenderQueue | null = null;

  if (process.env.REDIS_URL) {
    bullQueue = await BullMqRenderQueue.connect(process.env);
    bullWorkerHandle = await bullQueue.startWorker(async (message) => {
      console.log(`[worker] Received BullMQ render job reference: ${message.renderJobId}`);
    });
    console.log('[worker] BullMQ render queue consumer connected');
  } else {
    console.log('[worker] REDIS_URL not configured; BullMQ consumer inactive');
  }

  // Start durable credit reservation recovery loop (runs even when cloud render worker is disabled).
  const stopRecovery = startCreditRecoveryLoop(60_000);

  // Start existing durable DB worker loop (handles media_probe_jobs & render_jobs when configured).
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
