import type { TxClient } from './pg-pool.ts';
import { uid, withOptionalTransaction } from '../db.ts';
import { sha256Canonical } from './canonical-hash.ts';
import {
  detectR1SchemaCapabilities,
  type RendererContractV2,
  type RevisionStage,
} from './r1-db-contract.ts';

export class PlanAuthorizationError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 409, code = 'PLAN_AUTHORIZATION_REQUIRED') {
    super(message);
    this.name = 'PlanAuthorizationError';
    this.status = status;
    this.code = code;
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
  revisionStage?: 'setup_draft' | 'final_storyboard';
  planSchemaVersion?: 1 | 2;
  storyboardChecksum?: string | null;
  timelineChecksum?: string | null;
  rendererContract?: RendererContractV2 | null;
  styleAdapterId?: string | null;
  styleAdapterHash?: string | null;
  stylePackageHash?: string | null;
  storyboardJobId?: string | null;
}

function buildNormalizedPlanDocument(input: PlanRevisionInput): Record<string, unknown> {
  const stage: 'setup_draft' | 'final_storyboard' =
    input.revisionStage === 'final_storyboard' ? 'final_storyboard' : 'setup_draft';
  const schemaVersion = input.planSchemaVersion ?? 2;
  const doc = input.planDocument ?? {};

  return {
    ...doc,
    schemaVersion,
    revisionStage: stage,
    projectId: input.projectId,
    scriptId: input.scriptId ?? null,
    styleId: input.styleId ?? null,
    referenceProfileId: input.referenceProfileId ?? null,
    voiceoverAssetId: input.voiceoverAssetId ?? null,
    aspectRatio: input.aspectRatio,
    resolution: input.resolution,
    rendererContract: input.rendererContract ?? (doc.rendererContract as unknown) ?? null,
    storyboardChecksum: input.storyboardChecksum ?? (doc.storyboardChecksum as string | undefined) ?? null,
    timelineChecksum: input.timelineChecksum ?? (doc.timelineChecksum as string | undefined) ?? null,
    styleAdapterId: input.styleAdapterId ?? (doc.styleAdapterId as string | undefined) ?? null,
    styleAdapterHash: input.styleAdapterHash ?? (doc.styleAdapterHash as string | undefined) ?? null,
    stylePackageHash: input.stylePackageHash ?? (doc.stylePackageHash as string | undefined) ?? null,
    storyboardJobId: input.storyboardJobId ?? (doc.storyboardJobId as string | undefined) ?? null,
  };
}

export function computePlanContentHash(input: PlanRevisionInput): string {
  const normalizedDoc = buildNormalizedPlanDocument(input);
  return sha256Canonical({
    projectId: input.projectId,
    ownerUserId: input.ownerUserId,
    scriptId: input.scriptId ?? null,
    styleId: input.styleId ?? null,
    referenceProfileId: input.referenceProfileId ?? null,
    voiceoverAssetId: input.voiceoverAssetId ?? null,
    aspectRatio: input.aspectRatio,
    resolution: input.resolution,
    planSchemaVersion: input.planSchemaVersion ?? 2,
    revisionStage: input.revisionStage === 'final_storyboard' ? 'final_storyboard' : 'setup_draft',
    storyboardChecksum: input.storyboardChecksum ?? null,
    timelineChecksum: input.timelineChecksum ?? null,
    rendererContract: input.rendererContract ?? null,
    styleAdapterId: input.styleAdapterId ?? null,
    styleAdapterHash: input.styleAdapterHash ?? null,
    stylePackageHash: input.stylePackageHash ?? null,
    storyboardJobId: input.storyboardJobId ?? null,
    planDocument: normalizedDoc,
  });
}

function getEffectiveRevisionStage(rev: Record<string, any>): RevisionStage {
  if (typeof rev.revision_stage === 'string' && rev.revision_stage.length > 0) {
    return rev.revision_stage as RevisionStage;
  }
  const doc = typeof rev.plan_document === 'string' ? JSON.parse(rev.plan_document) : (rev.plan_document ?? {});
  if (Number(rev.plan_schema_version ?? 1) < 2) {
    return 'legacy_ineligible';
  }
  return doc?.revisionStage === 'final_storyboard' ? 'final_storyboard' : 'setup_draft';
}

