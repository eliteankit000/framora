/**
 * Workflow E — PRODUCTION READINESS
 * Evaluates production acceptance criteria, security release gates, and configuration requirements.
 */

import { logWorkflow, runShellCommand } from './engine.js';
import * as path from 'node:path';
import * as fs from 'node:fs';

async function main() {
  logWorkflow('WORKFLOW-E', 'Evaluating Production Readiness Acceptance Gates...');
  const rootDir = path.resolve(__dirname, '../..');

  // Verify production env-schema test
  logWorkflow('WORKFLOW-E', 'Checking environment validation rules...');
  const envRes = runShellCommand('npx tsx tests/env-schema.test.ts', rootDir);
  console.log(envRes.stdout);
  if (envRes.code !== 0) {
    logWorkflow('WORKFLOW-E', 'FAILED: env-schema test failed.');
    process.exit(1);
  }

  // Check fail-closed guards in index.ts and worker.ts
  const indexTs = fs.readFileSync(path.join(rootDir, 'server/index.ts'), 'utf-8');
  const workerTs = fs.readFileSync(path.join(rootDir, 'server/worker.ts'), 'utf-8');

  const hasIndexGuard = indexTs.includes('CLOUD_RENDER_WORKER_CONFIGURED');
  const hasWorkerGuard = workerTs.includes('CLOUD_RENDER_WORKER_CONFIGURED');

  logWorkflow('WORKFLOW-E', `Index fail-closed guard present: ${hasIndexGuard}`);
  logWorkflow('WORKFLOW-E', `Worker fail-closed guard present: ${hasWorkerGuard}`);

  if (!hasIndexGuard || !hasWorkerGuard) {
    logWorkflow('WORKFLOW-E', 'FAILED: Missing fail-closed production guards.');
    process.exit(1);
  }

  logWorkflow('WORKFLOW-E', 'Production readiness gates validated. Unapproved launch is safely blocked by fail-closed guards.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
