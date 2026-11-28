import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Select, Skeleton, Textarea, useToast, cx } from '../components/ui';
import { Icon } from '../components/Icons';
import { AnimationStylePicker } from '../components/AnimationStylePicker';
import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
import { timeAgo } from '../lib/format';

type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; metadata: Record<string, any>; created_at: string };
type Conversation = { id: string; project_id: string };
type ChatResponse = { conversation: Conversation; messages: ChatMessage[]; selectedStyleId: string | null };
type Project = { id: string; name: string; format: 'short' | 'long'; language: string };
type ProjectAsset = { id: string; project_id: string; kind: 'voiceover' | 'reference_video' | 'reference_image'; original_name: string; size: number; created_at: string };

const KIND_LABEL: Record<ProjectAsset['kind'], string> = {
  voiceover: 'Voiceover', reference_video: 'Reference video', reference_image: 'Image',
};

function assetKind(file: File): ProjectAsset['kind'] | null {
  const type = file.type.toLowerCase();
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(extension ?? '')) return 'reference_image';
  if (type.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(extension ?? '')) return 'reference_video';
  if (type.startsWith('audio/') || ['mp3', 'wav'].includes(extension ?? '')) return 'voiceover';
  return null;
}

export default function ChatWorkspace() {
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('project') ?? '';
  const projects = useApi<{ projects: Project[] }>('/api/projects');
  const conversation = useApi<ChatResponse>(
    selectedId ? `/api/projects/${selectedId}/chat` : null,
    [selectedId],
  );
  const projectFiles = useApi<{ assets: ProjectAsset[] }>(
    selectedId ? `/api/projects/${selectedId}` : null,
    [selectedId],
  );
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [targetCount, setTargetCount] = useState(120);
  const endRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const { push } = useToast();

  useEffect(() => {
    if (!selectedId && projects.data?.projects.length) {
      setParams({ project: projects.data.projects[0].id }, { replace: true });
    }
  }, [selectedId, projects.data, setParams]);

  const project = projects.data?.projects.find((item) => item.id === selectedId);
  const conversationMatchesProject = conversation.data?.conversation.project_id === selectedId;
  const selectedStyleId = conversationMatchesProject ? conversation.data?.selectedStyleId ?? '' : '';
  const selectStyle = async (styleId: string) => {
    const projectId = selectedId;
    const result = await api.patch<{ conversationId: string; selectedStyleId: string | null }>(
      '/api/projects/' + projectId + '/chat/style',
      { styleId: styleId || null },
    );
    conversation.setData((current) => current && current.conversation.project_id === projectId
      ? { ...current, selectedStyleId: result.selectedStyleId }
      : current);
  };
  useEffect(() => {
    setTargetCount(project?.format === 'long' ? 800 : 120);
  }, [project?.id, project?.format]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [conversation.data?.messages.length, busy]);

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
    setBusy(true);
    try {
      const result = await api.post<any>(`/api/projects/${selectedId}/chat`, {
        prompt: prompt.trim(), targetType: 'words', targetCount,
      });
      setPrompt('');
      conversation.setData({ conversation: { id: result.conversationId, project_id: selectedId }, messages: result.messages, selectedStyleId: selectedStyleId || null });
    } catch (err: any) {
      push({ title: 'Could not create a script draft', description: err.message, tone: 'error' });
      await conversation.reload(true);
    } finally {
      setBusy(false);
    }
  };

  const uploadProjectFile = async (file?: File) => {
    if (!file || !selectedId || uploading) return;
    const kind = assetKind(file);
    if (!kind) {
      push({ title: 'Unsupported file type', description: 'Choose an image, reference video, MP3 or WAV voiceover.', tone: 'error' });
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('kind', kind);
      form.append('file', file);
      await api.upload(`/api/projects/${selectedId}/assets`, form);
      await Promise.all([projectFiles.reload(true), projects.reload(true)]);
      push({ title: 'Saved to project files', description: `${file.name} was validated and stored. Script drafts do not yet inspect uploaded files.`, tone: 'success' });
    } catch (err: any) {
      push({ title: 'Upload failed', description: err.message, tone: 'error' });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  if (projects.loading) return <Skeleton className="h-[70vh]" />;
  if (!projects.data?.projects.length) {
    return (
      <Card className="mx-auto mt-12 max-w-2xl">
        <EmptyState
          icon={<Icon.sparkles size={20} />}
          title="Start with a project"
          description="A project keeps the script, files, templates and production history together. Create one, then describe the video you want to make."
          action={<Link to="/app/studios/projects"><Button variant="primary" icon={<Icon.plus size={14} />}>Create a project</Button></Link>}
        />
      </Card>
    );
  }

  const visibleFiles = (projectFiles.data?.assets ?? []).filter((asset) => asset.project_id === selectedId).slice(0, 3);
  return (
    <section className="mx-auto flex h-full min-h-0 w-full max-w-[860px] flex-col" aria-label="Project conversation">

      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto overscroll-contain px-1 pb-4 scroll-thin" aria-live="polite" aria-busy={conversation.loading || busy}>
        {!conversation.error && (conversation.loading || !conversationMatchesProject) ? (
          <div className="space-y-5 pt-4"><Skeleton className="ml-auto h-16 max-w-[76%] rounded-2xl" /><Skeleton className="h-36 max-w-[88%] rounded-xl" /></div>
        ) : conversation.error ? (
          <Card role="alert" className="border-danger/30 bg-dangersoft p-4 text-sm text-danger-ink">{conversation.error}</Card>
        ) : !conversation.data?.messages.length ? (
          <div className="flex min-h-full flex-col justify-center pb-5">
            <div className="mx-auto w-full max-w-[560px] px-2 text-center">
              <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-accent/15 bg-accentsoft text-accent"><Icon.sparkles size={18} /></span>
              <h2 className="mt-4 text-[22px] font-semibold tracking-tight">What are we making today?</h2>
              <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-6 text-muted">Describe the idea, who it is for, and what viewers should remember. FRAMORA will draft and measure a script in this project.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2 text-[11.5px] text-muted">
                {[
                  ['A short explainer', 'Write a short explainer for a curious general audience.'],
                  ['A product story', 'Write a concise product story that explains the problem and the change.'],
                  ['A clear opening hook', 'Write a video script with a clear, specific opening hook.'],
                ].map(([label, value]) => (
                  <button key={label} type="button" onClick={() => setPrompt(value)} className="rounded-full border border-line bg-surface px-3 py-1.5 transition-colors hover:border-accent/30 hover:bg-accentsoft hover:text-accent">{label}</button>
                ))}
              </div>
            </div>
          </div>
        ) : conversation.data.messages.map((message) => {
          const assistant = message.role === 'assistant';
          return (
            <article key={message.id} className={assistant ? 'flex justify-start gap-3' : 'flex justify-end'}>
              {assistant && <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-accent/15 bg-accentsoft text-accent" aria-label="FRAMORA"><Icon.sparkles size={14} /></span>}
              <div className={cx(assistant ? 'w-full max-w-[94%] pb-1 sm:max-w-[88%]' : 'max-w-[86%] rounded-2xl bg-subtle px-4 py-3 text-ink sm:max-w-[78%]')}>
                <div className={cx('mb-1.5 flex items-center gap-2 text-[10.5px] text-muted', !assistant && 'justify-end')}>
                  <span className="font-medium text-ink">{assistant ? 'FRAMORA' : 'You'}</span>
                  <span aria-hidden="true">·</span><time>{timeAgo(message.created_at)}</time>
                  {assistant && message.metadata.provider && <Badge>{message.metadata.provider}</Badge>}
                </div>
                <p className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.75]">{message.content}</p>
                {assistant && message.metadata.kind === 'script_draft' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/80 pt-3">
                    <Badge tone={message.metadata.exact ? 'success' : 'warn'}>
                      {message.metadata.actual} / {message.metadata.target} words {message.metadata.exact ? '· exact' : '· target not reached'}
                    </Badge>
                    <Link to={`/app/studios/video?project=${encodeURIComponent(selectedId)}${selectedStyleId ? `&style=${encodeURIComponent(selectedStyleId)}` : ''}`}><Button size="sm" variant="primary">Continue to production</Button></Link>
                    <Link to={`/app/studios/projects/${selectedId}?tab=script`}><Button size="sm">View saved script</Button></Link>
                  </div>
                )}
              </div>
            </article>
          );
        })}
        {busy && (
          <div className="flex items-center gap-3 text-[12.5px] text-muted" role="status">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accentsoft text-accent"><Icon.sparkles size={14} /></span>
            Drafting and measuring your script…
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="shrink-0 border-t border-line/80 bg-bg/95 pt-3 backdrop-blur-sm">
        {visibleFiles.length > 0 && (
          <div className="mb-2 flex items-center gap-2 overflow-x-auto pb-1 scroll-thin" aria-label="Recent project files">
            {visibleFiles.map((asset) => (
              <Link key={asset.id} to={`/app/studios/projects/${selectedId}?tab=assets`} className="inline-flex max-w-[220px] shrink-0 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] text-muted transition-colors hover:bg-hover">
                {asset.kind === 'voiceover' ? <Icon.waveform size={13} /> : asset.kind === 'reference_video' ? <Icon.video size={13} /> : <Icon.image size={13} />}
                <span className="truncate text-ink">{asset.original_name}</span>
                <span className="shrink-0">{KIND_LABEL[asset.kind]}</span>
              </Link>
            ))}
          </div>
        )}
        <div data-animation-style-anchor className="relative rounded-2xl border border-line bg-surface p-2.5 shadow-sm transition-[border-color,box-shadow] focus-within:border-accent/45 focus-within:shadow-[0_0_0_3px_rgba(98,68,197,0.08)] sm:p-3">
          <label className="sr-only" htmlFor="chat-prompt">Describe your video idea</label>
          <Textarea
            ref={promptRef}
            id="chat-prompt"
            rows={1}
            maxLength={600}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Describe the idea, audience, and what the video should make clear…"
            disabled={!selectedId || busy}
            className="min-h-[72px] max-h-44 resize-none overflow-y-auto border-0 px-1 py-1 text-[13.5px] shadow-none focus:border-0 focus:ring-0"
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <input
                ref={fileInputRef}
                className="sr-only"
                type="file"
                accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,.mp3,.wav,.mov"
                aria-label="Choose a project file to upload"
                onChange={(event) => { void uploadProjectFile(event.target.files?.[0]); }}
                disabled={!selectedId || uploading}
              />
              <Button type="button" size="sm" aria-label={uploading ? 'Uploading project file' : 'Add project file'} icon={uploading ? undefined : <Icon.upload size={15} />} loading={uploading} disabled={!selectedId || busy} className="!h-8 !w-8 !px-0" onClick={() => fileInputRef.current?.click()}>
              </Button>
              <AnimationStylePicker selectedStyleId={selectedStyleId} onSelect={selectStyle} />
            </div>
            <div className="ml-auto flex items-center gap-2">
              <label htmlFor="chat-target" className="sr-only">Target script word count</label>
              <Select id="chat-target" value={targetCount} onChange={(event) => setTargetCount(Number(event.target.value))} className="h-8 w-[108px] text-[11.5px]">
                <option value={120}>120 words</option><option value={250}>250 words</option><option value={800}>800 words</option>
              </Select>
              <Button type="submit" variant="primary" size="sm" loading={busy} disabled={!prompt.trim() || prompt.trim().length < 2 || !selectedId} icon={<Icon.arrowRight size={14} />}>
                <span className="hidden sm:inline">Send</span><span className="sm:hidden">Go</span>
              </Button>
            </div>
          </div>
        </div>
        <p className="mt-2 px-1 text-center text-[10px] leading-4 text-muted">Project files are validated and saved separately. Script drafts currently use your text brief only. Press Ctrl or ⌘ + Enter to send.</p>
      </form>
    </section>
  );
}
