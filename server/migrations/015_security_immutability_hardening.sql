-- FRAMORA Schema Migration 015: Database Immutability, Credit Expiry & Render Reservation Binding

BEGIN;

-- 1. Add reservation expiry and render-job reservation binding
ALTER TABLE public.credit_reservations
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

ALTER TABLE public.render_jobs
  ADD COLUMN IF NOT EXISTS credit_reservation_id TEXT REFERENCES credit_reservations(id) ON DELETE RESTRICT;

-- 2. Revoke UPDATE/DELETE on immutable tables from framora_api & PUBLIC
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
    REVOKE UPDATE, DELETE ON public.plan_revisions FROM framora_api;
    REVOKE UPDATE, DELETE ON public.credit_ledger_entries FROM framora_api;
    REVOKE DELETE ON public.plan_approvals FROM framora_api;
  END IF;
  REVOKE UPDATE, DELETE ON public.plan_revisions FROM PUBLIC;
  REVOKE UPDATE, DELETE ON public.credit_ledger_entries FROM PUBLIC;
  REVOKE DELETE ON public.plan_approvals FROM PUBLIC;
END $$;

-- 3. Enforce PostgreSQL-level immutability triggers on plan_revisions and credit_ledger_entries
CREATE OR REPLACE FUNCTION public.trg_fn_immutable_plan_revisions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'plan_revisions rows are immutable: % is prohibited on revision %', TG_OP, OLD.id;
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_plan_revisions ON public.plan_revisions;
CREATE TRIGGER trg_immutable_plan_revisions
  BEFORE UPDATE OR DELETE ON public.plan_revisions
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_immutable_plan_revisions();

CREATE OR REPLACE FUNCTION public.trg_fn_immutable_credit_ledger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'credit_ledger_entries are append-only: % is prohibited on entry %', TG_OP, OLD.id;
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_credit_ledger ON public.credit_ledger_entries;
CREATE TRIGGER trg_immutable_credit_ledger
  BEFORE UPDATE OR DELETE ON public.credit_ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_immutable_credit_ledger();

INSERT INTO schema_migrations (version, applied_at)
VALUES ('015_security_immutability_hardening', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
