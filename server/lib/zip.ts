/**
 * Safe static ZIP inspection.
 *
 * Imported packages are NEVER extracted or executed by the web/API process. This module
 * reads only the central directory of the archive, so nothing is written to disk and no
 * embedded code path can run. Anything suspicious is rejected before it reaches storage
 * analysis, and the sandbox (a separate, network-less process) is the only place package
 * code could ever execute.
 */
import crypto from 'node:crypto';
import { inflateRawSync } from 'node:zlib';

export type ZipEntry = {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  isSymlink: boolean;
  isDirectory: boolean;
  suspicious: string[];
};

export type ZipInspection = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  sha256: string;
  size: number;
  entries: ZipEntry[];
  counts: { total: number; files: number; directories: number; suspicious: number };
  extensions: Record<string, number>;
  compressedBytes: number;
  uncompressedBytes: number;
  compressionRatio: number;
};

export type ZipTextDocument = { name: string; text: string };
export type ZipTextReadResult = { documents: ZipTextDocument[]; warnings: string[] };

const TEXT_LIMITS = { maxFiles: 32, maxFileBytes: 256 * 1024, maxTotalBytes: 1024 * 1024, maxCompressedBytes: 2 * 1024 * 1024 };

const LIMITS = {
  maxEntries: 2000,
  maxFileBytes: 60 * 1024 * 1024,
  maxTotalBytes: 400 * 1024 * 1024,
  maxRatio: 120,
  maxNameLength: 255,
};

const ALLOWED_EXT = new Set([
  'md', 'markdown', 'txt', 'json', 'jsonc', 'yml', 'yaml', 'toml', 'csv', 'lock', 'gitignore', 'npmrc',
  'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'sh', 'bash', 'css', 'scss', 'html', 'svg',
  'png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'woff', 'woff2', 'ttf', 'otf', 'eot',
  'map', 'env.example', 'LICENSE',
]);

