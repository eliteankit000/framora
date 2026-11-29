import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Field, Input, Select, useToast } from '../ui';
import { createStudioApi } from '../../lib/create-mode-api';

function safeJson<T>(v: unknown, fb: T): T {
  if (v === null || v === undefined) return fb;
  if (typeof v === 'string') {
    try { return JSON.parse(v) as T; } catch { return fb; }
  }
  return v as T;
}

export function VisualsAssetsPanel({ projectId }: { projectId: string }) {
  const { push } = useToast();
  const [visuals, setVisuals] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [characters, setCharacters] = useState<any[]>([]);
  const [styleName, setStyleName] = useState('');
  const [appMode, setAppMode] = useState('enhanced_cinematic');
  const [rightsOk, setRightsOk] = useState(false);
  const [charName, setCharName] = useState('');
  const [catFilter, setCatFilter] = useState('');

  const load = async () => {
    const [vs, as, ch] = await Promise.all([
      createStudioApi.listVisualStyles(),
      createStudioApi.listAssets(projectId || undefined, catFilter || undefined),
      createStudioApi.listCharacters(),
    ]);
    setVisuals(vs.profiles);
    setAssets(as.assets);
    setCharacters(ch.characters);
  };

  useEffect(() => { load().catch(() => {}); }, [projectId, catFilter]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 space-y-3">
          <h2 className="text-[15px] font-semibold text-ink">Visual Reference Profile ({visuals.length})</h2>
          <Field label="Profile Name">
            <Input value={styleName} onChange={(e) => setStyleName(e.target.value)} placeholder="e.g. Studio Editorial Look" />
          </Field>
          <Field label="Application Approach">
            <Select value={appMode} onChange={(e) => setAppMode(e.target.value)}>
              <option value="faithful">Faithful broad creative direction</option>
              <option value="enhanced_cinematic">Enhanced cinematic interpretation</option>
              <option value="original_framora">Original FRAMORA interpretation</option>
            </Select>
          </Field>
          <label className="flex items-center gap-2 text-[12.5px] text-ink">
            <input type="checkbox" checked={rightsOk} onChange={(e) => setRightsOk(e.target.checked)} />
            I confirm rights/authorization to use referenced styles cleanly (no copied copyrighted footage)
          </label>
          <Button
            variant="primary"
            disabled={!styleName.trim() || !rightsOk}
            onClick={async () => {
              await createStudioApi.createVisualStyle({
                projectId: projectId || null,
                name: styleName.trim(),
                applicationMode: appMode,
                rightsConfirmed: rightsOk,
              });
              setStyleName('');
              await load();
              push({ title: 'Visual style profile generated', tone: 'success' });
            }}
          >
            Create Visual Style Profile
          </Button>
        </Card>

        <Card className="p-4 space-y-3">
          <h2 className="text-[15px] font-semibold text-ink">Canonical Reusable Characters ({characters.length})</h2>
          <div className="flex gap-2">
            <Input value={charName} onChange={(e) => setCharName(e.target.value)} placeholder="Character name (e.g. Alex Host)" />
            <Button
              variant="secondary"
              disabled={!charName.trim()}
              onClick={async () => {
                await createStudioApi.upsertCharacter({
                  projectId: projectId || null,
                  name: charName.trim(),
                  appearance: { style: 'clean_vector_2d', silhouette: 'expressive_host' },
                  approve: true,
                });
                setCharName('');
                await load();
                push({ title: 'Approved canonical character saved', tone: 'success' });
              }}
            >
              Add & Approve
            </Button>
          </div>
          <div className="space-y-1.5 text-[12px]">
            {characters.map((c) => (
              <div key={c.id} className="rounded border border-line bg-canvas p-2 flex items-center justify-between">
                <span className="font-medium text-ink">{c.name}</span>
                <Badge tone={c.status === 'approved' ? 'success' : 'neutral'}>{c.status} · {c.revisions?.length || 1} rev</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-ink">Project Asset Library ({assets.length})</h3>
          <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
            <option value="">All Categories</option>
            {['characters', 'backgrounds', 'images', 'videos', 'voiceovers', 'music', 'sound_effects', 'fonts', 'logos', 'illustrations', 'overlays'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5 text-[12px]">
          {assets.map((a) => (
            <div key={a.id} className="rounded border border-line bg-canvas p-2 flex items-center justify-between">
              <div>
                <span className="font-medium text-ink">{a.display_name || a.original_name}</span>
                <span className="text-muted ml-2">SHA: {String(a.checksum || '').slice(0, 12)}</span>
              </div>
              <Badge tone="neutral">{a.category || a.kind}</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function StoryboardGraphPanel({ projectId }: { projectId: string }) {
  const { push } = useToast();
  const [storyboards, setStoryboards] = useState<any[]>([]);
  const [revisions, setRevisions] = useState<any[]>([]);
  const [compiledGraph, setCompiledGraph] = useState<any>(null);
  const [patchPrompt, setPatchPrompt] = useState('');

  const load = async () => {
    if (!projectId) return;
    const res = await createStudioApi.listStoryboards(projectId);
    setStoryboards(res.storyboards);
    setRevisions(res.revisions);
  };

  useEffect(() => { load().catch(() => {}); }, [projectId]);

  const activeSb = storyboards[0] || null;
  const activeRev = activeSb ? revisions.find((r) => r.id === activeSb.current_revision_id) || revisions[0] : null;
  const hierarchy = safeJson<any>(activeRev?.hierarchy_json, null);

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-ink">Storyboard Studio & Deterministic DAG</h2>
          <div className="flex gap-2">
            <Button
              variant="primary"
              disabled={!projectId}
              onClick={async () => {
                await createStudioApi.generateStoryboard({ projectId });
                await load();
                push({ title: 'Storyboard & Schema v2 Plan generated', tone: 'success' });
              }}
            >
              Generate Storyboard
            </Button>
            {activeSb && (
              <>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    const ap = await createStudioApi.approveStoryboard(activeSb.id);
                    const gr = await createStudioApi.compileGraph({
                      projectId,
                      storyboardRevisionId: activeRev?.id,
                      planRevisionId: ap.planRevisionId,
                      planApprovalId: ap.approvalId,
                      planHash: ap.planHash,
                    });
                    setCompiledGraph(gr);
                    await load();
                    push({ title: 'Storyboard hash-approved & Production Graph compiled', tone: 'success' });
                  }}
                >
                  Approve & Compile DAG
                </Button>
              </>
            )}
          </div>
        </div>

        {hierarchy && (
          <div className="space-y-2">
            <div className="text-[12.5px] text-muted">
              {hierarchy.videoTitle} · {hierarchy.aspectRatio} · Total {hierarchy.totalDurationSec}s · Status: <strong>{activeSb.status}</strong>
            </div>
            {hierarchy.sequences?.flatMap((seq: any) => seq.scenes).map((scn: any) => (
              <div key={scn.id} className="rounded border border-line bg-canvas p-3 text-[12px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">{scn.title}</span>
                  <Badge tone="neutral">{scn.durationSec}s · {scn.transition}</Badge>
                </div>
                <div className="text-muted">{scn.narrationText}</div>
              </div>
            ))}
            <div className="flex gap-2 pt-2">
              <Input value={patchPrompt} onChange={(e) => setPatchPrompt(e.target.value)} placeholder="e.g. Make Scene 1 more dramatic..." />
              <Button
                variant="secondary"
                disabled={!patchPrompt.trim() || !activeSb}
                onClick={async () => {
                  await createStudioApi.composerPatchStoryboard(activeSb.id, { instruction: patchPrompt.trim(), apply: true });
                  setPatchPrompt('');
                  await load();
                  push({ title: 'Applied storyboard patch', tone: 'success' });
                }}
              >
                Patch Storyboard
              </Button>
            </div>
          </div>
        )}
      </Card>

      {compiledGraph && (
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-ink">Compiled Production Graph {compiledGraph.graphId}</h3>
            <Badge tone="info">{compiledGraph.nodes.length} DAG Nodes · Cache Hits {compiledGraph.cacheHits}</Badge>
          </div>
          <div className="text-[12px] text-muted">Execution order verified acyclic ({compiledGraph.executionOrder.length} steps).</div>
        </Card>
      )}
    </div>
  );
}

export function RenderTimelineExportsPanel({ projectId, view }: { projectId: string; view: 'render' | 'exports' }) {
  const { push } = useToast();
  const [monitor, setMonitor] = useState<any>(null);
  const [timelines, setTimelines] = useState<any[]>([]);
  const [timelineRevs, setTimelineRevs] = useState<any[]>([]);
  const [patchInstr, setPatchInstr] = useState('');
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [exportsList, setExportsList] = useState<any[]>([]);
  const [targetPlatform, setTargetPlatform] = useState('youtube_shorts');

  const refresh = async () => {
    if (!projectId) return;
    const [mon, tm, ps, ex] = await Promise.all([
      createStudioApi.getRenderMonitor(projectId),
      createStudioApi.listTimelines(projectId),
      createStudioApi.listPlatformSpecs(),
      createStudioApi.listExports(projectId),
    ]);
    setMonitor(mon);
    setTimelines(tm.timelines);
    setTimelineRevs(tm.revisions);
    setPlatforms(ps.platforms);
    setExportsList(ex.exports);
  };

  useEffect(() => { refresh().catch(() => {}); }, [projectId]);

  if (view === 'render') {
    const activeTimeline = timelines[0] || null;
    const activeRev = activeTimeline
      ? timelineRevs.find((r) => r.id === activeTimeline.current_revision_id) || timelineRevs[0]
      : null;
    const tracks = safeJson<any[]>(activeRev?.tracks_json, []);
    const clips = safeJson<any[]>(activeRev?.clips_json, []);

    return (
      <div className="space-y-4">
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-ink">Live Render Monitor & Preflight</h2>
            <Badge tone="info">{monitor?.telemetry?.status || 'idle'} ({monitor?.telemetry?.progressPct ?? 0}%)</Badge>
          </div>
          <p className="text-[12px] text-muted">{monitor?.telemetry?.note}</p>
        </Card>

        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-ink">Multi-Track Non-Destructive Timeline ({tracks.length} tracks · {clips.length} clips)</h3>
            {!activeTimeline && (
              <Button
                size="sm"
                variant="primary"
                disabled={!projectId}
                onClick={async () => {
                  await createStudioApi.initializeTimeline({ projectId });
                  await refresh();
                  push({ title: 'Initialized multi-track timeline', tone: 'success' });
                }}
              >
                Initialize Timeline
              </Button>
            )}
          </div>
          {activeTimeline && (
            <div className="space-y-2">
              {tracks.map((trk) => (
                <div key={trk.id} className="rounded border border-line bg-canvas p-2 text-[12px]">
                  <div className="font-medium text-ink">{trk.name} ({trk.category})</div>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {clips.filter((c) => c.trackId === trk.id).map((c) => (
                      <Badge key={c.id} tone="neutral">{c.label} ({((c.endMs - c.startMs) / 1000).toFixed(1)}s)</Badge>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex gap-2 pt-2">
                <Input value={patchInstr} onChange={(e) => setPatchInstr(e.target.value)} placeholder="e.g. Make video clips warmer and reduce transition duration..." />
                <Button
                  variant="secondary"
                  disabled={!patchInstr.trim()}
                  onClick={async () => {
                    await createStudioApi.composerPatchTimeline(activeTimeline.id, { instruction: patchInstr, apply: true });
                    setPatchInstr('');
                    await refresh();
                    push({ title: 'Applied timeline patch + selective DAG check', tone: 'success' });
                  }}
                >
                  Apply Timeline Edit
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Platform-Adapted Social Exports ({exportsList.length})</h2>
        <Badge tone="neutral">Smart crop/reframe · Safe zones · Private download</Badge>
      </div>
      <div className="flex gap-2">
        <Select value={targetPlatform} onChange={(e) => setTargetPlatform(e.target.value)}>
          {platforms.map((p) => (
            <option key={p.platform} value={p.platform}>{p.platform} ({p.aspectRatio} · {p.resolution})</option>
          ))}
        </Select>
        <Button
          variant="primary"
          disabled={!projectId}
          onClick={async () => {
            await createStudioApi.createExport({ projectId, platform: targetPlatform });
            await refresh();
            push({ title: `Prepared ${targetPlatform} export variant`, tone: 'success' });
          }}
        >
          Create Export Variant
        </Button>
      </div>
      <div className="space-y-2 text-[12px]">
        {exportsList.map((ex) => (
          <div key={ex.id} className="rounded border border-line bg-canvas p-2.5 flex items-center justify-between">
            <div>
              <div className="font-semibold text-ink">{ex.platform} · {ex.aspect_ratio} ({ex.resolution})</div>
              <div className="text-muted">Spec v{ex.config_version} · {ex.output_checksum ? `SHA256 ${ex.output_checksum.slice(0, 14)}` : 'Awaiting rendered video source'}</div>
            </div>
            <Badge tone={ex.status === 'completed' ? 'success' : ex.status === 'failed' ? 'danger' : 'info'}>{ex.status}</Badge>
          </div>
        ))}
      </div>
    </Card>
  );
}
