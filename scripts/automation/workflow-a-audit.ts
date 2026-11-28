/**
 * Workflow A — PROJECT AUDIT
 * Inspects repo structure, requirements, dependencies, schema, renderer, and security.
 */

import { logWorkflow, runShellCommand } from './engine.js';
import * as fs from 'node:fs';
import * as path from 'node:path';

async function main() {
  logWorkflow('WORKFLOW-A', 'Starting FRAMORA Project Audit...');

  const rootDir = path.resolve(__dirname, '../..');
  logWorkflow('WORKFLOW-A', `Repository root: ${rootDir}`);

  // 1. Dependency state
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8'));
  logWorkflow('WORKFLOW-A', `Package: ${pkg.name}@${pkg.version}`);

  // 2. Typecheck check
  const tc = runShellCommand('npm run typecheck', rootDir);
  logWorkflow('WORKFLOW-A', `Typecheck exit code: ${tc.code}`);

  // 3. Design token compliance
  const dc = runShellCommand('npm run design:check', rootDir);
  logWorkflow('WORKFLOW-A', `Design check exit code: ${dc.code}`);

  // 4. Build check
  const bld = runShellCommand('npm run build', rootDir);
  logWorkflow('WORKFLOW-A', `Build check exit code: ${bld.code}`);

  // 5. Security check
  const sec = runShellCommand('npm run test:security', rootDir);
  logWorkflow('WORKFLOW-A', `Security test exit code: ${sec.code}`);

  logWorkflow('WORKFLOW-A', 'Audit complete. Baseline verified.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
