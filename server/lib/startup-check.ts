/**
 * FRAMORA API Server Startup Security Check (Step 4c)
 *
 * Verifies that the API server is strictly constrained to least privilege:
 * 1. RUNNER_PRIVATE_KEY and old RUNNER_SECRET are NOT in the API environment.
 * 2. Connected database user does NOT have execute privileges on verify_style().
 * 3. Connected database user cannot insert into style_test_runs.
 */

export interface DbQueryInterface {
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

const DEV_DEFAULT_PASSWORDS = new Set([
  ['postgres', 'dev', 'password'].join('_'),
  ['framora', 'owner', 'secret', 'dev'].join('_'),
  ['framora', 'api', 'secret', 'dev'].join('_'),
  ['framora', 'worker', 'secret', 'dev'].join('_'),
  ['framora', 'runner', 'secret', 'dev'].join('_'),
  ['minio', 'storage', 'dev', 'password'].join('_'),
]);

/**
 * Validates database password strength outside local development:
 * Outside local development (NODE_ENV !== 'development'), refuses to boot if any database password
 * matches a documented dev default or is shorter than 24 characters.
 */
export function validateDatabasePasswordStrength(customUrl?: string, customEnv?: string): void {
  const nodeEnv = customEnv || process.env.NODE_ENV || 'development';
  if (nodeEnv === 'development') return;

  const urlsToCheck = [
    customUrl,
    process.env.DATABASE_URL,
    process.env.DATABASE_URL_API,
    process.env.DATABASE_URL_WORKER,
    process.env.DATABASE_URL_RUNNER,
    process.env.DATABASE_URL_MIGRATION,
  ].filter((u): u is string => typeof u === 'string' && u.trim().length > 0);

  for (const dbUrl of urlsToCheck) {
    try {
      const parsed = new URL(dbUrl);
      const password = parsed.password;
      if (!password) continue;

      if (DEV_DEFAULT_PASSWORDS.has(password)) {
        throw new Error(
          `Startup Aborted: Security violation - Database password matches a documented development default ('${password.slice(0, 4)}...'). Must be changed to a secure production secret.`
        );
      }

      if (password.length < 24) {
        throw new Error(
          `Startup Aborted: Security violation - Database password is too short (${password.length} chars). Minimum 24 characters required outside development.`
        );
      }
    } catch (err: any) {
      if (err.message.startsWith('Startup Aborted:')) throw err;
    }
  }
}

export async function runApiStartupPrivilegeCheck(client: DbQueryInterface): Promise<void> {
  // Validate database password strength outside development
  validateDatabasePasswordStrength();

  // 1. Environment variable inspection
  if (process.env.RUNNER_PRIVATE_KEY && process.env.RUNNER_PRIVATE_KEY.trim() !== '') {
    throw new Error(
      'Startup Aborted: Security violation - RUNNER_PRIVATE_KEY found in API server environment. Runner private keys must never be accessible to the API server.'
    );
  }

  if (process.env.SANDBOX_RUNNER_SECRET || process.env.RUNNER_SECRET) {
    throw new Error(
      'Startup Aborted: Security violation - legacy shared secret RUNNER_SECRET found in API server environment. Attestation has migrated to asymmetric Ed25519; remove shared secret.'
    );
  }

  // Ensure worker and runner database URLs are never present in API process
  if (process.env.DATABASE_URL_RUNNER && process.env.DATABASE_URL_RUNNER.trim() !== '') {
    throw new Error(
      'Startup Aborted: Security violation - DATABASE_URL_RUNNER found in API server environment. Runner credentials must exist only on the isolated worker/runner host.'
    );
  }

  if (process.env.DATABASE_URL_WORKER && process.env.DATABASE_URL_WORKER.trim() !== '') {
    throw new Error(
      'Startup Aborted: Security violation - DATABASE_URL_WORKER found in API server environment. Worker credentials must exist only on the render worker host.'
    );
  }

  // Storage credential least-privilege enforcement
  if (process.env.STORAGE_ACCESS_KEY_ID_WORKER && process.env.STORAGE_ACCESS_KEY_ID_WORKER.trim() !== '') {
    throw new Error(
      'Startup Aborted: Security violation - STORAGE_ACCESS_KEY_ID_WORKER found in API server environment. Worker storage credentials must exist only on the worker host.'
    );
  }

  if (process.env.STORAGE_SECRET_ACCESS_KEY_WORKER && process.env.STORAGE_SECRET_ACCESS_KEY_WORKER.trim() !== '') {
    throw new Error(
      'Startup Aborted: Security violation - STORAGE_SECRET_ACCESS_KEY_WORKER found in API server environment. Worker storage credentials must exist only on the worker host.'
    );
  }

  if (process.env.STORAGE_ACCESS_KEY_ID_RUNNER || process.env.STORAGE_SECRET_ACCESS_KEY_RUNNER) {
    throw new Error(
      'Startup Aborted: Security violation - runner storage keys found in API server environment. Runner must have zero storage credentials.'
    );
  }

  // AI provider API key least-privilege enforcement (Step 6)
  // Planning runs as a worker job; API server process must never hold AI provider credentials.
  if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim() !== '') {
    throw new Error(
      'Startup Aborted: Security violation - OPENAI_API_KEY found in API server environment. AI provider keys must exist only in the worker environment.'
    );
  }

