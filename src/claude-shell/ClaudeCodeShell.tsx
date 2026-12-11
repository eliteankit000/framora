import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import './theme.css';
import {
  ThemeMode,
  Session,
  Message,
  Attachment,
  EditMode,
  ModelOption,
  RightPanelTab,
  FileDiffSummary,
  UserProfile,
  AspectRatio,
  VideoDuration,
  ComposerModeAccessState,
  EditAssetRole,
  fromApiComposerMode,
} from './types';
import {
  INITIAL_USER,
  AVAILABLE_MODELS,
  MOCK_SESSIONS,
  MOCK_MESSAGES,
  MOCK_DIFF_SUMMARY,
} from './mockData';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { MessageList } from './components/MessageList';
import { Composer, type ComposerWorkspaceMode } from './components/Composer';
import { EmptyState } from './components/EmptyState';
import { RightPanel } from './components/RightPanel';
import { SettingsModal } from './components/SettingsModal';
import { CommandPalette } from './components/CommandPalette';
import { Toast, ToastMessage } from './components/Toast';
import { AdminAnimationLibrary } from './components/AdminAnimationLibrary';
import {
  workspaceApi,
  createModeApi,
  editModeApi,
  reverseEngineeringApi,
  ProjectItem,
  ConversationItem,
  MessageItem,
  api,
  User,
} from '../lib/api';

const isMockMode = import.meta.env.VITE_USE_MOCK_DATA === 'true';

function mapProjectToSession(p: ProjectItem, c?: ConversationItem | null): Session {
  const convId = c?.id || p.defaultConversationId || p.id;
  const ratio = (c?.aspect_ratio || p.aspect_ratio || '9:16') as AspectRatio;
  return {
    id: convId,
    projectId: p.id,
    conversationId: convId,
    projectTitle: p.title || p.name || 'Untitled Project',
    title: c && c.title && c.title !== 'Untitled Video' ? c.title : (p.title || p.name || 'Untitled Video'),
    repo: 'Social Video',
    branch: `${ratio} • ${c?.editing_mode ? 'Edit Mode' : 'AI Motion'}`,
    status: p.job_count > 0 ? 'running' : 'idle',
    group: p.timeGroup || 'today',
    updatedAt: c?.updated_at ? new Date(c.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'just now',
    aspectRatio: ratio,
    editingMode: Boolean(c?.editing_mode),
    animationStyle: c?.selected_style_id || undefined,
    isArchived: Boolean(p.is_archived),
    directionMode: (c?.direction_mode as EditMode) || 'ask',
  };
}

// Maps an additional Conversation within an already-known Project to its own Session entry,
// so multiple chats can exist side-by-side under one video project.
function mapConversationToSession(p: ProjectItem, c: ConversationItem): Session {
  return mapProjectToSession(p, c);
}

function mapApiMessage(m: MessageItem): Message {
  const structured = (m.structured_parts || {}) as any;
  const meta = (m.metadata || {}) as any;
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    timestamp: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    attachments: (meta.attachments || []).map((att: any, idx: number) => ({
      id: typeof att === 'string' ? att : (att.id || `att-${idx}`),
      name: typeof att === 'string' ? 'Attachment' : (att.name || 'Attachment'),
      type: typeof att === 'string' ? 'file' : (att.type || 'file'),
      url: typeof att === 'string' ? `/api/storage/download/${att}` : (att.url || `/api/storage/download/${att.id}`),
    })),
    thinking: structured.thinking || meta.thinking,
    toolCalls: structured.toolCalls || meta.toolCalls,
    todoCard: structured.todoCard || meta.todoCard,
    structuredParts: m.structured_parts,
    feedback: m.feedback,
  };
}

