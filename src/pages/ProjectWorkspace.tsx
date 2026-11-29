import { useEffect, useId, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { Alert, Badge, Button, ButtonLink, Card, Dropdown, EmptyState, Field, IconAnchor, IconButton, Input, Modal, PageHeader, Select, Skeleton, TabPanel, Table, Tabs, Td, Textarea, Tr, cx, useToast } from '../components/ui';
import { ConfirmDialog, FileDrop, JobProgress, JobStateBadge, ListSkeleton, QACheckList, ScoreRing, DownloadLink } from '../components/shared';
import { useApi } from '../lib/hooks';
import { api, LANGUAGES } from '../lib/api';
import { bytes, dateTime, duration, timeAgo } from '../lib/format';

type Detail = {
  project: any;
  scripts: any[];
  assets: any[];
  videoProject: any;
  jobs: any[];
  profiles: any[];
};

export default function ProjectWorkspace() {
  const projectTabsId = useId();
  const { projectId } = useParams();
  const [params, setParams] = useSearchParams();
  const urlTab = (params.get('tab') ?? 'overview') as 'overview' | 'script' | 'assets' | 'renders';
  const [tab, setLocalTab] = useState<'overview' | 'script' | 'assets' | 'renders'>(urlTab);
  useEffect(() => { setLocalTab(urlTab); }, [urlTab]);
  const { data, loading, error, reload } = useApi<Detail>(`/api/projects/${projectId}`, [projectId]);
  const { push } = useToast();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [form, setForm] = useState<any>(null);

  const project = data?.project;
  const setTab = (t: 'overview' | 'script' | 'assets' | 'renders') => {
    setLocalTab(t);
    setParams({ tab: t });
  };

  const openEdit = () => {
    setForm({ name: project.name, description: project.description, format: project.format, language: project.language, niche: project.niche, aspectRatio: project.aspect_ratio });
    setEditOpen(true);
  };

  const saveEdit = async () => {
    try {
      await api.patch(`/api/projects/${projectId}`, form);
      push({ title: 'Project updated', tone: 'success' });
      setEditOpen(false);
      await reload(true);
    } catch (err: any) {
      push({ title: 'Could not save', description: err.message, tone: 'error' });
    }
  };

  if (loading) {
    return (
      <div>
        <Skeleton className="mb-4 h-8 w-64" />
        <Skeleton className="mb-6 h-4 w-96" />
        <div className="grid gap-3 md:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      </div>
    );
  }
  if (error || !project) {
    return (
      <Card>
        <EmptyState headingLevel="h1" icon={<Icon.alert size={18} />} title="Project not found" description={error ?? 'It may have been deleted, or it belongs to another account.'} action={<ButtonLink to="/app/studios/projects">Back to projects</ButtonLink>} />
      </Card>
    );
  }

  const latestScript = data?.scripts?.[0];
  const latestJob = data?.jobs?.[0];

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: 'Projects', href: '/app/studios/projects' }, { label: project.name }]}
        title={project.name}
        description={project.description || 'No description'}
        actions={
          <>
            <Dropdown
              trigger={<Button icon={<Icon.more size={15} />}>Manage</Button>}
              items={[
                { label: 'Edit details', icon: <Icon.pen size={14} />, onClick: openEdit },
                { label: 'Duplicate project', icon: <Icon.copy size={14} />, onClick: async () => { const r = await api.post<{ project: any }>(`/api/projects/${projectId}/duplicate`); push({ title: 'Duplicated', description: r.project.name, tone: 'success' }); navigate(`/app/studios/projects/${r.project.id}`); } },
                { label: project.status === 'archived' ? 'Restore' : 'Archive', icon: <Icon.layers size={14} />, onClick: async () => { await api.patch(`/api/projects/${projectId}`, { status: project.status === 'archived' ? 'active' : 'archived' }); push({ title: 'Project updated', tone: 'success' }); await reload(true); } },
                { label: 'Delete project', icon: <Icon.trash size={14} />, danger: true, onClick: () => setDeleteOpen(true) },
              ]}
            />
            <ButtonLink to={`/app/studios/script?project=${projectId}`} variant="primary" icon={<Icon.pen size={14} />}>Script Studio</ButtonLink>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge>{project.format === 'short' ? 'Short form' : 'Long form'}</Badge>
        <Badge tone={project.language === 'hi' ? 'info' : project.language === 'hinglish' ? 'warn' : 'neutral'}>
          {LANGUAGES.find((l) => l.id === project.language)?.label}
        </Badge>
        <Badge>{project.aspect_ratio}</Badge>
        {project.niche && <Badge tone="accent">{project.niche}</Badge>}
        <span className="text-[11.5px] text-muted">Updated {timeAgo(project.updated_at)}</span>
      </div>

      <div className="mb-5">
        <Tabs
          idPrefix={projectTabsId}
          label="Project sections"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'script', label: 'Scripts', count: data?.scripts.length },
            { id: 'assets', label: 'Assets', count: data?.assets.length },
            { id: 'renders', label: 'Renders', count: data?.jobs.length },
          ]}
        />
      </div>

      <TabPanel idPrefix={projectTabsId} tabId="overview" activeTab={tab}>
        <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="text-[13.5px] font-semibold">Pipeline status</h2>
              <div className="mt-3 space-y-2.5">
                {[
                  { label: 'Script saved', done: Boolean(latestScript), detail: latestScript ? `${latestScript.actual_count} words · score ${latestScript.score ?? '—'}` : 'No script yet', to: `/app/studios/script?project=${projectId}` },
                  { label: 'Voiceover & references', done: data!.assets.length > 0, detail: `${data!.assets.length} asset(s) uploaded`, to: `/app/studios/references?project=${projectId}` },
                  { label: 'Private reference profile', done: Boolean(data!.videoProject?.reference_profile_id || data!.profiles.length), detail: `${data!.profiles.length} profile(s) on this account`, to: `/app/studios/references?project=${projectId}` },
                  { label: 'Published style selected', done: Boolean(data!.videoProject?.style_id), detail: data!.videoProject?.style_id ? 'Style attached' : 'Not selected', to: `/app/studios/video?project=${projectId}` },
                  { label: 'Render completed', done: latestJob?.status === 'completed', detail: latestJob ? `Last job: ${latestJob.status}` : 'No render yet', to: '/app/studios/queue' },
                ].map((s) => (
                  <Link key={s.label} to={s.to} className="flex items-center gap-2.5 rounded-md border border-line bg-bg px-2.5 py-2 transition-colors hover:bg-hover/60">
                    <span className={cx('flex h-5 w-5 items-center justify-center rounded-full border', s.done ? 'border-success/30 bg-successsoft text-success-ink' : 'border-line bg-surface text-muted')}>
                      {s.done ? <Icon.check size={11} /> : <span className="h-1 w-1 rounded-full bg-current" />}
                    </span>
                    <span className="flex-1">
                      <span className="block text-[12.5px] font-medium">{s.label}</span>
                      <span className="block text-[11.5px] text-muted">{s.detail}</span>
                    </span>
                    <Icon.chevronRight size={13} className="text-line" />
                  </Link>
                ))}
              </div>
            </Card>

            {latestScript && (
              <Card className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-[13.5px] font-semibold">{latestScript.title}</h2>
                    <p className="mt-0.5 text-[11.5px] text-muted">v{latestScript.version} · {timeAgo(latestScript.updated_at)}</p>
                  </div>
                  {latestScript.score != null && <ScoreRing score={latestScript.score} size={54} />}
                </div>
                <div className="mt-3 flex items-center gap-3 rounded-md border border-line bg-bg px-2.5 py-2 text-[12px]">
                  <span className="text-muted">Length</span>
                  <span className={cx('font-mono', latestScript.count_pass ? 'text-success-ink' : 'text-danger-ink')}>
                    {latestScript.actual_count} / {latestScript.target_count} {latestScript.target_type}
                  </span>
                  {latestScript.count_pass ? <Badge tone="success">exact</Badge> : <Badge tone="danger">off target</Badge>}
                </div>
                <Link to={`/app/studios/script?project=${projectId}&script=${latestScript.id}`} className="mt-3 inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">
                  Open in Script Studio <Icon.arrowRight size={12} />
                </Link>
              </Card>
            )}
          </div>

          <div className="space-y-4">
            <Card className="p-4">
              <h2 className="text-[13.5px] font-semibold">Project details</h2>
              <dl className="mt-3 space-y-2 text-[12.5px]">
                {[
                  ['Format', project.format === 'short' ? 'Short' : 'Long form'],
                  ['Language', LANGUAGES.find((l) => l.id === project.language)?.label],
                  ['Aspect ratio', project.aspect_ratio],
                  ['Niche', project.niche || '—'],
                  ['Created', dateTime(project.created_at)],
                  ['Last updated', dateTime(project.updated_at)],
                ].map(([k, v]) => (
                  <div key={k as string} className="flex justify-between gap-3">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            {latestJob && (
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[13.5px] font-semibold">Latest render</h2>
                  <JobStateBadge status={latestJob.status} />
                </div>
                <div className="mt-2.5"><JobProgress status={latestJob.status} progress={latestJob.progress} /></div>
                <Link to={`/app/studios/queue?job=${latestJob.id}`} className="mt-3 inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">Open job <Icon.arrowRight size={12} /></Link>
              </Card>
            )}
          </div>
        </div>
      </TabPanel>

      <TabPanel idPrefix={projectTabsId} tabId="script" activeTab={tab}>
        <div>
          {!data!.scripts.length ? (
            <Card>
              <EmptyState icon={<Icon.pen size={18} />} title="No script versions yet" description="Generate a script in Script Studio — every save becomes a version you can revert to." action={<ButtonLink to={`/app/studios/script?project=${projectId}`} variant="primary" size="sm">Open Script Studio</ButtonLink>} />
            </Card>
          ) : (
            <div className="space-y-2">
              {data!.scripts.map((s) => (
                <Card key={s.id} className="flex items-center gap-3 p-3.5">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[13px] font-medium">{s.title}</h2>
                      <Badge>v{s.version}</Badge>
                      {s.count_pass ? <Badge tone="success">exact length</Badge> : <Badge tone="warn">length differs</Badge>}
                    </div>
                    <p className="mt-1 text-[11.5px] text-muted">{s.actual_count} / {s.target_count} {s.target_type} · {timeAgo(s.created_at)}</p>
                  </div>
                  {s.score != null && <ScoreRing score={s.score} size={38} />}
                  <ButtonLink to={`/app/studios/script?project=${projectId}&script=${s.id}`} size="sm">Open</ButtonLink>
                </Card>
              ))}
            </div>
          )}
        </div>
      </TabPanel>

      <TabPanel idPrefix={projectTabsId} tabId="assets" activeTab={tab}>
        <AssetsTab projectId={projectId!} assets={data!.assets} onChanged={() => void reload(true)} />
      </TabPanel>

      <TabPanel idPrefix={projectTabsId} tabId="renders" activeTab={tab}>
        <div>
          {!data!.jobs.length ? (
            <Card><EmptyState icon={<Icon.video size={18} />} title="No renders for this project" description="The development reference renderer can create local storyboard and MP4 artifacts. Production cloud rendering is not configured." action={<ButtonLink to={`/app/studios/video?project=${projectId}`} size="sm" variant="primary">Open Video Studio</ButtonLink>} /></Card>
          ) : (
            <Card className="overflow-hidden">
              <Table head={['Job', 'Status', 'Progress', 'Attempts', 'Created', '']}>
                {data!.jobs.map((j) => (
                  <Tr key={j.id}>
                    <Td className="font-mono text-[11.5px] text-muted">{j.id.slice(0, 12)}…</Td>
                    <Td><JobStateBadge status={j.status} /></Td>
                    <Td className="w-[160px]"><JobProgress status={j.status} progress={j.progress} /></Td>
                    <Td>{j.attempts}</Td>
                    <Td className="whitespace-nowrap text-muted">{timeAgo(j.created_at)}</Td>
                    <Td><ButtonLink to={`/app/studios/queue?job=${j.id}`} size="sm">Open</ButtonLink></Td>
                  </Tr>
                ))}
              </Table>
            </Card>
          )}
        </div>
      </TabPanel>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit project" footer={<><Button onClick={() => setEditOpen(false)}>Cancel</Button><Button variant="primary" onClick={saveEdit}>Save changes</Button></>}>
        {form && (
          <div className="space-y-4">
            <Field label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Description"><Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Format"><Select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })}><option value="short">Short</option><option value="long">Long form</option></Select></Field>
              <Field label="Language"><Select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</Select></Field>
              <Field label="Niche"><Input value={form.niche} onChange={(e) => setForm({ ...form, niche: e.target.value })} /></Field>
              <Field label="Aspect ratio"><Select value={form.aspectRatio} onChange={(e) => setForm({ ...form, aspectRatio: e.target.value })}><option value="9:16">9:16</option><option value="16:9">16:9</option><option value="1:1">1:1</option></Select></Field>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        danger
        title={`Delete “${project.name}”?`}
        description="Scripts, assets, storyboards and render outputs for this project are deleted from private storage. This cannot be undone."
        confirmLabel="Delete project"
        onConfirm={async () => {
          try {
            await api.del(`/api/projects/${projectId}`);
            push({ title: 'Project deleted', tone: 'success' });
            navigate('/app/studios/projects');
          } catch (err: any) {
            push({ title: 'Delete failed', description: err.message, tone: 'error' });
          }
        }}
      />
    </div>
  );
}

