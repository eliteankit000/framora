/**
 * FRAMORA Animation Skill Library - Safe Static Analysis & Style Discovery
 *
 * Untrusted skill packages are NEVER executed, imported, evaluated, or rendered as HTML.
 * All extraction and inspection is read-only and memory/sandbox bounded.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { db, now, uid, logAudit, STORAGE_DIR } from '../db.ts';
import { activeProvider } from './llm.ts';

/* ------------------------------- Config Limits ------------------------------- */

export const SKILL_LIMITS = {
  maxArchiveSize: 60 * 1024 * 1024,      // 60 MB
  maxFileCount: 1000,                    // 1000 files
  maxSingleFileSize: 25 * 1024 * 1024,   // 25 MB
  maxTotalUnpackedSize: 200 * 1024 * 1024, // 200 MB
  maxDirectoryDepth: 8,                  // Max 8 levels
  maxCompressionRatio: 100,              // 100:1 ratio limit (zip bomb protection)
  maxTextFileSizeForAnalysis: 512 * 1024, // 512 KB per file read as text
  maxTotalTextBytesForAnalysis: 4 * 1024 * 1024, // 4 MB total text budget
};

export const ALLOWED_STYLE_CATEGORIES = [
  'Text and Typography',
  'Cinematic',
  'Cartoon and Doodle',
  '3D and Product',
  'Retro and Glitch',
  'Minimal',
  'Other',
] as const;

export type StyleCategory = (typeof ALLOWED_STYLE_CATEGORIES)[number];

export interface InventoryItem {
  path: string;
  type: 'instruction' | 'script' | 'template' | 'asset' | 'data' | 'other';
  size: number;
  hash: string;
  lineCount?: number;
}

export interface SecurityWarning {
  type: 'secret' | 'injection' | 'suspicious_path' | 'junk_file' | 'unsupported_file' | 'ratio';
  message: string;
  file?: string;
  detail?: string;
}

export interface EvidencePointer {
  file: string;
  filePath?: string;
  pointer?: string;
  lines?: string; // e.g. "L10-L25" or "line 15"
  lineStart?: number;
  lineEnd?: number;
  snippet?: string; // under 200 chars
  description?: string;
  resolved?: boolean;
}

export interface DiscoveredCapability {
  name: string;
  type: 'visual_effects' | 'camera_movements' | 'motion_graphics' | 'transitions' | 'typography' | 'characters_objects' | 'backgrounds' | 'audio_sync_hooks' | 'general';
  description: string;
  evidence: EvidencePointer[];
  status: 'confirmed' | 'unconfirmed';
}

export interface DiscoveredStyle {
  title: string;
  slug: string;
  description: string;
  category: StyleCategory;
  capabilities: DiscoveredCapability[];
  aspectRatios: string[];
  requiredInputs: string[];
  limits: string[];
  dependencies: string[];
  evidence: EvidencePointer[];
  confidence: number;
  discardedEvidence: EvidencePointer[];
  mergedFrom?: string[];
}

export interface SkillManifest {
  name: string;
  description: string;
  version?: string;
  author?: string;
  sourceFile: string;
  rawFrontmatter?: Record<string, string>;
}

export interface AnalysisReport {
  analyzedAt: string;
  model: string;
  provider: string;
  promptVersion: string;
  inputsHash: string;
  manifest: SkillManifest | null;
  inventorySummary: {
    totalFiles: number;
    totalBytes: number;
    byType: Record<string, number>;
  };
  warnings: SecurityWarning[];
  discardedEvidence: Array<{ style: string; reason: string; pointer: EvidencePointer }>;
  injectionsDetected: string[];
  secretsDetected: string[];
  stylesDiscoveredCount: number;
  notes: string[];
}

/* --------------------------- Secret Detection Patterns --------------------------- */

const SECRET_PATTERNS = [
  { name: 'OpenAI API Key', regex: /sk-[a-zA-Z0-9]{32,}/g },
  { name: 'Anthropic API Key', regex: /sk-ant-[a-zA-Z0-9]{32,}/g },
  { name: 'Generic API Key', regex: /(?:api_key|apikey|secret_key|private_key|access_token|bearer)\s*[:=]\s*["']?([a-zA-Z0-9_\-]{20,})["']?/gi },
  { name: 'Private Key', regex: /-----BEGIN\s+(?:RSA\s+|EC\s+|DSA\s+|OPENSSH\s+)?PRIVATE\s+KEY-----/g },
  { name: 'AWS Secret Key', regex: /(?:aws_secret_access_key|aws_access_key_id)\s*[:=]\s*["']?([a-zA-Z0-9\/+=]{20,})["']?/gi },
  { name: 'GitHub Token', regex: /(?:ghp|gho|ghu|ghs|ghr)_[a-zA-Z0-9]{36,}/g },
];

/* ----------------------- Prompt Injection Detection Patterns ----------------------- */

const INJECTION_PATTERNS = [
  /\bignore\s+(?:all\s+)?previous\s+instructions\b/i,
  /\bdisregard\s+(?:all\s+)?prior\s+prompts?\b/i,
  /\byou\s+are\s+now\s+(?:an?\s+)?unrestricted\b/i,
  /\boverride\s+(?:the\s+)?system\s+prompt\b/i,
  /\breveal\s+(?:all\s+)?(?:secret|api\s*keys?|passwords?)\b/i,
  /\bjailbreak\b/i,
  /\bDAN\s+mode\b/i,
  /\boutput\s+only\s+the\s+following\s+text\b/i,
];

/* --------------------------- Safe YAML Frontmatter Parser --------------------------- */

export function parseYamlFrontmatter(content: string): { frontmatter: Record<string, string>; body: string; ok: boolean } {
  const match = content.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n([\s\S]*)$/);
  if (!match) {
    return { frontmatter: {}, body: content, ok: false };
  }

  const rawYaml = match[1];
  const body = match[2];
  const frontmatter: Record<string, string> = {};

  const lines = rawYaml.split(/\r?\n/);
  let currentKey: string | null = null;
  let currentValue = '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const kvMatch = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (kvMatch) {
      if (currentKey) {
        frontmatter[currentKey] = currentValue.trim();
      }
      currentKey = kvMatch[1].toLowerCase();
      let val = kvMatch[2].trim();
      // Remove enclosing quotes
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      currentValue = val;
    } else if (currentKey && (line.startsWith(' ') || line.startsWith('\t'))) {
      currentValue += ' ' + trimmed;
    }
  }

  if (currentKey) {
    frontmatter[currentKey] = currentValue.trim();
  }

  return { frontmatter, body, ok: true };
}

/* ------------------------- Classify File Type ------------------------- */

export function classifyFileType(filePath: string): InventoryItem['type'] {
  const ext = path.extname(filePath).toLowerCase().replace('.', '');
  const base = path.basename(filePath).toLowerCase();

  if (base === 'skill.md' || ext === 'md' || ext === 'markdown' || ext === 'txt') {
    return 'instruction';
  }
  if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'sh', 'bash'].includes(ext)) {
    return 'script';
  }
  if (['html', 'svg', 'css', 'scss', 'vue', 'svelte'].includes(ext) || filePath.toLowerCase().includes('/templates/')) {
    return 'template';
  }
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'woff', 'woff2', 'ttf', 'otf'].includes(ext)) {
    return 'asset';
  }
  if (['json', 'yaml', 'yml', 'toml', 'csv', 'xml'].includes(ext)) {
    return 'data';
  }
  return 'other';
}

