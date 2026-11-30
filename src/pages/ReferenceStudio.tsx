import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icons';
import {
  Alert, Badge, Button, Card, EmptyState, Field, IconButton, Input, Modal, PageHeader, Select, Skeleton, Switch,
  Textarea, cx, useToast,
} from '../components/ui';
import { ConfirmDialog, FileDrop } from '../components/shared';
import { useApi } from '../lib/hooks';
import { api, parseJsonSafe } from '../lib/api';
import { bytes, duration, timeAgo } from '../lib/format';

type Dim = { key: string; label: string; measurable: boolean; availability?: string; detail?: string };
type Attribute = { attribute: string; value: string; evidence: string; confidence: number; status: string; enabled: boolean };
type Analysis = {
  analyzer: string; source: any; palette: { hex: string; share: number }[]; metrics: any;
  pacing: { cuts: number; cutsPerMinute: number; avgShotSeconds: number; medianShotSeconds?: number; p10ShotSeconds?: number; p90ShotSeconds?: number; firstCutSeconds?: number | null; cutsByQuarter?: number[]; label: string };
  shotStructure?: { sceneChangeCandidates: number[]; shots: { id: string; index: number; startSeconds: number; endSeconds: number; durationSeconds: number }[]; stats: { shotCount: number; candidateCount: number; averageShotSeconds: number; medianShotSeconds: number; p10ShotSeconds: number; p90ShotSeconds: number; cutsPerMinute: number; firstCandidateSeconds: number | null; candidatesByQuarter: number[] } };
  capabilities?: { key: string; label: string; status: 'measured' | 'partial' | 'manual' | 'not_connected'; evidence: string; limitation: string }[];
  dimensions: Record<string, { label: string; status: string; attributes: Attribute[] }>;
  confidence: number; sampleCountScore?: number; confidenceInterpretation?: string; limitations: string[]; generatedAt: string;
};
type Profile = {
  id: string; name: string; description: string; profile: any; source_asset_ids: string[];
  rights_confirmed: number; version: number; updated_at: string; project_id: string | null;
};

