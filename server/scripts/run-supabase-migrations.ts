import { Client } from 'pg';
import fs from 'fs';
import path from 'path';

async function migrateSupabase() {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  const connectionString = process.env.DATABASE_URL_MIGRATION;
  if (!connectionString) {
    console.error('Error: DATABASE_URL_MIGRATION is required to run migrations.');
    process.exit(1);
  }

  console.log('Connecting to Supabase under migration owner role...');
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  console.log('Connected successfully!');

  const migrationFiles = [
    '001_initial_schema.sql',
    '002_triggers_and_guards.sql',
    '003_job_queue.sql',
    '004_roles_and_permissions.sql',
    '005_supabase_hardening.sql',
  ];

  for (const file of migrationFiles) {
    const filePath = path.resolve('server/migrations', file);
    const sql = fs.readFileSync(filePath, 'utf8');
    console.log(`Applying ${file} to Supabase...`);
    await client.query(sql);
    console.log(`✓ Applied ${file}`);
  }

  await client.end();
  console.log('All migrations applied successfully to Supabase!');
}

migrateSupabase().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
