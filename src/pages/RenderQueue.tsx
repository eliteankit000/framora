import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { Badge, Button, ButtonLink, Card, EmptyState, IconButton, PageHeader, Segmented, Skeleton, Table, Td, Tr, cx, useToast } from '../components/ui';
import { DownloadLink, JobProgress, JobStateBadge, QACheckList } from '../components/shared';
import { useApi, usePoll } from '../lib/hooks';
import { api } from '../lib/api';
import { dateTime, timeAgo } from '../lib/format';

export default function RenderQueue() {
  const [params, setParams] = useSearchParams();
  const jobId = params.get('job');
  const list = useApi<{ jobs: any[] }>('/api/render-jobs');
  const job = useApi<any>(jobId ? `/api/render-jobs/${jobId}` : null, [jobId]);
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');
  const { push } = useToast();

  const active = (list.data?.jobs ?? []).some((j) => !['completed', 'failed', 'cancelled'].includes(j.status));
  usePoll(() => { void list.reload(true); if (jobId) void job.reload(true); }, active, 2000);
  useEffect(() => { const t = setInterval(() => { void list.reload(true); }, 12000); return () => clearInterval(t); }, [list]);

  const jobs = (list.data?.jobs ?? []).filter((j) =>
    filter === 'all' ? true : filter === 'active' ? !['completed', 'failed', 'cancelled'].includes(j.status) : ['completed', 'failed', 'cancelled'].includes(j.status),
  );

  const act = async (id: string, action: 'cancel' | 'retry' | 'approve') => {
    try {
      await api.post(`/api/render-jobs/${id}/${action}`, {});
      push({ title: action === 'approve' ? 'Approved — render queued' : `Job ${action === 'cancel' ? 'cancelled' : 'requeued'}`, tone: 'success' });
      await list.reload(true);
      if (jobId) await job.reload(true);
    } catch (err: any) {
      push({ title: 'Action failed', description: err.message, tone: 'error' });
    }
  };

  return (
    <div>
      <PageHeader
        title="Render Queue"
        description="Durable jobs with real state transitions. Failures stay visible with a user-safe reason and an admin-only diagnostic."
        actions={<Button icon={<Icon.refresh size={14} />} onClick={() => { void list.reload(); if (jobId) void job.reload(); }}>Refresh</Button>}
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_460px]">
        <div>
          <div className="mb-3 flex items-center gap-2">
            <Segmented value={filter} onChange={setFilter} options={[{ id: 'all', label: 'All' }, { id: 'active', label: 'Active' }, { id: 'done', label: 'Finished' }]} />
            <span className="ml-auto text-[12px] text-muted">{jobs.length} job{jobs.length === 1 ? '' : 's'}</span>
          </div>

          {list.loading ? <Skeleton className="h-64" /> : !jobs.length ? (
            <Card><EmptyState icon={<Icon.list size={18} />} title="No render jobs" description="Start a storyboard in Video Studio to create a job." action={<ButtonLink to="/app/studios/video" size="sm" variant="primary">Open Video Studio</ButtonLink>} /></Card>
          ) : (
            <Card className="overflow-hidden">
              <Table head={['Project', 'Status', 'Progress', 'Created', <span key="actions" className="sr-only">Actions</span>]}>
                {jobs.map((j) => (
                  <Tr key={j.id} className={cx(jobId === j.id && 'bg-accentsoft/30')} onClick={() => setParams({ job: j.id })}>
                    <Td>
                      <div className="font-medium">{j.project_name}</div>
                      <div className="font-mono text-[10.5px] text-muted">{j.id.slice(0, 14)}… · {j.engine}</div>
                    </Td>
                    <Td><JobStateBadge status={j.status} /></Td>
                    <Td className="w-[150px]"><JobProgress status={j.status} progress={j.progress} /></Td>
                    <Td className="whitespace-nowrap text-muted">{timeAgo(j.created_at)}</Td>
                    <Td>
                      <div className="flex items-center gap-1">
                        {j.status === 'awaiting_review' && <Button size="sm" variant="primary" onClick={async (e) => { e.stopPropagation(); await act(j.id, 'approve'); }}>Approve</Button>}
                        {!['completed', 'failed', 'cancelled', 'awaiting_review'].includes(j.status) && (
                          <Button size="sm" variant="ghost" aria-label={`Cancel render job for ${j.project_name}`} title="Cancel render job" onClick={async (e) => { e.stopPropagation(); await act(j.id, 'cancel'); }}><Icon.x size={13} /></Button>
                        )}
                        {['failed', 'cancelled'].includes(j.status) && (
                          <Button size="sm" onClick={async (e) => { e.stopPropagation(); await act(j.id, 'retry'); }} icon={<Icon.refresh size={12} />}>Retry</Button>
                        )}
                        {j.status === 'completed' && <Badge tone="success">{j.output_count} output</Badge>}
                      </div>
                    </Td>
                  </Tr>
                ))}
              </Table>
            </Card>
          )}
        </div>

        <div>
          {!jobId ? (
            <Card><EmptyState icon={<Icon.info size={17} />} title="Select a job" description="Pick a job to inspect its events, storyboard and measured QA report." className="py-16" /></Card>
          ) : job.loading ? <Skeleton className="h-96" /> : !job.data ? (
            <Card><EmptyState icon={<Icon.alert size={17} />} title="Job not found" /></Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="flex items-start justify-between border-b border-line px-3.5 py-2.5">
                <div>
                  <h2 className="text-[13.5px] font-semibold">{job.data.project?.name}</h2>
                  <p className="font-mono text-[10.5px] text-muted">{job.data.job.id}</p>
                </div>
                <div className="flex items-center gap-1">
                  <IconButton label="Close job details" onClick={() => setParams({})}><Icon.x size={15} /></IconButton>
                </div>
              </div>
              <div className="space-y-3 p-3.5">
                <div className="flex items-center justify-between">
                  <JobStateBadge status={job.data.job.status} />
                  <span className="font-mono text-[11px] text-muted">attempt {job.data.job.attempts} · cache {job.data.job.cache_hits}/{job.data.job.cache_misses}</span>
                </div>
                <JobProgress status={job.data.job.status} progress={job.data.job.progress} />

                {job.data.job.error_user && <Card role="alert" className="border-danger/30 bg-dangersoft p-2.5 text-[12px] text-danger-ink">{job.data.job.error_user}</Card>}

                <div className="flex flex-wrap gap-1.5">
                  {job.data.job.status === 'awaiting_review' && <Button size="sm" variant="primary" onClick={() => act(job.data.job.id, 'approve')}>Approve &amp; render</Button>}
                  {['failed', 'cancelled'].includes(job.data.job.status) && <Button size="sm" onClick={() => act(job.data.job.id, 'retry')}>Retry</Button>}
                  {!['completed', 'failed', 'cancelled'].includes(job.data.job.status) && <Button size="sm" variant="danger" onClick={() => act(job.data.job.id, 'cancel')}>Cancel</Button>}
                  {job.data.output && <DownloadLink jobId={job.data.job.id} size={job.data.output.size} />}
                  <ButtonLink to={`/app/studios/video?project=${job.data.project.id}&job=${job.data.job.id}`} size="sm" variant="ghost">Open in studio</ButtonLink>
                </div>

                {job.data.job.status === 'awaiting_review' && (
                  <img src={`/api/render-jobs/${job.data.job.id}/storyboard`} alt="Storyboard" className="w-full rounded-md border border-line" />
                )}

                {job.data.output && (
                  <div className="rounded-md border border-line bg-bg p-2.5">
                    <div className="mb-1 flex items-center justify-between text-[11.5px] font-medium">
                      <span>Output</span>
                      <span className="font-mono">{(job.data.output.size / 1024 / 1024).toFixed(1)} MiB · {job.data.output.duration}s</span>
                    </div>
                    <QACheckList checks={job.data.output.qa.checks} />
                  </div>
                )}

                <div>
                  <div className="mb-1 text-[11.5px] font-medium">Events</div>
                  <div className="max-h-[240px] overflow-y-auto rounded-md border border-line bg-bg p-1.5 scroll-thin">
                    {job.data.events.map((e: any) => (
                      <div key={e.id} className="flex gap-2 px-1 py-0.5 font-mono text-[10.5px]">
                        <span className="w-[46px] shrink-0 text-muted">{new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        <span className={cx('w-[58px] shrink-0', e.type === 'error' || e.type === 'qa_fail' ? 'text-danger-ink' : e.type === 'completed' || e.type === 'qa_pass' ? 'text-success-ink' : e.type === 'warn' ? 'text-warn-ink' : 'text-muted')}>{e.type}</span>
                        <span className="flex-1 leading-4">{e.message}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="rounded-md border border-line bg-bg px-2 py-1"><div className="text-muted">Queued</div><div>{dateTime(job.data.job.queued_at)}</div></div>
                  <div className="rounded-md border border-line bg-bg px-2 py-1"><div className="text-muted">Finished</div><div>{dateTime(job.data.job.finished_at)}</div></div>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
