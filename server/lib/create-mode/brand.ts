import dns from 'node:dns/promises';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { now, uid, type TxClient } from '../../db.ts';
import { sha256Canonical, sha256Hex } from '../canonical-hash.ts';
import { buildChildProcessEnv, probeMedia } from '../media.ts';
import { executeBoundedAgentTx } from './agents.ts';

const execFileAsync = promisify(execFile);

export const SUGGESTED_NICHES = [
  'Education & Tutorials',
  'Technology & AI',
  'Business & Entrepreneurship',
  'Finance & Personal Wealth',
  'Health & Science',
  'Gaming & Esports',
  'Documentaries & Storytelling',
  'History & Mystery',
  'True Crime',
  'News & Current Events',
  'Product Reviews & Tech',
  'Lifestyle & Productivity',
  'Ecommerce & D2C Brands',
  'SaaS & Developer Tools',
] as const;

export type EvidenceStatus =
  | 'extracted'
  | 'verified'
  | 'user_provided'
  | 'suggested'
  | 'missing'
  | 'conflicting'
  | 'needs_review';

export interface EvidencedField<T = unknown> {
  value: T;
  sourceRef: string;
  sourceLocation: string;
  extractedAt: string;
  evidenceStatus: EvidenceStatus;
  verifiedByUser: boolean;
  version: number;
}

function isPrivateIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (family === 6) {
    const lower = ip.toLowerCase();
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:192.168.') ||
      lower.startsWith('::ffff:169.254.')
    );
  }
  return true;
}

/**
 * Validates and safely fetches public HTTPS URLs (blocks private networks, metadata IPs, and non-HTTPS schemes).
 */
export async function safeFetchPublicUrl(
  rawUrl: string,
  options?: { timeoutMs?: number; maxBytes?: number; fetchFn?: typeof fetch },
): Promise<{ ok: boolean; url: string; contentType: string; body: string; error?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, url: rawUrl, contentType: '', body: '', error: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, url: rawUrl, contentType: '', body: '', error: 'Only HTTPS public URLs are permitted' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return { ok: false, url: rawUrl, contentType: '', body: '', error: 'Private or internal hostnames are blocked' };
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      return { ok: false, url: rawUrl, contentType: '', body: '', error: 'Private IP addresses are blocked' };
    }
  } else {
    try {
      const addrs = await dns.lookup(host, { all: true });
      if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
        return { ok: false, url: rawUrl, contentType: '', body: '', error: 'Resolved host IP falls in restricted range' };
      }
    } catch {
      return { ok: false, url: rawUrl, contentType: '', body: '', error: 'Unable to resolve hostname' };
    }
  }

  const timeoutMs = options?.timeoutMs ?? 8000;
  const maxBytes = options?.maxBytes ?? 256 * 1024;
  const fetchImpl = options?.fetchFn || fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const res = await fetchImpl(parsed.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: ctrl.signal,
      headers: {
        'user-agent': 'FRAMORA-CreateMode-Fetcher/1.0 (+https://framora.app)',
        accept: 'text/html,application/xhtml+xml,application/xml,text/plain,application/json;q=0.9',
      },
    });
    if (res.status >= 300 && res.status < 400) {
      return { ok: false, url: parsed.toString(), contentType: '', body: '', error: 'HTTP redirects are not auto-followed for SSRF safety' };
    }
    if (!res.ok) {
      return { ok: false, url: parsed.toString(), contentType: '', body: '', error: `Upstream HTTP ${res.status}` };
    }
    const contentType = res.headers.get('content-type') || 'text/plain';
    const buf = Buffer.from(await res.arrayBuffer());
    const bounded = buf.subarray(0, maxBytes).toString('utf8');
    return { ok: true, url: parsed.toString(), contentType, body: bounded };
  } catch (err: any) {
    return {
      ok: false,
      url: parsed.toString(),
      contentType: '',
      body: '',
      error: err?.name === 'AbortError' ? 'Upstream fetch timed out' : String(err?.message || 'Fetch error'),
    };
  } finally {
    clearTimeout(timer);
  }
}

