/**
 * FRAMORA Manual Role Password Rotation Script
 *
 * Rotates database role passwords using ALTER ROLE on a targeted project.
 *
 * Security Constraints:
 * 1. Reads passwords exclusively from environment variables (FRAMORA_*_PASSWORD).
 * 2. Enforces minimum 32 random characters per password.
 * 3. Never prints passwords to stdout/stderr or logs.
 * 4. Requires explicit --project flag with confirmation prompt.
 * 5. Bounded retries: max 5 retries, 5 seconds apart (for pooler cache settling).
 * 6. Never run automatically.
 */

import readline from 'node:readline';
import { Client } from 'pg';

interface RoleTarget {
  roleName: string;
  envVar: string;
}

const ROLES: RoleTarget[] = [
  { roleName: 'framora_api', envVar: 'FRAMORA_API_PASSWORD' },
  { roleName: 'framora_worker', envVar: 'FRAMORA_WORKER_PASSWORD' },
  { roleName: 'framora_runner', envVar: 'FRAMORA_RUNNER_PASSWORD' },
  { roleName: 'framora_migration_owner', envVar: 'FRAMORA_OWNER_PASSWORD' },
];

function askConfirmation(promptText: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(promptText, (ans) => {
      rl.close();
      resolve(ans.trim());
    })
  );
}

async function retryWithBackoff<T>(fn: () => Promise<T>, maxRetries = 5, delayMs = 5000): Promise<T> {
  let lastError: any = null;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      if (attempt < maxRetries) {
        console.warn(`[rotate-passwords] Attempt ${attempt} failed: ${err.message}. Retrying in ${delayMs / 1000}s...`);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastError;
}

export async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const projectIdx = args.indexOf('--project');

  if (projectIdx === -1 || !args[projectIdx + 1]) {
    console.error('Error: Missing required argument: --project <project_ref>');
    console.error('Example: npx tsx scripts/rotate-role-passwords.ts --project fhspfmavefmcxvcisjow [--dry-run]');
    process.exit(1);
  }

  const projectTarget = args[projectIdx + 1];

  // 1. Validate environment passwords
  const passwordMap = new Map<string, string>();
  for (const { roleName, envVar } of ROLES) {
    const val = process.env[envVar];
    if (!val || typeof val !== 'string') {
      if (isDryRun) {
        passwordMap.set(roleName, '<SUPPLIED_VIA_' + envVar + '>');
        continue;
      }
      console.error(`Error: Environment variable ${envVar} is missing.`);
      process.exit(1);
    }
    if (val.length < 32 && !isDryRun) {
      console.error(`Error: Password in ${envVar} for ${roleName} is too short (length: ${val.length}, minimum required: 32).`);
      process.exit(1);
    }
    passwordMap.set(roleName, val);
  }

  console.log(`\n======================================================`);
  console.log(`  FRAMORA Database Role Password Rotation`);
  console.log(`  Target Project: ${projectTarget}`);
  console.log(`  Execution Mode: ${isDryRun ? 'DRY-RUN (No changes executed)' : 'LIVE EXECUTION'}`);
  console.log(`  Roles to rotate: ${ROLES.map((r) => r.roleName).join(', ')}`);
  console.log(`======================================================\n`);

  if (isDryRun) {
    console.log('[DRY-RUN PLAN]:');
    console.log(`  1. Target database: Project ${projectTarget}`);
    console.log(`  2. Administrative connection: process.env.SUPABASE_ADMIN_DATABASE_URL (or POSTGRES_SUPERUSER_URL)`);
    console.log(`  3. Connection role: Supabase administrative role (e.g. postgres / superuser with CREATEROLE)`);
    console.log(`  4. Planned DDL Statements:`);
    for (const { roleName, envVar } of ROLES) {
      console.log(`     - ALTER ROLE "${roleName}" WITH PASSWORD '[32+ CHAR SECURE SECRET FROM ${envVar}]';`);
    }
    console.log(`  5. Post-rotation: Allow up to 30s for Supavisor connection pool caches to settle.`);
    console.log('\n[DRY-RUN] Execution plan verified. No connections made.\n');
    return;
  }

  // 2. Interactive confirmation prompt
  const confirmation = await askConfirmation(
    `Type '${projectTarget}' to confirm rotating passwords on this project: `
  );

  if (confirmation !== projectTarget) {
    console.log('Confirmation does not match. Rotation aborted.');
    process.exit(0);
  }

  // 3. Obtain superuser or admin connection URL from environment
  // ALTER ROLE on other database roles requires the Supabase administrative role (postgres)
  const adminDbUrl = process.env.SUPABASE_ADMIN_DATABASE_URL || process.env.DATABASE_URL_MIGRATION || process.env.POSTGRES_SUPERUSER_URL;
  if (!adminDbUrl) {
    console.error('Error: SUPABASE_ADMIN_DATABASE_URL (or POSTGRES_SUPERUSER_URL) must be set to run ALTER ROLE.');
    process.exit(1);
  }

  const client = new Client({ connectionString: adminDbUrl });
  await client.connect();

  console.log('\nConnected. Rotating role passwords with bounded retries...');

  try {
    for (const { roleName } of ROLES) {
      const newPassword = passwordMap.get(roleName)!;

      await retryWithBackoff(async () => {
        // Postgres DDL does not accept positional parameters ($1); escape string literal securely
        const escaped = newPassword.replace(/'/g, "''");
        await client.query(`ALTER ROLE "${roleName}" WITH PASSWORD '${escaped}';`);
      }, 5, 5000);

      console.log(`  ✓ Password successfully rotated for role: ${roleName}`);
    }

    console.log('\nAll role passwords successfully rotated!');
    console.log('Note: If connecting via Supavisor pooler, allow up to 30 seconds for pool caches to settle.');
  } finally {
    await client.end();
  }
}

if (process.argv[1]?.endsWith('rotate-role-passwords.ts')) {
  main().catch((err) => {
    console.error('Fatal error rotating passwords:', err.message);
    process.exit(1);
  });
}