function validateFinalStoryboardCompleteness(rev: Record<string, any>): void {
  const schemaVer = Number(rev.plan_schema_version ?? 1);
  if (schemaVer < 2) {
    throw new PlanAuthorizationError(
      'Legacy plan revisions (schema version < 2) are ineligible for approval or rendering; re-prepare storyboard first',
      409,
      'LEGACY_PLAN_INELIGIBLE',
    );
  }
  const stage = getEffectiveRevisionStage(rev);
  if (stage !== 'final_storyboard') {
    throw new PlanAuthorizationError(
      `Revision stage is "${stage}"; only a finalized storyboard revision (final_storyboard) can be approved for rendering`,
      409,
      'PLAN_STAGE_NOT_FINAL',
    );
  }
  const doc = typeof rev.plan_document === 'string' ? JSON.parse(rev.plan_document) : (rev.plan_document ?? {});
  const sbChecksum = rev.storyboard_checksum ?? doc?.storyboardChecksum ?? doc?.storyboard?.checksumSha256;
  const tlChecksum = rev.timeline_checksum ?? doc?.timelineChecksum;
  const contract = rev.renderer_contract ?? doc?.rendererContract;

  if (!rev.source_script_id || !rev.style_id) {
    throw new PlanAuthorizationError('Final storyboard revision requires immutable script and style dependencies', 409, 'PLAN_DEPENDENCIES_INCOMPLETE');
  }
  if (!sbChecksum || !tlChecksum || !contract || typeof contract !== 'object') {
    throw new PlanAuthorizationError(
      'Final storyboard revision is missing required storyboard checksum, timeline checksum, or renderer contract',
      409,
      'PLAN_CONTRACT_INCOMPLETE',
    );
  }
}