export function extractHtmlSummary(html: string): { title: string; description: string; textExcerpt: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i)
    || html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["'][^>]*>/i);
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    title: (titleMatch?.[1] || '').replace(/\s+/g, ' ').trim().slice(0, 180),
    description: (descMatch?.[1] || '').replace(/\s+/g, ' ').trim().slice(0, 400),
    textExcerpt: stripped.slice(0, 3500),
  };
}

/**
 * Deterministic safe local document/media metadata extraction without shell/eval.
 */
export async function extractLocalAssetMetadata(absPath: string, mime: string, originalName: string): Promise<{
  extractionStatus: 'extracted' | 'unsupported' | 'failed';
  extractedText: string;
  metadata: Record<string, unknown>;
}> {
  if (!fs.existsSync(absPath)) {
    return { extractionStatus: 'failed', extractedText: '', metadata: { error: 'Asset binary missing' } };
  }
  const ext = path.extname(originalName || absPath).toLowerCase();
  const raw = fs.readFileSync(absPath);
  const checksum = sha256Hex(raw);

  if (mime.startsWith('text/') || ['.txt', '.md', '.csv', '.json', '.srt', '.vtt'].includes(ext)) {
    const text = raw.subarray(0, 512 * 1024).toString('utf8').trim();
    return {
      extractionStatus: 'extracted',
      extractedText: text.slice(0, 20000),
      metadata: { kind: 'document', bytes: raw.length, checksum, lines: text.split(/\r?\n/).length },
    };
  }

  if (ext === '.pdf' || mime === 'application/pdf') {
    const ascii = raw.toString('latin1');
    const textMatches = [...ascii.matchAll(/\(([^()\\]{2,200})\)\s*Tj/g)].map((m) => m[1]);
    const extracted = textMatches.join(' ').replace(/\s+/g, ' ').trim();
    return {
      extractionStatus: extracted ? 'extracted' : 'unsupported',
      extractedText: extracted.slice(0, 12000),
      metadata: {
        kind: 'pdf',
        bytes: raw.length,
        checksum,
        note: extracted ? 'Extracted printable PDF text operators' : 'Scanned/compressed PDF streams require OCR or plain-text export',
      },
    };
  }

  if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    const pyCmd = process.platform === 'win32' ? 'python' : 'python3';
    try {
      const script = [
        'import json, sys',
        'from PIL import Image',
        'im = Image.open(sys.argv[1]).convert("RGB")',
        'small = im.resize((16, 16))',
        'colors = sorted(small.getcolors(256) or [], reverse=True)[:4]',
        'hexes = ["#{:02x}{:02x}{:02x}".format(*c[1]) for c in colors]',
        'print(json.dumps({"width": im.width, "height": im.height, "palette": hexes}))',
      ].join('; ');
      const { stdout } = await execFileAsync(pyCmd, ['-c', script, absPath], {
        env: buildChildProcessEnv(process.env),
        timeout: 8000,
      });
      const parsed = JSON.parse(stdout.trim());
      return {
        extractionStatus: 'extracted',
        extractedText: `Image ${originalName}: ${parsed.width}x${parsed.height}, palette ${(parsed.palette || []).join(', ')}`,
        metadata: { kind: 'image', checksum, width: parsed.width, height: parsed.height, palette: parsed.palette || [] },
      };
    } catch {
      return {
        extractionStatus: 'extracted',
        extractedText: `Image asset ${originalName} (${raw.length} bytes)`,
        metadata: { kind: 'image', checksum, bytes: raw.length },
      };
    }
  }

  if (mime.startsWith('audio/') || mime.startsWith('video/') || ['.mp3', '.wav', '.m4a', '.mp4', '.mov', '.webm'].includes(ext)) {
    try {
      const probe = await probeMedia(absPath);
      return {
        extractionStatus: 'extracted',
        extractedText: `Media ${originalName}: duration=${probe.duration}s, hasVideo=${probe.hasVideo}, hasAudio=${probe.hasAudio}, ${probe.width}x${probe.height}`,
        metadata: { kind: mime.startsWith('video/') ? 'video' : 'audio', checksum, ...probe },
      };
    } catch (err: any) {
      return {
        extractionStatus: 'failed',
        extractedText: '',
        metadata: { checksum, error: String(err?.message || 'Media probe failed') },
      };
    }
  }

  return {
    extractionStatus: 'unsupported',
    extractedText: '',
    metadata: { bytes: raw.length, checksum, note: `Format ${ext || mime} metadata stored without full parser` },
  };
}

