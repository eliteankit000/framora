-- FRAMORA Schema Migration 017: Razorpay Sandbox Payment Orders & RLS
BEGIN;

CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('razorpay')),
  provider_order_id TEXT NOT NULL UNIQUE,
  pack_id TEXT NOT NULL,
  credits INTEGER NOT NULL CHECK (credits > 0),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (currency IN ('INR', 'USD')),
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed', 'refunded')),
  provider_payment_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, created_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    ALTER TABLE public.payment_orders OWNER TO framora_migration_owner;
    GRANT ALL ON public.payment_orders TO framora_migration_owner;
  END IF;
  REVOKE ALL ON public.payment_orders FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON public.payment_orders FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON public.payment_orders FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN REVOKE ALL ON public.payment_orders FROM service_role; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
    GRANT SELECT, INSERT, UPDATE ON public.payment_orders TO framora_api;
  END IF;

  ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.payment_orders FORCE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS p_payment_orders_owner ON public.payment_orders;
  DROP POLICY IF EXISTS p_payment_orders_api ON public.payment_orders;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
    CREATE POLICY p_payment_orders_owner ON public.payment_orders TO framora_migration_owner USING (true) WITH CHECK (true);
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
    CREATE POLICY p_payment_orders_api ON public.payment_orders FOR ALL TO framora_api
      USING (public.app_role_context() = 'admin' OR (public.app_current_tenant_id() IS NOT NULL AND user_id = public.app_current_tenant_id()))
      WITH CHECK (public.app_role_context() = 'admin' OR (public.app_current_tenant_id() IS NOT NULL AND user_id = public.app_current_tenant_id()));
  END IF;
END $$;

INSERT INTO schema_migrations (version, applied_at)
VALUES ('017_razorpay_orders_sandbox', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
