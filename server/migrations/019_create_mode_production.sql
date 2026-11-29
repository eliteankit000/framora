-- FRAMORA Schema Migration 019: Create Mode Production (Voiceover, Visual Style, Assets/Characters, Storyboard, Production Graph DAG, Timeline, Exports, Agents)
BEGIN;

-- 1. Voiceover Studio (Module G)
CREATE TABLE IF NOT EXISTS public.cm_voiceover_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  script_id TEXT REFERENCES public.scripts(id) ON DELETE SET NULL,
  script_revision_id TEXT REFERENCES public.cm_script_revisions(id) ON DELETE SET NULL,
  script_content_hash TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'elevenlabs' CHECK (provider IN ('elevenlabs', 'uploaded', 'custom')),
  voice_id TEXT NOT NULL DEFAULT '',
  voice_name TEXT NOT NULL DEFAULT '',
  model_id TEXT NOT NULL DEFAULT '',
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  global_delivery TEXT NOT NULL DEFAULT 'neutral',
  pronunciation_dict_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  segments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  alignment_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  qa_report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  qa_status TEXT NOT NULL DEFAULT 'NEEDS_REVISION' CHECK (qa_status IN ('PASS', 'WARNING', 'NEEDS_REVISION', 'BLOCKED')),
  measured_duration_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
  combined_asset_id TEXT REFERENCES public.project_assets(id) ON DELETE SET NULL,
  content_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'generating', 'ready', 'approved', 'invalidated', 'blocked')),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Visual Style Intelligence (Module H)
CREATE TABLE IF NOT EXISTS public.cm_visual_style_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  application_mode TEXT NOT NULL DEFAULT 'enhanced_cinematic'
    CHECK (application_mode IN ('faithful', 'enhanced_cinematic', 'original_framora')),
  description TEXT NOT NULL DEFAULT '',
  color_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  camera_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  animation_vocabulary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  character_treatment_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  composition_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  transition_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  typography_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  sound_direction_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_asset_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  reference_frames_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  qa_report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  analysis_confidence DOUBLE PRECISION NOT NULL DEFAULT 0,
  unresolved_questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Asset Categories, Licensing & Reusable Character Continuity (Module I)
