import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Client } from 'pg';
import { createPgTransactionDatabase } from '../server/lib/pg-pool.ts';

const PG_PORT = 54325;
const PG_USER = 'postgres';
const PG_PASS = 'FramoraTestPg16!2026';
const PG_DB = 'framora_rls_test';

let embeddedPg: EmbeddedPostgres | null = null;
let ownerClient: Client;
let apiDb: ReturnType<typeof createPgTransactionDatabase>;
let workerDb: ReturnType<typeof createPgTransactionDatabase>;
let runnerDb: ReturnType<typeof createPgTransactionDatabase>;

const tenantA = 'usr_rls_tenant_a';
const tenantB = 'usr_rls_tenant_b';
const projA = 'prj_rls_a';
const projB = 'prj_rls_b';
const convA = 'cnv_rls_a';
const convB = 'cnv_rls_b';
const jobA = 'job_rls_a';
const jobB = 'job_rls_b';

test.before(async () => {
  const dataDir = path.join(process.cwd(), 'data', 'db_rls_test');
  if (fs.existsSync(dataDir)) fs.rmSync(dataDir, { recursive: true, force: true });

  embeddedPg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: PG_USER,
    password: PG_PASS,
    port: PG_PORT,
    persistent: false,
  });
  await embeddedPg.initialise();
  await embeddedPg.start();
  await embeddedPg.createDatabase(PG_DB);

  const superClient = new Client({ host: '127.0.0.1', port: PG_PORT, user: PG_USER, password: PG_PASS, database: PG_DB });
  await superClient.connect();

  await superClient.query(`
    CREATE ROLE framora_migration_owner WITH LOGIN PASSWORD 'owner_pass_rls' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_api WITH LOGIN PASSWORD 'api_pass_rls' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_worker WITH LOGIN PASSWORD 'worker_pass_rls' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_runner WITH LOGIN PASSWORD 'runner_pass_rls' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN;
    ALTER DATABASE ${PG_DB} OWNER TO framora_migration_owner;
    GRANT ALL ON SCHEMA public TO framora_migration_owner;
    UPDATE pg_cast SET castcontext = 'i' WHERE castsource = 'integer'::regtype AND casttarget = 'boolean'::regtype;
  `);
  await superClient.end();

  ownerClient = new Client({
    host: '127.0.0.1',
    port: PG_PORT,
    user: 'framora_migration_owner',
    password: 'owner_pass_rls',
    database: PG_DB,
  });
  await ownerClient.connect();

  const migrationsDir = path.join(process.cwd(), 'server', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await ownerClient.query(sql);
  }

  // Seed two distinct tenants and resources as migration owner
  await ownerClient.query(
    `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, created_at)
     VALUES ($1, 'ta@test.local', 'h', 'Tenant A', 'user', true, NOW()),
            ($2, 'tb@test.local', 'h', 'Tenant B', 'user', true, NOW())`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO projects (id, user_id, name, title, format, language, aspect_ratio, status, created_at, updated_at)
     VALUES ($1, $2, 'Project A', 'Project A', 'short', 'en', '16:9', 'active', NOW(), NOW()),
            ($3, $4, 'Project B', 'Project B', 'short', 'en', '16:9', 'active', NOW(), NOW())`,
    [projA, tenantA, projB, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO conversations (id, project_id, user_id, title, aspect_ratio, created_at, updated_at)
     VALUES ($1, $2, $3, 'Conv A', '16:9', NOW(), NOW()),
            ($4, $5, $6, 'Conv B', '16:9', NOW(), NOW())`,
    [convA, projA, tenantA, convB, projB, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO video_projects (id, project_id, user_id, aspect_ratio, resolution, status, created_at, updated_at)
     VALUES ('vp_a', $1, $2, '16:9', '1920x1080', 'draft', NOW(), NOW()),
            ('vp_b', $3, $4, '16:9', '1920x1080', 'draft', NOW(), NOW())`,
    [projA, tenantA, projB, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO render_jobs (id, video_project_id, project_id, user_id, status, progress, engine, queued_at, created_at, updated_at)
     VALUES ($1, 'vp_a', $2, $3, 'queued', 0, 'ref', NOW(), NOW(), NOW()),
            ($4, 'vp_b', $5, $6, 'queued', 0, 'ref', NOW(), NOW(), NOW())`,
    [jobA, projA, tenantA, jobB, projB, tenantB],
  );

  apiDb = createPgTransactionDatabase(`postgres://framora_api:api_pass_rls@127.0.0.1:${PG_PORT}/${PG_DB}`, {
    max: 4,
    connectionTimeoutMillis: 500,
  });
  workerDb = createPgTransactionDatabase(`postgres://framora_worker:worker_pass_rls@127.0.0.1:${PG_PORT}/${PG_DB}`, {
    max: 2,
    connectionTimeoutMillis: 500,
  });
  runnerDb = createPgTransactionDatabase(`postgres://framora_runner:runner_pass_rls@127.0.0.1:${PG_PORT}/${PG_DB}`, {
    max: 2,
    connectionTimeoutMillis: 500,
  });
});