export async function createPlanRevisionTx(
  tx: TxClient,
  input: PlanRevisionInput,
): Promise<{ plan: Record<string, any>; revision: Record<string, any> }> {
  const caps = await detectR1SchemaCapabilities(tx);
  const revisionStage: 'setup_draft' | 'final_storyboard' =
    input.revisionStage === 'final_storyboard' ? 'final_storyboard' : 'setup_draft';
  const planSchemaVersion = input.planSchemaVersion ?? 2;

  if (revisionStage === 'final_storyboard') {
    if (
      planSchemaVersion < 2 ||
      !input.scriptId ||
      !input.styleId ||
      !input.storyboardChecksum ||
      !input.timelineChecksum ||
      !input.rendererContract
    ) {
      throw new PlanAuthorizationError(
        'Cannot create a final_storyboard revision without schema v2, script, style, storyboard checksum, timeline checksum, and renderer contract',
        422,
        'INVALID_FINAL_STORYBOARD',
      );
    }
  }

  let plan = await tx.get<Record<string, any>>(
    `SELECT * FROM production_plans WHERE project_id = ? FOR UPDATE`,
    [input.projectId],
  );

  if (!plan) {
    const planId = uid('pln');
    await tx.run(
      `INSERT INTO production_plans (id, owner_user_id, project_id, status)
       VALUES (?, ?, ?, 'draft')
       ON CONFLICT (project_id) DO NOTHING`,
      [planId, input.ownerUserId, input.projectId],
    );
    plan = await tx.get<Record<string, any>>(
      `SELECT * FROM production_plans WHERE project_id = ? FOR UPDATE`,
      [input.projectId],
    );
  }

  if (!plan || plan.owner_user_id !== input.ownerUserId) {
    throw new PlanAuthorizationError('Project production plan not found or unauthorized', 404);
  }

  const maxRow = await tx.get<{ max_rev: number | null }>(
    `SELECT COALESCE(MAX(revision_number), 0)::int AS max_rev FROM plan_revisions WHERE plan_id = ?`,
    [plan.id],
  );
  const nextRevisionNumber = (maxRow?.max_rev ?? 0) + 1;
  const revId = uid('prev');
  const normalizedDoc = buildNormalizedPlanDocument({
    ...input,
    revisionStage,
    planSchemaVersion,
  });
  const contentHash = computePlanContentHash({
    ...input,
    revisionStage,
    planSchemaVersion,
    planDocument: normalizedDoc,
  });

  if (caps.hasPlanRevisionStageColumns) {
    await tx.run(
      `INSERT INTO plan_revisions (
        id, owner_user_id, plan_id, revision_number, source_script_id, style_id,
        reference_profile_id, voiceover_asset_id, aspect_ratio, resolution,
        plan_schema_version, revision_stage, storyboard_checksum, timeline_checksum,
        renderer_contract, style_adapter_id, style_adapter_hash, style_package_hash,
        storyboard_job_id, plan_document, content_hash, validation_status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valid', ?)`,
      [
        revId,
        input.ownerUserId,
        plan.id,
        nextRevisionNumber,
        input.scriptId,
        input.styleId,
        input.referenceProfileId,
        input.voiceoverAssetId,
        input.aspectRatio,
        input.resolution,
        planSchemaVersion,
        revisionStage,
        input.storyboardChecksum ?? null,
        input.timelineChecksum ?? null,
        JSON.stringify(input.rendererContract ?? {}),
        input.styleAdapterId ?? null,
        input.styleAdapterHash ?? null,
        input.stylePackageHash ?? null,
        input.storyboardJobId ?? null,
        JSON.stringify(normalizedDoc),
        contentHash,
        input.ownerUserId,
      ],
    );
  } else {
    await tx.run(
      `INSERT INTO plan_revisions (
        id, owner_user_id, plan_id, revision_number, source_script_id, style_id,
        reference_profile_id, voiceover_asset_id, aspect_ratio, resolution,
        plan_schema_version, plan_document, content_hash, validation_status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valid', ?)`,
      [
        revId,
        input.ownerUserId,
        plan.id,
        nextRevisionNumber,
        input.scriptId,
        input.styleId,
        input.referenceProfileId,
        input.voiceoverAssetId,
        input.aspectRatio,
        input.resolution,
        planSchemaVersion,
        JSON.stringify(normalizedDoc),
        contentHash,
        input.ownerUserId,
      ],
    );
  }

  // Creating a new revision supersedes any prior approved revision cleanly.
  await tx.run(
    `UPDATE plan_approvals
     SET approval_status = 'revoked', revoked_at = NOW(), revoke_reason = 'superseded_by_new_revision'
     WHERE plan_id = ? AND approval_status = 'approved'`,
    [plan.id],
  );

  const nextPlanStatus = revisionStage === 'final_storyboard' ? 'ready' : 'draft';
  await tx.run(
    `UPDATE production_plans SET current_revision_id = ?, status = ?, updated_at = NOW() WHERE id = ?`,
    [revId, nextPlanStatus, plan.id],
  );

  const revision = await tx.get<Record<string, any>>(`SELECT * FROM plan_revisions WHERE id = ?`, [revId]);
  const updatedPlan = await tx.get<Record<string, any>>(`SELECT * FROM production_plans WHERE id = ?`, [plan.id]);
  return { plan: updatedPlan!, revision: revision! };
}

export async function createPlanRevision(input: PlanRevisionInput) {
  return withOptionalTransaction(
    undefined,
    {
      tenantId: input.ownerUserId,
      userId: input.ownerUserId,
      roleContext: 'api',
      purpose: 'create_plan_revision',
    },
    (tx) => createPlanRevisionTx(tx, input),
  );
}

