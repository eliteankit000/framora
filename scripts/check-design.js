#!/usr/bin/env node

/**
 * FRAMORA Design System & Token Compliance Checker
 * Validates repository /DESIGN.md, approved design tokens (tailwind.config.js,
 * src/styles.css, index.html), and all active frontend source files under src/
 * (excluding unmounted legacy mock files in src/claude-shell/).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const LEGACY_SHELL_DIR = path.join(SRC_DIR, 'claude-shell');

const APPROVED_COLORS = {
  bg: '#FAF9F6',
  sidebar: '#F5F4F0',
  surface: '#FFFFFF',
  subtle: '#ECEAE5',
  ink: '#262624',
  'ink-hover': '#3A3A37',
  'ink-active': '#2F2F2C',
  muted: '#66636D',
  line: '#E8E6E1',
  'line-strong': '#D8D4CC',
  control: '#8E8A84',
  media: '#1D1D1C',
  accent: '#6244C5',
  accentsoft: '#F0EDFF',
  hover: '#F0EFEB',
  success: '#39845A',
  'success-ink': '#2A6845',
  successsoft: '#EAF3ED',
  danger: '#C45454',
  'danger-ink': '#B53D3D',
  dangersoft: '#FBEDED',
  warn: '#B07D2B',
  'warn-ink': '#8A5E18',
  warnsoft: '#FAF1E2',
  info: '#4A6FA5',
  infosoft: '#EDF1F8',
};

// Historical terracotta palette & dark canvas tokens prohibited in active UI under CONF-001.
const FORBIDDEN_TERRACOTTA_RE = /#(?:D97757|C56546|E48666|F8E5DB|E8A07F)\b/gi;
const DARK_THEME_PATTERNS = [
  { re: /\bclaude-theme-dark\b/, desc: 'dark shell class `.claude-theme-dark`' },
  { re: /data-theme\s*=\s*['"]dark['"]/, desc: 'dark theme attribute `data-theme="dark"`' },
  { re: /color-scheme\s*:\s*dark/i, desc: 'CSS `color-scheme: dark`' },
  { re: /\bClaudeCodeShell\b/, desc: 'unmounted legacy mock shell `ClaudeCodeShell`' },
  { re: /(?:^|[\s'"`])dark:[a-zA-Z0-9_-]+/, desc: 'Tailwind `dark:` utility variant' },
];

const BANNED_COPY_TERMS = [
  { term: 'new session', label: 'Prohibited developer copy: use "New Chat" / "New video" instead of "new session"' },
  { term: 'search sessions', label: 'Prohibited developer copy: use "Search projects" instead of "search sessions"' },
  { term: 'create pr', label: 'Prohibited developer copy: use "Export video" instead of "create pr"' },
  { term: 'pull request', label: 'Prohibited developer copy: use "Export video" instead of "pull request"' },
  { term: 'git diff', label: 'Prohibited developer copy: use "Before / After" or "Changes" instead of "git diff"' },
];

function collectActiveFiles(dir, exts = new Set(['.tsx', '.ts', '.css'])) {
  const active = [];
  let skippedLegacy = 0;

  function walk(current) {
    if (!fs.existsSync(current)) return;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (path.resolve(fullPath) === path.resolve(LEGACY_SHELL_DIR)) {
          skippedLegacy += countFiles(fullPath, exts);
          continue;
        }
        walk(fullPath);
      } else if (exts.has(path.extname(entry.name))) {
        active.push(fullPath);
      }
    }
  }

  walk(dir);
  return { active, skippedLegacy };
}

function countFiles(dir, exts) {
  if (!fs.existsSync(dir)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFiles(full, exts);
    else if (exts.has(path.extname(entry.name))) count++;
  }
  return count;
}

function validateDesignSpec() {
  const designPath = path.resolve(ROOT_DIR, 'DESIGN.md');
  if (!fs.existsSync(designPath)) {
    return {
      ok: false,
      error: `Authoritative /DESIGN.md not found at repository root: ${designPath}`,
    };
  }
  const content = fs.readFileSync(designPath, 'utf8');
  if (content.includes('See authoritative design system specification at')) {
    return {
      ok: false,
      error: `/DESIGN.md at ${designPath} is still an ungrounded external pointer instead of the authoritative active specification.`,
    };
  }
  const requiredMarkers = [
    '# FRAMORA — Frontend Design Rulebook & Specification',
    'CONF-001',
    '#6244C5',
    '#FAF9F6',
  ];
  const missing = requiredMarkers.filter((m) => !content.includes(m));
  if (missing.length > 0 || !/light-only/i.test(content)) {
    return {
      ok: false,
      error: `/DESIGN.md at ${designPath} is missing required baseline markers (${missing.join(', ')}${!/light-only/i.test(content) ? ', light-only' : ''}).`,
    };
  }
  return { ok: true, designPath };
}

function validateTokenFoundation() {
  const findings = [];

  // 1. Validate tailwind.config.js approved token palette
  const twPath = path.join(ROOT_DIR, 'tailwind.config.js');
  if (!fs.existsSync(twPath)) {
    findings.push({ file: 'tailwind.config.js', line: 1, rule: 'rule-token-foundation', message: 'Missing tailwind.config.js.' });
  } else {
    const twRaw = fs.readFileSync(twPath, 'utf8');
    const twLines = twRaw.split('\n');
    for (const [token, expectedHex] of Object.entries(APPROVED_COLORS)) {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const tokenRe = new RegExp(`(?:^|[\\s,{])['"]?${escaped}['"]?\\s*:\\s*['"](#[0-9a-fA-F]{3,8})['"]`, 'i');
      const idx = twLines.findIndex((l) => tokenRe.test(l));
      if (idx === -1) {
        findings.push({
          file: 'tailwind.config.js',
          line: 1,
          rule: 'rule-token-mismatch',
          message: `Missing required DESIGN.md color token \`${token}: '${expectedHex}'\`.`,
        });
      } else {
        const match = twLines[idx].match(tokenRe);
        if (match && match[1].toUpperCase() !== expectedHex.toUpperCase()) {
          findings.push({
            file: 'tailwind.config.js',
            line: idx + 1,
            rule: 'rule-token-mismatch',
            message: `Token \`${token}\` is \`${match[1]}\`, expected approved \`${expectedHex}\` per /DESIGN.md.`,
          });
        }
      }
    }
  }

  // 2. Validate src/styles.css light-only and violet focus token
  const cssPath = path.join(SRC_DIR, 'styles.css');
  if (!fs.existsSync(cssPath)) {
    findings.push({ file: 'src/styles.css', line: 1, rule: 'rule-token-foundation', message: 'Missing src/styles.css.' });
  } else {
    const cssRaw = fs.readFileSync(cssPath, 'utf8');
    if (!/color-scheme\s*:\s*light\s+only\s*;/i.test(cssRaw)) {
      findings.push({
        file: 'src/styles.css',
        line: 7,
        rule: 'rule-no-dark-mode',
        message: 'src/styles.css must enforce `color-scheme: light only;` on :root.',
      });
    }
    if (!/#6244c5/i.test(cssRaw)) {
      findings.push({
        file: 'src/styles.css',
        line: 20,
        rule: 'rule-token-mismatch',
        message: 'src/styles.css must retain `#6244c5` violet focus-visible accent.',
      });
    }
  }

  // 2b. Validate owner-approved ultra-deep matte-black tokens in src/claude-shell/theme.css
  const legacyThemePath = path.join(LEGACY_SHELL_DIR, 'theme.css');
  if (fs.existsSync(legacyThemePath)) {
    const legacyTheme = fs.readFileSync(legacyThemePath, 'utf8');
    const requiredCcTokens = [
      ['--cc-page', '#080808'],
      ['--cc-sidebar', '#111111'],
      ['--cc-card', '#181818'],
      ['--cc-card-hover', '#202020'],
      ['--cc-code-bg', '#050505'],
      ['--cc-border', '#292929'],
      ['--cc-border-strong', '#383838'],
      ['--cc-text', '#F5F5F5'],
      ['--cc-muted', '#A1A1AA'],
      ['--cc-subtle', '#737373'],
      ['--cc-accent', '#D97757'],
      ['--cc-icon', '#B8B8B8'],
      ['--cc-icon-hover', '#F5F5F5'],
      ['--cc-icon-active', '#D97757'],
      ['--cc-icon-container', '#111111'],
      ['--cc-icon-container-hover', '#202020'],
    ];
    for (const [token, hex] of requiredCcTokens) {
      const re = new RegExp(`${token}:\\s*${hex}`, 'i');
      if (!re.test(legacyTheme)) {
        findings.push({
          file: 'src/claude-shell/theme.css',
          line: 1,
          rule: 'rule-matte-black-tokens',
          message: `src/claude-shell/theme.css must declare ${token}: ${hex} per owner-approved CONF-001 resolution.`,
        });
      }
    }
    if (!/prefers-reduced-motion:\s*reduce/i.test(legacyTheme)) {
      findings.push({
        file: 'src/claude-shell/theme.css',
        line: 1,
        rule: 'rule-reduced-motion',
        message: 'src/claude-shell/theme.css must respect `@media (prefers-reduced-motion: reduce)` for icon animations.',
      });
    }
  }

  // 3. Validate index.html light-only meta and no dark theme-color
  const htmlPath = path.join(ROOT_DIR, 'index.html');
  if (!fs.existsSync(htmlPath)) {
    findings.push({ file: 'index.html', line: 1, rule: 'rule-token-foundation', message: 'Missing index.html.' });
  } else {
    const htmlRaw = fs.readFileSync(htmlPath, 'utf8');
    if (!/<html[^>]*class=["'][^"']*\blight\b[^"']*["']/i.test(htmlRaw) || !/<meta[^>]*name=["']color-scheme["'][^>]*content=["']light["']/i.test(htmlRaw)) {
      findings.push({
        file: 'index.html',
        line: 2,
        rule: 'rule-no-dark-mode',
        message: 'index.html must enforce `<html class="light">` and `<meta name="color-scheme" content="light" />`.',
      });
    }
    if (/#1F1E1D/i.test(htmlRaw)) {
      const lineIdx = htmlRaw.split('\n').findIndex((l) => /#1F1E1D/i.test(l));
      findings.push({
        file: 'index.html',
        line: lineIdx + 1,
        rule: 'rule-no-dark-mode',
        message: 'index.html must not declare dark charcoal theme-color `#1F1E1D` in light-only mode.',
      });
    }
  }

  return findings;
}

function checkActiveFile(filePath) {
  const relPath = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');

  const violations = [];
  const warnings = [];

  lines.forEach((line, lineIdx) => {
    const lineNum = lineIdx + 1;
    const trimmed = line.trim();

    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
      return;
    }

    // 1. Forbidden third-party icon libraries
    if (line.includes('from ') && (line.includes('-icons') || line.includes('@heroicons') || line.includes('react-icons'))) {
      violations.push({
        line: lineNum,
        rule: 'rule-icon-library',
        message: `Prohibited icon package import: "${trimmed}". Reuse src/components/Icons.tsx per /DESIGN.md.`,
      });
    }

    // 2. Dark mode / unmounted shell leakage in active src/
    const isApprovedLegacyRouteImport =
      relPath === 'src/App.tsx' &&
      line.includes('./claude-shell/ClaudeCodeShell') &&
      /\bClaudeCodeShell\b/.test(line);
    for (const pat of DARK_THEME_PATTERNS) {
      if (pat.re.test(line)) {
        if (isApprovedLegacyRouteImport && pat.desc.includes('ClaudeCodeShell')) continue;
        violations.push({
          line: lineNum,
          rule: 'rule-no-dark-mode',
          message: `Prohibited ${pat.desc} in active frontend: "${trimmed}".`,
        });
      }
    }

    // 3. Terracotta historical accent prohibition (CONF-001)
    const terracottaMatches = line.match(FORBIDDEN_TERRACOTTA_RE);
    if (terracottaMatches) {
      violations.push({
        line: lineNum,
        rule: 'rule-no-terracotta-accent',
        message: `Prohibited historical terracotta hex (${terracottaMatches.join(', ')}) in active UI; use violet #6244C5 / Tailwind tokens per CONF-001.`,
      });
    }

    // 4. Legacy Claude-shell CSS custom properties / Tailwind utilities in active UI
    const ccMatch = line.match(/var\(--cc-[a-z0-9-]+\)|\b(?:bg|text|border|ring|fill|stroke)-cc-[a-z0-9-]+/g);
    if (ccMatch) {
      violations.push({
        line: lineNum,
        rule: 'rule-no-legacy-cc-tokens',
        message: `Unmounted legacy --cc-* token reference (${ccMatch.join(', ')}) in active UI; use Tailwind tokens from tailwind.config.js.`,
      });
    }

    // 5. Banned developer & legacy brand copy in TSX literals/text
    if (filePath.endsWith('.tsx')) {
      const lowerLine = line.toLowerCase();
      for (const banned of BANNED_COPY_TERMS) {
        if (lowerLine.includes(banned.term)) {
          if (lowerLine.includes(`'${banned.term}'`) || lowerLine.includes(`"${banned.term}"`) || lowerLine.includes(`>${banned.term}<`)) {
            violations.push({
              line: lineNum,
              rule: 'rule-banned-copy',
              message: `${banned.label} in: "${trimmed}"`,
            });
          }
        }
      }
      if (/['"`>]\s*[^'"`<]*\bVISTOON\b[^'"`<]*['"`<]/i.test(line)) {
        violations.push({
          line: lineNum,
          rule: 'rule-legacy-brand-copy',
          message: `User-facing legacy "VISTOON" branding in active TSX copy: "${trimmed}". Use FRAMORA per BRAND_NAMING_DECISION.md.`,
        });
      }
    }

    // 6. Informational warnings: arbitrary Tailwind hex classes or inline hex styles in TSX
    const arbitraryColorMatch = line.match(/(?:bg|text|border|fill|stroke)-\[#([0-9a-fA-F]{3,8})\]/g);
    if (arbitraryColorMatch) {
      warnings.push({
        line: lineNum,
        rule: 'rule-arbitrary-color',
        message: `Arbitrary Tailwind color hex: ${arbitraryColorMatch.join(', ')}. Prefer tailwind.config.js semantic tokens where practical.`,
      });
    }

    if (filePath.endsWith('.tsx')) {
      const inlineHexMatch = line.match(/(?:color|background|backgroundColor|borderColor|fill|stroke)\s*:\s*['"]#(?:[0-9a-fA-F]{3,8})['"]/g);
      if (inlineHexMatch) {
        warnings.push({
          line: lineNum,
          rule: 'rule-hardcoded-hex',
          message: `Inline hardcoded hex style: ${inlineHexMatch.join(', ')}. Prefer tailwind.config.js tokens or approved #6244C5.`,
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

  const specCheck = validateDesignSpec();
  if (!specCheck.ok) {
    console.error(`❌ Fatal: ${specCheck.error}`);
    process.exit(1);
  }
  console.log(`✔ Authoritative design specification resolved: ${specCheck.designPath}`);

  const foundationFindings = validateTokenFoundation();
  const { active: activeFiles, skippedLegacy } = collectActiveFiles(SRC_DIR);
  console.log(`Scanning ${activeFiles.length} active UI files in src/ (excluding ${skippedLegacy} unmounted files in src/claude-shell/) + token configs...\n`);

  let totalViolations = foundationFindings.length;
  let totalWarnings = 0;
  const results = [];

  if (foundationFindings.length > 0) {
    const byFile = new Map();
    for (const f of foundationFindings) {
      if (!byFile.has(f.file)) byFile.set(f.file, []);
      byFile.get(f.file).push(f);
    }
    for (const [file, v] of byFile.entries()) {
      results.push({ relPath: file, violations: v, warnings: [] });
    }
  }

  for (const f of activeFiles) {
    const res = checkActiveFile(f);
    if (res.violations.length > 0 || res.warnings.length > 0) {
      results.push(res);
      totalViolations += res.violations.length;
      totalWarnings += res.warnings.length;
    }
  }

  if (results.length === 0) {
    console.log('✔ All active frontend files and configs adhere strictly to /DESIGN.md rules and approved tokens.');
    console.log(`✔ 0 violations, 0 warnings across ${activeFiles.length} active files.\n`);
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
  console.log(`Summary: ${totalViolations} violations, ${totalWarnings} warnings across ${results.length} files (${activeFiles.length} active scanned).`);
  console.log('Refer to /DESIGN.md for approved light-only tokens (#FAF9F6 / #6244C5) and CONF-001 status.');
  console.log('----------------------------------------------------------------\n');

  process.exit(totalViolations > 0 ? 1 : 0);
}

run();