export function inspectZip(buf: Buffer): ZipInspection {
  const errors: string[] = [];
  const warnings: string[] = [];
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const entries: ZipEntry[] = [];

  // locate end-of-central-directory record
  const eocd = findEndOfCentralDirectory(buf);
  if (eocd === -1) {
    return {
      ok: false, errors: ['Not a readable ZIP archive (no end-of-central-directory record).'], warnings,
      sha256, size: buf.length, entries: [], counts: { total: 0, files: 0, directories: 0, suspicious: 0 },
      extensions: {}, compressedBytes: 0, uncompressedBytes: 0, compressionRatio: 0,
    };
  }

  const totalEntries = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (buf.readUInt16LE(eocd + 4) !== 0 || buf.readUInt16LE(eocd + 6) !== 0
    || buf.readUInt16LE(eocd + 8) !== totalEntries) {
    errors.push('Multi-disk ZIP archives are not supported.');
  }
  if (cdOffset + cdSize > buf.length) errors.push('Central directory points outside the archive (corrupt or crafted file).');
  if (totalEntries > LIMITS.maxEntries) errors.push(`Archive declares ${totalEntries} entries, exceeding the ${LIMITS.maxEntries} entry limit.`);

  let ptr = cdOffset;
  let compressedBytes = 0;
  let uncompressedBytes = 0;
  const seenNames = new Set<string>();

  while (ptr + 46 <= buf.length && buf.readUInt32LE(ptr) === 0x02014b50) {
    const method = buf.readUInt16LE(ptr + 10);
    const compressedSize = buf.readUInt32LE(ptr + 20);
    const uncompressedSize = buf.readUInt32LE(ptr + 24);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const externalAttrs = buf.readUInt32LE(ptr + 38);
    const recordEnd = ptr + 46 + nameLen + extraLen + commentLen;
    if (recordEnd > buf.length || recordEnd > cdOffset + cdSize) {
      errors.push('Central directory entry extends outside the declared directory or archive.');
      break;
    }
    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    ptr = recordEnd;

    const unixMode = (externalAttrs >>> 16) & 0xffff;
    const fileType = unixMode & 0xf000;
    const isSymlink = fileType === 0xa000;
    const isDirectory = name.endsWith('/');
    const suspicious: string[] = [];

    if (seenNames.has(name)) suspicious.push('duplicate archive path');
    seenNames.add(name);

    if (name.includes('..')) suspicious.push('path traversal (..)');
    if (name.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(name)) suspicious.push('absolute path');
    if (name.includes('\\')) suspicious.push('windows path separator');
    if (name.includes('\0')) suspicious.push('null byte in name');
    if (name.length > LIMITS.maxNameLength) suspicious.push('overlong entry name');
    if (isSymlink) suspicious.push('symlink entry (not permitted)');
    if (fileType === 0x2000 || fileType === 0x6000 || fileType === 0x1000) suspicious.push('device/fifo/socket entry');
    if (uncompressedSize > LIMITS.maxFileBytes) suspicious.push(`entry exceeds ${LIMITS.maxFileBytes / 1024 / 1024} MiB`);
    if (compressedSize > 0 && uncompressedSize / compressedSize > LIMITS.maxRatio && uncompressedSize > 1024 * 1024) {
      suspicious.push(`suspicious compression ratio ${(uncompressedSize / compressedSize).toFixed(0)}:1`);
    }
    if (name.toLowerCase().endsWith('.zip') || name.toLowerCase().endsWith('.tar') || name.toLowerCase().endsWith('.gz')) {
      suspicious.push('nested archive');
    }
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    if (!isDirectory && ext && !ALLOWED_EXT.has(ext) && !name.includes('.') === false) {
      if (!ALLOWED_EXT.has(ext)) warnings.push(`unrecognised file type: ${name}`);
    }

    compressedBytes += compressedSize;
    uncompressedBytes += uncompressedSize;
    entries.push({ name, method, compressedSize, uncompressedSize, isSymlink, isDirectory, suspicious });
  }

  if (entries.length !== totalEntries) {
    errors.push(`Archive declares ${totalEntries} entries but ${entries.length} valid central directory entries were read.`);
  }
  if (ptr !== cdOffset + cdSize) {
    errors.push('Central directory size does not match its parsed entries.');
  }

  const ratio = compressedBytes > 0 ? uncompressedBytes / compressedBytes : 0;
  if (ratio > LIMITS.maxRatio) errors.push(`Archive expansion ratio ${ratio.toFixed(0)}:1 exceeds the limit of ${LIMITS.maxRatio}:1 (possible zip bomb).`);
  if (uncompressedBytes > LIMITS.maxTotalBytes) errors.push(`Decompressed size ${(uncompressedBytes / 1024 / 1024).toFixed(0)} MiB exceeds the ${LIMITS.maxTotalBytes / 1024 / 1024} MiB limit.`);
  const bad = entries.filter((e) => e.suspicious.length);
  if (bad.length) errors.push(`${bad.length} entr${bad.length === 1 ? 'y' : 'ies'} failed path/symlink/type validation.`);

  const extensions: Record<string, number> = {};
  for (const e of entries) {
    if (e.isDirectory) continue;
    const ext = (e.name.split('.').pop() ?? 'none').toLowerCase();
    extensions[ext] = (extensions[ext] ?? 0) + 1;
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings: [...new Set(warnings)].slice(0, 40),
    sha256,
    size: buf.length,
    entries: entries.slice(0, 500),
    counts: {
      total: entries.length,
      files: entries.filter((e) => !e.isDirectory).length,
      directories: entries.filter((e) => e.isDirectory).length,
      suspicious: bad.length,
    },
    extensions,
    compressedBytes,
    uncompressedBytes,
    compressionRatio: Number(ratio.toFixed(2)),
  };
}

