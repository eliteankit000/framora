import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Client } from 'pg';
import { createPgTransactionDatabase } from '../server/lib/pg-pool.ts';

const PG_PORT = 54331;
const PG_USER = 'postgres';
const PG_PASS = 'FramoraRePg16!2026';
const PG_DB = 'framora_re_rls';

const dataDir = path.join(process.cwd(), 'data', 'db_re_rls_test');
let embeddedPg: EmbeddedPostgres | null = null;
let ownerClient: Client;
let apiDb: ReturnType<typeof createPgTransactionDatabase>;

const tenantA = 'usr_re_rls_a';
const tenantB = 'usr_re_rls_b';
const adminId = 'usr_re_rls_admin';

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
    CREATE ROLE framora_migration_owner WITH LOGIN PASSWORD 'owner_pass_re' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_api WITH LOGIN PASSWORD 'api_pass_re' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_worker WITH LOGIN PASSWORD 'worker_pass_re' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_runner WITH LOGIN PASSWORD 'runner_pass_re' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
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
    password: 'owner_pass_re',
    database: PG_DB,
  });
  await ownerClient.connect();

  const migrationsDir = path.join(process.cwd(), 'server', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    await ownerClient.query(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  }

  await ownerClient.query(
    `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, reverse_engineering_mode_enabled, created_at)
     VALUES ($1, 'rea@test.local', 'h', 'RE A', 'user', true, true, NOW()),
            ($2, 'reb@test.local', 'h', 'RE B', 'user', true, true, NOW()),
            ($3, 'readmin@test.local', 'h', 'RE Admin', 'admin', true, true, NOW())`,
    [tenantA, tenantB, adminId],
  );
  await ownerClient.query(
    `INSERT INTO projects (id, user_id, name, title, format, language, aspect_ratio, created_at, updated_at)
     VALUES ('prj_re_a', $1, 'RE A', 'RE A', 'short', 'en', '9:16', NOW(), NOW()),
            ('prj_re_b', $2, 'RE B', 'RE B', 'short', 'en', '9:16', NOW(), NOW())`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO conversations (id, project_id, user_id, title, active_composer_mode, created_at, updated_at)
     VALUES ('cnv_re_a', 'prj_re_a', $1, 'RE Thread A', 'reverse_engineering', NOW(), NOW())`,
    [tenantA],
  );
  await ownerClient.query(
    `INSERT INTO re_analysis_sets (id, user_id, project_id, title)
     VALUES ('reset_a', $1, 'prj_re_a', 'Set A'), ('reset_b', $2, 'prj_re_b', 'Set B')`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO re_style_profiles (id, user_id, project_id, analysis_set_id, name)
     VALUES ('resty_a', $1, 'prj_re_a', 'reset_a', 'Style A'),
            ('resty_b', $2, 'prj_re_b', 'reset_b', 'Style B')`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO re_style_profile_revisions (id, style_profile_id, user_id, revision_number, edit_ast_json, content_hash)
     VALUES ('rerev_a1', 'resty_a', $1, 1, '{"schemaVersion":"1.0"}', 'hash_a1'),
            ('rerev_b1', 'resty_b', $2, 1, '{"schemaVersion":"1.0"}', 'hash_b1')`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO re_style_previews (id, user_id, project_id, style_profile_id, style_revision_id, revision_content_hash, target_duration_sec, aspect_ratio, video_storage_key, qa_passed, status)
     VALUES ('reprev_a1', $1, 'prj_re_a', 'resty_a', 'rerev_a1', 'hash_a1', 10, '9:16', 're-previews/demo_a1.mp4', TRUE, 'ready')`,
    [tenantA],
  );
  await ownerClient.query(
    `INSERT INTO re_personal_video_templates (id, user_id, project_id, source_style_profile_id, source_style_revision_id, source_style_hash, name)
     VALUES ('retpl_a', $1, 'prj_re_a', 'resty_a', 'rerev_a1', 'hash_a1', 'Tpl A'),
            ('retpl_b', $2, 'prj_re_b', 'resty_b', 'rerev_b1', 'hash_b1', 'Tpl B')`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO re_personal_video_template_revisions (id, template_id, user_id, revision_number, source_style_revision_id, source_style_hash, content_hash)
     VALUES ('retrev_a1', 'retpl_a', $1, 1, 'rerev_a1', 'hash_a1', 'tpl_hash_a1')`,
    [tenantA],
  );
  await ownerClient.query(
    `INSERT INTO re_style_submissions (id, user_id, style_profile_id, style_profile_revision_id, style_content_hash, preview_id, title, rights_attested, original_demo_verified, status)
     VALUES ('resub_a1', $1, 'resty_a', 'rerev_a1', 'hash_a1', 'reprev_a1', 'Curated Test Style', TRUE, TRUE, 'pending_review')`,
    [tenantA],
  );

  apiDb = createPgTransactionDatabase(`postgres://framora_api:api_pass_re@127.0.0.1:${PG_PORT}/${PG_DB}`, { max: 6 });
});

