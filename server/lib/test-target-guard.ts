/**
 * FRAMORA Test Environment Guard (Step 4d)
 *
 * Prevents catastrophic execution of destructive test suites against production databases.
 * Tests must never run against production data.
 */

export const ALLOWLISTED_TEST_TARGETS = [
  'framora_test',
  'localhost',
  '127.0.0.1',
  'fhspfmavefmcxvcisjow', // Supabase Test Project Ref
];

export function assertTestDatabaseTarget(connectionUrlOrName: string): void {
  if (!connectionUrlOrName) {
    throw new Error('FATAL: No database target specified. Refusing to run tests.');
  }

  const urlLower = connectionUrlOrName.toLowerCase();

  // Explicit production blacklists
  if (urlLower.includes('vfrrratpnpohkdmegyue') || urlLower.includes('framora_prod') || urlLower.includes('framora_production')) {
    throw new Error(
      `CRITICAL SAFETY ABORT: Database target "${connectionUrlOrName}" is identified as PRODUCTION. Destructive operations are strictly prohibited.`
    );
  }

  const isAllowlisted = ALLOWLISTED_TEST_TARGETS.some((target) =>
    urlLower.includes(target.toLowerCase())
  );

  if (!isAllowlisted) {
    throw new Error(
      `FATAL: Destructive test aborted! Database target "${connectionUrlOrName}" is not in the allowlisted test targets: ${ALLOWLISTED_TEST_TARGETS.join(', ')}`
    );
  }
}
