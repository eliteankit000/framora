-- FRAMORA Schema Migration 004: Database Roles & Least-Privilege Permissions

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    CREATE ROLE framora_migration_owner WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
    CREATE ROLE framora_api WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
    CREATE ROLE framora_worker WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_runner') THEN
    CREATE ROLE framora_runner WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
END $$;

-- Transfer table ownership to framora_migration_owner
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP
    EXECUTE format('ALTER TABLE public.%I OWNER TO framora_migration_owner', r.tablename);
  END LOOP;
  FOR r IN (SELECT routine_name FROM information_schema.routines WHERE routine_schema = 'public') LOOP
    EXECUTE format('ALTER FUNCTION public.%I OWNER TO framora_migration_owner', r.routine_name);
  END LOOP;
END $$;

-- Revoke default public privileges
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;

GRANT USAGE ON SCHEMA public TO framora_migration_owner, framora_api, framora_worker, framora_runner;
GRANT ALL ON ALL TABLES IN SCHEMA public TO framora_migration_owner;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO framora_migration_owner;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO framora_migration_owner;

-- 1. framora_api: General application operations
GRANT SELECT, INSERT, UPDATE, DELETE ON 
  users, sessions, audit_logs, projects, conversations, conversation_messages, 
  project_assets, scripts, dna_collections, dna_transcripts, dna_findings, 
  reference_profiles, packages, animation_skills, style_samples, 
  conversation_style_preferences, style_tests, video_projects, render_jobs, 
  render_events, render_outputs, usage_records, settings, schema_migrations 
TO framora_api;

GRANT SELECT, INSERT, UPDATE ON style_adapters TO framora_api;

-- animation_styles: api can select, insert, delete, and update descriptive fields ONLY (no status, published, verified hashes)
GRANT SELECT, INSERT, DELETE ON animation_styles TO framora_api;
GRANT UPDATE (
  name, slug, category, description, setup_package_id, skill_package_id, skill_id, 
  package_version, capabilities, ratios, resolutions, thumbnail, example_video_key, 
  example_status, version, evidence, tags, limits, dependencies, confidence, 
  discarded_evidence, qa_report, deleted_at, updated_at, current_adapter_id, current_adapter_hash
) ON animation_styles TO framora_api;

-- style_test_runs: api can only read (cannot INSERT or UPDATE test runs)
GRANT SELECT ON style_test_runs TO framora_api;

-- Function permissions for api
GRANT EXECUTE ON FUNCTION transition_style_status(TEXT, TEXT, TEXT, TEXT, TEXT) TO framora_api;
REVOKE EXECUTE ON FUNCTION verify_style(TEXT, TEXT, TEXT) FROM framora_api;
REVOKE EXECUTE ON FUNCTION claim_render_job(TEXT, INTEGER) FROM framora_api;


-- 2. framora_runner: Sandbox runner exclusively
GRANT SELECT ON users, animation_styles, animation_skills, style_adapters, project_assets TO framora_runner;
GRANT SELECT, INSERT, UPDATE ON style_test_runs TO framora_runner;
GRANT INSERT ON audit_logs TO framora_runner;
GRANT EXECUTE ON FUNCTION verify_style(TEXT, TEXT, TEXT) TO framora_runner;
REVOKE EXECUTE ON FUNCTION transition_style_status(TEXT, TEXT, TEXT, TEXT, TEXT) FROM framora_runner;
REVOKE EXECUTE ON FUNCTION claim_render_job(TEXT, INTEGER) FROM framora_runner;


-- 3. framora_worker: Cloud render worker
GRANT SELECT, INSERT, UPDATE ON render_jobs, render_events, render_outputs, usage_records TO framora_worker;
GRANT SELECT ON users, projects, video_projects, scripts, animation_styles, reference_profiles, project_assets, settings TO framora_worker;
GRANT EXECUTE ON FUNCTION claim_render_job(TEXT, INTEGER) TO framora_worker;
REVOKE EXECUTE ON FUNCTION verify_style(TEXT, TEXT, TEXT) FROM framora_worker;
REVOKE EXECUTE ON FUNCTION transition_style_status(TEXT, TEXT, TEXT, TEXT, TEXT) FROM framora_worker;


INSERT INTO schema_migrations (version, applied_at)
VALUES ('004_roles_and_permissions', NOW())
ON CONFLICT (version) DO NOTHING;
