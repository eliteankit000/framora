-- FRAMORA Schema Migration 010: Purpose-Bound Auth Tokens & Durable MFA Key Nonce Accounting

CREATE TABLE IF NOT EXISTS auth_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('email_verify', 'password_reset', 'admin_break_glass')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_tokens_user_purpose ON auth_tokens(user_id, purpose, used_at);

CREATE TABLE IF NOT EXISTS mfa_key_usage (
  key_version TEXT PRIMARY KEY,
  encryption_count BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
DECLARE
  t text;
  new_tables text[] := ARRAY['auth_tokens', 'mfa_key_usage'];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    FOREACH t IN ARRAY new_tables LOOP
      EXECUTE format('ALTER TABLE public.%I OWNER TO framora_migration_owner', t);
      EXECUTE format('GRANT ALL ON public.%I TO framora_migration_owner', t);
    END LOOP;
  END IF;

  REVOKE ALL ON public.auth_tokens FROM PUBLIC;
  REVOKE ALL ON public.mfa_key_usage FROM PUBLIC;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.auth_tokens FROM anon;
    REVOKE ALL ON public.mfa_key_usage FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.auth_tokens FROM authenticated;
    REVOKE ALL ON public.mfa_key_usage FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON public.auth_tokens FROM service_role;
    REVOKE ALL ON public.mfa_key_usage FROM service_role;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.auth_tokens TO framora_api;
    GRANT SELECT, INSERT, UPDATE ON public.mfa_key_usage TO framora_api;
  END IF;

  FOREACH t IN ARRAY new_tables LOOP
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
VALUES ('010_auth_tokens_and_key_usage', NOW())
ON CONFLICT (version) DO NOTHING;
