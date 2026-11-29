-- FRAMORA Schema Migration 021: Edit Mode Execution (Immutable Manifests, Approvals, Edit DAG, Cache, Edit Jobs, Selection Timeline, Proposals, Exports)
BEGIN;

-- 1. Immutable Approved Editing Manifests & Revision-Bound Approvals (Modules I & J)
CREATE TABLE IF NOT EXISTS public.em_edit_manifests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  storyboard_id TEXT REFERENCES public.em_edit_storyboards(id) ON DELETE SET NULL,
  storyboard_revision_id TEXT NOT NULL REFERENCES public.em_edit_storyboard_revisions(id) ON DELETE CASCADE,
  style_recipe_id TEXT REFERENCES public.em_style_recipes(id) ON DELETE SET NULL,
  style_revision_id TEXT REFERENCES public.em_style_recipe_revisions(id) ON DELETE SET NULL,
  manifest_version TEXT NOT NULL DEFAULT '1.0',
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  resolution TEXT NOT NULL DEFAULT '720x1280',
  fps INTEGER NOT NULL DEFAULT 30,
  renderer_capabilities_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  operations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  caption_plan_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  audio_plan_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_asset_checksums_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  manifest_hash TEXT NOT NULL,
  is_immutable BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.em_manifest_approvals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  manifest_id TEXT NOT NULL REFERENCES public.em_edit_manifests(id) ON DELETE CASCADE,
  storyboard_revision_id TEXT NOT NULL REFERENCES public.em_edit_storyboard_revisions(id) ON DELETE CASCADE,
  manifest_hash TEXT NOT NULL,
  storyboard_hash TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('approved', 'superseded', 'revoked')),
  approved_by_email TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Edit Dependency DAG & SHA-256 Node Cache (Modules J & P)
CREATE TABLE IF NOT EXISTS public.em_edit_graphs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  manifest_id TEXT NOT NULL REFERENCES public.em_edit_manifests(id) ON DELETE CASCADE,
  manifest_hash TEXT NOT NULL,
  graph_hash TEXT NOT NULL,
  nodes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  execution_order_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'compiled' CHECK (status IN ('compiled', 'running', 'completed', 'partial_failed', 'failed', 'invalidated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.em_edit_node_cache (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  node_type TEXT NOT NULL,
  node_version TEXT NOT NULL DEFAULT '1',
  input_fingerprint TEXT NOT NULL,
  output_storage_key TEXT NOT NULL DEFAULT '',
  output_checksum TEXT NOT NULL DEFAULT '',
  output_meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, project_id, node_type, node_version, input_fingerprint)
);

-- 3. Durable Edit Execution Jobs, Technical & Editorial QA, Verified Drafts (Modules J, K, L, M, N)
CREATE TABLE IF NOT EXISTS public.em_edit_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  manifest_id TEXT NOT NULL REFERENCES public.em_edit_manifests(id) ON DELETE CASCADE,
  approval_id TEXT NOT NULL REFERENCES public.em_manifest_approvals(id) ON DELETE CASCADE,
  graph_id TEXT NOT NULL REFERENCES public.em_edit_graphs(id) ON DELETE CASCADE,
  job_kind TEXT NOT NULL DEFAULT 'full_edit' CHECK (job_kind IN ('full_edit', 'selective_reedit', 'repurpose_shorts', 'qa_repair')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'validating', 'preparing', 'processing_nodes', 'composing',
    'mixing', 'mastering', 'qa_checking', 'uploading', 'verified_draft', 'failed', 'cancelled'
  )),
  progress_pct INTEGER NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
  current_stage TEXT NOT NULL DEFAULT 'queued',
  worker_id TEXT,
  lease_token TEXT,
  repair_attempts INTEGER NOT NULL DEFAULT 0,
  affected_node_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  cached_node_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  output_asset_id TEXT REFERENCES public.project_assets(id) ON DELETE SET NULL,
  output_storage_key TEXT NOT NULL DEFAULT '',
  output_checksum TEXT NOT NULL DEFAULT '',
  output_duration_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
  technical_qa_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  editorial_qa_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  qa_passed BOOLEAN NOT NULL DEFAULT FALSE,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- 4. Selection-Focused Timeline & Reversible Chat Edit Proposals (Modules N, O, P, Q)
