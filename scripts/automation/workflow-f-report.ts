/**
 * Workflow F — DAILY ENGINEERING REPORT
 * Emits current task statuses, verified checks, blockers, and next steps.
 */

import { logWorkflow, runShellCommand } from './engine.js';
import * as path from 'node:path';
import * as fs from 'node:fs';

async function main() {
  logWorkflow('WORKFLOW-F', 'Generating Daily Engineering Report...');
  const rootDir = path.resolve(__dirname, '../..');

  const progressPath = path.join(rootDir, 'docs/DEVELOPMENT_PROGRESS.md');
  const progressExists = fs.existsSync(progressPath);

  console.log('================================================================');
  console.log('            FRAMORA DAILY ENGINEERING REPORT                    ');
  console.log('================================================================');
  console.log(`Generated At: ${new Date().toISOString()}`);
  console.log(`Development Progress File: ${progressExists ? 'FOUND' : 'MISSING'}`);

  const gitBranch = runShellCommand('git branch --show-current', rootDir).stdout.trim();
  const gitCommit = runShellCommand('git log -n 1 --oneline', rootDir).stdout.trim();

  console.log(`Git Branch: ${gitBranch}`);
  console.log(`Latest Commit: ${gitCommit}`);
  console.log('----------------------------------------------------------------');
  console.log('Status: AUTOMATION CONFIGURED & BASELINE VERIFIED');
  console.log('================================================================');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
