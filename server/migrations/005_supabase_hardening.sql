-- FRAMORA Schema Migration 005: Supabase Hardening & Data API Lockdown
-- 1. Enable Row-Level Security on all public tables
-- 2. Revoke all access from Supabase Data API roles (anon, authenticated, service_role)
-- 3. Explicit policies for internal application roles (framora_*) only
-- 4. Alter default privileges to ensure new objects are never exposed to anon/authenticated

DO $$
BEGIN
  -- Ensure Data API roles exist in local dev/test environments before revoking privileges
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN;
  END IF;
END $$;

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'users', 'sessions', 'audit_logs', 'projects', 'conversations', 'conversation_messages',
    'project_assets', 'scripts', 'dna_collections', 'dna_transcripts', 'dna_findings',
    'reference_profiles', 'packages', 'animation_skills', 'animation_styles', 'style_adapters',
    'style_samples', 'style_test_runs', 'conversation_style_preferences', 'style_tests',
    'video_projects', 'render_jobs', 'render_events', 'render_outputs', 'usage_records',
    'settings', 'schema_migrations'
  ];
BEGIN
  -- Revoke schema usage from anon and authenticated
  REVOKE USAGE ON SCHEMA public FROM anon, authenticated;

  -- Revoke table permissions from anon, authenticated, and service_role
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated, service_role;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated, service_role;
  REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated, service_role, PUBLIC;

  -- Alter default privileges for future tables, functions, sequences
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;

  -- Ensure execute on critical functions is strictly granted only to intended internal role
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'verify_style') THEN
    REVOKE ALL ON FUNCTION verify_style(TEXT, TEXT, TEXT) FROM anon, authenticated, service_role, PUBLIC;
    GRANT EXECUTE ON FUNCTION verify_style(TEXT, TEXT, TEXT) TO framora_runner;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'transition_style_status') THEN
    REVOKE ALL ON FUNCTION transition_style_status(TEXT, TEXT, TEXT, TEXT, TEXT) FROM anon, authenticated, service_role, PUBLIC;
    GRANT EXECUTE ON FUNCTION transition_style_status(TEXT, TEXT, TEXT, TEXT, TEXT) TO framora_api;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'claim_render_job') THEN
    REVOKE ALL ON FUNCTION claim_render_job(TEXT, INTEGER) FROM anon, authenticated, service_role, PUBLIC;
    GRANT EXECUTE ON FUNCTION claim_render_job(TEXT, INTEGER) TO framora_worker;
  END IF;

  -- Enable RLS and create role-scoped policies for internal roles
  FOREACH t IN ARRAY tables LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

      -- Drop any legacy public policies
      EXECUTE format('DROP POLICY IF EXISTS p_%s_anon ON public.%I', t, t);
      EXECUTE format('DROP POLICY IF EXISTS p_%s_auth ON public.%I', t, t);
      EXECUTE format('DROP POLICY IF EXISTS p_%s_owner ON public.%I', t, t);
      EXECUTE format('DROP POLICY IF EXISTS p_%s_api ON public.%I', t, t);
      EXECUTE format('DROP POLICY IF EXISTS p_%s_worker ON public.%I', t, t);
      EXECUTE format('DROP POLICY IF EXISTS p_%s_runner ON public.%I', t, t);

      -- Internal role policies (allow authorized roles full access per their SQL privileges)
      EXECUTE format('CREATE POLICY p_%s_owner ON public.%I TO framora_migration_owner USING (true) WITH CHECK (true)', t, t);
      EXECUTE format('CREATE POLICY p_%s_api ON public.%I TO framora_api USING (true) WITH CHECK (true)', t, t);
      EXECUTE format('CREATE POLICY p_%s_worker ON public.%I TO framora_worker USING (true) WITH CHECK (true)', t, t);
      EXECUTE format('CREATE POLICY p_%s_runner ON public.%I TO framora_runner USING (true) WITH CHECK (true)', t, t);
    END IF;
  END LOOP;
END $$;

INSERT INTO schema_migrations (version, applied_at)
VALUES ('005_supabase_hardening', NOW())
ON CONFLICT (version) DO NOTHING;