export async function approvePlanRevisionTx(
  tx: TxClient,
  params: {
    projectId: string;
    userId: string;
    userEmail: string;
    planRevisionId: string;
    planHash: string;
    note?: string;
  },
) {
  if (!params.planRevisionId || !params.planHash) {
    throw new PlanAuthorizationError('planRevisionId and planHash (contentHash) are required for explicit approval', 400);
  }

  const plan = await tx.get<Record<string, any>>(
    `SELECT * FROM production_plans WHERE project_id = ? AND owner_user_id = ? FOR UPDATE`,
    [params.projectId, params.userId],
  );
  if (!plan) {
    throw new PlanAuthorizationError('Production plan not found; prepare project first', 404);
  }

  const rev = await tx.get<Record<string, any>>(
    `SELECT * FROM plan_revisions WHERE id = ? AND plan_id = ? AND owner_user_id = ?`,
    [params.planRevisionId, plan.id, params.userId],
  );
  if (!rev) {
    throw new PlanAuthorizationError('Plan revision not found for project', 404);
  }
  if (plan.current_revision_id !== rev.id) {
    throw new PlanAuthorizationError('Cannot approve stale revision; only the current revision may be approved', 409);
  }
  if (rev.content_hash !== params.planHash) {
    throw new PlanAuthorizationError('Plan hash mismatch: revision payload has changed', 409, 'PLAN_HASH_MISMATCH');
  }
  if (rev.validation_status !== 'valid') {
    throw new PlanAuthorizationError('Plan revision is not valid for approval', 409);
  }

  validateFinalStoryboardCompleteness(rev);

  const existingApproved = await tx.get<Record<string, any>>(
    `SELECT * FROM plan_approvals
     WHERE plan_revision_id = ? AND approved_by = ? AND approval_status = 'approved'`,
    [rev.id, params.userId],
  );
  if (existingApproved) {
    throw new PlanAuthorizationError('Plan revision is already approved', 409, 'ALREADY_APPROVED');
  }

  const priorRevoked = await tx.get<{ id: string }>(
    `SELECT id FROM plan_approvals
     WHERE plan_revision_id = ? AND approved_by = ? AND approval_status = 'revoked'`,
    [rev.id, params.userId],
  );
  if (priorRevoked) {
    // Migration 012 defines UNIQUE(plan_revision_id, approved_by); never resurrect revoked rows via UPDATE.
    throw new PlanAuthorizationError(
      'Revoked approval rows cannot be reactivated; generate a fresh storyboard revision to re-approve',
      409,
      'REVOKED_APPROVAL_IMMUTABLE',
    );
  }

  const approvalId = uid('apr');
  await tx.run(
    `INSERT INTO plan_approvals (
      id, owner_user_id, plan_id, plan_revision_id, plan_hash, approved_by, approval_status, approval_note
    ) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?)`,
    [approvalId, params.userId, plan.id, rev.id, rev.content_hash, params.userId, params.note ?? null],
  );

  await tx.run(
    `UPDATE production_plans SET status = 'ready', updated_at = NOW() WHERE id = ?`,
    [plan.id],
  );

  return (await tx.get<Record<string, any>>(`SELECT * FROM plan_approvals WHERE id = ?`, [approvalId]))!;
}

export async function approvePlanRevision(params: {
  projectId: string;
  userId: string;
  userEmail: string;
  planRevisionId: string;
  planHash: string;
  note?: string;
}) {
  return withOptionalTransaction(
    undefined,
    {
      tenantId: params.userId,
      userId: params.userId,
      roleContext: 'api',
      purpose: 'approve_plan_revision',
    },
    (tx) => approvePlanRevisionTx(tx, params),
  );
}

