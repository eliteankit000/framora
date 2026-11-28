-- FRAMORA Schema Migration 007: Script Analysis & Scene Planning with AI (Step 6)

-- 1. Create scene_plans table
CREATE TABLE IF NOT EXISTS public.scene_plans (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'superseded', 'failed')),
  style_id TEXT NOT NULL,
  style_source TEXT NOT NULL DEFAULT 'preset' CHECK (style_source IN ('preset', 'published', 'auto_selected')),
  auto_style_reason TEXT,
  visual_mode TEXT NOT NULL CHECK (visual_mode IN ('custom', 'user_selected', 'hybrid')),
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  direction_mode TEXT NOT NULL DEFAULT 'ask' CHECK (direction_mode IN ('ask', 'auto', 'plan')),
  target_duration_seconds DOUBLE PRECISION NOT NULL,
  timing_source TEXT NOT NULL CHECK (timing_source IN ('voiceover', 'estimated')),
  voiceover_asset_id TEXT REFERENCES public.project_assets(id) ON DELETE SET NULL,
  inputs_hash TEXT NOT NULL,
  idempotency_key TEXT,
  planner_prompt_version TEXT NOT NULL DEFAULT '1.0',
  analysis JSONB NOT NULL DEFAULT '{}'::jsonb,
  missing_information JSONB NOT NULL DEFAULT '[]'::jsonb,
  unsupported_requests JSONB NOT NULL DEFAULT '[]'::jsonb,
  unused_assets JSONB NOT NULL DEFAULT '[]'::jsonb,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_scene_plans_conversation_version UNIQUE (conversation_id, version)
);

CREATE INDEX IF NOT EXISTS idx_scene_plans_conversation ON public.scene_plans(conversation_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_scene_plans_user ON public.scene_plans(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scene_plans_idempotency ON public.scene_plans(conversation_id, idempotency_key);

-- 2. Create scenes table
CREATE TABLE IF NOT EXISTS public.scenes (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES public.scene_plans(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  scene_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  narration TEXT NOT NULL DEFAULT '',
  start_seconds DOUBLE PRECISION NOT NULL,
  end_seconds DOUBLE PRECISION NOT NULL,
  duration_seconds DOUBLE PRECISION NOT NULL,
  visual_description TEXT NOT NULL DEFAULT '',
  characters_or_objects JSONB NOT NULL DEFAULT '[]'::jsonb,
  background TEXT NOT NULL DEFAULT '',
  animation TEXT NOT NULL DEFAULT '',
  camera_direction TEXT NOT NULL DEFAULT '',
  typography TEXT NOT NULL DEFAULT '',
  transition TEXT NOT NULL DEFAULT '',
  sound_design_suggestion TEXT NOT NULL DEFAULT '',
  required_asset_references JSONB NOT NULL DEFAULT '[]'::jsonb,
  visual_source TEXT NOT NULL CHECK (visual_source IN ('user_selected', 'custom')),
  visual_source_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_scenes_plan_scene_number UNIQUE (plan_id, scene_number)
);

CREATE INDEX IF NOT EXISTS idx_scenes_plan_scene_number ON public.scenes(plan_id, scene_number ASC);
CREATE INDEX IF NOT EXISTS idx_scenes_conversation ON public.scenes(conversation_id);

-- 3. Create scene_planning_jobs table for asynchronous worker planning
CREATE TABLE IF NOT EXISTS public.scene_planning_jobs (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  plan_id TEXT REFERENCES public.scene_plans(id) ON DELETE SET NULL,
  input_payload JSONB NOT NULL,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  claimed_at TIMESTAMPTZ,
  claimed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scene_planning_jobs_status ON public.scene_planning_jobs(status, created_at);

-- 4. Enable Row Level Security (RLS) and Force RLS on all new tables
ALTER TABLE public.scene_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scene_plans FORCE ROW LEVEL SECURITY;
ALTER TABLE public.scenes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.scene_planning_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scene_planning_jobs FORCE ROW LEVEL SECURITY;

-- Deny access to anonymous, authenticated, and runner roles by default
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.scene_plans FROM anon, authenticated, service_role;
    REVOKE ALL ON public.scenes FROM anon, authenticated, service_role;
    REVOKE ALL ON public.scene_planning_jobs FROM anon, authenticated, service_role;
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_runner') THEN
    REVOKE ALL ON public.scene_plans FROM framora_runner;
    REVOKE ALL ON public.scenes FROM framora_runner;
    REVOKE ALL ON public.scene_planning_jobs FROM framora_runner;
  END IF;
END $$;

-- 5. Grant explicit privileges to internal application roles
DO $$
BEGIN
  -- framora_migration_owner
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    GRANT ALL ON public.scene_plans TO framora_migration_owner;
    GRANT ALL ON public.scenes TO framora_migration_owner;
    GRANT ALL ON public.scene_planning_jobs TO framora_migration_owner;
  END IF;

  -- framora_worker: Full planning capabilities
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.scene_plans TO framora_worker;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.scenes TO framora_worker;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.scene_planning_jobs TO framora_worker;
  END IF;

  -- framora_api: Read and insert plans/jobs
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
    GRANT SELECT, INSERT, UPDATE ON public.scene_plans TO framora_api;
    GRANT SELECT, INSERT, UPDATE ON public.scenes TO framora_api;
    GRANT SELECT, INSERT, UPDATE ON public.scene_planning_jobs TO framora_api;
  END IF;
END $$;

-- 6. Explicit RLS policies for internal roles
DO $$
DECLARE
  t text;
  tables text[] := ARRAY['scene_plans', 'scenes', 'scene_planning_jobs'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS p_%s_owner ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS p_%s_api ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS p_%s_worker ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS p_%s_runner ON public.%I', t, t);

    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
      EXECUTE format('CREATE POLICY p_%s_owner ON public.%I TO framora_migration_owner USING (true) WITH CHECK (true)', t, t);
    END IF;
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
      EXECUTE format('CREATE POLICY p_%s_api ON public.%I TO framora_api USING (true) WITH CHECK (true)', t, t);
    END IF;
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
      EXECUTE format('CREATE POLICY p_%s_worker ON public.%I TO framora_worker USING (true) WITH CHECK (true)', t, t);
    END IF;
  END LOOP;
END $$;

-- Record migration
INSERT INTO schema_migrations (version, applied_at)
VALUES ('007_scene_planning', NOW())
ON CONFLICT (version) DO NOTHING;
