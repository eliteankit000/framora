-- FRAMORA Schema Migration 022: Supabase Auth Identity Binding
-- Links FRAMORA local tenant/user records to authoritative Supabase Auth UUIDs
-- without exposing public.users to Supabase Data API roles (anon/authenticated/service_role).

BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS supabase_uid TEXT,
  ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'local'
    CHECK (auth_provider IN ('local', 'supabase')),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_supabase_uid
  ON public.users(supabase_uid)
  WHERE supabase_uid IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_email_lower
  ON public.users(LOWER(email));

INSERT INTO schema_migrations (version, applied_at)
VALUES ('022_supabase_auth_identity', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
