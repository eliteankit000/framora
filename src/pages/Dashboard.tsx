import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useApi } from '../lib/hooks';
import { Icon } from '../components/Icons';
import { Badge, Button, ButtonLink, Card, EmptyState, PageHeader, SectionHeader, Skeleton, Stat, Table, Td, Tr, cx } from '../components/ui';
import { JobProgress, JobStateBadge, ListSkeleton, ScoreRing } from '../components/shared';
import { bytes, timeAgo, duration } from '../lib/format';

type Dash = {
  projects?: any[];
  jobs?: any[];
  scripts?: any[];
  counts?: { projects?: number; scripts?: number; renders?: number; dna?: number; profiles?: number };
  storageBytes?: number;
  usage?: { kind: string; q?: number; quantity?: number }[];
};

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi<Dash>('/api/dashboard');
  const usageApi = useApi<any>('/api/usage');

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const activeJobs = (data?.jobs ?? []).filter((j) => !['completed', 'failed', 'cancelled'].includes(j.status));
  const usageRows = data?.usage ?? usageApi.data?.usage ?? [];
  const renderMinutesEntry = usageRows.find((u: any) => u.kind === 'render_minutes');
  const renderMinutes = Number(renderMinutesEntry?.q ?? renderMinutesEntry?.quantity ?? 0);
  const storageBytes = data?.storageBytes ?? usageApi.data?.storage?.bytes ?? 0;

  return (
    <div>
      <PageHeader
        title={`${greeting}, ${user?.displayName?.split(' ')[0] ?? 'there'}`}
        description="Everything held to the same standard: measured, labelled, and visible."
        actions={
          <>
            <Button icon={<Icon.refresh size={14} />} onClick={() => { void reload(true); void usageApi.reload(true); }}>Refresh</Button>
            <ButtonLink to="/app/studios/projects" variant="primary" icon={<Icon.plus size={14} />}>New project</ButtonLink>
          </>
        }
      />

      {error && <Card role="alert" className="mb-4 border-danger/30 bg-dangersoft p-3 text-[13px] text-danger-ink">{error}</Card>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[92px]" />) : (
          <>
            <Stat label="Active projects" value={data?.counts?.projects ?? 0} hint={`${data?.counts?.dna ?? 0} DNA collections`} icon={<Icon.folder size={15} />} />
            <Stat label="Scripts saved" value={data?.counts?.scripts ?? 0} hint="Each counted by code" icon={<Icon.pen size={15} />} />
            <Stat label="Renders completed" value={data?.counts?.renders ?? 0} hint={`${renderMinutes.toFixed(1)} min rendered`} icon={<Icon.video size={15} />} />
            <Stat label="Private storage" value={bytes(storageBytes)} hint="2 GB beta quota" icon={<Icon.layers size={15} />} />
          </>
        )}
      </div>

      {activeJobs.length > 0 && (
        <Card className="mt-4 border-accent/30 bg-accentsoft/40 p-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[13px] font-medium">
              <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none" />
              {activeJobs.length} render{activeJobs.length > 1 ? 's' : ''} in flight
            </span>
            <Link to="/app/studios/queue" className="text-[12.5px] text-accent hover:underline">Open queue</Link>
          </div>
          <div className="mt-2.5 space-y-2">
            {activeJobs.slice(0, 2).map((j) => (
              <div key={j.id} className="rounded-md border border-line bg-surface p-2.5">
                <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                  <span className="font-medium">{j.project_name}</span>
                  <JobStateBadge status={j.status} />
                </div>
                <JobProgress status={j.status} progress={j.progress} />
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div>
          <SectionHeader
            title="Recent projects"
            action={<Link to="/app/studios/projects" className="text-[12.5px] text-muted hover:text-ink inline-flex items-center gap-1">All projects <Icon.chevronRight size={13} /></Link>}
          />
          {loading ? <ListSkeleton rows={3} /> : !(data?.projects?.length) ? (
            <Card>
              <EmptyState
                icon={<Icon.folder size={18} />}
                title="No projects yet"
                description="A project holds your script versions, voiceover, references, style choice and render history."
                action={<ButtonLink to="/app/studios/projects" variant="primary" size="sm" icon={<Icon.plus size={13} />}>Create a project</ButtonLink>}
              />
            </Card>
          ) : (
            <div className="space-y-2">
              {(data?.projects ?? []).map((p) => (
                <Link
                  key={p.id}
                  to={`/app/studios/projects/${p.id}`}
                  className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Card className="group p-3.5 transition-colors hover:border-line-strong">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-[13.5px] font-medium">{p.name}</h3>
                          <Badge tone={p.language === 'hi' ? 'info' : p.language === 'hinglish' ? 'warn' : 'neutral'}>
                            {p.language === 'hi' ? 'हिंदी' : p.language === 'hinglish' ? 'Hinglish' : 'English'}
                          </Badge>
                          <Badge>{p.format === 'short' ? 'Short' : 'Long'} · {p.aspect_ratio}</Badge>
                        </div>
                        <p className="mt-1 line-clamp-1 text-[12.5px] text-muted">{p.description || 'No description'}</p>
                        <div className="mt-1.5 flex items-center gap-3 text-[11.5px] text-muted">
                          <span className="inline-flex items-center gap-1"><Icon.pen size={11} /> {p.script_count} script{p.script_count === 1 ? '' : 's'}</span>
                          <span className="inline-flex items-center gap-1"><Icon.clock size={11} /> {timeAgo(p.updated_at)}</span>
                        </div>
                      </div>
                      <Icon.chevronRight size={15} className="mt-1 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink motion-reduce:transition-none" />
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}

          <div className="mt-6">
            <SectionHeader
              title="Recent scripts"
              action={<Link to="/app/studios/script" className="text-[12.5px] text-muted hover:text-ink inline-flex items-center gap-1">Script Studio <Icon.chevronRight size={13} /></Link>}
            />
            {loading ? <Skeleton className="h-32" /> : !(data?.scripts?.length) ? (
              <Card><EmptyState icon={<Icon.pen size={18} />} title="No scripts yet" description="Generate a script and it will be counted, scored and versioned here." /></Card>
            ) : (
              <Card className="overflow-hidden">
                <Table head={['Title', 'Length', 'Score', 'Updated']}>
                  {(data?.scripts ?? []).map((s) => (
                    <Tr key={s.id} onClick={() => navigate(`/app/studios/projects/${s.project_id}?tab=script&script=${s.id}`)}>
                      <Td className="max-w-[220px]"><span className="block truncate font-medium">{s.title}</span></Td>
                      <Td>
                        <span className={cx('font-mono text-[12px]', s.count_pass ? 'text-success-ink' : 'text-muted')}>
                          {s.actual_count}/{s.target_count}
                        </span>
                        {s.count_pass ? <Icon.check size={12} className="ml-1 inline text-success-ink" /> : null}
                      </Td>
                      <Td>{s.score != null ? <ScoreRing score={s.score} size={30} /> : <span className="text-muted">—</span>}</Td>
                      <Td className="whitespace-nowrap text-muted">{timeAgo(s.updated_at)}</Td>
                    </Tr>
                  ))}
                </Table>
              </Card>
            )}
          </div>
        </div>

        <div>
          <SectionHeader title="Render activity" action={<Link to="/app/studios/queue" className="text-[12.5px] text-muted hover:text-ink inline-flex items-center gap-1">Queue <Icon.chevronRight size={13} /></Link>} />
          {loading ? <ListSkeleton rows={3} /> : !(data?.jobs?.length) ? (
            <Card>
              <EmptyState icon={<Icon.video size={18} />} title="No renders yet" description="Prepare a production in Video Studio to see job progress here." action={<ButtonLink to="/app/studios/video" size="sm">Open Video Studio</ButtonLink>} />
            </Card>
          ) : (
            <Card className="divide-y divide-line">
              {(data?.jobs ?? []).map((j) => (
                <Link key={j.id} to={`/app/studios/queue?job=${j.id}`} className="block w-full p-3 text-left transition-colors hover:bg-hover/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12.5px] font-medium">{j.project_name}</span>
                    <JobStateBadge status={j.status} />
                  </div>
                  <div className="mt-1.5"><JobProgress status={j.status} progress={j.progress} /></div>
                  <div className="mt-1 text-[11px] text-muted">{timeAgo(j.created_at)} · engine {j.engine}</div>
                </Link>
              ))}
            </Card>
          )}

          <div className="mt-6">
            <SectionHeader title="Beta quota" />
            <Card className="space-y-3 p-4">
              {[
                { label: 'Renders', used: data?.counts?.renders ?? 0, max: 20, unit: '' },
                { label: 'Storage', used: storageBytes, max: 2 * 1024 * 1024 * 1024, unit: 'bytes' },
                { label: 'Render minutes', used: renderMinutes, max: 120, unit: 'min' },
              ].map((q) => (
                <div key={q.label}>
                  <div className="mb-1 flex items-center justify-between text-[12px]">
                    <span className="text-muted">{q.label}</span>
                    <span className="font-mono text-[11.5px]">
                      {q.unit === 'bytes' ? bytes(q.used) : q.used.toFixed(q.unit === 'min' ? 1 : 0)} / {q.unit === 'bytes' ? bytes(q.max) : q.max}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`${q.label} quota`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(Math.min(100, (q.used / q.max) * 100))}
                    className="h-1.5 overflow-hidden rounded-full bg-subtle"
                  >
                    <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (q.used / q.max) * 100)}%` }} />
                  </div>
                </div>
              ))}
              <p className="pt-1 text-[11.5px] leading-5 text-muted">
                Quotas are enforced server-side. Failed or cancelled jobs do not consume render minutes.
              </p>
            </Card>
          </div>

          <div className="mt-6">
            <SectionHeader title="Jump back in" />
            <div className="grid gap-2">
              {[
                { to: '/app/studios/script', label: 'Generate a script', icon: 'pen' as const, hint: 'Exact length + score' },
                { to: '/app/studios/dna', label: 'Analyse a transcript', icon: 'dna' as const, hint: 'Evidence ledger' },
                { to: '/app/studios/references', label: 'Build a reference profile', icon: 'image' as const, hint: 'Measured from your media' },
                { to: '/app/studios/library', label: 'Browse animation styles', icon: 'film' as const, hint: 'Verified previews only' },
              ].map((a) => {
                const Ico = Icon[a.icon];
                return (
                  <Link key={a.to} to={a.to} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3 transition-colors hover:bg-hover/50">
                    <span className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-bg text-accent"><Ico size={15} /></span>
                    <span className="flex-1">
                      <span className="block text-[12.5px] font-medium">{a.label}</span>
                      <span className="block text-[11.5px] text-muted">{a.hint}</span>
                    </span>
                    <Icon.chevronRight size={14} className="text-line" />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
