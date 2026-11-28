import { Client } from 'pg';
import fs from 'fs';
import path from 'path';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const PROJECTS = [
  {
    name: 'framora-test',
    ref: process.env.SUPABASE_TEST_REF || 'fhspfmavefmcxvcisjow',
    url: process.env.DATABASE_URL_TEST_MIGRATION || '',
  },
  {
    name: 'vistoon (production)',
    ref: process.env.SUPABASE_PROD_REF || 'vfrrratpnpohkdmegyue',
    url: process.env.DATABASE_URL_PROD_MIGRATION || '',
  },
];

async function applyMigrations(project: typeof PROJECTS[0]) {
  console.log(`\n========================================================`);
  console.log(`Applying migrations to: ${project.name} (${project.ref})`);
  console.log(`========================================================`);

  if (!project.url) {
    console.log(`Skipping ${project.name}: No migration URL provided in environment.`);
    return;
  }

  const client = new Client({
    connectionString: project.url,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log(`Connected to ${project.name} successfully!`);

    const migrations = ['006_media_probing_queue.sql', '007_scene_planning.sql', '008_planning_provider_and_counters.sql'];

    for (const file of migrations) {
      const filePath = path.resolve('server/migrations', file);
      if (!fs.existsSync(filePath)) {
        console.error(`File not found: ${filePath}`);
        continue;
      }
      const sql = fs.readFileSync(filePath, 'utf8');
      console.log(`Running ${file}...`);
      await client.query(sql);
      console.log(`✓ Applied ${file}`);
    }

    // Verify row security and policies
    const rlsRes = await client.query(`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public' AND tablename IN ('scene_plans', 'scenes', 'scene_planning_jobs', 'ai_usage_counters')
    `);
    console.log('\nTable RLS Status:');
    rlsRes.rows.forEach((r) => console.log(`  - ${r.tablename}: rowsecurity = ${r.rowsecurity}`));

    const forceRlsRes = await client.query(`
      SELECT relname, relforcerowsecurity
      FROM pg_class
      WHERE relname IN ('scene_plans', 'scenes', 'scene_planning_jobs', 'ai_usage_counters')
    `);
    console.log('\nTable Force RLS Status:');
    forceRlsRes.rows.forEach((r) => console.log(`  - ${r.relname}: relforcerowsecurity = ${r.relforcerowsecurity}`));

    const polRes = await client.query(`
      SELECT policyname, tablename, roles, cmd
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename IN ('scene_plans', 'scenes', 'scene_planning_jobs', 'ai_usage_counters')
      ORDER BY tablename, policyname
    `);
    console.log('\nPolicies:');
    polRes.rows.forEach((p) => console.log(`  - [${p.tablename}] ${p.policyname} (roles: ${p.roles}, cmd: ${p.cmd})`));

    await client.end();
  } catch (err: any) {
    console.error(`Error with ${project.name}:`, err.message);
  }
}

async function run() {
  for (const p of PROJECTS) {
    await applyMigrations(p);
  }
}

run();
