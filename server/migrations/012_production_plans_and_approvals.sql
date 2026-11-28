-- FRAMORA Schema Migration 012: Immutable Production Plans, Revisions & Explicit Approvals

BEGIN;

CREATE TABLE IF NOT EXISTS production_plans (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
  current_revision_id TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_production_plans_owner ON production_plans(owner_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS plan_revisions (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES production_plans(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  source_script_id TEXT REFERENCES scripts(id) ON DELETE SET NULL,
  style_id TEXT REFERENCES animation_styles(id) ON DELETE SET NULL,
  reference_profile_id TEXT REFERENCES reference_profiles(id) ON DELETE SET NULL,
  voiceover_asset_id TEXT REFERENCES project_assets(id) ON DELETE SET NULL,
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  resolution TEXT NOT NULL DEFAULT '1080x1920',
  plan_schema_version INTEGER NOT NULL DEFAULT 1,
  plan_document JSONB NOT NULL DEFAULT '{}'::jsonb,
  content_hash TEXT NOT NULL,
  validation_status TEXT NOT NULL DEFAULT 'valid' CHECK (validation_status IN ('pending', 'valid', 'invalid')),
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (plan_id, revision_number),
  UNIQUE (id, plan_id, content_hash)
);

CREATE INDEX IF NOT EXISTS idx_plan_revisions_plan_created ON plan_revisions(plan_id, created_at DESC);

CREATE TABLE IF NOT EXISTS plan_approvals (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES production_plans(id) ON DELETE CASCADE,
  plan_revision_id TEXT NOT NULL REFERENCES plan_revisions(id) ON DELETE CASCADE,
  plan_hash TEXT NOT NULL,
  approved_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  approval_status TEXT NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('approved', 'revoked')),
  approval_note TEXT,
  approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  revoke_reason TEXT,
  UNIQUE (plan_revision_id, approved_by)
);

CREATE INDEX IF NOT EXISTS idx_plan_approvals_plan ON plan_approvals(plan_id, approved_at DESC);

ALTER TABLE public.render_jobs
  ADD COLUMN IF NOT EXISTS plan_revision_id TEXT REFERENCES plan_revisions(id) ON DELETE RESTRICT;
ALTER TABLE public.render_jobs
  ADD COLUMN IF NOT EXISTS approved_plan_hash TEXT;

DO $$
DECLARE
  t text;
  new_tables text[] := ARRAY['production_plans', 'plan_revisions', 'plan_approvals'];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    FOREACH t IN ARRAY new_tables LOOP
      EXECUTE format('ALTER TABLE public.%I OWNER TO framora_migration_owner', t);
      EXECUTE format('GRANT ALL ON public.%I TO framora_migration_owner', t);
    END LOOP;
  END IF;

  FOREACH t IN ARRAY new_tables LOOP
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
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO framora_api', t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_worker') THEN
      EXECUTE format('GRANT SELECT ON public.%I TO framora_worker', t);
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS p_%s_owner ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS p_%s_api ON public.%I', t, t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
      EXECUTE format('CREATE POLICY p_%s_owner ON public.%I TO framora_migration_owner USING (true) WITH CHECK (true)', t, t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
      EXECUTE format('CREATE POLICY p_%s_api ON public.%I TO framora_api USING (true) WITH CHECK (true)', t, t);
    END IF;
  END LOOP;
END $$;

INSERT INTO schema_migrations (version, applied_at)
VALUES ('012_production_plans_and_approvals', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
