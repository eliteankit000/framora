-- FRAMORA Schema Migration 018: Create Mode Foundation (Access Control, Orchestration, Brand, Research, Writing Style, Script Revisions)
BEGIN;

-- 1. Internal-only Create Mode entitlement & Composer mode state
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS create_mode_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS internal_tester BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS active_composer_mode TEXT NOT NULL DEFAULT 'general'
    CHECK (active_composer_mode IN ('general', 'create')),
  ADD COLUMN IF NOT EXISTS active_project_stage TEXT;

INSERT INTO public.settings (key, value)
VALUES
  ('create_mode_internal_only', 'true'),
  ('create_mode_public_enabled', 'false'),
  ('create_mode_kill_switch', 'false')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.cm_feature_entitlements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL DEFAULT 'create_mode',
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  granted_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, feature_key)
);

-- 2. Brand & Content Intelligence (Module B)
CREATE TABLE IF NOT EXISTS public.cm_brand_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  industry TEXT NOT NULL DEFAULT '',
  niche TEXT NOT NULL DEFAULT '',
  custom_niche TEXT NOT NULL DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  current_revision_id TEXT,
  approved_revision_id TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'approved', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cm_brand_profile_revisions (
  id TEXT PRIMARY KEY,
  brand_profile_id TEXT NOT NULL REFERENCES public.cm_brand_profiles(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  identity_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  audience_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  writing_identity_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  visual_identity_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_strategy_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  business_info_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  content_hash TEXT NOT NULL,
  created_by_kind TEXT NOT NULL DEFAULT 'user' CHECK (created_by_kind IN ('user', 'ai_suggestion', 'restore', 'extraction')),
  summary TEXT NOT NULL DEFAULT '',
  approved_at TIMESTAMPTZ,
  approved_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (brand_profile_id, revision_number)
);

CREATE TABLE IF NOT EXISTS public.cm_brand_sources (
  id TEXT PRIMARY KEY,
  brand_profile_id TEXT NOT NULL REFERENCES public.cm_brand_profiles(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN (
    'brand_doc', 'logo_visual', 'audience_research', 'script_caption',
    'product_material', 'audio_ref', 'image_ref', 'video_ref', 'website_url'
  )),
  title TEXT NOT NULL,
  asset_id TEXT REFERENCES public.project_assets(id) ON DELETE SET NULL,
  source_url TEXT,
  extraction_status TEXT NOT NULL DEFAULT 'pending' CHECK (extraction_status IN ('pending', 'extracted', 'failed', 'unsupported', 'blocked')),
  extracted_text TEXT NOT NULL DEFAULT '',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  checksum TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Campaigns / Video Briefs (Module D)
CREATE TABLE IF NOT EXISTS public.cm_campaigns (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  brand_profile_id TEXT REFERENCES public.cm_brand_profiles(id) ON DELETE SET NULL,
  brand_revision_id TEXT,
  title TEXT NOT NULL,
  objective TEXT NOT NULL DEFAULT '',
  niche TEXT NOT NULL DEFAULT '',
  target_audience TEXT NOT NULL DEFAULT '',
  primary_platform TEXT NOT NULL DEFAULT 'youtube_shorts',
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  language TEXT NOT NULL DEFAULT 'en',
  writing_direction TEXT NOT NULL DEFAULT '',
  visual_direction TEXT NOT NULL DEFAULT '',
  duration_target_sec INTEGER NOT NULL DEFAULT 60,
  constraints_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'completed', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Evidence-Backed Research & Idea Discovery (Module C)
CREATE TABLE IF NOT EXISTS public.cm_research_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  campaign_id TEXT REFERENCES public.cm_campaigns(id) ON DELETE SET NULL,
  query TEXT NOT NULL,
  resolved_params_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  sources_consulted_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  limitations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  agent_trace_id TEXT,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'partial', 'failed')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.cm_research_ideas (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES public.projects(id) ON DELETE SET NULL,
  campaign_id TEXT REFERENCES public.cm_campaigns(id) ON DELETE SET NULL,
  research_run_id TEXT REFERENCES public.cm_research_runs(id) ON DELETE SET NULL,
  rank_order INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  topic_description TEXT NOT NULL DEFAULT '',
  original_angle TEXT NOT NULL DEFAULT '',
  suggested_hook TEXT NOT NULL DEFAULT '',
  target_audience TEXT NOT NULL DEFAULT '',
  platforms_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_format TEXT NOT NULL DEFAULT 'short',
  trend_category TEXT NOT NULL DEFAULT 'original_ai_idea' CHECK (trend_category IN (
    'trending_now', 'emerging_opportunity', 'breakout_content', 'evergreen_demand', 'original_ai_idea'
  )),
  scores_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  evidence_refs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_dates_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  country_region TEXT NOT NULL DEFAULT 'global',
  brand_fit_assessment TEXT NOT NULL DEFAULT '',
  competition_insights TEXT NOT NULL DEFAULT '',
  production_complexity TEXT NOT NULL DEFAULT 'medium',
  estimated_duration_sec INTEGER NOT NULL DEFAULT 60,
  similarity_hash TEXT NOT NULL DEFAULT '',
  calendar_date TEXT,
  status TEXT NOT NULL DEFAULT 'DISCOVERED' CHECK (status IN (
    'DISCOVERED', 'SAVED', 'SELECTED', 'IN_PRODUCTION', 'PUBLISHED', 'REJECTED', 'ARCHIVED'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Writing Style Profiles & Structured Script Revisions / Approvals (Modules E & F)
CREATE TABLE IF NOT EXISTS public.cm_writing_style_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  brand_profile_id TEXT REFERENCES public.cm_brand_profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  base_style TEXT NOT NULL DEFAULT 'educational_explainer',
  is_hybrid BOOLEAN NOT NULL DEFAULT FALSE,
  hybrid_components_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  analysis_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_script_asset_id TEXT REFERENCES public.project_assets(id) ON DELETE SET NULL,
  example_hook TEXT NOT NULL DEFAULT '',
  tone_description TEXT NOT NULL DEFAULT '',
  custom_direction TEXT NOT NULL DEFAULT '',
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cm_script_revisions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  script_id TEXT NOT NULL REFERENCES public.scripts(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  parent_revision_id TEXT,
  writing_style_id TEXT REFERENCES public.cm_writing_style_profiles(id) ON DELETE SET NULL,
  target_duration_sec INTEGER NOT NULL DEFAULT 60,
  expected_wpm INTEGER NOT NULL DEFAULT 140,
  target_word_count INTEGER NOT NULL DEFAULT 140,
  actual_word_count INTEGER NOT NULL DEFAULT 0,
  estimated_duration_sec INTEGER NOT NULL DEFAULT 0,
  segments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  qa_report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  qa_status TEXT NOT NULL DEFAULT 'NEEDS_REVISION' CHECK (qa_status IN ('PASS', 'WARNING', 'NEEDS_REVISION', 'BLOCKED')),
  edit_source TEXT NOT NULL DEFAULT 'manual_edit' CHECK (edit_source IN ('ai_generate', 'manual_edit', 'composer_patch', 'restore')),
  edit_summary TEXT NOT NULL DEFAULT '',
  content_hash TEXT NOT NULL,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  approved_at TIMESTAMPTZ,
  locked_segment_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (script_id, revision_number)
);

CREATE TABLE IF NOT EXISTS public.cm_script_approvals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  script_id TEXT NOT NULL REFERENCES public.scripts(id) ON DELETE CASCADE,
  script_revision_id TEXT NOT NULL REFERENCES public.cm_script_revisions(id) ON DELETE CASCADE,
  content_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'superseded', 'revoked')),
  approved_by_email TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cm_brand_profiles_user ON public.cm_brand_profiles(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cm_research_ideas_user_status ON public.cm_research_ideas(user_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cm_script_revisions_script ON public.cm_script_revisions(script_id, revision_number DESC);
CREATE INDEX IF NOT EXISTS idx_cm_script_approvals_script ON public.cm_script_approvals(script_id, created_at DESC);

-- Strict tenant-pinned RLS + privilege isolation across all new Migration 018 tables
DO $$
DECLARE
  t TEXT;
  tbls TEXT[] := ARRAY[
    'cm_feature_entitlements',
    'cm_brand_profiles',
    'cm_brand_profile_revisions',
    'cm_brand_sources',
    'cm_campaigns',
    'cm_research_runs',
    'cm_research_ideas',
    'cm_writing_style_profiles',
    'cm_script_revisions',
    'cm_script_approvals'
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
VALUES ('018', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