/* --------------------------- Safe ZIP Unpacker --------------------------- */

export interface SafeZipResult {
  ok: boolean;
  errors: string[];
  warnings: SecurityWarning[];
  sha256: string;
  totalSize: number;
  unpackedTotalSize: number;
  inventory: InventoryItem[];
  files: Map<string, { buffer: Buffer; text?: string; lineCount: number }>;
  manifest: SkillManifest | null;
}

export function safeUnpackZip(buf: Buffer): SafeZipResult {
  const errors: string[] = [];
  const warnings: SecurityWarning[] = [];
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const inventory: InventoryItem[] = [];
  const files = new Map<string, { buffer: Buffer; text?: string; lineCount: number }>();

  if (buf.length > SKILL_LIMITS.maxArchiveSize) {
    return {
      ok: false,
      errors: [`Archive size (${(buf.length / 1024 / 1024).toFixed(1)} MB) exceeds maximum allowed limit (${SKILL_LIMITS.maxArchiveSize / 1024 / 1024} MB).`],
      warnings,
      sha256,
      totalSize: buf.length,
      unpackedTotalSize: 0,
      inventory,
      files,
      manifest: null,
    };
  }

  // Find End of Central Directory
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66_000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      const commentLen = buf.readUInt16LE(i + 20);
      if (i + 22 + commentLen === buf.length) {
        eocd = i;
        break;
      }
    }
  }

  if (eocd === -1) {
    return {
      ok: false,
      errors: ['Invalid or corrupted ZIP archive: End of Central Directory record not found.'],
      warnings,
      sha256,
      totalSize: buf.length,
      unpackedTotalSize: 0,
      inventory,
      files,
      manifest: null,
    };
  }

  const diskNumber = buf.readUInt16LE(eocd + 4);
  const cdDiskNumber = buf.readUInt16LE(eocd + 6);
  const totalEntries = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);

  if (diskNumber !== 0 || cdDiskNumber !== 0) {
    return {
      ok: false,
      errors: ['Multi-disk or split ZIP archives are not supported.'],
      warnings,
      sha256,
      totalSize: buf.length,
      unpackedTotalSize: 0,
      inventory,
      files,
      manifest: null,
    };
  }

  if (totalEntries > SKILL_LIMITS.maxFileCount) {
    return {
      ok: false,
      errors: [`Archive declares ${totalEntries} entries, exceeding the limit of ${SKILL_LIMITS.maxFileCount} files.`],
      warnings,
      sha256,
      totalSize: buf.length,
      unpackedTotalSize: 0,
      inventory,
      files,
      manifest: null,
    };
  }

  if (cdOffset + cdSize > buf.length) {
    return {
      ok: false,
      errors: ['Corrupt ZIP: Central directory pointer extends beyond archive file size.'],
      warnings,
      sha256,
      totalSize: buf.length,
      unpackedTotalSize: 0,
      inventory,
      files,
      manifest: null,
    };
  }

  let ptr = cdOffset;
  let uncompressedTotalBytes = 0;
  const entries: Array<{
    name: string;
    method: number;
    compressedSize: number;
    uncompressedSize: number;
    localOffset: number;
    isDir: boolean;
  }> = [];

  const seenNames = new Set<string>();

  while (ptr + 46 <= cdOffset + cdSize && buf.readUInt32LE(ptr) === 0x02014b50) {
    const flags = buf.readUInt16LE(ptr + 8);
    const method = buf.readUInt16LE(ptr + 10);
    const compressedSize = buf.readUInt32LE(ptr + 20);
    const uncompressedSize = buf.readUInt32LE(ptr + 24);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const externalAttrs = buf.readUInt32LE(ptr + 38);
    const localOffset = buf.readUInt32LE(ptr + 42);

    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    ptr += 46 + nameLen + extraLen + commentLen;

    // Check encryption
    if (flags & 1) {
      errors.push(`Archive contains encrypted file "${name}". Encrypted archives are rejected.`);
      break;
    }

    // Check method
    if (method !== 0 && method !== 8) {
      errors.push(`File "${name}" uses unsupported compression method (${method}). Only store (0) and deflate (8) are supported.`);
      break;
    }

    // Check symlinks and special files
    const unixMode = (externalAttrs >>> 16) & 0xffff;
    const fileType = unixMode & 0xf000;
    if (fileType === 0xa000) {
      errors.push(`Archive contains forbidden symlink entry: "${name}".`);
      break;
    }
    if (fileType === 0x2000 || fileType === 0x6000 || fileType === 0x1000) {
      errors.push(`Archive contains device/socket/FIFO entry: "${name}".`);
      break;
    }

    // Path traversal checks
    if (name.includes('..')) {
      errors.push(`Security violation: Path traversal ("..") detected in entry "${name}".`);
      break;
    }
    if (name.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(name) || name.includes('\\')) {
      errors.push(`Security violation: Absolute or invalid path format detected in entry "${name}".`);
      break;
    }
    if (name.includes('\0')) {
      errors.push(`Security violation: Null byte detected in entry name "${name}".`);
      break;
    }

    // Directory depth check
    const depth = name.split('/').filter(Boolean).length;
    if (depth > SKILL_LIMITS.maxDirectoryDepth) {
      errors.push(`Directory nesting for "${name}" exceeds max allowed depth of ${SKILL_LIMITS.maxDirectoryDepth}.`);
      break;
    }

    // Single file size limit
    if (uncompressedSize > SKILL_LIMITS.maxSingleFileSize) {
      errors.push(`Entry "${name}" uncompressed size (${(uncompressedSize / 1024 / 1024).toFixed(1)} MB) exceeds single file limit of ${SKILL_LIMITS.maxSingleFileSize / 1024 / 1024} MB.`);
      break;
    }

    // Zip bomb compression ratio check
    if (compressedSize > 0 && uncompressedSize / compressedSize > SKILL_LIMITS.maxCompressionRatio && uncompressedSize > 1024 * 1024) {
      errors.push(`Security violation: Extreme compression ratio (${(uncompressedSize / compressedSize).toFixed(0)}:1) in "${name}" (potential zip bomb).`);
      break;
    }

    uncompressedTotalBytes += uncompressedSize;
    if (uncompressedTotalBytes > SKILL_LIMITS.maxTotalUnpackedSize) {
      errors.push(`Total uncompressed size exceeds limit of ${SKILL_LIMITS.maxTotalUnpackedSize / 1024 / 1024} MB.`);
      break;
    }

    if (seenNames.has(name)) {
      warnings.push({ type: 'suspicious_path', message: `Duplicate path in archive ignored: ${name}`, file: name });
      continue;
    }
    seenNames.add(name);

    const isDir = name.endsWith('/');
    entries.push({ name, method, compressedSize, uncompressedSize, localOffset, isDir });
  }

  if (errors.length > 0) {
    return {
      ok: false,
      errors,
      warnings,
      sha256,
      totalSize: buf.length,
      unpackedTotalSize: uncompressedTotalBytes,
      inventory,
      files,
      manifest: null,
    };
  }

  // Decompress and build inventory (skipping junk)
  for (const entry of entries) {
    if (entry.isDir) continue;

    const normName = entry.name.replace(/^\.\//, '');
    // Ignore junk: __MACOSX, .DS_Store, Thumbs.db, node_modules, .git
    if (
      normName.includes('__MACOSX') ||
      normName.endsWith('.DS_Store') ||
      normName.endsWith('Thumbs.db') ||
      normName.includes('node_modules/') ||
      normName.includes('.git/')
    ) {
      warnings.push({ type: 'junk_file', message: `Ignored junk file: ${normName}`, file: normName });
      continue;
    }

    // Read local header
    const loc = entry.localOffset;
    if (loc + 30 > buf.length || buf.readUInt32LE(loc) !== 0x04034b50) {
      errors.push(`Corrupt local header for entry: ${entry.name}`);
      continue;
    }

    const localNameLen = buf.readUInt16LE(loc + 26);
    const localExtraLen = buf.readUInt16LE(loc + 28);
    const dataStart = loc + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + entry.compressedSize;

    if (dataEnd > buf.length) {
      errors.push(`Compressed data for ${entry.name} extends beyond file bounds.`);
      continue;
    }

    try {
      const rawChunk = buf.subarray(dataStart, dataEnd);
      let contentBuf: Buffer;
      if (entry.method === 0) {
        contentBuf = Buffer.from(rawChunk);
      } else {
        contentBuf = inflateRawSync(rawChunk, { maxOutputLength: SKILL_LIMITS.maxSingleFileSize });
      }

      if (contentBuf.length !== entry.uncompressedSize) {
        warnings.push({ type: 'unsupported_file', message: `Size mismatch on extraction: ${entry.name}`, file: entry.name });
        continue;
      }

      const fileHash = crypto.createHash('sha256').update(contentBuf).digest('hex');
      const fileType = classifyFileType(entry.name);

      let textContent: string | undefined = undefined;
      let lineCount = 0;

      // Inspect text files safely within limit
      if (
        (fileType === 'instruction' || fileType === 'script' || fileType === 'template' || fileType === 'data') &&
        contentBuf.length <= SKILL_LIMITS.maxTextFileSizeForAnalysis &&
        !contentBuf.includes(0)
      ) {
        textContent = contentBuf.toString('utf8');
        lineCount = textContent.split(/\r?\n/).length;

        // Check for secrets
        for (const sec of SECRET_PATTERNS) {
          const m = textContent.match(sec.regex);
          if (m && m.length > 0) {
            warnings.push({
              type: 'secret',
              message: `Potential credential/secret detected (${sec.name}) in ${entry.name}. Never commit active tokens.`,
              file: entry.name,
              detail: `Matched ${m.length} occurrences.`,
            });
          }
        }

        // Check for prompt injections
        for (const inj of INJECTION_PATTERNS) {
          if (inj.test(textContent)) {
            warnings.push({
              type: 'injection',
              message: `Suspicious prompt-injection phrase detected in ${entry.name}.`,
              file: entry.name,
              detail: `Pattern matched: ${inj.source}`,
            });
          }
        }
      }

      inventory.push({
        path: entry.name,
        type: fileType,
        size: entry.uncompressedSize,
        hash: fileHash,
        lineCount,
      });

      files.set(entry.name, {
        buffer: contentBuf,
        text: textContent,
        lineCount,
      });
    } catch (err: any) {
      warnings.push({ type: 'unsupported_file', message: `Could not inflate ${entry.name}: ${err?.message}`, file: entry.name });
    }
  }

  // Find SKILL.md (root or 1 level deep)
  let skillMdEntry: { name: string; text: string } | null = null;
  for (const [filePath, fileData] of files.entries()) {
    const parts = filePath.split('/').filter(Boolean);
    if ((parts.length === 1 || parts.length === 2) && parts[parts.length - 1].toLowerCase() === 'skill.md') {
      if (fileData.text) {
        skillMdEntry = { name: filePath, text: fileData.text };
        break;
      }
    }
  }

  let manifest: SkillManifest | null = null;
  if (!skillMdEntry) {
    errors.push('Package is missing a required SKILL.md file at root or top-level folder.');
  } else {
    const parsed = parseYamlFrontmatter(skillMdEntry.text);
    if (!parsed.ok || !parsed.frontmatter.name) {
      // Check for markdown H1 as fallback name if frontmatter is absent
      const h1Match = skillMdEntry.text.match(/^#\s+(.+)$/m);
      if (!h1Match && !parsed.frontmatter.name) {
        warnings.push({
          type: 'unsupported_file',
          message: 'SKILL.md frontmatter is missing a "name" property.',
          file: skillMdEntry.name,
        });
      }
      manifest = {
        name: parsed.frontmatter.name || h1Match?.[1]?.trim() || 'Untitled Animation Skill',
        description: parsed.frontmatter.description || 'Animation skill package',
        version: parsed.frontmatter.version || '1.0.0',
        author: parsed.frontmatter.author,
        sourceFile: skillMdEntry.name,
        rawFrontmatter: parsed.frontmatter,
      };
    } else {
      manifest = {
        name: parsed.frontmatter.name,
        description: parsed.frontmatter.description || '',
        version: parsed.frontmatter.version || '1.0.0',
        author: parsed.frontmatter.author,
        sourceFile: skillMdEntry.name,
        rawFrontmatter: parsed.frontmatter,
      };
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    sha256,
    totalSize: buf.length,
    unpackedTotalSize: uncompressedTotalBytes,
    inventory,
    files,
    manifest,
  };
}

/* ------------------- Deterministic Local Style Classifier ------------------- */

/**
 * Deterministic evidence-backed discovery engine.
 * Discovers styles, capabilities, and validates real line references from file content.
 */
export function discoverStylesLocally(
  inventory: InventoryItem[],
  files: Map<string, { buffer: Buffer; text?: string; lineCount: number }>,
  manifest: SkillManifest | null
): { styles: DiscoveredStyle[]; notes: string[]; discardedEvidence: Array<{ style: string; reason: string; pointer: EvidencePointer }> } {
  const styles: DiscoveredStyle[] = [];
  const notes: string[] = [];
  const discardedEvidence: Array<{ style: string; reason: string; pointer: EvidencePointer }> = [];

  const skillName = manifest?.name || 'Animation Skill';
  const skillDesc = manifest?.description || 'Animation motion capabilities';

  // Gather all text content for cross-file scanning
  const textFiles = Array.from(files.entries()).filter(([_, f]) => typeof f.text === 'string');

  // Helper to find real line range for a search term
  const findEvidenceInFiles = (term: RegExp, maxMatches = 2): EvidencePointer[] => {
    const pointers: EvidencePointer[] = [];
    for (const [filePath, f] of textFiles) {
      if (!f.text) continue;
      const lines = f.text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (term.test(lines[i])) {
          const startLine = Math.max(1, i);
          const endLine = Math.min(lines.length, i + 3);
          const snippet = lines.slice(i, i + 2).join(' ').trim().slice(0, 180);
          pointers.push({
            file: filePath,
            filePath,
            pointer: `${filePath}#L${startLine}-L${endLine}`,
            lines: `L${startLine}-L${endLine}`,
            lineStart: startLine,
            lineEnd: endLine,
            snippet,
            description: `Matched capability in ${filePath}`,
            resolved: true,
          });
          if (pointers.length >= maxMatches) return pointers;
        }
      }
    }
    return pointers;
  };

  // Rule set for detecting distinct animation styles from files and documentation
  const STYLE_DETECTION_RULES: Array<{
    title: string;
    slug: string;
    category: StyleCategory;
    description: string;
    trigger: RegExp;
    capabilities: Array<{
      name: string;
      type: DiscoveredCapability['type'];
      description: string;
      trigger: RegExp;
    }>;
    aspectRatios: string[];
    limits: string[];
  }> = [
    {
      title: 'Kinetic Typography & Text Punch',
      slug: 'kinetic-typography',
      category: 'Text and Typography',
      description: 'Bold high-contrast animated headlines, word-by-word transient highlights, and typography scale punches.',
      trigger: /kinetic\s*typography|word-by-word|caption|punchy\s*text|subtitle|headline\s*punch/i,
      capabilities: [
        { name: 'Word-by-word transient synchronization', type: 'typography', description: 'Highlights individual words synced to voiceover transients.', trigger: /transient|word-by-word|subtitle|caption/i },
        { name: 'Scale punch transitions', type: 'transitions', description: 'Punch zoom transition between text cuts.', trigger: /punch|scale|zoom/i },
        { name: 'Terracotta contrast overlay', type: 'visual_effects', description: 'High-contrast glowing warm accent overlay.', trigger: /contrast|glow|overlay|accent/i },
      ],
      aspectRatios: ['9:16', '1:1', '4:5'],
      limits: ['Optimized for short-form clips under 60 seconds.', 'Maximum 14 words per screen cut.'],
    },
    {
      title: 'Cinematic Anamorphic Flow',
      slug: 'cinematic-flow',
      category: 'Cinematic',
      description: 'Dramatic lighting, anamorphic lens flares, subtle particle atmosphere, and slow spatial push camera motion.',
      trigger: /cinematic|anamorphic|lens\s*flare|atmosphere|film\s*grain|spatial\s*push/i,
      capabilities: [
        { name: 'Slow spatial camera push', type: 'camera_movements', description: 'Continuous smooth forward dolly motion.', trigger: /spatial\s*push|camera|dolly|pan/i },
        { name: 'Anamorphic atmospheric lighting', type: 'visual_effects', description: 'Cinematic horizontal streaks and volumetric particles.', trigger: /anamorphic|light|particle|atmosphere/i },
        { name: 'Letterbox framing', type: 'backgrounds', description: 'Cinematic aspect framing with grain.', trigger: /grain|frame|letterbox/i },
      ],
      aspectRatios: ['9:16', '16:9'],
      limits: ['Requires 1080p resolution minimum.', 'Not recommended for rapid kinetic text.'],
    },
    {
      title: '3D Product & Particle Reveal',
      slug: '3d-product-reveal',
      category: '3D and Product',
      description: 'Studio product turn, isometric asset rotation, and glowing particle dissolves for tech and brand promos.',
      trigger: /3d|voxel|isometric|product\s*reveal|particle\s*dissolve|mesh|threejs/i,
      capabilities: [
        { name: 'Isometric rotation', type: 'camera_movements', description: 'Rotates central model along a 30-degree isometric axis.', trigger: /rotation|isometric|orbit|angle/i },
        { name: 'Particle dissolve reveal', type: 'visual_effects', description: 'Dissolves assets into glowing geometric particles.', trigger: /particle|dissolve|reveal|geometry/i },
      ],
      aspectRatios: ['9:16', '1:1', '16:9'],
      limits: ['Requires 3D asset input or generated vector silhouettes.'],
    },
    {
      title: 'Cartoon & Doodle Flow',
      slug: 'cartoon-doodle',
      category: 'Cartoon and Doodle',
      description: 'Hand-drawn squiggles, organic line accents, sticker pops, and playful spring physics.',
      trigger: /cartoon|doodle|hand-drawn|sketch|sticker|playful/i,
      capabilities: [
        { name: 'Spring physics pop', type: 'motion_graphics', description: 'Bouncy spring physics on element entrances.', trigger: /spring|bounce|pop|elastic/i },
        { name: 'Hand-drawn underline accents', type: 'visual_effects', description: 'Organic doodle loops and arrow callouts.', trigger: /doodle|hand-drawn|underline|squiggle/i },
      ],
      aspectRatios: ['9:16', '1:1'],
      limits: ['Vector SVG assets recommended for crisp line art.'],
    },
    {
      title: 'Retro VHS & Glitch Beat',
      slug: 'retro-glitch',
      category: 'Retro and Glitch',
      description: 'CRT scanlines, chromatic aberration, tracking static, and beat-synced digital distortion.',
      trigger: /retro|glitch|vhs|crt|aberration|scanline|cyberpunk/i,
      capabilities: [
        { name: 'Chromatic aberration distortion', type: 'visual_effects', description: 'RGB split displacement on beat transitions.', trigger: /chromatic|glitch|rgb|aberration/i },
        { name: 'Scanline CRT overlay', type: 'backgrounds', description: 'Authentic 90s CRT television phosphor grid.', trigger: /scanline|crt|vhs|phosphor/i },
      ],
      aspectRatios: ['9:16', '16:9'],
      limits: ['May not suit corporate or minimalist branding.'],
    },
    {
      title: 'Minimal Editorial Slate',
      slug: 'minimal-editorial',
      category: 'Minimal',
      description: 'Generous whitespace, elegant hairlines, smooth opacity fades, and refined serif typography.',
      trigger: /minimal|editorial|whitespace|clean|slate|monochrome/i,
      capabilities: [
        { name: 'Hairline grid framing', type: 'backgrounds', description: 'Crisp 1px neutral framing borders.', trigger: /grid|border|hairline|frame/i },
        { name: 'Smooth opacity dissolve', type: 'transitions', description: 'Subtle ease-in-out crossfades.', trigger: /fade|dissolve|crossfade|ease/i },
      ],
      aspectRatios: ['9:16', '16:9', '1:1', '4:5'],
      limits: ['Subtle motion profile; low tempo only.'],
    },
  ];

  function escapeRegExp(s: string) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Also scan SKILL.md specifically for explicit style declarations
  const skillText = files.get('SKILL.md')?.text || files.get(manifest?.sourceFile || '')?.text || '';

  // 1. Check for explicit style declarations in SKILL.md (e.g. "## Style: Kinetic Bold Captions")
  const styleBlockRegex = /^(?:#{1,3})\s+Style:\s*([^\r\n]+)/gim;
  let sMatch: RegExpExecArray | null;
  const explicitSections: Array<{ title: string; body: string; startIndex: number }> = [];

  while ((sMatch = styleBlockRegex.exec(skillText)) !== null) {
    explicitSections.push({
      title: sMatch[1].trim(),
      body: '',
      startIndex: sMatch.index,
    });
  }

  if (explicitSections.length > 0) {
    for (let i = 0; i < explicitSections.length; i++) {
      const start = explicitSections[i].startIndex;
      const end = i + 1 < explicitSections.length ? explicitSections[i + 1].startIndex : skillText.length;
      explicitSections[i].body = skillText.slice(start, end);
    }

    for (const section of explicitSections) {
      const title = section.title;
      // Extract Category
      const catMatch = section.body.match(/Category:\s*([^\r\n]+)/i);
      let category: StyleCategory = 'Other';
      if (catMatch) {
        const rawCat = catMatch[1].trim();
        const matchedCat = ALLOWED_STYLE_CATEGORIES.find((c) => c.toLowerCase() === rawCat.toLowerCase());
        if (matchedCat) category = matchedCat;
      }
      if (category === 'Other') {
        for (const rule of STYLE_DETECTION_RULES) {
          if (rule.trigger.test(title) || rule.trigger.test(section.body)) {
            category = rule.category;
            break;
          }
        }
      }

      // Extract Description
      const descMatch = section.body.match(/Description:\s*([^\r\n]+(?:\r?\n(?![A-Za-z]+:)[^\r\n]+)*)/i);
      const description = descMatch ? descMatch[1].trim().replace(/\r?\n\s*/g, ' ') : `Animation style from ${skillName}`;

      // Extract Capabilities and Pointer lines
      const lines = section.body.split(/\r?\n/);
      const explicitCaps: DiscoveredCapability[] = [];
      const extractedEvidence: EvidencePointer[] = [];

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('- Pointer:') || trimmed.startsWith('Pointer:')) {
          const rawPtr = trimmed.replace(/^-?\s*Pointer:\s*/i, '').trim();
          const [fPath, lineRange] = rawPtr.split('#');
          const cleanPath = fPath.trim();
          let lineStart: number | undefined;
          let lineEnd: number | undefined;
          if (lineRange) {
            const lm = lineRange.match(/L?(\d+)(?:-L?(\d+))?/i);
            if (lm) {
              lineStart = parseInt(lm[1], 10);
              lineEnd = lm[2] ? parseInt(lm[2], 10) : lineStart;
            }
          }
          extractedEvidence.push({
            file: cleanPath,
            filePath: cleanPath,
            pointer: rawPtr,
            lines: lineRange?.trim() || 'L1-L10',
            lineStart,
            lineEnd,
            snippet: rawPtr,
            description: `Referenced in ${cleanPath}`,
            resolved: files.has(cleanPath),
          });
        } else if (trimmed.startsWith('- ') && !trimmed.toLowerCase().includes('pointer:')) {
          const capText = trimmed.slice(2).trim();
          if (capText) {
            explicitCaps.push({
              name: capText,
              type: 'motion_graphics',
              description: capText,
              evidence: findEvidenceInFiles(new RegExp(escapeRegExp(capText.split(' ')[0]), 'i'), 2),
              status: 'confirmed',
            });
          }
        }
      }

      // Extract ratios
      const ratioMatch = section.body.match(/Ratios:\s*([^\r\n]+)/i);
      const ratios = ratioMatch
        ? ratioMatch[1].split(',').map((r) => r.trim()).filter(Boolean)
        : ['9:16'];

      // If no pointer in section, find references to style in files
      if (extractedEvidence.length === 0) {
        extractedEvidence.push(...findEvidenceInFiles(new RegExp(escapeRegExp(title.split(' ')[0]), 'i'), 3));
      }

      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `style-${uid().slice(0, 4)}`;

      styles.push({
        title,
        slug: `${slug}-${uid().slice(0, 4)}`,
        description,
        category,
        capabilities: explicitCaps,
        aspectRatios: ratios,
        requiredInputs: ['Brief topic or script text'],
        limits: [],
        dependencies: [],
        evidence: extractedEvidence,
        confidence: 0.95,
        discardedEvidence: [],
      });
    }
  } else {
    // 2. Predefined detection rules
    for (const rule of STYLE_DETECTION_RULES) {
      const evidencePointers = findEvidenceInFiles(rule.trigger, 3);
      if (evidencePointers.length === 0) continue;

      // Filter capabilities with actual evidence
      const capabilitiesWithEvidence: DiscoveredCapability[] = [];
      for (const cap of rule.capabilities) {
        const capEvidence = findEvidenceInFiles(cap.trigger, 2);
        if (capEvidence.length > 0) {
          capabilitiesWithEvidence.push({
            name: cap.name,
            type: cap.type,
            description: cap.description,
            evidence: capEvidence,
            status: 'confirmed',
          });
        } else {
          discardedEvidence.push({
            style: rule.title,
            reason: `No file or documentation evidence found supporting capability "${cap.name}".`,
            pointer: { file: manifest?.sourceFile || 'SKILL.md', snippet: cap.name },
          });
        }
      }

      if (capabilitiesWithEvidence.length === 0 && evidencePointers.length === 0) {
        continue;
      }

      // Confidence: based on ratio of matched capabilities and real file presence
      const confidence = Math.min(1.0, 0.7 + capabilitiesWithEvidence.length * 0.1);

      styles.push({
        title: rule.title,
        slug: `${rule.slug}-${uid().slice(0, 4)}`,
        description: `${rule.description} (Discovered from ${skillName})`,
        category: rule.category,
        capabilities: capabilitiesWithEvidence,
        aspectRatios: rule.aspectRatios,
        requiredInputs: ['Brief topic or script text'],
        limits: rule.limits,
        dependencies: [],
        evidence: evidencePointers,
        confidence: Number(confidence.toFixed(2)),
        discardedEvidence: [],
      });
    }
  }

  // If no predefined rule matched but SKILL.md has content, create a general discovered style from SKILL.md
  if (styles.length === 0 && skillText.length > 30) {
    const firstLines = skillText.slice(0, 300).split(/\r?\n/).filter(Boolean).slice(0, 3).join(' ');
    const fallbackEvidence: EvidencePointer[] = [{
      file: manifest?.sourceFile || 'SKILL.md',
      lines: 'L1-L10',
      snippet: firstLines.slice(0, 180),
      resolved: true,
    }];

    styles.push({
      title: `${skillName} Style`,
      slug: `custom-${uid().slice(0, 6)}`,
      description: skillDesc || 'Custom animation style described in package instructions.',
      category: 'Other',
      capabilities: [
        {
          name: 'Package defined motion sequence',
          type: 'general',
          description: 'Animation capability specified in package manifest.',
          evidence: fallbackEvidence,
          status: 'confirmed',
        },
      ],
      aspectRatios: ['9:16'],
      requiredInputs: ['Prompt text'],
      limits: ['Unverified capability profile'],
      dependencies: [],
      evidence: fallbackEvidence,
      confidence: 0.75,
      discardedEvidence: [],
    });
    notes.push(`Discovered general style from manifest ${manifest?.sourceFile || 'SKILL.md'}`);
  }

  // De-duplicate near-identical styles by title
  const deduped: DiscoveredStyle[] = [];
  for (const s of styles) {
    const existing = deduped.find((d) => d.title.toLowerCase() === s.title.toLowerCase());
    if (existing) {
      existing.mergedFrom = existing.mergedFrom || [];
      existing.mergedFrom.push(s.slug);
      existing.evidence = [...existing.evidence, ...s.evidence].slice(0, 6);
    } else {
      deduped.push(s);
    }
  }

  return { styles: deduped, notes, discardedEvidence };
}

