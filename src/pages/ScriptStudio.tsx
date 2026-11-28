import { useEffect, useId, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icons';
import {
  Alert, Badge, Button, ButtonLink, Card, CopyButton, EmptyState, Field, Input, Modal, PageHeader, Progress, Segmented, Select, Skeleton, TabPanel, Tabs,
  Textarea, cx, useToast,
} from '../components/ui';
import { CountPolicyNote, ScoreRing, ListSkeleton } from '../components/shared';
import { useApi, useAutosave } from '../lib/hooks';
import { api, LANGUAGES, parseJsonSafe } from '../lib/api';
import { timeAgo } from '../lib/format';

type Project = { id: string; name: string; language: string; format: string; aspect_ratio: string };
type Script = {
  id: string; project_id: string; title: string; content: string; language: string; format: string;
  target_type: 'words' | 'characters'; target_count: number; actual_count: number; count_pass: number;
  correction_rounds: number; score: number | null; score_report: string | null; version: number; updated_at: string;
};
type ScoreReport = {
  overall: number; pass: boolean; target: number;
  dimensions: { key: string; label: string; score: number; weight: number; note: string }[];
  strengths: string[]; improvements: string[]; factualCaution: string[]; method: string;
};

export default function ScriptStudio() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('project');
  const scriptId = params.get('script');
  const { push } = useToast();

  const projects = useApi<{ projects: Project[] }>('/api/projects');
  useEffect(() => {
    if (!projectId && projects.data?.projects.length) {
      const first = projects.data.projects[0];
      setParams({ project: first.id }, { replace: true });
    }
  }, [projects.data, projectId, setParams]);
  const project = projects.data?.projects.find((p) => p.id === projectId) ?? null;
  const scripts = useApi<{ scripts: any[] }>(projectId ? `/api/projects/${projectId}` : null, [projectId]);

  const [selected, setSelected] = useState<Script | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [measure, setMeasure] = useState<any>(null);
  const [report, setReport] = useState<ScoreReport | null>(null);
  const [genOpen, setGenOpen] = useState(false);
  const [rightTab, setRightTab] = useState<'score' | 'versions' | 'validate'>('score');
  const rightTabsId = useId();

  const loadScript = async (id: string) => {
    try {
      const res = await api.get<{ script: Script }>(`/api/scripts/${id}`);
      const src = res.script;
      setSelected(src);
      setDraft(src.content);
      setMeasure({ actual: src.actual_count, target: src.target_count, pass: Boolean(src.count_pass), targetType: src.target_type, words: undefined });
      setReport(parseJsonSafe<ScoreReport | null>(src.score_report, null));
    } catch (err: any) {
      push({ title: 'Could not open script', description: err.message, tone: 'error' });
    }
  };

  useEffect(() => {
    if (scriptId) void loadScript(scriptId);
    else if (scripts.data?.scripts?.length && !selected) void loadScript(scripts.data.scripts[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scriptId, scripts.data]);

  // autosave
  const saveState = useAutosave(draft, async (content) => {
    if (!selected) return;
    const res = await api.patch<{ script: Script; measurement: any }>(`/api/scripts/${selected.id}`, { content });
    setMeasure(res.measurement);
    setSelected({ ...selected, ...res.script });
    void scripts.reload(true);
  }, 1400);

  const validate = async () => {
    if (!selected) return;
    const res = await api.post<{ measurement: any }>(`/api/scripts/${selected.id}/validate-length`);
    setMeasure(res.measurement);
    push({
      title: res.measurement.pass ? 'Exact length confirmed' : 'Length does not match target',
      description: `${res.measurement.actual} / ${res.measurement.target} ${res.measurement.targetType}`,
      tone: res.measurement.pass ? 'success' : 'error',
    });
    await scripts.reload(true);
  };

  const rescore = async () => {
    if (!selected) return;
    const res = await api.post<{ report: ScoreReport }>(`/api/scripts/${selected.id}/score`);
    setReport(res.report);
    await scripts.reload(true);
  };

  const saveVersion = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await api.post<{ script: Script }>(`/api/scripts/${selected.id}/revise`, { content: draft, reason: 'Manual save' });
      push({ title: `Version ${res.script.version} saved`, tone: 'success' });
      await scripts.reload(true);
      setParams({ project: projectId!, script: res.script.id });
      await loadScript(res.script.id);
    } catch (err: any) {
      push({ title: 'Could not save version', description: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const wordCount = useMemo(() => (draft.match(/[\p{L}\p{N}\p{M}]+(?:['’\u2011-][\p{L}\p{N}\p{M}]+)*/gu) ?? []).length, [draft]);
  const charCount = useMemo(() => [...draft].filter((c) => !/\s/u.test(c)).length, [draft]);

  if (projects.loading) return <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>;

  if (!projects.data?.projects.length) {
    return (
      <Card>
        <EmptyState
          icon={<Icon.pen size={19} />}
          title="Create a project first"
          description="Scripts are versioned inside a project, so the studio needs somewhere to save them."
          action={<ButtonLink to="/app/studios/projects" variant="primary" size="sm">Go to projects</ButtonLink>}
        />
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        breadcrumbs={[{ label: 'Projects', href: '/app/studios/projects' }, ...(project ? [{ label: project.name, href: `/app/studios/projects/${project.id}` }] : []), { label: 'Script Studio' }]}
        title="Script Studio"
        description="Drafts are generated by a provider-agnostic adapter. Length is verified by code, never by the model's claim."
        actions={
          <>
            <div className="w-[190px]">
              <Select aria-label="Select project" value={projectId ?? ''} onChange={(e) => setParams({ project: e.target.value })}>
                <option value="" disabled>Select project…</option>
                {projects.data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </div>
            <Button variant="primary" icon={<Icon.sparkles size={14} />} onClick={() => setGenOpen(true)} disabled={!projectId}>Generate script</Button>
          </>
        }
      />

      {!projectId ? (
        <Card><EmptyState icon={<Icon.folder size={18} />} title="Pick a project" description="Choose a project above to generate or edit its scripts." /></Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
          <div className="min-w-0">
            {/* script switcher */}
            {scripts.loading ? <Skeleton className="mb-3 h-10" /> : (
              <div className="mb-3 flex items-center gap-2 overflow-x-auto pb-1 scroll-thin">
                {(scripts.data?.scripts ?? []).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={selected?.id === s.id}
                    onClick={() => setParams({ project: projectId, script: s.id })}
                    className={cx(
                      'flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] transition-colors',
                      selected?.id === s.id ? 'border-ink bg-surface text-ink shadow-xs' : 'border-line bg-surface text-muted hover:text-ink',
                    )}
                  >
                    <span className="max-w-[160px] truncate">{s.title}</span>
                    <span className="font-mono text-[10.5px] text-muted">v{s.version}</span>
                    {s.count_pass ? <Icon.check size={11} className="text-success-ink" /> : null}
                  </button>
                ))}
                <Link to={`/app/studios/projects/${projectId}?tab=script`} className="shrink-0 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[12px] text-muted hover:text-ink">All versions</Link>
              </div>
            )}

            {!selected ? (
              <Card>
                <EmptyState
                  icon={<Icon.pen size={18} />}
                  title="No script selected"
                  description="Generate a first draft, or pick one from the list above."
                  action={<Button variant="primary" size="sm" icon={<Icon.sparkles size={13} />} onClick={() => setGenOpen(true)}>Generate script</Button>}
                />
              </Card>
            ) : (
              <>
                <Card className="overflow-hidden">
                  <div className="flex flex-wrap items-center gap-2 border-b border-line px-3.5 py-2.5">
                    <input
                      aria-label="Script title"
                      className="min-w-[140px] flex-1 bg-transparent text-[13.5px] font-medium focus:outline-none"
                      value={selected.title}
                      onChange={(e) => setSelected({ ...selected, title: e.target.value })}
                      onBlur={async () => { try { await api.patch(`/api/scripts/${selected.id}`, { title: selected.title }); void scripts.reload(true); } catch { /* ignore */ } }}
                    />
                    <Badge>{selected.target_type === 'words' ? `${selected.target_count} words` : `${selected.target_count} chars`}</Badge>
                    <Badge tone={selected.language === 'hi' ? 'info' : selected.language === 'hinglish' ? 'warn' : 'neutral'}>
                      {LANGUAGES.find((l) => l.id === selected.language)?.label}
                    </Badge>
                    <span className="text-[11px] text-muted">
                      {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'All changes saved' : saveState === 'error' ? 'Save failed' : `v${selected.version}`}
                    </span>
                  </div>
                  <Textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={20}
                    className="prose-script min-h-[420px] rounded-none border-0 px-4 py-4 focus:ring-0"
                    spellCheck
                  />
                  <div className="flex flex-wrap items-center gap-2 border-t border-line bg-bg/60 px-3.5 py-2">
                    <span className="font-mono text-[11.5px] text-muted">{wordCount} words · {charCount} chars</span>
                    <span className={cx('ml-1 inline-flex items-center gap-1 text-[11.5px]', measure?.pass ? 'text-success-ink' : 'text-warn-ink')}>
                      {measure ? `validator: ${measure.actual ?? measure.actualCount}/${measure.target ?? measure.targetCount}` : ''}
                      {measure?.pass ? <Icon.check size={11} /> : null}
                    </span>
                    <div className="ml-auto flex flex-wrap items-center gap-1">
                      <CopyButton text={draft} />
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Icon.download size={13} />}
                        onClick={() => {
                          const blob = new Blob([draft], { type: 'text/plain;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${(selected.title || 'script').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}-v${selected.version}.txt`;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          setTimeout(() => URL.revokeObjectURL(url), 4000);
                        }}
                      >
                        Export .txt
                      </Button>
                      <Button size="sm" variant="ghost" icon={<Icon.target size={13} />} onClick={validate}>Check length</Button>
                      <Button size="sm" variant="ghost" icon={<Icon.refresh size={13} />} onClick={rescore}>Rescore</Button>
                      <Button size="sm" variant="primary" icon={<Icon.check size={13} />} onClick={saveVersion} loading={busy}>Save version</Button>
                    </div>
                  </div>
                </Card>
                <div className="mt-3"><CountPolicyNote /></div>
              </>
            )}
          </div>

          {/* side panel */}
          <div>
            <Card className="overflow-hidden">
              <Tabs
                idPrefix={rightTabsId}
                label="Script inspector tabs"
                value={rightTab}
                onChange={setRightTab}
                tabs={[{ id: 'score', label: 'Quality' }, { id: 'validate', label: 'Length' }, { id: 'versions', label: 'Versions' }]}
              />
              <div className="p-4">
                <TabPanel idPrefix={rightTabsId} tabId="score" activeTab={rightTab}>
                {report ? (
                  <div>
                    <div className="flex items-center gap-3">
                      <ScoreRing score={report.overall} size={62} />
                      <div>
                        <div className="text-[13px] font-medium">{report.pass ? 'Passes the 85 target' : 'Below the 85 target'}</div>
                        <div className="text-[11.5px] text-muted">Deterministic heuristic scoring · {report.dimensions.length} dimensions</div>
                      </div>
                    </div>
                    <div className="mt-4 space-y-2">
                      {report.dimensions.map((d) => (
                        <div key={d.key}>
                          <div className="flex items-center justify-between text-[12px]">
                            <span>{d.label}</span>
                            <span className="font-mono text-[11.5px] text-muted">{d.score}</span>
                          </div>
                          <div className="mt-1 h-1 overflow-hidden rounded-full bg-subtle">
                            <div className={cx('h-full rounded-full', d.score >= 85 ? 'bg-success' : d.score >= 70 ? 'bg-accent' : 'bg-danger')} style={{ width: `${d.score}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                    {report.improvements.length > 0 && (
                      <div className="mt-4 rounded-md border border-line bg-bg p-2.5">
                        <div className="text-[11.5px] font-medium">What to fix first</div>
                        <ul className="mt-1.5 space-y-1.5">
                          {report.improvements.map((i) => (
                            <li key={i} className="flex gap-1.5 text-[11.5px] leading-5 text-muted"><Icon.arrowRight size={11} className="mt-1 shrink-0 text-accent" />{i}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {report.factualCaution.length > 0 && (
                      <Alert tone="warn" title="Factual caution">
                        <ul className="list-inside list-disc space-y-1 text-[11.5px]">{report.factualCaution.map((f) => <li key={f}>{f}</li>)}</ul>
                      </Alert>
                    )}
                    <p className="mt-3 text-[11px] leading-5 text-muted">
                      Scores are heuristic, explainable, and never a virality prediction.
                    </p>
                  </div>
                ) : (
                  <EmptyState icon={<Icon.target size={16} />} title="No score yet" description="Run a score after generating or editing." className="py-8" />
                )}
                </TabPanel>

                <TabPanel idPrefix={rightTabsId} tabId="validate" activeTab={rightTab}>
                    {measure ? (
                      <div className="space-y-3">
                        <div className="rounded-md border border-line bg-bg p-3 text-center">
                          <div className={cx('font-mono text-[22px] font-semibold', measure.pass ? 'text-success-ink' : 'text-danger-ink')}>
                            {measure.actual ?? measure.actualCount} <span className="text-[13px] text-muted">/ {measure.target ?? measure.targetCount}</span>
                          </div>
                          <div className="mt-0.5 text-[11.5px] text-muted">{measure.targetType ?? measure.target_type} · {(measure.pass) ? 'exact match' : `${(measure.actual ?? 0) - (measure.target ?? 0) > 0 ? 'over' : 'under'} by ${Math.abs((measure.actual ?? 0) - (measure.target ?? 0))}`}</div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                          {[
                            ['Words', measure.words], ['Characters', measure.characters],
                            ['Sentences', measure.sentences], ['Paragraphs', measure.paragraphs],
                          ].map(([k, v]) => (
                            <div key={k as string} className="rounded-md border border-line bg-surface px-2 py-1.5">
                              <div className="text-muted">{k}</div>
                              <div className="font-mono">{String(v ?? '—')}</div>
                            </div>
                          ))}
                        </div>
                        {!measure.pass && <Alert tone="warn" title="Not an exact match">The validator will never report success when the count differs. Adjust the text or regenerate with a correction round.</Alert>}
                        <Button className="w-full" icon={<Icon.target size={13} />} onClick={validate}>Re-run validator</Button>
                      </div>
                    ) : <EmptyState icon={<Icon.target size={16} />} title="No measurement yet" className="py-8" />}
                </TabPanel>

                <TabPanel idPrefix={rightTabsId} tabId="versions" activeTab={rightTab}>
                  <div className="space-y-2">
                    {(scripts.data?.scripts ?? []).length === 0 ? <EmptyState icon={<Icon.clock size={16} />} title="No versions" className="py-8" /> : (
                      (scripts.data?.scripts ?? []).map((s) => (
                        <button type="button" aria-pressed={selected?.id === s.id} key={s.id} onClick={() => setParams({ project: projectId, script: s.id })} className={cx('w-full rounded-md border px-2.5 py-2 text-left transition-colors', selected?.id === s.id ? 'border-ink bg-bg' : 'border-line bg-surface hover:bg-hover/50')}>
                          <div className="flex items-center justify-between">
                            <span className="text-[12px] font-medium">Version {s.version}</span>
                            <span className="text-[11px] text-muted">{timeAgo(s.updated_at)}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted">{s.actual_count}/{s.target_count} {s.target_type} · score {s.score ?? '—'}</div>
                        </button>
                      ))
                    )}
                  </div>
                </TabPanel>
              </div>
            </Card>
          </div>
        </div>
      )}

      {projectId && <GenerateModal open={genOpen} onClose={() => setGenOpen(false)} projectId={projectId} project={project} onDone={async (id) => {
        await scripts.reload(true);
        setParams({ project: projectId, script: id });
        await loadScript(id);
      }} />}
    </div>
  );
}

function GenerateModal({ open, onClose, projectId, project, onDone }: { open: boolean; onClose: () => void; projectId: string; project: Project | null; onDone: (id: string) => void }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const [rounds, setRounds] = useState<any[] | null>(null);
  const [result, setResult] = useState<any>(null);
  const [form, setForm] = useState({
    topic: '', niche: '', audience: '', format: 'short', language: 'en', targetType: 'words',
    targetCount: 180, tone: 'Clear, direct, warm', cta: '', direction: '', facts: '', dnaCollectionId: '',
  });
  const dna = useApi<{ collections: any[] }>('/api/dna/collections', [open]);

  useEffect(() => {
    if (project) setForm((f) => ({ ...f, language: project.language, format: project.format, targetCount: project.format === 'short' ? 180 : 900 }));
  }, [project]);

  const generate = async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await api.post<any>(`/api/projects/${projectId}/scripts/generate`, {
        ...form,
        targetCount: Number(form.targetCount),
        dnaCollectionId: form.dnaCollectionId || null,
      });
      setRounds(res.rounds);
      setResult(res);
      push({
        title: res.exact ? 'Exact length achieved' : 'Draft created — length still off target',
        description: `${res.measurement.actual} / ${res.measurement.target} ${res.measurement.targetType}`,
        tone: res.exact ? 'success' : 'error',
      });
      onDone(res.script.id);
    } catch (err: any) {
      push({ title: 'Generation failed', description: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="max-w-2xl"
      title="Generate a script"
      description="The draft is counted, corrected up to three rounds, then scored. Exact length is confirmed by code."
      footer={<><Button onClick={onClose}>Close</Button><Button variant="primary" loading={busy} onClick={generate} disabled={!form.topic.trim()}>Generate</Button></>}
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title / topic" required>
            <Input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="Why your first ten seconds decide everything" autoFocus />
          </Field>
          <Field label="Niche">
            <Input value={form.niche} onChange={(e) => setForm({ ...form, niche: e.target.value })} placeholder="Behaviour / marketing" />
          </Field>
          <Field label="Audience">
            <Input value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} placeholder="First-time short-form creators" />
          </Field>
          <Field label="Tone">
            <Input value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })} />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Format">
            <Segmented value={form.format} onChange={(v) => setForm({ ...form, format: v, targetCount: v === 'short' ? 180 : 900 })} options={[{ id: 'short', label: 'Shorts' }, { id: 'long', label: 'Long form' }]} />
          </Field>
          <Field label="Language">
            <Select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
              {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </Select>
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Target measured in">
            <Select value={form.targetType} onChange={(e) => setForm({ ...form, targetType: e.target.value })}>
              <option value="words">Words</option>
              <option value="characters">Characters (no spaces)</option>
            </Select>
          </Field>
          <Field label={`Target ${form.targetType === 'words' ? 'word' : 'character'} count`} hint="The validator requires an exact match; up to three correction rounds are attempted.">
            <Input type="number" min={10} max={20000} value={form.targetCount} onChange={(e) => setForm({ ...form, targetCount: Number(e.target.value) })} />
          </Field>
        </div>
        <Field label="Call to action">
          <Input value={form.cta} onChange={(e) => setForm({ ...form, cta: e.target.value })} placeholder="Save this and try the first move tomorrow." />
        </Field>
        <Field label="Storytelling direction">
          <Textarea rows={2} value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value })} placeholder="Open with the viewer's own suspicion, then resolve it." />
        </Field>
        <Field label="Facts you can verify" hint="Optional. Anything you add here is treated as yours to verify — the engine never invents statistics.">
          <Textarea rows={2} value={form.facts} onChange={(e) => setForm({ ...form, facts: e.target.value })} placeholder="Leave blank unless you have sources." />
        </Field>
        <Field label="Blend a DNA profile">
          <Select value={form.dnaCollectionId} onChange={(e) => setForm({ ...form, dnaCollectionId: e.target.value })}>
            <option value="">None</option>
            {(dna.data?.collections ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.transcript_count} transcripts)</option>)}
          </Select>
        </Field>

        {result && (
          <div className="rounded-md border border-line bg-bg p-3">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium">Correction rounds</span>
              <Badge tone={result.exact ? 'success' : 'danger'}>{result.exact ? 'exact length' : 'not exact'}</Badge>
            </div>
            <ul className="mt-2 space-y-1">
              {(rounds ?? []).map((r) => (
                <li key={r.round} className="flex items-center justify-between rounded-sm bg-surface px-2 py-1 text-[11.5px]">
                  <span className="text-muted">{r.round === 0 ? 'Initial draft' : `Correction round ${r.round}`}</span>
                  <span className="font-mono">{r.actual} {result.measurement.targetType} · {r.provider}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] leading-5 text-muted">
              Hard cap: three correction rounds. If the count still differs, the failure is reported with the actual number — never marked exact.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
