import { Router, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { logAuditTx, now, STORAGE_DIR, uid, withTransaction } from '../db.ts';
import type { TxClient } from '../lib/pg-pool.ts';
import { requireAuth, requireVerifiedEmail } from '../lib/auth.ts';
import { ENGINE } from '../lib/engine.ts';
import { addEventTx, enqueueJobTx } from '../lib/jobs.ts';
import { resolveContainedStoragePath } from '../lib/media-probe-worker.ts';
import {
  assertCloudRenderEnabled,
  CLOUD_RENDER_WORKER_CONFIGURED,
  RENDERING_UNAVAILABLE_MESSAGE,
} from '../lib/render-capability.ts';
import {
  createPlanRevisionTx,
  approvePlanRevisionTx,
  authorizeRenderFromApprovedPlanTx,
  authorizeStoryboardRevisionTx,
  PlanAuthorizationError,
} from '../lib/production-plans.ts';
import {
  getRequiredRenderCredits,
  reserveCreditsTx,
  releaseReservationTx,
  InsufficientCreditsError,
  CreditConflictError,
} from '../lib/credits.ts';
import { assertStyleCanRenderTx } from '../lib/sandbox/sandbox-runner.ts';
import { BUILTIN_STYLE_PRESET_IDS, hasIsolatedStyleVerificationTx } from '../lib/style-verification.ts';
import { getStorageProvider } from '../lib/storage/index.ts';
import { dispatchRenderOutboxBatch } from '../lib/render-outbox.ts';
import { BullMqRenderQueue, type RenderQueuePort } from '../lib/render-queue.ts';
import { sha256Canonical } from '../lib/canonical-hash.ts';
import { detectR1SchemaCapabilities, type RendererContractV2 } from '../lib/r1-db-contract.ts';
import { scrubSecrets } from '../lib/security/log-scrubber.ts';

export interface RenderRouterDeps {
  assertRendersEnabled?: () => void;
  getRenderQueue?: () => Promise<RenderQueuePort | null>;
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getRequestId(req: Request): string {
  const hdr = req.headers['x-request-id'];
  return (Array.isArray(hdr) ? hdr[0] : hdr) || (req as any).requestId || 'unknown';
}

function renderError(req: Request, res: Response, status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return res.status(status).json({
    error: message,
    code,
    requestId: getRequestId(req),
    ...extra,
  });
}

function extractIdempotencyKey(req: Request, bodyKey?: string): string | null {
  const hdr = req.headers['idempotency-key'];
  const headerKey = Array.isArray(hdr) ? hdr[0] : hdr;
  const key = (typeof headerKey === 'string' ? headerKey.trim() : '') || (typeof bodyKey === 'string' ? bodyKey.trim() : '');
  return key.length >= 4 && key.length <= 128 ? key : null;
}

async function lockUserProjectTx(tx: TxClient, userId: string, projectId: string): Promise<void> {
  // Deterministic transaction-scoped advisory lock prevents concurrent race conditions per (user, project)
  await tx.get(`SELECT pg_advisory_xact_lock(hashtext(?), hashtext(?))`, [userId, projectId]);
}

async function assertStyleEligibleTx(tx: TxClient, styleId: string): Promise<{ style: Record<string, any> | null }> {
  if (BUILTIN_STYLE_PRESET_IDS.has(styleId)) {
    return { style: null };
  }
  const style = await tx.get<Record<string, any>>(
    `SELECT * FROM animation_styles WHERE id = ? AND deleted_at IS NULL`,
    [styleId],
  );
  if (!style) {
    throw new PlanAuthorizationError('Selected style was not found', 404, 'STYLE_NOT_FOUND');
  }
  const usesAdapterContract = Boolean(
    style.current_adapter_id ||
      style.current_adapter_hash ||
      style.skill_package_id ||
      style.skill_id ||
      style.verified_adapter_hash,
  );
  if (usesAdapterContract) {
    if (style.status !== 'PUBLISHED') {
      throw new PlanAuthorizationError('Select a published animation style', 409, 'STYLE_NOT_PUBLISHED');
    }
    const check = await assertStyleCanRenderTx(tx, style.id, String(style.current_adapter_hash ?? ''));
    if (!check.ok) {
      throw new PlanAuthorizationError(check.reason ?? 'Style failed verification checks', 409, 'STYLE_UNVERIFIED');
    }
  } else {
    const stylePublished =
      style.status === 'published' ||
      (style.status === 'PUBLISHED' && (style.published === true || style.published === 1));
    if (!stylePublished) {
      throw new PlanAuthorizationError('Select a published animation style', 409, 'STYLE_NOT_PUBLISHED');
    }
    const isolated = await hasIsolatedStyleVerificationTx(tx, style.id);
    if (!isolated) {
      throw new PlanAuthorizationError('Selected style lacks verified isolated sandbox evidence', 409, 'STYLE_UNVERIFIED');
    }
  }

  return { style };
}

async function assertCleanVoiceoverTx(tx: TxClient, userId: string, voiceoverAssetId: string | null): Promise<Record<string, any> | null> {
  if (!voiceoverAssetId) return null;
  const ast = await tx.get<Record<string, any>>(
    `SELECT * FROM project_assets WHERE id = ? AND user_id = ?`,
    [voiceoverAssetId, userId],
  );
  if (!ast) {
    throw new PlanAuthorizationError('Voiceover asset not found or unauthorized', 404, 'ASSET_NOT_FOUND');
  }
  if (ast.status === 'quarantine' || ast.status === 'rejected' || ast.scan_status !== 'clean') {
    throw new PlanAuthorizationError(
      'Voiceover asset must complete clean malware scanning before use',
      409,
      'ASSET_NOT_CLEAN',
    );
  }
  return ast;
}

async function checkActiveJobForProjectTx(
  tx: TxClient,
  userId: string,
  projectId: string,
  jobType: 'storyboard' | 'render',
): Promise<Record<string, any> | undefined> {
  const caps = await detectR1SchemaCapabilities(tx);
  const activeStatuses = `'queued','validating','preparing','aligning','planning','storyboarding','rendering','mixing','mastering','quality_checking','uploading'`;
  if (caps.hasRenderJobsR1Columns) {
    return tx.get<Record<string, any>>(
      `SELECT id, status, job_type FROM render_jobs
       WHERE user_id = ? AND project_id = ? AND job_type = ? AND status IN (${activeStatuses})
       LIMIT 1`,
      [userId, projectId, jobType],
    );
  }
  return tx.get<Record<string, any>>(
    `SELECT j.id, j.status
     FROM render_jobs j
     WHERE j.user_id = ? AND j.project_id = ? AND j.status IN (${activeStatuses})
       AND COALESCE(
         (SELECT (e.metadata::jsonb)->>'jobType' FROM render_events e WHERE e.job_id = j.id AND e.type = 'job_meta' ORDER BY e.created_at DESC LIMIT 1),
         'render'
       ) = ?
     LIMIT 1`,
    [userId, projectId, jobType],
  );
}

async function tryDispatchOutboxAfterCommit(getQueue?: () => Promise<RenderQueuePort | null>): Promise<boolean> {
  try {
    let queue: RenderQueuePort | null = null;
    if (getQueue) {
      queue = await getQueue();
    } else if (process.env.REDIS_URL) {
      queue = await BullMqRenderQueue.connect(process.env);
    }
    if (!queue) return false;
    const res = await dispatchRenderOutboxBatch({
      queue,
      dispatcherId: `api_${process.pid}`,
      batchSize: 5,
    });
    return res.acked > 0;
  } catch (err: any) {
    console.warn('[render-api] BullMQ dispatch deferred to outbox recovery:', scrubSecrets(err?.message ?? String(err)));
    return false;
  }
}

export function createRenderRouter(deps: RenderRouterDeps = {}): Router {
  const assertEnabled = deps.assertRendersEnabled ?? (() => assertCloudRenderEnabled(CLOUD_RENDER_WORKER_CONFIGURED));
  const router = Router();
  router.use(requireAuth);

  router.get('/projects/:projectId/video', async (req, res) => {
    const userId = req.user!.id;
    const projectId = String(req.params.projectId);
    const data = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'get_project_video_state' },
      async (tx) => {
        const project = await tx.get<Record<string, any>>(
          `SELECT * FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
          [projectId, userId],
        );
        if (!project) return null;
        const video = await tx.get<Record<string, any>>(
          `SELECT * FROM video_projects WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1`,
          [project.id, userId],
        );
        const plan = await tx.get<Record<string, any>>(
          `SELECT * FROM production_plans WHERE project_id = ? AND owner_user_id = ?`,
          [project.id, userId],
        );
        const revision = plan?.current_revision_id
          ? await tx.get<Record<string, any>>(`SELECT * FROM plan_revisions WHERE id = ? AND owner_user_id = ?`, [plan.current_revision_id, userId])
          : null;
        const approval = revision
          ? await tx.get<Record<string, any>>(
              `SELECT * FROM plan_approvals WHERE plan_revision_id = ? AND owner_user_id = ? AND approval_status = 'approved' ORDER BY approved_at DESC LIMIT 1`,
              [revision.id, userId],
            )
          : null;
        return { project, video, plan, revision, approval };
      },
    );

    if (!data) return renderError(req, res, 404, 'PROJECT_NOT_FOUND', 'Project not found');
    if (!data.video) return res.json({ videoProject: null, plan: data.plan ?? null, revision: data.revision ?? null, approval: data.approval ?? null });
    return res.json({
      videoProject: {
        ...data.video,
        episode: safeJson(data.video.episode_json, null),
        timeline: safeJson(data.video.timeline_json, null),
        words: safeJson(data.video.words_json, null),
      },
      plan: data.plan ?? null,
      revision: data.revision ?? null,
      approval: data.approval ?? null,
    });
  });

  router.post('/projects/:projectId/video/prepare', requireVerifiedEmail, async (req, res) => {
    const userId = req.user!.id;
    const projectId = String(req.params.projectId);
    const parsed = z.object({
      scriptId: z.string().min(1),
      styleId: z.string().min(1),
      referenceProfileId: z.string().nullable().optional(),
      voiceoverAssetId: z.string().nullable().optional(),
      aspectRatio: z.enum(['9:16', '16:9', '1:1']).optional(),
      resolution: z.string().regex(/^\d+x\d+$/).optional(),
    }).strict().safeParse(req.body ?? {});
    if (!parsed.success) {
      return renderError(req, res, 400, 'VALIDATION_ERROR', 'Invalid video setup payload', { issues: parsed.error.issues });
    }

    try {
      const out = await withTransaction(
        { tenantId: userId, userId, roleContext: 'api', purpose: 'video_prepare' },
        async (tx) => {
          await lockUserProjectTx(tx, userId, projectId);
          const project = await tx.get<Record<string, any>>(
            `SELECT * FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
            [projectId, userId],
          );
          if (!project) throw new PlanAuthorizationError('Project not found', 404, 'PROJECT_NOT_FOUND');

          const script = await tx.get<Record<string, any>>(
            `SELECT * FROM scripts WHERE id = ? AND project_id = ? AND user_id = ?`,
            [parsed.data.scriptId, projectId, userId],
          );
          if (!script) throw new PlanAuthorizationError('Script not found for project', 404, 'SCRIPT_NOT_FOUND');

          await assertStyleEligibleTx(tx, parsed.data.styleId);
          await assertCleanVoiceoverTx(tx, userId, parsed.data.voiceoverAssetId ?? null);

          if (parsed.data.referenceProfileId) {
            const prof = await tx.get<{ id: string }>(
              `SELECT id FROM reference_profiles WHERE id = ? AND user_id = ?`,
              [parsed.data.referenceProfileId, userId],
            );
            if (!prof) throw new PlanAuthorizationError('Reference profile not found', 404, 'REFERENCE_PROFILE_NOT_FOUND');
          }

          const aspectRatio = parsed.data.aspectRatio ?? project.aspect_ratio ?? '9:16';
          const resolution = parsed.data.resolution ?? (aspectRatio === '16:9' ? '1280x720' : aspectRatio === '1:1' ? '1080x1080' : '720x1280');

          const existingVp = await tx.get<Record<string, any>>(
            `SELECT * FROM video_projects WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
            [projectId, userId],
          );

          let vpId: string;
          if (existingVp) {
            vpId = existingVp.id;
            await tx.run(
              `UPDATE video_projects
               SET script_id = ?, style_id = ?, reference_profile_id = ?, voiceover_asset_id = ?,
                   aspect_ratio = ?, resolution = ?, auto_approve = FALSE, status = 'prepared', updated_at = NOW()
               WHERE id = ? AND user_id = ?`,
              [
                parsed.data.scriptId,
                parsed.data.styleId,
                parsed.data.referenceProfileId ?? null,
                parsed.data.voiceoverAssetId ?? null,
                aspectRatio,
                resolution,
                vpId,
                userId,
              ],
            );
          } else {
            vpId = uid('vprj');
            await tx.run(
              `INSERT INTO video_projects (
                id, project_id, user_id, script_id, style_id, reference_profile_id,
                voiceover_asset_id, aspect_ratio, resolution, auto_approve, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, FALSE, 'prepared')`,
              [
                vpId,
                projectId,
                userId,
                parsed.data.scriptId,
                parsed.data.styleId,
                parsed.data.referenceProfileId ?? null,
                parsed.data.voiceoverAssetId ?? null,
                aspectRatio,
                resolution,
              ],
            );
          }

          const { plan, revision } = await createPlanRevisionTx(tx, {
            projectId,
            ownerUserId: userId,
            scriptId: parsed.data.scriptId,
            styleId: parsed.data.styleId,
            referenceProfileId: parsed.data.referenceProfileId ?? null,
            voiceoverAssetId: parsed.data.voiceoverAssetId ?? null,
            aspectRatio,
            resolution,
            revisionStage: 'setup_draft',
            planSchemaVersion: 2,
          });

          const videoProject = await tx.get<Record<string, any>>(`SELECT * FROM video_projects WHERE id = ?`, [vpId]);
          await logAuditTx(tx, userId, req.user!.email, 'video.prepare', 'plan_revision', revision.id, { projectId, revisionStage: 'setup_draft' });
          return { videoProject, plan, revision };
        },
      );
      return res.json(out);
    } catch (err: any) {
      if (err instanceof PlanAuthorizationError) {
        return renderError(req, res, err.status, err.code, err.message);
      }
      throw err;
    }
  });

  router.post('/projects/:projectId/video/storyboard', requireVerifiedEmail, async (req, res) => {
    try {
      assertEnabled();
    } catch (err: any) {
      return renderError(req, res, 503, 'CLOUD_RENDER_UNAVAILABLE', err.message || RENDERING_UNAVAILABLE_MESSAGE);
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.autoApprove === true || body.auto_approve === true) {
      return renderError(req, res, 409, 'AUTO_APPROVE_PROHIBITED', 'Automatic approval bypass is permanently disabled');
    }

    const parsed = z.object({
      planRevisionId: z.string().min(1),
      contentHash: z.string().min(16).optional(),
      planHash: z.string().min(16).optional(),
      idempotencyKey: z.string().min(4).max(128).optional(),
    }).strict().safeParse(body);
    if (!parsed.success) {
      return renderError(req, res, 400, 'VALIDATION_ERROR', 'planRevisionId and contentHash are required', { issues: parsed.error.issues });
    }
    const planHash = parsed.data.contentHash || parsed.data.planHash;
    if (!planHash) {
      return renderError(req, res, 400, 'PLAN_HASH_REQUIRED', 'contentHash is required');
    }

    const userId = req.user!.id;
    const projectId = String(req.params.projectId);
    const idempotencyKey = extractIdempotencyKey(req, parsed.data.idempotencyKey);
    const requestFingerprint = sha256Canonical({
      route: 'video.storyboard',
      userId,
      projectId,
      planRevisionId: parsed.data.planRevisionId,
      planHash,
    });

    try {
      const result = await withTransaction(
        { tenantId: userId, userId, roleContext: 'api', purpose: 'enqueue_storyboard_job' },
        async (tx) => {
          await lockUserProjectTx(tx, userId, projectId);

          if (idempotencyKey) {
            const existing = await tx.get<Record<string, any>>(
              `SELECT * FROM render_jobs WHERE user_id = ? AND idempotency_key = ?`,
              [userId, idempotencyKey],
            );
            if (existing) {
              let existingFp: string | null = existing.request_fingerprint ?? null;
              if (!existingFp) {
                const metaEvt = await tx.get<{ metadata: unknown }>(
                  `SELECT metadata FROM render_events WHERE job_id = ? AND type = 'job_meta' ORDER BY created_at DESC LIMIT 1`,
                  [existing.id],
                );
                existingFp = safeJson<Record<string, any>>(metaEvt?.metadata, {}).requestFingerprint ?? null;
              }
              if (existingFp !== requestFingerprint) {
                throw new PlanAuthorizationError('Idempotency key reused with a different storyboard payload', 409, 'IDEMPOTENCY_CONFLICT');
              }
              return { deduplicated: true, job: existing };
            }
          }

          const active = await checkActiveJobForProjectTx(tx, userId, projectId, 'storyboard');
          if (active) {
            throw new PlanAuthorizationError(`An active storyboard job (${active.id}) is already in progress`, 409, 'ACTIVE_JOB_EXISTS');
          }

          const video = await tx.get<Record<string, any>>(
            `SELECT * FROM video_projects WHERE project_id = ? AND user_id = ? FOR UPDATE`,
            [projectId, userId],
          );
          if (!video) throw new PlanAuthorizationError('Prepare video project before generating storyboard', 409, 'VIDEO_PROJECT_NOT_PREPARED');

          const authSb = await authorizeStoryboardRevisionTx(tx, {
            projectId,
            userId,
            planRevisionId: parsed.data.planRevisionId,
            planHash,
          });
          await assertStyleEligibleTx(tx, String(authSb.revision.style_id ?? video.style_id ?? ''));
          await assertCleanVoiceoverTx(tx, userId, authSb.revision.voiceover_asset_id ?? video.voiceover_asset_id ?? null);

          const requiredCredits = getRequiredRenderCredits({
            aspectRatio: video.aspect_ratio,
            resolution: video.resolution,
          });
          let creditReservationId: string | undefined;
          if (requiredCredits > 0) {
            const reserved = await reserveCreditsTx(tx, {
              userId,
              operationType: 'render_job',
              operationId: `${projectId}:sb:${authSb.planRevisionId}`,
              credits: requiredCredits,
              idempotencyKey: `sb_cres:${idempotencyKey ?? uid('k')}`,
            });
            creditReservationId = reserved.reservation!.id;
          }

          const { jobId, outboxId } = await enqueueJobTx(tx, {
            videoProjectId: video.id,
            projectId,
            userId,
            jobType: 'storyboard',
            idempotencyKey: idempotencyKey ?? undefined,
            planId: authSb.planId,
            planRevisionId: authSb.planRevisionId,
            approvedPlanHash: authSb.planHash,
            creditReservationId,
            requestFingerprint,
          });

          const job = await tx.get<Record<string, any>>(`SELECT * FROM render_jobs WHERE id = ?`, [jobId]);
          await logAuditTx(tx, userId, req.user!.email, 'video.storyboard_queued', 'render_job', jobId, { projectId, outboxId });
          return { deduplicated: false, job };
        },
      );

      if (!result.deduplicated) {
        await tryDispatchOutboxAfterCommit(deps.getRenderQueue);
      }
      return res.status(result.deduplicated ? 200 : 202).json(result);
    } catch (err: any) {
      if (err instanceof InsufficientCreditsError) {
        return renderError(req, res, 402, 'INSUFFICIENT_CREDITS', err.message, { required: err.required, available: err.available });
      }
      if (err instanceof CreditConflictError || err instanceof PlanAuthorizationError) {
        return renderError(req, res, err.status, err.code, err.message);
      }
      throw err;
    }
  });

  /**
   * Publishes an immutable `final_storyboard` schema-v2 revision from a completed `storyboard_ready` job.
   */
  router.post('/projects/:projectId/video/publish-storyboard', requireVerifiedEmail, async (req, res) => {
    const parsed = z.object({ storyboardJobId: z.string().min(1) }).strict().safeParse(req.body ?? {});
    if (!parsed.success) {
      return renderError(req, res, 400, 'VALIDATION_ERROR', 'storyboardJobId is required');
    }

    const userId = req.user!.id;
    const projectId = String(req.params.projectId);
    try {
      const published = await withTransaction(
        { tenantId: userId, userId, roleContext: 'api', purpose: 'publish_final_storyboard_revision' },
        async (tx) => {
          await lockUserProjectTx(tx, userId, projectId);
          const sbJob = await tx.get<Record<string, any>>(
            `SELECT * FROM render_jobs WHERE id = ? AND project_id = ? AND user_id = ?`,
            [parsed.data.storyboardJobId, projectId, userId],
          );
          if (!sbJob || sbJob.status !== 'storyboard_ready') {
            throw new PlanAuthorizationError('Completed storyboard job not found', 409, 'STORYBOARD_NOT_READY');
          }
          const video = await tx.get<Record<string, any>>(
            `SELECT * FROM video_projects WHERE id = ? AND user_id = ?`,
            [sbJob.video_project_id, userId],
          );
          if (!video) throw new PlanAuthorizationError('Video project missing', 404, 'VIDEO_PROJECT_NOT_FOUND');

          const sbOutput = await tx.get<Record<string, any>>(
            `SELECT * FROM render_outputs WHERE job_id = ? ORDER BY created_at DESC LIMIT 1`,
            [sbJob.id],
          );
          const qaMeta = safeJson<Record<string, any>>(sbOutput?.qa_report, {});
          const storyboardChecksum = qaMeta.storyboardChecksum as string | undefined;
          const timelineChecksum = qaMeta.timelineChecksum as string | undefined;
          const rendererContract = qaMeta.rendererContract as RendererContractV2 | undefined;
          if (!sbOutput || !storyboardChecksum || !timelineChecksum || !rendererContract) {
            throw new PlanAuthorizationError('Storyboard output lacks required deterministic checksums or renderer contract', 409, 'STORYBOARD_INCOMPLETE');
          }

          await assertStyleEligibleTx(tx, String(video.style_id ?? ''));
          await assertCleanVoiceoverTx(tx, userId, video.voiceover_asset_id ?? null);

          const styleRow = video.style_id
            ? await tx.get<Record<string, any>>(`SELECT current_adapter_id, current_adapter_hash, verified_package_hash FROM animation_styles WHERE id = ?`, [video.style_id])
            : null;

          const { plan, revision } = await createPlanRevisionTx(tx, {
            projectId,
            ownerUserId: userId,
            scriptId: video.script_id,
            styleId: video.style_id,
            referenceProfileId: video.reference_profile_id ?? null,
            voiceoverAssetId: video.voiceover_asset_id ?? null,
            aspectRatio: video.aspect_ratio,
            resolution: video.resolution,
            revisionStage: 'final_storyboard',
            planSchemaVersion: 2,
            storyboardChecksum,
            timelineChecksum,
            rendererContract,
            styleAdapterId: styleRow?.current_adapter_id ?? null,
            styleAdapterHash: styleRow?.current_adapter_hash ?? null,
            stylePackageHash: styleRow?.verified_package_hash ?? null,
            storyboardJobId: sbJob.id,
            planDocument: {
              timeline: safeJson(video.timeline_json, {}),
              storyboard: {
                storyboardJobId: sbJob.id,
                storageKey: sbOutput.storage_key,
                checksumSha256: storyboardChecksum,
              },
            },
          });

          await logAuditTx(tx, userId, req.user!.email, 'video.storyboard_published', 'plan_revision', revision.id, { projectId, storyboardJobId: sbJob.id });
          return { plan, revision };
        },
      );
      return res.json(published);
    } catch (err: any) {
      if (err instanceof PlanAuthorizationError) {
        return renderError(req, res, err.status, err.code, err.message);
      }
      throw err;
    }
  });

  router.post('/projects/:projectId/video/approve', requireVerifiedEmail, async (req, res) => {
    const parsed = z.object({
      planRevisionId: z.string().min(1),
      contentHash: z.string().min(16).optional(),
      planHash: z.string().min(16).optional(),
      note: z.string().max(400).optional(),
    }).strict().safeParse(req.body ?? {});

    if (!parsed.success) {
      return renderError(req, res, 400, 'VALIDATION_ERROR', 'planRevisionId and contentHash are required');
    }
    const planHash = parsed.data.contentHash || parsed.data.planHash;
    if (!planHash) {
      return renderError(req, res, 400, 'PLAN_HASH_REQUIRED', 'contentHash is required for explicit plan approval');
    }

    const userId = req.user!.id;
    const projectId = String(req.params.projectId);
    try {
      const out = await withTransaction(
        { tenantId: userId, userId, roleContext: 'api', purpose: 'approve_production_plan' },
        async (tx) => {
          await lockUserProjectTx(tx, userId, projectId);
          const approval = await approvePlanRevisionTx(tx, {
            projectId,
            userId,
            userEmail: req.user!.email,
            planRevisionId: parsed.data.planRevisionId,
            planHash,
            note: parsed.data.note,
          });
          await tx.run(
            `UPDATE video_projects SET status = 'storyboard_approved', auto_approve = FALSE, updated_at = NOW() WHERE project_id = ? AND user_id = ?`,
            [projectId, userId],
          );
          await logAuditTx(tx, userId, req.user!.email, 'video.plan_approved', 'plan_approval', approval.id, {
            projectId,
            planRevisionId: approval.plan_revision_id,
            planHash: approval.plan_hash,
          });
          return {
            approval,
            approvedRevisionId: approval.plan_revision_id,
            approvedPlanHash: approval.plan_hash,
          };
        },
      );
      return res.json(out);
    } catch (err: any) {
      if (err instanceof PlanAuthorizationError) {
        return renderError(req, res, err.status, err.code, err.message);
      }
      throw err;
    }
  });

  router.post('/projects/:projectId/video/render', requireVerifiedEmail, async (req, res) => {
    try {
      assertEnabled();
    } catch (err: any) {
      return renderError(req, res, 503, 'CLOUD_RENDER_UNAVAILABLE', err.message || RENDERING_UNAVAILABLE_MESSAGE);
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.autoApprove === true || body.auto_approve === true) {
      return renderError(req, res, 409, 'AUTO_APPROVE_PROHIBITED', 'Automatic approval bypass is permanently disabled');
    }

    const idempotencyKey = extractIdempotencyKey(req, typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined);
    if (!idempotencyKey) {
      return renderError(req, res, 400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header (4..128 chars) is required for render submission');
    }

    const parsed = z.object({
      planRevisionId: z.string().min(1),
      contentHash: z.string().min(16).optional(),
      planHash: z.string().min(16).optional(),
      idempotencyKey: z.string().min(4).max(128).optional(),
      storyboardJobId: z.string().min(1).optional(),
    }).strict().safeParse(body);
    if (!parsed.success) {
      return renderError(req, res, 400, 'VALIDATION_ERROR', 'planRevisionId and contentHash are required', { issues: parsed.error.issues });
    }
    const planHash = parsed.data.contentHash || parsed.data.planHash;
    if (!planHash) {
      return renderError(req, res, 400, 'PLAN_HASH_REQUIRED', 'contentHash is required');
    }

    const userId = req.user!.id;
    const projectId = String(req.params.projectId);
    const requestFingerprint = sha256Canonical({
      route: 'video.render',
      userId,
      projectId,
      planRevisionId: parsed.data.planRevisionId,
      planHash,
      storyboardJobId: parsed.data.storyboardJobId ?? null,
    });

    try {
      const outcome = await withTransaction(
        { tenantId: userId, userId, roleContext: 'api', purpose: 'submit_render_job' },
        async (tx) => {
          await lockUserProjectTx(tx, userId, projectId);

          const existing = await tx.get<Record<string, any>>(
            `SELECT * FROM render_jobs WHERE user_id = ? AND idempotency_key = ?`,
            [userId, idempotencyKey],
          );
          if (existing) {
            let existingFp: string | null = existing.request_fingerprint ?? null;
            if (!existingFp) {
              const metaEvt = await tx.get<{ metadata: unknown }>(
                `SELECT metadata FROM render_events WHERE job_id = ? AND type = 'job_meta' ORDER BY created_at DESC LIMIT 1`,
                [existing.id],
              );
              existingFp = safeJson<Record<string, any>>(metaEvt?.metadata, {}).requestFingerprint ?? null;
            }
            if (existingFp !== requestFingerprint) {
              throw new PlanAuthorizationError(
                'Idempotency-Key was already used with a different request payload',
                409,
                'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD',
              );
            }
            return { deduplicated: true, job: existing };
          }

          const active = await checkActiveJobForProjectTx(tx, userId, projectId, 'render');
          if (active) {
            throw new PlanAuthorizationError(`Project already has an active render job (${active.id})`, 409, 'ACTIVE_RENDER_JOB_EXISTS');
          }

          const authorized = await authorizeRenderFromApprovedPlanTx(tx, {
            projectId,
            userId,
            planRevisionId: parsed.data.planRevisionId,
            planHash,
          });

          const video = await tx.get<Record<string, any>>(
            `SELECT * FROM video_projects WHERE project_id = ? AND user_id = ? FOR UPDATE`,
            [projectId, userId],
          );
          if (!video) throw new PlanAuthorizationError('Video project not found', 404, 'VIDEO_PROJECT_NOT_FOUND');

          await assertStyleEligibleTx(tx, String(authorized.revision.style_id ?? video.style_id ?? ''));
          await assertCleanVoiceoverTx(tx, userId, authorized.revision.voiceover_asset_id ?? video.voiceover_asset_id ?? null);

          const requiredCredits = getRequiredRenderCredits({
            aspectRatio: video.aspect_ratio,
            resolution: video.resolution,
          });
          let creditReservationId: string | undefined;
          if (requiredCredits > 0) {
            const reserved = await reserveCreditsTx(tx, {
              userId,
              operationType: 'render_job',
              operationId: `${projectId}:render:${authorized.planRevisionId}`,
              credits: requiredCredits,
              idempotencyKey: `rnd_cres:${idempotencyKey}`,
            });
            creditReservationId = reserved.reservation!.id;
          }

          const { jobId, outboxId } = await enqueueJobTx(tx, {
            videoProjectId: video.id,
            projectId,
            userId,
            jobType: 'render',
            idempotencyKey,
            planId: authorized.planId,
            planRevisionId: authorized.planRevisionId,
            planApprovalId: authorized.planApprovalId,
            approvedPlanHash: authorized.planHash,
            creditReservationId,
            requestFingerprint,
            storyboardJobId: parsed.data.storyboardJobId,
          });

          const job = await tx.get<Record<string, any>>(`SELECT * FROM render_jobs WHERE id = ?`, [jobId]);
          await logAuditTx(tx, userId, req.user!.email, 'video.render_queued', 'render_job', jobId, {
            projectId,
            planRevisionId: authorized.planRevisionId,
            planApprovalId: authorized.planApprovalId,
            creditReservationId: creditReservationId ?? null,
            outboxId,
          });
          return { deduplicated: false, job };
        },
      );

      if (!outcome.deduplicated) {
        await tryDispatchOutboxAfterCommit(deps.getRenderQueue);
      }
      return res.status(outcome.deduplicated ? 200 : 202).json(outcome);
    } catch (err: any) {
      if (err instanceof InsufficientCreditsError) {
        return renderError(req, res, 402, 'INSUFFICIENT_CREDITS', err.message, { required: err.required, available: err.available });
      }
      if (err instanceof CreditConflictError || err instanceof PlanAuthorizationError) {
        return renderError(req, res, err.status, err.code, err.message);
      }
      throw err;
    }
  });

  // SEC-REN-03: Remove auto_approve=1 bypass permanently; require explicit revision approval via /video/approve.
  router.post('/render-jobs/:jobId/approve', requireVerifiedEmail, (_req, res) => {
    return res.status(409).json({
      error: 'Legacy job auto-approval bypass has been removed. Approve the exact final_storyboard revision via POST /api/projects/:projectId/video/approve and submit via POST /api/projects/:projectId/video/render.',
      code: 'EXPLICIT_PLAN_APPROVAL_REQUIRED',
    });
  });

  router.post('/render-jobs/:jobId/revise', requireVerifiedEmail, async (req, res) => {
    const parsed = z.object({ note: z.string().min(1).max(500).optional() }).strict().safeParse(req.body ?? {});
    if (!parsed.success) {
      return renderError(req, res, 400, 'VALIDATION_ERROR', 'Invalid revise payload');
    }
    const userId = req.user!.id;
    const jobId = String(req.params.jobId);

    try {
      const out = await withTransaction(
        { tenantId: userId, userId, roleContext: 'api', purpose: 'revise_render_job' },
        async (tx) => {
          const job = await tx.get<Record<string, any>>(
            `SELECT * FROM render_jobs WHERE id = ? AND user_id = ? FOR UPDATE`,
            [jobId, userId],
          );
          if (!job) throw new PlanAuthorizationError('Render job not found', 404, 'JOB_NOT_FOUND');

          await lockUserProjectTx(tx, userId, job.project_id);

          if (!['completed', 'failed', 'cancelled', 'storyboard_ready'].includes(job.status)) {
            await tx.run(
              `UPDATE render_jobs SET status = 'cancelled', finished_at = NOW(), error_user = 'Superseded by revision request', updated_at = NOW() WHERE id = ?`,
              [job.id],
            );
            if (job.credit_reservation_id) {
              const resRow = await tx.get<{ status: string }>(
                `SELECT status FROM credit_reservations WHERE id = ? AND user_id = ? FOR UPDATE`,
                [job.credit_reservation_id, userId],
              );
              if (resRow?.status === 'reserved') {
                await releaseReservationTx(tx, {
                  reservationId: job.credit_reservation_id,
                  userId,
                  idempotencyKey: `revise-rel:${job.id}`,
                });
              }
            }
            await addEventTx(tx, job.id, 'warn', `Job superseded for revision${parsed.data.note ? `: ${parsed.data.note}` : ''}`);
          }

          const video = await tx.get<Record<string, any>>(
            `SELECT * FROM video_projects WHERE id = ? AND user_id = ?`,
            [job.video_project_id, userId],
          );
          if (!video) throw new PlanAuthorizationError('Video project missing', 404, 'VIDEO_PROJECT_NOT_FOUND');

          const { plan, revision } = await createPlanRevisionTx(tx, {
            projectId: job.project_id,
            ownerUserId: userId,
            scriptId: video.script_id,
            styleId: video.style_id,
            referenceProfileId: video.reference_profile_id ?? null,
            voiceoverAssetId: video.voiceover_asset_id ?? null,
            aspectRatio: video.aspect_ratio,
            resolution: video.resolution,
            revisionStage: 'setup_draft',
            planSchemaVersion: 2,
            planDocument: { revisionNote: parsed.data.note ?? null, supersededJobId: job.id },
          });

          await tx.run(
            `UPDATE video_projects SET status = 'prepared', auto_approve = FALSE, updated_at = NOW() WHERE id = ? AND user_id = ?`,
            [video.id, userId],
          );
          await logAuditTx(tx, userId, req.user!.email, 'video.job_revised', 'plan_revision', revision.id, {
            supersededJobId: job.id,
          });
          return { supersededJobId: job.id, plan, revision };
        },
      );
      return res.status(200).json(out);
    } catch (err: any) {
      if (err instanceof PlanAuthorizationError) {
        return renderError(req, res, err.status, err.code, err.message);
      }
      throw err;
    }
  });

  router.post('/render-jobs/:jobId/cancel', async (req, res) => {
    const userId = req.user!.id;
    const jobId = String(req.params.jobId);
    const out = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'cancel_render_job' },
      async (tx) => {
        const job = await tx.get<Record<string, any>>(
          `SELECT * FROM render_jobs WHERE id = ? AND user_id = ? FOR UPDATE`,
          [jobId, userId],
        );
        if (!job) return { errorStatus: 404 as const, message: 'Render job not found' };
        if (['completed', 'storyboard_ready'].includes(job.status)) {
          return { errorStatus: 409 as const, message: `Job already finished in status '${job.status}'` };
        }
        if (job.status === 'cancelled') {
          return { job, alreadyCancelled: true };
        }

        await tx.run(
          `UPDATE render_jobs SET status = 'cancelled', finished_at = NOW(), error_user = 'Cancelled by user', updated_at = NOW() WHERE id = ?`,
          [job.id],
        );
        if (job.credit_reservation_id) {
          const resRow = await tx.get<{ status: string }>(
            `SELECT status FROM credit_reservations WHERE id = ? AND user_id = ? FOR UPDATE`,
            [job.credit_reservation_id, userId],
          );
          if (resRow?.status === 'reserved') {
            await releaseReservationTx(tx, {
              reservationId: job.credit_reservation_id,
              userId,
              idempotencyKey: `cancel-rel:${job.id}`,
            });
          }
        }
        const caps = await detectR1SchemaCapabilities(tx);
        if (caps.hasRenderOutboxTable) {
          await tx.run(
            `UPDATE render_outbox SET status = 'acked', acked_at = NOW(), updated_at = NOW() WHERE job_id = ? AND status IN ('pending','failed')`,
            [job.id],
          );
        }
        await addEventTx(tx, job.id, 'warn', 'Job cancelled by user');
        await logAuditTx(tx, userId, req.user!.email, 'render.job_cancelled', 'render_job', job.id, {});
        const updated = await tx.get<Record<string, any>>(`SELECT * FROM render_jobs WHERE id = ?`, [job.id]);
        return { job: updated, alreadyCancelled: false };
      },
    );

    if ('errorStatus' in out && out.errorStatus !== undefined) {
      return renderError(req, res, out.errorStatus, 'CANCEL_REJECTED', out.message);
    }
    return res.json(out);
  });

  // Never mutate a failed or cancelled job row back to queued — always create a NEW job row referencing retried_from_job_id.
  router.post('/render-jobs/:jobId/retry', requireVerifiedEmail, async (req, res) => {
    try {
      assertEnabled();
    } catch (err: any) {
      return renderError(req, res, 503, 'CLOUD_RENDER_UNAVAILABLE', err.message || RENDERING_UNAVAILABLE_MESSAGE);
    }

    const userId = req.user!.id;
    const oldJobId = String(req.params.jobId);
    const idempotencyKey = extractIdempotencyKey(req, typeof (req.body as any)?.idempotencyKey === 'string' ? (req.body as any).idempotencyKey : undefined);

    try {
      const outcome = await withTransaction(
        { tenantId: userId, userId, roleContext: 'api', purpose: 'retry_render_job_new_row' },
        async (tx) => {
          const oldJob = await tx.get<Record<string, any>>(
            `SELECT * FROM render_jobs WHERE id = ? AND user_id = ? FOR UPDATE`,
            [oldJobId, userId],
          );
          if (!oldJob) throw new PlanAuthorizationError('Render job not found', 404, 'JOB_NOT_FOUND');
          if (!['failed', 'cancelled'].includes(oldJob.status)) {
            throw new PlanAuthorizationError(`Only failed or cancelled jobs may be retried (current: ${oldJob.status})`, 409, 'INVALID_RETRY_STATE');
          }

          await lockUserProjectTx(tx, userId, oldJob.project_id);

          let jobType: 'storyboard' | 'render' = oldJob.job_type === 'storyboard' ? 'storyboard' : 'render';
          if (!oldJob.job_type) {
            const metaEvt = await tx.get<{ metadata: unknown }>(
              `SELECT metadata FROM render_events WHERE job_id = ? AND type = 'job_meta' ORDER BY created_at DESC LIMIT 1`,
              [oldJob.id],
            );
            if (safeJson<Record<string, any>>(metaEvt?.metadata, {}).jobType === 'storyboard') {
              jobType = 'storyboard';
            }
          }

          const active = await checkActiveJobForProjectTx(tx, userId, oldJob.project_id, jobType);
          if (active) {
            throw new PlanAuthorizationError(`Project already has an active ${jobType} job (${active.id})`, 409, 'ACTIVE_JOB_EXISTS');
          }

          if (!oldJob.plan_revision_id || !oldJob.approved_plan_hash) {
            throw new PlanAuthorizationError('Legacy unpinned job cannot be retried; re-prepare and approve plan', 409, 'PLAN_AUTHORIZATION_REQUIRED');
          }

          let planId: string;
          let planRevisionId: string;
          let planApprovalId: string | undefined;
          let approvedPlanHash: string;
          let rev: Record<string, any>;

          if (jobType === 'storyboard') {
            const authSb = await authorizeStoryboardRevisionTx(tx, {
              projectId: oldJob.project_id,
              userId,
              planRevisionId: oldJob.plan_revision_id,
              planHash: oldJob.approved_plan_hash,
            });
            planId = authSb.planId;
            planRevisionId = authSb.planRevisionId;
            approvedPlanHash = authSb.planHash;
            rev = authSb.revision;
          } else {
            const authRender = await authorizeRenderFromApprovedPlanTx(tx, {
              projectId: oldJob.project_id,
              userId,
              planRevisionId: oldJob.plan_revision_id,
              planHash: oldJob.approved_plan_hash,
            });
            planId = authRender.planId;
            planRevisionId = authRender.planRevisionId;
            planApprovalId = authRender.planApprovalId;
            approvedPlanHash = authRender.planHash;
            rev = authRender.revision;
          }

          const video = await tx.get<Record<string, any>>(
            `SELECT * FROM video_projects WHERE id = ? AND user_id = ?`,
            [oldJob.video_project_id, userId],
          );
          if (!video) throw new PlanAuthorizationError('Video project missing', 404, 'VIDEO_PROJECT_NOT_FOUND');

          await assertStyleEligibleTx(tx, String(rev.style_id ?? video.style_id ?? ''));
          await assertCleanVoiceoverTx(tx, userId, rev.voiceover_asset_id ?? video.voiceover_asset_id ?? null);

          const requiredCredits = getRequiredRenderCredits({
            aspectRatio: video.aspect_ratio,
            resolution: video.resolution,
          });
          let creditReservationId: string | undefined;
          if (requiredCredits > 0) {
            const reserved = await reserveCreditsTx(tx, {
              userId,
              operationType: 'render_job',
              operationId: `${oldJob.project_id}:retry:${oldJob.id}`,
              credits: requiredCredits,
              idempotencyKey: `retry_cres:${idempotencyKey ?? uid('k')}`,
            });
            creditReservationId = reserved.reservation!.id;
          }

          const requestFingerprint = sha256Canonical({
            route: 'render_job.retry',
            userId,
            oldJobId: oldJob.id,
            planRevisionId,
            approvedPlanHash,
          });

          const { jobId: newJobId, outboxId } = await enqueueJobTx(tx, {
            videoProjectId: oldJob.video_project_id,
            projectId: oldJob.project_id,
            userId,
            jobType,
            idempotencyKey: idempotencyKey ?? undefined,
            planId,
            planRevisionId,
            planApprovalId,
            approvedPlanHash,
            creditReservationId,
            requestFingerprint,
            retriedFromJobId: oldJob.id,
          });

          const newJob = await tx.get<Record<string, any>>(`SELECT * FROM render_jobs WHERE id = ?`, [newJobId]);
          await logAuditTx(tx, userId, req.user!.email, 'render.job_retried', 'render_job', newJobId, {
            retriedFromJobId: oldJob.id,
            outboxId,
          });
          return { job: newJob, retriedFromJobId: oldJob.id };
        },
      );

      await tryDispatchOutboxAfterCommit(deps.getRenderQueue);
      return res.status(202).json(outcome);
    } catch (err: any) {
      if (err instanceof InsufficientCreditsError) {
        return renderError(req, res, 402, 'INSUFFICIENT_CREDITS', err.message, { required: err.required, available: err.available });
      }
      if (err instanceof CreditConflictError || err instanceof PlanAuthorizationError) {
        return renderError(req, res, err.status, err.code, err.message);
      }
      throw err;
    }
  });

  router.get('/render-jobs', async (req, res) => {
    const userId = req.user!.id;
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 40) || 40));
    const rows = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'list_render_jobs' },
      (tx) =>
        tx.all(
          `SELECT j.*, p.name AS project_name,
             (SELECT COUNT(*) FROM render_outputs o WHERE o.job_id = j.id) AS output_count
           FROM render_jobs j JOIN projects p ON p.id = j.project_id
           WHERE j.user_id = ? ORDER BY j.created_at DESC LIMIT ?`,
          [userId, limit],
        ),
    );
    return res.json({ jobs: rows });
  });

  router.get('/render-jobs/:jobId', async (req, res) => {
    const userId = req.user!.id;
    const jobId = String(req.params.jobId);
    const data = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'get_render_job_detail' },
      async (tx) => {
        const job = await tx.get<Record<string, any>>(`SELECT * FROM render_jobs WHERE id = ? AND user_id = ?`, [jobId, userId]);
        if (!job) return null;
        const events = await tx.all(`SELECT * FROM render_events WHERE job_id = ? ORDER BY created_at`, [job.id]);
        const output = await tx.get<Record<string, any>>(`SELECT * FROM render_outputs WHERE job_id = ? ORDER BY created_at DESC LIMIT 1`, [job.id]);
        const video = await tx.get<Record<string, any>>(`SELECT * FROM video_projects WHERE id = ?`, [job.video_project_id]);
        const project = await tx.get<Record<string, any>>(`SELECT * FROM projects WHERE id = ?`, [job.project_id]);
        const style = video?.style_id ? await tx.get(`SELECT id,name,category FROM animation_styles WHERE id = ?`, [video.style_id]) : null;
        return { job, events, output, video, project, style };
      },
    );
    if (!data) return renderError(req, res, 404, 'JOB_NOT_FOUND', 'Render job not found');
    return res.json({
      job: data.job,
      project: data.project,
      videoProject: data.video
        ? {
            ...data.video,
            timeline: safeJson(data.video.timeline_json, null),
            episode: safeJson(data.video.episode_json, null),
            words: safeJson(data.video.words_json, null),
          }
        : null,
      style: data.style,
      events: data.events,
      output: data.output ? { ...data.output, qa: safeJson(data.output.qa_report, null) } : null,
      storyboardUrl: `/api/render-jobs/${data.job.id}/storyboard`,
    });
  });

  router.get('/render-jobs/:jobId/events', async (req, res) => {
    const userId = req.user!.id;
    const jobId = String(req.params.jobId);
    const events = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'get_render_job_events' },
      async (tx) => {
        const job = await tx.get<{ id: string }>(`SELECT id FROM render_jobs WHERE id = ? AND user_id = ?`, [jobId, userId]);
        if (!job) return null;
        return tx.all(`SELECT * FROM render_events WHERE job_id = ? ORDER BY created_at`, [job.id]);
      },
    );
    if (!events) return renderError(req, res, 404, 'JOB_NOT_FOUND', 'Render job not found');
    return res.json({ events });
  });

  router.get('/render-jobs/:jobId/storyboard', async (req, res) => {
    const userId = req.user!.id;
    const jobId = String(req.params.jobId);
    const info = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'get_job_storyboard' },
      async (tx) => {
        const job = await tx.get<Record<string, any>>(`SELECT * FROM render_jobs WHERE id = ? AND user_id = ?`, [jobId, userId]);
        if (!job) return null;
        const output = await tx.get<Record<string, any>>(
          `SELECT * FROM render_outputs WHERE job_id = ? AND codec = 'png' ORDER BY created_at DESC LIMIT 1`,
          [job.id],
        );
        const video = await tx.get<Record<string, any>>(`SELECT storyboard_round FROM video_projects WHERE id = ?`, [job.video_project_id]);
        return { job, output, video };
      },
    );
    if (!info) return renderError(req, res, 404, 'JOB_NOT_FOUND', 'Render job not found');

    const storage = getStorageProvider('api');
    const candidateKeys = [
      info.output?.storage_key,
      `storyboards/${userId}/${info.job.id}/r${info.video?.storyboard_round ?? 1}.png`,
      `storyboards/${userId}/${info.job.id}/r1.png`,
    ].filter((k): k is string => Boolean(k));

    for (const key of candidateKeys) {
      try {
        const buf = await storage.getObject(key);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Content-Length', String(buf.length));
        res.setHeader('Cache-Control', 'private, no-cache');
        return res.send(buf);
      } catch {
        // try next key / fallback
      }
    }

    const legacyFile = path.join(STORAGE_DIR, 'storyboards', `${info.job.id}-r${info.video?.storyboard_round ?? 1}.png`);
    if (fs.existsSync(legacyFile)) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'private, no-cache');
      return fs.createReadStream(legacyFile).pipe(res);
    }

    return renderError(req, res, 404, 'STORYBOARD_NOT_FOUND', 'Storyboard not generated yet');
  });

  router.get('/render-jobs/:jobId/output', async (req, res) => {
    const userId = req.user!.id;
    const jobId = String(req.params.jobId);
    const info = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'get_job_output' },
      async (tx) => {
        const job = await tx.get<Record<string, any>>(`SELECT * FROM render_jobs WHERE id = ? AND user_id = ?`, [jobId, userId]);
        if (!job) return null;
        const output = await tx.get<Record<string, any>>(
          `SELECT * FROM render_outputs WHERE job_id = ? AND codec != 'png' ORDER BY created_at DESC LIMIT 1`,
          [job.id],
        );
        return { job, output };
      },
    );
    if (!info) return renderError(req, res, 404, 'JOB_NOT_FOUND', 'Render job not found');
    if (!info.output) return renderError(req, res, 404, 'OUTPUT_NOT_FOUND', 'No output for this job yet');

    const storage = getStorageProvider('api');
    try {
      const buf = await storage.getObject(info.output.storage_key);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Content-Disposition', `inline; filename="framora-${info.job.id}.mp4"`);
      return res.send(buf);
    } catch {
      const contained = resolveContainedStoragePath(info.output.storage_key, STORAGE_DIR);
      if (contained && fs.existsSync(contained)) {
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', String(info.output.size));
        res.setHeader('Content-Disposition', `inline; filename="framora-${info.job.id}.mp4"`);
        return fs.createReadStream(contained).pipe(res);
      }
      return renderError(req, res, 410, 'OUTPUT_EXPIRED', 'Output file has been cleaned up');
    }
  });

  router.get('/usage', async (req, res) => {
    const userId = req.user!.id;
    const data = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'get_usage' },
      async (tx) => {
        const rows = await tx.all(
          `SELECT kind, SUM(quantity) AS quantity, SUM(cost_usd) AS cost, COUNT(*) AS events FROM usage_records WHERE user_id = ? GROUP BY kind`,
          [userId],
        );
        const storage = await tx.get<{ s: number; c: number }>(
          `SELECT COALESCE(SUM(size),0)::bigint AS s, COUNT(*)::int AS c FROM project_assets WHERE user_id = ?`,
          [userId],
        );
        const jobs = await tx.get<{ c: number }>(
          `SELECT COUNT(*)::int AS c FROM render_jobs WHERE user_id = ? AND status = 'completed'`,
          [userId],
        );
        return { rows, storage, jobs };
      },
    );
    const quotas = { rendersPerMonth: 20, storageBytes: 2 * 1024 * 1024 * 1024, scriptGenerations: 100, referenceMinutes: 60 };
    return res.json({
      usage: data.rows,
      storage: { bytes: Number(data.storage?.s ?? 0), assets: Number(data.storage?.c ?? 0) },
      completedRenders: Number(data.jobs?.c ?? 0),
      quotas,
    });
  });

  router.get('/plans', (_req, res) => {
    res.json({
      plans: [
        { id: 'beta-free', name: 'Beta Free', price: 'Free', features: ['20 cloud renders / month', '2 GB private storage', '100 script generations', '60 reference minutes'], current: true },
        { id: 'studio', name: 'Studio', price: 'Planned', features: ['Higher render concurrency', 'Long-form renders', 'Priority queue'], current: false, note: 'Payment provider eligibility is still being verified — no card data is collected in the beta.' },
      ],
    });
  });

  router.get('/dashboard', async (req, res) => {
    const userId = req.user!.id;
    const data = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'get_dashboard' },
      async (tx) => {
        const projects = await tx.all(
          `SELECT p.*, (SELECT COUNT(*) FROM scripts s WHERE s.project_id = p.id) AS script_count
           FROM projects p WHERE p.user_id = ? AND p.status = 'active' ORDER BY p.updated_at DESC LIMIT 6`,
          [userId],
        );
        const jobs = await tx.all(
          `SELECT j.*, p.name AS project_name FROM render_jobs j JOIN projects p ON p.id = j.project_id
           WHERE j.user_id = ? ORDER BY j.created_at DESC LIMIT 6`,
          [userId],
        );
        const scripts = await tx.all(
          `SELECT s.id, s.title, s.score, s.actual_count, s.target_count, s.count_pass, s.updated_at, s.project_id
           FROM scripts s WHERE s.user_id = ? ORDER BY s.updated_at DESC LIMIT 5`,
          [userId],
        );
        const counts = {
          projects: Number((await tx.get<{ c: number }>(`SELECT COUNT(*)::int c FROM projects WHERE user_id = ? AND status='active'`, [userId]))?.c ?? 0),
          scripts: Number((await tx.get<{ c: number }>(`SELECT COUNT(*)::int c FROM scripts WHERE user_id = ?`, [userId]))?.c ?? 0),
          renders: Number((await tx.get<{ c: number }>(`SELECT COUNT(*)::int c FROM render_jobs WHERE user_id = ? AND status='completed'`, [userId]))?.c ?? 0),
          dna: Number((await tx.get<{ c: number }>(`SELECT COUNT(*)::int c FROM dna_collections WHERE user_id = ?`, [userId]))?.c ?? 0),
          profiles: Number((await tx.get<{ c: number }>(`SELECT COUNT(*)::int c FROM reference_profiles WHERE user_id = ?`, [userId]))?.c ?? 0),
        };
        return { projects, jobs, scripts, counts };
      },
    );
    return res.json({
      ...data,
      engine: ENGINE,
      cloudRenderConfigured: CLOUD_RENDER_WORKER_CONFIGURED,
      capabilities: {
        cloudRender: CLOUD_RENDER_WORKER_CONFIGURED,
        renderStatusMessage: CLOUD_RENDER_WORKER_CONFIGURED ? 'Cloud render worker ready' : RENDERING_UNAVAILABLE_MESSAGE,
      },
    });
  });

  router.get('/account/export', async (req, res) => {
    const userId = req.user!.id;
    const data = await withTransaction(
      { tenantId: userId, userId, roleContext: 'api', purpose: 'export_account' },
      async (tx) => {
        const projects = await tx.all(`SELECT * FROM projects WHERE user_id = ?`, [userId]);
        const scripts = await tx.all(`SELECT id,project_id,title,language,format,target_type,target_count,actual_count,count_pass,score,version,content,created_at FROM scripts WHERE user_id = ?`, [userId]);
        const collections = await tx.all(`SELECT * FROM dna_collections WHERE user_id = ?`, [userId]);
        const transcripts = await tx.all(`SELECT * FROM dna_transcripts WHERE user_id = ?`, [userId]);
        const findings = await tx.all(`SELECT * FROM dna_findings WHERE user_id = ?`, [userId]);
        const profiles = await tx.all(`SELECT * FROM reference_profiles WHERE user_id = ?`, [userId]);
        const assets = await tx.all(`SELECT id,project_id,kind,original_name,size,detected_mime,checksum,duration,width,height,created_at FROM project_assets WHERE user_id = ?`, [userId]);
        const jobs = await tx.all(`SELECT id,project_id,status,progress,engine,cache_hits,cache_misses,created_at,finished_at FROM render_jobs WHERE user_id = ?`, [userId]);
        const usage = await tx.all(`SELECT * FROM usage_records WHERE user_id = ?`, [userId]);
        return { projects, scripts, collections, transcripts, findings, profiles, assets, jobs, usage };
      },
    );
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="vistoon-export-${userId}.json"`);
    return res.send(JSON.stringify({
      exportedAt: now(),
      account: { id: req.user!.id, email: req.user!.email, displayName: req.user!.display_name },
      projects: data.projects,
      scripts: data.scripts,
      dna: { collections: data.collections, transcripts: data.transcripts, findings: data.findings },
      referenceProfiles: data.profiles,
      assets: data.assets,
      renderJobs: data.jobs,
      usage: data.usage,
      note: 'Media binaries are not embedded; checksums are provided so you can verify what is held in private storage.',
    }, null, 2));
  });

  return router;
}

export const renderRouter = createRenderRouter();