export const ClaudeCodeShell: React.FC = () => {
  // Theme state: defaults to dark mode
  const [theme, setTheme] = useState<ThemeMode>('dark');

  // Synchronize theme to documentElement so CSS variables on :root and portaled elements update live,
  // and clean up on unmount so light-only routes (/, /signin, /signup, /app/studios/*) never inherit dark theme.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.remove('claude-theme-dark', 'claude-theme-light');
    document.documentElement.classList.add(theme === 'dark' ? 'claude-theme-dark' : 'claude-theme-light');
    return () => {
      document.documentElement.removeAttribute('data-theme');
      document.documentElement.classList.remove('claude-theme-dark', 'claude-theme-light');
    };
  }, [theme]);

  // Sidebar & Right Panel toggle states (collapse sidebar by default below md 768px so mobile Composer never squeezes)
  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let wasMobile = window.innerWidth < 768;
    const handleResize = () => {
      const nowMobile = window.innerWidth < 768;
      if (nowMobile && !wasMobile) {
        setIsSidebarOpen(false);
      }
      wasMobile = nowMobile;
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(false);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('diff');
  const [activeDiff, setActiveDiff] = useState<FileDiffSummary>(MOCK_DIFF_SUMMARY);
  const [centerView, setCenterView] = useState<'chat' | 'animation-library'>('chat');

  // Video Projects and Active Chat state
  const [sessions, setSessions] = useState<Session[]>(MOCK_SESSIONS);
  const [activeSessionId, setActiveSessionId] = useState<string>(MOCK_SESSIONS[0].id);
  const [messages, setMessages] = useState<Message[]>(MOCK_MESSAGES);
  const [isStreaming, setIsStreaming] = useState(false);

  // Motion engine & direction mode configuration
  const navigate = useNavigate();
  const [selectedModel, setSelectedModel] = useState<ModelOption>(AVAILABLE_MODELS[0]);
  const [editMode, setEditMode] = useState<EditMode>('ask');
  const [composerMode, setComposerMode] = useState<ComposerWorkspaceMode>('create');
  const composerModeRef = useRef<ComposerWorkspaceMode>('create');
  const [createModeAccess, setCreateModeAccess] = useState<ComposerModeAccessState>({ authorized: false });
  const [editModeAccess, setEditModeAccess] = useState<ComposerModeAccessState>({ authorized: false });
  const [reModeAccess, setReModeAccess] = useState<ComposerModeAccessState>({ authorized: false });
  const [composerModesLoading, setComposerModesLoading] = useState<boolean>(!isMockMode);
  const [reActiveJobId, setReActiveJobId] = useState<string | null>(null);
  const [reActiveSetId, setReActiveSetId] = useState<string | null>(null);
  const [reActiveStyleId, setReActiveStyleId] = useState<string | null>(null);
  const createModeAuthorized = createModeAccess.authorized;
  const editModeAuthorized = editModeAccess.authorized;
  const reModeAuthorized = reModeAccess.authorized;

  // Modals & Overlays
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('general');
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // User profile
  const [user, setUser] = useState<UserProfile>(INITIAL_USER);

  const streamingIntervalRef = useRef<any>(null);

  // Push Toast helper with creator tone
  const addToast = useCallback(
    (title: string, description?: string, type: 'success' | 'info' | 'error' = 'success') => {
      const id = `toast-${Date.now()}`;
      setToasts((prev) => [...prev, { id, title, description, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3500);
    },
    []
  );

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) || sessions[0] || {
      id: 'default',
      title: 'New Video Project',
      repo: 'Reel / Promo',
      branch: '9:16 • 30s',
      status: 'idle',
      group: 'today',
      updatedAt: 'just now',
    };

  const loadSession = useCallback(async (session: Session) => {
    const convId = session.conversationId || session.id;
    try {
      const msgRes = await workspaceApi.listMessages(convId);
      if (msgRes.messages) {
        setMessages(msgRes.messages.map(mapApiMessage));
      }
      const convRes = await workspaceApi.getConversation(convId).catch(() => null);
      if (convRes?.conversation) {
        const c = convRes.conversation as any;
        if (c.direction_mode) setEditMode(c.direction_mode as EditMode);
        if (c.last_right_panel_tab) setRightPanelTab(c.last_right_panel_tab as RightPanelTab);
        if (typeof c.right_panel_open === 'number') setIsRightPanelOpen(Boolean(c.right_panel_open));
        const restoredMode: ComposerWorkspaceMode = fromApiComposerMode(c.active_composer_mode);
        composerModeRef.current = restoredMode;
        setComposerMode(restoredMode);
      }
    } catch (err) {
      console.error('Failed to load session messages:', err);
    }
  }, []);

  // Initial data load when running against real backend
  useEffect(() => {
    if (isMockMode) return;

    let isMounted = true;
    setComposerModesLoading(true);
    const initData = async () => {
      try {
        api.get<{ user: User }>('/api/auth/me').then((res) => {
          if (res?.user && isMounted) {
            setUser((prev) => ({
              ...prev,
              name: res.user.displayName || res.user.email.split('@')[0],
              email: res.user.email,
              role: res.user.role,
              plan: (res.user.plan === 'enterprise' ? 'Enterprise' : res.user.plan === 'pro' ? 'Pro' : 'Free') as any,
            }));
          }
        }).catch(() => {});

        Promise.allSettled([
          createModeApi.getCapabilities(),
          editModeApi.getCapabilities(),
          reverseEngineeringApi.getCapabilities(),
        ]).then(([createRes, editRes, reRes]) => {
          if (!isMounted) return;
          const cr = createRes.status === 'fulfilled'
            ? { authorized: Boolean(createRes.value?.authorized), reason: createRes.value?.reason }
            : { authorized: false, reason: 'Internal-only access required' };
          const er = editRes.status === 'fulfilled'
            ? { authorized: Boolean(editRes.value?.authorized), reason: editRes.value?.reason }
            : { authorized: false, reason: 'Internal-only access required' };
          const rr = reRes.status === 'fulfilled'
            ? { authorized: Boolean(reRes.value?.authorized), reason: reRes.value?.reason }
            : { authorized: false, reason: 'Reverse Engineering requires verification' };
          setCreateModeAccess(cr);
          setEditModeAccess(er);
          setReModeAccess(rr);
          if (!cr.authorized && er.authorized) {
            composerModeRef.current = 'edit';
            setComposerMode('edit');
          } else if (!cr.authorized && !er.authorized && rr.authorized) {
            composerModeRef.current = 'reverse_engineering';
            setComposerMode('reverse_engineering');
            setRightPanelTab('reverse-engineering');
            setIsRightPanelOpen(true);
          }
        }).finally(() => {
          if (isMounted) setComposerModesLoading(false);
        });

        const res = await workspaceApi.listProjects();
        if (!isMounted) return;
        if (res.projects && res.projects.length > 0) {
          // Fetch every conversation within each project so multiple chats per
          // project surface as separate sessions instead of only the default one.
          const perProject = await Promise.all(
            res.projects.map(async (p) => {
              if ((p.conversation_count || 0) <= 1) {
                return [mapProjectToSession(p)];
              }
              try {
                const convRes = await workspaceApi.listConversations(p.id);
                const convs = convRes.conversations || [];
                if (convs.length === 0) return [mapProjectToSession(p)];
                return convs.map((c) => mapConversationToSession(p, c));
              } catch {
                return [mapProjectToSession(p)];
              }
            })
          );
          const mapped = perProject.flat();
          setSessions(mapped);
          const first = mapped[0];
          setActiveSessionId(first.id);
          await loadSession(first);
        } else {
          const created = await workspaceApi.createProject({
            title: 'New Video Project',
            aspectRatio: '9:16',
          });
          if (!isMounted) return;
          const newSess = mapProjectToSession(created.project);
          setSessions([newSess]);
          setActiveSessionId(newSess.id);
          setMessages([]);
        }
      } catch (err) {
        console.warn('API unavailable or unauthorized, using mock data:', err);
      }
    };

    initData();
    return () => { isMounted = false; };
  }, [loadSession]);

  // Keyboard shortcuts: Cmd/Ctrl+K, Cmd/Ctrl+B, Esc
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd/Ctrl + K opens Command Palette
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen((prev) => !prev);
      }
      // Cmd/Ctrl + B toggles Sidebar
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setIsSidebarOpen((prev) => !prev);
      }
      // Esc closes open modals or stops generation
      if (e.key === 'Escape') {
        if (isStreaming) {
          handleStopStreaming();
        } else if (isPaletteOpen) {
          setIsPaletteOpen(false);
        } else if (isSettingsOpen) {
          setIsSettingsOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isStreaming, isPaletteOpen, isSettingsOpen]);

  // Toggle Theme handler
  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
    addToast('Theme switched', `Interface set to ${theme === 'dark' ? 'light' : 'dark'} mode`, 'info');
  };

  // New Chat: starts a new conversation inside the currently active project.
  // This must NOT create a new project - it only creates a sibling conversation.
  const handleNewChat = async () => {
    setCenterView('chat');
    const defaultMode: ComposerWorkspaceMode =
      !createModeAuthorized && editModeAuthorized ? 'edit' : 'create';
    composerModeRef.current = defaultMode;
    setComposerMode(defaultMode);

    if (isMockMode) {
      const newId = `sess-${Date.now()}`;
      const newSession: Session = {
        id: newId,
        title: 'New chat',
        repo: 'Reel / Promo',
        branch: '9:16 • 30s',
        status: 'idle',
        group: 'today',
        updatedAt: 'just now',
        aspectRatio: '9:16',
        duration: '30s',
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(newId);
      setMessages([]);
      addToast('New chat started', 'Describe your concept to start generating scenes.');
      return;
    }

    const projectId = activeSession.projectId;
    try {
      if (projectId) {
        // Active project exists: add a new conversation to it instead of a new project.
        const created = await workspaceApi.createConversation(projectId, {
          title: 'New chat',
          aspectRatio: activeSession.aspectRatio || '9:16',
        });
        const projectForMap: ProjectItem = {
          id: projectId,
          name: activeSession.projectTitle || activeSession.title,
          title: activeSession.projectTitle || activeSession.title,
          aspect_ratio: activeSession.aspectRatio || '9:16',
          status: 'idle',
          is_archived: 0,
          timeGroup: 'today',
          job_count: 0,
        } as ProjectItem;
        const newSess = mapConversationToSession(projectForMap, created.conversation);
        setSessions((prev) => [newSess, ...prev]);
        setActiveSessionId(newSess.id);
        setMessages([]);
        addToast('New chat started', 'Describe your concept to start generating scenes.');
      } else {
        // No active project yet (first-run / empty state): create one so the chat has a home.
        const created = await workspaceApi.createProject({
          title: 'New Video Project',
          aspectRatio: '9:16',
        });
        const newSess = mapProjectToSession(created.project);
        setSessions((prev) => [newSess, ...prev]);
        setActiveSessionId(newSess.id);
        setMessages([]);
        addToast('New video project started', 'Describe your concept to start generating scenes.');
      }
    } catch (err: any) {
      addToast('Failed to start chat', err.message || 'Please try again', 'error');
    }
  };

  // New Project: explicitly creates a brand-new video project (its own conversation thread).
  // Kept separate from New Chat so starting a chat never silently creates a project.
  const handleNewProject = async () => {
    setCenterView('chat');
    const defaultMode: ComposerWorkspaceMode =
      !createModeAuthorized && editModeAuthorized ? 'edit' : 'create';
    composerModeRef.current = defaultMode;
    setComposerMode(defaultMode);
    if (isMockMode) {
      const newId = `sess-${Date.now()}`;
      const newSession: Session = {
        id: newId,
        title: 'Untitled Motion Reel',
        repo: 'Reel / Promo',
        branch: '9:16 • 30s',
        status: 'idle',
        group: 'today',
        updatedAt: 'just now',
        aspectRatio: '9:16',
        duration: '30s',
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(newId);
      setMessages([]);
      addToast('New video project started', 'Describe your concept to start generating scenes.');
      return;
    }

    try {
      const created = await workspaceApi.createProject({
        title: 'Untitled Motion Reel',
        aspectRatio: '9:16',
      });
      const newSess = mapProjectToSession(created.project);
      setSessions((prev) => [newSess, ...prev]);
      setActiveSessionId(newSess.id);
      setMessages([]);
      addToast('New video project started', 'Describe your concept to start generating scenes.');
    } catch (err: any) {
      addToast('Failed to start project', err.message || 'Please try again', 'error');
    }
  };

  // Backward-compatible alias: existing callers (keyboard shortcut, command palette "New video")
  // route to New Chat so starting work from the shortcut never creates an orphan project
  // unless there isn't an active project yet.
  const handleNewSession = handleNewChat;

  // Select Video Project
  const handleSelectSession = (id: string) => {
    setCenterView('chat');
    setActiveSessionId(id);
    const target = sessions.find((s) => s.id === id);
    if (!target) return;

    if (isMockMode) {
      if (id === MOCK_SESSIONS[0].id) {
        setMessages(MOCK_MESSAGES);
      } else {
        // Alternate mock conversation
        setMessages([
          {
            id: `msg-${id}-1`,
            role: 'user',
            content: 'Direct an energetic 9:16 podcast clip highlighting key quote with animated audiogram.',
            timestamp: 'Yesterday',
          },
          {
            id: `msg-${id}-2`,
            role: 'assistant',
            content: `### Podcast Highlight Breakdown\n\n1. **Audiogram Waveform**: Centered reactive audio bars synced to vocal frequencies.\n2. **Dynamic Subtitles**: Animated word-by-word captions with terracotta glow.\n3. **Render specs**: 1080x1920 (9:16), 60 fps, -14 LUFS normalized audio.\n\nReady to export or inspect scene cuts.`,
            timestamp: 'Yesterday',
          },
        ]);
      }
    } else {
      loadSession(target);
    }
  };

  const handleRenameSession = async (id: string, newTitle: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, title: newTitle } : s))
    );
    addToast('Project renamed', newTitle);

    if (!isMockMode) {
      const s = sessions.find((x) => x.id === id);
      if (s) {
        if (s.projectId) await workspaceApi.updateProject(s.projectId, { title: newTitle }).catch(() => {});
        if (s.conversationId) await workspaceApi.updateConversation(s.conversationId, { title: newTitle }).catch(() => {});
      }
    }
  };

  const handleArchiveSession = async (id: string) => {
    const s = sessions.find((x) => x.id === id);
    const nextArchived = !s?.isArchived;
    setSessions((prev) =>
      prev.map((x) => (x.id === id ? { ...x, isArchived: nextArchived } : x))
    );
    addToast(nextArchived ? 'Video archived' : 'Video restored');

    if (!isMockMode && s?.projectId) {
      await workspaceApi.archiveProject(s.projectId, nextArchived).catch(() => {});
    }
  };

  const handleDeleteSession = async (id: string) => {
    const s = sessions.find((x) => x.id === id);
    setSessions((prev) => prev.filter((x) => x.id !== id));
    if (activeSessionId === id && sessions.length > 1) {
      const remaining = sessions.filter((x) => x.id !== id);
      setActiveSessionId(remaining[0].id);
      if (!isMockMode) loadSession(remaining[0]);
    }
    addToast('Video deleted', '', 'info');

    if (!isMockMode && s?.projectId) {
      await workspaceApi.deleteProject(s.projectId).catch(() => {});
    }
  };

  // Open Changes / Diff in Right Panel
  const handleOpenDiff = (diff: FileDiffSummary) => {
    setActiveDiff(diff);
    setRightPanelTab('diff');
    setIsRightPanelOpen(true);
    if (!isMockMode && activeSession.conversationId) {
      workspaceApi.updateConversation(activeSession.conversationId, {
        rightPanelOpen: true,
        lastRightPanelTab: 'diff',
      }).catch(() => {});
    }
  };

  // Permission respond
  const handlePermissionRespond = (
    permId: string,
    status: 'allowed' | 'always_allowed' | 'denied'
  ) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.permissionRequest?.id === permId) {
          return {
            ...m,
            permissionRequest: {
              ...m.permissionRequest,
              status,
            },
          };
        }
        return m;
      })
    );
    addToast(
      status === 'denied' ? 'Scene render skipped' : 'Scene approved',
      status === 'always_allowed' ? 'Added to auto-approve policy' : undefined,
      status === 'denied' ? 'error' : 'success'
    );
  };

  // Toggle Storyboard Todo Item
  const handleTodoToggle = (todoId: string) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (!m.todoCard) return m;
        return {
          ...m,
          todoCard: {
            ...m.todoCard,
            items: m.todoCard.items.map((item) => {
              if (item.id === todoId) {
                const nextStatus =
                  item.status === 'completed'
                    ? 'in_progress'
                    : item.status === 'in_progress'
                    ? 'completed'
                    : 'completed';
                return { ...item, status: nextStatus };
              }
              return item;
            }),
          },
        };
      })
    );
  };

  // Stop Streaming
  const handleStopStreaming = () => {
    if (streamingIntervalRef.current) {
      clearInterval(streamingIntervalRef.current);
      streamingIntervalRef.current = null;
    }
    setIsStreaming(false);
    setMessages((prev) =>
      prev.map((m, idx) => (idx === prev.length - 1 ? { ...m, isStreaming: false } : m))
    );
    addToast('Scene directing stopped', undefined, 'info');
  };

  // Toggle Editing Mode (Phase 5)
  const handleToggleEditingMode = (enabled: boolean) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSessionId ? { ...s, editingMode: enabled } : s))
    );

    if (enabled) {
      setIsRightPanelOpen(true);
      setRightPanelTab('live-preview');
      addToast(
        'Editing mode activated',
        'Upload your video to preview cuts, captions, and transitions live',
        'info'
      );
    } else {
      setRightPanelTab('preview');
      addToast('Motion generator mode', 'Switched back to text-to-video prompt workflow', 'info');
    }

    if (!isMockMode && activeSession.conversationId) {
      workspaceApi.updateConversation(activeSession.conversationId, {
        editingMode: enabled,
        rightPanelOpen: enabled,
        lastRightPanelTab: enabled ? 'live-preview' : 'preview',
      }).catch(() => {});
    }
  };

  const handleEditModeChange = (mode: EditMode) => {
    setEditMode(mode);
    if (!isMockMode && activeSession.conversationId) {
      workspaceApi.updateConversation(activeSession.conversationId, {
        directionMode: mode as 'ask' | 'auto',
      }).catch(() => {});
    }
  };

  const handleFeedback = async (messageId: string, feedback: 'up' | 'down' | null) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, feedback } : m))
    );
    if (!isMockMode) {
      await workspaceApi.setMessageFeedback(messageId, feedback).catch(() => {});
    }
  };

  const handleRetry = async () => {
    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
    if (!lastAssistant) return;

    if (isMockMode) {
      const lastUser = [...messages].reverse().find((m) => m.role === 'user');
      if (lastUser) handleSendMessage(lastUser.content, lastUser.attachments || []);
      return;
    }

    setIsStreaming(true);
    try {
      const res = await workspaceApi.retryMessage(lastAssistant.id);
      setIsStreaming(false);
      const updated = mapApiMessage(res.assistantMessage);
      setMessages((prev) => prev.map((m) => (m.id === lastAssistant.id ? updated : m)));
      addToast('Scene regenerated', 'New direction applied');
    } catch (err: any) {
      setIsStreaming(false);
      addToast('Retry failed', err.message || 'Could not retry', 'error');
    }
  };

  // Video Directing Simulation on Message Send
  const handleSendMessage = async (
    text: string,
    attachments: Attachment[],
    format?: {
      aspectRatio: AspectRatio;
      animationStyle?: string;
      visualMode?: string;
      editingMode?: boolean;
      sourceVideo?: Attachment;
      composerMode?: ComposerWorkspaceMode;
      attachmentRoles?: Record<string, EditAssetRole>;
    }
  ) => {
    const isEditFlow = format?.editingMode || false;
    const styleLabel = format?.animationStyle || 'kinetic-typography';

    // Update active session format if provided
    if (format) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId
            ? {
                ...s,
                branch: `${format.aspectRatio} • ${isEditFlow ? 'Edit Mode' : 'AI Motion'}`,
                aspectRatio: format.aspectRatio,
                editingMode: isEditFlow,
                animationStyle: styleLabel,
              }
            : s
        )
      );
    }

    if (!isMockMode) {
      const userMsg: Message = {
        id: `usr-${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        attachments,
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsStreaming(true);

      try {
        const convId = activeSession.conversationId || activeSession.id;
        if (format) {
          workspaceApi.updateConversation(convId, {
            aspectRatio: format.aspectRatio,
            selectedStyleId: format.animationStyle,
            visualMode: format.visualMode,
            directionMode: editMode as 'ask' | 'auto' | 'plan',
            editingMode: isEditFlow,
          }).catch(() => {});
        }

        const requestedComposerMode: ComposerWorkspaceMode =
          format?.composerMode !== undefined ? format.composerMode : composerModeRef.current;
        const activeComposerMode: ComposerWorkspaceMode =
          requestedComposerMode === 'reverse_engineering' && reModeAuthorized
            ? 'reverse_engineering'
            : requestedComposerMode === 'edit' && editModeAuthorized
              ? 'edit'
              : requestedComposerMode === 'create' && createModeAuthorized
                ? 'create'
                : requestedComposerMode;

        const res = await workspaceApi.sendMessage(convId, {
          content: text,
          directionMode: editMode as 'ask' | 'auto' | 'plan',
          attachments: attachments.map((a) => a.id),
          attachmentRoles: format?.attachmentRoles,
          animationStyle: format?.animationStyle,
          visualMode: format?.visualMode,
          aspectRatio: format?.aspectRatio,
          editingMode: isEditFlow,
          sourceVideo: format?.sourceVideo?.id,
          composerMode: activeComposerMode,
        });

        setIsStreaming(false);
        const assistantMsg = mapApiMessage(res.assistantMessage);
        setMessages((prev) => [...prev, assistantMsg]);
        addToast(
          activeComposerMode === 'reverse_engineering'
            ? 'Reverse Engineering orchestrated'
            : activeComposerMode === 'edit'
              ? 'Edit Mode orchestrated'
              : 'Create Mode orchestrated',
          activeComposerMode === 'reverse_engineering'
            ? 'Inspect provenance, Edit AST, or 10s 9:16 preview in the Style Lab'
            : activeComposerMode === 'edit'
              ? 'Review edit workflow results or continue via chat'
              : 'Review production results or continue via chat'
        );
      } catch (err: any) {
        setIsStreaming(false);
        addToast('Direction error', err.message || 'Could not direct scene', 'error');
      }
      return;
    }

    const userMsg: Message = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      attachments,
    };

    const assistantMsgId = `ast-${Date.now()}`;
    const assistantMsg: Message = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isStreaming: true,
      thinking: {
        isExpanded: true,
        content: isEditFlow
          ? `• Analyzing source video: "${format?.sourceVideo?.name || 'earbud-macro-render.mp4'}"\n• Requested edits: "${text.slice(0, 70)}..."\n• Aspect ratio: ${format?.aspectRatio || '9:16'}\n• Computing timeline cuts, kinetic typography track, and audio ducking`
          : `• Directing motion scene flow: "${text.slice(0, 70)}..."\n• Animation style: ${styleLabel}\n• Aspect ratio: ${format?.aspectRatio || '9:16'}\n• Analyzing beat cuts, typography keyframes, and color grading`,
        isShimmering: true,
      },
      toolCalls: isEditFlow
        ? [
            {
              id: `tc-${Date.now()}-1`,
              type: 'edit',
              summary: 'Trimmed silence (00:04.0 - 00:06.5) and removed dead air',
              status: 'done',
              commandOrPath: 'timeline:trim-silence',
              output: 'Cut segment: 00:04.0 -> 00:06.5\nDuration saved: -2.5s',
            },
            {
              id: `tc-${Date.now()}-2`,
              type: 'search',
              summary: 'Generated beat-synced kinetic subtitles with terracotta glow',
              status: 'done',
              commandOrPath: 'captions:generate-kinetic',
              output: 'Word timestamps: 14 aligned words\nStyle: Punchy Hook',
            },
            {
              id: `tc-${Date.now()}-3`,
              type: 'terminal',
              summary: 'Applied dynamic zoom-in 1.25x keyframe at 00:11.5',
              status: 'done',
              commandOrPath: 'fx:spatial-zoom --scale=1.25 --ease=bezier',
              output: 'Keyframe added: 00:11.5 -> 00:14.0',
            },
          ]
        : [
            {
              id: `tc-${Date.now()}-1`,
              type: 'search',
              summary: 'Finding stock footage: matched 4 royalty-free 4K clips',
              status: 'done',
              commandOrPath: 'stock:search?q=motion+cinematic',
              output: 'clip_intro_01.mp4\nclip_action_02.mp4',
            },
            {
              id: `tc-${Date.now()}-2`,
              type: 'edit',
              summary: 'Updated scene: beat-synced cuts at 128 BPM',
              status: 'done',
              commandOrPath: 'timeline:sync-cuts',
              output: 'Scene 1 -> Cut at 00:02.500\nScene 2 -> Cut at 00:08.200',
            },
          ],
      todoCard: {
        title: isEditFlow ? 'Edit Timeline Pipeline (4 Tasks)' : 'Storyboard (4 Scenes)',
        items: isEditFlow
          ? [
              { id: 't1', text: 'Trim awkward pauses & silence', status: 'completed' },
              { id: 't2', text: 'Render kinetic hook subtitles', status: 'completed' },
              { id: 't3', text: 'Add spatial zoom-in at 00:12 punchline', status: 'in_progress' },
              { id: 't4', text: 'Export master & normalize audio to -14 LUFS', status: 'pending' },
            ]
          : [
              { id: 't1', text: 'Scene 1: Hook & Kinetic Headline', status: 'completed' },
              { id: 't2', text: 'Scene 2: Sound design & beat-drop sync', status: 'in_progress' },
              { id: 't3', text: 'Scene 3: B-roll montage & animated captions', status: 'pending' },
              { id: 't4', text: 'Scene 4: Logo reveal outro & call-to-action', status: 'pending' },
            ],
      },
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setIsStreaming(true);

    const fullResponse = isEditFlow
      ? `I've processed your edits on **${format?.sourceVideo?.name || 'earbud-macro-render.mp4'}** in **${format?.aspectRatio || '9:16'}**:

1. **Silence Trim**: Cut out dead air at \`00:04.0 - 00:06.5\` for punchier pacing.
2. **Kinetic Captions**: Added word-by-word highlighted captions synced to the vocal transients.
3. **Spatial Zoom**: Applied a subtle \`1.25x\` camera push at \`00:11.5\` to emphasize the key takeaway.
4. **Audio Mastering**: Normalized loudness to \`-14 LUFS\` with subtle warm limiter.

Watch the **Live Preview** tab to test playback, toggle **Before / After**, or scrub the timeline.`
      : `I've planned the shot sequence and directed the animation using style **${styleLabel}** in **${format?.aspectRatio || '9:16'}**:

1. **Scene 1 (Hook)**: Dynamic camera push-in with kinetic typography emphasis on your key value prop.
2. **Scene 2 (Beat Drop)**: Fast-paced rhythmic cuts synchronized to audio transient peaks.
3. **Scene 3 (Montage)**: Lifestyle b-roll with word-by-word highlighted captions in warm terracotta.
4. **Scene 4 (Outro)**: Ambient 3D particle dissolve and logo reveal.

Preview is ready in the **Video** tab. You can inspect scene cut adjustments in **Changes** or click **Export video** when satisfied.`;

    const words = fullResponse.split(' ');
    let currentWordIdx = 0;

    if (streamingIntervalRef.current) clearInterval(streamingIntervalRef.current);

    streamingIntervalRef.current = setInterval(() => {
      currentWordIdx += 2;
      const partial = words.slice(0, currentWordIdx).join(' ');

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: partial,
                isStreaming: currentWordIdx < words.length,
                thinking: m.thinking ? { ...m.thinking, isShimmering: false } : undefined,
              }
            : m
        )
      );

      if (currentWordIdx >= words.length) {
        clearInterval(streamingIntervalRef.current);
        streamingIntervalRef.current = null;
        setIsStreaming(false);
        addToast(
          isEditFlow ? 'Edits rendered' : 'Render finished',
          isEditFlow ? 'Review changes in Live preview' : 'Preview ready in Video tab'
        );
      }
    }, 60);
  };

  return (
    <div className={`claude-shell-root ${theme === 'dark' ? 'claude-theme-dark' : 'claude-theme-light'}`}>
      {/* Top Level Container: Full Viewport Height, Three Regions */}
      <div className="flex h-full w-full overflow-hidden">
        {/* Region 1: Left Sidebar (width 280px, collapsible to 0) */}
        <Sidebar
          isOpen={isSidebarOpen}
          onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectSession={handleSelectSession}
          onNewSession={handleNewSession}
          onArchiveSession={handleArchiveSession}
          onDeleteSession={handleDeleteSession}
          onRenameSession={handleRenameSession}
          user={user}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onOpenSettings={(tab) => {
            setSettingsTab(tab || 'general');
            setIsSettingsOpen(true);
          }}
          onOpenAnimationLibrary={() => setCenterView('animation-library')}
        />

        {/* Region 2: Center Main Column (flex-1, centered max-width 768px) */}
        <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative">
          {/* Top Bar (48px high) */}
          <TopBar
            session={activeSession}
            isSidebarOpen={isSidebarOpen}
            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
            isRightPanelOpen={isRightPanelOpen}
            onToggleRightPanel={() => {
              const next = !isRightPanelOpen;
              setIsRightPanelOpen(next);
              if (!isMockMode && activeSession.conversationId) {
                workspaceApi.updateConversation(activeSession.conversationId, { rightPanelOpen: next }).catch(() => {});
              }
            }}
            onRenameSession={handleRenameSession}
            onShare={() => {
              navigator.clipboard.writeText(window.location.href);
              addToast('Video link copied to clipboard', 'Share this preview with your team');
            }}
          />

          {centerView === 'animation-library' ? (
            <AdminAnimationLibrary
              user={user}
              onClose={() => setCenterView('chat')}
              onToast={addToast}
            />
          ) : (
            <>
              {/* Conversation Area or Empty State */}
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
                {messages.length === 0 ? (
                  <EmptyState
                    onSelectSuggestion={(prompt) => {
                      handleSendMessage(prompt, []);
                    }}
                  />
                ) : (
                  <MessageList
                    messages={messages}
                    onOpenDiff={handleOpenDiff}
                    onPermissionRespond={handlePermissionRespond}
                    onRetry={handleRetry}
                    onFeedback={handleFeedback}
                    onTodoToggle={handleTodoToggle}
                    onActionCompleted={(title, detail) => {
                      addToast(title, detail);
                    }}
                  />
                )}
              </div>

              {/* Pinned Composer at Bottom */}
              <Composer
                conversationId={activeSession.conversationId || activeSession.id}
                projectId={activeSession.projectId}
                initialStyleId={activeSession.animationStyle}
                initialAspectRatio={activeSession.aspectRatio}
                composerMode={
                  composerMode === 'reverse_engineering' && reModeAuthorized
                    ? 'reverse_engineering'
                    : composerMode === 'edit' && editModeAuthorized
                      ? 'edit'
                      : createModeAuthorized
                        ? 'create'
                        : editModeAuthorized
                          ? 'edit'
                          : reModeAuthorized
                            ? 'reverse_engineering'
                            : composerMode
                }
                createModeAuthorized={createModeAuthorized}
                editModeAuthorized={editModeAuthorized}
                reverseEngineeringModeAuthorized={reModeAuthorized}
                createModeAccess={createModeAccess}
                editModeAccess={editModeAccess}
                reverseEngineeringModeAccess={reModeAccess}
                composerModesLoading={composerModesLoading}
                onChangeComposerMode={(nextMode) => {
                  if (nextMode === 'create' && !createModeAuthorized) return;
                  if (nextMode === 'edit' && !editModeAuthorized) return;
                  if (nextMode === 'reverse_engineering' && !reModeAuthorized) return;
                  composerModeRef.current = nextMode;
                  setComposerMode(nextMode);
                  const convId = activeSession.conversationId || activeSession.id;
                  if (!isMockMode && convId) {
                    editModeApi.switchMode(convId, nextMode).catch(() => {});
                    if (nextMode === 'create') {
                      createModeApi.getContext(activeSession.projectId).catch(() => {});
                    } else if (nextMode === 'edit') {
                      editModeApi.getContext(activeSession.projectId).catch(() => {});
                    }
                  }
                  if (nextMode === 'reverse_engineering') {
                    setRightPanelTab('reverse-engineering');
                    setIsRightPanelOpen(true);
                  }
                  addToast(
                    nextMode === 'reverse_engineering'
                      ? 'Reverse Engineering Mode active'
                      : nextMode === 'edit'
                        ? 'Edit Mode active'
                        : 'Create Mode active',
                    nextMode === 'reverse_engineering'
                      ? 'Conversation preserved — upload reference clips on the left to extract style rules & 10s preview'
                      : nextMode === 'edit'
                        ? 'Conversation preserved — upload footage via + Upload Media and describe edits'
                        : 'Conversation preserved — describe what you want FRAMORA to create'
                  );
                }}
                onOpenCreateStudio={() => {
                  const pid = activeSession.projectId;
                  navigate(pid ? `/app/studios/create?project=${encodeURIComponent(pid)}` : '/app/studios/create');
                }}
                onOpenEditStudio={() => {
                  const pid = activeSession.projectId;
                  navigate(pid ? `/app/studios/edit?project=${encodeURIComponent(pid)}` : '/app/studios/edit');
                }}
                onOpenReLab={() => {
                  setRightPanelTab('reverse-engineering');
                  setIsRightPanelOpen(true);
                }}
                onReJobCreated={(jobId, setId) => {
                  if (jobId) setReActiveJobId(jobId);
                  if (setId) setReActiveSetId(setId);
                  setRightPanelTab('reverse-engineering');
                  setIsRightPanelOpen(true);
                }}
                onSendMessage={handleSendMessage}
                onStopStreaming={handleStopStreaming}
                isStreaming={isStreaming}
                models={AVAILABLE_MODELS}
                selectedModel={selectedModel}
                onSelectModel={setSelectedModel}
                editMode={editMode}
                onChangeEditMode={handleEditModeChange}
                isEditingMode={activeSession.editingMode || false}
                onToggleEditingMode={handleToggleEditingMode}
                placeholder={
                  composerMode === 'reverse_engineering' && reModeAuthorized
                    ? 'Upload reference videos on the left or describe the style/template you want...'
                    : composerMode === 'edit' && editModeAuthorized
                      ? 'Describe what you want FRAMORA to edit...'
                      : 'Write what you want to create (topics, script, voiceover, storyboard, render, export)...'
                }
              />
            </>
          )}
        </div>

        {/* Region 3: Right Panel (width 480px default, resizable dragging left edge) */}
        <RightPanel
          isOpen={isRightPanelOpen}
          onClose={() => {
            setIsRightPanelOpen(false);
            if (!isMockMode && activeSession.conversationId) {
              workspaceApi.updateConversation(activeSession.conversationId, { rightPanelOpen: false }).catch(() => {});
            }
          }}
          activeTab={rightPanelTab}
          onSelectTab={(tab) => {
            setRightPanelTab(tab);
            if (!isMockMode && activeSession.conversationId) {
              workspaceApi.updateConversation(activeSession.conversationId, { lastRightPanelTab: tab }).catch(() => {});
            }
          }}
          activeDiff={activeDiff}
          isProcessing={isStreaming}
          projectId={activeSession.projectId}
          reActiveJobId={reActiveJobId}
          reActiveSetId={reActiveSetId}
          reActiveStyleId={reActiveStyleId}
          userRole={user.role}
          onSelectReStyle={setReActiveStyleId}
          onToast={addToast}
          onCreatePR={() => {
            addToast('Video Exported', '1080x1920 60fps MP4 master saved to outputs/reel-final.mp4');
          }}
        />
      </div>

      {/* Modals & Overlays */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        initialTab={settingsTab}
        theme={theme}
        onThemeChange={setTheme}
        user={user}
      />

      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        sessions={sessions}
        onSelectSession={handleSelectSession}
        onNewSession={handleNewSession}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={(tab) => {
          setSettingsTab(tab || 'general');
          setIsSettingsOpen(true);
        }}
        onOpenDiff={() => {
          setRightPanelTab('diff');
          setIsRightPanelOpen(true);
        }}
        onOpenTerminal={() => {
          setRightPanelTab('terminal');
          setIsRightPanelOpen(true);
        }}
      />

      {/* Toast Notifications */}
      <Toast
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
};

export default ClaudeCodeShell;