/** Read bounded Markdown/text entries in memory; never extract paths or execute package code. */
export function readZipTextEntries(buf: Buffer): ZipTextReadResult {
  const documents: ZipTextDocument[] = [];
  const warnings: string[] = [];
  const eocd = findEndOfCentralDirectory(buf);
  if (eocd < 0) return { documents, warnings: ['Text inspection skipped: archive directory is unreadable.'] };

  const directorySize = buf.readUInt32LE(eocd + 12);
  const directoryOffset = buf.readUInt32LE(eocd + 16);
  const directoryEnd = directoryOffset + directorySize;
  if (directoryEnd > eocd || directoryEnd > buf.length) return { documents, warnings: ['Text inspection skipped: archive directory bounds are invalid.'] };

  let ptr = directoryOffset;
  let totalRead = 0;
  const ranges: { start: number; end: number }[] = [];
  while (ptr + 46 <= directoryEnd && buf.readUInt32LE(ptr) === 0x02014b50) {
    const flags = buf.readUInt16LE(ptr + 8);
    const method = buf.readUInt16LE(ptr + 10);
    const compressedSize = buf.readUInt32LE(ptr + 20);
    const uncompressedSize = buf.readUInt32LE(ptr + 24);
    const nameLength = buf.readUInt16LE(ptr + 28);
    const extraLength = buf.readUInt16LE(ptr + 30);
    const commentLength = buf.readUInt16LE(ptr + 32);
    const recordEnd = ptr + 46 + nameLength + extraLength + commentLength;
    if (recordEnd > directoryEnd) {
      warnings.push('Text inspection stopped: a directory entry exceeded its declared bounds.');
      break;
    }
    const name = buf.subarray(ptr + 46, ptr + 46 + nameLength).toString('utf8');
    const localOffset = buf.readUInt32LE(ptr + 42);
    ptr = recordEnd;
    if (!/\.(md|markdown|txt)$/i.test(name)) continue;
    if (documents.length >= TEXT_LIMITS.maxFiles) {
      warnings.push(`Text inspection limited to ${TEXT_LIMITS.maxFiles} documents.`);
      break;
    }
    if (flags & 1) { warnings.push(`Encrypted document skipped: ${name}`); continue; }
    if (method !== 0 && method !== 8) { warnings.push(`Unsupported compression method for document: ${name}`); continue; }
    if (compressedSize > TEXT_LIMITS.maxCompressedBytes || uncompressedSize > TEXT_LIMITS.maxFileBytes
      || totalRead + uncompressedSize > TEXT_LIMITS.maxTotalBytes) {
      warnings.push(`Document exceeded bounded text-inspection limits: ${name}`);
      continue;
    }

    if (localOffset + 30 > directoryOffset || buf.readUInt32LE(localOffset) !== 0x04034b50) {
      warnings.push(`Document has an invalid local header: ${name}`);
      continue;
    }
    const localFlags = buf.readUInt16LE(localOffset + 6);
    const localMethod = buf.readUInt16LE(localOffset + 8);
    const localNameLength = buf.readUInt16LE(localOffset + 26);
    const localExtraLength = buf.readUInt16LE(localOffset + 28);
    const localNameStart = localOffset + 30;
    const dataStart = localNameStart + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    const localName = buf.subarray(localNameStart, localNameStart + localNameLength).toString('utf8');
    if (localName !== name || localMethod !== method || (localFlags & 1) || dataStart > directoryOffset || dataEnd > directoryOffset) {
      warnings.push(`Document local header does not match its directory entry: ${name}`);
      continue;
    }
    if (ranges.some((range) => dataStart < range.end && dataEnd > range.start)) {
      warnings.push(`Overlapping document data skipped: ${name}`);
      continue;
    }

    try {
      const compressed = buf.subarray(dataStart, dataEnd);
      const content = method === 0 ? Buffer.from(compressed) : inflateRawSync(compressed, { maxOutputLength: TEXT_LIMITS.maxFileBytes });
      if (content.length !== uncompressedSize || content.includes(0)) {
        warnings.push(`Document size or text encoding check failed: ${name}`);
        continue;
      }
      ranges.push({ start: dataStart, end: dataEnd });
      totalRead += content.length;
      documents.push({ name, text: content.toString('utf8') });
    } catch {
      warnings.push(`Document decompression failed: ${name}`);
    }
  }
  return { documents, warnings: [...new Set(warnings)].slice(0, 40) };
}

function findEndOfCentralDirectory(buf: Buffer): number {
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66_000); i--) {
    if (buf.readUInt32LE(i) !== 0x06054b50) continue;
    const commentLength = buf.readUInt16LE(i + 20);
    if (i + 22 + commentLength === buf.length) return i;
  }
  return -1;
}

