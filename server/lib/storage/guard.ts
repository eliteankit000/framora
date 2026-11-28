/**
 * Storage Safety Guard
 *
 * Prevents destructive operations or test executions against production or non-allowlisted buckets.
 */

export const ALLOWED_TEST_BUCKETS = new Set([
  'framora-test-assets',
  'framora-dev-assets',
  'test-bucket',
  'local-test-bucket',
  'framora-ci-test',
]);

/**
 * Asserts that the target bucket is explicitly allowlisted for tests / destructive operations.
 * Throws immediately if the bucket is non-allowlisted or appears to be a production bucket.
 */
export function assertSafeTestBucket(bucket: string): void {
  const normalized = (bucket || '').trim().toLowerCase();

  if (!normalized) {
    throw new Error('Destructive storage operation refused: No bucket name provided.');
  }

  // Explicitly block anything with prod or production
  if (normalized.includes('prod') || normalized.includes('production') || normalized.includes('live')) {
    throw new Error(
      `Destructive storage operation refused: Bucket "${bucket}" contains a production identifier and is strictly protected.`
    );
  }

  if (!ALLOWED_TEST_BUCKETS.has(normalized)) {
    throw new Error(
      `Destructive storage operation refused: Bucket "${bucket}" is not on the test allowlist. Allowed test buckets: ${Array.from(ALLOWED_TEST_BUCKETS).join(', ')}`
    );
  }
}