test.after(async () => {
  await apiDb?.close();
  await workerDb?.close();
  await runnerDb?.close();
  await ownerClient?.end();
  if (embeddedPg) {
    try { await embeddedPg.stop(); } catch {}
  }
});

test('DB-09..DB-12: application roles are non-superuser, lack BYPASSRLS, and runner cannot access tenant tables', async () => {
  const res = await ownerClient.query(
    `SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname IN ('framora_api', 'framora_worker', 'framora_runner') ORDER BY rolname`,
  );
  assert.equal(res.rows.length, 3);
  for (const r of res.rows) {
    assert.equal(r.rolsuper, false, `${r.rolname} must not be superuser`);
    assert.equal(r.rolbypassrls, false, `${r.rolname} must not have BYPASSRLS`);
  }

  await assert.rejects(
    () =>
      runnerDb.withTransaction(
        { tenantId: tenantA, userId: tenantA, roleContext: 'runner', purpose: 'runner_denied' },
        (tx) => tx.all('SELECT * FROM projects'),
      ),
    /permission denied/,
  );
});

test('DB-07 & DB-08: framora_api RLS enforces tenant isolation and denies missing context', async () => {
  // Missing context denies all tenant-owned rows
  const missing = await apiDb.withTransaction(
    { tenantId: null, userId: null, roleContext: 'api', purpose: 'missing_ctx' },
    (tx) => tx.all('SELECT id FROM projects'),
  );
  assert.equal(missing.length, 0);

  // Tenant A reads only Project A
  const rowsA = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'read_a' },
    (tx) => tx.all('SELECT id FROM projects'),
  );
  assert.deepEqual(rowsA.map((r: any) => r.id), [projA]);

  // Tenant A cannot read, update, or delete Tenant B project
  const readB = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'cross_read' },
    (tx) => tx.get('SELECT id FROM projects WHERE id = $1', [projB]),
  );
  assert.equal(readB, undefined);

  const updB = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'cross_update' },
    (tx) => tx.run("UPDATE projects SET name = 'Hacked' WHERE id = $1", [projB]),
  );
  assert.equal(updB.changes, 0);

  const delB = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'cross_delete' },
    (tx) => tx.run('DELETE FROM projects WHERE id = $1', [projB]),
  );
  assert.equal(delB.changes, 0);

  // Tenant A cannot insert a row owned by Tenant B (RLS WITH CHECK 42501)
  await assert.rejects(
    () =>
      apiDb.withTransaction(
        { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'cross_insert' },
        (tx) =>
          tx.run(
            `INSERT INTO projects (id, user_id, name, format, language, aspect_ratio, status, created_at, updated_at)
             VALUES ('prj_forged', $1, 'Forged', 'short', 'en', '16:9', 'active', NOW(), NOW())`,
            [tenantB],
          ),
      ),
    /row-level security policy/,
  );
});

