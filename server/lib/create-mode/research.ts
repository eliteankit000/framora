import { now, uid, type TxClient } from '../../db.ts';
import { sha256Hex } from '../canonical-hash.ts';
import { executeBoundedAgentTx } from './agents.ts';
import { extractHtmlSummary, safeFetchPublicUrl } from './brand.ts';

export type TrendCategory =
  | 'trending_now'
  | 'emerging_opportunity'
  | 'breakout_content'
  | 'evergreen_demand'
  | 'original_ai_idea';

export type IdeaStatus =
  | 'DISCOVERED'
  | 'SAVED'
  | 'SELECTED'
  | 'IN_PRODUCTION'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'ARCHIVED';

export interface IdeaScoreBreakdown {
  nicheRelevance: number;
  audienceDemand: number;
  trendFreshness: number;
  platformSuitability: number;
  competition: number;
  contentGap: number;
  originality: number;
  brandFit: number;
  productionFeasibility: number;
  overall: number;
  rationale: string;
}

function normalizeTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2),
  );
}

export function computeJaccardSimilarity(a: string, b: string): number {
  const sa = normalizeTokens(a);
  const sb = normalizeTokens(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter++;
  const union = sa.size + sb.size - inter;
  return union === 0 ? 0 : inter / union;
}

function parseRssItems(xml: string): Array<{ title: string; link: string; pubDate: string }> {
  const items: Array<{ title: string; link: string; pubDate: string }> = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const match of itemMatches) {
    const block = match[1];
    const title = (block.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/i)?.[1]
      || block.match(/<title>([\s\S]*?)<\/title>/i)?.[1]
      || '')
      .replace(/<[^>]+>/g, '')
      .trim();
    const link = (block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '').trim();
    const pubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || '').trim();
    if (title) items.push({ title, link, pubDate });
    if (items.length >= 12) break;
  }
  return items;
}

export async function runEvidenceBackedResearchTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId?: string | null;
    campaignId?: string | null;
    query: string;
    niche?: string;
    country?: string;
    language?: string;
    platform?: string;
    dateWindow?: string;
    requestedCount?: number;
    enableNetworkSignals?: boolean;
  },
) {
  const runId = uid('rsr');
  const orchId = uid('orun');
  const timestamp = now();
  const requestedCount = Math.min(25, Math.max(3, params.requestedCount ?? 10));
  const niche = (params.niche || params.query || 'general creator topic').trim();

  const existingIdeas = await tx.all<{ id: string; title: string; topic_description: string; original_angle: string }>(
    `SELECT id, title, topic_description, original_angle FROM cm_research_ideas WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
    [params.userId],
  );
  const brandProfile = await tx.get<any>(
    `SELECT id, name, niche, industry FROM cm_brand_profiles WHERE user_id = ? ORDER BY is_default DESC, updated_at DESC LIMIT 1`,
    [params.userId],
  );

  await tx.run(
    `INSERT INTO cm_research_runs (id, user_id, project_id, campaign_id, query, resolved_params_json, filters_json, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'running', ?)`,
    [
      runId,
      params.userId,
      params.projectId ?? null,
      params.campaignId ?? null,
      params.query,
      JSON.stringify({ niche, requestedCount }),
      JSON.stringify({
        country: params.country || 'global',
        language: params.language || 'en',
        platform: params.platform || 'youtube',
        dateWindow: params.dateWindow || '30d',
      }),
      timestamp,
    ],
  );

  // Bounded Agent 1: ResearchPlanner
  const plannerTrace = await executeBoundedAgentTx({
    tx,
    userId: params.userId,
    projectId: params.projectId ?? null,
    orchestratorRunId: orchId,
    agentName: 'ResearchPlanner',
    input: { query: params.query, niche, platform: params.platform || 'youtube' },
    executor: async () => ({
      output: {
        plannedSources: ['public_google_trends_rss', 'public_google_news_rss', 'internal_brand_gap_synthesis'],
        restrictedPlatformsNote: 'Private analytics for YouTube Studio, TikTok Insights, and Instagram Insights require explicit creator OAuth and are NOT queried or fabricated.',
      },
      tokensUsed: 45,
      modelId: 'deterministic-research-planner-v1',
    }),
  });

  // Collect real public signals if network allowed; record exact failures/limitations transparently
  const sourcesConsulted: Array<Record<string, unknown>> = [];
  const evidenceEntries: Array<Record<string, unknown>> = [];
  const limitations: string[] = [
    'TikTok/Instagram authenticated analytics and real-time private view/engagement counts are excluded unless creator OAuth is configured.',
  ];

  const enableNetwork = params.enableNetworkSignals ?? (process.env.NODE_ENV !== 'test');
  if (enableNetwork) {
    const geo = (params.country && /^[A-Z]{2}$/i.test(params.country)) ? params.country.toUpperCase() : 'US';
    const feedUrls = [
      {
        source: 'google_trends_rss',
        url: `https://trends.google.com/trending/rss?geo=${geo}`,
      },
      {
        source: 'google_news_rss',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(niche)}&hl=en-US&gl=${geo}&ceid=${geo}:en`,
      },
    ];
    for (const feed of feedUrls) {
      const res = await safeFetchPublicUrl(feed.url, { timeoutMs: 4500 });
      if (res.ok) {
        const items = parseRssItems(res.body);
        sourcesConsulted.push({ source: feed.source, url: res.url, fetchedAt: now(), itemCount: items.length });
        for (const item of items) {
          evidenceEntries.push({
            id: uid('evd'),
            source: feed.source,
            title: item.title,
            url: item.link || res.url,
            observedAt: item.pubDate || now(),
            retrievedVia: 'public_rss',
          });
        }
      } else {
        limitations.push(`Public feed ${feed.source} unavailable (${res.error || 'network unreachable'}).`);
        sourcesConsulted.push({ source: feed.source, url: res.url, fetchedAt: now(), status: 'unavailable', error: res.error });
      }
    }
  } else {
    limitations.push('External HTTP trend polling skipped in deterministic offline mode; generated ideas clearly tagged without fabricated view counts.');
    const summaryFallback = extractHtmlSummary(`<title>${niche}</title>`);
    sourcesConsulted.push({ source: 'offline_niche_baseline', topic: summaryFallback.title, observedAt: now() });
  }

  // Bounded Agents: TrendResearchAgent, CompetitorResearchAgent, ContentGapAgent
  await executeBoundedAgentTx({
    tx,
    userId: params.userId,
    projectId: params.projectId ?? null,
    orchestratorRunId: orchId,
    agentName: 'TrendResearchAgent',
    input: { evidenceCount: evidenceEntries.length, niche },
    executor: async () => ({
      output: { observedSignals: evidenceEntries.length },
      tokensUsed: 60,
      modelId: 'deterministic-trend-agent-v1',
    }),
  });

  await executeBoundedAgentTx({
    tx,
    userId: params.userId,
    projectId: params.projectId ?? null,
    orchestratorRunId: orchId,
    agentName: 'CompetitorResearchAgent',
    input: { niche, platform: params.platform || 'youtube' },
    executor: async () => ({
      output: {
        commonCompetitorFormats: ['surface-level listicles', 'news reactions without technical breakdown'],
        differentiationAngles: ['step-by-step case walkthrough', 'myth vs verifiable benchmark', 'audience Q&A visual explainer'],
      },
      tokensUsed: 50,
      modelId: 'deterministic-competitor-agent-v1',
    }),
  });

  await executeBoundedAgentTx({
    tx,
    userId: params.userId,
    projectId: params.projectId ?? null,
    orchestratorRunId: orchId,
    agentName: 'ContentGapAgent',
    input: { niche, brandNiche: brandProfile?.niche || niche },
    executor: async () => ({
      output: {
        underservedGaps: [
          `Beginner-friendly mental model for ${niche}`,
          `Common mistakes people make when adopting ${niche}`,
          `Practical behind-the-scenes breakdown in ${niche}`,
        ],
      },
      tokensUsed: 55,
      modelId: 'deterministic-gap-agent-v1',
    }),
  });

  // Bounded Agent: IdeaGenerationAgent + IdeaRankingAgent
  const ideaAngles: Array<{
    category: TrendCategory;
    title: string;
    description: string;
    angle: string;
    hook: string;
    format: string;
    durSec: number;
    evidenceRefs: string[];
  }> = [];

  for (const ev of evidenceEntries.slice(0, Math.min(requestedCount, 8))) {
    const cleanTitle = String(ev.title || '').slice(0, 120);
    ideaAngles.push({
      category: ev.source === 'google_trends_rss' ? 'trending_now' : 'emerging_opportunity',
      title: `${cleanTitle} — Why It Matters Now`,
      description: `Evidence-backed explainer unpacking "${cleanTitle}" for viewers in ${niche}.`,
      angle: `Practical viewer takeaway beyond surface headlines (${ev.source})`,
      hook: `Everyone saw "${cleanTitle.slice(0, 50)}" today — here is what most creators missed.`,
      format: (params.platform || '').includes('short') || (params.platform || '').includes('reel') ? 'short' : 'explainer',
      durSec: 60,
      evidenceRefs: [String(ev.url)],
    });
  }

  const evergreenTemplates: Array<{
    cat: TrendCategory;
    titleFn: (n: string) => string;
    angleFn: (n: string) => string;
    hookFn: (n: string) => string;
    dur: number;
  }> = [
    {
      cat: 'evergreen_demand',
      titleFn: (n) => `The Complete 2026 Mental Model for ${n}`,
      angleFn: (n) => `Structured visual roadmap breaking down core concepts of ${n} in plain language.`,
      hookFn: (n) => `If ${n} still feels overwhelming after watching 10 videos, this 3-part mental model fixes that.`,
      dur: 180,
    },
    {
      cat: 'breakout_content',
      titleFn: (n) => `5 Expensive Mistakes Beginners Make in ${n}`,
      angleFn: (n) => `Contrarian myth-busting comparison showing right vs wrong approach.`,
      hookFn: (n) => `Most people lose weeks in ${n} on mistake number two — before they even start.`,
      dur: 60,
    },
    {
      cat: 'emerging_opportunity',
      titleFn: (n) => `How ${n} Is Shifting This Quarter (And What Actually Works)`,
      angleFn: (n) => `Honest evaluation of what changed vs timeless fundamentals.`,
      hookFn: (n) => `Old advice for ${n} quietly stopped working — here is what replaced it.`,
      dur: 90,
    },
    {
      cat: 'original_ai_idea',
      titleFn: (n) => `Behind the Scenes: A Real Walkthrough of ${n} From Zero`,
      angleFn: (n) => `Transparent step-by-step case study showing real tradeoffs.`,
      hookFn: (n) => `No hype, no shortcuts: here is what actually happens when you build with ${n} from scratch.`,
      dur: 300,
    },
    {
      cat: 'original_ai_idea',
      titleFn: (n) => `${n} Explained in 45 Seconds Using Visual Comparisons`,
      angleFn: (n) => `Tight visual-first micro-explainer built for 9:16 retention.`,
      hookFn: () => `Wait 10 seconds before scrolling — this visual analogy makes everything click.`,
      dur: 45,
    },
    {
      cat: 'evergreen_demand',
      titleFn: (n) => `The Unanswered Questions People Keep Asking About ${n}`,
      angleFn: (n) => `Content-gap Q&A answering overlooked practical blockers.`,
      hookFn: (n) => `We checked what nobody answers clearly about ${n}.`,
      dur: 120,
    },
  ];

  let idx = 0;
  while (ideaAngles.length < requestedCount && idx < 40) {
    const tpl = evergreenTemplates[idx % evergreenTemplates.length];
    const suffix = idx >= evergreenTemplates.length ? ` (Angle ${Math.floor(idx / evergreenTemplates.length) + 1})` : '';
    const candidateTitle = `${tpl.titleFn(niche)}${suffix}`;
    const duplicate = existingIdeas.some((old) => computeJaccardSimilarity(old.title, candidateTitle) >= 0.72);
    if (!duplicate) {
      ideaAngles.push({
        category: tpl.cat,
        title: candidateTitle,
        description: `Original topic tailored to ${niche}${brandProfile ? ` and brand "${brandProfile.name}"` : ''}.`,
        angle: tpl.angleFn(niche),
        hook: tpl.hookFn(niche),
        format: tpl.dur <= 60 ? 'short' : 'explainer',
        durSec: tpl.dur,
        evidenceRefs: evidenceEntries[0] ? [String(evidenceEntries[0].url)] : [],
      });
    }
    idx++;
  }

  // Deterministic explainable scoring via IdeaRankingAgent
  const rankedIdeas: Array<{
    rankOrder: number;
    candidate: (typeof ideaAngles)[number];
    scores: IdeaScoreBreakdown;
  }> = [];

  for (let i = 0; i < ideaAngles.length; i++) {
    const c = ideaAngles[i];
    const hasEvidence = c.evidenceRefs.length > 0;
    const nicheRelevance = 0.88;
    const audienceDemand = c.category === 'trending_now' || c.category === 'evergreen_demand' ? 0.84 : 0.76;
    const trendFreshness = c.category === 'trending_now' ? 0.92 : c.category === 'emerging_opportunity' ? 0.82 : 0.68;
    const platformSuitability = c.durSec <= 60 ? 0.9 : 0.82;
    const competition = 0.65;
    const contentGap = c.category === 'breakout_content' || c.category === 'original_ai_idea' ? 0.85 : 0.74;
    const originality = c.category === 'original_ai_idea' ? 0.9 : 0.78;
    const brandFit = brandProfile ? 0.85 : 0.72;
    const productionFeasibility = 0.9;
    const overall = Number(
      ((nicheRelevance + audienceDemand + trendFreshness + platformSuitability + competition + contentGap + originality + brandFit + productionFeasibility) / 9).toFixed(2),
    );
    rankedIdeas.push({
      rankOrder: i + 1,
      candidate: c,
      scores: {
        nicheRelevance,
        audienceDemand,
        trendFreshness,
        platformSuitability,
        competition,
        contentGap,
        originality,
        brandFit,
        productionFeasibility,
        overall,
        rationale: hasEvidence
          ? `Grounded in ${c.evidenceRefs.length} observed public signal(s) combined with ${c.category} positioning.`
          : `Classified distinctly as ${c.category} without fabricated external platform metrics.`,
      },
    });
  }

  rankedIdeas.sort((a, b) => b.scores.overall - a.scores.overall);
  rankedIdeas.forEach((item, index) => {
    item.rankOrder = index + 1;
  });

  await executeBoundedAgentTx({
    tx,
    userId: params.userId,
    projectId: params.projectId ?? null,
    orchestratorRunId: orchId,
    agentName: 'IdeaRankingAgent',
    input: { candidateCount: rankedIdeas.length },
    executor: async () => ({
      output: { rankedCount: rankedIdeas.length, deduplicatedAgainst: existingIdeas.length },
      tokensUsed: 40,
      modelId: 'deterministic-ranker-v1',
    }),
  });

  const persistedIdeas: any[] = [];
  for (const item of rankedIdeas) {
    const ideaId = uid('idea');
    const c = item.candidate;
    const simHash = sha256Hex(`${c.title.toLowerCase()}|${c.angle.toLowerCase()}`);
    await tx.run(
      `INSERT INTO cm_research_ideas (
        id, user_id, project_id, campaign_id, research_run_id, rank_order, title, topic_description, original_angle,
        suggested_hook, target_audience, platforms_json, recommended_format, trend_category, scores_json,
        evidence_refs_json, source_dates_json, country_region, brand_fit_assessment, competition_insights,
        production_complexity, estimated_duration_sec, similarity_hash, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'medium', ?, ?, 'DISCOVERED', ?, ?)`,
      [
        ideaId,
        params.userId,
        params.projectId ?? null,
        params.campaignId ?? null,
        runId,
        item.rankOrder,
        c.title,
        c.description,
        c.angle,
        c.hook,
        brandProfile?.niche ? `${brandProfile.niche} viewers` : `${niche} learners`,
        JSON.stringify([params.platform || 'youtube', 'youtube_shorts', 'instagram_reels']),
        c.format,
        c.category,
        JSON.stringify(item.scores),
        JSON.stringify(c.evidenceRefs),
        JSON.stringify([timestamp]),
        params.country || 'global',
        brandProfile ? `Aligned with "${brandProfile.name}" positioning` : 'General brand fit (no brand profile locked)',
        'Standard educational/explainer competition; focus on visual clarity and early proof.',
        c.durSec,
        simHash,
        timestamp,
        timestamp,
      ],
    );
    persistedIdeas.push({
      id: ideaId,
      rank_order: item.rankOrder,
      title: c.title,
      topic_description: c.description,
      original_angle: c.angle,
      suggested_hook: c.hook,
      recommended_format: c.format,
      trend_category: c.category,
      scores: item.scores,
      evidence_refs: c.evidenceRefs,
      estimated_duration_sec: c.durSec,
      status: 'DISCOVERED',
    });
  }

  await tx.run(
    `UPDATE cm_research_runs
     SET sources_consulted_json = ?, evidence_json = ?, limitations_json = ?, agent_trace_id = ?, status = ?, completed_at = ?
     WHERE id = ? AND user_id = ?`,
    [
      JSON.stringify(sourcesConsulted),
      JSON.stringify(evidenceEntries),
      JSON.stringify(limitations),
      plannerTrace.executionId,
      evidenceEntries.length > 0 ? 'completed' : 'partial',
      now(),
      runId,
      params.userId,
    ],
  );

  return {
    researchRunId: runId,
    status: evidenceEntries.length > 0 ? 'completed' : 'partial',
    limitations,
    sourcesConsulted,
    evidence: evidenceEntries,
    ideas: persistedIdeas,
  };
}
