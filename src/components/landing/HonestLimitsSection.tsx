import { Icon } from '../Icons';
import { Card } from '../ui';
import { HONEST_LIMITS } from './landingData';

export function HonestLimitsSection() {
  return (
    <section
      id="limits"
      aria-labelledby="limits-heading"
      className="landing-section-anchor border-t border-line bg-sidebar/60 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-5">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
            Honest limits
          </p>
          <h2
            id="limits-heading"
            className="mt-2.5 text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink sm:text-[34px]"
          >
            Built on evidence, not{' '}
            <span className="landing-orange-accent">inflated promises</span>
          </h2>
          <p className="mt-2.5 text-[14.5px] leading-7 text-muted">
            What this build does not pretend — explicit boundaries kept visible across product decisions.
          </p>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {HONEST_LIMITS.map((limit) => (
            <Card key={limit.title} className="flex h-full flex-col p-5">
              <div className="flex items-center gap-2 text-ink">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-bg text-muted">
                  <Icon.info size={14} />
                </span>
                <h3 className="text-[14.5px] font-semibold text-ink">
                  {limit.title}
                </h3>
              </div>
              <p className="mt-3 text-[13px] leading-6 text-muted">
                {limit.description}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
