/**
 * FRAMORA AUTONOMOUS ENGINEERING SYSTEM — Engine Runner
 * Coordinates Workflows A through F, maintains task states, and executes verification gates.
 */

import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

export type TaskStatus = 'NOT_STARTED' | 'READY' | 'IN_PROGRESS' | 'BLOCKED' | 'IMPLEMENTED' | 'VERIFIED' | 'ACCEPTED';
export type TaskPriority = 'P0' | 'P1' | 'P2' | 'P3';

export interface TaskRecord {
  id: string;
  title: string;
  priority: TaskPriority;
  owner: string;
  status: TaskStatus;
  dependencies: string[];
  specRef: string;
  acceptanceCriteria: string;
  evidence?: string;
}

export function runShellCommand(cmd: string, cwd = process.cwd()): { stdout: string; code: number } {
  try {
    const stdout = execSync(cmd, { cwd, encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] });
    return { stdout, code: 0 };
  } catch (error: any) {
    return {
      stdout: (error.stdout || '') + '\n' + (error.stderr || '') + '\n' + (error.message || ''),
      code: error.status ?? 1,
    };
  }
}

export function logWorkflow(name: string, message: string) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] [${name}] ${message}`);
}
