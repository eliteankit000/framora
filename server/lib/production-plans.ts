import crypto from 'node:crypto';
import { db, now, uid, logAudit } from '../db.ts';

export class PlanAuthorizationError extends Error {
  readonly status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

export interface PlanRevisionInput {
  projectId: string;
  ownerUserId: string;
  scriptId: string | null;
  styleId: string | null;
  referenceProfileId: string | null;
  voiceoverAssetId: string | null;
  aspectRatio: string;
  resolution: string;
  planDocument?: Record<string, unknown>;
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`).join(',')}}`;
}

export function computePlanContentHash(input: PlanRevisionInput): string {
  const canonicalPayload = canonicalStringify({
    schemaVersion: 1,
    projectId: input.projectId,
    scriptId: input.scriptId,
    styleId: input.styleId,
    referenceProfileId: input.referenceProfileId,
    voiceoverAssetId: input.voiceoverAssetId,
    aspectRatio: input.aspectRatio,
    resolution: input.resolution,
    planDocument: input.planDocument ?? {},
  });
  return crypto.createHash('sha256').update(canonicalPayload).digest('hex');
}

export function createPlanRevision(input: PlanRevisionInput) {
  return db.transaction(() => {
    db.prepare("SELECT set_config('app.tenant_id', ?, true), set_config('app.role_context', 'api', true)").get(input.ownerUserId);
    const ts = now();
    let plan = db.prepare('SELECT * FROM production_plans WHERE project_id = ?').get(input.projectId) as any;
    if (!plan) {
      const planId = uid('pln');
      db.prepare(
        `INSERT INTO production_plans (id, owner_user_id, project_id, status, created_at, updated_at)
         VALUES (?, ?, ?, 'draft', ?, ?)`,
      ).run(planId, input.ownerUserId, input.projectId, ts, ts);
      plan = db.prepare('SELECT * FROM production_plans WHERE id = ?').get(planId);
    } else if (plan.owner_user_id !== input.ownerUserId) {
      throw new PlanAuthorizationError('Production plan not found', 404);
    }

    const contentHash = computePlanContentHash(input);
    const maxRow = db.prepare('SELECT COALESCE(MAX(revision_number), 0)::int AS max_rev FROM plan_revisions WHERE plan_id = ?').get(plan.id) as { max_rev: number };
    const nextRevNumber = (maxRow?.max_rev ?? 0) + 1;
    const revId = uid('rev');

    db.prepare(
      `INSERT INTO plan_revisions (
         id, owner_user_id, plan_id, revision_number, source_script_id, style_id,
         reference_profile_id, voiceover_asset_id, aspect_ratio, resolution,
         plan_schema_version, plan_document, content_hash, validation_status, created_by, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'valid', ?, ?)`,
    ).run(
      revId,
      input.ownerUserId,
      plan.id,
      nextRevNumber,
      input.scriptId,
      input.styleId,
      input.referenceProfileId,
      input.voiceoverAssetId,
      input.aspectRatio,
      input.resolution,
      JSON.stringify(input.planDocument ?? {}),
      contentHash,
      input.ownerUserId,
      ts,
    );

    // Any material change invalidates prior approvals on this plan.
    db.prepare(
      `UPDATE plan_approvals
       SET approval_status = 'revoked', revoked_at = ?, revoke_reason = 'superseded_by_new_revision'
       WHERE plan_id = ? AND approval_status = 'approved'`,
    ).run(ts, plan.id);

    db.prepare(
      `UPDATE production_plans SET current_revision_id = ?, status = 'ready', updated_at = ? WHERE id = ?`,
    ).run(revId, ts, plan.id);

    const updatedPlan = db.prepare('SELECT * FROM production_plans WHERE id = ?').get(plan.id);
    const revision = db.prepare('SELECT * FROM plan_revisions WHERE id = ?').get(revId);
    return { plan: updatedPlan, revision };
  })();
}

export function approvePlanRevision(params: {
  projectId: string;
  userId: string;
  userEmail: string;
  planRevisionId: string;
  planHash: string;
  note?: string;
}) {
  return db.transaction(() => {
    db.prepare("SELECT set_config('app.tenant_id', ?, true), set_config('app.role_context', 'api', true)").get(params.userId);
    const plan = db.prepare('SELECT * FROM production_plans WHERE project_id = ?').get(params.projectId) as any;
    if (!plan || plan.owner_user_id !== params.userId) {
      throw new PlanAuthorizationError('Production plan not found', 404);
    }
    if (!plan.current_revision_id || plan.current_revision_id !== params.planRevisionId) {
      throw new PlanAuthorizationError('Cannot approve an outdated or non-current plan revision', 409);
    }
    const rev = db.prepare('SELECT * FROM plan_revisions WHERE id = ? AND plan_id = ?').get(params.planRevisionId, plan.id) as any;
    if (!rev || rev.owner_user_id !== params.userId) {
      throw new PlanAuthorizationError('Plan revision not found', 404);
    }
    if (rev.validation_status !== 'valid') {
      throw new PlanAuthorizationError('Plan revision failed validation and cannot be approved', 409);
    }
    if (rev.content_hash !== params.planHash) {
      throw new PlanAuthorizationError('Plan content hash mismatch; refresh and review the latest revision', 409);
    }

    const existing = db.prepare(
      `SELECT * FROM plan_approvals WHERE plan_revision_id = ? AND approved_by = ?`,
    ).get(rev.id, params.userId) as any;
    if (existing && existing.approval_status === 'approved') {
      throw new PlanAuthorizationError('This plan revision is already approved', 409);
    }

    const ts = now();
    const approvalId = uid('apr');
    if (existing) {
      db.prepare(
        `UPDATE plan_approvals
         SET approval_status = 'approved', plan_hash = ?, approval_note = ?, approved_at = ?, revoked_at = NULL, revoke_reason = NULL
         WHERE id = ?`,
      ).run(rev.content_hash, params.note ?? null, ts, existing.id);
    } else {
      db.prepare(
        `INSERT INTO plan_approvals (
           id, owner_user_id, plan_id, plan_revision_id, plan_hash, approved_by, approval_status, approval_note, approved_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?)`,
      ).run(approvalId, params.userId, plan.id, rev.id, rev.content_hash, params.userId, params.note ?? null, ts);
    }

    logAudit(params.userId, params.userEmail, 'plan.revision_approved', 'plan_revision', rev.id, {
      planId: plan.id,
      contentHash: rev.content_hash,
    });

    return db.prepare('SELECT * FROM plan_approvals WHERE plan_revision_id = ? AND approved_by = ?').get(rev.id, params.userId);
  })();
}

export function authorizeRenderFromApprovedPlan(params: {
  projectId: string;
  userId: string;
  planRevisionId?: string;
  planHash?: string;
}): { planId: string; planRevisionId: string; contentHash: string } {
  const plan = db.prepare('SELECT * FROM production_plans WHERE project_id = ?').get(params.projectId) as any;
  if (!plan || plan.owner_user_id !== params.userId) {
    throw new PlanAuthorizationError('Production plan not found — prepare and approve a plan revision first', 409);
  }
  if (!plan.current_revision_id) {
    throw new PlanAuthorizationError('No active plan revision exists for this project', 409);
  }
  const targetRevisionId = params.planRevisionId || plan.current_revision_id;
  if (targetRevisionId !== plan.current_revision_id) {
    throw new PlanAuthorizationError('Requested plan revision is outdated; approve the current revision first', 409);
  }

  const rev = db.prepare('SELECT * FROM plan_revisions WHERE id = ? AND plan_id = ?').get(targetRevisionId, plan.id) as any;
  if (!rev || rev.owner_user_id !== params.userId || rev.validation_status !== 'valid') {
    throw new PlanAuthorizationError('Current plan revision is invalid or missing', 409);
  }
  if (params.planHash && params.planHash !== rev.content_hash) {
    throw new PlanAuthorizationError('Plan content hash mismatch; re-approve the modified plan', 409);
  }

  const approval = db.prepare(
    `SELECT * FROM plan_approvals
     WHERE plan_id = ? AND plan_revision_id = ? AND plan_hash = ? AND approved_by = ? AND approval_status = 'approved'`,
  ).get(plan.id, rev.id, rev.content_hash, params.userId) as any;

  if (!approval) {
    throw new PlanAuthorizationError('Explicit approval of the current plan revision is required before rendering', 409);
  }

  return {
    planId: plan.id,
    planRevisionId: rev.id,
    contentHash: rev.content_hash,
  };
}