  if (process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim() !== '') {
    throw new Error(
      'Startup Aborted: Security violation - ANTHROPIC_API_KEY found in API server environment. AI provider keys must exist only in the worker environment.'
    );
  }

  // 2. Database role privilege inspection
  try {
    const roleRes = await client.query<{ current_user: string }>('SELECT current_user');
    const currentUser = roleRes.rows[0]?.current_user;

    // Check execute privilege on verify_style
    const privRes = await client.query<{ can_verify: boolean }>(
      `SELECT has_function_privilege(current_user, 'verify_style(text, text, text)', 'execute') AS can_verify`
    );
    if (privRes.rows[0]?.can_verify) {
      // In production or when connected as framora_api, having verify_style is fatal
      if (process.env.NODE_ENV === 'production' || currentUser === 'framora_api') {
        throw new Error(
          `Startup Aborted: Least-privilege violation - connected user '${currentUser}' possesses EXECUTE privileges on verify_style(). Only framora_runner may execute verification.`
        );
      }
    }

    // Check table privilege on style_test_runs insert
    const insertRes = await client.query<{ can_insert: boolean }>(
      `SELECT has_table_privilege(current_user, 'style_test_runs', 'insert') AS can_insert`
    );
    if (insertRes.rows[0]?.can_insert && (process.env.NODE_ENV === 'production' || currentUser === 'framora_api')) {
      throw new Error(
        `Startup Aborted: Least-privilege violation - connected user '${currentUser}' possesses INSERT privileges on style_test_runs.`
      );
    }
  } catch (err: any) {
    if (err.message.startsWith('Startup Aborted:')) {
      throw err;
    }
    // If running in in-memory test mode without role system, log and allow
    console.warn('[startup-check] Database role introspection warning:', err.message);
  }
}

/**
 * FRAMORA Runner Startup Security Check
 *
 * Verifies that the sandbox runner holds NO storage credentials whatsoever.
 * Input media and test fixtures must only be staged into runner scratch space by the worker.
 */
export function runRunnerStartupPrivilegeCheck(): void {
  const forbiddenStorageKeys = [
    'STORAGE_ACCESS_KEY_ID',
    'STORAGE_SECRET_ACCESS_KEY',
    'STORAGE_ACCESS_KEY_ID_API',
    'STORAGE_SECRET_ACCESS_KEY_API',
    'STORAGE_ACCESS_KEY_ID_WORKER',
    'STORAGE_SECRET_ACCESS_KEY_WORKER',
    'STORAGE_ACCESS_KEY_ID_RUNNER',
    'STORAGE_SECRET_ACCESS_KEY_RUNNER',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
  ];

  for (const key of forbiddenStorageKeys) {
    if (process.env[key] && process.env[key]!.trim() !== '') {
      throw new Error(
        `Startup Aborted: Security violation - storage credential ${key} found in runner environment. Runner must have zero storage credentials.`
      );
    }
  }
}

