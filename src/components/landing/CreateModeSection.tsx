import { Icon } from '../Icons';
import { Badge, Card } from '../ui';
import { CREATE_CAPABILITIES } from './landingData';

const CREATE_HIERARCHY = [
  { level: 'Video', detail: 'Controlled beta product explainer · 16:9 & 9:16' },
  { level: 'Sequence 01', detail: 'Opening problem & brand framing · 00:00–00:14' },
  { level: 'Scene 02', detail: 'Reference palette + editorial type direction' },
  { level: 'Shot 02A', detail: 'Narration + caption timing + audio cue (pending approval)' },
];

export function CreateModeSection() {
  return (
    <div id="product" className="landing-section-anchor">
      <section
        id="create-mode"
        aria-labelledby="create-mode-heading"
        className="landing-section-anchor mx-auto max-w-6xl px-5 py-16 sm:py-20"
      >
        <div className="grid items-start gap-10 lg:grid-cols-[1.06fr_0.94fr] lg:gap-12">
          {/* Left column: CREATE copy and capabilities */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent" className="font-mono uppercase tracking-[0.08em]">
                <Icon.sparkles size={11} />
                Mode 01 · CREATE
              </Badge>
              <Badge tone="warn">Internal preview · Beta rollout</Badge>
            </div>

            <h2
              id="create-mode-heading"
              className="mt-4 max-w-xl text-[28px] font-semibold leading-[1.14] tracking-[-0.025em] text-ink sm:text-[36px]"
            >
              Start with an idea. Build a{' '}
              <span className="landing-orange-accent">complete video plan.</span>
            </h2>

            <p className="mt-3.5 max-w-xl text-[15px] leading-7 text-muted">
              Turn creative direction, research, scripts and visual references into a structured production
              plan. FRAMORA helps organize the work while keeping creative decisions reviewable.
            </p>

            <div className="mt-7 grid gap-3.5 sm:grid-cols-2">
              {CREATE_CAPABILITIES.map((cap) => {
                const CapIcon = Icon[cap.icon];
                return (
                  <div
                    key={cap.title}
                    className="rounded-lg border border-line bg-surface p-4 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-accentsoft/60 text-accent">
                        <CapIcon size={14} />
                      </span>
                      <Badge tone={cap.tone} className="h-auto whitespace-normal py-0.5 text-right text-[10.5px] leading-tight">
                        {cap.status}
                      </Badge>
                    </div>
                    <h3 className="mt-3 text-[13.5px] font-semibold text-ink">
                      {cap.title}
                    </h3>
                    <p className="mt-1.5 text-[12.5px] leading-5 text-muted">
                      {cap.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right column: Illustrative CREATE workspace composition */}
          <div className="min-w-0 lg:sticky lg:top-24">
            <Card
              aria-label="Illustrative CREATE mode planning preview"
              className="overflow-hidden border-line-strong/80 bg-surface p-0 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sidebar px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Icon.sparkles size={13} className="text-accent" />
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
                    CREATE · Production Plan
                  </span>
                </div>
                <span className="text-[11px] font-medium text-muted">
                  Illustrative preview · Not a live render
                </span>
              </div>

              <div className="space-y-4 bg-bg/60 p-4 sm:p-5">
                {/* Connected relationship indicators */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-muted">
                  <span className="rounded-xs border border-line bg-surface px-2 py-0.5 text-ink">
                    1. Brand & Script
                  </span>
                  <Icon.arrowRight size={12} className="text-muted" />
                  <span className="rounded-xs border border-line bg-surface px-2 py-0.5 text-ink">
                    2. Visual Reference
                  </span>
                  <Icon.arrowRight size={12} className="text-muted" />
                  <span className="rounded-xs border landing-orange-badge px-2 py-0.5 text-ink">
                    3. Storyboard Hierarchy
                  </span>
                </div>

                {/* Script + Reference link panel */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-md border border-line bg-surface p-3 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-accent">
                        Script v3 · Editable
                      </span>
                      <span className="font-mono text-[10px] text-success-ink">
                        180 / 180 words
                      </span>
                    </div>
                    <p className="mt-2 text-[12px] leading-5 text-ink">
                      “Before any frame renders, every scene ties back to an approved script revision and source brief.”
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      <Badge tone="neutral">Revision history</Badge>
                      <Badge tone="neutral">Editorial QA</Badge>
                    </div>
                  </div>

                  <div className="rounded-md border border-line bg-surface p-3 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-accent">
                        Reference Direction
                      </span>
                      <span className="font-mono text-[10px] text-muted">
                        Original style
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                      <div className="rounded-xs border border-line bg-bg px-2 py-1">
                        <span className="block text-[10px] text-muted">Lighting</span>
                        <span className="font-medium text-ink">Soft editorial</span>
                      </div>
                      <div className="rounded-xs border border-line bg-bg px-2 py-1">
                        <span className="block text-[10px] text-muted">Pacing</span>
                        <span className="font-medium text-ink">2.8s avg shot</span>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 text-[10.5px] text-muted">
                      <span className="h-2.5 w-2.5 rounded-full bg-bg border border-line-strong" aria-hidden="true" />
                      <span className="h-2.5 w-2.5 rounded-full bg-ink" aria-hidden="true" />
                      <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden="true" />
                      <span className="h-2.5 w-2.5 rounded-full landing-orange-dot" aria-hidden="true" />
                      <span className="ml-1">Editable brand palette</span>
                    </div>
                  </div>
                </div>

                {/* Storyboard hierarchy */}
                <div className="rounded-md border border-line bg-surface p-3.5 shadow-xs">
                  <div className="flex items-center justify-between border-b border-line pb-2">
                    <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink">
                      Production plan hierarchy
                    </span>
                    <span className="font-mono text-[10px] text-muted">
                      Reviewable before render
                    </span>
                  </div>

                  <ol className="mt-2.5 space-y-2">
                    {CREATE_HIERARCHY.map((node, index) => (
                      <li
                        key={node.level}
                        style={{ marginLeft: `${index * 10}px` }}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xs border border-line bg-bg/75 px-2.5 py-1.5 text-[11.5px]"
                      >
                        <span className="font-mono font-semibold text-ink">
                          {node.level}
                        </span>
                        <span className="text-muted">{node.detail}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-2.5 text-[11.5px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Icon.check size={13} className="text-success-ink" />
                  Scripts, brand profiles & plans remain editable
                </span>
                <span className="font-mono text-[11px] text-warn-ink">
                  Explicit approval required
                </span>
              </div>
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
