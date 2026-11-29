-- FRAMORA Schema Migration 020: Edit Mode Foundation (Access Control, Orchestration, Media Intelligence, Style Library, Brief & Storyboard)
BEGIN;

-- 1. Internal-only Edit Mode entitlement & 3-mode Composer state (Chat | Create | Edit)
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS edit_mode_enabled BOOLEAN NOT NULL DEFAULT FALSE;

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
  CHECK (active_composer_mode IN ('general', 'create', 'edit'));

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
  CHECK (active_mode IN ('general', 'create', 'edit'));

INSERT INTO public.settings (key, value)
VALUES
  ('edit_mode_internal_only', 'true'),
  ('edit_mode_public_enabled', 'false'),
  ('edit_mode_kill_switch', 'false')
ON CONFLICT (key) DO NOTHING;

-- 2. Edit Mode Orchestrator Sessions & Bounded Agent Executions (Module A)
CREATE TABLE IF NOT EXISTS public.em_orchestrator_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  conversation_id TEXT REFERENCES public.conversations(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  active_mode TEXT NOT NULL DEFAULT 'edit' CHECK (active_mode IN ('general', 'create', 'edit')),
  selected_targets_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  intent_history_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  active_proposals_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  context_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.em_agent_executions (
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

-- 3. Media Intake, Footage Intelligence, Segments & Transcripts (Modules B, C, D)
CREATE TABLE IF NOT EXISTS public.em_project_media (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES public.project_assets(id) ON DELETE CASCADE,
  media_role TEXT NOT NULL DEFAULT 'raw_footage' CHECK (media_role IN (
    'raw_footage', 'b_roll', 'voiceover', 'music', 'sound_effect',
    'image_graphic', 'logo_watermark', 'font_file', 'reference_video',
    'reference_image', 'existing_framora_video', 'flattened_video', 'other'
  )),
  source_origin TEXT NOT NULL DEFAULT 'uploaded' CHECK (source_origin IN ('uploaded', 'native_framora_project', 'flattened_import')),
  source_project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  inspection_status TEXT NOT NULL DEFAULT 'pending' CHECK (inspection_status IN ('pending', 'processing', 'ready', 'failed', 'unsupported', 'blocked')),
  probe_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  loudness_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  frozen_intervals_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  silence_intervals_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  camera_type TEXT NOT NULL DEFAULT 'unknown',
  lighting_quality TEXT NOT NULL DEFAULT 'unknown',
  audio_quality TEXT NOT NULL DEFAULT 'unknown',
  stability_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  sharpness_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  subject_summary TEXT NOT NULL DEFAULT '',
  tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  thumbnail_paths_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  duplicate_of_asset_id TEXT REFERENCES public.project_assets(id) ON DELETE SET NULL,
  is_flattened_warning BOOLEAN NOT NULL DEFAULT FALSE,
  rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  checksum_sha256 TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, asset_id)
);

CREATE TABLE IF NOT EXISTS public.em_media_segments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES public.em_project_media(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES public.project_assets(id) ON DELETE CASCADE,
  segment_index INTEGER NOT NULL CHECK (segment_index >= 0),
  start_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
  end_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
  duration_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
  segment_kind TEXT NOT NULL DEFAULT 'scene' CHECK (segment_kind IN ('scene', 'shot', 'silence', 'speech', 'action_peak', 'broll_candidate')),
  camera_framing TEXT NOT NULL DEFAULT 'medium',
  visual_summary TEXT NOT NULL DEFAULT '',
  energy_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  quality_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  take_group TEXT NOT NULL DEFAULT '',
  is_best_take BOOLEAN NOT NULL DEFAULT FALSE,
  tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  thumbnail_path TEXT NOT NULL DEFAULT '',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.em_transcripts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES public.em_project_media(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES public.project_assets(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'blocked' CHECK (status IN ('ready', 'blocked', 'failed', 'no_speech')),
  provider TEXT NOT NULL DEFAULT 'unavailable' CHECK (provider IN ('uploaded_captions', 'whisper_api', 'unavailable')),
  language TEXT NOT NULL DEFAULT 'en',
  full_text TEXT NOT NULL DEFAULT '',
  segments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  words_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  pause_markers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  filler_markers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  blocked_reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, asset_id)
);

-- 4. Reference Video Analyzer & Custom Editing Style Library (Module F)
CREATE TABLE IF NOT EXISTS public.em_style_recipes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  application_mode TEXT NOT NULL DEFAULT 'close_style_match' CHECK (
    application_mode IN ('close_style_match', 'enhanced_style', 'original_interpretation', 'custom_hybrid')
  ),
  source_type TEXT NOT NULL DEFAULT 'reference_video' CHECK (
    source_type IN ('reference_video', 'preset', 'manual', 'cloned')
  ),
  current_revision_id TEXT,
  approved_revision_id TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.em_style_recipe_revisions (
  id TEXT PRIMARY KEY,
  style_recipe_id TEXT NOT NULL REFERENCES public.em_style_recipes(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  reference_roles_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  pacing_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  cut_rhythm_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  transition_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  color_grade_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  typography_caption_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  audio_mix_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  broll_frequency_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  hook_structure_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  conflicts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  content_hash TEXT NOT NULL,
  change_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (style_recipe_id, revision_number)
);

-- 5. Edit Brief & Director Storyboard (Modules E, G, H, I)
CREATE TABLE IF NOT EXISTS public.em_edit_briefs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  style_recipe_id TEXT REFERENCES public.em_style_recipes(id) ON DELETE SET NULL,
  style_revision_id TEXT REFERENCES public.em_style_recipe_revisions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  editing_goal TEXT NOT NULL DEFAULT '',
  target_platform TEXT NOT NULL DEFAULT 'youtube_shorts',
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  target_duration_sec INTEGER NOT NULL DEFAULT 60,
  caption_style TEXT NOT NULL DEFAULT 'bold_clean',
  color_direction TEXT NOT NULL DEFAULT 'neutral_balanced',
  audio_direction TEXT NOT NULL DEFAULT 'voice_forward_ducking',
  constraints_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  clarification_questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'approved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.em_edit_storyboards (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  edit_brief_id TEXT REFERENCES public.em_edit_briefs(id) ON DELETE SET NULL,
  style_recipe_id TEXT REFERENCES public.em_style_recipes(id) ON DELETE SET NULL,
  current_revision_id TEXT,
  approved_revision_id TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'locked', 'invalidated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.em_edit_storyboard_revisions (
  id TEXT PRIMARY KEY,
  storyboard_id TEXT NOT NULL REFERENCES public.em_edit_storyboards(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  parent_revision_id TEXT,
  source_mode TEXT NOT NULL DEFAULT 'multi_clip' CHECK (source_mode IN ('native_project', 'flattened_video', 'multi_clip')),
  hierarchy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  cut_decisions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  broll_matches_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_footage_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  locked_node_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  qa_notes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  change_summary TEXT NOT NULL DEFAULT '',
  edit_source TEXT NOT NULL DEFAULT 'generated' CHECK (edit_source IN ('generated', 'manual_edit', 'composer_patch', 'restore')),
  content_hash TEXT NOT NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (storyboard_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_em_orch_conv ON public.em_orchestrator_sessions(user_id, conversation_id);
CREATE INDEX IF NOT EXISTS idx_em_agent_exec_user ON public.em_agent_executions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_em_media_project ON public.em_project_media(project_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_em_segments_media ON public.em_media_segments(media_id, segment_index);
CREATE INDEX IF NOT EXISTS idx_em_style_recipes_user ON public.em_style_recipes(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_em_edit_storyboards_project ON public.em_edit_storyboards(project_id, updated_at DESC);

-- Strict tenant-pinned RLS + privilege isolation across all new Migration 020 tables
DO $$
DECLARE
  t TEXT;
  tbls TEXT[] := ARRAY[
    'em_orchestrator_sessions',
    'em_agent_executions',
    'em_project_media',
    'em_media_segments',
    'em_transcripts',
    'em_style_recipes',
    'em_style_recipe_revisions',
    'em_edit_briefs',
    'em_edit_storyboards',
    'em_edit_storyboard_revisions'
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
VALUES ('020', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
