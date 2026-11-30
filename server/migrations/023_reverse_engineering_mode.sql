-- FRAMORA Schema Migration 023: Reverse Engineering Mode & Security Blockers Remediation
-- Adds Reverse Engineering third composer mode, multi-video reference sets,
-- immutable Edit AST style profile revisions, 10s 9:16 previews, prompt-to-diff proposals,
-- personal video templates, optional curated public submissions, and B-01 trigger hardening.

BEGIN;

-- 1. Harden B-01 style publication triggers against case-bypass and unsafe INSERTs
ALTER TABLE public.animation_styles
  ADD COLUMN IF NOT EXISTS style_origin TEXT NOT NULL DEFAULT 'skill_package'
    CHECK (style_origin IN ('skill_package', 'reverse_engineering')),
  ADD COLUMN IF NOT EXISTS source_re_submission_id TEXT;

CREATE OR REPLACE FUNCTION trg_fn_protect_style_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_matching_run_id TEXT;
  v_norm_status TEXT;
  v_old_status TEXT;
  v_sub RECORD;
BEGIN
  v_norm_status := UPPER(COALESCE(NEW.status, ''));
  IF TG_OP = 'INSERT' THEN
    IF v_norm_status IN ('VERIFIED', 'PUBLISHED') OR NEW.published = TRUE THEN
      RAISE EXCEPTION 'Direct INSERT with VERIFIED/PUBLISHED status rejected on animation_styles';
    END IF;
    RETURN NEW;
  END IF;

  v_old_status := UPPER(COALESCE(OLD.status, ''));

  IF v_norm_status = 'VERIFIED' THEN
    IF COALESCE(NEW.style_origin, 'skill_package') = 'reverse_engineering' THEN
      SELECT sub.* INTO v_sub
      FROM re_style_submissions sub
      JOIN re_style_previews prev ON prev.id = sub.preview_id
      WHERE sub.id = NEW.source_re_submission_id
        AND sub.status IN ('verified', 'approved_published')
        AND sub.rights_attested = TRUE
        AND sub.original_demo_verified = TRUE
        AND prev.qa_passed = TRUE
        AND prev.target_duration_sec = 10
        AND prev.aspect_ratio = '9:16'
        AND NEW.verified_package_hash = sub.style_profile_revision_id
        AND NEW.verified_adapter_hash = sub.style_content_hash
      LIMIT 1;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Direct write to VERIFIED rejected: reverse-engineered style requires verified submission and passing 10s 9:16 original-demo QA';
      END IF;
    ELSE
      SELECT tr.id INTO v_matching_run_id
      FROM style_test_runs tr
      JOIN animation_skills sk ON (sk.id = NEW.skill_package_id OR sk.id = NEW.skill_id)
      JOIN style_adapters ad ON ad.id = NEW.current_adapter_id
      WHERE tr.style_id = NEW.id
        AND tr.status = 'passed'
        AND tr.isolation_type IN ('container', 'microvm')
        AND tr.output_asset_id IS NOT NULL
        AND tr.package_hash = sk.checksum
        AND tr.adapter_hash = ad.adapter_hash
        AND (NEW.test_run_id IS NULL OR tr.id = NEW.test_run_id)
      ORDER BY tr.created_at DESC
      LIMIT 1;

      IF v_matching_run_id IS NULL THEN
        RAISE EXCEPTION 'Direct write to VERIFIED rejected: requires a passing isolated container test run matching current package and adapter hashes';
      END IF;

      IF NEW.test_run_id IS NULL THEN
        NEW.test_run_id := v_matching_run_id;
      END IF;
    END IF;
    NEW.status := 'VERIFIED';
  END IF;

  IF v_norm_status = 'PUBLISHED' OR NEW.published = TRUE THEN
    IF v_old_status NOT IN ('VERIFIED', 'PUBLISHED', 'UNPUBLISHED') THEN
      RAISE EXCEPTION 'Direct write to PUBLISHED rejected: style must be VERIFIED first';
    END IF;
    IF NEW.verified_at IS NULL OR NEW.verified_package_hash IS NULL OR NEW.verified_adapter_hash IS NULL THEN
      RAISE EXCEPTION 'Direct write to PUBLISHED rejected: style is not verified';
    END IF;
    IF COALESCE(NEW.style_origin, 'skill_package') = 'skill_package' AND NEW.current_adapter_hash IS NOT NULL AND NEW.verified_adapter_hash != NEW.current_adapter_hash THEN
      RAISE EXCEPTION 'Direct write to PUBLISHED rejected: verified adapter hash is stale';
    END IF;
    NEW.status := 'PUBLISHED';
    NEW.published := TRUE;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION transition_style_status(
  p_style_id TEXT,
  p_new_status TEXT,
  p_actor_id TEXT,
  p_actor_email TEXT DEFAULT 'admin@framora.internal',
  p_reason TEXT DEFAULT ''
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_style RECORD;
  v_target TEXT;
BEGIN
  SELECT * INTO v_style FROM animation_styles WHERE id = p_style_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Style not found: %', p_style_id;
  END IF;

  v_target := UPPER(COALESCE(p_new_status, ''));
  IF UPPER(COALESCE(v_style.status, '')) = v_target THEN
    RETURN;
  END IF;

  IF v_target = 'VERIFIED' THEN
    RAISE EXCEPTION 'Status VERIFIED cannot be transitioned manually; execute verify_style() with an isolated test run';
  END IF;

  IF v_target = 'PUBLISHED' THEN
    IF UPPER(COALESCE(v_style.status, '')) NOT IN ('VERIFIED', 'UNPUBLISHED') THEN
      RAISE EXCEPTION 'Style cannot be PUBLISHED from %: must be VERIFIED first', v_style.status;
    END IF;
    IF v_style.verified_at IS NULL OR v_style.verified_package_hash IS NULL OR v_style.verified_adapter_hash IS NULL THEN
      RAISE EXCEPTION 'Style lacks verified attestation hashes; publication rejected';
    END IF;

    UPDATE animation_styles
    SET status = 'PUBLISHED',
        published = TRUE,
        published_at = NOW(),
        updated_at = NOW()
    WHERE id = p_style_id;
  ELSIF v_target = 'UNPUBLISHED' THEN
    IF UPPER(COALESCE(v_style.status, '')) != 'PUBLISHED' THEN
      RAISE EXCEPTION 'Only PUBLISHED styles can be transitioned to UNPUBLISHED';
    END IF;

    UPDATE animation_styles
    SET status = 'UNPUBLISHED',
        published = FALSE,
        updated_at = NOW()
    WHERE id = p_style_id;
  ELSE
    UPDATE animation_styles
    SET status = p_new_status,
        published = FALSE,
        updated_at = NOW()
    WHERE id = p_style_id;
  END IF;

  INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
  VALUES (
    'aud_' || substr(md5(random()::text || clock_timestamp()::text), 1, 24),
    p_actor_id,
    p_actor_email,
    'style.status_transition',
    'style',
    p_style_id,
    jsonb_build_object('from_status', v_style.status, 'to_status', p_new_status, 'reason', p_reason),
    NOW()
  );
END;
$$;

CREATE OR REPLACE FUNCTION verify_re_style_submission(
  p_style_id TEXT,
  p_submission_id TEXT,
  p_actor_id TEXT,
  p_actor_email TEXT DEFAULT 'admin@framora.internal'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_sub RECORD;
  v_prev RECORD;
BEGIN
  SELECT * INTO v_sub FROM re_style_submissions WHERE id = p_submission_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found: %', p_submission_id;
  END IF;
  IF v_sub.rights_attested IS NOT TRUE OR v_sub.original_demo_verified IS NOT TRUE THEN
    RAISE EXCEPTION 'Submission % missing rights attestation or original demo verification', p_submission_id;
  END IF;

  SELECT * INTO v_prev FROM re_style_previews WHERE id = v_sub.preview_id;
  IF NOT FOUND OR v_prev.qa_passed IS NOT TRUE OR v_prev.target_duration_sec != 10 OR v_prev.aspect_ratio != '9:16' THEN
    RAISE EXCEPTION 'Submission % lacks a passing 10s 9:16 original-demo QA preview', p_submission_id;
  END IF;

  UPDATE re_style_submissions
  SET status = 'verified',
      animation_style_id = p_style_id,
      reviewer_id = p_actor_id,
      reviewed_at = NOW(),
      updated_at = NOW()
  WHERE id = p_submission_id;

  UPDATE animation_styles
  SET status = 'VERIFIED',
      verified_at = NOW(),
      verified_package_hash = v_sub.style_profile_revision_id,
      verified_adapter_hash = v_sub.style_content_hash,
      source_re_submission_id = p_submission_id,
      style_origin = 'reverse_engineering',
      updated_at = NOW()
  WHERE id = p_style_id;

  INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
  VALUES (
    'aud_' || substr(md5(random()::text || clock_timestamp()::text), 1, 24),
    p_actor_id,
    p_actor_email,
    're.style_verified_for_catalog',
    'style',
    p_style_id,
    jsonb_build_object('submission_id', p_submission_id, 'revision_id', v_sub.style_profile_revision_id, 'content_hash', v_sub.style_content_hash),
    NOW()
  );
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
    GRANT EXECUTE ON FUNCTION verify_re_style_submission(TEXT, TEXT, TEXT, TEXT) TO framora_api;
  END IF;
END $$;

-- 2. Third Composer Mode ('reverse_engineering') & access flags
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS reverse_engineering_mode_enabled BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
DECLARE
  c_name TEXT;
BEGIN
  FOR c_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.conversations'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%active_composer_mode%'
  LOOP
    EXECUTE format('ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS %I', c_name);
  END LOOP;
END $$;

ALTER TABLE public.conversations
  ADD CONSTRAINT conversations_active_composer_mode_check
  CHECK (active_composer_mode IN ('general', 'create', 'edit', 'reverse_engineering'));

DO $$
DECLARE
  c_name TEXT;
BEGIN
  FOR c_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.cm_orchestrator_sessions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%active_mode%'
  LOOP
    EXECUTE format('ALTER TABLE public.cm_orchestrator_sessions DROP CONSTRAINT IF EXISTS %I', c_name);
  END LOOP;
END $$;

ALTER TABLE public.cm_orchestrator_sessions
  ADD CONSTRAINT cm_orchestrator_sessions_active_mode_check
  CHECK (active_mode IN ('general', 'create', 'edit', 'reverse_engineering'));

DO $$
DECLARE
  c_name TEXT;
BEGIN
  FOR c_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.em_orchestrator_sessions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%active_mode%'
  LOOP
    EXECUTE format('ALTER TABLE public.em_orchestrator_sessions DROP CONSTRAINT IF EXISTS %I', c_name);
  END LOOP;
END $$;

ALTER TABLE public.em_orchestrator_sessions
  ADD CONSTRAINT em_orchestrator_sessions_active_mode_check
  CHECK (active_mode IN ('general', 'create', 'edit', 'reverse_engineering'));

INSERT INTO public.settings (key, value)
VALUES
  ('re_mode_internal_only', 'false'),
  ('re_mode_public_enabled', 'true'),
  ('re_mode_kill_switch', 'false'),
  ('re_public_catalog_enabled', 'true')
ON CONFLICT (key) DO NOTHING;

-- 3. Multi-Video Reference Analysis Sets, Sources, Jobs, Artifacts
CREATE TABLE IF NOT EXISTS public.re_analysis_sets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  conversation_id TEXT REFERENCES public.conversations(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  mode_goal TEXT NOT NULL DEFAULT 'extract_style' CHECK (mode_goal IN ('extract_style', 'build_template', 'style_and_template')),
  target_aspect_ratio TEXT NOT NULL DEFAULT '9:16' CHECK (target_aspect_ratio IN ('9:16', '16:9', '1:1', '4:5')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'queued', 'analyzing', 'completed', 'partial', 'failed', 'cancelled')),
  recurrence_report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  conflicts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  limitations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  capability_snapshot_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  active_style_profile_id TEXT,
  last_job_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.re_analysis_sources (
  id TEXT PRIMARY KEY,
  analysis_set_id TEXT NOT NULL REFERENCES public.re_analysis_sets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES public.project_assets(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL DEFAULT 0 CHECK (order_index >= 0),
  source_role TEXT NOT NULL DEFAULT 'overall' CHECK (source_role IN ('overall', 'pacing', 'color', 'typography', 'transitions', 'audio', 'camera')),
  filename TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes BIGINT NOT NULL DEFAULT 0,
  sha256_checksum TEXT NOT NULL DEFAULT '',
  duration_sec DOUBLE PRECISION,
  width INTEGER,
  height INTEGER,
  fps_num INTEGER,
  fps_den INTEGER,
  has_vfr BOOLEAN NOT NULL DEFAULT FALSE,
  rotation_deg INTEGER NOT NULL DEFAULT 0,
  stream_warnings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  technical_manifest_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  per_video_analysis_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  rights_attested_at TIMESTAMPTZ,
  scan_status TEXT NOT NULL DEFAULT 'pending_scan' CHECK (scan_status IN ('pending_scan', 'clean', 'infected', 'scan_failed')),
  analysis_status TEXT NOT NULL DEFAULT 'pending' CHECK (analysis_status IN ('pending', 'probed', 'analyzing', 'completed', 'failed', 'blocked')),
  error_code TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (analysis_set_id, asset_id)
);

CREATE TABLE IF NOT EXISTS public.re_analysis_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  analysis_set_id TEXT NOT NULL REFERENCES public.re_analysis_sets(id) ON DELETE CASCADE,
  style_profile_id TEXT,
  job_kind TEXT NOT NULL DEFAULT 'full_analysis' CHECK (job_kind IN ('full_analysis', 'preview_render', 'prompt_refinement')),
  idempotency_key TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'validating', 'extracting_media', 'analyzing_visual', 'analyzing_audio',
    'aggregating_set', 'compiling_ast', 'rendering_preview', 'verifying_qa',
    'completed', 'failed', 'cancelled'
  )),
  progress_pct INTEGER NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
  current_stage TEXT NOT NULL DEFAULT 'queued',
  worker_id TEXT,
  lease_token TEXT,
  lease_expires_at TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  cancel_requested BOOLEAN NOT NULL DEFAULT FALSE,
  credit_reservation_id TEXT REFERENCES public.credit_reservations(id) ON DELETE SET NULL,
  capability_snapshot_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  input_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_code TEXT,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_re_analysis_jobs_idemp
  ON public.re_analysis_jobs(user_id, idempotency_key)
  WHERE idempotency_key <> '';

CREATE TABLE IF NOT EXISTS public.re_analysis_artifacts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  analysis_set_id TEXT NOT NULL REFERENCES public.re_analysis_sets(id) ON DELETE CASCADE,
  source_id TEXT REFERENCES public.re_analysis_sources(id) ON DELETE CASCADE,
  job_id TEXT REFERENCES public.re_analysis_jobs(id) ON DELETE SET NULL,
  artifact_kind TEXT NOT NULL CHECK (artifact_kind IN (
    'contact_sheet', 'motion_strip', 'keyframe', 'waveform', 'shot_timeline',
    'preview_video', 'preview_storyboard', 'preview_poster', 'qa_report'
  )),
  storage_key TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  sha256 TEXT NOT NULL DEFAULT '',
  meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Private Style Profiles, Immutable Revisions, Previews, Prompt-to-Diff Proposals
CREATE TABLE IF NOT EXISTS public.re_style_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  analysis_set_id TEXT REFERENCES public.re_analysis_sets(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Reverse Engineered',
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'submitted_review', 'curated_public')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'preview_ready', 'submitted_for_review', 'approved_public', 'rejected', 'archived')),
  current_revision_id TEXT,
  approved_revision_id TEXT,
  latest_preview_id TEXT,
  published_style_id TEXT REFERENCES public.animation_styles(id) ON DELETE SET NULL,
  linked_em_recipe_id TEXT REFERENCES public.em_style_recipes(id) ON DELETE SET NULL,
  linked_ref_profile_id TEXT REFERENCES public.reference_profiles(id) ON DELETE SET NULL,
  tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.re_style_profile_revisions (
  id TEXT PRIMARY KEY,
  style_profile_id TEXT NOT NULL REFERENCES public.re_style_profiles(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  parent_revision_id TEXT,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  edit_ast_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  evidence_ledger_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  recurrence_report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  conflicts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  limitations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  diff_from_prev_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  expected_base_hash TEXT,
  content_hash TEXT NOT NULL,
  created_by_kind TEXT NOT NULL DEFAULT 'extraction' CHECK (created_by_kind IN ('extraction', 'ai_diff', 'manual_edit', 'restore')),
  prompt_text TEXT NOT NULL DEFAULT '',
  change_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (style_profile_id, revision_number)
);

CREATE TABLE IF NOT EXISTS public.re_style_previews (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  style_profile_id TEXT NOT NULL REFERENCES public.re_style_profiles(id) ON DELETE CASCADE,
  style_revision_id TEXT NOT NULL REFERENCES public.re_style_profile_revisions(id) ON DELETE CASCADE,
  revision_content_hash TEXT NOT NULL,
  demo_pack_id TEXT NOT NULL DEFAULT 'framora-demo-vertical-v1',
  aspect_ratio TEXT NOT NULL DEFAULT '9:16' CHECK (aspect_ratio = '9:16'),
  target_duration_sec INTEGER NOT NULL DEFAULT 10 CHECK (target_duration_sec = 10),
  measured_duration_sec DOUBLE PRECISION,
  renderer_version TEXT NOT NULL DEFAULT '',
  video_storage_key TEXT NOT NULL DEFAULT '',
  storyboard_storage_key TEXT NOT NULL DEFAULT '',
  poster_storage_key TEXT NOT NULL DEFAULT '',
  output_sha256 TEXT NOT NULL DEFAULT '',
  qa_report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  qa_passed BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'rendering', 'ready', 'failed')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.re_style_change_proposals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  style_profile_id TEXT NOT NULL REFERENCES public.re_style_profiles(id) ON DELETE CASCADE,
  base_revision_id TEXT NOT NULL REFERENCES public.re_style_profile_revisions(id) ON DELETE CASCADE,
  expected_base_hash TEXT NOT NULL,
  prompt_text TEXT NOT NULL,
  proposal_source TEXT NOT NULL DEFAULT 'deterministic_planner' CHECK (proposal_source IN ('deterministic_planner', 'ai_planner')),
  model_id TEXT NOT NULL DEFAULT 'deterministic',
  patch_ops_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  before_summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  after_summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  validation_errors_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'applied', 'rejected', 'stale', 'failed')),
  applied_revision_id TEXT REFERENCES public.re_style_profile_revisions(id) ON DELETE SET NULL,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

