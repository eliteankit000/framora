-- FRAMORA Schema Migration 011: Schema Cleanup & Legacy Plaintext MFA Removal
-- 1. Formalize video_projects.auto_approve (removing boot-time DDL from server/index.ts)
-- 2. Safely drop legacy plaintext users.mfa_secret only after verifying zero non-null values exist

BEGIN;

-- 1. Formalize video_projects.auto_approve with safe default and nullability
ALTER TABLE public.video_projects
  ADD COLUMN IF NOT EXISTS auto_approve BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Fail-closed removal of legacy plaintext users.mfa_secret
DO $$
DECLARE
  legacy_count INTEGER := 0;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'users'
      AND column_name = 'mfa_secret'
  ) THEN
    SELECT COUNT(*) INTO legacy_count
    FROM public.users
    WHERE mfa_secret IS NOT NULL AND mfa_secret <> '';

    IF legacy_count > 0 THEN
      RAISE EXCEPTION 'Migration 011 aborted: % user(s) still have non-null legacy mfa_secret values. Complete encrypted MFA migration or approved disposal before dropping users.mfa_secret.', legacy_count;
    END IF;

    ALTER TABLE public.users DROP COLUMN mfa_secret;
  END IF;
END $$;

INSERT INTO schema_migrations (version, applied_at)
VALUES ('011_schema_cleanup', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
