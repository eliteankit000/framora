import { Router } from 'express';
import { z } from 'zod';
import { db, now, uid, trackUsage } from '../db.ts';
import { requireAuth, requireVerifiedEmail, ownedOr404 } from '../lib/auth.ts';
import { activeProvider, generateDraft, requestCorrection } from '../lib/llm.ts';
import { measureAgainstTarget, scoreScript } from '../lib/text.ts';
import { hasIsolatedStyleVerification } from '../lib/style-verification.ts';
import { scrubSecrets } from '../lib/security/log-scrubber.ts';

export const chatRouter = Router();
chatRouter.use(requireAuth);

function getConversation(projectId: string, userId: string) {
  let row = db.prepare('SELECT * FROM conversations WHERE project_id = ? AND user_id = ?').get(projectId, userId) as any;
  if (!row) {
    const id = uid('cnv');
    const timestamp = now();
    db.prepare('INSERT INTO conversations (id,project_id,user_id,created_at,updated_at) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING')
      .run(id, projectId, userId, timestamp, timestamp);
    row = db.prepare('SELECT * FROM conversations WHERE project_id = ? AND user_id = ?').get(projectId, userId);
  }
  return row;
}

function listMessages(conversationId: string) {
  return (db.prepare('SELECT id,role,content,metadata,created_at FROM conversation_messages WHERE conversation_id = ? ORDER BY created_at,id')
    .all(conversationId) as any[]).map((message) => ({
      ...message,
      metadata: typeof message.metadata === 'string' ? JSON.parse(message.metadata || '{}') : (message.metadata || {}),
    }));
}

chatRouter.get('/projects/:projectId/chat', (req, res) => {
  const project = ownedOr404(db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.projectId) as any, req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const conversation = getConversation(project.id, req.user!.id);
  const preference = db.prepare(
    'SELECT p.style_id FROM conversation_style_preferences p ' +
     'JOIN animation_styles s ON s.id = p.style_id ' +
     'WHERE p.conversation_id = ? AND UPPER(s.status) = \'PUBLISHED\'',
  ).get(conversation.id) as { style_id: string } | undefined;
  const selectedStyleId = preference && hasIsolatedStyleVerification(preference.style_id) ? preference.style_id : null;
  return res.json({ conversation, messages: listMessages(conversation.id), selectedStyleId });
});

chatRouter.patch('/projects/:projectId/chat/style', (req, res) => {
  const project = ownedOr404(db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.projectId) as any, req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const parsed = z.object({ styleId: z.string().min(1).max(100).nullable() }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose an available animation style or clear the selection' });

  const conversation = getConversation(project.id, req.user!.id);
  const { styleId } = parsed.data;
  if (styleId !== null) {
    const style = db.prepare("SELECT id FROM animation_styles WHERE id = ? AND UPPER(status) = 'PUBLISHED'").get(styleId) as { id: string } | undefined;
    if (!style || !hasIsolatedStyleVerification(style.id)) return res.status(404).json({ error: 'Animation style not found' });
    db.prepare(
      'INSERT INTO conversation_style_preferences (conversation_id,style_id,updated_at) VALUES (?,?,?) ' +
       'ON CONFLICT(conversation_id) DO UPDATE SET style_id=excluded.style_id,updated_at=excluded.updated_at',
    ).run(conversation.id, style.id, now());
  } else {
    db.prepare('DELETE FROM conversation_style_preferences WHERE conversation_id = ?').run(conversation.id);
  }
  db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(now(), conversation.id);
  return res.json({ conversationId: conversation.id, selectedStyleId: styleId });
});

chatRouter.post('/projects/:projectId/chat', requireVerifiedEmail, async (req, res) => {
  const project = ownedOr404(db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.projectId) as any, req.user!.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const parsed = z.object({
    prompt: z.string().trim().min(2).max(600),
    targetType: z.enum(['words', 'characters']).default('words'),
    targetCount: z.number().int().min(10).max(20000).optional(),
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a short brief between 2 and 600 characters' });

  const conversation = getConversation(project.id, req.user!.id);
  const prompt = parsed.data.prompt;
  const timestamp = now();
  const userMessageId = uid('msg');
  db.prepare('INSERT INTO conversation_messages (id,conversation_id,role,content,metadata,created_at) VALUES (?,?,\'user\',?,\'{}\',?)')
    .run(userMessageId, conversation.id, prompt, timestamp);
  db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(timestamp, conversation.id);

  const targetType = parsed.data.targetType;
  const targetCount = parsed.data.targetCount ?? (project.format === 'short' ? 120 : 800);
  try {
    const input = {
      topic: prompt.slice(0, 300), niche: project.niche ?? '', language: project.language,
      format: project.format, tone: '', targetType, target: targetCount, cta: '', direction: prompt, facts: '',
    };
    let generated = await generateDraft(input);
    let measurement = measureAgainstTarget(generated.text, targetType, targetCount);
    let rounds = 0;
    while (!measurement.pass && rounds < 3) {
      rounds++;
      generated = await requestCorrection({
        script: generated.text, targetType, target: targetCount, actual: measurement.actual,
        language: project.language, round: rounds,
      });
      measurement = measureAgainstTarget(generated.text, targetType, targetCount);
    }

    const report = scoreScript(generated.text, { language: project.language, format: project.format });
    const scriptId = uid('scr');
    const title = prompt.slice(0, 100);
    db.prepare(
      `INSERT INTO scripts (id,project_id,user_id,title,content,language,format,target_type,target_count,actual_count,count_pass,correction_rounds,score,score_report,version,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)`,
    ).run(scriptId, project.id, req.user!.id, title, generated.text, project.language, project.format, targetType, targetCount,
      measurement.actual, measurement.pass ? 1 : 0, rounds, report.overall, JSON.stringify(report), now(), now());
    const metadata = {
      kind: 'script_draft', scriptId, provider: generated.provider, model: generated.model,
      exact: measurement.pass, actual: measurement.actual, target: measurement.target, targetType,
    };
    const assistantMessageId = uid('msg');
    db.prepare('INSERT INTO conversation_messages (id,conversation_id,role,content,metadata,created_at) VALUES (?,?,\'assistant\',?,?,?)')
      .run(assistantMessageId, conversation.id, generated.text, JSON.stringify(metadata), now());
    db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(now(), conversation.id);
    db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(now(), project.id);
    trackUsage(req.user!.id, 'script_generation', 1, 'generation', 0.002, { provider: generated.provider, source: 'chat' });
    const script = db.prepare('SELECT * FROM scripts WHERE id = ?').get(scriptId);
    return res.status(201).json({
      conversationId: conversation.id,
      messages: listMessages(conversation.id),
      script,
      measurement,
      rounds,
      provider: activeProvider(),
    });
  } catch (err: any) {
    console.error(`[chat-error] requestId=${req.requestId ?? 'unknown'}`, scrubSecrets(err?.message ?? String(err)));
    return res.status(503).json({ error: 'Your brief was saved, but script generation is unavailable right now. Try again shortly.' });
  }
});
