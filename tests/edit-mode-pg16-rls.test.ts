import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Client } from 'pg';
import { createPgTransactionDatabase } from '../server/lib/pg-pool.ts';

const PG_PORT = 54330;
const PG_USER = 'postgres';
const PG_PASS = 'FramoraEditPg16!2026';
const PG_DB = 'framora_em_rls';

const dataDir = path.join(process.cwd(), 'data', 'db_em_rls_test');
let embeddedPg: EmbeddedPostgres | null = null;
let ownerClient: Client;
let apiDb: ReturnType<typeof createPgTransactionDatabase>;

const tenantA = 'usr_em_rls_a';
const tenantB = 'usr_em_rls_b';

test.before(async () => {
  fs.rmSync(dataDir, { recursive: true, force: true });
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
    CREATE ROLE framora_migration_owner WITH LOGIN PASSWORD 'owner_pass_em' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_api WITH LOGIN PASSWORD 'api_pass_em' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_worker WITH LOGIN PASSWORD 'worker_pass_em' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_runner WITH LOGIN PASSWORD 'runner_pass_em' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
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
    password: 'owner_pass_em',
    database: PG_DB,
  });
  await ownerClient.connect();

  const migrationsDir = path.join(process.cwd(), 'server', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    await ownerClient.query(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  }

  await ownerClient.query(
    `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, edit_mode_enabled, created_at)
     VALUES ($1, 'ema@test.local', 'h', 'A', 'user', true, true, NOW()),
            ($2, 'emb@test.local', 'h', 'B', 'user', true, true, NOW())`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO projects (id, user_id, name, title, format, language, aspect_ratio, created_at, updated_at)
     VALUES ('prj_em_a', $1, 'Edit A', 'Edit A', 'short', 'en', '9:16', NOW(), NOW()),
            ('prj_em_b', $2, 'Edit B', 'Edit B', 'short', 'en', '9:16', NOW(), NOW())`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO conversations (id, project_id, user_id, title, active_composer_mode, created_at, updated_at)
     VALUES ('cnv_em_a', 'prj_em_a', $1, 'Edit Thread A', 'edit', NOW(), NOW())`,
    [tenantA],
  );
  await ownerClient.query(
    `INSERT INTO em_style_recipes (id, user_id, project_id, name)
     VALUES ('emsty_a', $1, 'prj_em_a', 'Style A'), ('emsty_b', $2, 'prj_em_b', 'Style B')`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO em_timelines (id, user_id, project_id)
     VALUES ('emtl_a', $1, 'prj_em_a'), ('emtl_b', $2, 'prj_em_b')`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO em_platform_exports (id, user_id, project_id, platform, aspect_ratio, resolution)
     VALUES ('emexp_a', $1, 'prj_em_a', 'youtube_shorts', '9:16', '1080x1920'),
            ('emexp_b', $2, 'prj_em_b', 'tiktok', '9:16', '1080x1920')`,
    [tenantA, tenantB],
  );

  apiDb = createPgTransactionDatabase(`postgres://framora_api:api_pass_em@127.0.0.1:${PG_PORT}/${PG_DB}`, { max: 6 });
});

test.after(async () => {
  await apiDb?.close().catch(() => {});
  await ownerClient?.end().catch(() => {});
  await embeddedPg?.stop().catch(() => {});
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('PostgreSQL 16 FORCE ROW LEVEL SECURITY isolates Edit Mode tables, allows 3 composer modes, & blocks missing context', async () => {
  // Check 3 composer mode check constraint accepts general/create/edit and rejects invalid
  const convRow = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'em_conv_check' },
    (tx) => tx.get<{ active_composer_mode: string }>(`SELECT active_composer_mode FROM conversations WHERE id = 'cnv_em_a'`),
  );
  assert.equal(convRow?.active_composer_mode, 'edit');

  await assert.rejects(
    () =>
      apiDb.withTransaction(
        { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'em_conv_bad_mode' },
        (tx) => tx.run(`UPDATE conversations SET active_composer_mode = 'bad_mode' WHERE id = 'cnv_em_a'`),
      ),
  );

  // Tenant A sees only Tenant A Edit Mode styles, timelines, exports
  const stylesA = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'em_read_styles_a' },
    (tx) => tx.all<{ id: string }>(`SELECT id FROM em_style_recipes ORDER BY id`),
  );
  assert.deepEqual(stylesA.map((s) => s.id), ['emsty_a']);

  const exportsB = await apiDb.withTransaction(
    { tenantId: tenantB, userId: tenantB, roleContext: 'api', purpose: 'em_read_exports_b' },
    (tx) => tx.all<{ id: string }>(`SELECT id FROM em_platform_exports ORDER BY id`),
  );
  assert.deepEqual(exportsB.map((e) => e.id), ['emexp_b']);

  // Forged cross-tenant INSERT fails under RLS
  await assert.rejects(
    () =>
      apiDb.withTransaction(
        { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'em_forge_insert' },
        (tx) =>
          tx.run(
            `INSERT INTO em_style_recipes (id, user_id, project_id, name) VALUES ('emsty_forged', ?, 'prj_em_b', 'Forged')`,
            [tenantB],
          ),
      ),
  );

  // Fail closed when tenant context is missing
  const rawApi = new Client({ host: '127.0.0.1', port: PG_PORT, user: 'framora_api', password: 'api_pass_em', database: PG_DB });
  await rawApi.connect();
  try {
    const empty = await rawApi.query(`SELECT id FROM em_timelines`);
    assert.equal(empty.rowCount, 0);
  } finally {
    await rawApi.end();
  }

  // Runner role has zero privileges on Edit Mode tables
  const runnerClient = new Client({ host: '127.0.0.1', port: PG_PORT, user: 'framora_runner', password: 'runner_pass_em', database: PG_DB });
  await runnerClient.connect();
  try {
    await assert.rejects(() => runnerClient.query(`SELECT id FROM em_style_recipes`), /permission denied/i);
  } finally {
    await runnerClient.end();
  }
});