CREATE TABLE IF NOT EXISTS public.cm_characters (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  current_revision_id TEXT,
  approved_revision_id TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cm_character_revisions (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL REFERENCES public.cm_characters(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  appearance_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  proportions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  colors_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  clothing_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  expressions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  reference_asset_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  animation_constraints_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_hash TEXT NOT NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (character_id, revision_number)
);

CREATE TABLE IF NOT EXISTS public.cm_project_asset_metadata (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL UNIQUE REFERENCES public.project_assets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  category TEXT NOT NULL DEFAULT 'other' CHECK (category IN (
    'characters', 'backgrounds', 'images', 'videos', 'voiceovers',
    'music', 'sound_effects', 'fonts', 'logos', 'illustrations', 'overlays', 'other'
  )),
  display_name TEXT NOT NULL DEFAULT '',
  license_type TEXT NOT NULL DEFAULT 'user_owned',
  rights_holder TEXT NOT NULL DEFAULT '',
  rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  usage_refs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  dependent_scenes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  checksum_sha256 TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Storyboard Studio Hierarchy & Versioned Locks (Module K)
CREATE TABLE IF NOT EXISTS public.cm_storyboards (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  script_revision_id TEXT REFERENCES public.cm_script_revisions(id) ON DELETE SET NULL,
  voiceover_session_id TEXT REFERENCES public.cm_voiceover_sessions(id) ON DELETE SET NULL,
  visual_style_profile_id TEXT REFERENCES public.cm_visual_style_profiles(id) ON DELETE SET NULL,
  plan_revision_id TEXT REFERENCES public.plan_revisions(id) ON DELETE SET NULL,
  current_revision_id TEXT,
  approved_revision_id TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'locked', 'invalidated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cm_storyboard_revisions (
  id TEXT PRIMARY KEY,
  storyboard_id TEXT NOT NULL REFERENCES public.cm_storyboards(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  hierarchy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  locked_scene_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  approved_scene_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  qa_report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  change_summary TEXT NOT NULL DEFAULT '',
  edit_source TEXT NOT NULL DEFAULT 'manual_edit' CHECK (edit_source IN ('generated', 'manual_edit', 'composer_patch', 'restore')),
  content_hash TEXT NOT NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (storyboard_id, revision_number)
);

-- 5. Deterministic Production Graph DAG & Fingerprint Node Cache (Module L & P)
CREATE TABLE IF NOT EXISTS public.cm_production_graphs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  storyboard_revision_id TEXT REFERENCES public.cm_storyboard_revisions(id) ON DELETE SET NULL,
  plan_id TEXT REFERENCES public.production_plans(id) ON DELETE SET NULL,
  plan_revision_id TEXT REFERENCES public.plan_revisions(id) ON DELETE SET NULL,
  plan_approval_id TEXT REFERENCES public.plan_approvals(id) ON DELETE SET NULL,
  plan_hash TEXT NOT NULL DEFAULT '',
  graph_hash TEXT NOT NULL,
  nodes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  execution_order_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'compiled' CHECK (status IN ('compiled', 'running', 'completed', 'partial_failed', 'failed', 'invalidated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cm_production_graph_node_cache (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  node_type TEXT NOT NULL,
  node_version TEXT NOT NULL DEFAULT '1',
  input_fingerprint TEXT NOT NULL,
  output_ref_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_checksum TEXT NOT NULL DEFAULT '',
  storage_key TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, project_id, node_type, node_version, input_fingerprint)
);

-- 6. Multi-Track Non-Destructive Timeline Editor (Module O)
CREATE TABLE IF NOT EXISTS public.cm_timelines (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  production_graph_id TEXT REFERENCES public.cm_production_graphs(id) ON DELETE SET NULL,
  render_job_id TEXT REFERENCES public.render_jobs(id) ON DELETE SET NULL,
  current_revision_id TEXT,
  approved_revision_id TEXT,
  fps INTEGER NOT NULL DEFAULT 30,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  resolution TEXT NOT NULL DEFAULT '720x1280',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cm_timeline_revisions (
  id TEXT PRIMARY KEY,
  timeline_id TEXT NOT NULL REFERENCES public.cm_timelines(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  parent_revision_id TEXT,
  tracks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  clips_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  groups_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  markers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  keyframes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  operations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  edit_source TEXT NOT NULL DEFAULT 'manual_edit' CHECK (edit_source IN ('initialized', 'manual_edit', 'composer_patch', 'undo', 'redo', 'restore')),
  summary TEXT NOT NULL DEFAULT '',
  content_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (timeline_id, revision_number)
);

-- 7. Versioned Platform Social Exports (Module Q)
CREATE TABLE IF NOT EXISTS public.cm_platform_exports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  timeline_revision_id TEXT REFERENCES public.cm_timeline_revisions(id) ON DELETE SET NULL,
  source_render_job_id TEXT REFERENCES public.render_jobs(id) ON DELETE SET NULL,
  platform TEXT NOT NULL CHECK (platform IN (
    'youtube', 'youtube_shorts', 'instagram_reels', 'tiktok',
    'facebook', 'linkedin', 'pinterest', 'snapchat', 'x'
  )),
  config_version TEXT NOT NULL DEFAULT '2026.1',
  aspect_ratio TEXT NOT NULL,
  resolution TEXT NOT NULL,
  max_duration_sec INTEGER NOT NULL DEFAULT 60,
  title_safe_zone_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  caption_placement_json JSONB NOT NULL DEFAULT '{}'::jsonb,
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

-- 8. Bounded AI Agent Execution Traces & Orchestrator Session Contexts (Modules A & J)
CREATE TABLE IF NOT EXISTS public.cm_agent_executions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  conversation_id TEXT REFERENCES public.conversations(id) ON DELETE SET NULL,
  orchestrator_run_id TEXT NOT NULL DEFAULT '',
  agent_name TEXT NOT NULL,
  prompt_version TEXT NOT NULL DEFAULT '1.0',
  model_id TEXT NOT NULL DEFAULT 'deterministic',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'budget_exceeded', 'timed_out', 'blocked')),
  input_summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.cm_orchestrator_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  conversation_id TEXT REFERENCES public.conversations(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  active_mode TEXT NOT NULL DEFAULT 'general' CHECK (active_mode IN ('general', 'create')),
  intent_history_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  active_proposals_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  context_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cm_vo_project ON public.cm_voiceover_sessions(project_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cm_storyboard_project ON public.cm_storyboards(project_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cm_graph_project ON public.cm_production_graphs(project_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cm_timeline_project ON public.cm_timelines(project_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cm_exports_project ON public.cm_platform_exports(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cm_agent_exec_user ON public.cm_agent_executions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cm_orch_conv ON public.cm_orchestrator_sessions(user_id, conversation_id);

-- Strict tenant-pinned RLS + privilege isolation across all new Migration 019 tables
DO $$
DECLARE
  t TEXT;
  tbls TEXT[] := ARRAY[
    'cm_voiceover_sessions',
    'cm_visual_style_profiles',
    'cm_characters',
    'cm_character_revisions',
    'cm_project_asset_metadata',
    'cm_storyboards',
    'cm_storyboard_revisions',
    'cm_production_graphs',
    'cm_production_graph_node_cache',
    'cm_timelines',
    'cm_timeline_revisions',
    'cm_platform_exports',
    'cm_agent_executions',
    'cm_orchestrator_sessions'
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
VALUES ('019', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