test.after(async () => {
  await apiDb?.close().catch(() => {});
  await ownerClient?.end().catch(() => {});
  await embeddedPg?.stop().catch(() => {});
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('PostgreSQL 16 FORCE ROW LEVEL SECURITY, revision immutability, & B-01 SECURITY DEFINER boundary on Reverse Engineering tables', async () => {
  // 1. Composer 3rd mode check constraint accepts reverse_engineering
  const convRow = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 're_conv_check' },
    (tx) => tx.get<{ active_composer_mode: string }>(`SELECT active_composer_mode FROM conversations WHERE id = 'cnv_re_a'`),
  );
  assert.equal(convRow?.active_composer_mode, 'reverse_engineering');

  // 2. Tenant isolation across all re_* tables under framora_api
  const setsA = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 're_read_sets_a' },
    (tx) => tx.all<{ id: string }>(`SELECT id FROM re_analysis_sets ORDER BY id`),
  );
  assert.deepEqual(setsA.map((r) => r.id), ['reset_a']);

  const stylesB = await apiDb.withTransaction(
    { tenantId: tenantB, userId: tenantB, roleContext: 'api', purpose: 're_read_styles_b' },
    (tx) => tx.all<{ id: string }>(`SELECT id FROM re_style_profiles ORDER BY id`),
  );
  assert.deepEqual(stylesB.map((r) => r.id), ['resty_b']);

  const tplsA = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 're_read_tpls_a' },
    (tx) => tx.all<{ id: string }>(`SELECT id FROM re_personal_video_templates ORDER BY id`),
  );
  assert.deepEqual(tplsA.map((r) => r.id), ['retpl_a']);

  // Cross-tenant INSERT fails under RLS
  await assert.rejects(() =>
    apiDb.withTransaction(
      { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 're_forge_insert' },
      (tx) => tx.run(`INSERT INTO re_analysis_sets (id, user_id, project_id, title) VALUES ('reset_forge', ?, 'prj_re_b', 'Forge')`, [tenantB]),
    ),
  );

  // 3. Revision tables are append-only immutable even for same tenant / owner
  await assert.rejects(
    () =>
      apiDb.withTransaction(
        { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 're_mutate_rev' },
        (tx) => tx.run(`UPDATE re_style_profile_revisions SET content_hash = 'tampered' WHERE id = 'rerev_a1'`),
      ),
    /immutable/i,
  );
  await assert.rejects(
    () => ownerClient.query(`DELETE FROM re_personal_video_template_revisions WHERE id = 'retrev_a1'`),
    /immutable/i,
  );

  // 4. Fail-closed missing tenant context and runner role isolation
  const rawApi = new Client({ host: '127.0.0.1', port: PG_PORT, user: 'framora_api', password: 'api_pass_re', database: PG_DB });
  await rawApi.connect();
  try {
    const empty = await rawApi.query(`SELECT id FROM re_style_profiles`);
    assert.equal(empty.rowCount, 0);
  } finally {
    await rawApi.end();
  }

  const runnerClient = new Client({ host: '127.0.0.1', port: PG_PORT, user: 'framora_runner', password: 'runner_pass_re', database: PG_DB });
  await runnerClient.connect();
  try {
    await assert.rejects(() => runnerClient.query(`SELECT id FROM re_style_profiles`), /permission denied/i);
  } finally {
    await runnerClient.end();
  }

  // 5. B-01 LEAST-PRIVILEGE & SECURITY DEFINER contract on PostgreSQL 16 under framora_api
  await assert.rejects(
    () =>
      apiDb.withTransaction(
        { tenantId: adminId, userId: adminId, roleContext: 'admin', purpose: 're_b01_direct_insert' },
        (tx) =>
          tx.run(
            `INSERT INTO animation_styles (id, name, slug, category, status, published)
             VALUES ('stl_forged_pg', 'Forged PG', 'forged-pg', 'Motion', 'published', TRUE)`,
          ),
      ),
    /rejected/i,
  );

  await apiDb.withTransaction(
    { tenantId: adminId, userId: adminId, roleContext: 'admin', purpose: 're_publish_via_definer' },
    async (tx) => {
      await tx.run(
        `INSERT INTO animation_styles (
           id, name, slug, category, description, capabilities, ratios, resolutions,
           status, published, version, style_origin, source_re_submission_id, created_at, updated_at
         ) VALUES (
           'stl_re_pg_pub', 'Curated Test Style', 'curated-test-style-pg', 'Reverse Engineered', 'Verified demo',
           '["fast_cuts"]'::jsonb, '["9:16"]'::jsonb, '["720x1280"]'::jsonb,
           'DISCOVERED', FALSE, 1, 'reverse_engineering', 'resub_a1', NOW(), NOW()
         )`,
      );
      await tx.get(`SELECT verify_re_style_submission(?, ?, ?, ?)`, ['stl_re_pg_pub', 'resub_a1', adminId, 'readmin@test.local']);
      await tx.get(`SELECT transition_style_status(?, 'PUBLISHED', ?, ?, ?)`, [
        'stl_re_pg_pub',
        adminId,
        'readmin@test.local',
        'Admin approved verified 10s 9:16 original-demo submission',
      ]);
    },
  );

  const pubCheck = await apiDb.withTransaction(
    { tenantId: tenantB, userId: tenantB, roleContext: 'api', purpose: 're_verify_pg_pub' },
    (tx) => tx.get<{ status: string; published: boolean; style_origin: string }>(`SELECT status, published, style_origin FROM animation_styles WHERE id = 'stl_re_pg_pub'`),
  );
  assert.equal(pubCheck?.status, 'PUBLISHED');
  assert.equal(pubCheck?.published, true);
  assert.equal(pubCheck?.style_origin, 'reverse_engineering');
});
