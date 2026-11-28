# FRAMORA — Launch Security Review (Phase 1)

**Date:** 2026-11-27  
**Baseline:** OWASP ASVS Level 2

## 1. Domain Assessment

| Domain | Controls Verified | Status | Residual Risk / Blocker |
|---|---|---|---|
| **Authentication** | Scrypt password hashing, SHA-256 hashed `vistoon_session` cookies, `security_epoch` revocation, AES-256-GCM MFA + CAS `last_accepted_step` + `2^20` nonce limit (`mfa-crypto` 11/11, `mfa-auth-integration` 2/2), break-glass admin recovery (`security-auth-tokens` 2/2), non-disclosing signup (`AUD-09`). | **VERIFIED (Isolated)** | `EMAIL_PROVIDER` unset (`503` fail-closed); prod `/run/secrets/mfa_keys.json` mount not provisioned. |
| **Authorization** | `requireAuth`, `requireVerifiedEmail` across primary & secondary mutations (`AUD-05`), `requireAdmin`, `ownedOr404` (`404` on cross-tenant access including `messages.ts` `AUD-08`), `.strict()` Zod schemas. | **VERIFIED** | None in code. |
| **Database & RLS** | `withTransaction()` dedicated `PoolClient` pinning (`pg-pool.ts`, `pg-worker.mjs`), transaction-local `set_config('app.tenant_id', ..., true)`, `016_transaction_pinned_tenant_rls.sql` (`FORCE ROW LEVEL SECURITY`), non-superuser/non-`BYPASSRLS` roles, `015` immutability triggers (`database-transaction-rls` 4/4, `step4c` 56/56, `step4d` 40/40). | **VERIFIED** | Shared `framora_api` role relies on parameterized SQL so SQLi cannot invoke `set_config`. |
| **Upload & Asset** | Magic-byte sniffing (`sniffMime`), size/quota reservations, ZIP traversal/symlink/bomb checks (`step3` 39/39), EICAR + `clamscan` in both `/upload` & `/confirm-upload`, `scan_status` + `asset_scan_results` persistence, signed short-lived download URLs (`step6-storage` 37/37). | **VERIFIED (Code)** | Host `clamscan=False` (fails closed `503` in prod); live R2/S3 bucket unprovisioned. |
| **AI Security** | Default-deny deterministic planner, server-side `authorizeRenderFromApprovedPlan` against SHA-256 `plan_revisions` (`012`), `ai_usage_counters`, provider keys excluded from API (`step4c` & `step6` 163/163). | **VERIFIED** | `server/lib/llm.ts` lacks centralized circuit breaker (`REQ-BE-17`). |
| **Rendering Security** | `--network none --read-only --cap-drop ALL --security-opt no-new-privileges --pids-limit` container config, Ed25519 attestation (`step4b` 56/56 + 9 Docker-skipped). | **BLOCKED (Infra)** | Docker engine absent on host (`docker=False`). |
