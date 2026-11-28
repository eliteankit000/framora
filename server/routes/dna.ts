import { Router } from 'express';
import { z } from 'zod';
import { db, now, uid, trackUsage } from '../db.ts';
import { requireAuth, requireVerifiedEmail, ownedOr404 } from '../lib/auth.ts';
import { analyzeTranscripts, DNA_LABELS, findingsToMarkdown, type Finding, type TranscriptInput } from '../lib/dna.ts';
import { countText } from '../lib/text.ts';

export const dnaRouter = Router();
dnaRouter.use(requireAuth);

const collOwned = (id: string, userId: string) =>
  ownedOr404(db.prepare('SELECT * FROM dna_collections WHERE id = ?').get(id) as any, userId);

function safeJson<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try { return JSON.parse(val) as T; } catch { return fallback; }
  }
  return val as T;
}

dnaRouter.get('/dna/labels', (_req, res) => res.json({ labels: DNA_LABELS }));

dnaRouter.get('/dna/collections', (req, res) => {
  const rows = db.prepare(
    `SELECT c.*,
      (SELECT COUNT(*) FROM dna_transcripts t WHERE t.collection_id = c.id) AS transcript_count,
      (SELECT COUNT(*) FROM dna_findings f WHERE f.collection_id = c.id) AS finding_count
     FROM dna_collections c WHERE c.user_id = ? ORDER BY c.updated_at DESC LIMIT 100`,
  ).all(req.user!.id);
  return res.json({ collections: rows });
});

dnaRouter.post('/dna/collections', requireVerifiedEmail, (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(1).max(120), description: z.string().max(500).optional().default('') }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Collection name is required' });
  const id = uid('dna');
  db.prepare('INSERT INTO dna_collections (id,user_id,name,description,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .run(id, req.user!.id, parsed.data.name, parsed.data.description, now(), now());
  return res.status(201).json({ collection: db.prepare('SELECT * FROM dna_collections WHERE id = ?').get(id) });
});

dnaRouter.get('/dna/collections/:id', (req, res) => {
  const coll = collOwned(req.params.id, req.user!.id);
  if (!coll) return res.status(404).json({ error: 'Collection not found' });
  const transcripts = (db.prepare('SELECT * FROM dna_transcripts WHERE collection_id = ? ORDER BY created_at').all(coll.id) as any[]).map((t) => {
    const meta = safeJson<Record<string, any>>(t.source_note, {});
    return { ...t, performance: meta.performance ?? 'unknown', sourceNote: meta.note ?? '' };
  });
  const findings = db.prepare('SELECT * FROM dna_findings WHERE collection_id = ? ORDER BY confidence DESC, created_at').all(coll.id);
  return res.json({
    collection: coll, transcripts,
    findings: (findings as any[]).map((f) => ({ ...f, evidence: safeJson(f.evidence, []) })),
    labels: DNA_LABELS,
  });
});

