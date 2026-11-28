import { Client } from 'pg';
import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';

async function init() {
  const postgresPw = process.env.POSTGRES_PASSWORD || crypto.randomBytes(16).toString('hex');
  const superuserUrl = process.env.POSTGRES_SUPERUSER_URL || `postgres://postgres:${postgresPw}@127.0.0.1:5432/postgres`;
  console.log('Connecting to PostgreSQL superuser at:', superuserUrl.replace(/:[^@]+@/, ':[REDACTED]@'));

  const superClient = new Client({ connectionString: superuserUrl });
  await superClient.connect();

  const dbs = ['framora_dev', 'framora_test'];
  for (const dbName of dbs) {
    const res = await superClient.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]);
    if (res.rows.length === 0) {
      console.log(`Creating database ${dbName}...`);
      await superClient.query(`CREATE DATABASE ${dbName}`);
    } else {
      console.log(`Database ${dbName} exists.`);
    }
  }

  const ownerPw = process.env.FRAMORA_OWNER_PASSWORD || crypto.randomBytes(16).toString('hex');
  const apiPw = process.env.FRAMORA_API_PASSWORD || crypto.randomBytes(16).toString('hex');
  const workerPw = process.env.FRAMORA_WORKER_PASSWORD || crypto.randomBytes(16).toString('hex');
  const runnerPw = process.env.FRAMORA_RUNNER_PASSWORD || crypto.randomBytes(16).toString('hex');

  // Ensure owner role exists
  await superClient.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_migration_owner') THEN
        EXECUTE 'CREATE ROLE framora_migration_owner WITH LOGIN PASSWORD ' || quote_literal('${ownerPw}') || ' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT';
      END IF;
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_api') THEN
        EXECUTE 'CREATE ROLE framora_api WITH LOGIN PASSWORD ' || quote_literal('${apiPw}') || ' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT';
      END IF;
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_worker') THEN
        EXECUTE 'CREATE ROLE framora_worker WITH LOGIN PASSWORD ' || quote_literal('${workerPw}') || ' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT';
      END IF;
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'framora_runner') THEN
        EXECUTE 'CREATE ROLE framora_runner WITH LOGIN PASSWORD ' || quote_literal('${runnerPw}') || ' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT';
      END IF;
    END $$;
  `);

  for (const dbName of dbs) {
    await superClient.query(`GRANT CONNECT ON DATABASE ${dbName} TO framora_migration_owner, framora_api, framora_worker, framora_runner;`);
    await superClient.query(`ALTER DATABASE ${dbName} OWNER TO framora_migration_owner;`);
  }

  await superClient.end();

  // Run migrations on each database
  const migrationFiles = [
    '001_initial_schema.sql',
    '002_triggers_and_guards.sql',
    '003_job_queue.sql',
    '004_roles_and_permissions.sql',
  ];

  for (const dbName of dbs) {
    console.log(`\nApplying migrations to ${dbName}...`);
    const dbClient = new Client({
      connectionString: `postgres://postgres:${postgresPw}@127.0.0.1:5432/${dbName}`,
    });
    await dbClient.connect();

    for (const file of migrationFiles) {
      const sqlPath = path.resolve('server/migrations', file);
      const sql = fs.readFileSync(sqlPath, 'utf8');
      console.log(`  Applying ${file}...`);
      await dbClient.query(sql);
    }

    await dbClient.end();
  }

  console.log('\nAll PostgreSQL 16 databases and migrations initialized successfully!');
}

init().catch((err) => {
  console.error('Database initialization error:', err);
  process.exit(1);
});
