/**
 * Workflow C — SECURITY AUDIT
 * OWASP ASVS Level 2 verification runner: auth, RLS, tenant isolation, CSRF, uploads, sandboxes.
 */

import { logWorkflow, runShellCommand } from './engine.js';
import * as path from 'node:path';

async function main() {
  logWorkflow('WORKFLOW-C', 'Executing OWASP ASVS Level 2 Security Audit...');
  const rootDir = path.resolve(__dirname, '../..');

  // 1. Security slice (MFA crypto, tenant isolation, CSRF, auth tokens)
  logWorkflow('WORKFLOW-C', 'Running security test slice...');
  const res1 = runShellCommand('npm run test:security', rootDir);
  console.log(res1.stdout);
  if (res1.code !== 0) {
    logWorkflow('WORKFLOW-C', 'FAILED: test:security failed.');
    process.exit(1);
  }

  // 2. CSRF & Request ID tests
  logWorkflow('WORKFLOW-C', 'Running CSRF and Request ID regression suite...');
  const res2 = runShellCommand('npx tsx tests/security-csrf-request-id.test.ts', rootDir);
  console.log(res2.stdout);
  if (res2.code !== 0) {
    logWorkflow('WORKFLOW-C', 'FAILED: security-csrf-request-id test failed.');
    process.exit(1);
  }

  // 3. Auth tokens & purpose binding
  logWorkflow('WORKFLOW-C', 'Running security auth tokens regression suite...');
  const res3 = runShellCommand('npx tsx tests/security-auth-tokens.test.ts', rootDir);
  console.log(res3.stdout);
  if (res3.code !== 0) {
    logWorkflow('WORKFLOW-C', 'FAILED: security-auth-tokens test failed.');
    process.exit(1);
  }

  // 4. Media probe sandbox command injection test
  logWorkflow('WORKFLOW-C', 'Running media probe sandbox injection test...');
  const res4 = runShellCommand('npx tsx tests/security-media-probe-sandbox.test.ts', rootDir);
  console.log(res4.stdout);
  if (res4.code !== 0) {
    logWorkflow('WORKFLOW-C', 'FAILED: security-media-probe-sandbox test failed.');
    process.exit(1);
  }

  logWorkflow('WORKFLOW-C', 'PASS: All security audit suites completed successfully.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
