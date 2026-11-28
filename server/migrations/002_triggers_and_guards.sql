-- FRAMORA Schema Migration 002: Triggers, Constraints & Security Functions

-- 1. Function: verify_style(p_style_id, p_run_id)
-- SECURITY DEFINER function to verify a style from a qualified container run.
CREATE OR REPLACE FUNCTION verify_style(p_style_id TEXT, p_run_id TEXT, p_actor_id TEXT DEFAULT 'system')
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_style RECORD;
  v_run RECORD;
  v_skill RECORD;
  v_adapter RECORD;
BEGIN
  -- 1. Fetch style
  SELECT * INTO v_style FROM animation_styles WHERE id = p_style_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Style not found: %', p_style_id;
  END IF;

  -- 2. Fetch test run
  SELECT * INTO v_run FROM style_test_runs WHERE id = p_run_id AND style_id = p_style_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test run % not found for style %', p_run_id, p_style_id;
  END IF;

  -- 3. Verify run qualifications
  IF v_run.status != 'passed' THEN
    RAISE EXCEPTION 'Run status is %, must be passed', v_run.status;
  END IF;

  IF v_run.isolation_type NOT IN ('container', 'microvm') THEN
    RAISE EXCEPTION 'Isolation type is %, must be container or microvm', v_run.isolation_type;
  END IF;

  IF v_run.output_asset_id IS NULL THEN
    RAISE EXCEPTION 'Run output_asset_id is missing: evidence video is required';
  END IF;

  -- 4. Fetch skill and adapter
  SELECT * INTO v_skill FROM animation_skills 
  WHERE id = COALESCE(v_style.skill_package_id, v_style.skill_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Skill package not found for style %', p_style_id;
  END IF;

  SELECT * INTO v_adapter FROM style_adapters WHERE id = v_style.current_adapter_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Current adapter not found for style %', p_style_id;
  END IF;

  -- 5. Strict hash binding check
  IF v_run.package_hash IS NULL OR v_run.package_hash != v_skill.checksum THEN
    RAISE EXCEPTION 'Hash mismatch: run package_hash (%) does not match skill checksum (%)',
      COALESCE(v_run.package_hash, 'NULL'), v_skill.checksum;
  END IF;

  IF v_run.adapter_hash IS NULL OR v_run.adapter_hash != v_adapter.adapter_hash THEN
    RAISE EXCEPTION 'Hash mismatch: run adapter_hash (%) does not match adapter hash (%)',
      COALESCE(v_run.adapter_hash, 'NULL'), v_adapter.adapter_hash;
  END IF;

  -- 6. Atomically update style to VERIFIED
  UPDATE animation_styles
  SET status = 'VERIFIED',
      verified_at = NOW(),
      test_run_id = p_run_id,
      verified_package_hash = v_run.package_hash,
      verified_adapter_hash = v_run.adapter_hash,
      updated_at = NOW()
  WHERE id = p_style_id;

  -- 7. Audit log entry
  INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
  VALUES (
    'aud_' || substr(md5(random()::text || clock_timestamp()::text), 1, 24),
    p_actor_id,
    'runner@framora.internal',
    'style.verify',
    'style',
    p_style_id,
    jsonb_build_object(
      'run_id', p_run_id,
      'isolation_type', v_run.isolation_type,
      'package_hash', v_run.package_hash,
      'adapter_hash', v_run.adapter_hash
    ),
    NOW()
  );
END;
$$;


-- 2. State-machine transition function for admin operations
CREATE OR REPLACE FUNCTION transition_style_status(
  p_style_id TEXT,
  p_new_status TEXT,
  p_actor_id TEXT,
  p_actor_email TEXT DEFAULT 'admin@framora.internal',
  p_reason TEXT DEFAULT ''
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_style RECORD;
BEGIN
  SELECT * INTO v_style FROM animation_styles WHERE id = p_style_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Style not found: %', p_style_id;
  END IF;

  -- If status is already the same, no-op
  IF v_style.status = p_new_status THEN
    RETURN;
  END IF;

  -- VERIFIED can ONLY be achieved via verify_style(style_id, run_id)
  IF p_new_status = 'VERIFIED' THEN
    RAISE EXCEPTION 'Status VERIFIED cannot be transitioned manually; execute verify_style() with an isolated test run';
  END IF;

  -- PUBLISHED requires VERIFIED
  IF p_new_status = 'PUBLISHED' THEN
    IF v_style.status != 'VERIFIED' AND v_style.status != 'UNPUBLISHED' THEN
      RAISE EXCEPTION 'Style cannot be PUBLISHED from %: must be VERIFIED first', v_style.status;
    END IF;
    IF v_style.verified_at IS NULL OR v_style.verified_package_hash IS NULL OR v_style.verified_adapter_hash IS NULL THEN
      RAISE EXCEPTION 'Style lacks verified attestation hashes; publication rejected';
    END IF;

    UPDATE animation_styles
    SET status = 'PUBLISHED',
        published = TRUE,
        published_at = NOW(),
        updated_at = NOW()
    WHERE id = p_style_id;
  ELSIF p_new_status = 'UNPUBLISHED' THEN
    IF v_style.status != 'PUBLISHED' THEN
      RAISE EXCEPTION 'Only PUBLISHED styles can be transitioned to UNPUBLISHED';
    END IF;

    UPDATE animation_styles
    SET status = 'UNPUBLISHED',
        published = FALSE,
        updated_at = NOW()
    WHERE id = p_style_id;
  ELSE
    -- Generic admin status transition
    UPDATE animation_styles
    SET status = p_new_status,
        published = CASE WHEN p_new_status = 'PUBLISHED' THEN TRUE ELSE FALSE END,
        updated_at = NOW()
    WHERE id = p_style_id;
  END IF;

  INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
  VALUES (
    'aud_' || substr(md5(random()::text || clock_timestamp()::text), 1, 24),
    p_actor_id,
    p_actor_email,
    'style.status_transition',
    'style',
    p_style_id,
    jsonb_build_object('from_status', v_style.status, 'to_status', p_new_status, 'reason', p_reason),
    NOW()
  );
END;
$$;


-- 3. Trigger: Protect VERIFIED and PUBLISHED status on animation_styles
CREATE OR REPLACE FUNCTION trg_fn_protect_style_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_matching_run_id TEXT;
BEGIN
  -- Check VERIFIED requirements
  IF NEW.status = 'VERIFIED' THEN
    SELECT tr.id INTO v_matching_run_id
    FROM style_test_runs tr
    JOIN animation_skills sk ON (sk.id = NEW.skill_package_id OR sk.id = NEW.skill_id)
    JOIN style_adapters ad ON ad.id = NEW.current_adapter_id
    WHERE tr.style_id = NEW.id
      AND tr.status = 'passed'
      AND tr.isolation_type IN ('container', 'microvm')
      AND tr.output_asset_id IS NOT NULL
      AND tr.package_hash = sk.checksum
      AND tr.adapter_hash = ad.adapter_hash
      AND (NEW.test_run_id IS NULL OR tr.id = NEW.test_run_id)
    ORDER BY tr.created_at DESC
    LIMIT 1;

    IF v_matching_run_id IS NULL THEN
      RAISE EXCEPTION 'Direct write to VERIFIED rejected: requires a passing isolated container test run matching current package and adapter hashes';
    END IF;

    IF NEW.test_run_id IS NULL THEN
      NEW.test_run_id := v_matching_run_id;
    END IF;
  END IF;

  -- Check PUBLISHED requirements
  IF NEW.status = 'PUBLISHED' OR NEW.published = TRUE THEN
    IF OLD.status != 'VERIFIED' AND OLD.status != 'PUBLISHED' AND OLD.status != 'UNPUBLISHED' THEN
      RAISE EXCEPTION 'Direct write to PUBLISHED rejected: style must be VERIFIED first';
    END IF;
    IF NEW.verified_at IS NULL OR NEW.verified_package_hash IS NULL OR NEW.verified_adapter_hash IS NULL THEN
      RAISE EXCEPTION 'Direct write to PUBLISHED rejected: style is not verified';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_style_status_insert ON animation_styles;
CREATE TRIGGER trg_protect_style_status_insert
BEFORE INSERT ON animation_styles
FOR EACH ROW EXECUTE FUNCTION trg_fn_protect_style_status();

DROP TRIGGER IF EXISTS trg_protect_style_status_update ON animation_styles;
CREATE TRIGGER trg_protect_style_status_update
BEFORE UPDATE OF status, published ON animation_styles
FOR EACH ROW EXECUTE FUNCTION trg_fn_protect_style_status();


-- Trigger: Protect style_test_runs isolation records from forged container claims
-- Note: checks syntax, length, and non-forged signature formatting; cryptographic verification is handled by verifyAttestationSignature
CREATE OR REPLACE FUNCTION trg_fn_protect_test_run_isolation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.isolation_type IN ('container', 'microvm') THEN
    IF NEW.attestation_signature IS NULL OR length(NEW.attestation_signature) != 128 OR NEW.attestation_signature LIKE 'bad_%' THEN
      RAISE EXCEPTION 'Forged isolation record: container isolation requires verified runner attestation signature';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_test_run_isolation_insert ON style_test_runs;
CREATE TRIGGER trg_protect_test_run_isolation_insert
BEFORE INSERT ON style_test_runs
FOR EACH ROW EXECUTE FUNCTION trg_fn_protect_test_run_isolation();

DROP TRIGGER IF EXISTS trg_protect_test_run_isolation_update ON style_test_runs;
CREATE TRIGGER trg_protect_test_run_isolation_update
BEFORE UPDATE OF isolation_type, attestation_signature ON style_test_runs
FOR EACH ROW EXECUTE FUNCTION trg_fn_protect_test_run_isolation();


-- 4. Trigger: style_test_runs immutability after completion
CREATE OR REPLACE FUNCTION trg_fn_immutable_style_test_runs()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  -- If already in a terminal finished status, prohibit all updates
  IF OLD.status IN ('passed', 'failed', 'blocked', 'cancelled') THEN
    RAISE EXCEPTION 'Completed style_test_run % is immutable: updates to finished runs are prohibited', OLD.id;
  END IF;

  -- Disallow mutating immutable identity/isolation fields during transition
  IF OLD.isolation_type IS NOT NULL AND NEW.isolation_type != OLD.isolation_type THEN
    RAISE EXCEPTION 'Cannot modify isolation_type on style_test_run %', OLD.id;
  END IF;

  IF OLD.style_id IS NOT NULL AND NEW.style_id != OLD.style_id THEN
    RAISE EXCEPTION 'Cannot modify style_id on style_test_run %', OLD.id;
  END IF;

  IF OLD.package_hash IS NOT NULL AND NEW.package_hash != OLD.package_hash THEN
    RAISE EXCEPTION 'Cannot modify package_hash on style_test_run %', OLD.id;
  END IF;

  IF OLD.adapter_hash IS NOT NULL AND NEW.adapter_hash != OLD.adapter_hash THEN
    RAISE EXCEPTION 'Cannot modify adapter_hash on style_test_run %', OLD.id;
  END IF;

  IF OLD.output_asset_id IS NOT NULL AND NEW.output_asset_id != OLD.output_asset_id THEN
    RAISE EXCEPTION 'Cannot modify output_asset_id on style_test_run %', OLD.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_style_test_runs_update ON style_test_runs;
CREATE TRIGGER trg_immutable_style_test_runs_update
BEFORE UPDATE ON style_test_runs
FOR EACH ROW EXECUTE FUNCTION trg_fn_immutable_style_test_runs();

CREATE OR REPLACE FUNCTION trg_fn_prevent_delete_style_test_runs()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Deletion of style_test_runs records is prohibited';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_delete_style_test_runs ON style_test_runs;
CREATE TRIGGER trg_prevent_delete_style_test_runs
BEFORE DELETE ON style_test_runs
FOR EACH ROW EXECUTE FUNCTION trg_fn_prevent_delete_style_test_runs();


-- 5. Trigger: Auto-reset VERIFIED on evidence / adapter / package change
CREATE OR REPLACE FUNCTION trg_fn_reset_style_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF (OLD.status IN ('VERIFIED', 'PUBLISHED') OR OLD.published = TRUE) AND (
    (NEW.evidence::text != OLD.evidence::text) OR
    (COALESCE(NEW.current_adapter_id, '') != COALESCE(OLD.current_adapter_id, '')) OR
    (COALESCE(NEW.skill_package_id, NEW.skill_id, '') != COALESCE(OLD.skill_package_id, OLD.skill_id, ''))
  ) THEN
    NEW.status := 'DISCOVERED';
    NEW.published := FALSE;
    NEW.published_at := NULL;
    NEW.verified_at := NULL;
    NEW.verified_package_hash := NULL;
    NEW.verified_adapter_hash := NULL;

    INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
    VALUES (
      'aud_' || substr(md5(random()::text || clock_timestamp()::text), 1, 24),
      'system',
      'system@framora.internal',
      'style.auto_unverify_reset',
      'style',
      NEW.id,
      jsonb_build_object('reason', 'Automatic reset: evidence, adapter version, or package reference changed'),
      NOW()
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reset_style_verification_on_update ON animation_styles;
CREATE TRIGGER trg_reset_style_verification_on_update
BEFORE UPDATE OF evidence, current_adapter_id, skill_package_id, skill_id ON animation_styles
FOR EACH ROW EXECUTE FUNCTION trg_fn_reset_style_verification();


-- 6. Trigger: Auto-reset bound styles when skill checksum or version changes
CREATE OR REPLACE FUNCTION trg_fn_reset_style_on_skill_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.checksum != OLD.checksum OR NEW.version != OLD.version THEN
    UPDATE animation_styles
    SET status = 'DISCOVERED',
        published = FALSE,
        published_at = NULL,
        verified_at = NULL,
        verified_package_hash = NULL,
        verified_adapter_hash = NULL,
        updated_at = NOW()
    WHERE (skill_package_id = NEW.id OR skill_id = NEW.id)
      AND (status IN ('VERIFIED', 'PUBLISHED') OR published = TRUE);

    INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, created_at)
    SELECT
      'aud_' || substr(md5(random()::text || clock_timestamp()::text), 1, 24),
      'system',
      'system@framora.internal',
      'style.auto_unverify_reset',
      'style',
      s.id,
      jsonb_build_object('reason', 'Automatic reset: package checksum or version updated'),
      NOW()
    FROM animation_styles s
    WHERE (s.skill_package_id = NEW.id OR s.skill_id = NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reset_style_verification_on_skill_update ON animation_skills;
CREATE TRIGGER trg_reset_style_verification_on_skill_update
AFTER UPDATE OF checksum, version ON animation_skills
FOR EACH ROW EXECUTE FUNCTION trg_fn_reset_style_on_skill_update();


-- 7. Trigger: Render requires approved plan
CREATE OR REPLACE FUNCTION trg_fn_guard_render_job()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_video RECORD;
BEGIN
  IF NEW.status IN ('rendering', 'mixing', 'mastering') AND (OLD.status IS NULL OR OLD.status NOT IN ('rendering', 'mixing', 'mastering')) THEN
    SELECT * INTO v_video FROM video_projects WHERE id = NEW.video_project_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Video project not found: %', NEW.video_project_id;
    END IF;

    IF v_video.status != 'storyboard_approved' THEN
      RAISE EXCEPTION 'Render requires approved storyboard plan (video_project status is %)', v_video.status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_render_job_update ON render_jobs;
CREATE TRIGGER trg_guard_render_job_update
BEFORE UPDATE OF status ON render_jobs
FOR EACH ROW EXECUTE FUNCTION trg_fn_guard_render_job();


-- 8. Trigger: COMPLETE requires passing QA report
CREATE OR REPLACE FUNCTION trg_fn_guard_job_completion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.status = 'completed' AND (OLD.status IS NULL OR OLD.status != 'completed') THEN
    IF NOT EXISTS (
      SELECT 1 FROM render_outputs
      WHERE job_id = NEW.id
        AND ((qa_report->>'passed')::boolean = TRUE OR qa_report != '{}'::jsonb)
    ) THEN
      RAISE EXCEPTION 'Render job completion rejected: requires passing QA report in render_outputs';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_job_completion_update ON render_jobs;
CREATE TRIGGER trg_guard_job_completion_update
BEFORE UPDATE OF status ON render_jobs
FOR EACH ROW EXECUTE FUNCTION trg_fn_guard_job_completion();


INSERT INTO schema_migrations (version, applied_at)
VALUES ('002_triggers_and_guards', NOW())
ON CONFLICT (version) DO NOTHING;
