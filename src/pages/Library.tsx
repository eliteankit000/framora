import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton, cx } from '../components/ui';
import { MediaPlayer, QACheckList } from '../components/shared';
import { useApi } from '../lib/hooks';

type Style = {
  id: string; name: string; category: string; description: string; ratios: string[]; resolutions: string[];
  example_status: string; tags: string[]; version: number; qa_report: any; published_at: string;
};

export default function Library() {
  const { data, loading, error } = useApi<{ styles: Style[] }>('/api/animation-styles');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [ratio, setRatio] = useState('all');
  const [open, setOpen] = useState<Style | null>(null);

  const categories = useMemo(() => Array.from(new Set((data?.styles ?? []).map((s) => s.category))), [data]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.styles ?? []).filter((s) =>
      (category === 'all' || s.category === category)
      && (ratio === 'all' || s.ratios.includes(ratio))
      && (!q || `${s.name} ${s.description} ${s.tags.join(' ')}`.toLowerCase().includes(q)),
    );
  }, [data, query, category, ratio]);

  return (
    <div>
      <PageHeader
        title="Animation Library"
        description="Styles appear only with recorded isolated-runner evidence and passing QA. The current reference renderer does not meet that gate; imported skills are never run."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-[240px]">
          <Icon.search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search styles…" className="pl-8" />
        </div>
        <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-[180px]">
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select value={ratio} onChange={(e) => setRatio(e.target.value)} className="w-[150px]">
          <option value="all">Any ratio</option>
          <option value="9:16">9:16</option>
          <option value="16:9">16:9</option>
          <option value="1:1">1:1</option>
        </Select>
        <span className="ml-auto text-[12px] text-muted">{filtered.length} published</span>
      </div>

      {error && <Card className="mb-4 border-danger/30 bg-dangersoft p-3 text-[13px] text-danger">{error}</Card>}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-72" />)}</div>
      ) : !filtered.length ? (
        <Card><EmptyState icon={<Icon.film size={18} />} title="No styles match" description="Try clearing the filters. Unpublished drafts are invisible to users by design." action={<Button onClick={() => { setQuery(''); setCategory('all'); setRatio('all'); }}>Clear filters</Button>} /></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((s) => (
            <Card key={s.id} className="flex gap-3 p-3">
              <div className="w-[112px] shrink-0">
                <MediaPlayer src={`/api/animation-styles/${s.id}/example`} className="aspect-[9/16] w-full" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-1">
                  <h3 className="truncate text-[13.5px] font-semibold">{s.name}</h3>
                  <Badge tone="success">verified</Badge>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge tone="accent">{s.category}</Badge>
                  {s.ratios.slice(0, 2).map((r) => <Badge key={r}>{r}</Badge>)}
                </div>
                <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-[18px] text-muted">{s.description}</p>
                <div className="mt-2.5 flex gap-1.5">
                  <Button size="sm" className="flex-1" onClick={() => setOpen(s)} icon={<Icon.eye size={12} />}>Details</Button>
                  <Link to={`/app/studios/video?style=${encodeURIComponent(s.id)}`} className="flex-1"><Button size="sm" variant="primary" className="w-full">Use</Button></Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:p-8">
          <div className="fixed inset-0 bg-[#262624]/30" onClick={() => setOpen(null)} />
          <div className="relative w-full max-w-3xl animate-fadeIn rounded-xl border border-line bg-surface shadow-lg">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="text-[15px] font-semibold">{open.name}</h2>
                <p className="text-[11.5px] text-muted">{open.category} · v{open.version} · published {new Date(open.published_at).toLocaleDateString()}</p>
              </div>
              <button onClick={() => setOpen(null)} aria-label="Close" className="text-muted hover:text-ink"><Icon.x size={17} /></button>
            </div>
            <div className="grid gap-4 p-4 sm:grid-cols-[240px_1fr]">
              <MediaPlayer src={`/api/animation-styles/${open.id}/example`} className="aspect-[9/16] w-full" />
              <div>
                <p className="text-[12.5px] leading-6 text-muted">{open.description}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px]">
                  <div className="rounded-md border border-line bg-bg px-2 py-1.5"><div className="text-muted">Ratios</div><div className="font-medium">{open.ratios.join(', ')}</div></div>
                  <div className="rounded-md border border-line bg-bg px-2 py-1.5"><div className="text-muted">Resolutions</div><div className="font-medium">{open.resolutions.join(', ') || '—'}</div></div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">{open.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>
                {open.qa_report?.checks && (
                  <div className="mt-3 rounded-md border border-line bg-bg p-2.5">
                    <div className="mb-1.5 text-[11.5px] font-medium">Verification QA</div>
                    <QACheckList checks={open.qa_report.checks} />
                  </div>
                )}
                <p className="mt-3 text-[11px] leading-5 text-muted">
                  The example MP4 is a preview only. It is never copied into your output, and never used as a renderer.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