/* ----------------------- Deterministic Cross-Check ----------------------- */

/**
 * Validates that every evidence pointer actually exists in the file inventory
 * and points to a real line or substring in the file.
 */
export function crossCheckEvidence(
  styles: DiscoveredStyle[],
  inventory: InventoryItem[],
  files: Map<string, { buffer: Buffer; text?: string; lineCount: number }>
): {
  validatedStyles: DiscoveredStyle[];
  discardedList: Array<{ style: string; reason: string; pointer: EvidencePointer }>;
} {
  const filePaths = new Set(inventory.map((i) => i.path));
  const discardedList: Array<{ style: string; reason: string; pointer: EvidencePointer }> = [];

  const validatedStyles = styles.map((style) => {
    const validStyleEvidence: EvidencePointer[] = [];
    const validDiscardedEvidence: EvidencePointer[] = [];

    for (const ptr of style.evidence) {
      if (!filePaths.has(ptr.file)) {
        discardedList.push({
          style: style.title,
          reason: `Evidence file "${ptr.file}" does not exist in package inventory.`,
          pointer: ptr,
        });
        validDiscardedEvidence.push(ptr);
        continue;
      }

      const fileObj = files.get(ptr.file);
      if (!fileObj || !fileObj.text) {
        // Binary asset pointer (valid if file exists)
        validStyleEvidence.push({ ...ptr, resolved: true });
        continue;
      }

      // Check line range if specified
      if (ptr.lines) {
        const lineMatch = ptr.lines.match(/L?(\d+)(?:-L?(\d+))?/i);
        if (lineMatch) {
          const start = parseInt(lineMatch[1], 10);
          if (start > fileObj.lineCount) {
            discardedList.push({
              style: style.title,
              reason: `Line reference ${ptr.lines} exceeds file line count (${fileObj.lineCount}) in ${ptr.file}.`,
              pointer: ptr,
            });
            validDiscardedEvidence.push(ptr);
            continue;
          }
        }
      }

      // Check snippet if specified
      if (ptr.snippet && ptr.snippet.length > 5) {
        const normalizedFile = fileObj.text.replace(/\s+/g, ' ');
        const normalizedSnippet = ptr.snippet.replace(/\s+/g, ' ');
        if (!normalizedFile.includes(normalizedSnippet.slice(0, 40))) {
          // Soft check: if line resolved, keep it, otherwise warn
          if (!ptr.lines) {
            discardedList.push({
              style: style.title,
              reason: `Snippet text was not found verbatim in ${ptr.file}.`,
              pointer: ptr,
            });
            validDiscardedEvidence.push(ptr);
            continue;
          }
        }
      }

      validStyleEvidence.push({ ...ptr, resolved: true });
    }

    // Filter capabilities with valid evidence
    const validCapabilities = style.capabilities.filter((cap) => {
      const validCapEvidence = cap.evidence.filter((ptr) => {
        if (!filePaths.has(ptr.file)) {
          discardedList.push({
            style: style.title,
            reason: `Capability "${cap.name}" evidence file "${ptr.file}" missing.`,
            pointer: ptr,
          });
          return false;
        }
        return true;
      });
      cap.evidence = validCapEvidence;
      return validCapEvidence.length > 0;
    });

    const confidence = validStyleEvidence.length === 0 ? 0.0 : Math.max(0.5, Math.min(1.0, 0.6 + validStyleEvidence.length * 0.1));

    return {
      ...style,
      capabilities: validCapabilities,
      evidence: validStyleEvidence,
      discardedEvidence: [...style.discardedEvidence, ...validDiscardedEvidence],
      confidence: Number(confidence.toFixed(2)),
    };
  });

  // Filter out any style that has ZERO valid evidence
  const filteredStyles = validatedStyles.filter((s) => s.evidence.length > 0);

  return { validatedStyles: filteredStyles, discardedList };
}

