import { useEffect, useState } from 'react';
import {
  Alert, Badge, Button, Card, Field, Input, Select, Textarea, useToast,
} from '../ui';
import { QACheckList } from '../shared';
import { editStudioApi } from '../../lib/api';

function parseJ<T>(v: unknown, fb: T): T {
  if (v === null || v === undefined) return fb;
  if (typeof v === 'string') {
    try { return JSON.parse(v) as T; } catch { return fb; }
  }
  return v as T;
}

export function EditBriefStoryboardPanel({
  projectId,
  selectedStyleId,
  onApproved,
}: {
  projectId: string;
  selectedStyleId?: string | null;
  onApproved?: () => void;
}) {
  const [sbData, setSbData] = useState<any>(null);
  const [goal, setGoal] = useState('Tighten pacing, strip dead silences, keep best takes, overlay B-roll, and prepare punchy captions.');
  const [ratio, setRatio] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [targetSec, setTargetSec] = useState(12);
  const [busy, setBusy] = useState(false);
  const { push } = useToast();

  const load = async () => {
    if (!projectId) return;
    setSbData(await editStudioApi.getStoryboard(projectId));
  };

  useEffect(() => {
    load().catch(() => {});
  }, [projectId]);

  const latestRev = sbData?.revisions?.[0] || null;
  const hierarchy = latestRev ? parseJ<any>(latestRev.hierarchy_json, null) : null;
  const locks = latestRev ? parseJ<string[]>(latestRev.locked_node_ids_json, []) : [];
  const missingWarnings = latestRev ? parseJ<string[]>(latestRev.missing_footage_json, []) : [];

  const handleGenerate = async () => {
    if (!projectId) return;
    setBusy(true);
    try {
      await editStudioApi.generateStoryboard(projectId, {
        styleRecipeId: selectedStyleId || null,
        goal,
        aspectRatio: ratio,
        targetDurationSec: Number(targetSec),
        removeSilences: true,
      });
      push({ title: 'Source-grounded Edit Storyboard generated', tone: 'success' });
      await load();
    } catch (err: any) {
      push({ title: err?.message || 'Storyboard generation failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleShotLock = async (shotId: string) => {
    if (!hierarchy || !latestRev) return;
    const nextLocks = locks.includes(shotId) ? locks.filter((l) => l !== shotId) : [...locks, shotId];
    await editStudioApi.updateStoryboard(projectId, {
      hierarchy,
      lockedNodeIds: nextLocks,
      changeSummary: `Updated lock for shot ${shotId}`,
    });
    await load();
  };

  const handleApproveManifest = async () => {
    if (!latestRev) return;
    setBusy(true);
    try {
      await editStudioApi.compileAndApprove(projectId, {
        storyboardRevisionId: latestRev.id,
        storyboardHash: latestRev.content_hash,
        note: 'Approved in Edit Studio for deterministic execution',
      });
      push({ title: 'Approved exact Edit Manifest & compiled Dependency DAG', tone: 'success' });
      await load();
      onApproved?.();
    } catch (err: any) {
      push({ title: err?.message || 'Approval failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <h3 className="text-[14px] font-semibold">Edit Brief & Director Plan Generator</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Target Aspect Ratio">
            <Select value={ratio} onChange={(e) => setRatio(e.target.value as any)}>
              <option value="9:16">9:16 (Vertical Reels / Shorts / TikTok)</option>
              <option value="16:9">16:9 (YouTube Landscape)</option>
              <option value="1:1">1:1 (Square Feed)</option>
            </Select>
          </Field>
          <Field label="Target Duration (seconds)">
            <Input type="number" min={2} max={180} value={targetSec} onChange={(e) => setTargetSec(Number(e.target.value))} />
          </Field>
        </div>
        <Field label="Editing Direction / Goal">
          <Textarea rows={2} value={goal} onChange={(e) => setGoal(e.target.value)} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="sm" loading={busy} onClick={handleGenerate}>
            Generate Source-Grounded Storyboard
          </Button>
          {latestRev && (
            <Button size="sm" onClick={handleApproveManifest} loading={busy}>
              Approve Exact Revision v{latestRev.revision_number} & Compile Manifest
            </Button>
          )}
        </div>
      </Card>

      {missingWarnings.length > 0 && (
        <Alert tone="warn" title="Missing Footage / Coverage Notice">
          {missingWarnings.map((w, i) => <div key={i}>{w}</div>)}
        </Alert>
      )}

      {hierarchy && (
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[14px] font-semibold">
                Storyboard Revision v{latestRev.revision_number} · {hierarchy.sourceMode}
              </div>
              <div className="text-[11.5px] font-mono text-muted">
                Hash: {String(latestRev.content_hash).slice(0, 16)}… · Total: {hierarchy.totalDurationSec}s · Shots: {hierarchy.shotsCount}
              </div>
            </div>
            {sbData?.latestApproval?.approval_status === 'approved' && (
              <Badge tone="success">Approved Manifest: {String(sbData.latestApproval.manifest_id).slice(0, 12)}</Badge>
            )}
          </div>
          {hierarchy.sequences.map((seq: any) => (
            <div key={seq.id} className="space-y-2">
              {seq.scenes.map((scn: any) => (
                <div key={scn.id} className="rounded-lg border border-line bg-bg p-3 space-y-2">
                  <div className="flex items-center justify-between text-[12.5px] font-semibold">
                    <span>{scn.title} ({scn.durationSec}s)</span>
                    <Badge tone="neutral">{scn.shots.length} shots</Badge>
                  </div>
                  <div className="space-y-1.5">
                    {scn.shots.map((sh: any) => {
                      const isLocked = locks.includes(sh.id);
                      return (
                        <div key={sh.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-card p-2 text-[12px]">
                          <div>
                            <div className="font-medium">{sh.title}</div>
                            <div className="text-[11px] font-mono text-muted">
                              Source [{sh.inSec}s–{sh.outSec}s] · Speed {sh.speedFactor}x · {sh.transition} {sh.brollOverlayAssetId ? '· +B-Roll PiP' : ''} {sh.captionText ? `· "${sh.captionText}"` : ''}
                            </div>
                          </div>
                          <Button size="sm" variant={isLocked ? 'primary' : 'secondary'} onClick={() => handleToggleShotLock(sh.id)}>
                            {isLocked ? 'Locked' : 'Lock Shot'}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

export function PreviewSelectionExportPanel({
  projectId,
  mode,
}: {
  projectId: string;
  mode: 'preview' | 'timeline' | 'exports';
}) {
  const [sbData, setSbData] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [tlData, setTlData] = useState<any>(null);
  const [exportsData, setExportsData] = useState<any>(null);
  const [selectedClips, setSelectedClips] = useState<string[]>([]);
  const [inspectedClipId, setInspectedClipId] = useState<string | null>(null);
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [editInstruction, setEditInstruction] = useState('Make selected clips faster and tighter');
  const [shortsCandidates, setShortsCandidates] = useState<any[]>([]);
  const [platform, setPlatform] = useState('youtube_shorts');
  const [busy, setBusy] = useState(false);
  const { push } = useToast();

  const loadAll = async () => {
    if (!projectId) return;
    const [sb, jb, tl, ex] = await Promise.all([
      editStudioApi.getStoryboard(projectId),
      editStudioApi.listJobs(projectId),
      editStudioApi.getTimeline(projectId),
      editStudioApi.listExports(projectId),
    ]);
    setSbData(sb);
    setJobs(jb.jobs || []);
    setTlData(tl);
    setExportsData(ex);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, [projectId]);

  const latestJob = jobs[0] || null;
  const activeRev = tlData?.revisions?.[0] || null;
  const activeClips: any[] = activeRev ? parseJ<any[]>(activeRev.clips_json, []) : [];
  const activeProposals: any[] = tlData?.proposals || [];

  const handleExecute = async () => {
    if (!sbData?.latestApproval) return push({ title: 'Approve storyboard manifest first', tone: 'error' });
    setBusy(true);
    try {
      await editStudioApi.executeEditJob(projectId, {
        manifestId: sbData.latestApproval.manifest_id,
        approvalId: sbData.latestApproval.id,
      });
      push({ title: 'Edit rendered and verified by QA', tone: 'success' });
      await loadAll();
    } catch (err: any) {
      push({ title: err?.message || 'Execution failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleProposeTimelineEdit = async () => {
    if (!tlData?.timeline?.id) return;
    setBusy(true);
    try {
      const timeRangeSec = rangeStart && rangeEnd ? { start: Number(rangeStart), end: Number(rangeEnd) } : null;
      await editStudioApi.createProposal(tlData.timeline.id, {
        instruction: editInstruction,
        selection: { clipIds: selectedClips, timeRangeSec },
      });
      push({ title: 'Created reversible EditProposal with DAG dirty-node diff', tone: 'success' });
      await loadAll();
    } catch (err: any) {
      push({ title: err?.message || 'Proposal failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyProposal = async (proposalId: string) => {
    setBusy(true);
    try {
      await editStudioApi.applyProposal(proposalId, true);
      push({ title: 'Applied edit proposal & selectively re-rendered changed nodes', tone: 'success' });
      await loadAll();
    } catch (err: any) {
      push({ title: err?.message || 'Apply failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'preview') {
    return (
      <div className="space-y-4">
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-semibold">Deterministic Edit Engine & Mandatory QA</h3>
              <div className="text-[12px] text-muted">
                Executes approved manifest outside DB transactions; preview unlocks strictly upon Technical + Editorial QA pass.
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="primary" size="sm" loading={busy} onClick={handleExecute}>
                Execute Approved Edit Job
              </Button>
              <Button size="sm" onClick={async () => {
                const res = await editStudioApi.repurposeShorts(projectId, { count: 3, aspectRatio: '9:16' });
                setShortsCandidates(res.candidates || []);
              }}>
                Find Best Shorts Clips
              </Button>
            </div>
          </div>

          {latestJob && (
            <div className="rounded-lg border border-line bg-bg p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[12px]">{latestJob.id} · {latestJob.progress_pct}%</span>
                <Badge tone={latestJob.status === 'verified_draft' ? 'success' : latestJob.status === 'failed' ? 'danger' : 'info'}>
                  {latestJob.status}
                </Badge>
              </div>
              {latestJob.status === 'verified_draft' && latestJob.downloadUrl && (
                <video controls className="w-full max-w-md rounded-lg border border-line" src={latestJob.downloadUrl} />
              )}
              {latestJob.editorialQa?.checks && (
                <QACheckList
                  checks={(latestJob.editorialQa.checks as any[]).map((c: any, idx: number) => ({
                    key: String(c.name || idx),
                    label: String(c.name || `Check ${idx + 1}`).replace(/_/g, ' '),
                    pass: Boolean(c.pass),
                    detail: String(c.detail ?? ''),
                  }))}
                />
              )}
            </div>
          )}

          {shortsCandidates.length > 0 && (
            <div className="rounded border border-line p-3 space-y-2 text-[12px]">
              <div className="font-semibold">Top Repurpose Short Candidates</div>
              {shortsCandidates.map((s) => (
                <div key={s.id} className="rounded bg-bg p-2">
                  <span className="font-medium">{s.title}</span> [{s.inSec}s–{s.outSec}s] · score {s.score} · {s.reason}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }

  if (mode === 'timeline') {
    const inspectedClip = activeClips.find((c) => c.id === inspectedClipId) || activeClips[0] || null;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold">Scene Inspector & AI Assistant</h3>
            <div className="text-[12px] text-muted">
              Select scenes on the left, inspect details, then describe changes to the AI Assistant on the right. Zero drag-and-drop manual timeline editing required.
            </div>
          </div>
          {tlData?.timeline && (
            <div className="flex gap-2">
              <Button size="sm" onClick={async () => { await editStudioApi.undoTimeline(tlData.timeline.id); await loadAll(); }}>Undo</Button>
              <Button size="sm" onClick={async () => { await editStudioApi.redoTimeline(tlData.timeline.id); await loadAll(); }}>Redo</Button>
            </div>
          )}
        </div>

        {!activeRev ? (
          <Card className="p-4">
            <Alert tone="info" title="No Timeline Revision Yet">
              Execute and verify your initial draft render first to inspect and select scenes on the timeline.
            </Alert>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            {/* Left column: Scene list + Inspector detail */}
            <div className="space-y-4">
              <Card className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[12.5px] font-semibold">Scenes</div>
                  <div className="text-[11.5px] font-mono text-muted">
                    v{activeRev.revision_number} · {(tlData.timeline.duration_ms / 1000).toFixed(2)}s · {activeRev.edit_source}
                  </div>
                </div>
                <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                  {activeClips.map((c) => {
                    const selected = selectedClips.includes(c.id);
                    const isInspected = inspectedClip?.id === c.id;
                    return (
                      <div
                        key={c.id}
                        className={`flex items-center justify-between rounded border p-2.5 text-[12px] cursor-pointer ${isInspected ? 'border-accent bg-accent/10' : selected ? 'border-accent/60 bg-accent/5' : 'border-line bg-bg hover:bg-hover'}`}
                        onClick={() => setInspectedClipId(c.id)}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selected}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setSelectedClips((prev) => (e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)))
                            }
                          />
                          <span className="font-medium">{c.label}</span>
                          <span className="font-mono text-[11px] text-muted">
                            [{(c.timelineStartMs / 1000).toFixed(2)}s–{(c.timelineEndMs / 1000).toFixed(2)}s] · speed {c.speedFactor}x
                          </span>
                        </div>
                        <Badge tone="neutral">{c.trackId}</Badge>
                      </div>
                    );
                  })}
                </div>
              </Card>

              <Card className="p-4 space-y-2.5">
                <div className="text-[12.5px] font-semibold">Scene Inspector</div>
                {inspectedClip ? (
                  <div className="grid grid-cols-2 gap-2 text-[12px]">
                    <div className="rounded border border-line p-2.5">
                      <div className="text-[11px] text-muted">Clip</div>
                      <div className="font-medium truncate">{inspectedClip.label}</div>
                    </div>
                    <div className="rounded border border-line p-2.5">
                      <div className="text-[11px] text-muted">Track</div>
                      <div className="font-medium">{inspectedClip.trackId}</div>
                    </div>
                    <div className="rounded border border-line p-2.5">
                      <div className="text-[11px] text-muted">Timeline Range</div>
                      <div className="font-mono font-medium">
                        {(inspectedClip.timelineStartMs / 1000).toFixed(2)}s – {(inspectedClip.timelineEndMs / 1000).toFixed(2)}s
                      </div>
                    </div>
                    <div className="rounded border border-line p-2.5">
                      <div className="text-[11px] text-muted">Speed Factor</div>
                      <div className="font-medium">{inspectedClip.speedFactor}x</div>
                    </div>
                    {inspectedClip.sourceStartMs !== undefined && (
                      <div className="rounded border border-line p-2.5">
                        <div className="text-[11px] text-muted">Source Range</div>
                        <div className="font-mono font-medium">
                          {(inspectedClip.sourceStartMs / 1000).toFixed(2)}s – {(inspectedClip.sourceEndMs / 1000).toFixed(2)}s
                        </div>
                      </div>
                    )}
                    {inspectedClip.id && (
                      <div className="rounded border border-line p-2.5">
                        <div className="text-[11px] text-muted">Clip ID</div>
                        <div className="font-mono truncate text-[11px]">{inspectedClip.id}</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-[12px] text-muted">Select a scene to inspect its details.</div>
                )}
                <div className="grid gap-2 sm:grid-cols-2 pt-1">
                  <Field label="Optional Range Start (s)">
                    <Input value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} placeholder="e.g. 0" />
                  </Field>
                  <Field label="Optional Range End (s)">
                    <Input value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} placeholder="e.g. 3.5" />
                  </Field>
                </div>
              </Card>
            </div>

            {/* Right column: Persistent AI Assistant panel */}
            <Card className="p-4 space-y-3 lg:sticky lg:top-4 lg:self-start">
              <div className="text-[12.5px] font-semibold">AI Assistant</div>
              <div className="text-[11.5px] text-muted">
                {selectedClips.length > 0
                  ? `${selectedClips.length} scene${selectedClips.length > 1 ? 's' : ''} selected`
                  : 'No scenes selected — instruction will apply to the optional time range, if set.'}
              </div>
              <Field label="Conversational Modification Request">
                <Textarea rows={3} value={editInstruction} onChange={(e) => setEditInstruction(e.target.value)} />
              </Field>
              <Button variant="primary" size="sm" loading={busy} onClick={handleProposeTimelineEdit} className="w-full">
                Propose Targeted Edit
              </Button>

              {activeProposals.length > 0 && (
                <div className="space-y-2 border-t border-line pt-3">
                  <div className="text-[12.5px] font-semibold">Edit Proposals & Reversible Patches</div>
                  <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                    {activeProposals.map((p) => (
                      <div key={p.id} className="rounded border border-line bg-bg p-2.5 text-[12px] space-y-1.5">
                        <div className="font-medium">{p.instruction}</div>
                        <div className="text-[11px] text-muted">
                          Status: {p.status} · Dirty DAG Nodes: {parseJ<string[]>(p.estimated_affected_nodes_json, []).length}
                        </div>
                        {p.status === 'proposed' && (
                          <Button size="sm" variant="primary" loading={busy} onClick={() => handleApplyProposal(p.id)} className="w-full">
                            Apply & Selectively Re-Render
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <h3 className="text-[14px] font-semibold">Platform-Specific Multi-Format Exports (9 Platforms)</h3>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Platform Target">
            <Select value={platform} onChange={(e) => setPlatform(e.target.value)}>
              {(exportsData?.platforms || []).map((pl: any) => (
                <option key={pl.platform} value={pl.platform}>
                  {pl.platform} ({pl.aspectRatio} · {pl.resolution})
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="primary"
            size="sm"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await editStudioApi.createExport(projectId, { platform });
                push({ title: `Exported & QA-verified ${platform} version`, tone: 'success' });
                await loadAll();
              } catch (err: any) {
                push({ title: err?.message || 'Export failed', tone: 'error' });
              } finally {
                setBusy(false);
              }
            }}
          >
            Render Platform Export
          </Button>
        </div>

        <div className="space-y-2">
          {(exportsData?.exports || []).map((e: any) => (
            <div key={e.id} className="rounded border border-line bg-bg p-2.5 text-[12px] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-medium">{e.platform} · {e.aspect_ratio} ({e.resolution})</div>
                <div className="font-mono text-[11px] text-muted">SHA-256: {String(e.output_checksum).slice(0, 20)}…</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={e.status === 'completed' ? 'success' : 'danger'}>{e.status}</Badge>
                {e.downloadUrl && (
                  <a href={e.downloadUrl} target="_blank" rel="noreferrer" className="text-accent underline font-medium">
                    Download MP4
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
