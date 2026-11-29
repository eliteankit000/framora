import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Field, Input, Select, Textarea, useToast } from '../ui';
import { createStudioApi } from '../../lib/create-mode-api';

function safeJson<T>(v: unknown, fb: T): T {
  if (v === null || v === undefined) return fb;
  if (typeof v === 'string') {
    try { return JSON.parse(v) as T; } catch { return fb; }
  }
  return v as T;
}

export function ScriptVoiceoverPanel({ projectId, mode }: { projectId: string; mode: 'script' | 'voiceover' }) {
  const { push } = useToast();
  const [stylesData, setStylesData] = useState<{ catalog: any[]; durationPresets: any[]; profiles: any[] }>({
    catalog: [],
    durationPresets: [],
    profiles: [],
  });
  const [scriptsData, setScriptsData] = useState<{ scripts: any[]; revisions: any[]; approvals: any[] }>({
    scripts: [],
    revisions: [],
    approvals: [],
  });
  const [topic, setTopic] = useState('');
  const [writingStyle, setWritingStyle] = useState('educational_explainer');
  const [durationSec, setDurationSec] = useState(60);
  const [composerInstr, setComposerInstr] = useState('');
  const [previewDiff, setPreviewDiff] = useState<any[] | null>(null);
  const [editingSegments, setEditingSegments] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  // Voiceover states
  const [models, setModels] = useState<any[]>([]);
  const [voicesInfo, setVoicesInfo] = useState<{ configured: boolean; voices: any[]; message?: string }>({ configured: false, voices: [] });
  const [voSessions, setVoSessions] = useState<any[]>([]);
  const [selectedModelId, setSelectedModelId] = useState('eleven_multilingual_v2');
  const [selectedVoiceId, setSelectedVoiceId] = useState('');

  const activeScript = scriptsData.scripts[0] || null;
  const scriptRevs = activeScript
    ? scriptsData.revisions.filter((r) => r.script_id === activeScript.id)
    : [];
  const latestRev = scriptRevs[0] || null;

  const loadAll = async () => {
    const ws = await createStudioApi.listWritingStyles();
    setStylesData(ws);
    if (projectId) {
      const sc = await createStudioApi.listScripts(projectId);
      setScriptsData(sc);
      const rev = sc.revisions.find((r: any) => r.script_id === sc.scripts[0]?.id) || sc.revisions[0];
      if (rev) setEditingSegments(safeJson<any[]>(rev.segments_json, []));

      const [m, v, vo] = await Promise.all([
        createStudioApi.getVoiceModels(),
        createStudioApi.listVoices(),
        createStudioApi.listVoiceoverSessions(projectId),
      ]);
      setModels(m.models);
      setVoicesInfo(v);
      setVoSessions(vo.sessions);
      if (!selectedVoiceId && v.voices[0]) setSelectedVoiceId(v.voices[0].voiceId);
    }
  };

  useEffect(() => { loadAll().catch(() => {}); }, [projectId]);

  const handleGenerateScript = async () => {
    if (!projectId) { push({ title: 'Create or select a project first', tone: 'error' }); return; }
    if (!topic.trim()) return;
    setBusy(true);
    try {
      const out = await createStudioApi.generateScript({
        projectId,
        topic: topic.trim(),
        writingDirection: writingStyle,
        targetDurationSec: durationSec,
      });
      await loadAll();
      push({ title: `Script generated (${out.generationMode})`, tone: 'success' });
    } catch (e: any) {
      push({ title: e?.message || 'Script generation failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'script') {
    const qa = safeJson<any>(latestRev?.qa_report_json, null);
    return (
      <div className="space-y-4">
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">Writing Style & Structured Script Generator</h2>
            <Badge tone="accent">14 Styles + WPM Calibration</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Writing Style">
              <Select value={writingStyle} onChange={(e) => setWritingStyle(e.target.value)}>
                {stylesData.catalog.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Target Duration Preset">
              <Select value={String(durationSec)} onChange={(e) => setDurationSec(Number(e.target.value))}>
                {stylesData.durationPresets.map((d) => <option key={d.id} value={d.seconds}>{d.label} ({d.category})</option>)}
              </Select>
            </Field>
            <Field label="Topic / Prompt">
              <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Write a documentary or explainer script..." />
            </Field>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] text-muted">Do you have a reference script whose style you like? Paste or configure styles anytime without blocking generation.</span>
            <Button variant="primary" loading={busy} disabled={!topic.trim() || !projectId} onClick={handleGenerateScript}>
              Generate Structured Script
            </Button>
          </div>
        </Card>

        {activeScript && latestRev && (
          <Card className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14.5px] font-semibold text-ink">{activeScript.title} · Rev #{latestRev.revision_number}</h3>
                <div className="text-[12px] text-muted">
                  Words: {latestRev.actual_word_count} / {latestRev.target_word_count} · Est spoken: {latestRev.estimated_duration_sec}s @ {latestRev.expected_wpm} WPM
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={latestRev.qa_status === 'PASS' ? 'success' : latestRev.qa_status === 'BLOCKED' ? 'danger' : 'warn'}>
                  QA: {latestRev.qa_status}
                </Badge>
                <Badge tone={latestRev.is_approved ? 'success' : 'neutral'}>
                  {latestRev.is_approved ? 'Hash Approved' : 'Draft'}
                </Badge>
              </div>
            </div>

            <div className="space-y-2.5">
              {editingSegments.map((seg, idx) => (
                <div key={seg.id} className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold uppercase tracking-wide text-accent">{idx + 1}. {seg.type}</span>
                    <div className="flex items-center gap-2 text-[11.5px] text-muted">
                      <span>{seg.wordCount}w · ~{seg.estimatedDurationSec}s</span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingSegments((prev) => prev.map((x) => (x.id === seg.id ? { ...x, locked: !x.locked } : x)));
                        }}
                      >
                        {seg.locked ? 'Unlock' : 'Lock'}
                      </Button>
                    </div>
                  </div>
                  <Textarea
                    rows={2}
                    disabled={Boolean(seg.locked)}
                    value={seg.text}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditingSegments((prev) => prev.map((x) => (x.id === seg.id ? { ...x, text: val } : x)));
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                loading={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await createStudioApi.addScriptRevision(activeScript.id, {
                      segments: editingSegments,
                      lockedSegmentIds: editingSegments.filter((s) => s.locked).map((s) => s.id),
                      editSummary: 'Manual segment revision from Script Studio',
                    });
                    await loadAll();
                    push({ title: 'Saved new script revision', tone: 'success' });
                  } catch (e: any) {
                    push({ title: e?.message || 'Save failed', tone: 'error' });
                  } finally { setBusy(false); }
                }}
              >
                Save Revision
              </Button>
              {!latestRev.is_approved && (
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={latestRev.qa_status === 'BLOCKED'}
                  onClick={async () => {
                    await createStudioApi.approveScript(activeScript.id, {
                      revisionId: latestRev.id,
                      contentHash: latestRev.content_hash,
                    });
                    await loadAll();
                    push({ title: 'Script revision approved cleanly', tone: 'success' });
                  }}
                >
                  Approve Revision Hash
                </Button>
              )}
              {scriptRevs.length > 1 && (
                <Button
                  variant="secondary"
                  onClick={async () => {
                    const older = scriptRevs[1];
                    await createStudioApi.addScriptRevision(activeScript.id, {
                      segments: safeJson<any[]>(older.segments_json, []),
                      editSource: 'restore',
                      editSummary: `Undo to Rev #${older.revision_number}`,
                    });
                    await loadAll();
                    push({ title: `Restored Rev #${older.revision_number}`, tone: 'info' });
                  }}
                >
                  Undo to Rev #{scriptRevs[1].revision_number}
                </Button>
              )}
            </div>

            <div className="border-t border-line pt-3 space-y-2">
              <div className="text-[12.5px] font-medium text-ink">Chat-Controlled Script Patch</div>
              <div className="flex gap-2">
                <Input
                  value={composerInstr}
                  onChange={(e) => setComposerInstr(e.target.value)}
                  placeholder="e.g. Change the hook to a question, or shorten paragraphs..."
                />
                <Button
                  variant="secondary"
                  disabled={!composerInstr.trim()}
                  onClick={async () => {
                    const res = await createStudioApi.composerEditScript(activeScript.id, { instruction: composerInstr, apply: false });
                    setPreviewDiff(res.previewDiff);
                  }}
                >
                  Preview Diff
                </Button>
                {previewDiff && (
                  <Button
                    variant="primary"
                    onClick={async () => {
                      await createStudioApi.composerEditScript(activeScript.id, { instruction: composerInstr, apply: true });
                      setPreviewDiff(null);
                      setComposerInstr('');
                      await loadAll();
                      push({ title: 'Applied Composer script patch', tone: 'success' });
                    }}
                  >
                    Apply Patch
                  </Button>
                )}
              </div>
              {previewDiff && (
                <div className="rounded border border-line bg-canvas p-2.5 text-[12px] space-y-1">
                  {previewDiff.filter((d) => d.changed).map((d) => (
                    <div key={d.segmentId}>
                      <strong>{d.type}:</strong> <span className="text-muted line-through">{d.before}</span> → <span className="text-ink">{d.after}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {qa?.checks && (
              <div className="grid gap-2 pt-2 sm:grid-cols-3">
                {qa.checks.map((c: any) => (
                  <div key={c.dimension} className="rounded border border-line bg-canvas p-2 text-[11.5px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold capitalize text-ink">{c.dimension}</span>
                      <Badge tone={c.status === 'PASS' ? 'success' : c.status === 'BLOCKED' ? 'danger' : 'warn'}>{c.status}</Badge>
                    </div>
                    <div className="text-muted mt-1">{c.findings?.[0]}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    );
  }

  // VOICEOVER STUDIO VIEW
  const activeModel = models.find((m) => m.modelId === selectedModelId) || models[0];
  const latestVo = voSessions[0] || null;
  const voSegments = safeJson<any[]>(latestVo?.segments_json, []);

  return (
    <div className="space-y-4">
      {!voicesInfo.configured && (
        <Alert tone="warn" title="ElevenLabs Credentials Not Configured">
          {voicesInfo.message || 'ELEVENLABS_API_KEY is absent; live ElevenLabs synthesis is blocked until configured or verified voice audio is uploaded.'}
        </Alert>
      )}

      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-ink">Voiceover Studio & Capability Registry</h2>
          <Badge tone={latestRev?.is_approved ? 'success' : 'warn'}>
            {latestRev?.is_approved ? `Approved Script Rev #${latestRev.revision_number}` : 'Requires Approved Script Revision'}
          </Badge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="ElevenLabs Model">
            <Select value={selectedModelId} onChange={(e) => setSelectedModelId(e.target.value)}>
              {models.map((m) => <option key={m.modelId} value={m.modelId}>{m.label}</option>)}
            </Select>
          </Field>
          <Field label="Voice Selection">
            <Select value={selectedVoiceId} onChange={(e) => setSelectedVoiceId(e.target.value)} disabled={!voicesInfo.configured}>
              <option value="">{voicesInfo.configured ? 'Select voice...' : 'No live voices (unconfigured)'}</option>
              {voicesInfo.voices.map((v) => <option key={v.voiceId} value={v.voiceId}>{v.name} ({v.language})</option>)}
            </Select>
          </Field>
        </div>

        {activeModel && (
          <div className="flex flex-wrap gap-1.5 text-[11.5px]">
            <Badge tone="neutral">Speed: {activeModel.supportsSpeed ? 'Supported' : 'Hidden'}</Badge>
            <Badge tone="neutral">Style Exaggeration: {activeModel.supportsStyle ? 'Supported' : 'Hidden'}</Badge>
            <Badge tone="neutral">Pronunciation Dict: {activeModel.supportsPronunciationDict ? 'Supported' : 'Hidden'}</Badge>
            <Badge tone="neutral">Audio Tags: {activeModel.supportsAudioTags ? 'Supported' : 'Hidden'}</Badge>
          </div>
        )}

        <Button
          variant="primary"
          disabled={!latestRev?.is_approved}
          onClick={async () => {
            try {
              await createStudioApi.createVoiceoverSession({
                projectId,
                scriptId: activeScript.id,
                scriptRevisionId: latestRev.id,
                modelId: selectedModelId,
                voiceId: selectedVoiceId,
              });
              await loadAll();
              push({ title: 'Created Voiceover Session bound to approved script hash', tone: 'success' });
            } catch (e: any) {
              push({ title: e?.message || 'Cannot create voiceover session', tone: 'error' });
            }
          }}
        >
          Initialize Voiceover Session
        </Button>
      </Card>

      {latestVo && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[14px] text-ink">Session {latestVo.id} · Measured: {latestVo.measured_duration_sec}s</span>
            <Badge tone={latestVo.status === 'approved' ? 'success' : latestVo.status === 'blocked' ? 'danger' : 'info'}>
              {latestVo.status} / QA {latestVo.qa_status}
            </Badge>
          </div>
          <div className="space-y-2">
            {voSegments.map((s) => (
              <div key={s.segmentId} className="rounded border border-line bg-canvas p-2.5 flex items-center justify-between gap-2 text-[12px]">
                <div>
                  <div className="font-medium text-ink">{s.text.slice(0, 120)}</div>
                  <div className="text-muted">Delivery: {s.delivery} · Est {s.estimatedDurationSec}s · Measured {s.measuredDurationSec}s</div>
                </div>
                <Badge tone={s.status === 'ready' ? 'success' : s.status === 'blocked' ? 'danger' : 'neutral'}>{s.status}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
