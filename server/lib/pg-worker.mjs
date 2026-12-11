import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';

if (!isMainThread && parentPort) {
  const sab = workerData.sab;
  const int32 = new Int32Array(sab, 0, 4);
  const dataView = new Uint8Array(sab, 16);

  let dbBackend;

  function resolveAndValidateMigrationsDir() {
    const migrationsDir = workerData.migrationsDir ?? path.join(process.cwd(), 'server', 'migrations');
    if (workerData.migrationsDir && !fs.existsSync(migrationsDir)) {
      throw new Error(`Migrations directory not found: ${migrationsDir}`);
    }
    return migrationsDir;
  }

  async function initBackend() {
    resolveAndValidateMigrationsDir();
    const databaseUrl = process.env.DATABASE_URL;

    if (databaseUrl && !databaseUrl.includes('placeholder')) {
      try {
        const { Pool } = await import('pg');
        // Supabase's pooler cert chain isn't trusted by Node's default store
        // (SELF_SIGNED_CERT_IN_CHAIN); the connection remains encrypted, we
        // only relax certificate verification. `sslmode` in the URL takes
        // priority over the `ssl` option in node-postgres, so strip it.
        let effectiveDatabaseUrl = databaseUrl;
        try {
          const url = new URL(databaseUrl);
          url.searchParams.delete('sslmode');
          effectiveDatabaseUrl = url.toString();
        } catch {}
        const pool = new Pool({ connectionString: effectiveDatabaseUrl, ssl: { rejectUnauthorized: false } });
        await pool.query('SELECT 1');
        console.log('[pg-worker] Connected to external PostgreSQL database');
        let pinnedClient = null;
        dbBackend = {
          async beginTx() {
            if (pinnedClient) throw new Error('Nested transaction on pinned client is not supported');
            pinnedClient = await pool.connect();
            await pinnedClient.query('BEGIN');
          },
          async commitTx() {
            if (!pinnedClient) return;
            try {
              await pinnedClient.query('COMMIT');
            } finally {
              pinnedClient.release();
              pinnedClient = null;
            }
          },
          async rollbackTx() {
            if (!pinnedClient) return;
            let errFlag = false;
            try {
              await pinnedClient.query('ROLLBACK');
            } catch {
              errFlag = true;
            } finally {
              pinnedClient.release(errFlag);
              pinnedClient = null;
            }
          },
          async query(sql, params = []) {
            const target = pinnedClient || pool;
            const res = await target.query(sql, params);
            return { rows: res.rows, rowCount: res.rowCount };
          },
          async exec(sql) {
            const target = pinnedClient || pool;
            await target.query(sql);
          },
          async close() {
            if (pinnedClient) {
              try { pinnedClient.release(true); } catch {}
              pinnedClient = null;
            }
            await pool.end();
          },
        };
      } catch (err) {
        console.warn('[pg-worker] External PostgreSQL unreachable, using embedded Postgres engine:', err.message);
      }
    }

    if (!dbBackend) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          '[pg-worker] Production mode requires a valid external PostgreSQL connection via DATABASE_URL or role URLs. Embedded PGlite fallback is strictly prohibited in production.'
        );
      }
      const { PGlite } = await import('@electric-sql/pglite');
      const isTest = process.env.NODE_ENV === 'test';
      const dataDir = workerData.dataDir ?? (isTest ? undefined : path.join(process.cwd(), 'data', 'framora_pg'));

      if (dataDir && !fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }

      const pglite = new PGlite(dataDir);
      dbBackend = {
        async query(sql, params = []) {
          const res = await pglite.query(sql, params);
          return { rows: res.rows, rowCount: res.affectedRows ?? res.rowCount ?? 0 };
        },
        async exec(sql) {
          await pglite.exec(sql);
        },
        async close() {
          await pglite.close();
        },
      };
    }

    // Apply migrations
    try {
      await dbBackend.query(`
        UPDATE pg_cast SET castcontext = 'i' 
        WHERE castsource = 'integer'::regtype AND casttarget = 'boolean'::regtype;
      `);
    } catch {}

    // Ensure development roles exist if supported
    try {
      await dbBackend.exec(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
            CREATE ROLE framora_migration_owner WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
          END IF;
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
            CREATE ROLE framora_api WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
          END IF;
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
            CREATE ROLE framora_worker WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
          END IF;
          IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_runner') THEN
            CREATE ROLE framora_runner WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
          END IF;
        END $$;
      `);
    } catch {}

    await runMigrations(dbBackend);
  }

  async function runMigrations(backend) {
    const migrationsDir = workerData.migrationsDir ?? path.join(process.cwd(), 'server', 'migrations');
    if (!fs.existsSync(migrationsDir)) {
      if (workerData.migrationsDir) {
        throw new Error(`Migrations directory not found: ${migrationsDir}`);
      }
      return;
    }

    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    await backend.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    for (const file of files) {
      const version = file.replace(/\.sql$/, '');
      const check = await backend.query(
        'SELECT version FROM schema_migrations WHERE version = $1',
        [version]
      );
      if (check.rows.length === 0) {
        console.log(`[pg-worker] Applying migration: ${file}`);
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        try {
          await backend.exec(sql);
          await backend.query(
            'INSERT INTO schema_migrations (version, applied_at) VALUES ($1, NOW()) ON CONFLICT (version) DO NOTHING',
            [version]
          );
        } catch (err) {
          console.error(`[pg-worker] Migration error in ${file}:`, err.message);
          throw err;
        }
      }
    }
  }

  initBackend()
    .then(() => {
      // Signal ready
      Atomics.store(int32, 0, 99);
      Atomics.notify(int32, 0, 1);

      parentPort.on('message', async () => {
        const len = int32[1];
        const bytes = dataView.slice(0, len);
        const { sql, params, isExec, txOp } = JSON.parse(Buffer.from(bytes).toString('utf8'));

        try {
          let outData;
          if (txOp === 'begin') {
            if (dbBackend.beginTx) await dbBackend.beginTx();
            else await dbBackend.exec('BEGIN');
            outData = { rows: [], rowCount: 0 };
          } else if (txOp === 'commit') {
            if (dbBackend.commitTx) await dbBackend.commitTx();
            else await dbBackend.exec('COMMIT');
            outData = { rows: [], rowCount: 0 };
          } else if (txOp === 'rollback') {
            if (dbBackend.rollbackTx) await dbBackend.rollbackTx();
            else await dbBackend.exec('ROLLBACK');
            outData = { rows: [], rowCount: 0 };
          } else if (isExec) {
            await dbBackend.exec(sql);
            outData = { rows: [], rowCount: 0 };
          } else {
            const res = await dbBackend.query(sql, params);
            outData = {
              rows: res.rows || [],
              rowCount: res.rowCount ?? (res.rows ? res.rows.length : 0),
            };
          }
          const out = Buffer.from(JSON.stringify(outData));
          dataView.set(out);
          int32[1] = out.length;
        } catch (err) {
          const out = Buffer.from(
            JSON.stringify({
              error: err.message,
              code: err.code,
            })
          );
          dataView.set(out);
          int32[1] = out.length;
        }

        Atomics.store(int32, 0, 2);
        Atomics.notify(int32, 0, 1);
      });
    })
    .catch((err) => {
      console.error('[pg-worker] Init failed:', err);
      const out = Buffer.from(JSON.stringify({ error: err.message }));
      dataView.set(out);
      int32[1] = out.length;
      Atomics.store(int32, 0, -1);
      Atomics.notify(int32, 0, 1);
    });
}
