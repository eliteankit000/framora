import { Router } from 'express';
import { db, computeTimeGroup } from '../db.ts';
import { requireAuth } from '../lib/auth.ts';

export const searchRouter = Router();
searchRouter.use(requireAuth);

searchRouter.get('/search', (req, res) => {
  const query = (req.query.q as string)?.trim().slice(0, 200);
  if (!query) {
    return res.json({
      projects: [],
      conversations: [],
      messages: [],
      total: 0,
    });
  }

  const userId = req.user!.id;
  const escaped = query.replace(/[\\%_]/g, '\\$&');
  const pattern = `%${escaped}%`;

  // Search non-deleted projects
  const projects = db.prepare(`
    SELECT p.id, COALESCE(p.title, p.name) as title, p.description, p.updated_at, p.aspect_ratio
    FROM projects p
    WHERE p.user_id = ? AND p.deleted_at IS NULL
      AND (p.title LIKE ? ESCAPE '\\' OR p.name LIKE ? ESCAPE '\\' OR p.description LIKE ? ESCAPE '\\')
    ORDER BY p.updated_at DESC
    LIMIT 10
  `).all(userId, pattern, pattern, pattern) as any[];

  // Search non-deleted conversations
  const conversations = db.prepare(`
    SELECT c.id, c.project_id, c.title, c.updated_at, c.aspect_ratio,
           COALESCE(p.title, p.name) as project_title
    FROM conversations c
    JOIN projects p ON p.id = c.project_id
    WHERE c.user_id = ? AND c.deleted_at IS NULL AND p.deleted_at IS NULL
      AND c.title LIKE ? ESCAPE '\\'
    ORDER BY c.updated_at DESC
    LIMIT 10
  `).all(userId, pattern) as any[];

  // Search messages in non-deleted conversations
  const messages = db.prepare(`
    SELECT m.id, m.conversation_id, m.role, m.content, m.created_at,
           c.title as conversation_title, c.project_id,
           COALESCE(p.title, p.name) as project_title
    FROM conversation_messages m
    JOIN conversations c ON c.id = m.conversation_id
    JOIN projects p ON p.id = c.project_id
    WHERE c.user_id = ? AND c.deleted_at IS NULL AND p.deleted_at IS NULL
      AND m.content LIKE ? ESCAPE '\\'
    ORDER BY m.created_at DESC
    LIMIT 20
  `).all(userId, pattern) as any[];

  const formattedProjects = projects.map((p) => ({
    id: p.id,
    type: 'project' as const,
    title: p.title,
    snippet: p.description || '',
    updatedAt: p.updated_at,
    timeGroup: computeTimeGroup(p.updated_at),
  }));

  const formattedConversations = conversations.map((c) => ({
    id: c.id,
    projectId: c.project_id,
    type: 'conversation' as const,
    title: c.title,
    projectTitle: c.project_title,
    updatedAt: c.updated_at,
    timeGroup: computeTimeGroup(c.updated_at),
  }));

  const formattedMessages = messages.map((m) => {
    // Generate snippet around match
    const idx = m.content.toLowerCase().indexOf(query.toLowerCase());
    const start = Math.max(0, idx - 40);
    const end = Math.min(m.content.length, idx + query.length + 40);
    const snippet = (start > 0 ? '...' : '') + m.content.substring(start, end).trim() + (end < m.content.length ? '...' : '');

    return {
      id: m.id,
      conversationId: m.conversation_id,
      projectId: m.project_id,
      type: 'message' as const,
      role: m.role,
      title: m.conversation_title,
      projectTitle: m.project_title,
      snippet,
      createdAt: m.created_at,
    };
  });

  return res.json({
    query,
    projects: formattedProjects,
    conversations: formattedConversations,
    messages: formattedMessages,
    total: formattedProjects.length + formattedConversations.length + formattedMessages.length,
  });
});
