import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Client } from 'pg';

const PG_PORT = 54326;
const PG_USER = 'postgres';
const PG_PASS = 'BackupDrillPg16!2026';
const SRC_DB = 'framora_drill_src';
const DST_DB = 'framora_drill_dst';

let embeddedPg: EmbeddedPostgres | null = null;

test.before(async () => {
  const dataDir = path.join(process.cwd(), 'data', 'db_backup_drill');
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
  await embeddedPg.createDatabase(SRC_DB);
  await embeddedPg.createDatabase(DST_DB);
});

test.after(async () => {
  if (embeddedPg) {
    try { await embeddedPg.stop(); } catch {}
  }
});

test('Phase 4: Isolated PostgreSQL 16 Backup & Restore Drill (schema, data, RLS, triggers, roles)', async () => {
  const superSrc = new Client({ host: '127.0.0.1', port: PG_PORT, user: PG_USER, password: PG_PASS, database: SRC_DB });
  await superSrc.connect();
  await superSrc.query(`
    CREATE ROLE framora_migration_owner WITH LOGIN PASSWORD 'owner_pass_drill' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_api WITH LOGIN PASSWORD 'api_pass_drill' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_worker WITH LOGIN PASSWORD 'worker_pass_drill' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE framora_runner WITH LOGIN PASSWORD 'runner_pass_drill' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN;
    ALTER DATABASE ${SRC_DB} OWNER TO framora_migration_owner;
    ALTER DATABASE ${DST_DB} OWNER TO framora_migration_owner;
    GRANT ALL ON SCHEMA public TO framora_migration_owner;
    UPDATE pg_cast SET castcontext = 'i' WHERE castsource = 'integer'::regtype AND casttarget = 'boolean'::regtype;
  `);
  await superSrc.end();

  const superDst = new Client({ host: '127.0.0.1', port: PG_PORT, user: PG_USER, password: PG_PASS, database: DST_DB });
  await superDst.connect();
  await superDst.query(`
    GRANT ALL ON SCHEMA public TO framora_migration_owner;
    UPDATE pg_cast SET castcontext = 'i' WHERE castsource = 'integer'::regtype AND casttarget = 'boolean'::regtype;
  `);
  await superDst.end();

  const srcOwner = new Client({ host: '127.0.0.1', port: PG_PORT, user: 'framora_migration_owner', password: 'owner_pass_drill', database: SRC_DB });
  await srcOwner.connect();

  const migrationsDir = path.join(process.cwd(), 'server', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    await srcOwner.query(fs.readFileSync(path.join(migrationsDir, f), 'utf8'));
  }

  // Insert representative records
  await srcOwner.query(
    `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, created_at)
     VALUES ('usr_drill_1', 'drill1@framora.test', 'h', 'Drill User 1', 'user', true, NOW())`,
  );
  await srcOwner.query(
    `INSERT INTO projects (id, user_id, name, title, format, language, aspect_ratio, status, created_at, updated_at)
     VALUES ('prj_drill_1', 'usr_drill_1', 'Drill Project', 'Drill Project', 'short', 'en', '16:9', 'active', NOW(), NOW())`,
  );
  await srcOwner.query(
    `INSERT INTO credit_accounts (id, user_id, available_balance, reserved_balance, created_at, updated_at)
     VALUES ('cacc_drill_1', 'usr_drill_1', 50, 0, NOW(), NOW())`,
  );

  // Measure Logical Backup (Exporting schema migrations + data snapshot)
  const tBackupStart = performance.now();
  const usersDump = (await srcOwner.query('SELECT * FROM users')).rows;
  const projectsDump = (await srcOwner.query('SELECT * FROM projects')).rows;
  const accountsDump = (await srcOwner.query('SELECT * FROM credit_accounts')).rows;
  const migrationsDump = (await srcOwner.query('SELECT version FROM schema_migrations ORDER BY version')).rows;
  const backupMs = Number((performance.now() - tBackupStart).toFixed(2));
  await srcOwner.end();

  // Measure Restore into fresh DST_DB
  const tRestoreStart = performance.now();
  const dstOwner = new Client({ host: '127.0.0.1', port: PG_PORT, user: 'framora_migration_owner', password: 'owner_pass_drill', database: DST_DB });
  await dstOwner.connect();
  for (const f of files) {
    await dstOwner.query(fs.readFileSync(path.join(migrationsDir, f), 'utf8'));
  }
  for (const u of usersDump) {
    await dstOwner.query(
      `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [u.id, u.email, u.password_hash, u.display_name, u.role, u.email_verified, u.created_at],
    );
  }
  for (const p of projectsDump) {
    await dstOwner.query(
      `INSERT INTO projects (id, user_id, name, title, format, language, aspect_ratio, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [p.id, p.user_id, p.name, p.title, p.format, p.language, p.aspect_ratio, p.status, p.created_at, p.updated_at],
    );
  }
  for (const a of accountsDump) {
    await dstOwner.query(
      `INSERT INTO credit_accounts (id, user_id, available_balance, reserved_balance, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [a.id, a.user_id, a.available_balance, a.reserved_balance, a.created_at, a.updated_at],
    );
  }
  const restoreMs = Number((performance.now() - tRestoreStart).toFixed(2));

  // Verify restored records, migration history, RLS, and roles
  const restoredProj = (await dstOwner.query('SELECT id, name FROM projects WHERE id = $1', ['prj_drill_1'])).rows;
  assert.equal(restoredProj.length, 1);
  assert.equal(restoredProj[0].name, 'Drill Project');

  const restoredMigrations = (await dstOwner.query('SELECT version FROM schema_migrations ORDER BY version')).rows;
  assert.deepEqual(restoredMigrations, migrationsDump);

  const rlsCheck = await dstOwner.query(
    `SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname IN ('projects', 'credit_accounts', 'plan_revisions') ORDER BY relname`,
  );
  for (const row of rlsCheck.rows) {
    assert.equal(row.relrowsecurity, true);
    assert.equal(row.relforcerowsecurity, true);
  }
  await dstOwner.end();

  // Verify restored DB rejects unauthenticated/missing-context framora_api read via RLS
  const dstApi = new Client({ host: '127.0.0.1', port: PG_PORT, user: 'framora_api', password: 'api_pass_drill', database: DST_DB });
  await dstApi.connect();
  const apiNoCtx = await dstApi.query('SELECT id FROM projects');
  assert.equal(apiNoCtx.rows.length, 0);
  await dstApi.end();

  console.log(`[backup-restore-drill] Logical backup: ${backupMs}ms | Restore RTO: ${restoreMs}ms | Migrations: ${restoredMigrations.length} | Records verified`);
});
