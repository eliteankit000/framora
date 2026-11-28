/**
 * Workflow D — TEST AND VERIFY
 * Full test and verification suite runner: typecheck, design check, production build, and security tests.
 */

import { logWorkflow, runShellCommand } from './engine.js';
import * as path from 'node:path';

async function main() {
  logWorkflow('WORKFLOW-D', 'Initiating Full Test and Verification Pipeline...');
  const rootDir = path.resolve(__dirname, '../..');

  const steps = [
    { name: 'TypeScript Strict Typecheck', cmd: 'npm run typecheck' },
    { name: 'Light-Only Design Token Check', cmd: 'npm run design:check' },
    { name: 'Vite Production Build', cmd: 'npm run build' },
    { name: 'Security Slice Tests', cmd: 'npm run test:security' },
  ];

  for (const step of steps) {
    logWorkflow('WORKFLOW-D', `Executing: ${step.name} (${step.cmd})`);
    const { stdout, code } = runShellCommand(step.cmd, rootDir);
    if (code !== 0) {
      console.error(stdout);
      logWorkflow('WORKFLOW-D', `FAILED: ${step.name} exited with code ${code}`);
      process.exit(code);
    }
    logWorkflow('WORKFLOW-D', `PASSED: ${step.name}`);
  }

  logWorkflow('WORKFLOW-D', 'ALL VERIFICATION GATES PASSED (Exit code: 0).');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
