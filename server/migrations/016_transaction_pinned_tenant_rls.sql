-- FRAMORA Schema Migration 016: Transaction-Pinned Tenant RLS Policies
-- Replaces permissive USING (true) / WITH CHECK (true) policies on tenant-owned tables
-- with transaction-scoped current_setting('app.tenant_id', true) enforcement.
-- Preserves existing data and backward compatibility with PostgreSQL 16 and 17.
-- Rollback / Forward-Recovery: Restore prior role policies or apply a forward migration
-- updating policy expressions; no schema columns or rows are dropped by this migration.

BEGIN;

CREATE OR REPLACE FUNCTION public.app_current_tenant_id()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '');
$$;

CREATE OR REPLACE FUNCTION public.app_role_context()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  SELECT COALESCE(NULLIF(current_setting('app.role_context', true), ''), '');
$$;

DO $$
DECLARE
  t text;
  direct_user_tables text[] := ARRAY[
    'projects', 'conversations', 'project_assets', 'scripts',
    'dna_collections', 'dna_transcripts', 'dna_findings', 'reference_profiles',
    'video_projects', 'render_jobs', 'usage_records',
    'media_probe_jobs', 'upload_reservations',
    'scene_plans', 'scene_planning_jobs', 'ai_usage_counters',
    'credit_accounts', 'credit_lots', 'credit_reservations', 'credit_ledger_entries',
    'asset_scan_results'
  ];
  worker_user_tables text[] := ARRAY[
    'render_jobs', 'media_probe_jobs', 'project_assets', 'video_projects',
    'scene_plans', 'scene_planning_jobs', 'ai_usage_counters', 'upload_reservations'
  ];
  owner_user_tables text[] := ARRAY[
    'production_plans', 'plan_revisions', 'plan_approvals'
  ];
  runner_revoked_tables text[] := ARRAY[
    'users', 'sessions', 'projects', 'conversations', 'conversation_messages',
    'scripts', 'dna_collections', 'dna_transcripts', 'dna_findings', 'reference_profiles',
    'video_projects', 'render_jobs', 'render_events', 'render_outputs', 'usage_records',
    'media_probe_jobs', 'upload_reservations', 'scene_plans', 'scenes', 'scene_planning_jobs',
    'ai_usage_counters', 'production_plans', 'plan_revisions', 'plan_approvals',
    'credit_accounts', 'credit_lots', 'credit_reservations', 'credit_ledger_entries',
    'payment_webhook_events', 'asset_scan_results',
    'mfa_credentials', 'mfa_recovery_codes', 'mfa_used_steps', 'mfa_recovery_tokens',
    'auth_tokens', 'mfa_key_usage', 'conversation_style_preferences'
  ];
