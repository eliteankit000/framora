import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Clapperboard,
  Film,
  Loader2,
  Redo2,
  RefreshCw,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { editStudioApi } from '../../lib/api';

export interface SceneInspectorPanelProps {
  projectId?: string;
  onToast?: (title: string, description?: string, type?: 'success' | 'info' | 'error') => void;
}

function parseJ<T>(v: unknown, fb: T): T {
  if (v === null || v === undefined) return fb;
  if (typeof v === 'string') {
    try { return JSON.parse(v) as T; } catch { return fb; }
  }
  return v as T;
}

function fmtSec(ms: number | undefined): string {
  if (ms === undefined || ms === null || Number.isNaN(ms)) return '—';
  return `${(ms / 1000).toFixed(2)}s`;
}

export const SceneInspectorPanel: React.FC<SceneInspectorPanelProps> = ({ projectId, onToast }) => {
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tlData, setTlData] = useState<any>(null);
  const [selectedClips, setSelectedClips] = useState<string[]>([]);
  const [inspectedClipId, setInspectedClipId] = useState<string | null>(null);
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [instruction, setInstruction] = useState('');

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const tl = await editStudioApi.getTimeline(projectId);
      setTlData(tl);
    } catch (err: any) {
      onToast?.('Failed to load timeline', err?.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [projectId, onToast]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const timeline = tlData?.timeline || null;
  const activeRev = tlData?.revisions?.[0] || null;
  const activeClips: any[] = activeRev ? parseJ<any[]>(activeRev.clips_json, []) : [];
  const activeProposals: any[] = tlData?.proposals || [];
  const inspectedClip = activeClips.find((c) => c.id === inspectedClipId) || activeClips[0] || null;

  const toggleClip = (id: string) => {
    setSelectedClips((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handlePropose = async () => {
    if (!timeline?.id || !instruction.trim()) return;
    setBusy(true);
    try {
      const timeRangeSec = rangeStart && rangeEnd ? { start: Number(rangeStart), end: Number(rangeEnd) } : null;
      await editStudioApi.createProposal(timeline.id, {
        instruction: instruction.trim(),
        selection: { clipIds: selectedClips, timeRangeSec },
      });
      onToast?.('Edit proposal created', 'Reversible change ready to review and apply.', 'success');
      setInstruction('');
      await load();
    } catch (err: any) {
      onToast?.('Proposal failed', err?.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async (proposalId: string) => {
    setBusy(true);
    try {
      await editStudioApi.applyProposal(proposalId, true);
      onToast?.('Proposal applied', 'Changed scenes were selectively re-rendered.', 'success');
      await load();
    } catch (err: any) {
      onToast?.('Apply failed', err?.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!timeline?.id) return;
    setBusy(true);
    try {
      await editStudioApi.undoTimeline(timeline.id);
      onToast?.('Undo complete', undefined, 'success');
      await load();
    } catch (err: any) {
      onToast?.('Undo failed', err?.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRedo = async () => {
    if (!timeline?.id) return;
    setBusy(true);
    try {
      await editStudioApi.redoTimeline(timeline.id);
      onToast?.('Redo complete', undefined, 'success');
      await load();
    } catch (err: any) {
      onToast?.('Redo failed', err?.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !tlData) {
    return (
      <div className="h-full flex items-center justify-center text-[var(--cc-muted)]">
        <Loader2 size={16} className="animate-spin mr-2" />
        <span className="text-[12.5px]">Loading timeline…</span>
      </div>
    );
  }

  if (!projectId) {
    return (
      <div className="h-full flex items-center justify-center text-[var(--cc-muted)] text-[12.5px] px-6 text-center">
        Select or start a project to inspect its scenes.
      </div>
    );
  }

  if (!activeRev) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-2 text-center px-6">
        <Clapperboard size={22} strokeWidth={1.5} style={{ color: 'var(--cc-muted)' }} />
        <div className="text-[12.5px] font-medium" style={{ color: 'var(--cc-text)' }}>No timeline revision yet</div>
        <div className="text-[11.5px]" style={{ color: 'var(--cc-muted)' }}>
          Execute and verify an initial draft render to unlock scene inspection and AI-assisted edits.
        </div>
        <button
          onClick={() => load()}
          className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium border claude-hairline-b"
          style={{ borderColor: 'var(--cc-border)', color: 'var(--cc-muted)' }}
        >
          <RefreshCw size={12} /> Refresh
        </button>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 claude-hairline-b flex items-center justify-between shrink-0">
        <div>
          <div className="text-[12.5px] font-semibold" style={{ color: 'var(--cc-text)' }}>Scene Inspector</div>
          <div className="text-[11px]" style={{ color: 'var(--cc-muted)' }}>
            v{activeRev.revision_number} · {fmtSec(timeline?.duration_ms)} · {activeRev.edit_source}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleUndo}
            disabled={busy}
            title="Undo"
            className="p-1.5 rounded-lg hover:bg-[var(--cc-card)] disabled:opacity-40"
            style={{ color: 'var(--cc-muted)' }}
          >
            <Undo2 size={14} strokeWidth={1.75} />
          </button>
          <button
            onClick={handleRedo}
            disabled={busy}
            title="Redo"
            className="p-1.5 rounded-lg hover:bg-[var(--cc-card)] disabled:opacity-40"
            style={{ color: 'var(--cc-muted)' }}
          >
            <Redo2 size={14} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto claude-scroll">
        {/* Scene list */}
        <div className="px-4 py-3 claude-hairline-b">
          <div className="text-[11.5px] font-semibold mb-2" style={{ color: 'var(--cc-text)' }}>Scenes</div>
          <div className="space-y-1.5 max-h-[280px] overflow-y-auto claude-scroll pr-1">
            {activeClips.map((c) => {
              const selected = selectedClips.includes(c.id);
              const isInspected = inspectedClip?.id === c.id;
              return (
                <div
                  key={c.id}
                  onClick={() => setInspectedClipId(c.id)}
                  className="flex items-center justify-between rounded-lg border px-2.5 py-2 text-[12px] cursor-pointer transition-colors"
                  style={{
                    borderColor: isInspected ? 'var(--cc-accent)' : 'var(--cc-border)',
                    backgroundColor: isInspected || selected ? 'var(--cc-accent-subtle)' : 'var(--cc-card)',
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={selected}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleClip(c.id)}
                    />
                    <Film size={12} strokeWidth={1.75} style={{ color: 'var(--cc-muted)' }} />
                    <span className="font-medium truncate" style={{ color: 'var(--cc-text)' }}>{c.label}</span>
                  </div>
                  <span className="font-mono text-[10.5px] shrink-0 ml-2" style={{ color: 'var(--cc-muted)' }}>
                    {fmtSec(c.timelineStartMs)}–{fmtSec(c.timelineEndMs)}
                  </span>
                </div>
              );
            })}
            {activeClips.length === 0 && (
              <div className="text-[11.5px]" style={{ color: 'var(--cc-muted)' }}>No scenes on the active timeline.</div>
            )}
          </div>
        </div>

        {/* Inspector detail */}
        <div className="px-4 py-3 claude-hairline-b">
          <div className="text-[11.5px] font-semibold mb-2" style={{ color: 'var(--cc-text)' }}>Inspector</div>
          {inspectedClip ? (
            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              <div className="rounded-lg border px-2.5 py-2" style={{ borderColor: 'var(--cc-border)' }}>
                <div style={{ color: 'var(--cc-muted)' }}>Clip</div>
                <div className="font-medium truncate" style={{ color: 'var(--cc-text)' }}>{inspectedClip.label}</div>
              </div>
              <div className="rounded-lg border px-2.5 py-2" style={{ borderColor: 'var(--cc-border)' }}>
                <div style={{ color: 'var(--cc-muted)' }}>Track</div>
                <div className="font-medium" style={{ color: 'var(--cc-text)' }}>{inspectedClip.trackId}</div>
              </div>
              <div className="rounded-lg border px-2.5 py-2" style={{ borderColor: 'var(--cc-border)' }}>
                <div style={{ color: 'var(--cc-muted)' }}>Timeline Range</div>
                <div className="font-mono font-medium" style={{ color: 'var(--cc-text)' }}>
                  {fmtSec(inspectedClip.timelineStartMs)} – {fmtSec(inspectedClip.timelineEndMs)}
                </div>
              </div>
              <div className="rounded-lg border px-2.5 py-2" style={{ borderColor: 'var(--cc-border)' }}>
                <div style={{ color: 'var(--cc-muted)' }}>Speed Factor</div>
                <div className="font-medium" style={{ color: 'var(--cc-text)' }}>{inspectedClip.speedFactor ?? 1}x</div>
              </div>
            </div>
          ) : (
            <div className="text-[11.5px]" style={{ color: 'var(--cc-muted)' }}>Select a scene to inspect its details.</div>
          )}
          <div className="grid grid-cols-2 gap-2 mt-2">
            <input
              value={rangeStart}
              onChange={(e) => setRangeStart(e.target.value)}
              placeholder="Range start (s)"
              className="w-full rounded-lg border px-2.5 py-1.5 text-[11.5px] bg-transparent outline-none"
              style={{ borderColor: 'var(--cc-border)', color: 'var(--cc-text)' }}
            />
            <input
              value={rangeEnd}
              onChange={(e) => setRangeEnd(e.target.value)}
              placeholder="Range end (s)"
              className="w-full rounded-lg border px-2.5 py-1.5 text-[11.5px] bg-transparent outline-none"
              style={{ borderColor: 'var(--cc-border)', color: 'var(--cc-text)' }}
            />
          </div>
        </div>

        {/* AI Assistant */}
        <div className="px-4 py-3 claude-hairline-b">
          <div className="flex items-center gap-1.5 mb-2">
            <Sparkles size={13} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
            <div className="text-[11.5px] font-semibold" style={{ color: 'var(--cc-text)' }}>AI Assistant</div>
          </div>
          <div className="text-[11px] mb-2" style={{ color: 'var(--cc-muted)' }}>
            {selectedClips.length > 0
              ? `${selectedClips.length} scene${selectedClips.length > 1 ? 's' : ''} selected`
              : 'No scenes selected — instruction applies to the optional range, or the whole timeline.'}
          </div>
          <textarea
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            rows={3}
            placeholder="Describe the change, e.g. tighten pacing on this scene"
            className="w-full rounded-lg border px-2.5 py-2 text-[12px] bg-transparent outline-none resize-none"
            style={{ borderColor: 'var(--cc-border)', color: 'var(--cc-text)' }}
          />
          <button
            onClick={handlePropose}
            disabled={busy || !instruction.trim()}
            className="mt-2 w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-medium disabled:opacity-50"
            style={{ backgroundColor: 'var(--cc-accent)', color: 'var(--cc-page)' }}
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} strokeWidth={1.75} />}
            Propose Targeted Edit
          </button>
        </div>

        {/* Proposals */}
        {activeProposals.length > 0 && (
          <div className="px-4 py-3">
            <div className="text-[11.5px] font-semibold mb-2" style={{ color: 'var(--cc-text)' }}>
              Edit Proposals
            </div>
            <div className="space-y-2">
              {activeProposals.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border px-2.5 py-2 text-[11.5px] space-y-1.5"
                  style={{ borderColor: 'var(--cc-border)', backgroundColor: 'var(--cc-card)' }}
                >
                  <div className="font-medium" style={{ color: 'var(--cc-text)' }}>{p.instruction}</div>
                  <div className="text-[10.5px]" style={{ color: 'var(--cc-muted)' }}>
                    Status: {p.status} · Affected nodes: {parseJ<string[]>(p.estimated_affected_nodes_json, []).length}
                  </div>
                  {p.status === 'proposed' && (
                    <button
                      onClick={() => handleApply(p.id)}
                      disabled={busy}
                      className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium disabled:opacity-50"
                      style={{ backgroundColor: 'var(--cc-accent)', color: 'var(--cc-page)' }}
                    >
                      <Check size={12} strokeWidth={1.75} /> Apply & Re-render
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
