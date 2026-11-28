import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Alert, Badge, Button, ButtonLink, Card, EmptyState, Field, IconButton, Input, Modal, Progress,
  Segmented, Select, Skeleton, TabPanel, Tabs, Textarea, useToast, cx,
} from '../components/ui';
import { ConfirmDialog } from '../components/shared';
import { Icon } from '../components/Icons';
import { AnimationStylePicker } from '../components/AnimationStylePicker';
import { useApi } from '../lib/hooks';
import {
  api, workspaceApi,
  type AspectRatio, type ConversationItem, type DirectionMode, type MessageItem,
} from '../lib/api';
import { bytes, duration, timeAgo } from '../lib/format';

type Project = { id: string; name: string; title?: string; format: 'short' | 'long'; language: string; aspect_ratio?: AspectRatio };
type ProjectAsset = { id: string; project_id: string; kind: 'voiceover' | 'reference_video' | 'reference_image' | 'script' | 'broll' | 'other'; original_name: string; size: number; created_at: string };

const KIND_LABEL: Record<string, string> = {
  voiceover: 'Voiceover',
  reference_video: 'Reference video',
  reference_image: 'Image',
  script: 'Script',
  broll: 'B-roll',
  other: 'Attachment',
};

function assetKind(file: File): ProjectAsset['kind'] | null {
  const type = file.type.toLowerCase();
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(extension ?? '')) return 'reference_image';
  if (type.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(extension ?? '')) return 'reference_video';
  if (type.startsWith('audio/') || ['mp3', 'wav', 'm4a'].includes(extension ?? '')) return 'voiceover';
  if (type.startsWith('text/') || ['txt', 'md'].includes(extension ?? '')) return 'script';
  return null;
}

