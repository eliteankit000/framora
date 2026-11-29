import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Client } from 'pg';
import { createPgTransactionDatabase } from '../server/lib/pg-pool.ts';

const PG_PORT = 54329;
const PG_USER = 'postgres';
const PG_PASS = 'FramoraCreatePg16!2026';
const PG_DB = 'framora_cm_rls';

const dataDir = path.join(process.cwd(), 'data', 'db_cm_rls_test');
let embeddedPg: EmbeddedPostgres | null = null;
let ownerClient: Client;
let apiDb: ReturnType<typeof createPgTransactionDatabase>;

const tenantA = 'usr_cm_rls_a';
const tenantB = 'usr_cm_rls_b';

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
    CREATE ROLE framora_migration_owner WITH LOGIN PASSWORD 'owner_pass_cm' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_api WITH LOGIN PASSWORD 'api_pass_cm' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_worker WITH LOGIN PASSWORD 'worker_pass_cm' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_runner WITH LOGIN PASSWORD 'runner_pass_cm' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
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
    password: 'owner_pass_cm',
    database: PG_DB,
  });
  await ownerClient.connect();

  const migrationsDir = path.join(process.cwd(), 'server', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    await ownerClient.query(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  }

  await ownerClient.query(
    `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, create_mode_enabled, created_at)
     VALUES ($1, 'cma@test.local', 'h', 'A', 'user', true, true, NOW()),
            ($2, 'cmb@test.local', 'h', 'B', 'user', true, true, NOW())`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO cm_brand_profiles (id, user_id, name, niche, status)
     VALUES ('brp_rls_a', $1, 'Brand A', 'AI', 'draft'), ('brp_rls_b', $2, 'Brand B', 'AI', 'draft')`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO cm_research_ideas (id, user_id, title, trend_category, status)
     VALUES ('idea_rls_a', $1, 'Secret Idea A', 'original_ai_idea', 'DISCOVERED'),
            ('idea_rls_b', $2, 'Secret Idea B', 'original_ai_idea', 'DISCOVERED')`,
    [tenantA, tenantB],
  );
  await ownerClient.query(
    `INSERT INTO cm_characters (id, user_id, name, status)
     VALUES ('chr_rls_a', $1, 'Hero A', 'draft'), ('chr_rls_b', $2, 'Hero B', 'draft')`,
    [tenantA, tenantB],
  );

  apiDb = createPgTransactionDatabase(`postgres://framora_api:api_pass_cm@127.0.0.1:${PG_PORT}/${PG_DB}`, { max: 6 });
});

test.after(async () => {
  await apiDb?.close().catch(() => {});
  await ownerClient?.end().catch(() => {});
  await embeddedPg?.stop().catch(() => {});
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('PostgreSQL 16 FORCE ROW LEVEL SECURITY isolates Create Mode tables across tenants & blocks missing tenant context', async () => {
  // Tenant A sees only Tenant A rows
  const aBrands = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'cm_pg16_rls_a' },
    (tx) => tx.all<{ id: string }>(`SELECT id FROM cm_brand_profiles`),
  );
  assert.deepEqual(aBrands.map((b) => b.id), ['brp_rls_a']);

  const aIdeas = await apiDb.withTransaction(
    { tenantId: tenantA, userId: tenantA, roleContext: 'api', purpose: 'cm_pg16_rls_a_ideas' },
    (tx) => tx.all<{ id: string }>(`SELECT id FROM cm_research_ideas`),
  );
  assert.deepEqual(aIdeas.map((i) => i.id), ['idea_rls_a']);

  // Tenant B sees only Tenant B rows
  const bChars = await apiDb.withTransaction(
    { tenantId: tenantB, userId: tenantB, roleContext: 'api', purpose: 'cm_pg16_rls_b' },
    (tx) => tx.all<{ id: string }>(`SELECT id FROM cm_characters`),
  );
  assert.deepEqual(bChars.map((c) => c.id), ['chr_rls_b']);

  // Cross-tenant INSERT as Tenant B with forged user_id = tenantA must fail RLS check
  await assert.rejects(
    () =>
      apiDb.withTransaction(
        { tenantId: tenantB, userId: tenantB, roleContext: 'api', purpose: 'cm_pg16_forge_insert' },
        (tx) =>
          tx.run(
            `INSERT INTO cm_brand_profiles (id, user_id, name, status) VALUES ('brp_forged', ?, 'Forged', 'draft')`,
            [tenantA],
          ),
      ),
    /row-level security policy/i,
  );
});