export async function createBrandProfileTx(
  tx: TxClient,
  params: {
    userId: string;
    name: string;
    industry?: string;
    niche?: string;
    customNiche?: string;
    identity?: Record<string, unknown>;
    audience?: Record<string, unknown>;
    writingIdentity?: Record<string, unknown>;
    visualIdentity?: Record<string, unknown>;
    contentStrategy?: Record<string, unknown>;
    businessInfo?: Record<string, unknown>;
    evidence?: Array<Record<string, unknown>>;
  },
) {
  const timestamp = now();
  const profileId = uid('brp');
  const revId = uid('brev');

  const identity = params.identity ?? { brandName: params.name, industry: params.industry ?? '', niche: params.niche || params.customNiche || '' };
  const audience = params.audience ?? {};
  const writingIdentity = params.writingIdentity ?? {};
  const visualIdentity = params.visualIdentity ?? {};
  const contentStrategy = params.contentStrategy ?? {};
  const businessInfo = params.businessInfo ?? {};
  const evidence = params.evidence ?? [];

  const contentHash = sha256Canonical({
    identity,
    audience,
    writingIdentity,
    visualIdentity,
    contentStrategy,
    businessInfo,
    evidence,
  });

  await tx.run(
    `INSERT INTO cm_brand_profiles (id, user_id, name, industry, niche, custom_niche, is_default, current_revision_id, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, false, ?, 'draft', ?, ?)`,
    [
      profileId,
      params.userId,
      params.name,
      params.industry ?? '',
      params.niche ?? '',
      params.customNiche ?? '',
      revId,
      timestamp,
      timestamp,
    ],
  );

  await tx.run(
    `INSERT INTO cm_brand_profile_revisions
     (id, brand_profile_id, user_id, revision_number, identity_json, audience_json, writing_identity_json, visual_identity_json, content_strategy_json, business_info_json, evidence_json, content_hash, created_by_kind, summary, created_at)
     VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 'user', 'Initial brand profile', ?)`,
    [
      revId,
      profileId,
      params.userId,
      JSON.stringify(identity),
      JSON.stringify(audience),
      JSON.stringify(writingIdentity),
      JSON.stringify(visualIdentity),
      JSON.stringify(contentStrategy),
      JSON.stringify(businessInfo),
      JSON.stringify(evidence),
      contentHash,
      timestamp,
    ],
  );

  return { profileId, revisionId: revId, contentHash };
}