export default function ChatWorkspace() {
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('project') ?? '';
  const urlConvId = params.get('conversation') ?? '';

  const projects = useApi<{ projects: Project[] }>('/api/projects');
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [convsLoading, setConvsLoading] = useState(false);
  const [activeConvId, setActiveConvId] = useState('');
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [msgsLoading, setMsgsLoading] = useState(false);
  const [msgsError, setMsgsError] = useState<string | null>(null);
  const [latestPlan, setLatestPlan] = useState<any>(null);

  const projectFiles = useApi<{ assets: ProjectAsset[] }>(
    selectedId ? `/api/projects/${selectedId}` : null,
    [selectedId],
  );

  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<'scene' | 'script'>('scene');
  const [busy, setBusy] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [attachedAssetIds, setAttachedAssetIds] = useState<string[]>([]);
  const [targetCount, setTargetCount] = useState(120);
  const [panelTab, setPanelTab] = useState<'plan' | 'files' | 'settings'>('plan');
  const [panelOpen, setPanelOpen] = useState(false);
  const [isLargeViewport, setIsLargeViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true,
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setIsLargeViewport(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameTitle, setRenameTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ConversationItem | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const panelTabsId = useId();
  const { push } = useToast();

  // Select first project automatically if none selected
  useEffect(() => {
    if (!selectedId && projects.data?.projects.length) {
      setParams({ project: projects.data.projects[0].id }, { replace: true });
    }
  }, [selectedId, projects.data, setParams]);

  const project = projects.data?.projects.find((item) => item.id === selectedId);
  useEffect(() => {
    setTargetCount(project?.format === 'long' ? 800 : 120);
  }, [project?.id, project?.format]);

  const loadPlan = useCallback(async (convId: string) => {
    if (!convId) { setLatestPlan(null); return; }
    try {
      const list = await workspaceApi.listPlans(convId);
      const latest = list.plans?.[0];
      if (!latest) {
        setLatestPlan(null);
        return;
      }
      if (latest.scenes) {
        setLatestPlan(latest);
        return;
      }
      const res = await workspaceApi.getLatestPlan(convId);
      setLatestPlan(res.plan ?? null);
    } catch {
      setLatestPlan(null);
    }
  }, []);

  const loadMessages = useCallback(async (convId: string) => {
    if (!convId) { setMessages([]); return; }
    setMsgsLoading(true);
    setMsgsError(null);
    try {
      const res = await workspaceApi.listMessages(convId, { limit: 100 });
      setMessages(res.messages ?? []);
      void loadPlan(convId);
    } catch (err: any) {
      setMsgsError(err?.message ?? 'Could not load messages');
    } finally {
      setMsgsLoading(false);
    }
  }, [loadPlan]);

  // Load conversations for selected project
  const loadConversations = useCallback(async (projId: string, preferredConvId?: string) => {
    if (!projId) return;
    setConvsLoading(true);
    try {
      let list = (await workspaceApi.listConversations(projId)).conversations ?? [];
      if (list.length === 0) {
        const created = await workspaceApi.createConversation(projId, {
          title: project?.name ?? 'Main conversation',
          aspectRatio: project?.aspect_ratio ?? '9:16',
        });
        list = [created.conversation];
      }
      setConversations(list);
      const chosen =
        (preferredConvId && list.find((c) => c.id === preferredConvId)) ||
        list[0];
      setActiveConvId(chosen.id);
      setPanelOpen(Boolean(chosen.right_panel_open));
      if (chosen.last_right_panel_tab === 'files' || chosen.last_right_panel_tab === 'settings') {
        setPanelTab(chosen.last_right_panel_tab);
      } else {
        setPanelTab('plan');
      }
      await loadMessages(chosen.id);
    } catch (err: any) {
      setMsgsError(err?.message ?? 'Could not open project conversation');
    } finally {
      setConvsLoading(false);
    }
  }, [loadMessages, project?.aspect_ratio, project?.name]);

  useEffect(() => {
    if (!selectedId) return;
    setAttachedAssetIds([]);
    void loadConversations(selectedId, urlConvId || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    if (!urlConvId || !selectedId) return;
    if (urlConvId !== activeConvId && conversations.some((c) => c.id === urlConvId)) {
      const found = conversations.find((c) => c.id === urlConvId)!;
      setActiveConvId(found.id);
      setPanelOpen(Boolean(found.right_panel_open));
      void loadMessages(found.id);
    }
  }, [urlConvId, selectedId, activeConvId, conversations, loadMessages]);

  const activeConversation = conversations.find((c) => c.id === activeConvId) ?? null;
  const selectedStyleId = activeConversation?.selected_style_id ?? '';
  const aspectRatio: AspectRatio = (activeConversation?.aspect_ratio ?? project?.aspect_ratio ?? '9:16') as AspectRatio;
  const directionMode: DirectionMode = (activeConversation?.direction_mode ?? 'ask') as DirectionMode;
  const visualMode = activeConversation?.visual_mode ?? 'custom';
  const editingMode = Boolean(activeConversation?.editing_mode);

  const patchActiveConversation = async (patch: Parameters<typeof workspaceApi.updateConversation>[1]) => {
    if (!activeConvId) return;
    const res = await workspaceApi.updateConversation(activeConvId, patch);
    setConversations((prev) => prev.map((c) => (c.id === activeConvId ? { ...c, ...res.conversation } : c)));
  };

  const selectStyle = async (styleId: string) => {
    const projectId = selectedId;
    if (activeConvId) {
      await patchActiveConversation({ selectedStyleId: styleId || null });
    }
    await api.patch(`/api/projects/${projectId}/chat/style`, { styleId: styleId || null }).catch(() => {});
  };

  const createNewConversation = async () => {
    if (!selectedId) return;
    try {
      const res = await workspaceApi.createConversation(selectedId, {
        title: `Thread ${conversations.length + 1}`,
        aspectRatio,
        selectedStyleId: selectedStyleId || null,
      });
      setConversations((prev) => [res.conversation, ...prev]);
      setActiveConvId(res.conversation.id);
      setParams({ project: selectedId, conversation: res.conversation.id }, { replace: true });
      setMessages([]);
      setLatestPlan(null);
    } catch (err: any) {
      push({ title: 'Could not create conversation', description: err.message, tone: 'error' });
    }
  };

  const handleRenameConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || !renameTitle.trim()) return;
    try {
      await patchActiveConversation({ title: renameTitle.trim() });
      setRenameOpen(false);
      push({ title: 'Conversation renamed', tone: 'success' });
    } catch (err: any) {
      push({ title: 'Could not rename', description: err.message, tone: 'error' });
    }
  };

  const handleDeleteConversation = async (conv: ConversationItem) => {
    try {
      await workspaceApi.deleteConversation(conv.id);
      push({ title: 'Conversation deleted', tone: 'success' });
      await loadConversations(selectedId);
    } catch (err: any) {
      push({ title: 'Could not delete conversation', description: err.message, tone: 'error' });
    }
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages.length, busy]);

  useEffect(() => {
    const textarea = promptRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    const height = Math.min(textarea.scrollHeight, 176);
    textarea.style.height = `${height}px`;
    textarea.style.overflowY = textarea.scrollHeight > 176 ? 'auto' : 'hidden';
  }, [prompt]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedId || !prompt.trim() || busy) return;
    const text = prompt.trim();
    setBusy(true);
    try {
      if (mode === 'script') {
        const result = await api.post<any>(`/api/projects/${selectedId}/chat`, {
          prompt: text, targetType: 'words', targetCount,
        });
        setPrompt('');
        if (result.conversationId) {
          setActiveConvId(result.conversationId);
          setParams({ project: selectedId, conversation: result.conversationId }, { replace: true });
        }
        setMessages(result.messages ?? []);
        push({ title: 'Script draft generated', description: `${result.measurement?.actual ?? 0} / ${result.measurement?.target ?? targetCount} words`, tone: result.measurement?.pass ? 'success' : 'info' });
      } else {
        if (!activeConvId) return;
        const result = await workspaceApi.sendMessage(activeConvId, {
          content: text,
          attachments: attachedAssetIds.length ? attachedAssetIds : undefined,
          directionMode,
          animationStyle: selectedStyleId || undefined,
          visualMode,
          aspectRatio,
          editingMode,
        });
        setPrompt('');
        setAttachedAssetIds([]);
        setMessages((prev) => [...prev, result.userMessage, result.assistantMessage]);
        void loadPlan(activeConvId);
      }
    } catch (err: any) {
      push({
        title: mode === 'script' ? 'Could not create a script draft' : 'Could not generate direction response',
        description: err.message,
        tone: 'error',
      });
      if (activeConvId) void loadMessages(activeConvId);
    } finally {
      setBusy(false);
    }
  };

  const toggleFeedback = async (message: MessageItem, value: 'up' | 'down') => {
    const next = message.feedback === value ? null : value;
    try {
      const res = await workspaceApi.setMessageFeedback(message.id, next);
      setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, feedback: res.message.feedback } : m)));
    } catch (err: any) {
      push({ title: 'Feedback failed', description: err.message, tone: 'error' });
    }
  };

  const handleRetryMessage = async (messageId: string) => {
    setRetryingId(messageId);
    try {
      const res = await workspaceApi.retryMessage(messageId);
      setMessages((prev) => [...prev, res.assistantMessage]);
      if (activeConvId) void loadPlan(activeConvId);
    } catch (err: any) {
      push({ title: 'Retry failed', description: err.message, tone: 'error' });
    } finally {
      setRetryingId(null);
    }
  };

  const uploadProjectFile = async (file?: File) => {
    if (!file || !selectedId || uploading) return;
    const kind = assetKind(file);
    if (!kind) {
      push({ title: 'Unsupported file type', description: 'Choose an image, reference video, MP3/WAV audio, or .txt/.md script.', tone: 'error' });
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    try {
      const res = await workspaceApi.uploadAsset(file, {
        projectId: selectedId,
        conversationId: activeConvId || undefined,
        kind,
      }, setUploadProgress);
      setAttachedAssetIds((prev) => [...prev, res.asset.id]);
      await Promise.all([projectFiles.reload(true), projects.reload(true)]);
      push({
        title: 'File attached to workspace',
        description: mode === 'script'
          ? `${file.name} saved to project files. Switch to Scene plan mode to include attachments in conversation direction.`
          : `${file.name} validated and attached to your next message.`,
        tone: 'success',
      });
    } catch (err: any) {
      push({ title: 'Upload failed', description: err.message, tone: 'error' });
    } finally {
      setUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const allAssets = useMemo(
    () => (projectFiles.data?.assets ?? []).filter((asset) => asset.project_id === selectedId),
    [projectFiles.data?.assets, selectedId],
  );
  const attachedAssets = allAssets.filter((a) => attachedAssetIds.includes(a.id));

  if (projects.loading) return <Skeleton className="h-[70vh]" />;
  if (!projects.data?.projects.length) {
    return (
      <Card className="mx-auto mt-12 max-w-2xl">
        <EmptyState
          icon={<Icon.sparkles size={20} />}
          title="Start with a project"
          description="A project keeps the script, files, templates and production history together. Create one, then describe the video you want to make."
          action={<ButtonLink to="/app/studios/projects" variant="primary" icon={<Icon.plus size={14} />}>Create a project</ButtonLink>}
        />
      </Card>
    );
  }

  return (
    <div className="mx-auto flex h-full min-h-0 w-full gap-4">
      <section className="mx-auto flex h-full min-h-0 min-w-0 flex-1 max-w-[860px] flex-col" aria-label="Project conversation">
        {/* Thread & workflow toolbar */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <label htmlFor="chat-thread-select" className="sr-only">Conversation thread</label>
            <Select
              id="chat-thread-select"
              value={activeConvId}
              onChange={(e) => {
                const nextId = e.target.value;
                setActiveConvId(nextId);
                setParams({ project: selectedId, conversation: nextId }, { replace: true });
                void loadMessages(nextId);
              }}
              className="h-8 min-w-[160px] max-w-[240px] text-[12px]"
            >
              {conversations.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </Select>
            <IconButton label="New conversation thread" onClick={() => void createNewConversation()}>
              <Icon.plus size={14} />
            </IconButton>
            {activeConversation && (
              <>
                <IconButton
                  label="Rename conversation"
                  onClick={() => { setRenameTitle(activeConversation.title); setRenameOpen(true); }}
                >
                  <Icon.edit size={13} />
                </IconButton>
                {conversations.length > 1 && (
                  <IconButton
                    label="Delete conversation"
                    className="hover:text-danger-ink"
                    onClick={() => setDeleteTarget(activeConversation)}
                  >
                    <Icon.trash size={13} />
                  </IconButton>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Segmented
              label="Creative workflow mode"
              size="sm"
              value={mode}
              onChange={setMode}
              options={[
                { id: 'scene', label: 'Scene plan' },
                { id: 'script', label: 'Script draft' },
              ]}
            />
            <Button
              size="sm"
              variant={panelOpen ? 'accent-ghost' : 'secondary'}
              icon={<Icon.panelRight size={14} />}
              aria-expanded={panelOpen}
              aria-label="Toggle workspace panel"
              onClick={() => {
                const next = !panelOpen;
                setPanelOpen(next);
                void patchActiveConversation({ rightPanelOpen: next }).catch(() => {});
              }}
            >
              <span className="hidden sm:inline">Panel</span>
            </Button>
          </div>
        </div>

        {/* Message stream */}
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-1 pb-4 scroll-thin" aria-live="polite" aria-busy={convsLoading || msgsLoading || busy}>
          {convsLoading || msgsLoading ? (
            <div className="space-y-5 pt-4"><Skeleton className="ml-auto h-16 max-w-[76%] rounded-2xl" /><Skeleton className="h-36 max-w-[88%] rounded-xl" /></div>
          ) : msgsError ? (
            <Card role="alert" className="border-danger/30 bg-dangersoft p-4 text-sm text-danger-ink">{msgsError}</Card>
          ) : !messages.length ? (
            <div className="flex min-h-full flex-col justify-center pb-5">
              <div className="mx-auto w-full max-w-[560px] px-2 text-center">
                <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-accent/15 bg-accentsoft text-accent"><Icon.sparkles size={18} /></span>
                <h2 className="mt-4 text-[22px] font-semibold tracking-tight">What are we making today?</h2>
                <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-6 text-muted">
                  Describe the idea, who it is for, and what viewers should remember. Use Scene plan for storyboard timing or Script draft for measured word-count scripts.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2 text-[11.5px] text-muted">
                  {[
                    ['A short explainer', 'Write a short 9:16 explainer storyboard for a curious general audience.'],
                    ['A product story', 'Plan a concise product story that explains the problem and the change.'],
                    ['A clear opening hook', 'Create a video opening with a clear, specific hook and pacing breakdown.'],
                  ].map(([label, value]) => (
                    <button key={label} type="button" onClick={() => setPrompt(value)} className="rounded-full border border-line bg-surface px-3 py-1.5 transition-colors hover:border-accent/30 hover:bg-accentsoft hover:text-accent">{label}</button>
                  ))}
                </div>
              </div>
            </div>
          ) : messages.map((message) => {
            const assistant = message.role === 'assistant';
            const parts = message.structured_parts ?? null;
            const meta = message.metadata ?? {};
            return (
              <article key={message.id} className={assistant ? 'flex justify-start gap-3' : 'flex justify-end'}>
                {assistant && (
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-accent/15 bg-accentsoft text-accent" aria-label="FRAMORA">
                    <Icon.sparkles size={14} />
                  </span>
                )}
                <div className={cx(assistant ? 'w-full max-w-[94%] pb-1 sm:max-w-[90%]' : 'max-w-[86%] rounded-2xl bg-subtle px-4 py-3 text-ink sm:max-w-[78%]')}>
                  <div className={cx('mb-1.5 flex flex-wrap items-center gap-2 text-[10.5px] text-muted', !assistant && 'justify-end')}>
                    <span className="font-medium text-ink">{assistant ? 'FRAMORA' : 'You'}</span>
                    <span aria-hidden="true">·</span>
                    <time>{timeAgo(message.created_at)}</time>
                    {assistant && meta.provider && <Badge>{meta.provider}</Badge>}
                    {assistant && meta.mode === 'ai_planner_failed' && <Badge tone="danger">Unavailable</Badge>}
                  </div>

                  <p className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.7]">{message.content}</p>

                  {/* Scene plan structured cards */}
                  {assistant && parts?.scenes && parts.scenes.length > 0 && (
                    <div className="mt-3 space-y-2 rounded-xl border border-line bg-surface p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                        <span className="text-[12px] font-semibold">Storyboard Plan ({parts.scenes.length} shots)</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {parts.aspectRatio && <Badge>{parts.aspectRatio}</Badge>}
                          {parts.targetDurationSeconds && <Badge tone="accent">{duration(parts.targetDurationSeconds)}</Badge>}
                        </div>
                      </div>
                      <div className="space-y-2">
                        {parts.scenes.map((scene) => (
                          <div key={scene.shotNumber} className="rounded-lg border border-line/80 bg-bg p-2.5 text-[12px]">
                            <div className="flex items-center justify-between gap-2 font-medium text-ink">
                              <span>Shot {scene.shotNumber}</span>
                              <span className="font-mono text-[11px] text-muted">{scene.durationSeconds}s {scene.cameraMotion ? `· ${scene.cameraMotion}` : ''}</span>
                            </div>
                            <p className="mt-1 text-muted leading-5">{scene.visualPrompt}</p>
                            {scene.kineticText && (
                              <p className="mt-1 font-mono text-[11px] text-accent">On-screen text: “{scene.kineticText}”</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Missing information or unsupported feature warnings */}
                  {assistant && parts?.unsupportedRequests && parts.unsupportedRequests.length > 0 && (
                    <div className="mt-2.5">
                      <Alert tone="warn" title="Capability boundary">
                        {parts.unsupportedRequests.map((u, idx) => (
                          <div key={idx}>{u.feature ?? u.name}: {u.reason}</div>
                        ))}
                      </Alert>
                    </div>
                  )}

                  {assistant && parts?.missingInformation && parts.missingInformation.length > 0 && (
                    <div className="mt-2.5 rounded-lg border border-line bg-bg px-3 py-2 text-[12px] text-muted">
                      <span className="font-medium text-ink">Helpful details to clarify:</span> {parts.missingInformation.join(' · ')}
                    </div>
                  )}

                  {/* Suggested actions */}
                  {assistant && parts?.suggestedActions && parts.suggestedActions.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {parts.suggestedActions.map((act) => (
                        <button
                          key={act}
                          type="button"
                          onClick={() => {
                            if (act === 'Retry') void handleRetryMessage(message.id);
                            else setPrompt(act);
                          }}
                          className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-accent/30 hover:bg-accentsoft hover:text-accent"
                        >
                          {act}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Script draft action links */}
                  {assistant && meta.kind === 'script_draft' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/80 pt-3">
                      <Badge tone={meta.exact ? 'success' : 'warn'}>
                        {meta.actual} / {meta.target} words {meta.exact ? '· exact' : '· target not reached'}
                      </Badge>
                      <ButtonLink
                        to={`/app/studios/video?project=${encodeURIComponent(selectedId)}${selectedStyleId ? `&style=${encodeURIComponent(selectedStyleId)}` : ''}`}
                        size="sm"
                        variant="primary"
                      >
                        Continue to production
                      </ButtonLink>
                      <ButtonLink
                        to={`/app/studios/script?project=${encodeURIComponent(selectedId)}${meta.scriptId ? `&script=${encodeURIComponent(meta.scriptId)}` : ''}`}
                        size="sm"
                      >
                        Edit in Script Studio
                      </ButtonLink>
                    </div>
                  )}

                  {/* Assistant message controls: feedback & retry */}
                  {assistant && (
                    <div className="mt-2 flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Helpful response"
                        aria-pressed={message.feedback === 'up'}
                        onClick={() => void toggleFeedback(message, 'up')}
                        className={cx('inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-hover hover:text-ink', message.feedback === 'up' && 'bg-accentsoft text-accent')}
                      >
                        <Icon.thumbsUp size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label="Unhelpful response"
                        aria-pressed={message.feedback === 'down'}
                        onClick={() => void toggleFeedback(message, 'down')}
                        className={cx('inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-hover hover:text-ink', message.feedback === 'down' && 'bg-dangersoft text-danger-ink')}
                      >
                        <Icon.thumbsDown size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label="Retry response"
                        disabled={retryingId === message.id}
                        onClick={() => void handleRetryMessage(message.id)}
                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
                      >
                        <Icon.refresh size={12} />
                        {retryingId === message.id ? 'Retrying…' : 'Retry'}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
          {busy && (
            <div className="flex items-center gap-3 text-[12.5px] text-muted" role="status">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accentsoft text-accent"><Icon.sparkles size={14} /></span>
              {mode === 'script' ? 'Drafting and measuring your script…' : 'Planning scenes against verified style constraints…'}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form onSubmit={send} className="shrink-0 border-t border-line/80 bg-bg/95 pt-3 backdrop-blur-sm">
          {uploading && (
            <div className="mb-2 rounded-lg border border-line bg-surface px-3 py-2">
              <div className="mb-1 flex justify-between text-[11px] text-muted">
                <span>Uploading attachment…</span>
                <span className="font-mono">{uploadProgress}%</span>
              </div>
              <Progress value={uploadProgress} label="Attachment upload progress" />
            </div>
          )}

          {attachedAssets.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5" aria-label="Attached files for next message">
              {attachedAssets.map((asset) => (
                <span key={asset.id} className="inline-flex items-center gap-1.5 rounded-lg border border-accent/25 bg-accentsoft/50 px-2.5 py-1 text-[11px] text-ink">
                  <Icon.paperclip size={11} className="text-accent" />
                  <span className="max-w-[160px] truncate">{asset.original_name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${asset.original_name}`}
                    onClick={() => setAttachedAssetIds((prev) => prev.filter((id) => id !== asset.id))}
                    className="text-muted hover:text-ink"
                  >
                    <Icon.x size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div data-animation-style-anchor className="relative rounded-2xl border border-line bg-surface p-2.5 shadow-sm transition-[border-color,box-shadow] focus-within:border-accent/45 focus-within:shadow-[0_0_0_3px_rgba(98,68,197,0.08)] sm:p-3">
            <label className="sr-only" htmlFor="chat-prompt">Describe your video idea</label>
            <Textarea
              ref={promptRef}
              id="chat-prompt"
              rows={1}
              maxLength={4000}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={mode === 'script'
                ? 'Describe your video topic and key points for an exact-length script…'
                : 'Describe the idea, pacing, audience, or scene changes you want to direct…'}
              disabled={!selectedId || busy}
              className="min-h-[68px] max-h-44 resize-none overflow-y-auto border-0 px-1 py-1 text-[13.5px] shadow-none focus:border-0 focus:ring-0"
            />
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  className="sr-only"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,.mp3,.wav,.m4a,.mov,.txt,.md"
                  aria-label="Choose a project file to upload"
                  onChange={(event) => { void uploadProjectFile(event.target.files?.[0]); }}
                  disabled={!selectedId || uploading}
                />
                <Button
                  type="button"
                  size="sm"
                  aria-label={uploading ? 'Uploading project file' : 'Add project file'}
                  icon={uploading ? undefined : <Icon.upload size={15} />}
                  loading={uploading}
                  disabled={!selectedId || busy}
                  className="!h-8 !w-8 !px-0"
                  onClick={() => fileInputRef.current?.click()}
                />
                <AnimationStylePicker selectedStyleId={selectedStyleId} onSelect={selectStyle} />
                <label htmlFor="chat-aspect" className="sr-only">Aspect ratio</label>
                <Select
                  id="chat-aspect"
                  value={aspectRatio}
                  onChange={(e) => {
                    const next = e.target.value as AspectRatio;
                    void patchActiveConversation({ aspectRatio: next }).catch(() => {});
                  }}
                  className="h-8 w-[76px] text-[11.5px]"
                >
                  <option value="9:16">9:16</option>
                  <option value="16:9">16:9</option>
                  <option value="1:1">1:1</option>
                  <option value="4:5">4:5</option>
                </Select>
              </div>

              <div className="ml-auto flex items-center gap-2">
                {mode === 'script' ? (
                  <>
                    <label htmlFor="chat-target" className="sr-only">Target script word count</label>
                    <Select id="chat-target" value={targetCount} onChange={(event) => setTargetCount(Number(event.target.value))} className="h-8 w-[108px] text-[11.5px]">
                      <option value={120}>120 words</option>
                      <option value={250}>250 words</option>
                      <option value={800}>800 words</option>
                    </Select>
                  </>
                ) : (
                  <>
                    <label htmlFor="chat-direction" className="sr-only">Direction mode</label>
                    <Select
                      id="chat-direction"
                      value={directionMode}
                      onChange={(e) => {
                        const next = e.target.value as DirectionMode;
                        void patchActiveConversation({ directionMode: next }).catch(() => {});
                      }}
                      className="h-8 w-[100px] text-[11.5px]"
                    >
                      <option value="ask">Ask first</option>
                      <option value="auto">Auto direct</option>
                      <option value="plan">Strict plan</option>
                    </Select>
                  </>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={busy}
                  disabled={(!prompt.trim() && attachedAssetIds.length === 0) || !selectedId}
                  icon={<Icon.arrowRight size={14} />}
                >
                  <span className="hidden sm:inline">Send</span>
                  <span className="sm:hidden">Go</span>
                </Button>
              </div>
            </div>
          </div>
          <p className="mt-2 px-1 text-center text-[10px] leading-4 text-muted">
            Press Ctrl or ⌘ + Enter to send. Only published styles with isolated verification are selectable.
          </p>
        </form>
      </section>

      {/* Collapsible Contextual Workspace Panel (desktop side pane) */}
      {panelOpen && isLargeViewport && (
        <aside
          aria-label="Conversation workspace panel"
          className="flex h-full w-[310px] shrink-0 flex-col rounded-xl border border-line bg-surface"
        >
          <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
            <h2 className="text-[13px] font-semibold">Workspace Context</h2>
            <IconButton
              label="Close workspace panel"
              onClick={() => {
                setPanelOpen(false);
                void patchActiveConversation({ rightPanelOpen: false }).catch(() => {});
              }}
            >
              <Icon.x size={14} />
            </IconButton>
          </div>
          <div className="px-3 pt-1">
            <Tabs
              idPrefix={panelTabsId}
              label="Workspace context tabs"
              value={panelTab}
              onChange={(next) => {
                setPanelTab(next);
                void patchActiveConversation({ lastRightPanelTab: next }).catch(() => {});
              }}
              tabs={[
                { id: 'plan', label: 'Scene Plan' },
                { id: 'files', label: 'Files', count: allAssets.length },
                { id: 'settings', label: 'Settings' },
              ]}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3.5 scroll-thin">
            <TabPanel idPrefix={panelTabsId} tabId="plan" activeTab={panelTab} className="space-y-3">
              {!latestPlan ? (
                <p className="text-[12.5px] leading-5 text-muted">
                  Send a prompt in Scene plan mode to build a persistent shot timeline for this conversation.
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium">Version {latestPlan.version ?? 1}</span>
                    <Badge tone="accent">{latestPlan.targetDurationSeconds ? duration(latestPlan.targetDurationSeconds) : 'Planned'}</Badge>
                  </div>
                  <div className="space-y-2">
                    {(latestPlan.scenes ?? []).map((sc: any) => (
                      <div key={sc.shotNumber} className="rounded-lg border border-line bg-bg p-2.5 text-[12px]">
                        <div className="flex justify-between font-medium">
                          <span>Shot {sc.shotNumber}</span>
                          <span className="font-mono text-[11px] text-muted">{sc.durationSeconds}s</span>
                        </div>
                        <p className="mt-1 text-muted">{sc.visualPrompt}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <div className="border-t border-line pt-3">
                <ButtonLink
                  to={`/app/studios/video?project=${encodeURIComponent(selectedId)}${selectedStyleId ? `&style=${encodeURIComponent(selectedStyleId)}` : ''}`}
                  variant="primary"
                  size="sm"
                  className="w-full"
                >
                  Open Video Studio
                </ButtonLink>
              </div>
            </TabPanel>

            <TabPanel idPrefix={panelTabsId} tabId="files" activeTab={panelTab} className="space-y-2.5">
              {!allAssets.length ? (
                <p className="text-[12.5px] text-muted">No uploaded assets in this project yet.</p>
              ) : allAssets.map((a) => {
                const isAttached = attachedAssetIds.includes(a.id);
                return (
                  <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-bg p-2.5 text-[12px]">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-ink">{a.original_name}</div>
                      <div className="text-[11px] text-muted">{KIND_LABEL[a.kind] ?? a.kind} · {bytes(a.size)}</div>
                    </div>
                    <Button
                      size="sm"
                      variant={isAttached ? 'accent-ghost' : 'secondary'}
                      onClick={() => setAttachedAssetIds((prev) => isAttached ? prev.filter((id) => id !== a.id) : [...prev, a.id])}
                    >
                      {isAttached ? 'Attached' : 'Attach'}
                    </Button>
                  </div>
                );
              })}
              <ButtonLink to={`/app/studios/projects/${selectedId}?tab=assets`} size="sm" className="w-full">
                Manage all assets
              </ButtonLink>
            </TabPanel>

            <TabPanel idPrefix={panelTabsId} tabId="settings" activeTab={panelTab} className="space-y-3">
              <Field label="Visual source mode">
                <Select
                  value={visualMode}
                  onChange={(e) => { void patchActiveConversation({ visualMode: e.target.value }).catch(() => {}); }}
                >
                  <option value="custom">Custom motion graphics</option>
                  <option value="user_selected">Prioritize attached media</option>
                  <option value="hybrid">Hybrid media + graphics</option>
                </Select>
              </Field>
              <Field label="Direction mode">
                <Select
                  value={directionMode}
                  onChange={(e) => { void patchActiveConversation({ directionMode: e.target.value as DirectionMode }).catch(() => {}); }}
                >
                  <option value="ask">Ask clarifying questions</option>
                  <option value="auto">Auto direct</option>
                  <option value="plan">Strict structured plan</option>
                </Select>
              </Field>
              <div className="rounded-lg border border-line bg-bg p-2.5 text-[11.5px] leading-5 text-muted">
                All conversation preferences persist per thread and never affect other users.
              </div>
            </TabPanel>
          </div>
        </aside>
      )}

      {/* Mobile/tablet workspace context modal when panel toggled on viewports < lg */}
      {panelOpen && !isLargeViewport && (
        <Modal
          open={panelOpen}
          onClose={() => {
            setPanelOpen(false);
            void patchActiveConversation({ rightPanelOpen: false }).catch(() => {});
          }}
          title="Workspace Context"
          width="max-w-md"
        >
          <div className="space-y-3">
            <div className="flex gap-1.5 border-b border-line pb-2">
              {(['plan', 'files', 'settings'] as const).map((t) => (
                <Button
                  key={t}
                  size="sm"
                  variant={panelTab === t ? 'accent-ghost' : 'ghost'}
                  onClick={() => {
                    setPanelTab(t);
                    void patchActiveConversation({ lastRightPanelTab: t }).catch(() => {});
                  }}
                >
                  {t === 'plan' ? 'Scene Plan' : t === 'files' ? `Files (${allAssets.length})` : 'Settings'}
                </Button>
              ))}
            </div>
            {panelTab === 'plan' && (
              <div className="space-y-2.5">
                {!latestPlan ? (
                  <p className="text-[12.5px] text-muted">No scene plan yet. Send a prompt in Scene plan mode first.</p>
                ) : (latestPlan.scenes ?? []).map((sc: any) => (
                  <div key={sc.shotNumber} className="rounded-lg border border-line bg-bg p-2.5 text-[12px]">
                    <div className="flex justify-between font-medium"><span>Shot {sc.shotNumber}</span><span className="font-mono text-[11px] text-muted">{sc.durationSeconds}s</span></div>
                    <p className="mt-1 text-muted">{sc.visualPrompt}</p>
                  </div>
                ))}
                <ButtonLink to={`/app/studios/video?project=${encodeURIComponent(selectedId)}`} variant="primary" size="sm" className="w-full">
                  Open Video Studio
                </ButtonLink>
              </div>
            )}
            {panelTab === 'files' && (
              <div className="space-y-2">
                {!allAssets.length ? <p className="text-[12.5px] text-muted">No uploaded assets yet.</p> : allAssets.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-bg p-2.5 text-[12px]">
                    <span className="truncate">{a.original_name}</span>
                    <span className="text-[11px] text-muted">{bytes(a.size)}</span>
                  </div>
                ))}
              </div>
            )}
            {panelTab === 'settings' && (
              <div className="space-y-3">
                <Field label="Visual source mode">
                  <Select value={visualMode} onChange={(e) => { void patchActiveConversation({ visualMode: e.target.value }).catch(() => {}); }}>
                    <option value="custom">Custom motion graphics</option>
                    <option value="user_selected">Prioritize attached media</option>
                    <option value="hybrid">Hybrid media + graphics</option>
                  </Select>
                </Field>
                <Field label="Direction mode">
                  <Select value={directionMode} onChange={(e) => { void patchActiveConversation({ directionMode: e.target.value as DirectionMode }).catch(() => {}); }}>
                    <option value="ask">Ask clarifying questions</option>
                    <option value="auto">Auto direct</option>
                    <option value="plan">Strict structured plan</option>
                  </Select>
                </Field>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Rename Thread Modal */}
      <Modal
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Rename conversation"
        width="max-w-sm"
      >
        <form id="rename-conv-form" onSubmit={handleRenameConversation} className="space-y-3">
          <Field label="Title" required>
            <Input value={renameTitle} onChange={(e) => setRenameTitle(e.target.value)} maxLength={120} autoFocus required />
          </Field>
        </form>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setRenameOpen(false)}>Cancel</Button>
          <Button type="submit" form="rename-conv-form" variant="primary" disabled={!renameTitle.trim()}>Save title</Button>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && void handleDeleteConversation(deleteTarget)}
        title={`Delete “${deleteTarget?.title}”?`}
        description="This removes the conversation thread from your project view."
        confirmLabel="Delete thread"
        danger
      />
    </div>
  );
}
