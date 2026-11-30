import { Icon } from '../Icons';
import { Badge, Card } from '../ui';
import { CREATIVE_STUDIOS } from './landingData';

export function CreativeStudiosSection() {
  return (
    <section
      id="studios"
      aria-labelledby="studios-heading"
      className="landing-section-anchor mx-auto max-w-6xl px-5 py-16 sm:py-20"
    >
      <div className="max-w-2xl">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
          Four creative studios
        </p>
        <h2
          id="studios-heading"
          className="mt-2.5 text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink sm:text-[34px]"
        >
          Four specialized studios across{' '}
          <span className="landing-orange-accent">CREATE and EDIT</span>
        </h2>
        <p className="mt-3 text-[15px] leading-7 text-muted">
          Each studio handles a focused stage of video creation or editing with clear inputs, revision tracking
          and honest verification boundaries.
        </p>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CREATIVE_STUDIOS.map((studio) => {
          const StudioIcon = Icon[studio.icon];
          return (
            <Card
              key={studio.title}
              className="landing-card-hover flex h-full flex-col p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-md border border-line bg-accentsoft/60 text-accent">
                  <StudioIcon size={19} />
                </span>
                <Badge tone={studio.statusTone}>{studio.statusLabel}</Badge>
              </div>

              <div className="mt-4 font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                {studio.modeScope}
              </div>
              <h3 className="mt-1 text-[16px] font-semibold text-ink">
                {studio.title}
              </h3>
              <p className="mb-5 mt-2 text-[13px] leading-6 text-muted">
                {studio.description}
              </p>

              <div className="mt-auto border-t border-line/80 pt-3.5">
                <div className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted">
                  Key output
                </div>
                <div className="mt-1 text-[12.5px] font-medium text-ink">
                  {studio.keyOutput}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