test('DB-01..DB-06: transaction pinning, pool connection reuse, rollback safety, and exhaustion', async () => {
  const singlePool = createPgTransactionDatabase(`postgres://framora_api:api_pass_rls@127.0.0.1:${PG_PORT}/${PG_DB}`, {
    max: 1,
    connectionTimeoutMillis: 250,
  });

  try {
    // 1. Verify all queries inside withTransaction use the same backend PID
    const pidA = await singlePool.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'pin_a' },
      async (tx) => {
        const p1 = (await tx.get<{ pid: number }>('SELECT pg_backend_pid() AS pid'))!.pid;
        const p2 = (await tx.get<{ pid: number }>('SELECT pg_backend_pid() AS pid'))!.pid;
        assert.equal(p1, p2);
        return p1;
      },
    );

    // 2. Reuse the exact same connection (max=1) with missing context -> must NOT see Tenant A
    const pidMissing = await singlePool.withTransaction(
      { tenantId: null, userId: null, roleContext: 'api', purpose: 'reuse_none' },
      async (tx) => {
        const pid = (await tx.get<{ pid: number }>('SELECT pg_backend_pid() AS pid'))!.pid;
        assert.equal(pid, pidA);
        const rows = await tx.all('SELECT id FROM projects');
        assert.equal(rows.length, 0);
        return pid;
      },
    );
    assert.equal(pidMissing, pidA);

    // 3. Rollback on error releases connection and clears local context
    let leakedTx: any = null;
    await assert.rejects(
      () =>
        singlePool.withTransaction(
          { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'rollback_test' },
          async (tx) => {
            leakedTx = tx;
            await tx.run("UPDATE projects SET name = 'ShouldRollback' WHERE id = $1", [projA]);
            throw new Error('Intentional failure');
          },
        ),
      /Intentional failure/,
    );
    await assert.rejects(() => leakedTx.get('SELECT 1'), /already been closed/);
    const statsAfterErr = singlePool.getPoolStats();
    assert.equal(statsAfterErr.idleCount, 1);

    // Verify rollback actually reverted the name
    const projRow = await singlePool.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'verify_rollback' },
      (tx) => tx.get<{ name: string }>('SELECT name FROM projects WHERE id = $1', [projA]),
    );
    assert.equal(projRow?.name, 'Project A');

    // 4. Nested BEGIN prohibited
    await assert.rejects(
      () =>
        singlePool.withTransaction(
          { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'nested_tx' },
          (tx) => tx.query('BEGIN'),
        ),
      /Nested or manual transaction control/,
    );

    // 5. Pool exhaustion fails safely within connectionTimeoutMillis
    let releaseBlocker!: () => void;
    const blockerDone = new Promise<void>((r) => { releaseBlocker = r; });
    const holdTx = singlePool.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'hold' },
      async () => { await blockerDone; },
    );
    await assert.rejects(
      () =>
        singlePool.withTransaction(
          { tenantId: tenantB, userId: tenantB, roleContext: 'api', purpose: 'exhausted' },
          (tx) => tx.get('SELECT 1'),
        ),
      /timeout|exceeded/i,
    );
    releaseBlocker();
    await holdTx;
  } finally {
    await singlePool.close();
  }
});

test('DB-06 & DB-13: concurrent tenant transactions and worker privilege scoping', async () => {
  // Concurrent Tenant A and Tenant B transactions use separate PIDs and never cross-contaminate
  const [resA, resB] = await Promise.all([
    apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'conc_a' },
      async (tx) => {
        const pid = (await tx.get<{ pid: number }>('SELECT pg_backend_pid() AS pid'))!.pid;
        const rows = await tx.all<{ id: string }>('SELECT id FROM projects');
        return { pid, ids: rows.map((r) => r.id) };
      },
    ),
    apiDb.withTransaction(
      { tenantId: tenantB, userId: tenantB, roleContext: 'api', purpose: 'conc_b' },
      async (tx) => {
        const pid = (await tx.get<{ pid: number }>('SELECT pg_backend_pid() AS pid'))!.pid;
        const rows = await tx.all<{ id: string }>('SELECT id FROM projects');
        return { pid, ids: rows.map((r) => r.id) };
      },
    ),
  ]);
  assert.deepEqual(resA.ids, [projA]);
  assert.deepEqual(resB.ids, [projB]);

  // Worker without roleContext='worker' or without tenantId sees 0 render_jobs
  const workerNoCtx = await workerDb.withTransaction(
    { tenantId: tenantA, userId: null, roleContext: 'api', purpose: 'wrong_role_ctx' },
    (tx) => tx.all('SELECT id FROM render_jobs'),
  );
  assert.equal(workerNoCtx.length, 0);

  // Worker with authorized worker context sees ONLY Tenant A's job
  const workerAuthorized = await workerDb.withTransaction(
    { tenantId: tenantA, userId: null, roleContext: 'worker', purpose: 'process_job_a' },
    (tx) => tx.all<{ id: string }>('SELECT id FROM render_jobs'),
  );
  assert.deepEqual(workerAuthorized.map((r) => r.id), [jobA]);

  // Benchmark: 10 sequential vs 10 concurrent tenant transactions
  const t0 = performance.now();
  for (let i = 0; i < 10; i++) {
    await apiDb.withTransaction(
      { tenantId: i % 2 === 0 ? tenantA : tenantB, userId: tenantA, roleContext: 'api', purpose: 'bench_seq' },
      (tx) => tx.all('SELECT id FROM projects'),
    );
  }
  const seqMs = Number((performance.now() - t0).toFixed(2));

  const t1 = performance.now();
  await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      apiDb.withTransaction(
        { tenantId: i % 2 === 0 ? tenantA : tenantB, userId: tenantA, roleContext: 'api', purpose: 'bench_conc' },
        (tx) => tx.all('SELECT id FROM projects'),
      ),
    ),
  );
  const concMs = Number((performance.now() - t1).toFixed(2));
  console.log(`[benchmark] 10 sequential tx: ${seqMs}ms | 10 concurrent tx: ${concMs}ms`);
});