export type CapabilityStatus = 'DOCUMENTED' | 'DETECTED' | 'EXECUTABLE' | 'VERIFIED' | 'UNSUPPORTED' | 'NEEDS_REVIEW';
export type Capability = { name: string; status: CapabilityStatus; evidence: string[]; note: string };

const CAPABILITY_RULES: { name: string; keywords: RegExp; fileHints: RegExp[]; executableHints: RegExp[] }[] = [
  { name: '2D cartoon', keywords: /2d\s*cartoon|flat\s*illustration|cartoon/i, fileHints: [/\.svg$/i, /cartoon/i], executableHints: [/compositions?\//i] },
  { name: 'Stickman', keywords: /stickman|stick figure/i, fileHints: [/stick/i], executableHints: [/compositions?\//i] },
  { name: 'Motion graphics', keywords: /motion graphics|kinetic type/i, fileHints: [/motion/i, /\.tsx$/i], executableHints: [/src\/.*\.tsx$/i] },
  { name: 'Whiteboard', keywords: /whiteboard|hand.?drawn/i, fileHints: [/whiteboard/i], executableHints: [/compositions?\//i] },
  { name: 'Explainer', keywords: /explainer|infographic/i, fileHints: [/explainer/i], executableHints: [/compositions?\//i] },
  { name: 'Slideshow', keywords: /slideshow|slide deck/i, fileHints: [/slide/i], executableHints: [/compositions?\//i] },
  { name: '3D', keywords: /\b3d\b|three\.?js|threejs/i, fileHints: [/\.glb$|\.gltf$|three/i], executableHints: [/compositions?\//i] },
  { name: 'Voxel-style', keywords: /voxel|minecraft.?style|blocky/i, fileHints: [/voxel/i], executableHints: [/compositions?\//i] },
  { name: 'Cinematic composition', keywords: /cinematic|anamorphic|film grain/i, fileHints: [/cinematic/i], executableHints: [/compositions?\//i] },
  { name: 'Audio visualization', keywords: /audio visuali|waveform|spectrum/i, fileHints: [/audio|waveform/i], executableHints: [/compositions?\//i] },
];

export function classifyCapabilities(input: {
  docsText: string;
  fileNames: string[];
  manifest?: Record<string, unknown> | null;
  hasEntryPoint: boolean;
  kind: 'skill' | 'setup';
}): Capability[] {
  const out: Capability[] = [];
  for (const rule of CAPABILITY_RULES) {
    const documented = rule.keywords.test(input.docsText);
    const detectedFiles = input.fileNames.filter((f) => rule.fileHints.some((h) => h.test(f)));
    const executable = input.hasEntryPoint && input.fileNames.some((f) => rule.executableHints.some((h) => h.test(f)));
    if (!documented && !detectedFiles.length) continue;
    const evidence: string[] = [];
    if (documented) evidence.push('Mentioned in package documentation');
    if (detectedFiles.length) evidence.push(`Supporting files: ${detectedFiles.slice(0, 3).join(', ')}`);
    let status: CapabilityStatus;
    if (documented && !detectedFiles.length && !executable) status = 'DOCUMENTED';
    else if (executable) status = 'EXECUTABLE';
    else if (detectedFiles.length) status = 'DETECTED';
    else status = 'NEEDS_REVIEW';
    out.push({
      name: rule.name, status, evidence,
      note:
        status === 'DOCUMENTED' ? 'Documentation only — no implementation files were found. Not renderable yet.'
          : status === 'EXECUTABLE' ? 'A runnable entry point appears to exist. Isolated test required before it can be marked verified.'
            : status === 'DETECTED' ? 'Files supporting this capability were found, but no verified entry point.'
              : 'Evidence is ambiguous. Needs human review.',
    });
  }
  if (!out.length) {
    out.push({
      name: 'Unknown capability', status: 'NEEDS_REVIEW',
      evidence: ['No recognised capability keywords or files were found in the package.'],
      note: 'Review the package manually before creating a style from it.',
    });
  }
  return out;
}
