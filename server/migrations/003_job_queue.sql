-- FRAMORA Schema Migration 003: Postgres Table-Based Queue with FOR UPDATE SKIP LOCKED

CREATE OR REPLACE FUNCTION claim_render_job(
  p_worker_id TEXT,
  p_default_timeout INTEGER DEFAULT 300
)
RETURNS SETOF render_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_job render_jobs%ROWTYPE;
BEGIN
  -- 1. Scan for queued job or timed-out job with visibility timeout
  FOR v_job IN
    SELECT * FROM render_jobs
    WHERE (
      (status = 'queued' AND (claimed_at IS NULL OR claimed_at + (visibility_timeout_sec || ' seconds')::interval < NOW()))
      OR (
        status IN ('validating','preparing','aligning','planning','storyboarding','rendering','mixing','mastering','quality_checking','uploading')
        AND claimed_at IS NOT NULL
        AND claimed_at + (visibility_timeout_sec || ' seconds')::interval < NOW()
      )
    )
    AND dead_lettered_at IS NULL
    ORDER BY created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT 1
  LOOP
    -- Check if this was a timed-out job needing retry
    IF v_job.status != 'queued' THEN
      IF v_job.retry_count >= v_job.max_retries THEN
        -- Dead letter
        UPDATE render_jobs
        SET status = 'failed',
            dead_lettered_at = NOW(),
            error_user = 'Job exceeded maximum retry attempts',
            error_admin = 'Job visibility timed out and retry_count reached max_retries (' || v_job.max_retries || ')',
            updated_at = NOW()
        WHERE id = v_job.id;

        INSERT INTO render_events (id, job_id, type, message, metadata, created_at)
        VALUES (
          'evt_' || substr(md5(random()::text || clock_timestamp()::text), 1, 24),
          v_job.id,
          'error',
          'Job dead-lettered after exceeding maximum retry attempts',
          jsonb_build_object('retries', v_job.retry_count, 'worker', v_job.claimed_by),
          NOW()
        );
        -- Continue searching for next eligible job
        CONTINUE;
      ELSE
        -- Increment retry count
        v_job.retry_count := v_job.retry_count + 1;
        INSERT INTO render_events (id, job_id, type, message, metadata, created_at)
        VALUES (
          'evt_' || substr(md5(random()::text || clock_timestamp()::text), 1, 24),
          v_job.id,
          'warn',
          'Worker visibility timeout expired — retrying job (attempt ' || (v_job.retry_count + 1) || ')',
          jsonb_build_object('retry_count', v_job.retry_count, 'previous_worker', v_job.claimed_by),
          NOW()
        );
      END IF;
    END IF;

    -- Claim the job
    UPDATE render_jobs
    SET claimed_at = NOW(),
        claimed_by = p_worker_id,
        visibility_timeout_sec = COALESCE(p_default_timeout, 300),
        retry_count = v_job.retry_count,
        updated_at = NOW()
    WHERE id = v_job.id
    RETURNING * INTO v_job;

    RETURN NEXT v_job;
    RETURN;
  END LOOP;

  RETURN;
END;
$$;

INSERT INTO schema_migrations (version, applied_at)
VALUES ('003_job_queue', NOW())
ON CONFLICT (version) DO NOTHING;
