import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostgresClientBridge } from '../server/lib/pg-client.ts';

test('PostgresClientBridge reports worker startup failure fast when migrations directory is missing', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-pg-fail-'));
  try {
    const start = Date.now();
    assert.throws(
      () => new PostgresClientBridge({
        migrationsDir: path.join(tempDir, 'nonexistent-migrations'),
        startupTimeoutMs: 15000,
      }),
      /Worker startup failed: Migrations directory not found/,
    );
    const elapsed = Date.now() - start;
    assert.ok(elapsed < 5000, `Expected missing migrationsDir to fail fast before PGlite init, took ${elapsed}ms`);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('PostgresClientBridge enforces bounded startup timeout when worker never signals ready', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-pg-timeout-'));
  const silentWorker = path.join(tempDir, 'silent-worker.mjs');
  fs.writeFileSync(silentWorker, '// intentionally never notifies parent\nsetTimeout(() => {}, 5000);\n', 'utf8');
  try {
    const start = Date.now();
    assert.throws(
      () => new PostgresClientBridge({
        workerPath: silentWorker,
        startupTimeoutMs: 200,
      }),
      /Worker startup timed out after 200ms/,
    );
    const elapsed = Date.now() - start;
    assert.ok(elapsed < 2000, `Expected fast timeout, got ${elapsed}ms`);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('PostgresClientBridge loads pg-worker from repo even when cwd is an isolated temp dir without node_modules', () => {
  const origCwd = process.cwd();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-pg-cwd-'));
  fs.cpSync(path.join(origCwd, 'server', 'migrations'), path.join(tempDir, 'server', 'migrations'), { recursive: true });
  let bridge: PostgresClientBridge | undefined;
  try {
    process.chdir(tempDir);
    process.env.NODE_ENV = 'test';
    bridge = new PostgresClientBridge({ startupTimeoutMs: 30000 });
    const row = bridge.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
    assert.equal(row?.ok, 1);
  } finally {
    bridge?.close();
    process.chdir(origCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