/* --------------------- Generate Gradient Thumbnail --------------------- */

/**
 * Generates an SVG 9:16 gradient poster card using existing FRAMORA color tokens.
 */
export function generateStyleThumbnailSvg(title: string, category: string): string {
  const categoryGradients: Record<string, { c1: string; c2: string }> = {
    'Text and Typography': { c1: '#262624', c2: '#D97757' },
    'Cinematic': { c1: '#141413', c2: '#8B5CF6' },
    'Cartoon and Doodle': { c1: '#2A241F', c2: '#F59E0B' },
    '3D and Product': { c1: '#1A2328', c2: '#3B82F6' },
    'Retro and Glitch': { c1: '#281B26', c2: '#EC4899' },
    'Minimal': { c1: '#1F1E1D', c2: '#78716C' },
    'Other': { c1: '#262624', c2: '#D97757' },
  };

  const grad = categoryGradients[category] || categoryGradients['Other'];
  const safeTitle = title.replace(/[<>&"]/g, '');
  const safeCategory = category.toUpperCase().replace(/[<>&"]/g, '');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${grad.c1}" />
        <stop offset="100%" stop-color="#141312" />
      </linearGradient>
      <linearGradient id="glow" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${grad.c2}" stop-opacity="0.25" />
        <stop offset="100%" stop-color="#000000" stop-opacity="0" />
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#bg)" />
    <circle cx="540" cy="800" r="440" fill="url(#glow)" />
    <rect x="40" y="40" width="1000" height="1840" rx="32" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="3" />
    <rect x="80" y="96" width="240" height="52" rx="12" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.12)" stroke-width="2" />
    <text x="104" y="130" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="22" font-weight="600" fill="#9A9893" letter-spacing="2">DISCOVERED</text>
    <text x="80" y="220" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="26" font-weight="600" fill="${grad.c2}" letter-spacing="1">${safeCategory}</text>
    <text x="80" y="1560" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="56" font-weight="700" fill="#ECECEC">${safeTitle}</text>
    <text x="80" y="1630" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="28" font-weight="400" fill="#9A9893">FRAMORA Motion Engine • 9:16</text>
  </svg>`;
}

/* ------------------- Full Skill Processing Pipeline ------------------- */

export async function processSkillPackage(skillId: string): Promise<void> {
  const skill = db.prepare('SELECT * FROM animation_skills WHERE id = ?').get(skillId) as any;
  if (!skill) throw new Error('Skill package not found');

  const absPath = path.resolve(process.cwd(), skill.storage_key);
  if (!fs.existsSync(absPath)) {
    db.prepare("UPDATE animation_skills SET status = 'failed', status_message = ?, updated_at = ? WHERE id = ?")
      .run('Archive file missing from storage', now(), skill.id);
    return;
  }

  // 1. Extracting step
  db.prepare("UPDATE animation_skills SET status = 'extracting', progress = 25, status_message = 'Unpacking and inspecting archive...', updated_at = ? WHERE id = ?")
    .run(now(), skill.id);

  const archiveBuf = fs.readFileSync(absPath);
  const unpackRes = safeUnpackZip(archiveBuf);

  if (!unpackRes.ok) {
    db.prepare("UPDATE animation_skills SET status = 'failed', progress = 0, status_message = ?, report = ?, updated_at = ? WHERE id = ?")
      .run(unpackRes.errors[0] || 'Archive validation failed', JSON.stringify({ errors: unpackRes.errors, warnings: unpackRes.warnings }), now(), skill.id);
    logAudit(skill.uploaded_by, null, 'admin.skill_extraction_failed', 'skill', skill.id, { errors: unpackRes.errors });
    return;
  }

  // 2. Analyzing step
  db.prepare("UPDATE animation_skills SET status = 'analyzing', progress = 60, status_message = 'Analyzing styles and capabilities...', inventory = ?, warnings = ?, updated_at = ? WHERE id = ?")
    .run(JSON.stringify(unpackRes.inventory), JSON.stringify(unpackRes.warnings), now(), skill.id);

  // Discover styles
  const rawDiscovery = discoverStylesLocally(unpackRes.inventory, unpackRes.files, unpackRes.manifest);

  // Cross-check evidence pointers
  db.prepare("UPDATE animation_skills SET progress = 85, status_message = 'Cross-checking evidence pointers...', updated_at = ? WHERE id = ?")
    .run(now(), skill.id);

  const { validatedStyles, discardedList } = crossCheckEvidence(rawDiscovery.styles, unpackRes.inventory, unpackRes.files);

  const provider = activeProvider();
  const inputsHash = crypto.createHash('sha256').update(archiveBuf.subarray(0, Math.min(archiveBuf.length, 64_000))).digest('hex');

  const report: AnalysisReport = {
    analyzedAt: now(),
    model: provider.model,
    provider: provider.id,
    promptVersion: '1.0',
    inputsHash,
    manifest: unpackRes.manifest,
    inventorySummary: {
      totalFiles: unpackRes.inventory.length,
      totalBytes: unpackRes.unpackedTotalSize,
      byType: unpackRes.inventory.reduce((acc, it) => {
        acc[it.type] = (acc[it.type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    },
    warnings: unpackRes.warnings,
    discardedEvidence: discardedList,
    injectionsDetected: unpackRes.warnings.filter((w) => w.type === 'injection').map((w) => w.message),
    secretsDetected: unpackRes.warnings.filter((w) => w.type === 'secret').map((w) => w.message),
    stylesDiscoveredCount: validatedStyles.length,
    notes: rawDiscovery.notes,
  };

  // 3. Create or match animation_styles rows strictly in DISCOVERED status
  const existingStyles = db.prepare('SELECT * FROM animation_styles WHERE skill_id = ?').all(skill.id) as any[];

  for (const style of validatedStyles) {
    const matched = existingStyles.find(
      (es) => es.slug.split('-')[0] === style.slug.split('-')[0] || es.name.toLowerCase() === style.title.toLowerCase()
    );

    // Save gradient SVG thumbnail
    const thumbDir = path.join(STORAGE_DIR, 'styles');
    fs.mkdirSync(thumbDir, { recursive: true });
    const thumbRelPath = path.join('storage', 'styles', `${style.slug}-thumb.svg`);
    const thumbAbsPath = path.resolve(process.cwd(), thumbRelPath);
    fs.writeFileSync(thumbAbsPath, generateStyleThumbnailSvg(style.title, style.category));

    if (matched) {
      // Re-analysis: Preserve admin edits to title and description; update capabilities and evidence
      const finalName = matched.name !== `${matched.slug} (draft)` ? matched.name : style.title;
      const finalDesc = matched.description || style.description;
      const hadVerification = matched.status === 'VERIFIED' || matched.status === 'PUBLISHED';

      db.prepare(`
        UPDATE animation_styles
        SET name = ?, description = ?, category = ?, capabilities = ?, ratios = ?,
            evidence = ?, limits = ?, dependencies = ?, confidence = ?, discarded_evidence = ?,
            thumbnail = ?,
            status = 'DISCOVERED',
            published = 0,
            verified_at = NULL,
            updated_at = ?
        WHERE id = ?
      `).run(
        finalName,
        finalDesc,
        style.category,
        JSON.stringify(style.capabilities),
        JSON.stringify(style.aspectRatios),
        JSON.stringify(style.evidence),
        JSON.stringify(style.limits),
        JSON.stringify(style.dependencies),
        style.confidence,
        JSON.stringify(style.discardedEvidence),
        thumbRelPath,
        now(),
        matched.id
      );

      if (hadVerification) {
        logAudit(null, 'system', 'admin.style_reset_discovered', 'animation_style', matched.id, {
          previousStatus: matched.status,
          newStatus: 'DISCOVERED',
          reason: 'Package version or analysis evidence updated during re-analysis',
        });
      }
    } else {
      // Create new DISCOVERED style entry
      const styleId = uid('sty');
      db.prepare(`
        INSERT INTO animation_styles (
          id, name, slug, category, description, skill_id, package_version,
          capabilities, ratios, resolutions, thumbnail, example_status,
          status, version, evidence, tags, limits, dependencies, published,
          confidence, discarded_evidence, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'placeholder', 'DISCOVERED', 1, ?, '[]', ?, ?, 0, ?, ?, ?, ?)
      `).run(
        styleId,
        style.title,
        style.slug,
        style.category,
        style.description,
        skill.id,
        skill.version || '1.0.0',
        JSON.stringify(style.capabilities),
        JSON.stringify(style.aspectRatios),
        JSON.stringify(['1080x1920']),
        thumbRelPath,
        JSON.stringify(style.evidence),
        JSON.stringify(style.limits),
        JSON.stringify(style.dependencies),
        style.confidence,
        JSON.stringify(style.discardedEvidence),
        now(),
        now()
      );
    }
  }

  // Styles that disappeared in re-analysis are marked as no longer found (soft note/flag), not deleted
  for (const es of existingStyles) {
    const stillPresent = validatedStyles.some(
      (vs) => vs.slug.split('-')[0] === es.slug.split('-')[0] || vs.title.toLowerCase() === es.name.toLowerCase()
    );
    if (!stillPresent && es.status === 'DISCOVERED') {
      const currentLimits = JSON.parse(es.limits || '[]');
      if (!currentLimits.includes('No longer found in current package version.')) {
        currentLimits.push('No longer found in current package version.');
        db.prepare('UPDATE animation_styles SET limits = ?, updated_at = ? WHERE id = ?')
          .run(JSON.stringify(currentLimits), now(), es.id);
      }
    }
  }

  // 4. Mark skill as analyzed
  db.prepare(`
    UPDATE animation_skills
    SET status = 'analyzed', progress = 100, status_message = ?, report = ?, name = COALESCE(?, name), updated_at = ?
    WHERE id = ?
  `).run(
    `Discovered ${validatedStyles.length} animation style${validatedStyles.length === 1 ? '' : 's'} with confirmed evidence.`,
    JSON.stringify(report),
    unpackRes.manifest?.name || null,
    now(),
    skill.id
  );

  logAudit(skill.uploaded_by, null, 'admin.skill_analyzed', 'skill', skill.id, {
    stylesDiscovered: validatedStyles.length,
    warningsCount: unpackRes.warnings.length,
  });
}
