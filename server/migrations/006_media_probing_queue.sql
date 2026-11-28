-- FRAMORA Schema Migration 006: Media Probing Queue, Visual Modes & Direction Modes

-- 1. Update project_assets status check constraint to include 'processing'
DO $$
BEGIN
  ALTER TABLE public.project_assets DROP CONSTRAINT IF EXISTS project_assets_status_check;
  ALTER TABLE public.project_assets ADD CONSTRAINT project_assets_status_check 
    CHECK (status IN ('quarantine', 'processing', 'ready', 'rejected'));
EXCEPTION
  WHEN undefined_table THEN NULL;
END $$;

-- 2. Align visual_mode values (custom, user_selected, hybrid)
DO $$
BEGIN
  -- Normalize existing records if any used legacy values
  UPDATE public.conversations SET visual_mode = 'user_selected' WHERE visual_mode NOT IN ('custom', 'user_selected', 'hybrid');
  
  ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS conversations_visual_mode_check;
  ALTER TABLE public.conversations ADD CONSTRAINT conversations_visual_mode_check
    CHECK (visual_mode IN ('custom', 'user_selected', 'hybrid'));
EXCEPTION
  WHEN undefined_table THEN NULL;
END $$;

-- 3. Align direction_mode values to all three options: ('ask', 'auto', 'plan')
DO $$
BEGIN
  -- Normalize existing records if any used legacy values
  UPDATE public.conversations SET direction_mode = 'ask' WHERE direction_mode NOT IN ('ask', 'auto', 'plan');

  ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS conversations_direction_mode_check;
  ALTER TABLE public.conversations ADD CONSTRAINT conversations_direction_mode_check
    CHECK (direction_mode IN ('ask', 'auto', 'plan'));
EXCEPTION
  WHEN undefined_table THEN NULL;
END $$;

-- 4. Create media_probe_jobs table for asynchronous background probing
CREATE TABLE IF NOT EXISTS public.media_probe_jobs (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES public.project_assets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  error TEXT,
  claimed_at TIMESTAMPTZ,
  claimed_by TEXT,
  visibility_timeout_sec INTEGER NOT NULL DEFAULT 60,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_probe_jobs_status_claimed 
  ON public.media_probe_jobs(status, claimed_at);

-- 5. Atomic job claiming function using FOR UPDATE SKIP LOCKED
CREATE OR REPLACE FUNCTION public.claim_media_probe_job(
  p_worker_id TEXT,
  p_timeout_sec INTEGER DEFAULT 60
)
RETURNS SETOF public.media_probe_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_job public.media_probe_jobs%ROWTYPE;
BEGIN
  FOR v_job IN
    SELECT * FROM public.media_probe_jobs
    WHERE (
      (status = 'queued' AND (claimed_at IS NULL OR claimed_at + (visibility_timeout_sec || ' seconds')::interval < NOW()))
      OR (
        status = 'processing'
        AND claimed_at IS NOT NULL
        AND claimed_at + (visibility_timeout_sec || ' seconds')::interval < NOW()
      )
    )
    ORDER BY created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT 1
  LOOP
    IF v_job.attempts >= v_job.max_attempts THEN
      UPDATE public.media_probe_jobs
      SET status = 'failed',
          error = 'Exceeded maximum probe retry attempts (' || v_job.max_attempts || ')',
          updated_at = NOW()
      WHERE id = v_job.id;
      CONTINUE;
    END IF;

    UPDATE public.media_probe_jobs
    SET status = 'processing',
        claimed_at = NOW(),
        claimed_by = p_worker_id,
        visibility_timeout_sec = COALESCE(p_timeout_sec, 60),
        attempts = v_job.attempts + 1,
        updated_at = NOW()
    WHERE id = v_job.id
    RETURNING * INTO v_job;

    RETURN NEXT v_job;
    RETURN;
  END LOOP;
END;
$$;

-- 6. Permissions and Ownership
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    ALTER TABLE public.media_probe_jobs OWNER TO framora_migration_owner;
    ALTER FUNCTION public.claim_media_probe_job(TEXT, INTEGER) OWNER TO framora_migration_owner;
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_probe_jobs TO framora_api;
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
    GRANT SELECT, UPDATE ON public.media_probe_jobs TO framora_worker;
    GRANT EXECUTE ON FUNCTION public.claim_media_probe_job(TEXT, INTEGER) TO framora_worker;
  END IF;
END $$;

-- 7. Row Level Security for media_probe_jobs
ALTER TABLE public.media_probe_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_probe_jobs FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Revoke from public/anon/authenticated
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.media_probe_jobs FROM anon, authenticated, PUBLIC;
  END IF;

  -- Create explicit policies for internal roles
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
    DROP POLICY IF EXISTS p_media_probe_jobs_api ON public.media_probe_jobs;
    CREATE POLICY p_media_probe_jobs_api ON public.media_probe_jobs
      FOR ALL TO framora_api USING (true) WITH CHECK (true);
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
    DROP POLICY IF EXISTS p_media_probe_jobs_worker ON public.media_probe_jobs;
    CREATE POLICY p_media_probe_jobs_worker ON public.media_probe_jobs
      FOR ALL TO framora_worker USING (true) WITH CHECK (true);
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    DROP POLICY IF EXISTS p_media_probe_jobs_owner ON public.media_probe_jobs;
    CREATE POLICY p_media_probe_jobs_owner ON public.media_probe_jobs
      FOR ALL TO framora_migration_owner USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 8. upload_reservations table for atomic quota tracking
CREATE TABLE IF NOT EXISTS public.upload_reservations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expected_size BIGINT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_upload_reservations_user_expires
  ON public.upload_reservations(user_id, expires_at);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    ALTER TABLE public.upload_reservations OWNER TO framora_migration_owner;
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.upload_reservations TO framora_api;
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
    GRANT SELECT, UPDATE, DELETE ON public.upload_reservations TO framora_worker;
  END IF;
END $$;

ALTER TABLE public.upload_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upload_reservations FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.upload_reservations FROM anon, authenticated, PUBLIC;
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
    DROP POLICY IF EXISTS p_upload_reservations_api ON public.upload_reservations;
    CREATE POLICY p_upload_reservations_api ON public.upload_reservations
      FOR ALL TO framora_api USING (true) WITH CHECK (true);
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
    DROP POLICY IF EXISTS p_upload_reservations_worker ON public.upload_reservations;
    CREATE POLICY p_upload_reservations_worker ON public.upload_reservations
      FOR ALL TO framora_worker USING (true) WITH CHECK (true);
  END IF;

  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    DROP POLICY IF EXISTS p_upload_reservations_owner ON public.upload_reservations;
    CREATE POLICY p_upload_reservations_owner ON public.upload_reservations
      FOR ALL TO framora_migration_owner USING (true) WITH CHECK (true);
  END IF;
END $$;

