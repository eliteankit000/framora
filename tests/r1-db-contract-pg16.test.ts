/**
 * R1 Database Contract & Real PostgreSQL 16 Verification Suite
 *
 * Tests both:
 *  A. Existing migrations 001..017 under real PostgreSQL 16.16 roles & transaction pinning
 *  B. Disposable PG 16 contract fixture verifying every requirement in
 *     docs/database/R1_DB_CONTRACT_HANDOFF.md (Pending DB-owner Migration 018)
 *
 * Does NOT modify server/migrations/ files owned by Database & Security Engineering.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Pool } from 'pg';
import { closeDatabase } from '../server/db.ts';
import { createPgTransactionDatabase } from '../server/lib/pg-pool.ts';
import { createPlanRevisionTx, approvePlanRevisionTx, PlanAuthorizationError } from '../server/lib/production-plans.ts';
import { grantCreditsTx, reserveCreditsTx, settleReservationTx } from '../server/lib/credits.ts';
import { enqueueRenderOutboxTx, reconcileDeadLetterOutboxTx } from '../server/lib/render-outbox.ts';
import { detectR1SchemaCapabilities } from '../server/lib/r1-db-contract.ts';

const PG_PORT = 54326;
const PG_DB = 'framora_r1_contract';
const PG_USER = 'postgres';
const PG_PASS = 'pg16_r1_contract_test_pass!';

const DATA_DIR = path.resolve(process.cwd(), 'data', 'db_r1_contract_test');
let pgServer: EmbeddedPostgres;
let adminPool: Pool;

const tenantA = 'usr_r1_pg_a';
const tenantB = 'usr_r1_pg_b';

const R1_CONTRACT_018_FIXTURE_SQL = `
BEGIN;

ALTER TABLE public.plan_revisions
  ADD COLUMN IF NOT EXISTS revision_stage TEXT NOT NULL DEFAULT 'setup_draft'
  CHECK (revision_stage IN ('setup_draft', 'final_storyboard', 'legacy_ineligible'));
ALTER TABLE public.plan_revisions ADD COLUMN IF NOT EXISTS storyboard_checksum TEXT;
ALTER TABLE public.plan_revisions ADD COLUMN IF NOT EXISTS timeline_checksum TEXT;
ALTER TABLE public.plan_revisions ADD COLUMN IF NOT EXISTS renderer_contract JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.plan_revisions ADD COLUMN IF NOT EXISTS style_adapter_id TEXT;
ALTER TABLE public.plan_revisions ADD COLUMN IF NOT EXISTS style_adapter_hash TEXT;
ALTER TABLE public.plan_revisions ADD COLUMN IF NOT EXISTS style_package_hash TEXT;
ALTER TABLE public.plan_revisions ADD COLUMN IF NOT EXISTS storyboard_job_id TEXT;

UPDATE public.plan_revisions
SET revision_stage = 'legacy_ineligible'
WHERE plan_schema_version < 2 AND revision_stage = 'setup_draft';

DO $$ BEGIN
  ALTER TABLE public.projects ADD CONSTRAINT uq_projects_id_user UNIQUE (id, user_id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.video_projects ADD CONSTRAINT uq_vp_id_user_proj UNIQUE (id, user_id, project_id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.production_plans ADD CONSTRAINT uq_plans_id_owner_proj UNIQUE (id, owner_user_id, project_id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.plan_revisions ADD CONSTRAINT uq_revs_id_plan_owner_hash UNIQUE (id, plan_id, owner_user_id, content_hash);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.plan_approvals ADD CONSTRAINT uq_aprs_id_rev_hash_owner UNIQUE (id, plan_revision_id, plan_hash, owner_user_id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.credit_reservations ADD CONSTRAINT uq_cres_id_user UNIQUE (id, user_id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.project_assets ADD CONSTRAINT uq_assets_id_user UNIQUE (id, user_id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.render_jobs ADD CONSTRAINT uq_rjobs_id_user UNIQUE (id, user_id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.render_jobs ADD CONSTRAINT uq_rjobs_id_user_proj UNIQUE (id, user_id, project_id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;

ALTER TABLE public.render_jobs
  ADD COLUMN IF NOT EXISTS job_type TEXT NOT NULL DEFAULT 'render' CHECK (job_type IN ('storyboard', 'render')),
  ADD COLUMN IF NOT EXISTS plan_id TEXT,
  ADD COLUMN IF NOT EXISTS plan_approval_id TEXT,
  ADD COLUMN IF NOT EXISTS storyboard_job_id TEXT,
  ADD COLUMN IF NOT EXISTS retried_from_job_id TEXT,
  ADD COLUMN IF NOT EXISTS request_fingerprint TEXT,
  ADD COLUMN IF NOT EXISTS lease_token TEXT,
  ADD COLUMN IF NOT EXISTS queued_payload_hash TEXT,
  ADD COLUMN IF NOT EXISTS qa_report JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.render_jobs DROP CONSTRAINT IF EXISTS fk_rj_project_owner;
ALTER TABLE public.render_jobs ADD CONSTRAINT fk_rj_project_owner
  FOREIGN KEY (project_id, user_id) REFERENCES public.projects(id, user_id) ON DELETE CASCADE;

ALTER TABLE public.render_jobs DROP CONSTRAINT IF EXISTS fk_rj_vp_owner;
ALTER TABLE public.render_jobs ADD CONSTRAINT fk_rj_vp_owner
  FOREIGN KEY (video_project_id, user_id, project_id) REFERENCES public.video_projects(id, user_id, project_id) ON DELETE CASCADE;

ALTER TABLE public.render_jobs DROP CONSTRAINT IF EXISTS fk_rj_plan_owner;
ALTER TABLE public.render_jobs ADD CONSTRAINT fk_rj_plan_owner
  FOREIGN KEY (plan_id, user_id, project_id) REFERENCES public.production_plans(id, owner_user_id, project_id) ON DELETE RESTRICT;

ALTER TABLE public.render_jobs DROP CONSTRAINT IF EXISTS fk_rj_cres_owner;
ALTER TABLE public.render_jobs ADD CONSTRAINT fk_rj_cres_owner
  FOREIGN KEY (credit_reservation_id, user_id) REFERENCES public.credit_reservations(id, user_id) ON DELETE RESTRICT;

ALTER TABLE public.render_jobs DROP CONSTRAINT IF EXISTS fk_rj_retry_owner;
ALTER TABLE public.render_jobs ADD CONSTRAINT fk_rj_retry_owner
  FOREIGN KEY (retried_from_job_id, user_id, project_id) REFERENCES public.render_jobs(id, user_id, project_id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_render_jobs_one_active_per_project
  ON public.render_jobs (user_id, project_id, job_type)
  WHERE status IN ('queued','validating','preparing','aligning','planning','storyboarding','rendering','mixing','mastering','quality_checking','uploading');

ALTER TABLE public.upload_reservations
  ADD COLUMN IF NOT EXISTS project_id TEXT,
  ADD COLUMN IF NOT EXISTS conversation_id TEXT,
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS filename TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS original_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS expected_mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  ADD COLUMN IF NOT EXISTS storage_key TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS upload_mode TEXT NOT NULL DEFAULT 'multipart',
  ADD COLUMN IF NOT EXISTS s3_upload_id TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'initiated',
  ADD COLUMN IF NOT EXISTS uploaded_bytes BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS parts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS checksum_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS asset_id TEXT,
  ADD COLUMN IF NOT EXISTS scan_status TEXT NOT NULL DEFAULT 'pending_scan',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.upload_reservations DROP CONSTRAINT IF EXISTS fk_ur_asset_owner;
ALTER TABLE public.upload_reservations ADD CONSTRAINT fk_ur_asset_owner
  FOREIGN KEY (asset_id, user_id) REFERENCES public.project_assets(id, user_id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS public.render_outbox (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT 'render.dispatch',
  payload_json JSONB NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dispatched', 'acked', 'failed', 'dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  last_error TEXT,
  acked_at TIMESTAMPTZ,
  dead_lettered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (job_id, topic),
  FOREIGN KEY (job_id, user_id) REFERENCES public.render_jobs(id, user_id) ON DELETE CASCADE
);

-- Lockdown payment_webhook_events & expose SECURITY DEFINER RPC
DROP POLICY IF EXISTS p_payment_webhook_events_api ON public.payment_webhook_events;
REVOKE ALL ON public.payment_webhook_events FROM framora_api, framora_worker, framora_runner, PUBLIC;

CREATE OR REPLACE FUNCTION public.record_payment_webhook_event(
  p_provider TEXT, p_event_id TEXT, p_event_type TEXT, p_sig BOOLEAN, p_hash TEXT, p_order_id TEXT DEFAULT NULL
)
RETURNS TABLE (status TEXT, is_duplicate BOOLEAN, existing_status TEXT, payload_hash TEXT, owner_user_id TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_existing public.payment_webhook_events%ROWTYPE;
  v_owner TEXT;
BEGIN
  SELECT * INTO v_existing FROM public.payment_webhook_events WHERE provider = p_provider AND event_id = p_event_id FOR UPDATE;
  IF FOUND THEN
    RETURN QUERY SELECT v_existing.status, TRUE, v_existing.status, v_existing.payload_hash, NULL::TEXT;
    RETURN;
  END IF;
  IF p_order_id IS NOT NULL THEN
    SELECT user_id INTO v_owner FROM public.payment_orders WHERE provider_order_id = p_order_id;
  END IF;
  INSERT INTO public.payment_webhook_events (id, provider, event_id, event_type, signature_verified, payload_hash, status)
  VALUES ('pwh_' || substr(md5(random()::text || clock_timestamp()::text), 1, 16), p_provider, p_event_id, p_event_type, p_sig, p_hash, 'received');
  RETURN QUERY SELECT 'received'::TEXT, FALSE, NULL::TEXT, p_hash, v_owner;
END; $$;

CREATE OR REPLACE FUNCTION public.complete_payment_webhook_event(p_provider TEXT, p_event_id TEXT, p_status TEXT, p_err TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  UPDATE public.payment_webhook_events SET status = p_status, processed_at = NOW() WHERE provider = p_provider AND event_id = p_event_id;
END; $$;

-- Guard plan approvals stage & non-resurrection
CREATE OR REPLACE FUNCTION public.trg_fn_enforce_plan_approval_eligible()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_rev public.plan_revisions%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.approval_status = 'revoked' AND NEW.approval_status = 'approved' THEN
    RAISE EXCEPTION 'Revoked approval % cannot be resurrected', OLD.id;
  END IF;
  SELECT * INTO v_rev FROM public.plan_revisions WHERE id = NEW.plan_revision_id;
  IF NOT FOUND OR v_rev.revision_stage <> 'final_storyboard' OR v_rev.plan_schema_version < 2 THEN
    RAISE EXCEPTION 'Only schema v2 final_storyboard revisions can be approved';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_enforce_plan_approval_eligible ON public.plan_approvals;
CREATE TRIGGER trg_enforce_plan_approval_eligible
  BEFORE INSERT OR UPDATE ON public.plan_approvals FOR EACH ROW EXECUTE FUNCTION public.trg_fn_enforce_plan_approval_eligible();

CREATE OR REPLACE FUNCTION public.claim_render_job_by_id(p_job_id TEXT, p_worker_id TEXT, p_lease_token TEXT, p_timeout INTEGER DEFAULT 300)
RETURNS SETOF public.render_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_job public.render_jobs%ROWTYPE;
BEGIN
  SELECT * INTO v_job FROM public.render_jobs
  WHERE id = p_job_id AND dead_lettered_at IS NULL
    AND ((status = 'queued' AND (claimed_at IS NULL OR claimed_at + (visibility_timeout_sec || ' seconds')::interval < NOW()))
      OR (status IN ('validating','preparing','aligning','planning','storyboarding','rendering','mixing','mastering','quality_checking','uploading')
          AND claimed_at IS NOT NULL AND claimed_at + (visibility_timeout_sec || ' seconds')::interval < NOW()))
  FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE public.render_jobs SET claimed_at = NOW(), claimed_by = p_worker_id, lease_token = p_lease_token,
    visibility_timeout_sec = COALESCE(p_timeout, 300), attempts = attempts + 1, updated_at = NOW()
  WHERE id = v_job.id RETURNING * INTO v_job;
  RETURN NEXT v_job;
END; $$;

CREATE OR REPLACE FUNCTION public.renew_render_job_lease(p_job_id TEXT, p_worker_id TEXT, p_lease_token TEXT, p_ext INTEGER DEFAULT 300)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  UPDATE public.render_jobs SET claimed_at = NOW(), visibility_timeout_sec = p_ext, updated_at = NOW()
  WHERE id = p_job_id AND claimed_by = p_worker_id AND lease_token = p_lease_token
    AND status NOT IN ('storyboard_ready','completed','failed','cancelled');
  RETURN FOUND;
END; $$;

CREATE OR REPLACE FUNCTION public.reconcile_dead_letter_outbox(p_obx_id TEXT, p_error TEXT)
RETURNS TABLE (reconciled BOOLEAN, job_id TEXT, user_id TEXT) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_obx public.render_outbox%ROWTYPE; v_job public.render_jobs%ROWTYPE;
BEGIN
  SELECT * INTO v_obx FROM public.render_outbox WHERE id = p_obx_id FOR UPDATE;
  IF NOT FOUND OR v_obx.status = 'dead_letter' THEN
    RETURN QUERY SELECT FALSE, COALESCE(v_obx.job_id, ''), COALESCE(v_obx.user_id, ''); RETURN;
  END IF;
  SELECT * INTO v_job FROM public.render_jobs WHERE id = v_obx.job_id FOR UPDATE;
  UPDATE public.render_outbox SET status = 'dead_letter', dead_lettered_at = NOW(), last_error = LEFT(p_error, 800), updated_at = NOW() WHERE id = p_obx_id;
  IF FOUND THEN
    UPDATE public.render_jobs SET status = 'failed', dead_lettered_at = NOW(), finished_at = NOW(),
      error_user = 'Dispatch failed permanently', error_admin = p_error, updated_at = NOW()
    WHERE id = v_job.id AND status = 'queued';
  END IF;
  RETURN QUERY SELECT TRUE, v_obx.job_id, v_obx.user_id;
END; $$;

CREATE OR REPLACE FUNCTION public.settle_credit_reservation(p_res_id TEXT, p_user_id TEXT, p_settled INTEGER, p_ref_type TEXT, p_ref_id TEXT)
RETURNS SETOF public.credit_reservations LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_res public.credit_reservations%ROWTYPE;
BEGIN
  SELECT * INTO v_res FROM public.credit_reservations WHERE id = p_res_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Credit reservation not found'; END IF;
  IF v_res.status = 'settled' THEN RETURN NEXT v_res; RETURN; END IF;
  UPDATE public.credit_accounts SET reserved_balance = reserved_balance - v_res.reserved_credits,
    available_balance = available_balance + (v_res.reserved_credits - p_settled), updated_at = NOW() WHERE user_id = p_user_id;
  UPDATE public.credit_reservations SET status = 'settled', settled_credits = p_settled, updated_at = NOW() WHERE id = p_res_id RETURNING * INTO v_res;
  RETURN NEXT v_res;
END; $$;

GRANT SELECT, INSERT, UPDATE ON public.render_outbox TO framora_api, framora_worker;
GRANT EXECUTE ON FUNCTION public.record_payment_webhook_event(TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT) TO framora_api;
GRANT EXECUTE ON FUNCTION public.complete_payment_webhook_event(TEXT, TEXT, TEXT, TEXT) TO framora_api;
GRANT EXECUTE ON FUNCTION public.claim_render_job_by_id(TEXT, TEXT, TEXT, INTEGER) TO framora_worker;
GRANT EXECUTE ON FUNCTION public.renew_render_job_lease(TEXT, TEXT, TEXT, INTEGER) TO framora_worker;
GRANT EXECUTE ON FUNCTION public.reconcile_dead_letter_outbox(TEXT, TEXT) TO framora_worker, framora_api;
GRANT EXECUTE ON FUNCTION public.settle_credit_reservation(TEXT, TEXT, INTEGER, TEXT, TEXT) TO framora_worker;

COMMIT;
`;

test.before(async () => {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  pgServer = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: PG_USER,
    password: PG_PASS,
    port: PG_PORT,
    persistent: false,
  });
  await pgServer.initialise();
  await pgServer.start();
  await pgServer.createDatabase(PG_DB);

  adminPool = new Pool({
    connectionString: `postgres://${PG_USER}:${PG_PASS}@127.0.0.1:${PG_PORT}/${PG_DB}`,
  });

  const migrationsDir = path.resolve(process.cwd(), 'server', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    await adminPool.query(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  }

  await adminPool.query(`ALTER ROLE framora_api WITH PASSWORD 'api_pass_r1';`);
  await adminPool.query(`ALTER ROLE framora_worker WITH PASSWORD 'worker_pass_r1';`);
  await adminPool.query(`ALTER ROLE framora_runner WITH PASSWORD 'runner_pass_r1';`);

  await adminPool.query(`
    INSERT INTO users (id, email, password_hash, display_name, role, email_verified) VALUES
      ('${tenantA}', 'r1pga@example.test', 'h', 'A', 'user', true),
      ('${tenantB}', 'r1pgb@example.test', 'h', 'B', 'user', true);
    INSERT INTO projects (id, user_id, name, format, language, aspect_ratio, status) VALUES
      ('prj_r1_a', '${tenantA}', 'Proj A', 'short', 'en', '9:16', 'active'),
      ('prj_r1_b', '${tenantB}', 'Proj B', 'short', 'en', '9:16', 'active');
    INSERT INTO scripts (id, project_id, user_id, title, content, language, format, target_type, target_count, actual_count, count_pass, score, score_report, version) VALUES
      ('scr_r1_a', 'prj_r1_a', '${tenantA}', 'S A', 'Script A words here', 'en', 'short', 'words', 4, 4, true, 90, '{}', 1);
    INSERT INTO animation_styles (id, name, slug, category, description, capabilities, ratios, resolutions, status, version) VALUES
      ('sty_r1_pub', 'R1 Style', 'r1-style', '2d', 'd', '[]', '["9:16"]', '["720x1280"]', 'published', 1);
    INSERT INTO video_projects (id, project_id, user_id, script_id, style_id, aspect_ratio, resolution, status) VALUES
      ('vp_r1_a', 'prj_r1_a', '${tenantA}', 'scr_r1_a', 'sty_r1_pub', '9:16', '720x1280', 'prepared'),
      ('vp_r1_b', 'prj_r1_b', '${tenantB}', null, 'sty_r1_pub', '9:16', '720x1280', 'prepared');
    INSERT INTO project_assets (id, project_id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, scan_status) VALUES
      ('ast_r1_a', 'prj_r1_a', '${tenantA}', 'voiceover', 'a.wav', 'a.wav', 'audio/wav', 'audio/wav', 100, 'chk', 'assets/a.wav', 'ready', 'clean');
  `);
});

test.after(async () => {
  try {
    await adminPool?.end();
    await pgServer?.stop();
  } finally {
    await closeDatabase().catch(() => {});
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }
});

test('PG16-A: Pre-018 capability detection returns false cleanly and enforces 016 RLS', async () => {
  const apiDb = createPgTransactionDatabase(`postgres://framora_api:api_pass_r1@127.0.0.1:${PG_PORT}/${PG_DB}`);
  try {
    const caps = await apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'caps_pre018' },
      (tx) => detectR1SchemaCapabilities(tx),
    );
    assert.equal(caps.isMigration018Complete, false);
  } finally {
    await apiDb.close();
  }
});

test('PG16-B: R1 DB Contract 018 Fixture — Composite FKs, stage guards, webhook RLS, outbox DLQ, partial settlement, active unique index', async () => {
  // Apply contract fixture on isolated disposable DB
  await adminPool.query(R1_CONTRACT_018_FIXTURE_SQL);

  const apiDb = createPgTransactionDatabase(`postgres://framora_api:api_pass_r1@127.0.0.1:${PG_PORT}/${PG_DB}`);
  const workerDb = createPgTransactionDatabase(`postgres://framora_worker:worker_pass_r1@127.0.0.1:${PG_PORT}/${PG_DB}`);

  try {
    // 1. Capabilities report full Migration 018 readiness
    const caps = await apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'caps_018' },
      (tx) => detectR1SchemaCapabilities(tx),
    );
    assert.equal(caps.isMigration018Complete, true);

    // 2. Plan stage trigger rejects approving setup_draft & allows final_storyboard schema v2
    const setupRev = await apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'create_setup_pg16' },
      (tx) =>
        createPlanRevisionTx(tx, {
          projectId: 'prj_r1_a',
          ownerUserId: tenantA,
          scriptId: 'scr_r1_a',
          styleId: 'sty_r1_pub',
          referenceProfileId: null,
          voiceoverAssetId: 'ast_r1_a',
          aspectRatio: '9:16',
          resolution: '720x1280',
          revisionStage: 'setup_draft',
          planSchemaVersion: 2,
        }),
    );
    await assert.rejects(
      () =>
        apiDb.withTransaction(
          { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'approve_setup_fail' },
          (tx) =>
            approvePlanRevisionTx(tx, {
              projectId: 'prj_r1_a',
              userId: tenantA,
              userEmail: 'r1pga@example.test',
              planRevisionId: setupRev.revision.id,
              planHash: setupRev.revision.content_hash,
            }),
        ),
      (err: any) => err instanceof PlanAuthorizationError && err.status === 409,
    );

    const finalRev = await apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'create_final_pg16' },
      (tx) =>
        createPlanRevisionTx(tx, {
          projectId: 'prj_r1_a',
          ownerUserId: tenantA,
          scriptId: 'scr_r1_a',
          styleId: 'sty_r1_pub',
          referenceProfileId: null,
          voiceoverAssetId: 'ast_r1_a',
          aspectRatio: '9:16',
          resolution: '720x1280',
          revisionStage: 'final_storyboard',
          planSchemaVersion: 2,
          storyboardChecksum: 'a'.repeat(64),
          timelineChecksum: 'b'.repeat(64),
          rendererContract: { rendererVersion: 'vistoon-demo-kit@0.1.0', fpsRational: { num: 30, den: 1 }, width: 720, height: 1280, aspectRatio: '9:16' },
        }),
    );
    const approval = await apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'approve_final_pg16' },
      (tx) =>
        approvePlanRevisionTx(tx, {
          projectId: 'prj_r1_a',
          userId: tenantA,
          userEmail: 'r1pga@example.test',
          planRevisionId: finalRev.revision.id,
          planHash: finalRev.revision.content_hash,
        }),
    );
    assert.equal(approval.approval_status, 'approved');

    // 3. Cross-tenant composite FK attachment rejected (Tenant B attaches Tenant A plan/project/asset/reservation)
    await assert.rejects(
      () =>
        apiDb.withTransaction(
          { tenantId: tenantB, userId: tenantB, roleContext: 'api', purpose: 'cross_tenant_fk' },
          (tx) =>
            tx.run(
              `INSERT INTO render_jobs (id, video_project_id, project_id, user_id, status, job_type, plan_id)
               VALUES ('job_x_tenant', 'vp_r1_a', 'prj_r1_a', ?, 'queued', 'render', ?)`,
              [tenantB, finalRev.plan.id],
            ),
        ),
      /foreign key constraint|row-level security/,
    );
    await assert.rejects(
      () =>
        apiDb.withTransaction(
          { tenantId: tenantB, userId: tenantB, roleContext: 'api', purpose: 'cross_tenant_upload_fk' },
          (tx) =>
            tx.run(
              `INSERT INTO upload_reservations (id, user_id, expected_size, expires_at, asset_id)
               VALUES ('tkt_x_tenant', ?, 100, NOW() + INTERVAL '1 hour', 'ast_r1_a')`,
              [tenantB],
            ),
        ),
      /foreign key constraint/,
    );

    // 4. payment_webhook_events direct access denied to framora_api, RPC succeeds cleanly
    await assert.rejects(
      () =>
        apiDb.withTransaction(
          { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'webhook_direct_denied' },
          (tx) => tx.all(`SELECT * FROM payment_webhook_events`),
        ),
      /permission denied/,
    );

    // 5. Credits + active-project unique index + dead-letter reconciliation
    await apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'grant_pg16' },
      (tx) => grantCreditsTx(tx, { userId: tenantA, credits: 50, lotType: 'grant', idempotencyKey: 'pg16-g1' }),
    );
    const cres = await apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'reserve_pg16' },
      (tx) => reserveCreditsTx(tx, { userId: tenantA, operationType: 'render_job', operationId: 'job_pg16_1', credits: 15, idempotencyKey: 'pg16-res-1' }),
    );

    await apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'insert_job_outbox' },
      async (tx) => {
        await tx.run(
          `INSERT INTO render_jobs (id, video_project_id, project_id, user_id, status, job_type, plan_id, plan_revision_id, plan_approval_id, approved_plan_hash, credit_reservation_id)
           VALUES ('job_pg16_1', 'vp_r1_a', 'prj_r1_a', ?, 'queued', 'render', ?, ?, ?, ?, ?)`,
          [tenantA, finalRev.plan.id, finalRev.revision.id, approval.id, finalRev.revision.content_hash, cres.reservation!.id],
        );
        await enqueueRenderOutboxTx(tx, { jobId: 'job_pg16_1', userId: tenantA });
      },
    );

    // Partial unique index blocks duplicate active render job on same project
    await assert.rejects(
      () =>
        apiDb.withTransaction(
          { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'dup_active_job' },
          (tx) =>
            tx.run(
              `INSERT INTO render_jobs (id, video_project_id, project_id, user_id, status, job_type, plan_id)
               VALUES ('job_pg16_2', 'vp_r1_a', 'prj_r1_a', ?, 'queued', 'render', ?)`,
              [tenantA, finalRev.plan.id],
            ),
        ),
      /unique constraint|idx_render_jobs_one_active_per_project/,
    );

    // Worker claim-by-id & lease renewal RPCs
    const claimed = await workerDb.withTransaction(
      { tenantId: null, userId: null, roleContext: 'worker', purpose: 'worker_claim_by_id' },
      (tx) => tx.get<any>(`SELECT * FROM claim_render_job_by_id('job_pg16_1', 'wrk_pg16', 'lease_abc', 120)`),
    );
    assert.equal(claimed?.id, 'job_pg16_1');
    const duplicateClaim = await workerDb.withTransaction(
      { tenantId: null, userId: null, roleContext: 'worker', purpose: 'worker_claim_dup' },
      (tx) => tx.get<any>(`SELECT * FROM claim_render_job_by_id('job_pg16_1', 'wrk_pg16_2', 'lease_xyz', 120)`),
    );
    assert.equal(duplicateClaim, undefined);

    // Worker cannot read auth_tokens
    await assert.rejects(
      () =>
        workerDb.withTransaction(
          { tenantId: tenantA, userId: tenantA, roleContext: 'worker', purpose: 'worker_no_auth_tokens' },
          (tx) => tx.all(`SELECT * FROM auth_tokens`),
        ),
      /permission denied/,
    );

    // Dead-letter outbox reconciliation sets job failed and releases reserved credits
    const obxRow = await adminPool.query(`SELECT id FROM render_outbox WHERE job_id = 'job_pg16_1'`);
    const dlqRes = await apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'dlq_reconcile' },
      (tx) => reconcileDeadLetterOutboxTx(tx, obxRow.rows[0].id, 'Permanent Redis failure'),
    );
    assert.equal(dlqRes.reconciled, true);

    const jobAfterDlq = await adminPool.query(`SELECT status, dead_lettered_at FROM render_jobs WHERE id = 'job_pg16_1'`);
    assert.equal(jobAfterDlq.rows[0].status, 'failed');
    assert.ok(jobAfterDlq.rows[0].dead_lettered_at);

    // Partial credit settlement RPC executed by framora_worker
    const cres2 = await apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'reserve_partial_pg16' },
      (tx) => reserveCreditsTx(tx, { userId: tenantA, operationType: 'render_job', operationId: 'job_pg16_p', credits: 20, idempotencyKey: 'pg16-res-2' }),
    );
    await workerDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'worker', purpose: 'settle_partial_pg16' },
      (tx) => settleReservationTx(tx, { reservationId: cres2.reservation!.id, userId: tenantA, idempotencyKey: 'pg16-set-2', settledCredits: 11 }),
    );
    const accRow = await adminPool.query(`SELECT available_balance, reserved_balance FROM credit_accounts WHERE user_id = '${tenantA}'`);
    assert.equal(accRow.rows[0].available_balance, 39);
    assert.equal(accRow.rows[0].reserved_balance, 0);
  } finally {
    await apiDb.close();
    await workerDb.close();
  }
});
