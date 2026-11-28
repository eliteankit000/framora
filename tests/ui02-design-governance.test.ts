/**
 * FRAMORA UI-02 Design Governance & Checker Verification Suite
 *
 * Verifies:
 * 1. Repository /DESIGN.md, AGENTS.md, index.html, tailwind.config.js, and src/styles.css
 *    consistently enforce the approved CONF-001 light-only (#FAF9F6) + violet (#6244C5) baseline.
 * 2. `node scripts/check-design.js` exits 0 against the clean repository and scans active src/
 *    while excluding unmounted legacy src/claude-shell/.
 * 3. Controlled negative tests (in an isolated temp copy — zero mutation of tracked files)
 *    prove scripts/check-design.js catches:
 *      - external/stub DESIGN.md pointer defect
 *      - invalid token mismatch in tailwind.config.js (e.g. accent -> #D97757)
 *      - Tailwind dark: variant and terracotta hex in active UI components
 *      - legacy --cc-* token or ClaudeCodeShell reference in active src/
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO_ROOT = path.resolve(process.cwd());
const CHECK_SCRIPT = path.join(REPO_ROOT, 'scripts', 'check-design.js');

test('UI-02 governance docs and token consistency', () => {
  const designMd = fs.readFileSync(path.join(REPO_ROOT, 'DESIGN.md'), 'utf8');
  assert.ok(designMd.includes('# FRAMORA — Frontend Design Rulebook & Specification'));
  assert.ok(!designMd.includes('See authoritative design system specification at'));
  assert.ok(designMd.includes('CONF-001') && designMd.includes('#6244C5') && designMd.includes('#FAF9F6'));

  const agentsMd = fs.readFileSync(path.join(REPO_ROOT, 'AGENTS.md'), 'utf8');
  assert.ok(!agentsMd.includes('../../DESIGN.md'), 'AGENTS.md must not point outside git to ../../DESIGN.md');
  assert.ok(agentsMd.includes('(DESIGN.md)'), 'AGENTS.md must reference repository-local DESIGN.md');

  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('class="light"') && indexHtml.includes('content="light"'));
  assert.ok(!/#1F1E1D/i.test(indexHtml), 'index.html must not keep dark #1F1E1D theme-color');
});

test('scripts/check-design.js passes on clean active frontend', () => {
  const output = execFileSync(process.execPath, [CHECK_SCRIPT], { cwd: REPO_ROOT, encoding: 'utf8' });
  assert.ok(output.includes('Authoritative design specification resolved:'));
  assert.ok(output.includes('excluding 30 unmounted files in src/claude-shell/'));
  assert.ok(output.includes('0 violations'));
});

test('scripts/check-design.js fails with violations on controlled invalid inputs', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'framora-ui02-neg-'));
  try {
    fs.cpSync(path.join(REPO_ROOT, 'DESIGN.md'), path.join(tmpRoot, 'DESIGN.md'));
    fs.cpSync(path.join(REPO_ROOT, 'tailwind.config.js'), path.join(tmpRoot, 'tailwind.config.js'));
    fs.cpSync(path.join(REPO_ROOT, 'index.html'), path.join(tmpRoot, 'index.html'));
    fs.cpSync(path.join(REPO_ROOT, 'scripts'), path.join(tmpRoot, 'scripts'), { recursive: true });
    fs.cpSync(path.join(REPO_ROOT, 'src'), path.join(tmpRoot, 'src'), { recursive: true });

    const tmpScript = path.join(tmpRoot, 'scripts', 'check-design.js');

    // Case 1: Tampered token in tailwind.config.js + dark/terracotta/cc-token violations in active UI
    const origTw = fs.readFileSync(path.join(tmpRoot, 'tailwind.config.js'), 'utf8');
    fs.writeFileSync(
      path.join(tmpRoot, 'tailwind.config.js'),
      origTw.replace("accent: '#6244C5'", "accent: '#D97757'"),
      'utf8',
    );
    const uiPath = path.join(tmpRoot, 'src', 'components', 'ui.tsx');
    const origUi = fs.readFileSync(uiPath, 'utf8');
    fs.writeFileSync(
      uiPath,
      origUi.replace("ghost: 'text-ink hover:bg-hover',", "ghost: 'text-ink hover:bg-hover dark:bg-[#D97757] bg-cc-card',"),
      'utf8',
    );

    const res1 = spawnSync(process.execPath, [tmpScript], { cwd: tmpRoot, encoding: 'utf8' });
    assert.equal(res1.status, 1, 'Expected design:check to fail cleanly when tokens/rules are violated');
    assert.ok(res1.stdout.includes('rule-token-mismatch'));
    assert.ok(res1.stdout.includes('rule-no-dark-mode'));
    assert.ok(res1.stdout.includes('rule-no-terracotta-accent'));
    assert.ok(res1.stdout.includes('rule-no-legacy-cc-tokens'));

    // Case 2: Pointer stub in DESIGN.md fails fast
    fs.writeFileSync(
      path.join(tmpRoot, 'DESIGN.md'),
      'See authoritative design system specification at [/DESIGN.md](../../DESIGN.md).\n',
      'utf8',
    );
    const res2 = spawnSync(process.execPath, [tmpScript], { cwd: tmpRoot, encoding: 'utf8' });
    assert.equal(res2.status, 1, 'Expected pointer-stub DESIGN.md to fail fatal check');
    assert.ok(res2.stderr.includes('ungrounded external pointer'));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