function AssetsTab({ projectId, assets, onChanged }: { projectId: string; assets: any[]; onChanged: () => void }) {
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [kind, setKind] = useState<'voiceover' | 'reference_video' | 'reference_image'>('voiceover');
  const [confirmAssetId, setConfirmAssetId] = useState<string | null>(null);

  const upload = async (file: File) => {
    setBusy(kind);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', kind);
    try {
      await api.upload(`/api/projects/${projectId}/assets`, fd);
      push({ title: 'Upload accepted', description: `${file.name} validated by file signature`, tone: 'success' });
      onChanged();
    } catch (err: any) {
      push({ title: 'Upload rejected', description: err.message, tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const executeRemove = async (id: string) => {
    try {
      await api.del(`/api/assets/${id}`);
      push({ title: 'Asset deleted', tone: 'success' });
      onChanged();
    } catch (err: any) {
      push({ title: 'Delete failed', description: err.message, tone: 'error' });
    }
  };

  const groups = [
    { id: 'voiceover' as const, label: 'Voiceover', accept: 'audio/mpeg,audio/wav', hint: 'MP3 or WAV · max 60 MB' },
    { id: 'reference_video' as const, label: 'Reference video', accept: 'video/mp4,video/webm,video/quicktime', hint: 'MP4, MOV or WebM · max 5 minutes' },
    { id: 'reference_image' as const, label: 'Reference image', accept: 'image/png,image/jpeg,image/webp', hint: 'PNG, JPG, JPEG or WebP' },
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <div className="space-y-3">
        <Card className="p-4">
          <h2 className="text-[13.5px] font-semibold">Upload an asset</h2>
          <p className="mt-0.5 text-[12px] text-muted">Files are checked by signature, stored privately, and only served to you.</p>
          <div className="mt-3">
            <Select aria-label="Asset type" value={kind} onChange={(e) => setKind(e.target.value as any)}>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </Select>
          </div>
          <div className="mt-2">
            <FileDrop
              accept={groups.find((g) => g.id === kind)!.accept}
              label={`Drop ${groups.find((g) => g.id === kind)!.label.toLowerCase()} here`}
              hint={groups.find((g) => g.id === kind)!.hint}
              busy={busy === kind}
              onFile={upload}
            />
          </div>
          <Alert tone="warn" title="Rights reminder">
            Only upload references you have the rights to use. FRAMORA reuses broad technique — never the source footage itself.
          </Alert>
        </Card>
      </div>

      <div>
        <h2 className="mb-2 text-[13.5px] font-semibold">Project assets <span className="text-muted">({assets.length})</span></h2>
        {!assets.length ? (
          <Card><EmptyState icon={<Icon.upload size={18} />} title="No assets yet" description="Upload a voiceover and at least one visual reference to unlock reference analysis and rendering." /></Card>
        ) : (
          <div className="space-y-2">
            {assets.map((a) => (
              <Card key={a.id} className="flex items-center gap-3 p-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-md border border-line bg-bg text-muted">
                  {a.kind === 'voiceover' ? <Icon.waveform size={15} /> : a.kind === 'reference_video' ? <Icon.video size={15} /> : <Icon.image size={15} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[12.5px] font-medium">{a.original_name}</span>
                    <Badge tone="success">verified</Badge>
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    {bytes(a.size)}{a.duration ? ` · ${duration(a.duration)}` : ''}{a.width ? ` · ${a.width}×${a.height}` : ''} · {timeAgo(a.created_at)}
                  </div>
                </div>
                {a.kind !== 'voiceover' && (
                  <ButtonLink to={`/app/studios/references?asset=${a.id}&project=${projectId}`} size="sm" icon={<Icon.sparkles size={12} />}>Analyse</ButtonLink>
                )}
                <IconAnchor href={`/api/assets/${a.id}/file`} target="_blank" rel="noreferrer" label="Open file"><Icon.external size={14} /></IconAnchor>
                <IconButton label="Delete asset" onClick={() => setConfirmAssetId(a.id)}><Icon.trash size={14} /></IconButton>
              </Card>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmAssetId)}
        onClose={() => setConfirmAssetId(null)}
        danger
        title="Delete this asset?"
        description="This removes the uploaded media file from private project storage. This cannot be undone."
        confirmLabel="Delete asset"
        onConfirm={() => { if (confirmAssetId) void executeRemove(confirmAssetId); }}
      />
    </div>
  );
}
