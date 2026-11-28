# OpenSpec Architecture Change Specification: Transaction-Pinned `PoolClient` & PostgreSQL RLS

**Change ID:** `OPENSPEC-DB-TX-RLS-016`  
**Status:** `VERIFIED` (Pending Owner Security Review / `ACCEPTED`)  
**Targets:** PostgreSQL 16 & PostgreSQL 17  

## 1. Existing Architecture & Limitations
- `server/lib/pg-client.ts` (`PostgresClientBridge`) dispatched synchronous `Atomics.wait()` queries over a `SharedArrayBuffer` to `server/lib/pg-worker.mjs`.
- `pg-worker.mjs` called `pool.query(sql, params)` for external PostgreSQL without pinning a `PoolClient` across `BEGIN ... COMMIT`.
- All internal-role RLS policies (`005`–`014`) used `USING (true) WITH CHECK (true)` for `framora_api`, `framora_worker`, and `framora_runner`.

## 2. Target Architecture
- **Async Transaction-Pinned Pool (`server/lib/pg-pool.ts`, `server/db.ts`):**
  - `withTransaction(ctx: TenantTxContext, fn: (tx: TxClient) => Promise<T>)` acquires one dedicated `PoolClient` (`max=20` API / `max=10` worker, `connectionTimeoutMillis=5000`, `idleTimeoutMillis=30000`, `statement_timeout=30000`), starts `BEGIN ISOLATION LEVEL READ COMMITTED` (or `REPEATABLE READ`), executes `set_config('app.tenant_id'|'app.user_id'|'app.role_context'|'app.purpose', ..., true)`, runs all `tx` queries on that pinned client, commits or rolls back, and releases the client in `finally` (destroying broken connections on rollback failure).
  - Legacy `pg-worker.mjs` `db.transaction()` also updated to pin a single `PoolClient` across `beginTx` / `commitTx` / `rollbackTx`.
- **Trusted Tenant Context & RLS (`016_transaction_pinned_tenant_rls.sql`):**
  - `app_current_tenant_id()` & `app_role_context()` read transaction-local GUCs.
  - All tenant-owned tables (`user_id`, `owner_user_id`, and parent-FK tables) enforce `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` and require `app_current_tenant_id()` match (or `app_role_context() = 'admin'` / `'worker'`).
  - `framora_runner` privileges and policies stripped from all tenant/auth/billing tables.
- **Trust-Boundary Limitation:** Custom GUCs (`set_config`) are defense-in-depth against missing `WHERE` clauses and cross-tenant bugs; they do not protect against arbitrary SQL execution if the shared `framora_api` role is compromised via SQL injection (mitigated by parameterized queries).

## 3. Acceptance Criteria
- Satisfies `DB-01` through `DB-20` verified in `tests/database-transaction-rls.test.ts`, `step4c-postgres-migration.test.ts` (PG 16.16), and `step4d-supabase-hardening.test.ts` (PG 17.12).
