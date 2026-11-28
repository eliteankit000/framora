-- FRAMORA Schema Migration 008: Scene Planning Provider Metadata & Shared Rate Limiter (Step 6 Audit Fixes)

-- 1. Add provider_id, model_id, is_deterministic to scene_plans
ALTER TABLE public.scene_plans 
  ADD COLUMN IF NOT EXISTS provider_id TEXT,
  ADD COLUMN IF NOT EXISTS model_id TEXT,
  ADD COLUMN IF NOT EXISTS is_deterministic BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Create ai_usage_counters table in Postgres for cross-process shared rate-limiting and token tracking
CREATE TABLE IF NOT EXISTS public.ai_usage_counters (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  request_timestamps JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, day)
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_counters_user_day ON public.ai_usage_counters(user_id, day);

-- 3. Enable RLS on ai_usage_counters
ALTER TABLE public.ai_usage_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_counters FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.ai_usage_counters FROM anon, authenticated, service_role;
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_runner') THEN
    REVOKE ALL ON public.ai_usage_counters FROM framora_runner;
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    GRANT ALL ON public.ai_usage_counters TO framora_migration_owner;
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_usage_counters TO framora_worker;
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_usage_counters TO framora_api;
  END IF;
END $$;

DO $$
BEGIN
  DROP POLICY IF EXISTS p_ai_usage_counters_owner ON public.ai_usage_counters;
  DROP POLICY IF EXISTS p_ai_usage_counters_api ON public.ai_usage_counters;
  DROP POLICY IF EXISTS p_ai_usage_counters_worker ON public.ai_usage_counters;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    CREATE POLICY p_ai_usage_counters_owner ON public.ai_usage_counters TO framora_migration_owner USING (true) WITH CHECK (true);
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
    CREATE POLICY p_ai_usage_counters_api ON public.ai_usage_counters TO framora_api USING (true) WITH CHECK (true);
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
    CREATE POLICY p_ai_usage_counters_worker ON public.ai_usage_counters TO framora_worker USING (true) WITH CHECK (true);
  END IF;
END $$;

-- Record migration
INSERT INTO schema_migrations (version, applied_at)
VALUES ('008_planning_provider_and_counters', NOW())
ON CONFLICT (version) DO NOTHING;