dnaRouter.patch('/dna/collections/:id', requireVerifiedEmail, (req, res) => {
  const coll = collOwned(String(req.params.id), req.user!.id);
  if (!coll) return res.status(404).json({ error: 'Collection not found' });
  const parsed = z.object({ name: z.string().trim().min(1).max(120).optional(), description: z.string().max(500).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid collection fields' });
  if (parsed.data.name) db.prepare('UPDATE dna_collections SET name = ? WHERE id = ?').run(parsed.data.name, coll.id);
  if (parsed.data.description !== undefined) db.prepare('UPDATE dna_collections SET description = ? WHERE id = ?').run(parsed.data.description, coll.id);
  db.prepare('UPDATE dna_collections SET updated_at = ? WHERE id = ?').run(now(), coll.id);
  return res.json({ collection: db.prepare('SELECT * FROM dna_collections WHERE id = ?').get(coll.id) });
});

dnaRouter.delete('/dna/collections/:id', requireVerifiedEmail, (req, res) => {
  const coll = collOwned(String(req.params.id), req.user!.id);
  if (!coll) return res.status(404).json({ error: 'Collection not found' });
  db.prepare('DELETE FROM dna_collections WHERE id = ?').run(coll.id);
  return res.json({ ok: true });
});

dnaRouter.post('/dna/collections/:id/transcripts', requireVerifiedEmail, (req, res) => {
  const coll = collOwned(String(req.params.id), req.user!.id);
  if (!coll) return res.status(404).json({ error: 'Collection not found' });
  const parsed = z.object({
    title: z.string().trim().min(1).max(160),
    content: z.string().trim().min(40, 'Transcript is too short to analyse').max(120000),
    niche: z.string().max(80).optional().default(''),
    sourceNote: z.string().max(300).optional().default(''),
    performance: z.enum(['unknown', 'high', 'average']).optional().default('unknown'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid transcript' });
  const id = uid('trn');
  db.prepare('INSERT INTO dna_transcripts (id,collection_id,user_id,title,niche,source_note,content,word_count,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, coll.id, req.user!.id, parsed.data.title, parsed.data.niche, JSON.stringify({ note: parsed.data.sourceNote ?? '', performance: parsed.data.performance }), parsed.data.content, countText(parsed.data.content).words, now());
  // store performance marker in niche-tagged meta via source_note convention avoided: separate parse
  db.prepare('UPDATE dna_collections SET updated_at = ? WHERE id = ?').run(now(), coll.id);
  const row = db.prepare('SELECT * FROM dna_transcripts WHERE id = ?').get(id) as any;
  return res.status(201).json({ transcript: { ...row, performance: parsed.data.performance } });
});

dnaRouter.delete('/dna/transcripts/:id', requireVerifiedEmail, (req, res) => {
  const t = ownedOr404(db.prepare('SELECT * FROM dna_transcripts WHERE id = ?').get(req.params.id) as any, req.user!.id);
  if (!t) return res.status(404).json({ error: 'Transcript not found' });
  db.prepare('DELETE FROM dna_transcripts WHERE id = ?').run(t.id);
  db.prepare('DELETE FROM dna_findings WHERE collection_id = ? AND user_edited = 0').run(t.collection_id);
  return res.json({ ok: true });
});

/** Cumulative analysis: re-reads every transcript in the collection and rebuilds findings. */
dnaRouter.post('/dna/collections/:id/analyze', requireVerifiedEmail, (req, res) => {
  const coll = collOwned(String(req.params.id), req.user!.id);
  if (!coll) return res.status(404).json({ error: 'Collection not found' });
  const rows = db.prepare('SELECT * FROM dna_transcripts WHERE collection_id = ?').all(coll.id) as any[];
  if (!rows.length) return res.status(400).json({ error: 'Add at least one transcript before analysing' });

  const performanceById = new Map<string, string>();
  for (const r of rows) {
    const meta = JSON.parse(r.source_note?.startsWith('{') ? r.source_note : '{}');
    performanceById.set(r.id, meta?.performance ?? 'unknown');
  }
  const inputs: TranscriptInput[] = rows.map((r) => ({ id: r.id, title: r.title, content: r.content, performance: performanceById.get(r.id) ?? 'unknown' }));
  const findings = analyzeTranscripts(inputs);

  // Preserve findings the user has edited or reviewed; replace the machine-generated rest.
  db.prepare('DELETE FROM dna_findings WHERE collection_id = ? AND user_edited = 0').run(coll.id);
  const insert = db.prepare(
    `INSERT INTO dna_findings (id,collection_id,user_id,label,technique,explanation,evidence,counterexamples,sample_count,confidence,status,user_edited,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,'proposed',0,?,?)`,
  );
  for (const f of findings) {
    const dupe = db.prepare('SELECT id FROM dna_findings WHERE collection_id = ? AND technique = ?').get(coll.id, f.technique) as any;
    if (dupe) continue;
    insert.run(uid('fnd'), coll.id, req.user!.id, f.label, f.technique, f.explanation, JSON.stringify(f.evidence), f.counterexamples, f.sampleCount, f.confidence, now(), now());
  }
  db.prepare('UPDATE dna_collections SET updated_at = ? WHERE id = ?').run(now(), coll.id);
  trackUsage(req.user!.id, 'transcript_analysis', inputs.length, 'transcripts', 0.001 * inputs.length, { collectionId: coll.id });

  const out = db.prepare('SELECT * FROM dna_findings WHERE collection_id = ? ORDER BY confidence DESC').all(coll.id) as any[];
  return res.json({ findings: out.map((f) => ({ ...f, evidence: safeJson(f.evidence, []) })), sampleSize: inputs.length });
});

dnaRouter.patch('/dna/findings/:id', requireVerifiedEmail, (req, res) => {
  const f = ownedOr404(db.prepare('SELECT * FROM dna_findings WHERE id = ?').get(req.params.id) as any, req.user!.id);
  if (!f) return res.status(404).json({ error: 'Finding not found' });
  const parsed = z.object({
    label: z.enum(['CORE_PATTERN', 'HIGH_PERFORMER_ASSOCIATION', 'CONTEXT_DEPENDENT', 'RARE_TECHNIQUE', 'UNVERIFIED_HYPOTHESIS']).optional(),
    explanation: z.string().max(2000).optional(),
    counterexamples: z.string().max(1000).optional(),
    status: z.enum(['proposed', 'accepted', 'rejected']).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid finding update' });
  if (parsed.data.label) db.prepare('UPDATE dna_findings SET label = ? WHERE id = ?').run(parsed.data.label, f.id);
  if (parsed.data.explanation) db.prepare('UPDATE dna_findings SET explanation = ? WHERE id = ?').run(parsed.data.explanation, f.id);
  if (parsed.data.counterexamples) db.prepare('UPDATE dna_findings SET counterexamples = ? WHERE id = ?').run(parsed.data.counterexamples, f.id);
  if (parsed.data.status) db.prepare('UPDATE dna_findings SET status = ? WHERE id = ?').run(parsed.data.status, f.id);
  db.prepare('UPDATE dna_findings SET user_edited = 1, updated_at = ? WHERE id = ?').run(now(), f.id);
  return res.json({ finding: { ...(db.prepare('SELECT * FROM dna_findings WHERE id = ?').get(f.id) as any), evidence: safeJson(f.evidence, []) } });
});

dnaRouter.get('/dna/collections/:id/export', (req, res) => {
  const coll = collOwned(req.params.id, req.user!.id);
  if (!coll) return res.status(404).json({ error: 'Collection not found' });
  const format = req.query.format === 'markdown' ? 'markdown' : 'json';
  const transcripts = db.prepare('SELECT * FROM dna_transcripts WHERE collection_id = ?').all(coll.id) as any[];
  const findings = (db.prepare('SELECT * FROM dna_findings WHERE collection_id = ?').all(coll.id) as any[]).map((f) => ({ ...f, evidence: safeJson(f.evidence, []) })) as Finding[];
  if (format === 'markdown') {
    const md = findingsToMarkdown(coll, findings, transcripts.map((t) => ({ id: t.id, title: t.title, content: t.content, performance: 'unknown' })));
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${coll.name.replace(/[^\w-]/g, '_')}-dna.md"`);
    return res.send(md);
  }
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="${coll.name.replace(/[^\w-]/g, '_')}-dna.json"`);
  return res.send(JSON.stringify({
    collection: { id: coll.id, name: coll.name, description: coll.description, generatedAt: now() },
    disclaimer: 'Evidence-only analysis of a self-selected sample. No causal claims, no virality guarantee. Do not republish source wording.',
    sampleSize: transcripts.length,
    findings: findings.map((f) => ({
      label: f.label, technique: f.technique, explanation: f.explanation, evidence: f.evidence,
      counterexamples: f.counterexamples, sampleCount: f.sampleCount, confidence: f.confidence,
    })),
  }, null, 2));
});
