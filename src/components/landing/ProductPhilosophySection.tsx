import { Icon } from '../Icons';
import { Card } from '../ui';
import { PHILOSOPHY_PRINCIPLES } from './landingData';

export function ProductPhilosophySection() {
  return (
    <section
      id="philosophy"
      aria-labelledby="philosophy-heading"
      className="landing-section-anchor border-y border-line bg-sidebar/60 py-14 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-5">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
            Product philosophy
          </p>
          <h2
            id="philosophy-heading"
            className="mt-2.5 text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink sm:text-[34px]"
          >
            AI assists. <span className="landing-orange-accent">You decide.</span> Code creates the output.
          </h2>
          <p className="mt-3 text-[15px] leading-7 text-muted">
            Creative intelligence and controlled production work together. FRAMORA uses AI to assist with ideas,
            analysis and structured planning, while deterministic code handles actual video production.
          </p>
        </div>

        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {PHILOSOPHY_PRINCIPLES.map((item, idx) => {
            const PrincipleIcon = Icon[item.icon];
            const iconBoxClass =
              item.tone === 'accent'
                ? 'border-accent/20 bg-accentsoft text-accent'
                : item.tone === 'success'
                  ? 'border-success/25 bg-successsoft text-success-ink'
                  : 'border-line bg-bg text-ink';

            return (
              <Card
                key={item.title}
                className="landing-card-hover relative flex flex-col p-5 sm:p-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-md border ${iconBoxClass}`}
                  >
                    <PrincipleIcon size={17} />
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.1em] text-muted">
                    <span>STAGE {item.step}</span>
                    {idx < PHILOSOPHY_PRINCIPLES.length - 1 && (
                      <Icon.arrowRight size={13} className="hidden text-muted/70 md:inline" />
                    )}
                  </div>
                </div>

                <h3 className="mt-4 text-[16px] font-semibold text-ink">
                  {item.title}
                </h3>
                <p className="mt-2 text-[13.5px] leading-6 text-muted">
                  {item.description}
                </p>

                <div className="mt-auto pt-4">
                  <div
                    className={`h-0.5 w-10 rounded-full ${
                      idx === 1 ? 'landing-orange-rule' : 'bg-line-strong'
                    }`}
                    aria-hidden="true"
                  />
                </div>
              </Card>
            );
          })}
        </div>

        <p className="mt-5 text-[12.5px] text-muted">
          Development build boundary: deterministic local reference rendering and media QA run in-workspace;
          isolated cloud rendering workers remain pending.
        </p>
      </div>
    </section>
  );
}
