import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PostgresClientBridge } from '../server/lib/pg-client.ts';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'server', 'migrations');
const MIGRATION_011_SQL = fs.readFileSync(path.join(MIGRATIONS_DIR, '011_schema_cleanup.sql'), 'utf8');

test('Migration 011: auto_approve formalized, empty legacy users.mfa_secret dropped, and idempotent', async () => {
  const db = new PostgresClientBridge();
  try {
    const migs = db.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as Array<{ version: string }>;
    const versions = migs.map((m) => m.version);
    assert.ok(versions.includes('010_auth_tokens_and_key_usage'));
    assert.ok(versions.includes('011_schema_cleanup'));
    assert.ok(versions.indexOf('011_schema_cleanup') > versions.indexOf('010_auth_tokens_and_key_usage'));

    // Verify video_projects.auto_approve schema
    const autoApproveCol = db.prepare(
      `SELECT data_type, is_nullable, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'video_projects' AND column_name = 'auto_approve'`,
    ).get() as { data_type: string; is_nullable: string; column_default: string } | undefined;
    assert.ok(autoApproveCol);
    assert.equal(autoApproveCol.data_type, 'boolean');
    assert.equal(autoApproveCol.is_nullable, 'NO');
    assert.equal(autoApproveCol.column_default, 'false');

    // Verify users.mfa_secret column is removed
    const mfaSecretCol = db.prepare(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'mfa_secret'`,
    ).get();
    assert.equal(mfaSecretCol, undefined);

    // Verify re-running 011 SQL is safe and idempotent
    db.exec(MIGRATION_011_SQL);
    const mig011Count = db.prepare(`SELECT COUNT(*)::int AS cnt FROM schema_migrations WHERE version = '011_schema_cleanup'`).get() as { cnt: number };
    assert.equal(mig011Count.cnt, 1);
  } finally {
    db.close();
  }
});

test('Migration 011: fails closed and rolls back if non-null legacy users.mfa_secret exists', async () => {
  const pg = new PGlite();
  try {
    const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql') && !f.startsWith('011_')).sort();
    for (const file of files) {
      await pg.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    }

    await pg.query(
      `INSERT INTO users (id, email, password_hash, display_name, mfa_secret, mfa_enabled)
       VALUES ('usr_legacy', 'legacy@example.test', 'hash', 'Legacy User', 'LEGACY_NON_NULL_TEST', true)`,
    );
    await pg.query(`INSERT INTO projects (id, user_id, name) VALUES ('prj_legacy', 'usr_legacy', 'Legacy Project')`);
    await pg.query(
      `INSERT INTO video_projects (id, project_id, user_id, auto_approve) VALUES ('vid_legacy', 'prj_legacy', 'usr_legacy', true)`,
    );

    await assert.rejects(
      () => pg.exec(MIGRATION_011_SQL),
      /Migration 011 aborted: 1 user\(s\) still have non-null legacy mfa_secret values/,
    );
    await pg.exec('ROLLBACK');

    // Verify rollback preserved column, user row, project auto_approve, and did not record 011
    const colCheck = await pg.query(
      `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'mfa_secret'`,
    );
    assert.equal(colCheck.rows.length, 1);

    const migCheck = await pg.query(`SELECT 1 FROM schema_migrations WHERE version = '011_schema_cleanup'`);
    assert.equal(migCheck.rows.length, 0);

    const vpCheck = await pg.query<{ auto_approve: boolean }>(`SELECT auto_approve FROM video_projects WHERE id = 'vid_legacy'`);
    assert.equal(vpCheck.rows[0].auto_approve, true);
  } finally {
    await pg.close();
  }
});