-- 5. Separate Personal Video Templates + Public Catalog Submissions
CREATE TABLE IF NOT EXISTS public.re_personal_video_templates (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE CASCADE,
  source_style_profile_id TEXT REFERENCES public.re_style_profiles(id) ON DELETE SET NULL,
  source_style_revision_id TEXT REFERENCES public.re_style_profile_revisions(id) ON DELETE SET NULL,
  source_style_hash TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  default_aspect_ratio TEXT NOT NULL DEFAULT '9:16' CHECK (default_aspect_ratio IN ('9:16', '16:9', '1:1', '4:5')),
  target_duration_sec INTEGER NOT NULL DEFAULT 30 CHECK (target_duration_sec >= 5 AND target_duration_sec <= 300),
  current_revision_id TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.re_personal_video_template_revisions (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL REFERENCES public.re_personal_video_templates(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  source_style_revision_id TEXT REFERENCES public.re_style_profile_revisions(id) ON DELETE SET NULL,
  source_style_hash TEXT NOT NULL DEFAULT '',
  slots_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  structure_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  compatibility_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_hash TEXT NOT NULL,
  change_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (template_id, revision_number)
);

CREATE TABLE IF NOT EXISTS public.re_style_submissions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  style_profile_id TEXT NOT NULL REFERENCES public.re_style_profiles(id) ON DELETE CASCADE,
  style_profile_revision_id TEXT NOT NULL REFERENCES public.re_style_profile_revisions(id) ON DELETE CASCADE,
  style_content_hash TEXT NOT NULL,
  preview_id TEXT REFERENCES public.re_style_previews(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Reverse Engineered',
  rights_attested BOOLEAN NOT NULL DEFAULT FALSE,
  original_demo_verified BOOLEAN NOT NULL DEFAULT FALSE,
  submission_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN (
    'pending_review', 'in_verification', 'verified', 'approved_published', 'changes_requested', 'rejected', 'withdrawn'
  )),
  animation_style_id TEXT REFERENCES public.animation_styles(id) ON DELETE SET NULL,
  reviewer_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  review_notes TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Immutability triggers on revisions (append-only)
CREATE OR REPLACE FUNCTION public.trg_fn_immutable_re_revisions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Reverse Engineering revision % rows are immutable (% prohibited)', TG_TABLE_NAME, TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_re_style_revisions ON public.re_style_profile_revisions;
CREATE TRIGGER trg_immutable_re_style_revisions
  BEFORE UPDATE OR DELETE ON public.re_style_profile_revisions
  FOR EACH ROW EXECUTE FUNCTION public.trg_fn_immutable_re_revisions();

DROP TRIGGER IF EXISTS trg_immutable_re_template_revisions ON public.re_personal_video_template_revisions;
CREATE TRIGGER trg_immutable_re_template_revisions
  BEFORE UPDATE OR DELETE ON public.re_personal_video_template_revisions
  FOR EACH ROW EXECUTE FUNCTION public.trg_fn_immutable_re_revisions();

-- 7. Indexes
CREATE INDEX IF NOT EXISTS idx_re_sets_user ON public.re_analysis_sets(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_re_sources_set ON public.re_analysis_sources(analysis_set_id, order_index);
CREATE INDEX IF NOT EXISTS idx_re_jobs_status ON public.re_analysis_jobs(status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_re_jobs_user ON public.re_analysis_jobs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_re_artifacts_set ON public.re_analysis_artifacts(analysis_set_id, artifact_kind);
CREATE INDEX IF NOT EXISTS idx_re_styles_user ON public.re_style_profiles(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_re_revs_style ON public.re_style_profile_revisions(style_profile_id, revision_number DESC);
CREATE INDEX IF NOT EXISTS idx_re_previews_style ON public.re_style_previews(style_profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_re_proposals_style ON public.re_style_change_proposals(style_profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_re_templates_user ON public.re_personal_video_templates(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_re_submissions_status ON public.re_style_submissions(status, created_at DESC);

-- 8. Strict tenant-pinned RLS + privilege isolation
DO $$
DECLARE
  t TEXT;
  tbls TEXT[] := ARRAY[
    're_analysis_sets',
    're_analysis_sources',
    're_analysis_jobs',
    're_analysis_artifacts',
    're_style_profiles',
    're_style_profile_revisions',
    're_style_previews',
    're_style_change_proposals',
    're_personal_video_templates',
    're_personal_video_template_revisions',
    're_style_submissions'
  ];
BEGIN
  FOREACH t IN ARRAY tbls LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);

    EXECUTE format('DROP POLICY IF EXISTS p_%s_owner ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS p_%s_api ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS p_%s_worker ON public.%I', t, t);

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
      EXECUTE format('ALTER TABLE public.%I OWNER TO framora_migration_owner', t);
      EXECUTE format('GRANT ALL ON public.%I TO framora_migration_owner', t);
      EXECUTE format('CREATE POLICY p_%s_owner ON public.%I TO framora_migration_owner USING (true) WITH CHECK (true)', t, t);
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
      EXECUTE format(
        'CREATE POLICY p_%s_api ON public.%I TO framora_api USING (public.app_role_context() IN (''admin'', ''system'') OR (public.app_role_context() = ''api'' AND user_id = public.app_current_tenant_id())) WITH CHECK (public.app_role_context() IN (''admin'', ''system'') OR (public.app_role_context() = ''api'' AND user_id = public.app_current_tenant_id()))',
        t, t
      );
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO framora_api', t);
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_worker') THEN
      EXECUTE format(
        'CREATE POLICY p_%s_worker ON public.%I TO framora_worker USING (public.app_role_context() IN (''worker'', ''system'') AND (public.app_current_tenant_id() IS NULL OR user_id = public.app_current_tenant_id())) WITH CHECK (public.app_role_context() IN (''worker'', ''system'') AND (public.app_current_tenant_id() IS NULL OR user_id = public.app_current_tenant_id()))',
        t, t
      );
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO framora_worker', t);
    END IF;

    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM service_role', t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_runner') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM framora_runner', t);
    END IF;
  END LOOP;
END $$;

INSERT INTO schema_migrations (version, applied_at)
VALUES ('023_reverse_engineering_mode', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
