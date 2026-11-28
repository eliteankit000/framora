import { useState } from 'react';
import { Icon } from '../components/Icons';
import {
  Alert, AnchorButton, Badge, Button, Card, EmptyState, Field, IconButton, Input, Modal, PageHeader, Select, Skeleton, Textarea, cx, useToast,
} from '../components/ui';
import { ConfirmDialog } from '../components/shared';
import { useApi } from '../lib/hooks';
import { api, LABEL_STYLES } from '../lib/api';
import { timeAgo } from '../lib/format';

type Collection = { id: string; name: string; description: string; transcript_count: number; finding_count: number; updated_at: string };
type Finding = {
  id: string; label: string; technique: string; explanation: string; evidence: { transcriptId: string; transcriptTitle: string; excerpt: string; offset: number }[];
  counterexamples: string; sample_count: number; confidence: number; status: string; user_edited: number;
};

export default function DnaAnalyzer() {
  const { push } = useToast();
  const list = useApi<{ collections: Collection[] }>('/api/dna/collections');
  const [activeId, setActiveId] = useState<string | null>(null);
  const detail = useApi<{ collection: any; transcripts: any[]; findings: Finding[]; labels: any[] }>(activeId ? `/api/dna/collections/${activeId}` : null, [activeId]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editColOpen, setEditColOpen] = useState(false);
  const [editingFinding, setEditingFinding] = useState<Finding | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Collection | null>(null);
  const [filter, setFilter] = useState('all');

  const ensureActive = () => {
    if (!activeId && list.data?.collections.length) setActiveId(list.data.collections[0].id);
  };
  if (list.data && !activeId && list.data.collections.length) setActiveId(list.data.collections[0].id);

  const analyze = async () => {
    if (!activeId) return;
    try {
      const res = await api.post<{ sampleSize: number }>(`/api/dna/collections/${activeId}/analyze`);
      push({ title: 'Analysis complete', description: `${res.sampleSize} transcript(s) re-read cumulatively`, tone: 'success' });
      await detail.reload(true);
      await list.reload(true);
    } catch (err: any) {
      push({ title: 'Analysis failed', description: err.message, tone: 'error' });
    }
  };

  const setFindingStatus = async (f: Finding, status: 'accepted' | 'rejected') => {
    try {
      await api.patch(`/api/dna/findings/${f.id}`, { status });
      await detail.reload(true);
    } catch (err: any) {
      push({ title: 'Could not update finding', description: err.message, tone: 'error' });
    }
  };

  const findings = (detail.data?.findings ?? []).filter((f) => filter === 'all' || f.label === filter);
  const labelCounts = (detail.data?.findings ?? []).reduce<Record<string, number>>((acc, f) => ({ ...acc, [f.label]: (acc[f.label] ?? 0) + 1 }), {});

  return (
    <div>
      <PageHeader
        title="Viral Script DNA Analyzer"
        description="Evidence first. Every finding carries its sources, a label, counterexamples and a confidence — never a causation claim."
        actions={<Button variant="primary" icon={<Icon.plus size={14} />} onClick={() => setCreateOpen(true)}>New collection</Button>}
      />

      {list.loading ? <Skeleton className="h-64" /> : !list.data?.collections.length ? (
        <Card>
          <EmptyState
            icon={<Icon.dna size={19} />}
            title="No DNA collections"
            description="A collection is a private set of transcripts you own. Add them one at a time; findings accumulate with every addition."
            action={<Button variant="primary" size="sm" icon={<Icon.plus size={13} />} onClick={() => setCreateOpen(true)}>Create a collection</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
          <div className="space-y-2">
            {list.data.collections.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={activeId === c.id}
                onClick={() => setActiveId(c.id)}
                className={cx('w-full rounded-lg border p-3 text-left transition-colors', activeId === c.id ? 'border-ink bg-surface shadow-xs' : 'border-line bg-surface hover:bg-hover/40')}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="text-[13px] font-medium leading-5">{c.name}</span>
                  {activeId === c.id && <Icon.chevronRight size={13} className="mt-1 text-muted" />}
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-muted">
                  <span>{c.transcript_count} transcripts</span>·<span>{c.finding_count} findings</span>
                </div>
                <div className="mt-1 text-[10.5px] text-muted">{timeAgo(c.updated_at)}</div>
              </button>
            ))}
            <Card className="border-dashed p-3">
              <p className="text-[11.5px] leading-5 text-muted">
                Collections are private to your account. Transcripts are never republished and never shared with other users.
              </p>
            </Card>
          </div>

          <div className="min-w-0">
            {detail.loading ? <Skeleton className="h-96" /> : detail.data && (
              <>
                <Card className="mb-4 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[15px] font-semibold">{detail.data.collection.name}</h2>
                      <p className="mt-0.5 text-[12.5px] text-muted">{detail.data.collection.description || 'No description'}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <AnchorButton href={`/api/dna/collections/${activeId}/export?format=json`} size="sm" icon={<Icon.download size={13} />}>JSON</AnchorButton>
                      <AnchorButton href={`/api/dna/collections/${activeId}/export?format=markdown`} size="sm" icon={<Icon.download size={13} />}>Markdown</AnchorButton>
                      <IconButton label="Edit collection" onClick={() => setEditColOpen(true)}><Icon.edit size={14} /></IconButton>
                      <IconButton label="Delete collection" onClick={() => setConfirmDelete(detail.data!.collection)}><Icon.trash size={14} /></IconButton>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Badge tone="info">{detail.data.transcripts.length} transcripts</Badge>
                    <Badge tone="accent">{detail.data.findings.length} findings</Badge>
                    {Object.entries(labelCounts).map(([k, v]) => (
                      <Badge key={k} className={cx('border', LABEL_STYLES[k])}>{k.replace(/_/g, ' ').toLowerCase()} · {v}</Badge>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" icon={<Icon.sparkles size={13} />} onClick={analyze} disabled={!detail.data.transcripts.length}>Re-analyse all transcripts</Button>
                    <Button size="sm" icon={<Icon.plus size={13} />} onClick={() => setAddOpen(true)}>Add transcript</Button>
                  </div>
                  <p className="mt-2 text-[11px] text-muted">Analysis is cumulative: each run re-reads every transcript in the collection.</p>
                </Card>

                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h3 className="text-[13.5px] font-semibold">Transcripts</h3>
                  <div className="ml-auto flex items-center gap-2">
                    <Select aria-label="Filter transcripts and findings by label" value={filter} onChange={(e) => setFilter(e.target.value)} className="h-8 w-[210px] text-[12.5px]">
                      <option value="all">All labels</option>
                      {(detail.data.labels ?? []).map((l: any) => <option key={l.id} value={l.id}>{l.id.replace(/_/g, ' ')}</option>)}
                    </Select>
                  </div>
                </div>

                <div className="mb-4 space-y-1.5">
                  {detail.data.transcripts.map((t) => (
                    <Card key={t.id} className="flex items-center gap-2.5 px-3 py-2">
                      <Icon.pen size={13} className="text-muted" />
                      <span className="min-w-0 flex-1 truncate text-[12.5px]">{t.title}</span>
                      {t.performance === 'high' && <Badge tone="success">high performer</Badge>}
                      {t.performance === 'average' && <Badge>average</Badge>}
                      <span className="font-mono text-[11px] text-muted">{t.word_count}w</span>
                      <IconButton
                        label="Remove transcript"
                        onClick={async () => {
                          await api.del(`/api/dna/transcripts/${t.id}`);
                          push({ title: 'Transcript removed', tone: 'success' });
                          await detail.reload(true);
                          await list.reload(true);
                        }}
                      >
                        <Icon.x size={13} />
                      </IconButton>
                    </Card>
                  ))}
                </div>

                <h3 className="mb-2 text-[13.5px] font-semibold">Evidence ledger</h3>
                {!findings.length ? (
                  <Card><EmptyState icon={<Icon.dna size={18} />} title="No findings yet" description="Add transcripts and run the analysis to build an evidence ledger." /></Card>
                ) : (
                  <div className="space-y-2.5">
                    {findings.map((f) => (
                      <Card key={f.id} className={cx('p-3.5', f.status === 'rejected' && 'opacity-60')}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[13px] font-medium">{f.technique}</span>
                              <Badge className={cx('border', LABEL_STYLES[f.label])}>{f.label.replace(/_/g, ' ').toLowerCase()}</Badge>
                              <span className="font-mono text-[11px] text-muted">conf {(f.confidence * 100).toFixed(0)}% · n={f.sample_count}</span>
                              {f.user_edited ? <Badge tone="accent">edited</Badge> : null}
                              {f.status === 'accepted' && <Badge tone="success">accepted</Badge>}
                              {f.status === 'rejected' && <Badge tone="danger">rejected</Badge>}
                            </div>
                            <p className="mt-1.5 text-[12.5px] leading-5 text-muted">{f.explanation}</p>
                          </div>
                          <div className="flex shrink-0 gap-1">
                            <IconButton label="Edit finding" onClick={() => setEditingFinding(f)}><Icon.edit size={14} /></IconButton>
                            <IconButton label="Accept finding" onClick={() => setFindingStatus(f, 'accepted')}><Icon.check size={14} /></IconButton>
                            <IconButton label="Reject finding" onClick={() => setFindingStatus(f, 'rejected')}><Icon.x size={14} /></IconButton>
                          </div>
                        </div>
                        <details className="mt-2 group">
                          <summary className="flex cursor-pointer items-center gap-1 text-[11.5px] text-accent">
                            <Icon.chevronRight size={11} className="transition-transform group-open:rotate-90" />
                            {f.evidence.length} evidence excerpt{f.evidence.length === 1 ? '' : 's'} · counterexamples
                          </summary>
                          <div className="mt-2 space-y-1.5">
                            {f.evidence.map((e, i) => (
                              <div key={i} className="rounded-md border border-line bg-bg px-2.5 py-2">
                                <div className="text-[10.5px] font-medium uppercase tracking-wide text-muted">{e.transcriptTitle} · offset {e.offset}</div>
                                <p className="mt-0.5 font-mono text-[11.5px] leading-5">“{e.excerpt}”</p>
                              </div>
                            ))}
                            <div className="rounded-md border border-warn/25 bg-warnsoft px-2.5 py-2 text-[11.5px] leading-5 text-ink/80">
                              <span className="font-medium">Counterexamples / limits: </span>{f.counterexamples}
                            </div>
                          </div>
                        </details>
                      </Card>
                    ))}
                  </div>
                )}

                <Alert tone="info" title="How to read these labels">
                  <ul className="mt-1 space-y-1 text-[11.5px]">
                    {(detail.data.labels ?? []).map((l: any) => (
                      <li key={l.id}><span className="font-mono text-[10.5px]">{l.id}</span> — {l.description}</li>
                    ))}
                  </ul>
                </Alert>
              </>
            )}
          </div>
        </div>
      )}

      <CreateCollection open={createOpen} onClose={() => setCreateOpen(false)} onCreated={async (id) => { await list.reload(true); setActiveId(id); }} />
      {detail.data?.collection && (
        <EditCollection
          open={editColOpen}
          collection={detail.data.collection}
          onClose={() => setEditColOpen(false)}
          onSaved={async () => { await detail.reload(true); await list.reload(true); }}
        />
      )}
      {editingFinding && (
        <EditFindingModal
          finding={editingFinding}
          labels={detail.data?.labels ?? []}
          onClose={() => setEditingFinding(null)}
          onSaved={async () => { setEditingFinding(null); await detail.reload(true); }}
        />
      )}
      {activeId && <AddTranscript open={addOpen} onClose={() => setAddOpen(false)} collectionId={activeId} onAdded={async () => { await detail.reload(true); await list.reload(true); }} />}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        danger
        title={`Delete “${confirmDelete?.name}”?`}
        description="All transcripts and findings in this collection are permanently deleted."
        confirmLabel="Delete collection"
        onConfirm={async () => {
          await api.del(`/api/dna/collections/${confirmDelete!.id}`);
          push({ title: 'Collection deleted', tone: 'success' });
          setActiveId(null);
          await list.reload(true);
        }}
      />
    </div>
  );
}

function EditCollection({
  open,
  collection,
  onClose,
  onSaved,
}: {
  open: boolean;
  collection: { id: string; name: string; description?: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(collection.name);
  const [description, setDescription] = useState(collection.description ?? '');
  const [busy, setBusy] = useState(false);
  const { push } = useToast();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit collection"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!name.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await api.patch(`/api/dna/collections/${collection.id}`, { name: name.trim(), description });
                push({ title: 'Collection updated', tone: 'success' });
                onClose();
                onSaved();
              } catch (err: any) {
                push({ title: 'Could not update collection', description: err.message, tone: 'error' });
              } finally {
                setBusy(false);
              }
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Name" required><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Description"><Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function EditFindingModal({
  finding,
  labels,
  onClose,
  onSaved,
}: {
  finding: Finding;
  labels: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [label, setLabel] = useState(finding.label);
  const [explanation, setExplanation] = useState(finding.explanation);
  const [counterexamples, setCounterexamples] = useState(finding.counterexamples);
  const [busy, setBusy] = useState(false);
  const { push } = useToast();
  return (
    <Modal
      open
      onClose={onClose}
      width="max-w-lg"
      title={`Edit finding: ${finding.technique}`}
      description="Manual overrides are tagged as edited in your evidence ledger."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!explanation.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await api.patch(`/api/dna/findings/${finding.id}`, {
                  label,
                  explanation: explanation.trim(),
                  counterexamples: counterexamples.trim(),
                });
                push({ title: 'Finding updated', tone: 'success' });
                onSaved();
              } catch (err: any) {
                push({ title: 'Could not update finding', description: err.message, tone: 'error' });
              } finally {
                setBusy(false);
              }
            }}
          >
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Evidence label">
          <Select value={label} onChange={(e) => setLabel(e.target.value)}>
            {(labels.length ? labels.map((l: any) => l.id) : ['CORE_PATTERN', 'HIGH_PERFORMER_ASSOCIATION', 'CONTEXT_DEPENDENT', 'RARE_TECHNIQUE', 'UNVERIFIED_HYPOTHESIS']).map((id) => (
              <option key={id} value={id}>{id.replace(/_/g, ' ')}</option>
            ))}
          </Select>
        </Field>
        <Field label="Explanation" required>
          <Textarea rows={4} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
        </Field>
        <Field label="Counterexamples / limits">
          <Textarea rows={3} value={counterexamples} onChange={(e) => setCounterexamples(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function CreateCollection({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const { push } = useToast();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New DNA collection"
      description="Private to your account."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!name.trim()} onClick={async () => {
        setBusy(true);
        try {
          const res = await api.post<{ collection: { id: string } }>('/api/dna/collections', { name, description });
          push({ title: 'Collection created', tone: 'success' });
          setName(''); setDescription('');
          onClose();
          onCreated(res.collection.id);
        } catch (err: any) {
          push({ title: 'Could not create', description: err.message, tone: 'error' });
        } finally { setBusy(false); }
      }}>Create</Button></>}
    >
      <div className="space-y-4">
        <Field label="Name" required><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Short-form retention patterns" autoFocus /></Field>
        <Field label="Description"><Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What are these transcripts for?" /></Field>
      </div>
    </Modal>
  );
}

function AddTranscript({ open, onClose, collectionId, onAdded }: { open: boolean; onClose: () => void; collectionId: string; onAdded: () => void }) {
  const [form, setForm] = useState({ title: '', content: '', niche: '', sourceNote: '', performance: 'unknown' });
  const [busy, setBusy] = useState(false);
  const { push } = useToast();
  const words = (form.content.match(/[\p{L}\p{N}]+/gu) ?? []).length;
  return (
    <Modal
      open={open}
      onClose={onClose}
      width="max-w-2xl"
      title="Add a transcript"
      description="Paste a transcript you have the rights to study. Findings update cumulatively."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={form.content.trim().length < 40 || !form.title.trim()} onClick={async () => {
        setBusy(true);
        try {
          await api.post(`/api/dna/collections/${collectionId}/transcripts`, form);
          push({ title: 'Transcript added', tone: 'success' });
          setForm({ title: '', content: '', niche: '', sourceNote: '', performance: 'unknown' });
          onClose();
          onAdded();
        } catch (err: any) {
          push({ title: 'Could not add transcript', description: err.message, tone: 'error' });
        } finally { setBusy(false); }
      }}>Add transcript</Button></>}
    >
      <div className="space-y-4">
        <Field label="Title" required><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Kitchen-table finance — the 3-envelope rule" autoFocus /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Niche"><Input value={form.niche} onChange={(e) => setForm({ ...form, niche: e.target.value })} placeholder="Personal finance" /></Field>
          <Field label="Performance marker" hint="Used to detect high-performer associations, not causation.">
            <Select value={form.performance} onChange={(e) => setForm({ ...form, performance: e.target.value })}>
              <option value="unknown">Unknown</option>
              <option value="high">High performer</option>
              <option value="average">Average</option>
            </Select>
          </Field>
        </div>
        <Field label="Transcript" required hint={`${words} words · minimum 40 characters`}>
          <Textarea rows={10} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="Paste the spoken transcript…" className="font-mono text-[12.5px]" />
        </Field>
        <Field label="Source note"><Input value={form.sourceNote} onChange={(e) => setForm({ ...form, sourceNote: e.target.value })} placeholder="Collected manually for structure study" /></Field>
        <Alert tone="warn">Only study transcripts you have the rights to use. Output never reproduces source wording.</Alert>
      </div>
    </Modal>
  );
}
