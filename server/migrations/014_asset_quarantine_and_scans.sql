-- FRAMORA Schema Migration 014: Asset Quarantine & Malware Scan Results

BEGIN;

ALTER TABLE public.project_assets
  ADD COLUMN IF NOT EXISTS scan_status TEXT NOT NULL DEFAULT 'pending_scan'
  CHECK (scan_status IN ('pending_scan', 'clean', 'infected', 'scan_failed'));

CREATE TABLE IF NOT EXISTS asset_scan_results (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES project_assets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scanner TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('clean', 'infected', 'scan_failed')),
  signature_name TEXT,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_asset_scan_results_asset ON asset_scan_results(asset_id, scanned_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    ALTER TABLE public.asset_scan_results OWNER TO framora_migration_owner;
    GRANT ALL ON public.asset_scan_results TO framora_migration_owner;
  END IF;

  REVOKE ALL ON public.asset_scan_results FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.asset_scan_results FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.asset_scan_results FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON public.asset_scan_results FROM service_role;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
    GRANT SELECT, INSERT ON public.asset_scan_results TO framora_api;
  END IF;

  ALTER TABLE public.asset_scan_results ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS p_asset_scan_results_owner ON public.asset_scan_results;
  DROP POLICY IF EXISTS p_asset_scan_results_api ON public.asset_scan_results;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    CREATE POLICY p_asset_scan_results_owner ON public.asset_scan_results TO framora_migration_owner USING (true) WITH CHECK (true);
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
    CREATE POLICY p_asset_scan_results_api ON public.asset_scan_results TO framora_api USING (true) WITH CHECK (true);
  END IF;
END $$;

INSERT INTO schema_migrations (version, applied_at)
VALUES ('014_asset_quarantine_and_scans', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
