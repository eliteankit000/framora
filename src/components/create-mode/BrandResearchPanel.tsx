import { useEffect, useState } from 'react';
import { Icon } from '../Icons';
import { Alert, Badge, Button, Card, Field, Input, Select, Textarea, useToast } from '../ui';
import { createStudioApi } from '../../lib/create-mode-api';

function safeJson<T>(v: unknown, fb: T): T {
  if (v === null || v === undefined) return fb;
  if (typeof v === 'string') {
    try { return JSON.parse(v) as T; } catch { return fb; }
  }
  return v as T;
}

export function BrandPanel({ projectId }: { projectId: string }) {
  const { push } = useToast();
  const [profiles, setProfiles] = useState<any[]>([]);
  const [niches, setNiches] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<{ profile: any; revisions: any[]; sources: any[] } | null>(null);
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('');
  const [niche, setNiche] = useState('');
  const [customNiche, setCustomNiche] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const loadList = async () => {
    const res = await createStudioApi.listBrandProfiles();
    setProfiles(res.profiles);
    setNiches(res.suggestedNiches);
    if (!selectedId && res.profiles[0]) setSelectedId(res.profiles[0].id);
  };

  const loadDetail = async (id: string) => {
    if (!id) { setDetail(null); return; }
    const d = await createStudioApi.getBrandProfile(id);
    setDetail(d);
  };

  useEffect(() => { loadList().catch(() => {}); }, []);
  useEffect(() => { loadDetail(selectedId).catch(() => {}); }, [selectedId]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const res = await createStudioApi.createBrandProfile({
        name: name.trim(),
        industry: industry.trim(),
        niche,
        customNiche: customNiche.trim(),
      });
      setName('');
      await loadList();
      setSelectedId(res.profileId);
      push({ title: 'Brand profile draft created', tone: 'success' });
    } catch (e: any) {
      push({ title: e?.message || 'Failed to create brand profile', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddUrlSource = async () => {
    if (!selectedId || !sourceUrl.trim()) return;
    setBusy(true);
    try {
      const out = await createStudioApi.addBrandSource(selectedId, {
        category: 'website_url',
        title: sourceTitle.trim() || sourceUrl.trim(),
        projectId: projectId || null,
        sourceUrl: sourceUrl.trim(),
      });
      setSourceUrl('');
      setSourceTitle('');
      await loadDetail(selectedId);
      push({ title: `Source status: ${out.extractionStatus}`, tone: out.extractionStatus === 'extracted' ? 'success' : 'info' });
    } catch (e: any) {
      push({ title: e?.message || 'Source intake failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleAnalyzeSources = async () => {
    if (!selectedId) return;
    setBusy(true);
    try {
      await createStudioApi.analyzeBrandSources(selectedId);
      await loadDetail(selectedId);
      push({ title: 'Brand suggestions generated with source citations', tone: 'success' });
    } catch (e: any) {
      push({ title: e?.message || 'Brand analysis failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const latestRev = detail?.revisions?.[0] || null;
  const evidenceList = safeJson<any[]>(latestRev?.evidence_json, []);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-ink">Create Brand Profile</h2>
            <Badge tone="neutral">Separated from campaign brief</Badge>
          </div>
          <Field label="Brand Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Framora Labs" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Industry">
              <Input value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="e.g. Software / Media" />
            </Field>
            <Field label="Niche Category">
              <Select value={niche} onChange={(e) => setNiche(e.target.value)}>
                <option value="">Select suggested niche...</option>
                {niches.map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Or Custom Niche">
            <Input value={customNiche} onChange={(e) => setCustomNiche(e.target.value)} placeholder="Optional custom niche" />
          </Field>
          <Button variant="primary" loading={busy} disabled={!name.trim()} onClick={handleCreate}>
            Create Brand Profile
          </Button>
        </Card>

        <Card className="p-4 space-y-3">
          <h2 className="text-[15px] font-semibold text-ink">Active Profiles ({profiles.length})</h2>
          {profiles.length === 0 ? (
            <p className="text-[13px] text-muted">No permanent brand profiles yet. Brand setup stays optional and never blocks script or research prompts.</p>
          ) : (
            <div className="space-y-2">
              <Select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.status})</option>
                ))}
              </Select>
              {detail?.profile && (
                <div className="rounded-lg border border-line bg-canvas p-3 space-y-2 text-[12.5px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{detail.profile.name}</span>
                    <Badge tone={detail.profile.status === 'approved' ? 'success' : 'accent'}>{detail.profile.status}</Badge>
                  </div>
                  <div className="text-muted">Niche: {detail.profile.niche || detail.profile.custom_niche || 'Unassigned'}</div>
                  <div className="text-muted">Revisions: {detail.revisions.length} · Sources: {detail.sources.length}</div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant="secondary" loading={busy} onClick={handleAnalyzeSources}>Analyze Sources</Button>
                    {latestRev && detail.profile.approved_revision_id !== latestRev.id && (
                      <Button
                        size="sm"
                        variant="primary"
                        loading={busy}
                        onClick={async () => {
                          await createStudioApi.approveBrandProfile(detail.profile.id, latestRev.id, latestRev.content_hash);
                          await loadList();
                          await loadDetail(detail.profile.id);
                          push({ title: 'Brand profile revision approved', tone: 'success' });
                        }}
                      >
                        Approve Revision #{latestRev.revision_number}
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {detail?.profile && (
        <Card className="p-4 space-y-3">
          <h3 className="text-[14px] font-semibold text-ink">Source & URL Intake (SSRF-Guarded + Evidence Status)</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            <Input value={sourceTitle} onChange={(e) => setSourceTitle(e.target.value)} placeholder="Source title" />
            <Input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://example.com/about" />
            <Button variant="secondary" loading={busy} disabled={!sourceUrl.trim()} onClick={handleAddUrlSource}>
              Fetch Public HTTPS Source
            </Button>
          </div>
          {evidenceList.length > 0 && (
            <div className="space-y-1.5 pt-2">
              <div className="text-[12px] font-medium text-muted">Evidence Ledger (unverified suggestions stay explicitly tagged):</div>
              {evidenceList.slice(0, 5).map((ev, idx) => (
                <div key={idx} className="rounded border border-line bg-canvas p-2 text-[12px] flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-ink">{ev.field}: {String(ev.value).slice(0, 140)}</div>
                    <div className="text-muted">Source: {ev.sourceLocation} · Extracted {ev.extractedAt}</div>
                  </div>
                  <Badge tone={ev.verifiedByUser ? 'success' : 'warn'}>{ev.evidenceStatus}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

export function ResearchBriefPanel({ projectId }: { projectId: string }) {
  const { push } = useToast();
  const [query, setQuery] = useState('');
  const [niche, setNiche] = useState('');
  const [country, setCountry] = useState('US');
  const [platform, setPlatform] = useState('youtube_shorts');
  const [runs, setRuns] = useState<any[]>([]);
  const [ideas, setIdeas] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [briefTitle, setBriefTitle] = useState('');
  const [briefObjective, setBriefObjective] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    const [r, c] = await Promise.all([createStudioApi.listResearch(), createStudioApi.listCampaigns(projectId || undefined)]);
    setRuns(r.runs);
    setIdeas(r.ideas);
    setCampaigns(c.campaigns);
  };

  useEffect(() => { refresh().catch(() => {}); }, [projectId]);

  const handleResearch = async () => {
    if (!query.trim()) return;
    setBusy(true);
    try {
      const out = await createStudioApi.runResearch({
        projectId: projectId || null,
        query: query.trim(),
        niche: niche.trim() || undefined,
        country,
        platform,
        requestedCount: 8,
      });
      await refresh();
      push({ title: `Research run ${out.status}: ${out.ideas.length} ranked ideas`, tone: 'success' });
    } catch (e: any) {
      push({ title: e?.message || 'Research run failed', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCampaign = async () => {
    if (!briefTitle.trim()) return;
    setBusy(true);
    try {
      await createStudioApi.createCampaign({
        projectId: projectId || null,
        title: briefTitle.trim(),
        objective: briefObjective.trim(),
        niche: niche.trim(),
        primaryPlatform: platform,
      });
      setBriefTitle('');
      setBriefObjective('');
      await refresh();
      push({ title: 'Campaign brief saved', tone: 'success' });
    } catch (e: any) {
      push({ title: e?.message || 'Failed to save brief', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const latestLimitations = safeJson<string[]>(runs[0]?.limitations_json, []);

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-ink">Evidence-Backed Topic & Trend Research</h2>
          <Badge tone="info">7 Bounded Research Agents</Badge>
        </div>
        <div className="grid gap-2 sm:grid-cols-4">
          <Input className="sm:col-span-2" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ask: Find 20 trending topics in my niche..." />
          <Input value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="Niche (optional)" />
          <div className="flex gap-2">
            <Select value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="US">US</option>
              <option value="IN">IN</option>
              <option value="GB">GB</option>
              <option value="CA">CA</option>
            </Select>
            <Button variant="primary" loading={busy} disabled={!query.trim()} onClick={handleResearch}>Run</Button>
          </div>
        </div>
        {latestLimitations.length > 0 && (
          <Alert tone="info" title="Source & Data Availability Disclosure">
            {latestLimitations.join(' ')}
          </Alert>
        )}
      </Card>

      <Card className="p-4 space-y-3">
        <h3 className="text-[14px] font-semibold text-ink">Idea History & Ranking ({ideas.length})</h3>
        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {ideas.map((idea) => {
            const scores = safeJson<any>(idea.scores_json, {});
            return (
              <div key={idea.id} className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[13.5px] font-semibold text-ink">
                    #{idea.rank_order} · {idea.title}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="neutral">{idea.trend_category}</Badge>
                    <Badge tone={idea.status === 'SELECTED' ? 'success' : 'accent'}>{idea.status}</Badge>
                    {scores.overall && <Badge tone="info">Score {scores.overall}</Badge>}
                  </div>
                </div>
                <p className="text-[12px] text-muted">{idea.original_angle}</p>
                <p className="text-[12px] text-ink"><strong>Hook:</strong> {idea.suggested_hook}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(['SAVED', 'SELECTED', 'REJECTED', 'ARCHIVED'] as const).map((st) => (
                    <Button
                      key={st}
                      size="sm"
                      variant={idea.status === st ? 'primary' : 'secondary'}
                      onClick={async () => {
                        await createStudioApi.updateIdea(idea.id, { status: st });
                        await refresh();
                      }}
                    >
                      {st}
                    </Button>
                  ))}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const sim = await createStudioApi.findSimilarIdeas(idea.id);
                      push({ title: `Checked ${sim.similarIdeas.length} prior idea(s) for similarity`, tone: 'info' });
                    }}
                  >
                    <Icon.search size={12} /> Find Similar
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="p-4 space-y-3">
        <h3 className="text-[14px] font-semibold text-ink">Campaign & Video Briefs ({campaigns.length})</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          <Input value={briefTitle} onChange={(e) => setBriefTitle(e.target.value)} placeholder="Campaign title" />
          <Select value={platform} onChange={(e) => setPlatform(e.target.value)}>
            <option value="youtube_shorts">YouTube Shorts</option>
            <option value="youtube">YouTube Full</option>
            <option value="instagram_reels">Instagram Reels</option>
            <option value="tiktok">TikTok</option>
            <option value="linkedin">LinkedIn</option>
          </Select>
          <Button variant="secondary" disabled={!briefTitle.trim()} onClick={handleCreateCampaign}>Save Brief</Button>
        </div>
        <Textarea rows={2} value={briefObjective} onChange={(e) => setBriefObjective(e.target.value)} placeholder="Campaign objective, target audience & CTA requirements..." />
      </Card>
    </div>
  );
}
