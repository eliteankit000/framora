-- FRAMORA Schema Migration 009: Encrypted MFA Credentials, Replay Prevention, Recovery Codes, and Security Epochs

-- 1. Security epoch for event-based session invalidation and anti-rollback
ALTER TABLE users ADD COLUMN IF NOT EXISTS security_epoch INTEGER NOT NULL DEFAULT 1;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS security_epoch INTEGER NOT NULL DEFAULT 1;

-- 2. Versioned encrypted MFA credentials (never plaintext)
CREATE TABLE IF NOT EXISTS mfa_credentials (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('pending', 'active', 'revoked')),
  encrypted_secret JSONB NOT NULL,
  last_accepted_step BIGINT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  activated_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_mfa_credentials_user_state ON mfa_credentials(user_id, state);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mfa_credentials_one_active ON mfa_credentials(user_id) WHERE state = 'active';

-- 3. Single-use high-entropy MFA recovery codes (hashed at rest)
CREATE TABLE IF NOT EXISTS mfa_recovery_codes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mfa_recovery_codes_user ON mfa_recovery_codes(user_id, used_at);

-- 4. Least-privilege permissions & RLS hardening (matching 004 & 005)
DO $$
DECLARE
  t text;
  new_tables text[] := ARRAY['mfa_credentials', 'mfa_recovery_codes'];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    FOREACH t IN ARRAY new_tables LOOP
      EXECUTE format('ALTER TABLE public.%I OWNER TO framora_migration_owner', t);
      EXECUTE format('GRANT ALL ON public.%I TO framora_migration_owner', t);
    END LOOP;
  END IF;

  REVOKE ALL ON public.mfa_credentials FROM PUBLIC;
  REVOKE ALL ON public.mfa_recovery_codes FROM PUBLIC;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.mfa_credentials FROM anon;
    REVOKE ALL ON public.mfa_recovery_codes FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.mfa_credentials FROM authenticated;
    REVOKE ALL ON public.mfa_recovery_codes FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON public.mfa_credentials FROM service_role;
    REVOKE ALL ON public.mfa_recovery_codes FROM service_role;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.mfa_credentials TO framora_api;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.mfa_recovery_codes TO framora_api;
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
VALUES ('009_mfa_credentials_and_recovery', NOW())
ON CONFLICT (version) DO NOTHING;
