#!/usr/bin/env node

/**
 * FRAMORA Design System Rulebook Linter & Compliance Checker
 * Validates frontend source files against /DESIGN.md specifications.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SHELL_SRC = path.join(ROOT_DIR, 'src', 'claude-shell');

// Files exempt from token checks (token definition, theme definitions, mock data)
const EXEMPT_FILES = new Set([
  'theme.css',
  'animationStyles.ts',
  'mockData.ts',
  'types.ts',
]);

const BANNED_COPY_TERMS = [
  { term: 'new session', label: 'Prohibited: Use "New video" instead of "new session"' },
  { term: 'search sessions', label: 'Prohibited: Use "Search your videos" instead of "search sessions"' },
  { term: 'create pr', label: 'Prohibited: Use "Export video" instead of "create pr"' },
  { term: 'pull request', label: 'Prohibited: Use "Export video" instead of "pull request"' },
  { term: 'git diff', label: 'Prohibited: Use "Before / After" or "Changes" instead of "git diff"' },
];

function getAllFiles(dir, exts = ['.tsx', '.ts', '.css']) {
  let files = [];
  if (!fs.existsSync(dir)) return files;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(getAllFiles(fullPath, exts));
    } else if (exts.includes(path.extname(entry.name))) {
      files.push(fullPath);
    }
  }
  return files;
}

function checkFile(filePath) {
  const relPath = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
  const fileName = path.basename(filePath);
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');

  const violations = [];
  const warnings = [];

  const isExempt = EXEMPT_FILES.has(fileName);

  lines.forEach((line, lineIdx) => {
    const lineNum = lineIdx + 1;
    const trimmed = line.trim();

    // Skip comment lines
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
      return;
    }

    // 1. Icon Library Check: Only lucide-react is permitted
    if (line.includes('from ') && (line.includes('-icons') || line.includes('@heroicons') || line.includes('react-icons'))) {
      violations.push({
        line: lineNum,
        rule: 'rule-icon-library',
        message: `Importing from non-lucide icon library: "${trimmed}". Only lucide-react is allowed per DESIGN.md.`,
      });
    }

    // 2. Arbitrary Tailwind Color Values: e.g. bg-[#...], text-[#...], border-[#...]
    const arbitraryColorMatch = line.match(/(?:bg|text|border|fill|stroke)-\[#([0-9a-fA-F]{3,8})\]/g);
    if (arbitraryColorMatch && !isExempt) {
      warnings.push({
        line: lineNum,
        rule: 'rule-arbitrary-color',
        message: `Arbitrary Tailwind color hex: ${arbitraryColorMatch.join(', ')}. Use var(--cc-...) tokens instead.`,
      });
    }

    // 3. Inline Hex Style Values in JSX: e.g. color: '#D97757' or backgroundColor: '#1F1E1D'
    if (!isExempt && filePath.endsWith('.tsx')) {
      const inlineHexMatch = line.match(/(?:color|background|backgroundColor|borderColor|fill|stroke)\s*:\s*['"]#(?:[0-9a-fA-F]{3,8})['"]/g);
      if (inlineHexMatch) {
        warnings.push({
          line: lineNum,
          rule: 'rule-hardcoded-hex',
          message: `Inline hardcoded hex style: ${inlineHexMatch.join(', ')}. Prefer CSS variable token var(--cc-...).`,
        });
      }
    }

    // 4. Banned Developer Copy Check in user-facing JSX text/attributes
    if (filePath.endsWith('.tsx')) {
      const lowerLine = line.toLowerCase();
      for (const banned of BANNED_COPY_TERMS) {
        if (lowerLine.includes(banned.term)) {
          // Avoid matching internal variable names like "sessionId"
          if (line.includes(`'${banned.term}'`) || line.includes(`"${banned.term}"`) || line.includes(`>${banned.term}<`)) {
            violations.push({
              line: lineNum,
              rule: 'rule-banned-copy',
              message: `${banned.label} in: "${trimmed}"`,
            });
          }
        }
      }
    }

    // 5. Composer Orange Focus Check
    if (fileName === 'Composer.tsx') {
      if (line.includes('composer-inner-box') && line.includes('--cc-accent')) {
        violations.push({
          line: lineNum,
          rule: 'rule-composer-stroke',
          message: `PROHIBITED: Accent color applied to inner composer box. Typing area must use neutral border.`,
        });
      }
    }
  });

  return { relPath, violations, warnings };
}

function run() {
  console.log('\n================================================================');
  console.log('       FRAMORA Design System & Token Compliance Checker        ');
  console.log('================================================================\n');

  // Verify authoritative /DESIGN.md at repo root
  let repoRoot = ROOT_DIR;
  while (repoRoot !== path.dirname(repoRoot)) {
    if (fs.existsSync(path.join(repoRoot, '.git')) || fs.existsSync(path.join(repoRoot, 'FEATURES.txt'))) {
      break;
    }
    repoRoot = path.dirname(repoRoot);
  }
  const rootDesignPath = path.resolve(repoRoot, 'DESIGN.md');
  if (!fs.existsSync(rootDesignPath)) {
    console.error(`❌ Fatal: /DESIGN.md not found at repository root: ${rootDesignPath}`);
    process.exit(1);
  }
  const rootDesignContent = fs.readFileSync(rootDesignPath, 'utf8');
  if (!rootDesignContent.includes('# FRAMORA — Frontend Design Rulebook & Specification')) {
    console.error(`❌ Fatal: /DESIGN.md at ${rootDesignPath} does not contain authoritative design spec header.`);
    process.exit(1);
  }
  console.log(`✔ Authoritative design specification resolved: ${rootDesignPath}`);

  const files = getAllFiles(SHELL_SRC);
  console.log(`Scanning ${files.length} UI files in src/claude-shell/...\n`);

  let totalViolations = 0;
  let totalWarnings = 0;
  const results = [];

  for (const f of files) {
    const res = checkFile(f);
    if (res.violations.length > 0 || res.warnings.length > 0) {
      results.push(res);
      totalViolations += res.violations.length;
      totalWarnings += res.warnings.length;
    }
  }

  if (results.length === 0) {
    console.log('✔ All files adhere strictly to DESIGN.md rules and design tokens.');
    console.log(`✔ 0 violations, 0 warnings across ${files.length} files.\n`);
    process.exit(0);
  }

  for (const res of results) {
    console.log(`\n📄 ${res.relPath}`);
    for (const v of res.violations) {
      console.log(`   ❌ Line ${v.line} [${v.rule}]: ${v.message}`);
    }
    for (const w of res.warnings) {
      console.log(`   ⚠ Line ${w.line} [${w.rule}]: ${w.message}`);
    }
  }

  console.log('\n----------------------------------------------------------------');
  console.log(`Summary: ${totalViolations} violations, ${totalWarnings} warnings in ${results.length} files.`);
  console.log('Refer to /DESIGN.md for token replacements and compliance rules.');
  console.log('----------------------------------------------------------------\n');

  if (totalViolations > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

run();