CREATE TABLE IF NOT EXISTS public.em_timelines (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  edit_job_id TEXT REFERENCES public.em_edit_jobs(id) ON DELETE SET NULL,
  manifest_id TEXT REFERENCES public.em_edit_manifests(id) ON DELETE SET NULL,
  current_revision_id TEXT,
  fps INTEGER NOT NULL DEFAULT 30,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  resolution TEXT NOT NULL DEFAULT '720x1280',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.em_timeline_revisions (
  id TEXT PRIMARY KEY,
  timeline_id TEXT NOT NULL REFERENCES public.em_timelines(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  parent_revision_id TEXT,
  applied_proposal_id TEXT,
  source_job_id TEXT REFERENCES public.em_edit_jobs(id) ON DELETE SET NULL,
  tracks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  clips_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  markers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  captions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  operations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  edit_source TEXT NOT NULL DEFAULT 'initialized' CHECK (edit_source IN ('initialized', 'composer_proposal', 'undo', 'redo', 'restore', 'repurpose')),
  summary TEXT NOT NULL DEFAULT '',
  content_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (timeline_id, revision_number)
);

CREATE TABLE IF NOT EXISTS public.em_edit_proposals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  timeline_id TEXT NOT NULL REFERENCES public.em_timelines(id) ON DELETE CASCADE,
  base_revision_id TEXT NOT NULL REFERENCES public.em_timeline_revisions(id) ON DELETE CASCADE,
  target_selection_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  instruction TEXT NOT NULL,
  operations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  inverse_operations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  estimated_affected_nodes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  conflict_warnings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'applied', 'reverted', 'rejected')),
  resulting_revision_id TEXT REFERENCES public.em_timeline_revisions(id) ON DELETE SET NULL,
  resulting_job_id TEXT REFERENCES public.em_edit_jobs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  applied_at TIMESTAMPTZ
);

-- 5. 9-Platform Social Exports (Module S)
CREATE TABLE IF NOT EXISTS public.em_platform_exports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  edit_job_id TEXT REFERENCES public.em_edit_jobs(id) ON DELETE SET NULL,
  timeline_revision_id TEXT REFERENCES public.em_timeline_revisions(id) ON DELETE SET NULL,
  platform TEXT NOT NULL CHECK (platform IN (
    'youtube', 'youtube_shorts', 'instagram_reels', 'tiktok',
    'facebook', 'linkedin', 'pinterest', 'snapchat', 'x'
  )),
  config_version TEXT NOT NULL DEFAULT '2026.1',
  aspect_ratio TEXT NOT NULL,
  resolution TEXT NOT NULL,
  max_duration_sec INTEGER NOT NULL DEFAULT 60,
  title_safe_zone_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  caption_safe_zone_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  crop_strategy TEXT NOT NULL DEFAULT 'smart_center',
  trim_start_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
  trim_end_sec DOUBLE PRECISION,
  output_asset_id TEXT REFERENCES public.project_assets(id) ON DELETE SET NULL,
  output_storage_key TEXT NOT NULL DEFAULT '',
  output_checksum TEXT NOT NULL DEFAULT '',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  qa_report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_em_manifests_project ON public.em_edit_manifests(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_em_jobs_project ON public.em_edit_jobs(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_em_timelines_project ON public.em_timelines(project_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_em_proposals_timeline ON public.em_edit_proposals(timeline_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_em_exports_project ON public.em_platform_exports(project_id, created_at DESC);

-- Strict tenant-pinned RLS + privilege isolation across all new Migration 021 tables
DO $$
DECLARE
  t TEXT;
  tbls TEXT[] := ARRAY[
    'em_edit_manifests',
    'em_manifest_approvals',
    'em_edit_graphs',
    'em_edit_node_cache',
    'em_edit_jobs',
    'em_timelines',
    'em_timeline_revisions',
    'em_edit_proposals',
    'em_platform_exports'
  ];
BEGIN
  FOREACH t IN ARRAY tbls LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);

    EXECUTE format('DROP POLICY IF EXISTS p_%s_owner ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS p_%s_api ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS p_%s_worker ON public.%I', t, t);

    EXECUTE format('CREATE POLICY p_%s_owner ON public.%I TO framora_migration_owner USING (true) WITH CHECK (true)', t, t);
    EXECUTE format(
      'CREATE POLICY p_%s_api ON public.%I TO framora_api USING (public.app_role_context() IN (''admin'', ''system'') OR (public.app_role_context() = ''api'' AND user_id = public.app_current_tenant_id())) WITH CHECK (public.app_role_context() IN (''admin'', ''system'') OR (public.app_role_context() = ''api'' AND user_id = public.app_current_tenant_id()))',
      t, t
    );
    EXECUTE format(
      'CREATE POLICY p_%s_worker ON public.%I TO framora_worker USING (public.app_role_context() IN (''worker'', ''system'') AND (public.app_current_tenant_id() IS NULL OR user_id = public.app_current_tenant_id())) WITH CHECK (public.app_role_context() IN (''worker'', ''system'') AND (public.app_current_tenant_id() IS NULL OR user_id = public.app_current_tenant_id()))',
      t, t
    );

    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated, service_role, framora_runner', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO framora_api', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO framora_worker', t);
  END LOOP;
END $$;

INSERT INTO schema_migrations (version, applied_at)
VALUES ('021', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
