import { useState } from 'react';
import { Icon } from '../Icons';
import { Badge, Card } from '../ui';

interface PreviewScene {
  id: string;
  number: string;
  title: string;
  label: string;
  duration: string;
  widthPct: number;
  narration: string;
  visualNote: string;
}

const PREVIEW_SCENES: PreviewScene[] = [
  {
    id: '01',
    number: '01',
    title: 'Opening Hook',
    label: 'Editorial title',
    duration: '02.5s',
    widthPct: 18,
    narration: 'Most people do not have an attention problem. They have a clarity problem.',
    visualNote: 'Warm canvas · Centered type reveal · 9:16 frame',
  },
  {
    id: '02',
    number: '02',
    title: 'Core Contrast',
    label: 'Split direction',
    duration: '04.0s',
    widthPct: 28,
    narration: 'AI organizes your brief and visual references into one reviewable sequence.',
    visualNote: '2-column motion card · Reference palette applied',
  },
  {
    id: '03',
    number: '03',
    title: 'Footage Cut',
    label: 'B-roll & pacing',
    duration: '05.5s',
    widthPct: 34,
    narration: 'Select a scene on the timeline and refine the edit through the Composer.',
    visualNote: 'Source in/out bound · Ducking -14 LUFS target',
  },
  {
    id: '04',
    number: '04',
    title: 'Approval & QA',
    label: 'Measured output',
    duration: '03.0s',
    widthPct: 20,
    narration: 'Deterministic code builds the output only after you approve the plan.',
    visualNote: 'Final frame lock · Revision hash verified',
  },
];

