import { Client } from 'pg';
import fs from 'fs';
import path from 'path';

async function migrateAll() {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  const connectionString = process.env.DATABASE_URL_MIGRATION;
  if (!connectionString) {
    console.error('Error: DATABASE_URL_MIGRATION is required to run migrations.');
    process.exit(1);
  }

  const dir = path.resolve('server/migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    console.log(`Applying ${file}...`);
    const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
    await client.connect();
    try {
      await client.query(sql);
      console.log(`  OK`);
    } catch (err: any) {
      console.error(`  FAILED: ${err.message}`);
    } finally {
      await client.end();
    }
  }

  console.log('Done.');
}

migrateAll();