export async function authorizeRenderFromApprovedPlanTx(
  tx: TxClient,
  params: {
    projectId: string;
    userId: string;
    planRevisionId: string;
    planHash: string;
  },
) {
  if (!params.planRevisionId || !params.planHash) {
    throw new PlanAuthorizationError(
      'Explicit planRevisionId and planHash are required to authorize rendering',
      400,
      'PLAN_REVISION_AND_HASH_REQUIRED',
    );
  }

  const plan = await tx.get<Record<string, any>>(
    `SELECT * FROM production_plans WHERE project_id = ? AND owner_user_id = ?`,
    [params.projectId, params.userId],
  );
  if (!plan || !plan.current_revision_id) {
    throw new PlanAuthorizationError('Render blocked: no prepared production plan revision exists', 409);
  }
  if (plan.current_revision_id !== params.planRevisionId) {
    throw new PlanAuthorizationError('Render blocked: requested revision is outdated or not the active project revision', 409);
  }

  const rev = await tx.get<Record<string, any>>(
    `SELECT * FROM plan_revisions WHERE id = ? AND plan_id = ? AND owner_user_id = ?`,
    [params.planRevisionId, plan.id, params.userId],
  );
  if (!rev || rev.validation_status !== 'valid') {
    throw new PlanAuthorizationError('Render blocked: approved plan revision is invalid or missing', 409);
  }
  if (rev.content_hash !== params.planHash) {
    throw new PlanAuthorizationError('Render blocked: submitted plan hash does not match approved revision hash', 409, 'PLAN_HASH_MISMATCH');
  }

  validateFinalStoryboardCompleteness(rev);

  const approval = await tx.get<Record<string, any>>(
    `SELECT * FROM plan_approvals
     WHERE plan_id = ? AND plan_revision_id = ? AND owner_user_id = ? AND approval_status = 'approved'
     ORDER BY approved_at DESC LIMIT 1`,
    [plan.id, rev.id, params.userId],
  );
  if (!approval) {
    throw new PlanAuthorizationError('Explicit approval of the exact plan revision is required before rendering', 409);
  }
  if (approval.plan_hash !== rev.content_hash) {
    throw new PlanAuthorizationError('Render blocked: approval hash mismatch', 409);
  }

  return {
    planId: plan.id as string,
    planRevisionId: rev.id as string,
    planApprovalId: approval.id as string,
    planHash: rev.content_hash as string,
    contentHash: rev.content_hash as string,
    revision: rev,
  };
}

export async function authorizeRenderFromApprovedPlan(params: {
  projectId: string;
  userId: string;
  planRevisionId: string;
  planHash: string;
}) {
  return withOptionalTransaction(
    undefined,
    {
      tenantId: params.userId,
      userId: params.userId,
      roleContext: 'api',
      purpose: 'authorize_render_from_approved_plan',
    },
    (tx) => authorizeRenderFromApprovedPlanTx(tx, params),
  );
}

export async function authorizeStoryboardRevisionTx(
  tx: TxClient,
  params: {
    projectId: string;
    userId: string;
    planRevisionId: string;
    planHash: string;
  },
) {
  if (!params.planRevisionId || !params.planHash) {
    throw new PlanAuthorizationError(
      'Explicit planRevisionId and contentHash are required to generate a storyboard',
      400,
      'STORYBOARD_PLAN_REQUIRED',
    );
  }

  const plan = await tx.get<Record<string, any>>(
    `SELECT * FROM production_plans WHERE project_id = ? AND owner_user_id = ?`,
    [params.projectId, params.userId],
  );
  if (!plan || !plan.current_revision_id) {
    throw new PlanAuthorizationError('Storyboard blocked: prepare project production plan first', 409);
  }
  if (plan.current_revision_id !== params.planRevisionId) {
    throw new PlanAuthorizationError('Storyboard blocked: requested revision is no longer the current project revision', 409);
  }

  const rev = await tx.get<Record<string, any>>(
    `SELECT * FROM plan_revisions WHERE id = ? AND plan_id = ? AND owner_user_id = ?`,
    [params.planRevisionId, plan.id, params.userId],
  );
  if (!rev || rev.validation_status !== 'valid') {
    throw new PlanAuthorizationError('Storyboard blocked: plan revision is invalid or missing', 409);
  }
  if (rev.content_hash !== params.planHash) {
    throw new PlanAuthorizationError('Storyboard blocked: submitted contentHash does not match current revision', 409, 'PLAN_HASH_MISMATCH');
  }
  const stage = getEffectiveRevisionStage(rev);
  if (stage === 'legacy_ineligible') {
    throw new PlanAuthorizationError('Legacy plan revisions cannot start new storyboards; re-prepare project', 409, 'LEGACY_PLAN_INELIGIBLE');
  }

  return {
    planId: plan.id as string,
    planRevisionId: rev.id as string,
    planHash: rev.content_hash as string,
    revision: rev,
  };
}