function SceneSketch({ index }: { index: number }) {
  if (index === 0) {
    return (
      <svg viewBox="0 0 80 42" className="h-full w-full text-ink/75" aria-hidden="true">
        <rect x="10" y="9" width="60" height="5" rx="2" fill="currentColor" opacity="0.22" />
        <rect x="16" y="18" width="48" height="4" rx="2" fill="currentColor" opacity="0.45" />
        <rect x="24" y="27" width="32" height="3.5" rx="1.75" fill="currentColor" opacity="0.25" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg viewBox="0 0 80 42" className="h-full w-full text-ink/75" aria-hidden="true">
        <rect x="8" y="8" width="28" height="26" rx="3" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.65" />
        <circle cx="22" cy="18" r="4" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.6" />
        <path d="M13 30c2.2-3.6 5.4-5.2 9-5.2s6.8 1.6 9 5.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
        <line x1="44" y1="13" x2="70" y2="13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
        <line x1="44" y1="21" x2="66" y2="21" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.38" />
        <line x1="44" y1="29" x2="58" y2="29" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.25" />
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg viewBox="0 0 80 42" className="h-full w-full text-ink/75" aria-hidden="true">
        <path d="M10 31 28 15l12 10 10-7 20 13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.6" />
        <circle cx="53" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.5" />
        <rect x="8" y="7" width="64" height="28" rx="3" fill="none" stroke="currentColor" strokeWidth="1.1" opacity="0.22" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 42" className="h-full w-full text-ink/75" aria-hidden="true">
      <rect x="14" y="8" width="52" height="26" rx="4" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.55" />
      <path d="m34 21 4.5 4.5 8.5-9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
    </svg>
  );
}

export function HeroProductPreview() {
  const [selectedId, setSelectedId] = useState<string>('02');
  const activeScene =
    PREVIEW_SCENES.find((scene) => scene.id === selectedId) ?? PREVIEW_SCENES[1];

  return (
    <div className="relative min-w-0">
      <Card
        aria-label="Illustrative FRAMORA workspace preview"
        className="overflow-hidden border-line-strong/80 bg-surface p-0 shadow-md"
      >
        {/* Top frame */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sidebar px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full landing-orange-dot" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold tracking-[0.1em] text-ink">
              FRAMORA WORKSPACE
            </span>
          </div>
          <Badge tone="neutral" className="bg-surface text-muted">
            Illustrative product preview · Not a live render
          </Badge>
        </div>

        <div className="grid-lines space-y-4 bg-bg/70 p-4 sm:p-5">
          {/* Context panels: two modes */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-md border border-line bg-surface p-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink">
                  <Icon.sparkles size={13} className="text-accent" />
                  CREATE
                </span>
                <span className="font-mono text-[10px] text-muted">Mode 01</span>
              </div>
              <p className="mt-1.5 text-[11.5px] leading-4 text-muted">
                Script planning · Storyboard · Creative direction
              </p>
            </div>

            <div className="rounded-md border border-line bg-surface p-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink">
                  <Icon.film size={13} className="text-accent" />
                  EDIT
                </span>
                <span className="font-mono text-[10px] text-muted">Mode 02</span>
              </div>
              <p className="mt-1.5 text-[11.5px] leading-4 text-muted">
                Footage analysis · Source selection · Editing plan
              </p>
            </div>
          </div>

          {/* Main storyboard cards */}
          <div className="rounded-lg border border-line bg-surface p-3.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 pb-2.5">
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
                Storyboard sequence
              </span>
              <span className="font-mono text-[10.5px] text-muted">
                Selected: Shot {activeScene.number} · {activeScene.duration}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {PREVIEW_SCENES.map((scene, idx) => {
                const isSelected = scene.id === activeScene.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(scene.id)}
                    className={`group flex flex-col rounded-md border p-2 text-left transition-colors ${
                      isSelected
                        ? 'landing-preview-selected bg-bg'
                        : 'border-line bg-sidebar/55 hover:border-line-strong hover:bg-bg'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                      <span className={isSelected ? 'font-semibold text-ink' : 'text-muted'}>
                        {scene.number}
                      </span>
                      <span className="text-muted">{scene.duration}</span>
                    </div>
                    <div className="mt-1.5 flex h-12 items-center justify-center rounded-xs border border-line bg-surface px-1">
                      <SceneSketch index={idx} />
                    </div>
                    <div className="mt-2 min-w-0">
                      <div className="truncate text-[11.5px] font-semibold text-ink">
                        {scene.title}
                      </div>
                      <div className="truncate text-[10.5px] text-muted">
                        {scene.label}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active shot details */}
            <div className="mt-3 rounded-md border border-line bg-sidebar/60 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold text-ink">
                  Shot {activeScene.number} — {activeScene.title}
                </span>
                <span className="font-mono text-[10.5px] text-accent">
                  {activeScene.visualNote}
                </span>
              </div>
              <p className="mt-1 text-[12px] leading-5 text-muted">
                “{activeScene.narration}”
              </p>
            </div>
          </div>

          {/* Compact timeline representation */}
          <div className="rounded-md border border-line bg-surface p-3 shadow-xs">
            <div className="flex items-center justify-between text-[10.5px] text-muted">
              <span className="font-mono font-semibold uppercase tracking-[0.1em]">
                Timeline selection
              </span>
              <span className="font-mono">00:00 → 00:15.0</span>
            </div>

            <div className="mt-2 flex items-center gap-1.5">
              {PREVIEW_SCENES.map((scene) => {
                const isSelected = scene.id === activeScene.id;
                return (
                  <div
                    key={scene.id}
                    style={{ width: `${scene.widthPct}%` }}
                    className={`flex h-7 min-w-0 items-center justify-between rounded-xs border px-2 font-mono text-[10px] transition-colors ${
                      isSelected
                        ? 'landing-preview-selected landing-timeline-bar font-semibold text-ink'
                        : 'border-line bg-sidebar text-muted'
                    }`}
                  >
                    <span className="truncate">{scene.number}</span>
                    <span className="hidden truncate sm:inline">{scene.duration}</span>
                  </div>
                );
              })}
            </div>

            <div className="mt-2 flex items-center gap-2 text-[10.5px] text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              <span>Click a storyboard shot above to inspect its sequence block</span>
            </div>
          </div>
        </div>

        {/* Production summary */}
        <div className="grid grid-cols-3 divide-x divide-line border-t border-line bg-surface text-center sm:text-left">
          <div className="px-3 py-2.5 sm:px-4">
            <div className="text-[10.5px] text-muted">Scene sequence</div>
            <div className="mt-0.5 font-mono text-[11.5px] font-medium text-ink">
              4 planned scenes
            </div>
          </div>
          <div className="px-3 py-2.5 sm:px-4">
            <div className="text-[10.5px] text-muted">Planned duration</div>
            <div className="mt-0.5 font-mono text-[11.5px] font-medium text-ink">
              15.0s total
            </div>
          </div>
          <div className="px-3 py-2.5 sm:px-4">
            <div className="text-[10.5px] text-muted">Approval stage</div>
            <div className="mt-0.5 font-mono text-[11.5px] font-medium text-warn-ink">
              Review required
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