export async function addBrandRevisionTx(
  tx: TxClient,
  params: {
    userId: string;
    brandProfileId: string;
    identity?: Record<string, unknown>;
    audience?: Record<string, unknown>;
    writingIdentity?: Record<string, unknown>;
    visualIdentity?: Record<string, unknown>;
    contentStrategy?: Record<string, unknown>;
    businessInfo?: Record<string, unknown>;
    evidence?: Array<Record<string, unknown>>;
    createdByKind?: 'user' | 'ai_suggestion' | 'restore' | 'extraction';
    summary?: string;
  },
) {
  const profile = await tx.get<any>(`SELECT * FROM cm_brand_profiles WHERE id = ? AND user_id = ?`, [params.brandProfileId, params.userId]);
  if (!profile) throw Object.assign(new Error('Brand profile not found'), { status: 404 });

  const latest = await tx.get<any>(
    `SELECT * FROM cm_brand_profile_revisions WHERE brand_profile_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`,
    [params.brandProfileId, params.userId],
  );

  const nextNum = (latest?.revision_number ?? 0) + 1;
  const revId = uid('brev');
  const parseJson = (v: any, fb: any) => (typeof v === 'string' ? JSON.parse(v || JSON.stringify(fb)) : (v ?? fb));

  const identity = params.identity ?? parseJson(latest?.identity_json, {});
  const audience = params.audience ?? parseJson(latest?.audience_json, {});
  const writingIdentity = params.writingIdentity ?? parseJson(latest?.writing_identity_json, {});
  const visualIdentity = params.visualIdentity ?? parseJson(latest?.visual_identity_json, {});
  const contentStrategy = params.contentStrategy ?? parseJson(latest?.content_strategy_json, {});
  const businessInfo = params.businessInfo ?? parseJson(latest?.business_info_json, {});
  const evidence = params.evidence ?? parseJson(latest?.evidence_json, []);

  const contentHash = sha256Canonical({
    identity,
    audience,
    writingIdentity,
    visualIdentity,
    contentStrategy,
    businessInfo,
    evidence,
  });

  const timestamp = now();
  await tx.run(
    `INSERT INTO cm_brand_profile_revisions
     (id, brand_profile_id, user_id, revision_number, identity_json, audience_json, writing_identity_json, visual_identity_json, content_strategy_json, business_info_json, evidence_json, content_hash, created_by_kind, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      revId,
      params.brandProfileId,
      params.userId,
      nextNum,
      JSON.stringify(identity),
      JSON.stringify(audience),
      JSON.stringify(writingIdentity),
      JSON.stringify(visualIdentity),
      JSON.stringify(contentStrategy),
      JSON.stringify(businessInfo),
      JSON.stringify(evidence),
      contentHash,
      params.createdByKind ?? 'user',
      params.summary ?? `Revision #${nextNum}`,
      timestamp,
    ],
  );

  await tx.run(
    `UPDATE cm_brand_profiles SET current_revision_id = ?, status = 'in_review', updated_at = ? WHERE id = ? AND user_id = ?`,
    [revId, timestamp, params.brandProfileId, params.userId],
  );

  return { revisionId: revId, revisionNumber: nextNum, contentHash };
}

export async function analyzeBrandSourcesAgentTx(
  tx: TxClient,
  params: { userId: string; brandProfileId: string; projectId?: string | null },
) {
  const profile = await tx.get<any>(`SELECT * FROM cm_brand_profiles WHERE id = ? AND user_id = ?`, [params.brandProfileId, params.userId]);
  if (!profile) throw Object.assign(new Error('Brand profile not found'), { status: 404 });

  const sources = await tx.all<any>(
    `SELECT * FROM cm_brand_sources WHERE brand_profile_id = ? AND user_id = ? ORDER BY created_at DESC`,
    [params.brandProfileId, params.userId],
  );

  const runId = uid('orun');
  const agentRes = await executeBoundedAgentTx({
    tx,
    userId: params.userId,
    projectId: params.projectId ?? null,
    orchestratorRunId: runId,
    agentName: 'BrandAnalyst',
    input: { brandProfileId: params.brandProfileId, sourceCount: sources.length },
    executor: async () => {
      const timestamp = now();
      const extractedEvidence: Array<Record<string, unknown>> = [];
      const detectedThemes: string[] = [];

      for (const s of sources) {
        if (s.extracted_text) {
          extractedEvidence.push({
            field: 'contentStrategy.keyThemes',
            value: s.extracted_text.slice(0, 220),
            sourceRef: s.id,
            sourceLocation: s.source_url || s.title,
            extractedAt: timestamp,
            evidenceStatus: 'extracted',
            verifiedByUser: false,
            version: 1,
          });
          detectedThemes.push(s.title);
        }
      }

      // Note: AI suggestions stay explicitly marked 'suggested' & verifiedByUser=false
      const suggestedRevision = await addBrandRevisionTx(tx, {
        userId: params.userId,
        brandProfileId: params.brandProfileId,
        contentStrategy: {
          sourceDerivedThemes: detectedThemes,
          preferredPlatforms: ['YouTube', 'YouTube Shorts', 'Instagram Reels'],
        },
        businessInfo: {
          note: 'Only source-backed verified business claims should be approved; unverified AI suggestions remain marked suggested.',
        },
        evidence: extractedEvidence,
        createdByKind: 'extraction',
        summary: `Analyzed ${sources.length} source item(s) with citation provenance`,
      });

      return {
        output: {
          brandProfileId: params.brandProfileId,
          revisionId: suggestedRevision.revisionId,
          evidenceCount: extractedEvidence.length,
        },
        tokensUsed: 120,
        modelId: 'deterministic-brand-analyst-v1',
      };
    },
  });

  return agentRes.output;
}
