import type { TxClient } from './pg-pool.ts';
import { logAuditTx, uid, withTransaction } from '../db.ts';
import { sha256Canonical } from './canonical-hash.ts';
import { releaseReservationTx } from './credits.ts';
import { detectR1SchemaCapabilities } from './r1-db-contract.ts';
import { renderQueueMessageSchema, type RenderQueueMessage, type RenderQueuePort } from './render-queue.ts';
import { scrubSecrets } from './security/log-scrubber.ts';

export interface OutboxEnqueueParams {
  jobId: string;
  userId: string;
  topic?: 'render.dispatch';
  maxAttempts?: number;
}

export interface ClaimedOutboxItem {
  id: string;
  job_id: string;
  user_id: string;
  topic: string;
  payload_json: RenderQueueMessage | string;
  payload_hash: string;
  status: string;
  attempts: number;
  max_attempts: number;
}

export async function enqueueRenderOutboxTx(tx: TxClient, params: OutboxEnqueueParams): Promise<{ outboxId: string; persistedInTable: boolean }> {
  const topic = params.topic ?? 'render.dispatch';
  const payload = renderQueueMessageSchema.parse({ contractVersion: 1, renderJobId: params.jobId });
  const payloadHash = sha256Canonical(payload);
  const outboxId = uid('obx');
  const caps = await detectR1SchemaCapabilities(tx);

  if (!caps.hasRenderOutboxTable) {
    // Pre-Migration-018 compatibility: record pending dispatch intent in render_events until 018 lands.
    await tx.run(
      `INSERT INTO render_events (id, job_id, type, message, metadata, created_at)
       VALUES (?, ?, 'info', 'Render job queued for BullMQ dispatch (pre-018 outbox mode)', ?, NOW())`,
      [uid('evt'), params.jobId, JSON.stringify({ outboxId, topic, payloadHash, persistedInTable: false })],
    );
    return { outboxId, persistedInTable: false };
  }

  await tx.run(
    `INSERT INTO render_outbox (id, job_id, user_id, topic, payload_json, payload_hash, status, attempts, max_attempts, next_attempt_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, NOW())
     ON CONFLICT (job_id, topic) DO NOTHING`,
    [outboxId, params.jobId, params.userId, topic, JSON.stringify(payload), payloadHash, params.maxAttempts ?? 5],
  );
  return { outboxId, persistedInTable: true };
}

export async function reconcileDeadLetterOutboxTx(
  tx: TxClient,
  outboxId: string,
  errorReason: string,
): Promise<{ reconciled: boolean; jobId: string; userId: string }> {
  const caps = await detectR1SchemaCapabilities(tx);
  const safeReason = scrubSecrets(errorReason).slice(0, 800);

  if (caps.hasReconcileOutboxRpc) {
    const rpc = await tx.get<{ reconciled?: boolean; job_id: string; user_id: string }>(
      `SELECT * FROM reconcile_dead_letter_outbox(?, ?)`,
      [outboxId, safeReason],
    );
    if (rpc) {
      return { reconciled: Boolean(rpc.reconciled ?? true), jobId: rpc.job_id, userId: rpc.user_id };
    }
  }

  const obx = await tx.get<Record<string, any>>(
    `SELECT * FROM render_outbox WHERE id = ? FOR UPDATE`,
    [outboxId],
  );
  if (!obx) {
    return { reconciled: false, jobId: '', userId: '' };
  }
  if (obx.status === 'dead_letter') {
    return { reconciled: false, jobId: obx.job_id, userId: obx.user_id };
  }

  const job = await tx.get<Record<string, any>>(
    `SELECT * FROM render_jobs WHERE id = ? AND user_id = ? FOR UPDATE`,
    [obx.job_id, obx.user_id],
  );

  await tx.run(
    `UPDATE render_outbox
     SET status = 'dead_letter', dead_lettered_at = NOW(), last_error = ?, lease_owner = NULL, lease_expires_at = NULL, updated_at = NOW()
     WHERE id = ?`,
    [safeReason, outboxId],
  );

  if (job) {
    if (!['completed', 'failed', 'cancelled', 'storyboard_ready'].includes(job.status)) {
      await tx.run(
        `UPDATE render_jobs
         SET status = 'failed',
             dead_lettered_at = NOW(),
             finished_at = COALESCE(finished_at, NOW()),
             error_user = 'Render dispatch failed permanently and was safely cancelled. Any reserved credits were released.',
             error_admin = ?,
             updated_at = NOW()
         WHERE id = ?`,
        [safeReason, job.id],
      );
    }

    if (job.credit_reservation_id) {
      const resRow = await tx.get<{ status: string }>(
        `SELECT status FROM credit_reservations WHERE id = ? AND user_id = ? FOR UPDATE`,
        [job.credit_reservation_id, obx.user_id],
      );
      if (resRow?.status === 'reserved') {
        await releaseReservationTx(tx, {
          reservationId: job.credit_reservation_id,
          userId: obx.user_id,
          idempotencyKey: `obx-dlq:${outboxId}`,
        });
      }
    }

    await tx.run(
      `INSERT INTO render_events (id, job_id, type, message, metadata, created_at)
       VALUES (?, ?, 'error', 'Outbox dead-letter reconciliation completed', ?, NOW())`,
      [uid('evt'), job.id, JSON.stringify({ outboxId, reason: safeReason })],
    );

    await logAuditTx(tx, obx.user_id, null, 'render.outbox_dead_letter', 'render_job', job.id, {
      outboxId,
      reason: safeReason,
    });
  }

  return { reconciled: true, jobId: obx.job_id, userId: obx.user_id };
}