BEGIN
  -- 1. Strip runner privileges and policies from tenant/auth/billing tables
  FOREACH t IN ARRAY runner_revoked_tables LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_runner') THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM framora_runner', t);
      END IF;
      EXECUTE format('DROP POLICY IF EXISTS p_%s_runner ON public.%I', t, t);
    END IF;
  END LOOP;

  -- 2. Direct user_id tenant-owned tables
  FOREACH t IN ARRAY direct_user_tables LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS p_%s_api ON public.%I', t, t);
      EXECUTE format('DROP POLICY IF EXISTS p_%s_worker ON public.%I', t, t);

      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
        EXECUTE format(
          'CREATE POLICY p_%s_api ON public.%I FOR ALL TO framora_api '
          'USING (public.app_role_context() = ''admin'' OR (public.app_current_tenant_id() IS NOT NULL AND user_id = public.app_current_tenant_id())) '
          'WITH CHECK (public.app_role_context() = ''admin'' OR (public.app_current_tenant_id() IS NOT NULL AND user_id = public.app_current_tenant_id()))',
          t, t
        );
      END IF;
    END IF;
  END LOOP;

  -- 3. Worker-scoped policies on direct user_id worker tables
  FOREACH t IN ARRAY worker_user_tables LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_worker') THEN
        EXECUTE format(
          'CREATE POLICY p_%s_worker ON public.%I FOR ALL TO framora_worker '
          'USING (public.app_role_context() = ''worker'' AND public.app_current_tenant_id() IS NOT NULL AND user_id = public.app_current_tenant_id()) '
          'WITH CHECK (public.app_role_context() = ''worker'' AND public.app_current_tenant_id() IS NOT NULL AND user_id = public.app_current_tenant_id())',
          t, t
        );
      END IF;
    END IF;
  END LOOP;

  -- 4. Direct owner_user_id tenant-owned tables (production_plans, plan_revisions, plan_approvals)
  FOREACH t IN ARRAY owner_user_tables LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS p_%s_api ON public.%I', t, t);

      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
        EXECUTE format(
          'CREATE POLICY p_%s_api ON public.%I FOR ALL TO framora_api '
          'USING (public.app_role_context() = ''admin'' OR (public.app_current_tenant_id() IS NOT NULL AND owner_user_id = public.app_current_tenant_id())) '
          'WITH CHECK (public.app_role_context() = ''admin'' OR (public.app_current_tenant_id() IS NOT NULL AND owner_user_id = public.app_current_tenant_id()))',
          t, t
        );
      END IF;
    END IF;
  END LOOP;

  -- 5. Parent-FK tenant-owned tables
  -- conversation_messages -> conversations.user_id
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'conversation_messages') THEN
    ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.conversation_messages FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS p_conversation_messages_api ON public.conversation_messages;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
      CREATE POLICY p_conversation_messages_api ON public.conversation_messages FOR ALL TO framora_api
        USING (
          public.app_role_context() = 'admin'
          OR (
            public.app_current_tenant_id() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.conversations c
              WHERE c.id = conversation_id AND c.user_id = public.app_current_tenant_id()
            )
          )
        )
        WITH CHECK (
          public.app_role_context() = 'admin'
          OR (
            public.app_current_tenant_id() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.conversations c
              WHERE c.id = conversation_id AND c.user_id = public.app_current_tenant_id()
            )
          )
        );
    END IF;
  END IF;

  -- conversation_style_preferences -> conversations.user_id
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'conversation_style_preferences') THEN
    ALTER TABLE public.conversation_style_preferences ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.conversation_style_preferences FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS p_conversation_style_preferences_api ON public.conversation_style_preferences;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
      CREATE POLICY p_conversation_style_preferences_api ON public.conversation_style_preferences FOR ALL TO framora_api
        USING (
          public.app_role_context() = 'admin'
          OR (
            public.app_current_tenant_id() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.conversations c
              WHERE c.id = conversation_id AND c.user_id = public.app_current_tenant_id()
            )
          )
        )
        WITH CHECK (
          public.app_role_context() = 'admin'
          OR (
            public.app_current_tenant_id() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.conversations c
              WHERE c.id = conversation_id AND c.user_id = public.app_current_tenant_id()
            )
          )
        );
    END IF;
  END IF;

  -- render_events -> render_jobs.user_id
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'render_events') THEN
    ALTER TABLE public.render_events ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.render_events FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS p_render_events_api ON public.render_events;
    DROP POLICY IF EXISTS p_render_events_worker ON public.render_events;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
      CREATE POLICY p_render_events_api ON public.render_events FOR ALL TO framora_api
        USING (
          public.app_role_context() = 'admin'
          OR (
            public.app_current_tenant_id() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.render_jobs j
              WHERE j.id = job_id AND j.user_id = public.app_current_tenant_id()
            )
          )
        )
        WITH CHECK (
          public.app_role_context() = 'admin'
          OR (
            public.app_current_tenant_id() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.render_jobs j
              WHERE j.id = job_id AND j.user_id = public.app_current_tenant_id()
            )
          )
        );
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_worker') THEN
      CREATE POLICY p_render_events_worker ON public.render_events FOR ALL TO framora_worker
        USING (
          public.app_role_context() = 'worker'
          AND public.app_current_tenant_id() IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.render_jobs j
            WHERE j.id = job_id AND j.user_id = public.app_current_tenant_id()
          )
        )
        WITH CHECK (
          public.app_role_context() = 'worker'
          AND public.app_current_tenant_id() IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.render_jobs j
            WHERE j.id = job_id AND j.user_id = public.app_current_tenant_id()
          )
        );
    END IF;
  END IF;

  -- render_outputs -> render_jobs.user_id
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'render_outputs') THEN
    ALTER TABLE public.render_outputs ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.render_outputs FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS p_render_outputs_api ON public.render_outputs;
    DROP POLICY IF EXISTS p_render_outputs_worker ON public.render_outputs;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
      CREATE POLICY p_render_outputs_api ON public.render_outputs FOR ALL TO framora_api
        USING (
          public.app_role_context() = 'admin'
          OR (
            public.app_current_tenant_id() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.render_jobs j
              WHERE j.id = job_id AND j.user_id = public.app_current_tenant_id()
            )
          )
        )
        WITH CHECK (
          public.app_role_context() = 'admin'
          OR (
            public.app_current_tenant_id() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.render_jobs j
              WHERE j.id = job_id AND j.user_id = public.app_current_tenant_id()
            )
          )
        );
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_worker') THEN
      CREATE POLICY p_render_outputs_worker ON public.render_outputs FOR ALL TO framora_worker
        USING (
          public.app_role_context() = 'worker'
          AND public.app_current_tenant_id() IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.render_jobs j
            WHERE j.id = job_id AND j.user_id = public.app_current_tenant_id()
          )
        )
        WITH CHECK (
          public.app_role_context() = 'worker'
          AND public.app_current_tenant_id() IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.render_jobs j
            WHERE j.id = job_id AND j.user_id = public.app_current_tenant_id()
          )
        );
    END IF;
  END IF;

  -- scenes -> scene_plans.user_id
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'scenes') THEN
    ALTER TABLE public.scenes ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.scenes FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS p_scenes_api ON public.scenes;
    DROP POLICY IF EXISTS p_scenes_worker ON public.scenes;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_api') THEN
      CREATE POLICY p_scenes_api ON public.scenes FOR ALL TO framora_api
        USING (
          public.app_role_context() = 'admin'
          OR (
            public.app_current_tenant_id() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.scene_plans sp
              WHERE sp.id = plan_id AND sp.user_id = public.app_current_tenant_id()
            )
          )
        )
        WITH CHECK (
          public.app_role_context() = 'admin'
          OR (
            public.app_current_tenant_id() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.scene_plans sp
              WHERE sp.id = plan_id AND sp.user_id = public.app_current_tenant_id()
            )
          )
        );
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'framora_worker') THEN
      CREATE POLICY p_scenes_worker ON public.scenes FOR ALL TO framora_worker
        USING (
          public.app_role_context() = 'worker'
          AND public.app_current_tenant_id() IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.scene_plans sp
            WHERE sp.id = plan_id AND sp.user_id = public.app_current_tenant_id()
          )
        )
        WITH CHECK (
          public.app_role_context() = 'worker'
          AND public.app_current_tenant_id() IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.scene_plans sp
            WHERE sp.id = plan_id AND sp.user_id = public.app_current_tenant_id()
          )
        );
    END IF;
  END IF;
END $$;

INSERT INTO schema_migrations (version, applied_at)
VALUES ('016_transaction_pinned_tenant_rls', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
