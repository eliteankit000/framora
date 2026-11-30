import { Icon } from '../Icons';
import { Badge } from '../ui';
import { WORKFLOW_STAGES } from './landingData';

export function ProductionWorkflowSection() {
  return (
    <section
      id="how"
      aria-labelledby="how-heading"
      className="landing-section-anchor border-y border-line bg-sidebar/60 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-5">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
            End-to-end production workflow
          </p>
          <h2
            id="how-heading"
            className="mt-2.5 text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink sm:text-[34px]"
          >
            Four steps, each one{' '}
            <span className="landing-orange-accent">auditable</span>
          </h2>
          <p className="mt-2.5 text-[15px] leading-7 text-muted">
            Every stage has defined inputs, decisions and outputs. Nothing in the pipeline reports success it
            cannot prove.
          </p>
        </div>

        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STAGES.map((stage, idx) => (
            <div
              key={stage.number}
              className="landing-card-hover flex h-full flex-col rounded-lg border border-line bg-surface p-5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold text-accent">
                  <span className="h-1.5 w-1.5 rounded-full landing-orange-dot" aria-hidden="true" />
                  STAGE {stage.number}
                </span>
                {idx < WORKFLOW_STAGES.length - 1 && (
                  <Icon.arrowRight size={13} className="hidden text-muted/70 lg:inline" />
                )}
              </div>

              <h3 className="mt-3.5 text-[15.5px] font-semibold text-ink">
                {stage.title}
              </h3>
              <p className="mt-2 text-[13px] leading-6 text-muted">
                {stage.description}
              </p>

              <div className="mt-auto pt-4">
                <Badge tone={stage.verified ? 'success' : 'warn'} className="h-auto whitespace-normal py-0.5 leading-tight">
                  {stage.verified ? (
                    <Icon.check size={11} />
                  ) : (
                    <Icon.clock size={11} />
                  )}
                  {stage.artifactLabel}
                </Badge>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-lg border border-line bg-surface px-4 py-3 text-[12.5px] leading-5 text-muted">
          <strong className="font-semibold text-ink">Current execution boundary:</strong>{' '}
          The development build validates scripts, DNA evidence, visual references and local reference renders
          in-workspace. Production cloud workers, isolated container style verification and public style
          publication remain pending.
        </div>
      </div>
    </section>
  );
}