export default function ReferenceStudio() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('project');
  const preselectedAsset = params.get('asset');
  const { push } = useToast();

  const dims = useApi<{ dimensions: Dim[] }>('/api/references/dimensions');
  const projects = useApi<{ projects: any[] }>('/api/projects');
  const profiles = useApi<{ profiles: Profile[] }>('/api/reference-profiles');

  const [project, setProject] = useState(projectId ?? '');
  const [refAssets, setRefAssets] = useState<any[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<string | null>(preselectedAsset);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [chosenDims, setChosenDims] = useState<string[]>(['palette', 'lighting', 'composition', 'motion', 'pacing', 'transitions', 'shot_structure', 'audio']);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);

  useEffect(() => {
    if (projectId && projectId !== project) {
      setProject(projectId);
      setSelectedAsset(preselectedAsset);
      setAnalysis(null);
    } else if (!project && projects.data?.projects.length) {
      const nextProject = projectId ?? projects.data.projects[0].id;
      setProject(nextProject);
      if (!projectId) setParams({ project: nextProject }, { replace: true });
    }
  }, [projects.data, project, projectId, preselectedAsset, setParams]);

  const loadAssets = async () => {
    if (!project) return;
    try {
      const res = await api.get<{ assets: any[] }>(`/api/projects/${project}`);
      const refs = (res as any).assets.filter((a: any) => a.kind.startsWith('reference'));
      setRefAssets(refs);
      if (!selectedAsset && refs.length) setSelectedAsset(refs[0].id);
    } catch { /* ignore */ }
  };
  useEffect(() => { void loadAssets(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [project]);

  useEffect(() => {
    if (!selectedAsset) return;
    void (async () => {
      try {
        const res = await api.get<{ analysis: Analysis | null }>(`/api/references/${selectedAsset}/analysis`);
        setAnalysis(res.analysis);
      } catch { setAnalysis(null); }
    })();
  }, [selectedAsset]);

  const upload = async (file: File) => {
    if (!project) return;
    setUploading(true);
    setUploadProgress(0);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', file.type.startsWith('video') ? 'reference_video' : 'reference_image');
    try {
      const res = await api.upload<{ asset: any }>(`/api/projects/${project}/assets`, fd, setUploadProgress);
      push({ title: 'Reference uploaded', description: 'Validated by file signature', tone: 'success' });
      await loadAssets();
      setSelectedAsset(res.asset.id);
    } catch (err: any) {
      push({ title: 'Upload rejected', description: err.message, tone: 'error' });
    } finally { setUploading(false); setUploadProgress(0); }
  };

  const runAnalysis = async () => {
    if (!selectedAsset) return;
    setAnalysing(true);
    try {
      const res = await api.post<{ analysis: Analysis }>(`/api/references/${selectedAsset}/analyze`, { dimensions: chosenDims });
      setAnalysis(res.analysis);
      push({ title: 'Analysis complete', description: res.analysis.source.framesAnalyzed + ' sampled frame(s) measured across the source duration.', tone: 'success' });
    } catch (err: any) {
      push({ title: 'Analysis failed', description: err.message, tone: 'error' });
    } finally { setAnalysing(false); }
  };

  return (
    <div>
      <PageHeader
        title="Reverse Engineering Studio"
        description="Break down owned reference videos into evidence-backed shot timing, pacing and visual measurements. Unsupported analysis stages stay clearly marked until their isolated engines are available."
        actions={
          <div className="w-[200px]">
            <Select aria-label="Select project" value={project} onChange={(e) => { setProject(e.target.value); setParams({ project: e.target.value }); setSelectedAsset(null); setAnalysis(null); }}>
              {(projects.data?.projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </div>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[330px_1fr]">
        <div className="space-y-3">
          <Card className="p-4">
            <h2 className="text-[13.5px] font-semibold">Upload a reference</h2>
            <p className="mt-0.5 text-[11.5px] text-muted">Images or videos up to 5 minutes. Stored privately in this project.</p>
            <div className="mt-3">
              <FileDrop
                accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
                label="Drop reference media"
                hint="PNG, JPG, WebP, MP4, MOV or WebM"
                busy={uploading}
                progress={uploadProgress}
                disabled={!project}
                onFile={upload}
              />
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-line px-3 py-2 text-[12px] font-medium">Project references</div>
            {!refAssets.length ? (
              <EmptyState icon={<Icon.image size={16} />} title="No references" description="Upload one to start." className="py-8" />
            ) : (
              <div className="divide-y divide-line">
                {refAssets.map((a) => (
                  <button type="button" aria-pressed={selectedAsset === a.id} key={a.id} onClick={() => setSelectedAsset(a.id)} className={cx('flex w-full items-center gap-2.5 p-2.5 text-left transition-colors', selectedAsset === a.id ? 'bg-accentsoft/40' : 'hover:bg-hover/50')}>
                    <span className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface text-muted">
                      {a.kind === 'reference_video' ? <Icon.video size={14} /> : <Icon.image size={14} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium">{a.original_name}</span>
                      <span className="block text-[10.5px] text-muted">{bytes(a.size)}{a.duration ? ` · ${duration(a.duration)}` : ''}</span>
                    </span>
                    {parseJsonSafe<Record<string, any>>(a.meta, {}).analysis && <Icon.check size={12} className="text-success-ink" />}
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold">Analysis coverage</h2>
            <p className="mt-0.5 text-[11px] text-muted">Choose the sections to include. Availability describes what this analyzer actually measures today.</p>
            <div className="mt-2.5 space-y-1.5">
              {(dims.data?.dimensions ?? []).map((d) => (
                <label key={d.key} className={cx('flex items-center gap-2 rounded-md border px-2 py-1.5 text-[12px]', chosenDims.includes(d.key) ? 'border-line bg-bg' : 'border-transparent opacity-70')}>
                  <input
                    type="checkbox"
                    className="accent-accent"
                    checked={chosenDims.includes(d.key)}
                    onChange={(e) => setChosenDims((prev) => e.target.checked ? [...prev, d.key] : prev.filter((k) => k !== d.key))}
                  />
                  <span className="min-w-0 flex-1">{d.label}</span>
                  <Badge tone={d.availability === 'measured' ? 'success' : d.availability === 'partial' ? 'warn' : 'neutral'}>{d.availability ?? (d.measurable ? 'available' : 'manual')}</Badge>
                </label>
              ))}
            </div>
            <Button className="mt-3 w-full" variant="primary" icon={<Icon.sparkles size={13} />} loading={analysing} disabled={!selectedAsset} onClick={runAnalysis}>
              Analyse reference
            </Button>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          {!analysis ? (
            <Card>
              <EmptyState
                icon={<Icon.sparkles size={19} />}
                title="No reverse-engineering report yet"
                description="Upload a reference and analyze it to build a shot map, pacing profile, palette measurements and an explicit report of which deeper analysis stages are still unavailable."
                action={<Button size="sm" variant="primary" disabled={!selectedAsset} loading={analysing} onClick={runAnalysis}>Analyse now</Button>}
              />
            </Card>
          ) : (
            <>
              <Card className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[14.5px] font-semibold">Reverse-engineering report</h2>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      {analysis.source.filename} · {analysis.source.framesAnalyzed} uniformly sampled frame(s) · {analysis.analyzer}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="neutral">{analysis.source.framesAnalyzed} frames sampled</Badge>
                    <Button size="sm" icon={<Icon.copy size={13} />} onClick={() => setEditing({ id: '', name: '', description: '', profile: analysis, source_asset_ids: [selectedAsset!], rights_confirmed: 0, version: 0, updated_at: new Date().toISOString(), project_id: project })}>
                      Save as profile
                    </Button>
                  </div>
                </div>

                <div className="mt-3 flex gap-1.5 rounded-md border border-line p-1.5">
                  {analysis.palette.map((p) => (
                    <div key={p.hex} className="flex-1">
                      <div className="h-9 rounded-sm border border-line/60" style={{ background: p.hex }} title={p.hex} />
                      <div className="mt-1 text-center font-mono text-[9.5px] text-muted">{p.hex}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    ['Brightness', `${(analysis.metrics.brightness.mean * 100).toFixed(0)}%`],
                    ['Contrast', `${(analysis.metrics.contrast.mean * 100).toFixed(0)}%`],
                    ['Density', analysis.metrics.complexity],
                    ['Cut rhythm', analysis.pacing.label],
                    ['Shots', String(analysis.shotStructure?.stats.shotCount ?? '—')],
                    ['Cuts / minute', String(analysis.pacing.cutsPerMinute)],
                    ['Median shot', analysis.pacing.medianShotSeconds != null ? analysis.pacing.medianShotSeconds + 's' : '—'],
                    ['Shot p10–p90', analysis.pacing.p10ShotSeconds != null && analysis.pacing.p90ShotSeconds != null ? analysis.pacing.p10ShotSeconds + '–' + analysis.pacing.p90ShotSeconds + 's' : '—'],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-md border border-line bg-bg px-2 py-1.5">
                      <div className="text-[10.5px] text-muted">{k}</div>
                      <div className="text-[12px] font-medium capitalize">{v}</div>
                    </div>
                  ))}
                </div>

                {analysis.shotStructure?.shots?.length ? (
                  <section className="mt-4 rounded-md border border-line p-3" aria-labelledby="reference-shot-map-title">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 id="reference-shot-map-title" className="text-[13px] font-semibold">Shot map</h3>
                        <p className="mt-0.5 text-[11px] text-muted">Ordered intervals derived from FFmpeg scene-change candidates. Review boundaries before reusing them.</p>
                      </div>
                      <Badge tone="warn">{analysis.shotStructure.stats.candidateCount} candidate boundaries</Badge>
                    </div>
                    <div className="mt-3 flex h-8 w-full gap-px overflow-hidden rounded border border-line bg-bg" role="img" aria-label={analysis.shotStructure.shots.length + ' detected shot intervals across ' + analysis.source.duration + ' seconds'}>
                      {analysis.shotStructure.shots.map((shot) => (
                        <div key={shot.id} title={shot.id + ': ' + shot.startSeconds + 's–' + shot.endSeconds + 's'} className="min-w-[2px] border-r border-white/70 bg-accent/70 last:border-r-0" style={{ width: Math.max(0.7, (shot.durationSeconds / Math.max(0.001, analysis.source.duration)) * 100) + '%' }} />
                      ))}
                    </div>
                    <div className="mt-3 max-h-64 divide-y divide-line overflow-y-auto">
                      {analysis.shotStructure.shots.map((shot) => (
                        <div key={shot.id} className="flex items-center gap-3 py-2 text-[11.5px]">
                          <span className="w-16 shrink-0 font-mono text-muted">{shot.id}</span>
                          <span className="min-w-0 flex-1 font-mono text-ink">{shot.startSeconds.toFixed(2)}s — {shot.endSeconds.toFixed(2)}s</span>
                          <span className="shrink-0 text-muted">{shot.durationSeconds.toFixed(2)}s</span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-[10.5px] text-muted">Sample coverage: {analysis.source.sampleTimestamps?.length ?? analysis.source.framesAnalyzed} frames across {analysis.source.duration}s. First candidate: {analysis.shotStructure.stats.firstCandidateSeconds == null ? 'none detected' : analysis.shotStructure.stats.firstCandidateSeconds + 's'}.</p>
                  </section>
                ) : null}

                {analysis.capabilities?.length ? (
                  <section className="mt-4 rounded-md border border-line p-3" aria-labelledby="analysis-capabilities-title">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 id="analysis-capabilities-title" className="text-[13px] font-semibold">Analysis capability report</h3>
                        <p className="mt-0.5 text-[11px] text-muted">Measured evidence is separated from partial signals and analyzers that are not connected.</p>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {analysis.capabilities.map((capability) => (
                        <div key={capability.key} className="rounded-md border border-line bg-bg p-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[11.5px] font-medium">{capability.label}</span>
                            <Badge tone={capability.status === 'measured' ? 'success' : capability.status === 'partial' ? 'warn' : 'neutral'}>{capability.status.replace(/_/g, ' ')}</Badge>
                          </div>
                          <p className="mt-1 text-[10.5px] text-muted">{capability.evidence}</p>
                          <p className="mt-1 text-[10.5px] text-muted">{capability.limitation}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                ) : null}

                <div className="mt-4 space-y-3">
                  {Object.entries(analysis.dimensions).map(([key, dim]) => (
                    <div key={key} className="rounded-md border border-line">
                      <div className="flex items-center justify-between border-b border-line bg-bg/70 px-2.5 py-1.5">
                        <span className="text-[12px] font-medium">{dim.label}</span>
                        <Badge tone={dim.status === 'measured' ? 'success' : dim.status === 'unavailable' ? 'neutral' : 'warn'}>{dim.status}</Badge>
                      </div>
                      <div className="divide-y divide-line/70">
                        {dim.attributes.map((a, i) => (
                          <div key={i} className="flex items-start gap-2 px-2.5 py-2">
                            <div className="flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[12px] font-medium">{a.attribute}</span>
                                <Badge tone={a.status === 'measured' ? 'success' : a.status === 'unavailable' ? 'neutral' : 'warn'}>{a.status.replace(/_/g, ' ')}</Badge>
                              </div>
                              <div className={cx('mt-0.5 text-[12px]', a.status === 'measured' ? 'text-ink' : 'text-muted italic')}>{a.value}</div>
                              <div className="mt-0.5 text-[10.5px] text-muted">{a.evidence}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              <Alert tone="warn" title="Measured evidence is not a complete reconstruction">
                <ul className="list-inside list-disc space-y-0.5 text-[11.5px]">{analysis.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
              </Alert>
            </>
          )}

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
              <h2 className="text-[13.5px] font-semibold">Private reference profiles</h2>
              <Badge tone="neutral">{profiles.data?.profiles.length ?? 0}</Badge>
            </div>
            {profiles.loading ? <div className="p-3"><Skeleton className="h-16" /></div> : !profiles.data?.profiles.length ? (
              <EmptyState icon={<Icon.layers size={17} />} title="No saved profiles" description="Save an analysis as an editable profile to reuse it across projects." className="py-9" />
            ) : (
              <div className="divide-y divide-line">
                {profiles.data.profiles.map((p) => (
                  <div key={p.id} className="flex items-start gap-3 p-3">
                    <div className="flex gap-0.5 pt-0.5">
                      {(p.profile?.palette ?? []).slice(0, 4).map((c: any, i: number) => (
                        <span key={i} className="h-5 w-2.5 rounded-xs border border-line/60" style={{ background: c.hex ?? c }} />
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[12.5px] font-medium">{p.name}</span>
                        <Badge>v{p.version}</Badge>
                        {p.rights_confirmed ? <Badge tone="success">rights confirmed</Badge> : <Badge tone="warn">rights not confirmed</Badge>}
                        <Badge tone="neutral"><Icon.lock size={9} /> private</Badge>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[11.5px] text-muted">{p.description || 'No description'}</p>
                      <p className="mt-0.5 text-[10.5px] text-muted">Updated {timeAgo(p.updated_at)}</p>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <IconButton label="Edit profile" onClick={() => setEditing(p)}><Icon.pen size={13} /></IconButton>
                      <IconButton label="Duplicate profile" onClick={async () => { await api.post(`/api/reference-profiles/${p.id}/duplicate`); push({ title: 'Profile duplicated', tone: 'success' }); await profiles.reload(true); }}><Icon.copy size={13} /></IconButton>
                      <IconButton label="Delete profile" onClick={() => setDeleteTarget(p)}><Icon.trash size={13} /></IconButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {editing && <ProfileEditor profile={editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await profiles.reload(true); }} />}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        danger
        title={`Delete “${deleteTarget?.name}”?`}
        description="Projects using this profile will fall back to the style's own palette."
        confirmLabel="Delete profile"
        onConfirm={async () => {
          await api.del(`/api/reference-profiles/${deleteTarget!.id}`);
          push({ title: 'Profile deleted', tone: 'success' });
          await profiles.reload(true);
        }}
      />
    </div>
  );
}

function ProfileEditor({ profile, onClose, onSaved }: { profile: Profile | Analysis | any; onClose: () => void; onSaved: () => void }) {
  const isNew = !profile.id;
  const analysis: Analysis | null = profile.profile?.dimensions ? profile.profile : null;
  const [name, setName] = useState(profile.name || (analysis?.source?.filename?.replace(/\.[^.]+$/, '') ?? 'Reference profile'));
  const [description, setDescription] = useState(profile.description ?? '');
  const [rights, setRights] = useState(Boolean(profile.rights_confirmed));
  const [attrs, setAttrs] = useState<{ key: string; label: string; attribute: string; value: string; enabled: boolean; status: string }[]>(() => {
    const out: any[] = [];
    if (!analysis?.dimensions) return out;
    for (const [key, dim] of Object.entries(analysis.dimensions)) {
      for (const a of (dim as any).attributes ?? []) out.push({ key, label: (dim as any).label, attribute: a.attribute, value: a.value, enabled: a.enabled, status: a.status });
    }
    return out;
  });
  const [busy, setBusy] = useState(false);
  const { push } = useToast();

  const save = async () => {
    setBusy(true);
    try {
      const merged = analysis?.dimensions ? {
        ...analysis,
        dimensions: Object.fromEntries(Object.entries(analysis.dimensions).map(([k, d]: any) => [k, {
          ...d,
          attributes: (d.attributes ?? []).map((a: Attribute) => {
            const match = attrs.find((x) => x.key === k && x.attribute === a.attribute);
            return match ? { ...a, value: match.value, enabled: match.enabled } : a;
          }),
        }])),
        userOverrides: true,
      } : undefined;
      if (isNew) {
        await api.post('/api/reference-profiles', {
          name, description, projectId: profile.project_id ?? null,
          sourceAssetIds: profile.source_asset_ids ?? [], profile: merged, rightsConfirmed: rights,
        });
      } else {
        await api.patch(`/api/reference-profiles/${profile.id}`, {
          name,
          description,
          ...(merged ? { profile: merged } : {}),
          rightsConfirmed: rights,
        });
      }
      push({ title: 'Profile saved', description: 'Private to your account', tone: 'success' });
      onSaved();
    } catch (err: any) {
      push({ title: 'Could not save profile', description: err.message, tone: 'error' });
    } finally { setBusy(false); }
  };

  return (
    <Modal
      open
      onClose={onClose}
      width="max-w-2xl"
      title={isNew ? 'Save as reference profile' : 'Edit reference profile'}
      description="Every attribute is editable and can be disabled. Overrides are yours, not the analyzer's."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save} disabled={!name.trim() || !rights}>Save profile</Button></>}
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Profile name" required><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Description"><Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Warm editorial grade, moderate cuts" /></Field>
        </div>

        {attrs.length > 0 && (
          <div className="space-y-2">
            <div className="text-[12px] font-medium">Attributes</div>
            {attrs.map((a, i) => (
              <div key={i} className={cx('rounded-md border p-2.5', a.enabled ? 'border-line bg-surface' : 'border-line bg-bg opacity-70')}>
                <div className="flex items-center gap-2">
                  <Switch checked={a.enabled} onChange={(v) => setAttrs((prev) => prev.map((x, xi) => xi === i ? { ...x, enabled: v } : x))} label={`Enable ${a.attribute}`} />
                  <span className="flex-1 text-[12px] font-medium">{a.attribute}</span>
                  <Badge tone={a.status === 'measured' ? 'success' : 'warn'}>{a.status}</Badge>
                </div>
                <Textarea rows={2} className="mt-2 text-[12px]" value={a.value} onChange={(e) => setAttrs((prev) => prev.map((x, xi) => xi === i ? { ...x, value: e.target.value } : x))} />
              </div>
            ))}
          </div>
        )}

        <label className="flex items-start gap-2.5 rounded-md border border-warn/25 bg-warnsoft p-3">
          <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-0.5 accent-accent" />
          <span className="text-[12px] leading-5 text-ink/80">
            I confirm I have the rights to use these references for analysis. I understand FRAMORA reproduces broad technique only — never
            protected characters, logos, watermarks, music, or the source footage itself.
          </span>
        </label>
      </div>
    </Modal>
  );
}
