import { useEffect, useState } from 'react';
import {
  Alert, Badge, Button, Card, Field, Input, Select, Switch, Textarea, useToast,
} from '../ui';
import { FileDrop } from '../shared';
import { workspaceApi, editStudioApi } from '../../lib/api';

function parseJ<T>(v: unknown, fb: T): T {
  if (v === null || v === undefined) return fb;
  if (typeof v === 'string') {
    try { return JSON.parse(v) as T; } catch { return fb; }
  }
  return v as T;
}

export function MediaIntelligencePanel({
  projectId,
  onChanged,
}: {
  projectId: string;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<{ media: any[]; segments: any[]; transcripts: any[] }>({ media: [], segments: [], transcripts: [] });
  const [uploadRole, setUploadRole] = useState('raw_footage');
  const [busy, setBusy] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [searchMatches, setSearchMatches] = useState<any[]>([]);
  const [transcriptAssetId, setTranscriptAssetId] = useState('');
  const [transcriptText, setTranscriptText] = useState('');
  const { push } = useToast();

  const load = async () => {
    if (!projectId) return;
    const res = await editStudioApi.listMedia(projectId);
    setData(res);
    if (!transcriptAssetId && res.media.length > 0) setTranscriptAssetId(res.media[0].asset_id);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [projectId]);

  const handleUpload = async (file: File) => {
    if (!projectId) return push({ title: 'Create or open a project first', tone: 'error' });
    setBusy(true);
    try {
      const storageKind = uploadRole === 'reference_video'
        ? 'reference_video'
        : uploadRole === 'reference_image' || uploadRole === 'image_graphic' || uploadRole === 'logo_watermark'
          ? 'reference_image'
          : uploadRole === 'voiceover' || uploadRole === 'music'
            ? 'voiceover'
            : 'broll';
      const up = await workspaceApi.uploadAsset(file, { projectId, kind: storageKind });
      await editStudioApi.registerMedia(projectId, {
        assetId: up.asset.id,
        mediaRole: uploadRole,
        sourceOrigin: uploadRole === 'flattened_video' ? 'flattened_import' : 'uploaded',
        rightsConfirmed: true,
      });
      push({ title: `Uploaded ${file.name} (${uploadRole})`, tone: 'success' });
      await load();
      onChanged?.();
    } catch (err: any) {
      push({ title: err?.message || 'Upload failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleAnalyzeAll = async () => {
    if (!projectId) return;
    setBusy(true);
    try {
      const res = await editStudioApi.analyzeMedia(projectId);
      push({ title: `Analyzed ${res.analyzed?.length ?? 0} media files with FFprobe/FFmpeg`, tone: 'success' });
      await load();
      onChanged?.();
    } catch (err: any) {
      push({ title: err?.message || 'Footage analysis failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleSearch = async () => {
    if (!projectId || !searchQ.trim()) return;
    const res = await editStudioApi.searchMedia(projectId, searchQ);
    setSearchMatches(res.matches || []);
  };

  const handleAttachTranscript = async () => {
    if (!projectId || !transcriptAssetId || !transcriptText.trim()) return;
    await editStudioApi.attachTranscript(projectId, { assetId: transcriptAssetId, fullText: transcriptText });
    setTranscriptText('');
    push({ title: 'Transcript indexed into timeline search', tone: 'success' });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 space-y-3">
          <h3 className="text-[14px] font-semibold">1. Media Intake & Asset Role Assignment</h3>
          <Field label="Asset Role">
            <Select value={uploadRole} onChange={(e) => setUploadRole(e.target.value)}>
              <option value="raw_footage">Raw Footage (A-Roll)</option>
              <option value="b_roll">B-Roll Cutaway</option>
              <option value="reference_video">Reference Video (Style Source)</option>
              <option value="reference_image">Reference Image / Palette</option>
              <option value="voiceover">Voiceover / Audio</option>
              <option value="music">Background Music</option>
              <option value="image_graphic">Graphic / Overlay</option>
              <option value="flattened_video">Flattened Imported MP4</option>
            </Select>
          </Field>
          <FileDrop
            accept="video/*,audio/*,image/*"
            label="Upload Footage, B-Roll, Audio, or Reference Video"
            hint="Non-destructive storage with MIME sniffing, SHA-256 checksum & quarantine check"
            onFile={handleUpload}
          />
          <Button variant="primary" size="sm" loading={busy} onClick={handleAnalyzeAll} disabled={!data.media.length}>
            Run Real FFprobe, Silence, Cut & Quality Analysis
          </Button>
        </Card>

        <Card className="p-4 space-y-3">
          <h3 className="text-[14px] font-semibold">2. Semantic Footage Search & Captions Index</h3>
          <div className="flex gap-2">
            <Input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search moments by spoken words, role, lighting, or 'best'..."
            />
            <Button size="sm" onClick={handleSearch}>Search</Button>
          </div>
          {searchMatches.length > 0 && (
            <div className="max-h-36 overflow-y-auto space-y-1.5 rounded border border-line bg-bg p-2 text-[11.5px]">
              {searchMatches.map((m, idx) => (
                <div key={idx} className="rounded bg-card p-2 border border-line">
                  <div className="font-medium">{m.originalName} [{m.startSec}s–{m.endSec}s] {m.isBestTake ? '★ Best Take' : ''}</div>
                  <div className="text-muted">{m.matchReason}</div>
                </div>
              ))}
            </div>
          )}
          {data.media.length > 0 && (
            <div className="space-y-2 border-t border-line pt-2">
              <div className="text-[12px] font-medium">Attach Verified Captions / Transcript Text</div>
              <Select value={transcriptAssetId} onChange={(e) => setTranscriptAssetId(e.target.value)}>
                {data.media.map((m) => (
                  <option key={m.asset_id} value={m.asset_id}>{m.original_name} ({m.media_role})</option>
                ))}
              </Select>
              <Textarea rows={2} value={transcriptText} onChange={(e) => setTranscriptText(e.target.value)} placeholder="Paste dialogue/captions for word-timed indexing..." />
              <Button size="sm" onClick={handleAttachTranscript} disabled={!transcriptText.trim()}>Index Transcript</Button>
            </div>
          )}
        </Card>
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-semibold">3. Analyzed Footage & Best-Take Segments ({data.media.length} assets, {data.segments.length} segments)</h3>
        </div>
        {data.media.map((m) => {
          const probe = parseJ<any>(m.probe_json, {});
          const silences = parseJ<any[]>(m.silence_intervals_json, []);
          const segs = data.segments.filter((s) => s.asset_id === m.asset_id);
          return (
            <div key={m.id} className="rounded-lg border border-line bg-bg p-3 space-y-2 text-[12px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium">{m.original_name}</div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="info">{m.media_role}</Badge>
                  <Badge tone={m.inspection_status === 'ready' ? 'success' : 'warn'}>{m.inspection_status}</Badge>
                  {m.is_flattened_warning && <Badge tone="warn">Flattened Video</Badge>}
                  {m.duplicate_of_asset_id && <Badge tone="warn">Duplicate Checksum</Badge>}
                </div>
              </div>
              <div className="text-muted">
                {probe.width ? `${probe.width}x${probe.height} · ${probe.duration ?? 0}s · ${probe.videoCodec || ''}` : m.subject_summary} · Camera: {m.camera_type} · Lighting: {m.lighting_quality} · Audio: {m.audio_quality} · Silences: {silences.length}
              </div>
              {m.is_flattened_warning && (
                <Alert tone="warn" title="Flattened Import Boundary">
                  Editable layer history is unavailable for flattened files. Non-destructive cuts, captions, overlays, color, and audio mix remain fully editable.
                </Alert>
              )}
              {segs.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {segs.map((s) => (
                    <Badge key={s.id} tone={s.is_best_take ? 'success' : 'neutral'}>
                      [{Number(s.start_sec).toFixed(1)}s–{Number(s.end_sec).toFixed(1)}s] {s.is_best_take ? '★ Best ' : ''}{s.segment_kind} ({s.quality_score})
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </Card>
    </div>
  );
}

export function ReferenceStyleLibraryPanel({
  projectId,
  onSelectedStyle,
}: {
  projectId: string;
  onSelectedStyle?: (styleId: string) => void;
}) {
  const [styles, setStyles] = useState<any[]>([]);
  const [media, setMedia] = useState<any[]>([]);
  const [name, setName] = useState('Fast Kinetic Reference Recipe');
  const [appMode, setAppMode] = useState('close_style_match');
  const [selectedRefAssetId, setSelectedRefAssetId] = useState('');
  const [refRole, setRefRole] = useState('rhythm');
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const { push } = useToast();

  const load = async () => {
    const sRes = await editStudioApi.listStyles(projectId || undefined);
    setStyles(sRes.styles || []);
    if (projectId) {
      const mRes = await editStudioApi.listMedia(projectId);
      setMedia(mRes.media || []);
      const refCandidate = mRes.media?.find((x: any) => x.media_role.includes('reference') || x.media_role === 'raw_footage');
      if (refCandidate && !selectedRefAssetId) setSelectedRefAssetId(refCandidate.asset_id);
    }
  };

  useEffect(() => {
    load().catch(() => {});
  }, [projectId]);

  const handleAnalyzeStyle = async () => {
    if (!selectedRefAssetId) return push({ title: 'Upload and select a reference video/image first', tone: 'error' });
    setBusy(true);
    try {
      const out = await editStudioApi.analyzeStyle({
        projectId: projectId || null,
        name,
        applicationMode: appMode,
        references: [{ assetId: selectedRefAssetId, role: refRole }],
        rightsConfirmed,
      });
      push({ title: `Saved EditingStyleRecipe "${name}"`, tone: 'success' });
      onSelectedStyle?.(out.style.id);
      setDetail(await editStudioApi.getStyle(out.style.id));
      await load();
    } catch (err: any) {
      push({ title: err?.message || 'Style analysis failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <h3 className="text-[14px] font-semibold">Analyze Reference Video & Build Custom EditingStyleRecipe</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Style Recipe Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Application Mode">
            <Select value={appMode} onChange={(e) => setAppMode(e.target.value)}>
              <option value="close_style_match">Close Style Match</option>
              <option value="enhanced_style">Enhanced Style</option>
              <option value="original_interpretation">Original Interpretation</option>
              <option value="custom_hybrid">Custom Hybrid</option>
            </Select>
          </Field>
          <Field label="Reference Asset">
            <Select value={selectedRefAssetId} onChange={(e) => setSelectedRefAssetId(e.target.value)}>
              <option value="">Select uploaded reference/media...</option>
              {media.map((m) => (
                <option key={m.asset_id} value={m.asset_id}>{m.original_name} ({m.media_role})</option>
              ))}
            </Select>
          </Field>
          <Field label="Reference Influence Role">
            <Select value={refRole} onChange={(e) => setRefRole(e.target.value)}>
              <option value="overall">Overall Pacing + Color + Audio</option>
              <option value="rhythm">Rhythm & Cut Timing</option>
              <option value="color">Color Palette & Tone</option>
              <option value="sound">Sound & Loudness</option>
              <option value="typography">Typography & Captions</option>
              <option value="transitions">Transitions</option>
            </Select>
          </Field>
        </div>
        <div className="flex items-center justify-between rounded border border-line bg-bg p-2.5">
          <div className="text-[12px]">
            Confirm rights to analyze reference styling parameters only (no reproduction of copyrighted footage or watermarks).
          </div>
          <Switch checked={rightsConfirmed} onChange={setRightsConfirmed} label="Confirm reference rights" />
        </div>
        <Button variant="primary" size="sm" loading={busy} onClick={handleAnalyzeStyle}>
          Extract Style Recipe with FFmpeg + Pillow Metrics
        </Button>
      </Card>

      <Card className="p-4 space-y-2.5">
        <h3 className="text-[14px] font-semibold">Saved Editing Style Library ({styles.length})</h3>
        {styles.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-bg p-2.5 text-[12px]">
            <div>
              <span className="font-medium">{s.name}</span>{' '}
              <Badge tone="accent">{s.application_mode}</Badge>{' '}
              {s.is_archived && <Badge tone="neutral">Archived</Badge>}
            </div>
            <div className="flex gap-1.5">
              <Button size="sm" onClick={async () => setDetail(await editStudioApi.getStyle(s.id))}>Inspect</Button>
              <Button size="sm" onClick={async () => { await editStudioApi.cloneStyle(s.id); await load(); }}>Clone</Button>
              <Button size="sm" onClick={() => { onSelectedStyle?.(s.id); push({ title: `Selected "${s.name}" for Edit Storyboard`, tone: 'success' }); }}>
                Use Style
              </Button>
            </div>
          </div>
        ))}
        {detail && (
          <div className="rounded border border-line p-3 text-[12px] space-y-1.5">
            <div className="font-semibold">Style Revisions ({detail.revisions?.length ?? 0})</div>
            {(detail.revisions || []).map((r: any) => (
              <div key={r.id} className="rounded bg-bg p-2 font-mono text-[11px]">
                v{r.revision_number} · confidence {r.confidence_score} · pacing: {JSON.stringify(parseJ(r.pacing_rules_json, {}))}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
