import { Icon } from '../Icons';
import { Badge, Card } from '../ui';
import { EDIT_CAPABILITIES } from './landingData';

const MEDIA_SOURCES = [
  { name: 'CAM_A_01.mp4', meta: '00:24 · 1080p', kind: 'Primary' },
  { name: 'BROLL_DESK.mp4', meta: '00:11 · 1080p', kind: 'B-roll' },
  { name: 'VO_TAKE2.wav', meta: '00:19 · -14 LUFS', kind: 'Audio' },
  { name: 'BRAND_MARK.png', meta: 'PNG · Verified', kind: 'Graphic' },
];

export function EditModeSection() {
  return (
    <section
      id="edit-mode"
      aria-labelledby="edit-mode-heading"
      className="landing-section-anchor border-y border-line bg-sidebar/60 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-5">
        <div className="grid items-start gap-10 lg:grid-cols-[0.94fr_1.06fr] lg:gap-12">
          {/* Right on desktop (first in DOM for mobile reading order) */}
          <div className="min-w-0 lg:order-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent" className="font-mono uppercase tracking-[0.08em]">
                <Icon.film size={11} />
                Mode 02 · EDIT
              </Badge>
              <Badge tone="warn">Internal preview · Beta rollout</Badge>
            </div>

            <h2
              id="edit-mode-heading"
              className="mt-4 max-w-xl text-[28px] font-semibold leading-[1.14] tracking-[-0.025em] text-ink sm:text-[36px]"
            >
              Your footage. Your vision. A more{' '}
              <span className="landing-orange-accent">controlled editing workflow.</span>
            </h2>

            <p className="mt-3.5 max-w-xl text-[15px] leading-7 text-muted">
              Bring your source media and guide the editing process through conversational instructions,
              structured proposals and reviewable production changes.
            </p>

            {/* Shared Composer interaction model clarification */}
            <div className="mt-5 rounded-lg border border-line bg-surface p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
                  Two-mode Composer workflow
                </span>
                <span className="text-[11px] text-muted">
                  CREATE & EDIT share one Composer
                </span>
              </div>
              <p className="mt-1.5 text-[12.5px] leading-5 text-muted">
                CREATE and EDIT are the two selectable production modes inside the shared Composer — Chat is not
                a separate mode. Select a scene, shot or clip on the timeline to target a change, review the
                structured edit proposal, and accept or reject it before rendering.
              </p>
            </div>

            <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
              {EDIT_CAPABILITIES.map((cap) => {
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

          {/* Left on desktop: Illustrative EDIT preview */}
          <div className="min-w-0 lg:order-1 lg:sticky lg:top-24">
            <Card
              aria-label="Illustrative EDIT mode workspace preview"
              className="overflow-hidden border-line-strong/80 bg-surface p-0 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sidebar px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Icon.film size={13} className="text-accent" />
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
                    EDIT · Media & Proposal
                  </span>
                </div>
                <span className="text-[11px] font-medium text-muted">
                  Illustrative preview · Not a live edit
                </span>
              </div>

              <div className="space-y-4 bg-bg/70 p-4 sm:p-5">
                {/* Media library strip */}
                <div className="rounded-md border border-line bg-surface p-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink">
                      Project media library
                    </span>
                    <span className="font-mono text-[10px] text-muted">
                      Real source timestamps
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {MEDIA_SOURCES.map((source) => (
                      <div
                        key={source.name}
                        className="rounded-xs border border-line bg-bg/70 p-2"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-mono text-[10.5px] font-semibold text-ink">
                            {source.name}
                          </span>
                          <span className="shrink-0 rounded-xs bg-surface px-1.5 py-0.5 text-[9.5px] text-muted border border-line">
                            {source.kind}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-muted">
                          {source.meta}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Timeline selection & audio track representation */}
                <div className="rounded-md border border-line bg-surface p-3.5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink">
                      Selection timeline (navigation & inspection)
                    </span>
                    <span className="font-mono text-[10px] text-ink">
                      Target: Scene 02 · 00:06–00:14
                    </span>
                  </div>

                  <div className="mt-3 space-y-2 font-mono text-[10px]">
                    <div className="flex items-center gap-2">
                      <span className="w-8 shrink-0 text-muted">V1</span>
                      <div className="grid flex-1 grid-cols-12 gap-1">
                        <div className="col-span-3 rounded-xs border border-line bg-sidebar px-1.5 py-1 text-muted truncate">
                          01 Hook
                        </div>
                        <div className="col-span-5 rounded-xs border landing-preview-selected landing-timeline-bar px-1.5 py-1 font-semibold text-ink truncate">
                          02 Demo A [selected]
                        </div>
                        <div className="col-span-4 rounded-xs border border-line bg-sidebar px-1.5 py-1 text-muted truncate">
                          03 Outro
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="w-8 shrink-0 text-muted">V2</span>
                      <div className="grid flex-1 grid-cols-12 gap-1">
                        <div className="col-span-4" />
                        <div className="col-span-4 rounded-xs border border-accent/30 bg-accentsoft/70 px-1.5 py-1 text-accent truncate">
                          BROLL_DESK.mp4
                        </div>
                        <div className="col-span-4" />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="w-8 shrink-0 text-muted">A1</span>
                      <div className="flex h-5 flex-1 items-center gap-0.5 rounded-xs border border-line bg-bg px-2">
                        {[35, 65, 80, 45, 20, 15, 75, 90, 60, 50, 85, 70, 40, 65, 55, 30].map(
                          (h, idx) => (
                            <span
                              key={idx}
                              style={{ height: `${Math.max(20, h)}%` }}
                              className={`flex-1 rounded-xs ${
                                idx === 4 || idx === 5
                                  ? 'landing-orange-dot opacity-80'
                                  : 'bg-ink/30'
                              }`}
                            />
                          ),
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Shared Composer conversational instruction & structured proposal */}
                <div className="rounded-md border border-line bg-surface p-3.5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 rounded-xs border border-line bg-bg px-2 py-0.5 font-mono text-[10px]">
                      <span className="text-muted">CREATE</span>
                      <span className="text-line-strong">/</span>
                      <span className="font-semibold text-accent">EDIT</span>
                    </div>
                    <span className="font-mono text-[10px] text-muted">
                      Shared Composer prompt
                    </span>
                  </div>

                  <p className="mt-2 rounded-xs border border-line bg-sidebar/70 px-2.5 py-2 text-[12px] text-ink">
                    “Trim the 0.8s pause in Scene 02 and insert BROLL_DESK.mp4 at 00:08.5 with clean captions.”
                  </p>

                  <div className="mt-2.5 rounded-xs border border-line bg-bg/75 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] font-semibold text-ink">
                        Structured edit proposal
                      </span>
                      <Badge tone="warn">Awaiting user approval</Badge>
                    </div>
                    <ul className="mt-1.5 space-y-1 text-[11.5px] text-muted">
                      <li>• Trim silence: CAM_A_01.mp4 (00:07.8 → 00:08.6)</li>
                      <li>• Overlay cutaway: BROLL_DESK.mp4 (00:08.5 → 00:12.0)</li>
                      <li>• Selective recheck: Scene 02 captions + audio mix</li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-2.5 text-[11.5px] text-muted">
                <span>Protected references are never copied into exports</span>
                <span className="font-mono text-[11px] text-ink">
                  Proposal → Approve → QA
                </span>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
}
