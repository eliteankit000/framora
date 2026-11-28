import type { TxClient } from './pg-pool.ts';

export const REVISION_STAGES = ['setup_draft', 'final_storyboard', 'legacy_ineligible'] as const;
export type RevisionStage = (typeof REVISION_STAGES)[number];

export const RENDER_JOB_TYPES = ['storyboard', 'render'] as const;
export type RenderJobType = (typeof RENDER_JOB_TYPES)[number];

export const ACTIVE_RENDER_STATUSES = [
  'queued',
  'validating',
  'preparing',
  'aligning',
  'planning',
  'storyboarding',
  'rendering',
  'mixing',
  'mastering',
  'quality_checking',
  'uploading',
] as const;

export const TERMINAL_RENDER_STATUSES = [
  'storyboard_ready',
  'completed',
  'failed',
  'cancelled',
] as const;

export const RENDER_JOB_STATUSES = [
  'draft',
  ...ACTIVE_RENDER_STATUSES,
  ...TERMINAL_RENDER_STATUSES,
] as const;
export type RenderJobStatus = (typeof RENDER_JOB_STATUSES)[number];

export const OUTBOX_STATUSES = ['pending', 'dispatched', 'acked', 'failed', 'dead_letter'] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

export const UPLOAD_RESERVATION_STATUSES = [
  'initiated',
  'uploading',
  'confirming',
  'completed',
  'aborted',
  'expired',
] as const;
export type UploadReservationStatus = (typeof UPLOAD_RESERVATION_STATUSES)[number];

export interface RendererContractV2 {
  rendererVersion: string;
  fpsRational: { num: number; den: number };
  width: number;
  height: number;
  aspectRatio: string;
}

export interface TimelineShotV2 {
  id: string;
  index: number;
  startFrame: number;
  endFrame: number;
  durationFrames: number;
  sceneType: string;
  visualPrompt?: string;
}

export interface StoryboardManifestV2 {
  storyboardJobId?: string;
  storageKey?: string;
  checksumSha256?: string;
  frameCount?: number;
}

export interface PlanDocumentV2 {
  schemaVersion: 2;
  revisionStage: 'setup_draft' | 'final_storyboard';
  projectId: string;
  scriptId: string;
  styleId: string;
  styleVersion: number;
  styleAdapterId: string;
  styleAdapterHash: string;
  stylePackageHash: string;
  voiceoverAssetId: string;
  voiceoverChecksum: string;
  referenceProfileId: string | null;
  rendererContract: RendererContractV2;
  timeline: {
    fpsRational: { num: number; den: number };
    totalFrames: number;
    shots: TimelineShotV2[];
  };
  storyboard: StoryboardManifestV2;
}

export interface R1SchemaCapabilities {
  hasPlanRevisionStageColumns: boolean;
  hasRenderOutboxTable: boolean;
  hasRenderJobsR1Columns: boolean;
  hasUploadReservationsDurableColumns: boolean;
  hasClaimByIdRpc: boolean;
  hasRenewLeaseRpc: boolean;
  hasReconcileOutboxRpc: boolean;
  hasPartialCreditSettleRpc: boolean;
  hasWebhookSecurityDefinerRpc: boolean;
  isMigration018Complete: boolean;
}

export async function detectR1SchemaCapabilities(tx: TxClient): Promise<R1SchemaCapabilities> {
  const tablesRes = await tx.all<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('render_outbox')`,
  );
  const tableSet = new Set(tablesRes.map((r) => r.table_name));

  const colsRes = await tx.all<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND (
         (table_name = 'plan_revisions' AND column_name IN ('revision_stage', 'storyboard_checksum', 'timeline_checksum', 'renderer_contract'))
         OR (table_name = 'render_jobs' AND column_name IN ('job_type', 'plan_id', 'plan_approval_id', 'storyboard_job_id', 'retried_from_job_id', 'request_fingerprint', 'lease_token'))
         OR (table_name = 'upload_reservations' AND column_name IN ('status', 'storage_key', 'parts_json', 'asset_id', 'checksum_sha256'))
       )`,
  );

  const byTable = new Map<string, Set<string>>();
  for (const row of colsRes) {
    if (!byTable.has(row.table_name)) byTable.set(row.table_name, new Set());
    byTable.get(row.table_name)!.add(row.column_name);
  }

  const procsRes = await tx.all<{ proname: string }>(
    `SELECT proname FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND proname IN (
         'claim_render_job_by_id',
         'renew_render_job_lease',
         'reconcile_dead_letter_outbox',
         'settle_credit_reservation',
         'record_payment_webhook_event'
       )`,
  );
  const procSet = new Set(procsRes.map((p) => p.proname));

  const planCols = byTable.get('plan_revisions');
  const jobCols = byTable.get('render_jobs');
  const uploadCols = byTable.get('upload_reservations');

  const hasPlanRevisionStageColumns =
    !!planCols?.has('revision_stage') &&
    !!planCols.has('storyboard_checksum') &&
    !!planCols.has('timeline_checksum') &&
    !!planCols.has('renderer_contract');

  const hasRenderOutboxTable = tableSet.has('render_outbox');

  const hasRenderJobsR1Columns =
    !!jobCols?.has('job_type') &&
    !!jobCols.has('plan_id') &&
    !!jobCols.has('plan_approval_id') &&
    !!jobCols.has('storyboard_job_id') &&
    !!jobCols.has('retried_from_job_id') &&
    !!jobCols.has('request_fingerprint') &&
    !!jobCols.has('lease_token');

  const hasUploadReservationsDurableColumns =
    !!uploadCols?.has('status') &&
    !!uploadCols.has('storage_key') &&
    !!uploadCols.has('parts_json') &&
    !!uploadCols.has('asset_id') &&
    !!uploadCols.has('checksum_sha256');

  const hasClaimByIdRpc = procSet.has('claim_render_job_by_id');
  const hasRenewLeaseRpc = procSet.has('renew_render_job_lease');
  const hasReconcileOutboxRpc = procSet.has('reconcile_dead_letter_outbox');
  const hasPartialCreditSettleRpc = procSet.has('settle_credit_reservation');
  const hasWebhookSecurityDefinerRpc = procSet.has('record_payment_webhook_event');

  return {
    hasPlanRevisionStageColumns,
    hasRenderOutboxTable,
    hasRenderJobsR1Columns,
    hasUploadReservationsDurableColumns,
    hasClaimByIdRpc,
    hasRenewLeaseRpc,
    hasReconcileOutboxRpc,
    hasPartialCreditSettleRpc,
    hasWebhookSecurityDefinerRpc,
    isMigration018Complete:
      hasPlanRevisionStageColumns &&
      hasRenderOutboxTable &&
      hasRenderJobsR1Columns &&
      hasUploadReservationsDurableColumns &&
      hasClaimByIdRpc &&
      hasRenewLeaseRpc &&
      hasReconcileOutboxRpc &&
      hasPartialCreditSettleRpc &&
      hasWebhookSecurityDefinerRpc,
  };
}

export async function assertMigration018ReadyForCloudRender(tx: TxClient): Promise<R1SchemaCapabilities> {
  const caps = await detectR1SchemaCapabilities(tx);
  if (!caps.isMigration018Complete) {
    const missing = Object.entries(caps)
      .filter(([k, v]) => k !== 'isMigration018Complete' && !v)
      .map(([k]) => k);
    throw new Error(`Database Migration 018 contract is incomplete (${missing.join(', ')})`);
  }
  return caps;
}