export async function dispatchRenderOutboxBatch(params: {
  queue: RenderQueuePort;
  dispatcherId: string;
  batchSize?: number;
}): Promise<{ claimed: number; acked: number; failed: number; deadLettered: number }> {
  const limit = Math.max(1, Math.min(50, params.batchSize ?? 10));

  const claimed = await withTransaction(
    {
      tenantId: null,
      userId: null,
      roleContext: 'admin',
      purpose: 'outbox_claim_batch',
    },
    async (tx) => {
      const caps = await detectR1SchemaCapabilities(tx);
      if (!caps.hasRenderOutboxTable) {
        return [] as ClaimedOutboxItem[];
      }

      const candidates = await tx.all<ClaimedOutboxItem>(
        `SELECT id, job_id, user_id, topic, payload_json, payload_hash, status, attempts, max_attempts
         FROM render_outbox
         WHERE (
           (status IN ('pending', 'failed') AND next_attempt_at <= NOW())
           OR (status = 'dispatched' AND lease_expires_at IS NOT NULL AND lease_expires_at < NOW())
         )
         ORDER BY created_at ASC
         FOR UPDATE SKIP LOCKED
         LIMIT ?`,
        [limit],
      );

      const out: ClaimedOutboxItem[] = [];
      for (const row of candidates) {
        await tx.run(
          `UPDATE render_outbox
           SET status = 'dispatched',
               lease_owner = ?,
               lease_expires_at = NOW() + INTERVAL '30 seconds',
               attempts = attempts + 1,
               updated_at = NOW()
           WHERE id = ?`,
          [params.dispatcherId, row.id],
        );
        out.push({ ...row, attempts: Number(row.attempts) + 1 });
      }
      return out;
    },
  );

  let acked = 0;
  let failed = 0;
  let deadLettered = 0;

  for (const item of claimed) {
    const rawPayload = typeof item.payload_json === 'string' ? JSON.parse(item.payload_json) : item.payload_json;
    const message = renderQueueMessageSchema.parse(rawPayload);
    try {
      await params.queue.enqueue(message);
      await withTransaction(
        {
          tenantId: item.user_id,
          userId: item.user_id,
          roleContext: 'admin',
          purpose: 'outbox_ack',
        },
        async (tx) => {
          await tx.run(
            `UPDATE render_outbox
             SET status = 'acked', acked_at = NOW(), lease_owner = NULL, lease_expires_at = NULL, last_error = NULL, updated_at = NOW()
             WHERE id = ?`,
            [item.id],
          );
        },
      );
      acked++;
    } catch (err: any) {
      const errMsg = scrubSecrets(err?.message ?? 'BullMQ dispatch failure');
      if (item.attempts >= item.max_attempts) {
        await withTransaction(
          {
            tenantId: item.user_id,
            userId: item.user_id,
            roleContext: 'admin',
            purpose: 'outbox_dead_letter',
          },
          (tx) => reconcileDeadLetterOutboxTx(tx, item.id, errMsg),
        );
        deadLettered++;
      } else {
        const delaySec = Math.min(300, Math.pow(2, item.attempts) + 1);
        await withTransaction(
          {
            tenantId: item.user_id,
            userId: item.user_id,
            roleContext: 'admin',
            purpose: 'outbox_retry_schedule',
          },
          async (tx) => {
            await tx.run(
              `UPDATE render_outbox
               SET status = 'failed',
                   next_attempt_at = NOW() + (? || ' seconds')::interval,
                   lease_owner = NULL,
                   lease_expires_at = NULL,
                   last_error = ?,
                   updated_at = NOW()
               WHERE id = ?`,
              [String(delaySec), errMsg.slice(0, 800), item.id],
            );
          },
        );
        failed++;
      }
    }
  }

  return { claimed: claimed.length, acked, failed, deadLettered };
}
