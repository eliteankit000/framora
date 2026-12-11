import { Router } from 'express';
import { z } from 'zod';
import { db, now, uid } from '../db.ts';
import { requireAuth, requireVerifiedEmail, ownedOr404 } from '../lib/auth.ts';
import { isAllowedPublicStyle } from '../lib/style-verification.ts';

export const conversationsRouter = Router();
conversationsRouter.use(requireAuth);

const conversationOwned = (id: string, userId: string) =>
  ownedOr404(db.prepare('SELECT * FROM conversations WHERE id = ?').get(id) as any, userId);

const projectOwned = (id: string, userId: string) =>
  ownedOr404(db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any, userId);

// List conversations for a project
conversationsRouter.get('/projects/:projectId/conversations', (req, res) => {
  const project = projectOwned(req.params.projectId, req.user!.id);
  if (!project || project.deleted_at) return res.status(404).json({ error: 'Project not found' });

  const rows = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM conversation_messages m WHERE m.conversation_id = c.id) AS message_count
    FROM conversations c
    WHERE c.project_id = ? AND c.user_id = ? AND c.deleted_at IS NULL
    ORDER BY c.updated_at DESC, c.id DESC
  `).all(project.id, req.user!.id);

  return res.json({ conversations: rows });
});

// Create a new conversation thread in a project
conversationsRouter.post('/projects/:projectId/conversations', requireVerifiedEmail, (req, res) => {
  const project = projectOwned(String(req.params.projectId), req.user!.id);
  if (!project || project.deleted_at) return res.status(404).json({ error: 'Project not found' });

  const parsed = z.object({
    title: z.string().trim().min(1).max(120).optional().default('New Thread'),
    aspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']).optional(),
    selectedStyleId: z.string().nullable().optional(),
    visualMode: z.string().optional(),
    directionMode: z.enum(['ask', 'auto', 'plan']).optional(),
  }).safeParse(req.body);

  if (!parsed.success) return res.status(400).json({ error: 'Invalid conversation data' });

  const id = uid('cnv');
  const d = parsed.data;

  if (d.selectedStyleId && !isAllowedPublicStyle(d.selectedStyleId)) {
    return res.status(400).json({ error: 'Invalid animation style selected' });
  }

  if (d.visualMode && !['custom', 'user_selected', 'hybrid'].includes(d.visualMode)) {
    return res.status(400).json({ error: 'Invalid visual mode' });
  }

  const timestamp = now();
  const ratio = d.aspectRatio || project.aspect_ratio || '9:16';

  db.prepare(`
    INSERT INTO conversations (
      id, project_id, user_id, title, aspect_ratio, selected_style_id, visual_mode, direction_mode, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    project.id,
    req.user!.id,
    d.title,
    ratio,
    d.selectedStyleId ?? null,
    d.visualMode ?? 'custom',
    d.directionMode ?? 'ask',
    timestamp,
    timestamp
  );

  // Touch project updated_at
  db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(timestamp, project.id);

  const row = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  return res.status(201).json({ conversation: row });
});

// List most recent conversations across all of the user's projects
// (must be registered before the '/conversations/:id' route below)
conversationsRouter.get('/conversations/recent', (req, res) => {
  const limitParam = Number(req.query.limit);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 50) : 20;

  const rows = db.prepare(`
    SELECT c.id, c.project_id, c.title, c.updated_at, c.aspect_ratio,
           COALESCE(p.title, p.name) as project_title
    FROM conversations c
    JOIN projects p ON p.id = c.project_id
    WHERE c.user_id = ? AND c.deleted_at IS NULL AND p.deleted_at IS NULL
    ORDER BY c.updated_at DESC, c.id DESC
    LIMIT ?
  `).all(req.user!.id, limit);

  return res.json({ conversations: rows });
});

// Get a single conversation
conversationsRouter.get('/conversations/:id', (req, res) => {
  const conv = conversationOwned(req.params.id, req.user!.id);
  if (!conv || conv.deleted_at) return res.status(404).json({ error: 'Conversation not found' });

  const messageCount = (db.prepare('SELECT COUNT(*) as c FROM conversation_messages WHERE conversation_id = ?').get(conv.id) as any)?.c ?? 0;
  return res.json({
    conversation: {
      ...conv,
      message_count: messageCount,
    },
  });
});

// Update conversation settings / rename
conversationsRouter.patch('/conversations/:id', requireVerifiedEmail, (req, res) => {
  const conv = conversationOwned(String(req.params.id), req.user!.id);
  if (!conv || conv.deleted_at) return res.status(404).json({ error: 'Conversation not found' });

  const parsed = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    aspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']).optional(),
    selectedStyleId: z.string().nullable().optional(),
    visualMode: z.string().optional(),
    editingMode: z.boolean().optional(),
    directionMode: z.enum(['ask', 'auto', 'plan']).optional(),
    lastRightPanelTab: z.string().optional(),
    rightPanelOpen: z.boolean().optional(),
  }).strict().safeParse(req.body);

  if (!parsed.success) return res.status(400).json({ error: 'Invalid conversation settings' });

  const d = parsed.data;

  if (d.selectedStyleId !== undefined && d.selectedStyleId !== null && !isAllowedPublicStyle(d.selectedStyleId)) {
    return res.status(400).json({ error: 'Invalid animation style selected' });
  }

  if (d.visualMode !== undefined && !['custom', 'user_selected', 'hybrid'].includes(d.visualMode)) {
    return res.status(400).json({ error: 'Invalid visual mode' });
  }

  const timestamp = now();

  if (d.title !== undefined) db.prepare('UPDATE conversations SET title = ? WHERE id = ?').run(d.title, conv.id);
  if (d.aspectRatio !== undefined) db.prepare('UPDATE conversations SET aspect_ratio = ? WHERE id = ?').run(d.aspectRatio, conv.id);
  if (d.selectedStyleId !== undefined) db.prepare('UPDATE conversations SET selected_style_id = ? WHERE id = ?').run(d.selectedStyleId, conv.id);
  if (d.visualMode !== undefined) db.prepare('UPDATE conversations SET visual_mode = ? WHERE id = ?').run(d.visualMode, conv.id);
  if (d.editingMode !== undefined) db.prepare('UPDATE conversations SET editing_mode = ? WHERE id = ?').run(Boolean(d.editingMode), conv.id);
  if (d.directionMode !== undefined) db.prepare('UPDATE conversations SET direction_mode = ? WHERE id = ?').run(d.directionMode, conv.id);
  if (d.lastRightPanelTab !== undefined) db.prepare('UPDATE conversations SET last_right_panel_tab = ? WHERE id = ?').run(d.lastRightPanelTab, conv.id);
  if (d.rightPanelOpen !== undefined) db.prepare('UPDATE conversations SET right_panel_open = ? WHERE id = ?').run(Boolean(d.rightPanelOpen), conv.id);

  db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(timestamp, conv.id);
  db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(timestamp, conv.project_id);

  const updated = db.prepare('SELECT * FROM conversations WHERE id = ?').get(conv.id);
  return res.json({ conversation: updated });
});

// Soft delete conversation
conversationsRouter.delete('/conversations/:id', requireVerifiedEmail, (req, res) => {
  const conv = conversationOwned(String(req.params.id), req.user!.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });

  const timestamp = now();
  db.prepare('UPDATE conversations SET deleted_at = ?, updated_at = ? WHERE id = ?').run(timestamp, timestamp, conv.id);
  return res.json({ ok: true });
});
