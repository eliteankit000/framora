import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Skeleton, Textarea, cx, useToast } from '../components/ui';
import { JobProgress, JobStateBadge, MediaPlayer, QACheckList, DownloadLink, ScoreRing } from '../components/shared';
import { useApi, usePoll } from '../lib/hooks';
import { api } from '../lib/api';
import { duration, timeAgo } from '../lib/format';

type Style = {
  id: string; name: string; category: string; description: string; ratios: string[]; resolutions: string[];
  example_video_key: string | null; example_status: string; status: string; version: number; qa_report: any;
};

export default function VideoStudio() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('project');
  const jobId = params.get('job');
  const requestedStyleId = params.get('style');
  const { push } = useToast();

  const projects = useApi<{ projects: any[] }>('/api/projects');
  const detail = useApi<any>(projectId ? `/api/projects/${projectId}` : null, [projectId]);
  const styles = useApi<{ styles: Style[] }>('/api/animation-styles');
  const profiles = useApi<{ profiles: any[] }>('/api/reference-profiles');
  const job = useApi<any>(jobId ? `/api/render-jobs/${jobId}` : null, [jobId]);

  const [cfg, setCfg] = useState({ scriptId: '', styleId: '', profileId: '', voiceoverId: '', aspectRatio: '9:16', resolution: '720x1280' });
  const [checks, setChecks] = useState<any[] | null>(null);
  const [prepared, setPrepared] = useState<{ plan: any; revision: any; signature: string } | null>(null);
  const [approvedSignature, setApprovedSignature] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviseOpen, setReviseOpen] = useState(false);
  const [reviseNote, setReviseNote] = useState('');
  const [storyboardKey, setStoryboardKey] = useState(0);

  const cfgSignature = JSON.stringify(cfg);
  const planFreshForCfg = Boolean(prepared && prepared.signature === cfgSignature);
  const isApprovedForCfg = Boolean(approvedSignature && approvedSignature === cfgSignature && planFreshForCfg);

  useEffect(() => {
    if (!projectId && projects.data?.projects.length) setParams({ project: projects.data.projects[0].id }, { replace: true });
  }, [projects.data, projectId, setParams]);

  useEffect(() => {
    const v = detail.data?.videoProject;
    if (!detail.data) return;
    const availableStyleIds = new Set((styles.data?.styles ?? []).map((style) => style.id));
    const requestedStyle = requestedStyleId && availableStyleIds.has(requestedStyleId) ? requestedStyleId : '';
    const currentStyle = availableStyleIds.has(cfg.styleId) ? cfg.styleId : '';
    const savedStyle = v?.style_id && availableStyleIds.has(v.style_id) ? v.style_id : '';
    setCfg((c) => ({
      ...c,
      scriptId: c.scriptId || detail.data.scripts?.[0]?.id || '',
      styleId: requestedStyle || currentStyle || savedStyle,
      profileId: c.profileId || v?.reference_profile_id || '',
      voiceoverId: c.voiceoverId || v?.voiceover_asset_id || '',
      aspectRatio: v?.aspect_ratio ?? detail.data.project?.aspect_ratio ?? '9:16',
      resolution: v?.resolution ?? '720x1280',
    }));
    if (requestedStyleId && styles.data) {
      if (!requestedStyle) push({ title: 'Selected style is unavailable', description: 'Choose a currently published, verified style before preparing production.', tone: 'error' });
      const next = new URLSearchParams(params);
      next.delete('style');
      setParams(next, { replace: true });
    }
  }, [detail.data, styles.data, requestedStyleId, cfg.styleId, params, setParams, push]);

  const selectedStyle = styles.data?.styles.find((s) => s.id === cfg.styleId);
  const ratios = selectedStyle?.ratios ?? ['9:16'];
  const resolutions = selectedStyle?.resolutions ?? [];

  const activeStatus = job.data?.job?.status;
  usePoll(() => { void job.reload(true); }, Boolean(jobId) && activeStatus && !['completed', 'failed', 'cancelled'].includes(activeStatus), 1500);

  const prepare = async () => {
    setBusy(true);
    try {
      const res = await api.post<any>(`/api/projects/${projectId}/video/prepare`, {
        scriptId: cfg.scriptId,
        styleId: cfg.styleId,
        referenceProfileId: cfg.profileId || null,
        voiceoverAssetId: cfg.voiceoverId || null,
        aspectRatio: cfg.aspectRatio,
        resolution: cfg.resolution,
      });
      setChecks(res.checks ?? []);
      if (res.plan || res.revision) {
        setPrepared({ plan: res.plan ?? null, revision: res.revision ?? null, signature: cfgSignature });
      }
      setApprovedSignature(null);
      push({ title: 'Production plan prepared', description: 'Compatibility checks passed. Review and approve the plan before starting render.', tone: 'success' });
      await detail.reload(true);
    } catch (err: any) {
      setChecks(err.payload?.checks ?? null);
      push({ title: 'Cannot prepare this combination', description: err.message, tone: 'error' });
    } finally { setBusy(false); }
  };

  const approvePlanRevision = async () => {
    if (!projectId || !prepared?.revision || !planFreshForCfg) return;
    setBusy(true);
    try {
      await api.post(`/api/projects/${projectId}/video/approve`, {
        planRevisionId: prepared.revision.id,
        contentHash: prepared.revision.content_hash,
      });
      setApprovedSignature(cfgSignature);
      push({ title: 'Plan revision approved', description: `Revision ${prepared.revision.revision_number} locked for render.`, tone: 'success' });
    } catch (err: any) {
      push({ title: 'Could not approve plan', description: err.message, tone: 'error' });
    } finally { setBusy(false); }
  };

  const startFinalRender = async () => {
    if (!projectId || !prepared?.revision || !isApprovedForCfg) return;
    setBusy(true);
    try {
      const res = await api.post<{ job: any }>(
        `/api/projects/${projectId}/video/render`,
        {
          planRevisionId: prepared.revision.id,
          contentHash: prepared.revision.content_hash,
        },
        { headers: { 'Idempotency-Key': `${projectId}:${prepared.revision.id}:${prepared.revision.content_hash}` } },
      );
      push({ title: 'Render job started', tone: 'success' });
      if (res.job?.id) setParams({ project: projectId, job: res.job.id });
    } catch (err: any) {
      push({ title: 'Render unavailable', description: err.message, tone: 'error' });
    } finally { setBusy(false); }
  };

  const startStoryboard = async () => {
    setBusy(true);
    try {
      await api.post(`/api/projects/${projectId}/video/prepare`, {
        scriptId: cfg.scriptId, styleId: cfg.styleId, referenceProfileId: cfg.profileId || null,
        voiceoverAssetId: cfg.voiceoverId || null, aspectRatio: cfg.aspectRatio, resolution: cfg.resolution,
      });
      const res = await api.post<{ job: any }>(`/api/projects/${projectId}/video/storyboard`);
      push({ title: 'Storyboard job queued', description: 'The local API-process worker is compiling the timeline', tone: 'success' });
      setParams({ project: projectId!, job: res.job.id });
    } catch (err: any) {
      push({ title: 'Could not queue storyboard', description: err.message, tone: 'error' });
    } finally { setBusy(false); }
  };

  const act = async (action: 'approve' | 'cancel' | 'retry') => {
    try {
      await api.post(`/api/render-jobs/${jobId}/${action}`, {});
      push({ title: action === 'approve' ? 'Storyboard approved — rendering queued' : action === 'cancel' ? 'Render cancelled' : 'Retry queued', tone: 'success' });
      await job.reload(true);
    } catch (err: any) {
      push({ title: 'Action failed', description: err.message, tone: 'error' });
    }
  };

  const submitRevision = async () => {
    try {
      const res = await api.post<{ job: any }>(`/api/render-jobs/${jobId}/revise`, { note: reviseNote });
      push({ title: 'Revision queued', description: 'Round 2 storyboard will be generated', tone: 'success' });
      setReviseOpen(false);
      setReviseNote('');
      setParams({ project: projectId!, job: res.job.id });
    } catch (err: any) {
      push({ title: 'Could not request revision', description: err.message, tone: 'error' });
    }
  };

  if (projects.loading) return <Skeleton className="h-96" />;
  if (!projects.data?.projects.length) {
    return <Card><EmptyState icon={<Icon.folder size={18} />} title="Create a project first" description="A production needs a project, a saved script and a published style." action={<ButtonLink to="/app/studios/projects" variant="primary" size="sm">Go to projects</ButtonLink>} /></Card>;
  }

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: 'Projects', href: '/app/studios/projects' }, ...(detail.data?.project ? [{ label: detail.data.project.name, href: `/app/studios/projects/${projectId}` }] : []), { label: 'Video Studio' }]}
        title="Video Studio"
        description="Cloud rendering is not configured. Local rendering is disabled, so production requests are paused until a cloud worker is implemented."
        actions={
          <div className="w-[200px]">
            <Select aria-label="Select project" value={projectId ?? ''} onChange={(e) => setParams({ project: e.target.value })}>
              {projects.data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </div>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
        {/* config */}
        <div className="space-y-3">
          <Card className="p-4">
            <h2 className="text-[13.5px] font-semibold">Production setup</h2>
            <div className="mt-3 space-y-3">
              <Field label="Script version" hint={detail.data?.scripts?.length ? undefined : 'No saved script — generate one first.'}>
                <Select value={cfg.scriptId} onChange={(e) => setCfg({ ...cfg, scriptId: e.target.value })}>
                  <option value="">Select script…</option>
                  {(detail.data?.scripts ?? []).map((s: any) => (
                    <option key={s.id} value={s.id}>v{s.version} · {s.title} ({s.actual_count} words)</option>
                  ))}
                </Select>
              </Field>
              <Field label="Voiceover" hint="Optional — without it narration length is estimated from the word count.">
                <Select value={cfg.voiceoverId} onChange={(e) => setCfg({ ...cfg, voiceoverId: e.target.value })}>
                  <option value="">No voiceover</option>
                  {(detail.data?.assets ?? []).filter((a: any) => a.kind === 'voiceover').map((a: any) => (
                    <option key={a.id} value={a.id}>{a.original_name} · {duration(a.duration)}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Animation style" required hint="Published styles require a passing reference-engine render and admin review.">
                <Select value={cfg.styleId} onChange={(e) => { const s = styles.data?.styles.find((x) => x.id === e.target.value); setCfg({ ...cfg, styleId: e.target.value, aspectRatio: s?.ratios?.[0] ?? '9:16', resolution: s?.resolutions?.[0] ?? '720x1280' }); }}>
                  <option value="">Select style…</option>
                  {(styles.data?.styles ?? []).map((s) => <option key={s.id} value={s.id}>{s.name} · {s.category}</option>)}
                </Select>
              </Field>
              <Field label="Private reference profile" hint="Blends measured palette into the style. Source footage is never inserted.">
                <Select value={cfg.profileId} onChange={(e) => setCfg({ ...cfg, profileId: e.target.value })}>
                  <option value="">None</option>
                  {(profiles.data?.profiles ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} (v{p.version})</option>)}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Aspect ratio">
                  <Select value={cfg.aspectRatio} onChange={(e) => setCfg({ ...cfg, aspectRatio: e.target.value })}>
                    {ratios.map((r) => <option key={r} value={r}>{r}</option>)}
                    {!ratios.includes('9:16') && <option value="9:16">9:16 (unsupported)</option>}
                  </Select>
                </Field>
                <Field label="Resolution">
                  <Select value={cfg.resolution} onChange={(e) => setCfg({ ...cfg, resolution: e.target.value })}>
                    {resolutions.length ? resolutions.map((r) => <option key={r} value={r}>{r}</option>) : <option value="">unverified</option>}
                  </Select>
                </Field>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <Button className="flex-1" icon={<Icon.check size={13} />} loading={busy} onClick={prepare}>Validate</Button>
              <Button className="flex-1" variant="primary" icon={<Icon.film size={13} />} loading={busy} onClick={startStoryboard} disabled={!cfg.scriptId || !cfg.styleId}>Storyboard</Button>
            </div>
            <p className="mt-2 text-[11px] text-muted">Unsupported ratios are never silently cropped — the job fails with an explanation.</p>
          </Card>

          {checks && (
            <Card className="p-4">
              <h3 className="text-[13px] font-semibold">Compatibility checks</h3>
              <ul className="mt-2 space-y-1.5">
                {checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2 text-[12px]">
                    <span className={cx('mt-0.5', c.pass ? 'text-success-ink' : 'text-danger-ink')}>{c.pass ? <Icon.check size={12} /> : <Icon.x size={12} />}</span>
                    <span className="flex-1"><span>{c.label}</span><span className="ml-1.5 text-muted">{c.detail}</span></span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {prepared?.revision && (
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold">Production Plan Gate</h3>
                <Badge tone={isApprovedForCfg ? 'success' : 'warn'}>
                  {!planFreshForCfg ? 'Needs re-validation' : isApprovedForCfg ? 'Approved' : 'Awaiting approval'}
                </Badge>
              </div>
              <div className="text-[11.5px] text-muted space-y-1">
                <div>Revision <span className="font-mono text-ink">v{prepared.revision.revision_number}</span></div>
                <div className="truncate font-mono text-[10.5px]">Hash: {String(prepared.revision.content_hash).slice(0, 16)}…</div>
              </div>
              {!planFreshForCfg && (
                <Alert tone="warn">Configuration changed since the last validation. Validate again before approving.</Alert>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={isApprovedForCfg ? 'secondary' : 'primary'}
                  disabled={!planFreshForCfg || isApprovedForCfg}
                  loading={busy}
                  onClick={approvePlanRevision}
                >
                  {isApprovedForCfg ? 'Plan approved' : 'Approve plan'}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!isApprovedForCfg}
                  loading={busy}
                  icon={<Icon.play size={13} />}
                  onClick={startFinalRender}
                >
                  Render video
                </Button>
              </div>
            </Card>
          )}

          <Alert tone="warn" title="Development renderer only">
            Jobs are queued in the local SQLite database and processed serially inside the API process. Per-job workspaces and frame caching are
            present, but OS/network isolation and cloud workers are not configured. Do not use this path for production media.
          </Alert>
        </div>

        {/* main */}
        <div className="min-w-0">
          {!jobId ? (
            <Card className="overflow-hidden">
              <div className="border-b border-line px-4 py-3">
                <h2 className="text-[14px] font-semibold">Style preview</h2>
                <p className="text-[11.5px] text-muted">Example MP4s are admin-verified previews. They are never used as a renderer.</p>
              </div>
              {!selectedStyle ? (
                <EmptyState icon={<Icon.film size={18} />} title="Select a style" description="Choose a published style to see its verified example render." />
              ) : (
                <div className="grid gap-4 p-4 lg:grid-cols-[240px_1fr]">
                  <MediaPlayer src={`/api/animation-styles/${selectedStyle.id}/example`} className="aspect-[9/16] w-full" label={`${selectedStyle.name} · example`} />
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-[14px] font-semibold">{selectedStyle.name}</h3>
                      <Badge tone="success">verified</Badge>
                      {selectedStyle.example_status === 'test_render' && <Badge tone="accent">test render</Badge>}
                    </div>
                    <p className="mt-1 text-[12.5px] leading-5 text-muted">{selectedStyle.description}</p>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px]">
                      <div className="rounded-md border border-line bg-bg px-2 py-1.5"><div className="text-muted">Category</div><div className="font-medium">{selectedStyle.category}</div></div>
                      <div className="rounded-md border border-line bg-bg px-2 py-1.5"><div className="text-muted">Ratios</div><div className="font-medium">{selectedStyle.ratios.join(', ')}</div></div>
                    </div>
                    {selectedStyle.qa_report?.checks && (
                      <details className="mt-3 rounded-md border border-line bg-bg px-2.5 py-2">
                        <summary className="cursor-pointer text-[11.5px] font-medium">Verification QA report</summary>
                        <div className="mt-2"><QACheckList checks={selectedStyle.qa_report.checks} /></div>
                      </details>
                    )}
                    <Link to="/app/studios/library" className="mt-3 inline-flex items-center gap-1 text-[12px] text-accent hover:underline">Browse all styles <Icon.arrowRight size={12} /></Link>
                  </div>
                </div>
              )}
            </Card>
          ) : job.loading ? <Skeleton className="h-96" /> : !job.data ? (
            <Card><EmptyState icon={<Icon.alert size={18} />} title="Job not found" description="It may belong to another account." /></Card>
          ) : (
            <div className="space-y-4">
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold">{job.data.project?.name ?? 'Render job'}</h2>
                    <p className="font-mono text-[11px] text-muted">{job.data.job.id} · {job.data.job.engine}</p>
                  </div>
                  <JobStateBadge status={job.data.job.status} />
                </div>
                <div className="mt-3"><JobProgress status={job.data.job.status} progress={job.data.job.progress} /></div>

                {job.data.job.error_user && (
                  <Alert tone="danger" title="Render failed">{job.data.job.error_user}</Alert>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {job.data.job.status === 'awaiting_review' && (
                    <>
                      <Button variant="primary" size="sm" icon={<Icon.check size={13} />} onClick={() => act('approve')}>Approve &amp; render</Button>
                      <Button size="sm" icon={<Icon.refresh size={13} />} onClick={() => setReviseOpen(true)}>Request revision</Button>
                    </>
                  )}
                  {['failed', 'cancelled'].includes(job.data.job.status) && (
                    <Button size="sm" icon={<Icon.refresh size={13} />} onClick={() => act('retry')}>Retry job</Button>
                  )}
                  {!['completed', 'failed', 'cancelled'].includes(job.data.job.status) && (
                    <Button size="sm" variant="danger" icon={<Icon.x size={13} />} onClick={() => act('cancel')}>Cancel</Button>
                  )}
                  {job.data.output && <DownloadLink jobId={job.data.job.id} size={job.data.output.size} />}
                  <Button size="sm" icon={<Icon.list size={13} />} onClick={() => setParams({ project: projectId! })}>New production</Button>
                </div>
              </Card>

              <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
                <Card className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-line px-3 py-2">
                    <h3 className="text-[12.5px] font-semibold">Storyboard contact sheet</h3>
                    <Badge>round {job.data.videoProject?.storyboard_round ?? 1} / 2</Badge>
                  </div>
                  <div className="bg-bg p-2">
                    <img
                      key={storyboardKey}
                      src={`/api/render-jobs/${job.data.job.id}/storyboard?t=${storyboardKey}`}
                      alt="Storyboard contact sheet"
                      className="w-full rounded-md border border-line"
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                    />
                    <p className="mt-1.5 text-center text-[11px] text-muted">Generated with Pillow from the actual shot frames, in timeline order.</p>
                  </div>
                </Card>

                <div className="space-y-3">
                  {job.data.output ? (
                    <Card className="p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-[12.5px] font-semibold">Final output</h3>
                        <Badge tone="success">QA passed</Badge>
                      </div>
                      <MediaPlayer src={`/api/render-jobs/${job.data.job.id}/output`} className="aspect-[9/16] w-full" />
                      <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                        {[
                          ['Size', `${(job.data.output.size / 1024 / 1024).toFixed(1)} MiB`],
                          ['Duration', `${job.data.output.duration}s`],
                          ['Resolution', `${job.data.output.width}×${job.data.output.height}`],
                          ['LUFS', `${job.data.output.qa?.loudness?.integratedLufs ?? '—'}`],
                        ].map(([k, v]) => (
                          <div key={k} className="rounded-md border border-line bg-bg px-2 py-1"><span className="text-muted">{k}: </span><span className="font-mono">{v}</span></div>
                        ))}
                      </div>
                    </Card>
                  ) : (
                    <Card className="p-4">
                      <h3 className="text-[12.5px] font-semibold">Timeline</h3>
                      <p className="mt-0.5 text-[11px] text-muted">Deterministic shot plan compiled from the saved script.</p>
                      <div className="mt-2 max-h-[280px] space-y-1 overflow-y-auto scroll-thin pr-1">
                        {(job.data.videoProject?.timeline?.shots ?? []).map((s: any) => (
                          <div key={s.index} className="flex items-center gap-2 rounded-md border border-line bg-bg px-2 py-1.5">
                            <span className="font-mono text-[10px] text-muted">{String(s.index + 1).padStart(2, '0')}</span>
                            <span className="min-w-0 flex-1 truncate text-[11.5px]">{s.text}</span>
                            <Badge>{s.beat}</Badge>
                            <span className="font-mono text-[10px] text-muted">{s.duration}s</span>
                          </div>
                        ))}
                        {!job.data.videoProject?.timeline && <p className="py-3 text-[11.5px] text-muted">Timeline appears once planning finishes.</p>}
                      </div>
                    </Card>
                  )}

                  <Card className="overflow-hidden">
                    <div className="border-b border-line px-3 py-2 text-[12.5px] font-semibold">Job events</div>
                    <div className="max-h-[260px] overflow-y-auto scroll-thin p-2">
                      {(job.data.events ?? []).map((e: any) => (
                        <div key={e.id} className="flex gap-2 px-1 py-1 font-mono text-[11px]">
                          <span className="w-[54px] shrink-0 text-muted">{new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                          <span className={cx('w-[62px] shrink-0', e.type === 'error' || e.type === 'qa_fail' ? 'text-danger-ink' : e.type === 'completed' || e.type === 'qa_pass' ? 'text-success-ink' : e.type === 'warn' ? 'text-warn-ink' : 'text-muted')}>{e.type}</span>
                          <span className="flex-1 leading-5">{e.message}</span>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>
              </div>

              {job.data.output?.qa?.checks && (
                <Card className="p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-[13px] font-semibold">Measured QA report</h3>
                    <span className="text-[11px] text-muted">read from the final artifact with FFmpeg</span>
                  </div>
                  <QACheckList checks={job.data.output.qa.checks} />
                </Card>
              )}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={reviseOpen}
        onClose={() => setReviseOpen(false)}
        title="Request a storyboard revision"
        description="Maximum two storyboard rounds by default. Your note is stored with the job."
        footer={<><Button onClick={() => setReviseOpen(false)}>Cancel</Button><Button variant="primary" disabled={reviseNote.trim().length < 3} onClick={submitRevision}>Submit revision</Button></>}
      >
        <Field label="What should change?" required>
          <Textarea rows={4} value={reviseNote} onChange={(e) => setReviseNote(e.target.value)} placeholder="Merge shots 3 and 4 — the pacing is too fast for this beat." autoFocus />
        </Field>
      </Modal>
    </div>
  );
}
