import { Icon } from '../Icons';
import { Badge, Card } from '../ui';
import {
  EXPERIENCE_PILLARS,
  PROJECT_CONTEXT_ITEMS,
  WORKSPACE_PREVIEW_MODES,
  WORKSPACE_SCENE_PROGRESSION,
} from './landingData';

function SceneFramePreview({ index }: { index: number }) {
  if (index === 0) {
    return (
      <svg viewBox="0 0 80 38" className="h-full w-full text-ink/70" aria-hidden="true">
        <rect x="12" y="9" width="56" height="4.5" rx="2" fill="currentColor" opacity="0.22" />
        <rect x="18" y="17" width="44" height="4" rx="2" fill="currentColor" opacity="0.45" />
        <rect x="26" y="25" width="28" height="3.5" rx="1.75" fill="currentColor" opacity="0.25" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg viewBox="0 0 80 38" className="h-full w-full text-ink/70" aria-hidden="true">
        <rect x="10" y="7" width="26" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.6" />
        <line x1="43" y1="12" x2="68" y2="12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
        <line x1="43" y1="19" x2="64" y2="19" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.38" />
        <line x1="43" y1="26" x2="57" y2="26" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.25" />
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg viewBox="0 0 80 38" className="h-full w-full text-ink/70" aria-hidden="true">
        <path d="M12 28 28 14l12 9 10-7 18 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.58" />
        <circle cx="52" cy="11" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.3" opacity="0.48" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 38" className="h-full w-full text-ink/70" aria-hidden="true">
      <rect x="14" y="7" width="52" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.55" />
      <path d="m34 19 4 4 8-8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.68" />
    </svg>
  );
}

export function SecuritySection() {
  return (
    <section
      id="security"
      aria-labelledby="security-heading"
      className="landing-section-anchor mx-auto max-w-6xl px-5 py-16 sm:py-20"
    >
      {/* 1. Centered section introduction */}
      <div className="mx-auto max-w-2xl text-center">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
          THE FRAMORA EXPERIENCE
        </p>
        <h2
          id="security-heading"
          className="mt-2.5 text-[28px] font-semibold leading-[1.14] tracking-[-0.025em] text-ink sm:text-[36px]"
        >
          Your entire creative process.{' '}
          <span className="landing-orange-accent">Connected.</span>
        </h2>
        <p className="mt-3.5 text-[15.5px] leading-7 text-ink/90">
          Bring ideas, scripts, visual references, footage and production planning into one connected
          creative workspace.
        </p>
        <p className="mt-2.5 text-[14.5px] leading-6 text-muted">
          FRAMORA combines AI-assisted creative work with structured video production, helping you
          develop ideas, shape stories and guide your editing workflow.
        </p>
      </div>

      {/* 2. Large illustrative FRAMORA workspace preview */}
      <div className="mt-10">
        <Card
          aria-label="Illustrative FRAMORA connected workspace preview"
          className="overflow-hidden border-line-strong/80 bg-surface p-0 shadow-md"
        >
          {/* Workspace header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-sidebar px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="h-2 w-2 rounded-full landing-orange-dot" aria-hidden="true" />
              <span className="font-mono text-[11px] font-semibold tracking-[0.1em] text-ink">
                FRAMORA WORKSPACE
              </span>
              <span className="hidden text-line-strong sm:inline" aria-hidden="true">·</span>
              <span className="text-[12px] text-muted">
                One connected creative project
              </span>
            </div>
            <Badge tone="neutral" className="bg-surface font-mono text-[10px] tracking-[0.06em] text-muted">
              ILLUSTRATIVE WORKSPACE PREVIEW
            </Badge>
          </div>

          {/* Workspace interior */}
          <div className="grid-lines space-y-5 bg-bg/65 p-4 sm:p-6">
            <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
              {/* Two mode panels: CREATE and EDIT */}
              <div className="grid gap-3 sm:grid-cols-2">
                {WORKSPACE_PREVIEW_MODES.map((mode) => {
                  const ModeIcon = Icon[mode.icon];
                  const isCreate = mode.id === 'create';
                  return (
                    <div
                      key={mode.id}
                      className={`flex flex-col rounded-lg border bg-surface p-4 shadow-xs ${
                        isCreate ? 'landing-preview-selected' : 'border-line'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-accentsoft/60 text-accent">
                            <ModeIcon size={14} />
                          </span>
                          <span className="font-mono text-[11.5px] font-semibold tracking-[0.08em] text-ink">
                            {mode.title}
                          </span>
                        </span>
                        <span className="font-mono text-[10px] text-muted">
                          {isCreate ? 'Mode 01' : 'Mode 02'}
                        </span>
                      </div>

                      <p className="mt-3 text-[14px] font-semibold text-ink">
                        {mode.tagline}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {mode.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-xs border border-line bg-bg px-2 py-0.5 text-[11px] font-medium text-muted"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Project context panel */}
              <div className="rounded-lg border border-line bg-surface p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 pb-2.5">
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink">
                    YOUR PROJECT CONTEXT
                  </span>
                  <span className="text-[11px] text-muted">
                    Conceptual project items
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
                  {PROJECT_CONTEXT_ITEMS.map((item) => {
                    const ItemIcon = Icon[item.icon];
                    return (
                      <div
                        key={item.label}
                        className="flex items-center gap-2 rounded-md border border-line bg-bg/75 px-2.5 py-2 text-[12px] font-medium text-ink"
                      >
                        <ItemIcon size={13} className="shrink-0 text-accent" />
                        <span className="truncate">{item.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Shared Composer conceptual preview */}
            <div className="rounded-lg border border-line bg-surface p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink">
                    SHARED COMPOSER
                  </span>
                  <span className="text-[12px] text-muted">
                    One conversational workspace for both CREATE and EDIT.
                  </span>
                </div>

                <div className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-2 py-1 font-mono text-[10px]">
                  <span className="font-semibold text-accent">CREATE</span>
                  <span className="text-line-strong">/</span>
                  <span className="font-semibold text-ink">EDIT</span>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 rounded-md border border-line bg-bg/80 px-3.5 py-2.5">
                <span className="text-[13px] text-muted">
                  Describe what you want to create or edit...
                </span>
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-ink text-white"
                >
                  <Icon.send size={13} />
                </span>
              </div>
            </div>

            {/* Storyboard progression & timeline representation */}
            <div className="rounded-lg border border-line bg-surface p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 pb-2.5">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink">
                  Storyboard &amp; timeline progression
                </span>
                <span className="text-[11px] text-muted">
                  Illustrative sequence · Review plan before rendering
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {WORKSPACE_SCENE_PROGRESSION.map((scene, idx) => (
                  <div
                    key={scene.id}
                    className={`rounded-md border p-2.5 ${
                      idx === 1
                        ? 'landing-preview-selected bg-bg'
                        : 'border-line bg-sidebar/45'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[10px] text-muted">
                      <span className={`whitespace-nowrap ${idx === 1 ? 'font-semibold text-ink' : ''}`}>
                        {scene.label}
                      </span>
                      <span className="whitespace-nowrap">{scene.caption}</span>
                    </div>
                    <div className="mt-2 flex h-10 items-center justify-center rounded-xs border border-line bg-surface px-1">
                      <SceneFramePreview index={idx} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
                {WORKSPACE_SCENE_PROGRESSION.map((scene, idx) => (
                  <div
                    key={scene.id}
                    style={{ width: `${scene.widthPct}%` }}
                    className={`h-2.5 rounded-xs border ${
                      idx === 1
                        ? 'landing-preview-selected landing-timeline-bar'
                        : 'border-line bg-sidebar'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* 3. Four creative value pillars */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {EXPERIENCE_PILLARS.map((pillar) => {
          const PillarIcon = Icon[pillar.icon];
          return (
            <Card
              key={pillar.number}
              className="landing-card-hover flex h-full flex-col p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-md border border-line bg-accentsoft/60 text-accent">
                  <PillarIcon size={17} />
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-muted">
                  <span className="h-1.5 w-1.5 rounded-full landing-orange-dot" aria-hidden="true" />
                  {pillar.number}
                </span>
              </div>

              <h3 className="mt-4 text-[15.5px] font-semibold text-ink">
                {pillar.title}
              </h3>

              <p className="mb-4 mt-2 text-[13px] leading-6 text-muted">
                {pillar.description}
              </p>

              <div className="mt-auto border-t border-line/80 pt-3 text-[11.5px] font-medium text-muted">
                {pillar.meta}
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
