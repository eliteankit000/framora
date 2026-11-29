import React, { useState } from 'react';
import { Check, CheckCircle2, Film, Layers, Loader2, Play, Scissors, Search, Sparkles } from 'lucide-react';
import { api } from '../../lib/api';

export interface ComposerActionItem {
  id: string;
  intent: string;
  title: string;
  description: string;
  studioTab?: string;
  endpoint: string;
  method: 'POST' | 'PATCH' | 'GET';
  payload?: Record<string, unknown>;
  requiresConfirmation?: boolean;
  estimatedCreditCost?: number;
  willChange?: string[];
  willRemainUnchanged?: string[];
  status?: 'ready' | 'executed';
}

export interface ComposerStructuredCardProps {
  structuredParts: any;
  onActionCompleted?: (title: string, detail: string, responseData?: any) => void;
}

export const ComposerStructuredCard: React.FC<ComposerStructuredCardProps> = ({
  structuredParts,
  onActionCompleted,
}) => {
  const [runningId, setRunningId] = useState<string | null>(null);
  const [doneMap, setDoneMap] = useState<Record<string, { ok: boolean; text: string }>>({});

  if (!structuredParts) return null;

  const isCreate = Boolean(structuredParts.createMode);
  const isEdit = structuredParts.analysis?.mode === 'edit';
  if (!isCreate && !isEdit) return null;

  const executed = structuredParts.executedResults || structuredParts.analysis?.executedResults || {};
  const proposedActions: ComposerActionItem[] = Array.isArray(structuredParts.proposedActions)
    ? structuredParts.proposedActions
    : Array.isArray(structuredParts.analysis?.proposedActions)
      ? structuredParts.analysis.proposedActions
      : [];

  const runApiAction = async (
    key: string,
    title: string,
    method: 'POST' | 'PATCH' | 'GET',
    endpoint: string,
    payload?: Record<string, unknown>,
  ) => {
    if (!endpoint || runningId) return;
    setRunningId(key);
    try {
      let res: any;
      if (method === 'GET') {
        res = await api.get(endpoint);
      } else if (method === 'PATCH') {
        res = await api.patch(endpoint, payload || {});
      } else {
        res = await api.post(endpoint, payload || {});
      }
      setDoneMap((prev) => ({
        ...prev,
        [key]: { ok: true, text: 'Completed cleanly' },
      }));
      onActionCompleted?.(title, 'Action completed via Composer', res);
    } catch (err: any) {
      setDoneMap((prev) => ({
        ...prev,
        [key]: { ok: false, text: err?.message || 'Action could not complete' },
      }));
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div
      data-testid="composer-structured-results"
      className="mt-3 space-y-2.5 text-[12px]"
    >
      {/* 1. Research Ideas */}
      {executed.research?.ideas && Array.isArray(executed.research.ideas) && executed.research.ideas.length > 0 && (
        <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-card)] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--cc-text)]">
              <Sparkles size={13} style={{ color: 'var(--cc-accent)' }} />
              <span>Researched Ideas ({executed.research.count ?? executed.research.ideas.length})</span>
            </div>
            <span className="text-[11px] font-mono text-[var(--cc-muted)]">Evidence-backed ranking</span>
          </div>
          <div className="space-y-1.5 max-h-56 overflow-y-auto claude-scroll pr-1">
            {executed.research.ideas.slice(0, 6).map((idea: any) => {
              const k = `idea-${idea.id}`;
              const status = doneMap[k];
              return (
                <div
                  key={idea.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-sidebar)]/60"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--cc-text)] truncate">{idea.title}</div>
                    <div className="text-[11px] text-[var(--cc-muted)] truncate">
                      Score {Number(idea.score ?? 0).toFixed(1)} · {idea.evidenceSource}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={runningId === k || status?.ok}
                    onClick={() =>
                      runApiAction(k, `Selected "${idea.title}"`, 'PATCH', `/api/create/ideas/${idea.id}`, {
                        status: 'SELECTED',
                      })
                    }
                    className="px-2 py-1 rounded-md text-[11px] font-medium border border-[var(--cc-border-strong)] bg-[var(--cc-card)] hover:border-[var(--cc-accent)] text-[var(--cc-text)] shrink-0 disabled:opacity-60"
                  >
                    {runningId === k ? 'Saving...' : status?.ok ? 'Selected' : 'Select'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Generated Script Card */}
      {executed.script && (
        <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-card)] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="font-semibold text-[var(--cc-text)]">
              Script Draft: {executed.script.title} (Rev #{executed.script.revisionNumber})
            </div>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-full border border-[var(--cc-border)] text-[var(--cc-muted)]">
              {executed.script.actualCount} / {executed.script.targetCount} words · QA {executed.script.qaStatus}
            </span>
          </div>
          {Array.isArray(executed.script.segments) && executed.script.segments.length > 0 && (
            <div className="space-y-1 text-[11.5px] text-[var(--cc-muted)] bg-[var(--cc-sidebar)]/50 p-2 rounded-lg border border-[var(--cc-border)]/70">
              {executed.script.segments.map((seg: any, idx: number) => (
                <div key={seg.id || idx} className="leading-snug">
                  <span className="font-mono text-[10.5px] text-[var(--cc-accent)] mr-1.5 uppercase">
                    [{String(seg.type || 'segment').replace(/_/g, ' ')}]
                  </span>
                  <span className="text-[var(--cc-text)]">{seg.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. Analyzed Media / Search Matches / Style Recipe / Storyboard Summaries */}
      {Array.isArray(executed.analyzedMedia) && executed.analyzedMedia.length > 0 && (
        <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-card)] p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--cc-text)]">
            <Film size={13} style={{ color: 'var(--cc-accent)' }} />
            <span>Inspected Media Telemetry ({executed.analyzedMedia.length})</span>
          </div>
          {executed.analyzedMedia.slice(0, 5).map((m: any, i: number) => (
            <div key={m.assetId || i} className="text-[11.5px] text-[var(--cc-muted)] flex items-center justify-between gap-2">
              <span className="text-[var(--cc-text)] truncate">{m.originalName || m.assetId}</span>
              <span className="font-mono text-[10.5px] shrink-0">
                {m.durationSec ? `${Number(m.durationSec).toFixed(1)}s` : 'ready'} · {m.segmentsCount ?? 0} segs
              </span>
            </div>
          ))}
        </div>
      )}

      {Array.isArray(executed.searchMatches) && executed.searchMatches.length > 0 && (
        <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-card)] p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--cc-text)]">
            <Search size={13} style={{ color: 'var(--cc-accent)' }} />
            <span>Matched Source Clips ({executed.searchMatches.length})</span>
          </div>
          {executed.searchMatches.slice(0, 5).map((hit: any, idx: number) => (
            <div key={idx} className="text-[11.5px] text-[var(--cc-muted)] flex items-center justify-between gap-2">
              <span className="text-[var(--cc-text)] truncate">
                {hit.originalName} ({Number(hit.startSec).toFixed(1)}s - {Number(hit.endSec).toFixed(1)}s)
              </span>
              <span className="font-mono text-[10.5px] shrink-0">{hit.matchReason}</span>
            </div>
          ))}
        </div>
      )}

      {executed.storyboard && (
        <div className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-card)] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--cc-text)]">
              <Layers size={13} style={{ color: 'var(--cc-accent)' }} />
              <span>Storyboard Draft · {executed.storyboard.scenesCount} scenes (Rev #{executed.storyboard.revisionNumber})</span>
            </div>
          </div>
          {Array.isArray(executed.storyboard.scenes) && executed.storyboard.scenes.length > 0 && (
            <div className="space-y-1">
              {executed.storyboard.scenes.slice(0, 4).map((sc: any, i: number) => (
                <div key={sc.id || i} className="text-[11.5px] text-[var(--cc-muted)]">
                  <span className="font-medium text-[var(--cc-text)]">{sc.title || `Scene ${i + 1}`}:</span>{' '}
                  {sc.narrationText || sc.purpose || sc.description || 'Shot sequence'}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Actionable Inline Workflow Controls */}
      {proposedActions.length > 0 && (
        <div className="space-y-1.5">
          {proposedActions.slice(0, 4).map((act) => {
            const actState = doneMap[act.id];
            const isRunning = runningId === act.id;
            const alreadyDone = act.status === 'executed' || actState?.ok;
            return (
              <div
                key={act.id}
                data-testid={`composer-action-${act.intent}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--cc-border-strong)] bg-[var(--cc-card)] px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-medium text-[var(--cc-text)]">
                    {isEdit ? <Scissors size={12} style={{ color: 'var(--cc-accent)' }} /> : <Play size={12} style={{ color: 'var(--cc-accent)' }} />}
                    <span className="truncate">{act.title}</span>
                    {act.estimatedCreditCost ? (
                      <span className="font-mono text-[10px] px-1.5 py-0.2 rounded border border-[var(--cc-border)] text-[var(--cc-muted)]">
                        {act.estimatedCreditCost} credits
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-[var(--cc-muted)] leading-snug">{act.description}</div>
                  {actState && !actState.ok && (
                    <div className="text-[11px] text-rose-400 mt-0.5">{actState.text}</div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => runApiAction(act.id, act.title, act.method, act.endpoint, act.payload)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium border transition-colors shrink-0 ${
                    alreadyDone
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                      : 'border-[var(--cc-accent)] bg-[var(--cc-accent)]/15 text-[var(--cc-text)] hover:bg-[var(--cc-accent)]/25'
                  }`}
                >
                  {isRunning ? (
                    <>
                      <Loader2 size={12} className="animate-spin" />
                      <span>Running...</span>
                    </>
                  ) : alreadyDone ? (
                    <>
                      <CheckCircle2 size={12} />
                      <span>{act.status === 'executed' && !actState ? 'Re-run' : 'Done'}</span>
                    </>
                  ) : (
                    <>
                      <Check size={12} />
                      <span>{act.requiresConfirmation ? 'Approve & Run' : 'Run in Chat'}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
