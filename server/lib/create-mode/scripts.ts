import { now, uid, type TxClient } from '../../db.ts';
import { sha256Canonical } from '../canonical-hash.ts';
import { countText } from '../text.ts';
import { executeBoundedAgentTx } from './agents.ts';

export const WRITING_STYLE_CATALOG = [
  {
    id: 'cinematic_storytelling',
    name: 'Cinematic Storytelling',
    explanation: 'Scene-by-scene atmospheric narration with tension beats and visual imagery.',
    exampleHook: 'In the dark hours before the launch, a single line in the telemetry log changed everything.',
    toneDescription: 'Evocative, measured, suspenseful',
    suitableVideoTypes: ['documentary', 'brand_film', 'case_study'],
    narrativeTraits: ['sensory anchors', 'rising conflict', 'delayed payoff'],
  },
  {
    id: 'investigative_documentary',
    name: 'Investigative Documentary',
    explanation: 'Evidence-driven sequence that poses a puzzle, tests clues, and verifies facts.',
    exampleHook: 'Everyone assumed the system scaled overnight — until we checked the actual numbers.',
    toneDescription: 'Analytical, credible, curious',
    suitableVideoTypes: ['documentary', 'explainer', 'deep_dive'],
    narrativeTraits: ['question-first opening', 'evidence reveals', 'qualified claims'],
  },
  {
    id: 'educational_explainer',
    name: 'Educational Explainer',
    explanation: 'Clear progressive scaffolding from core intuition to concrete examples.',
    exampleHook: 'If you understand how traffic bottlenecks form, you already understand 90% of this problem.',
    toneDescription: 'Clear, structured, encouraging',
    suitableVideoTypes: ['tutorial', 'explainer', 'short'],
    narrativeTraits: ['analogy first', 'step-by-step clarity', 'actionable summary'],
  },
  {
    id: 'conversational',
    name: 'Conversational',
    explanation: 'Direct peer-to-peer spoken cadence built for natural voice delivery.',
    exampleHook: 'Here is the mistake almost nobody warns you about when you try this the first time.',
    toneDescription: 'Warm, direct, relatable',
    suitableVideoTypes: ['short', 'youtube', 'ugc'],
    narrativeTraits: ['short spoken clauses', 'contractions', 'clear listener address'],
  },
  {
    id: 'persuasive',
    name: 'Persuasive',
    explanation: 'Problem-agitate-proof framing connecting viewer pain to verifiable outcomes.',
    exampleHook: 'Spending three hours rewriting hooks only works if your first five seconds answer the viewer question.',
    toneDescription: 'Confident, outcome-oriented, concise',
    suitableVideoTypes: ['ad', 'landing_video', 'short'],
    narrativeTraits: ['pain clarity', 'specific proof', 'explicit CTA'],
  },
  {
    id: 'emotional_storytelling',
    name: 'Emotional Storytelling',
    explanation: 'Human stakes, relatable turning points, and reflective resolution.',
    exampleHook: 'Three months after closing the studio door for the last time, Maya tried one last experiment.',
    toneDescription: 'Empathetic, human, resonant',
    suitableVideoTypes: ['founder_story', 'brand_film', 'short'],
    narrativeTraits: ['character empathy', 'turning point', 'earned reflection'],
  },
  {
    id: 'informative_documentary',
    name: 'Informative Documentary',
    explanation: 'Structured historical/technical chronicling with crisp chronological beats.',
    exampleHook: 'Between 2018 and 2025, one architectural shift quietly rewrote how teams build video.',
    toneDescription: 'Authoritative, balanced, lucid',
    suitableVideoTypes: ['documentary', 'youtube'],
    narrativeTraits: ['timeline anchors', 'clear cause-effect', 'factual rigor'],
  },
  {
    id: 'news_analysis',
    name: 'News Analysis',
    explanation: 'Rapid context synthesis separating what happened from why it matters.',
    exampleHook: 'The headline happened today — here is the second-order effect most breakdowns skipped.',
    toneDescription: 'Crisp, timely, objective',
    suitableVideoTypes: ['short', 'youtube', 'linkedin'],
    narrativeTraits: ['headline context', 'stakeholder breakdown', 'grounded forecast'],
  },
  {
    id: 'humorous',
    name: 'Humorous',
    explanation: 'Sharp observational wit reinforcing the core educational point without derailing clarity.',
    exampleHook: 'Every productivity tutorial claims it takes five minutes — right before installing fourteen tools.',
    toneDescription: 'Playful, self-aware, punchy',
    suitableVideoTypes: ['short', 'reels', 'tiktok'],
    narrativeTraits: ['pattern interrupts', 'dry contrast', 'tight callback'],
  },
  {
    id: 'story_driven_ad',
    name: 'Story-Driven Advertisement',
    explanation: 'Mini-narrative showing transformation before revealing the product naturally.',
    exampleHook: 'At 11:40 PM with three exports left, we realized the framing was wrong across every clip.',
    toneDescription: 'Relatable, narrative, decisive',
    suitableVideoTypes: ['ad', 'reels', 'youtube_shorts'],
    narrativeTraits: ['relatable friction', 'natural product integration', 'clear next step'],
  },
  {
    id: 'direct_response_ad',
    name: 'Direct-Response Advertisement',
    explanation: 'High-clarity hook, rapid value proof, objection handling, and specific CTA.',
    exampleHook: 'Stop losing half your script pacing before scene one renders.',
    toneDescription: 'Direct, urgent, structured',
    suitableVideoTypes: ['ad', 'short'],
    narrativeTraits: ['problem callout', 'demonstration', 'single unambiguous CTA'],
  },
  {
    id: 'ugc_narration',
    name: 'UGC-Style Narration',
    explanation: 'First-person creator test drive cadence highlighting honest observations.',
    exampleHook: 'Okay, I tested this workflow on an actual deadline project and two things surprised me.',
    toneDescription: 'Candid, casual, authentic',
    suitableVideoTypes: ['tiktok', 'instagram_reels', 'youtube_shorts'],
    narrativeTraits: ['first-person observations', 'short breaths', 'honest tradeoff'],
  },
  {
    id: 'founder_led_storytelling',
    name: 'Founder-Led Storytelling',
    explanation: 'Transparent behind-the-build voice articulating conviction and lessons learned.',
    exampleHook: 'When we built our first version, we broke the entire pipeline because we skipped one approval step.',
    toneDescription: 'Candid, thoughtful, authoritative',
    suitableVideoTypes: ['linkedin', 'youtube', 'launch_film'],
    narrativeTraits: ['real mistake', 'architectural insight', 'clear invite'],
  },
  {
    id: 'custom_hybrid',
    name: 'Custom Hybrid Style',
    explanation: 'User-combined blend of two or more style traits with custom direction.',
    exampleHook: 'You get the suspense of a documentary with the crisp takeaways of a hands-on explainer.',
    toneDescription: 'Tailored composite direction',
    suitableVideoTypes: ['custom'],
    narrativeTraits: ['blended cadence', 'custom rules'],
  },
] as const;

export const DURATION_PRESETS = [
  { id: '15s', label: '15 seconds', seconds: 15, category: 'short' },
  { id: '30s', label: '30 seconds', seconds: 30, category: 'short' },
  { id: '45s', label: '45 seconds', seconds: 45, category: 'short' },
  { id: '60s', label: '60 seconds', seconds: 60, category: 'short' },
  { id: '90s', label: '90 seconds', seconds: 90, category: 'short' },
  { id: '3m', label: '3 minutes', seconds: 180, category: 'medium' },
  { id: '5m', label: '5 minutes', seconds: 300, category: 'medium' },
  { id: '8m', label: '8 minutes', seconds: 480, category: 'medium' },
  { id: '10m', label: '10 minutes', seconds: 600, category: 'long' },
  { id: '15m', label: '15 minutes', seconds: 900, category: 'long' },
  { id: '20m', label: '20 minutes', seconds: 1200, category: 'long' },
] as const;

export type SegmentType =
  | 'hook'
  | 'introduction'
  | 'context'
  | 'narrative_development'
  | 'main_explanation'
  | 'supporting_evidence'
  | 'examples'
  | 'suspense_beat'
  | 'transition'
  | 'payoff'
  | 'conclusion'
  | 'cta';

export interface ScriptSegment {
  id: string;
  order: number;
  type: SegmentType;
  text: string;
  wordCount: number;
  estimatedDurationSec: number;
  writingDirection: string;
  deliverySuggestion: string;
  sourceRefs: string[];
  qaStatus: 'PASS' | 'WARNING' | 'NEEDS_REVISION' | 'BLOCKED';
  locked?: boolean;
}

export interface ScriptQaReport {
  overallStatus: 'PASS' | 'WARNING' | 'NEEDS_REVISION' | 'BLOCKED';
  checks: Array<{
    dimension: 'hook' | 'narrative' | 'retention' | 'factual' | 'brand' | 'speech';
    status: 'PASS' | 'WARNING' | 'NEEDS_REVISION' | 'BLOCKED';
    score: number;
    findings: string[];
    suggestions: string[];
    affectedSegmentIds: string[];
  }>;
  estimatedWordsPerMinute: number;
  estimatedDurationSec: number;
  calibrationNote: string;
}

export function calibrateScriptLength(params: {
  language?: string;
  targetDurationSec?: number;
  targetWordCount?: number;
  narrationStyle?: string;
  pauseIntensity?: 'tight' | 'balanced' | 'dramatic';
}) {
  const lang = (params.language || 'en').toLowerCase();
  let baseWpm = lang === 'hi' ? 120 : lang === 'hinglish' ? 130 : 140;
  if (params.pauseIntensity === 'dramatic') baseWpm -= 12;
  else if (params.pauseIntensity === 'tight') baseWpm += 10;
  if (params.narrationStyle && /investigative|cinematic/i.test(params.narrationStyle)) baseWpm -= 5;

  const expectedWpm = Math.max(95, Math.min(180, baseWpm));
  let targetWordCount = params.targetWordCount ?? 0;
  let targetDurationSec = params.targetDurationSec ?? 0;

  if (targetWordCount > 0 && targetDurationSec <= 0) {
    targetDurationSec = Math.max(10, Math.round((targetWordCount / expectedWpm) * 60));
  } else if (targetDurationSec > 0 && targetWordCount <= 0) {
    targetWordCount = Math.max(20, Math.round((targetDurationSec / 60) * expectedWpm));
  } else if (targetDurationSec <= 0 && targetWordCount <= 0) {
    targetDurationSec = 60;
    targetWordCount = expectedWpm;
  }

  return {
    language: lang,
    expectedWpm,
    targetWordCount,
    targetDurationSec,
    estimatedMinutes: Number((targetWordCount / expectedWpm).toFixed(2)),
    disclaimer: 'Estimated spoken duration prior to ElevenLabs synthesis and forced alignment.',
  };
}

/**
 * Analyzes stylistic patterns of a reference narration without reproducing copyrighted text.
 */
export function analyzeReferenceWritingStyle(referenceText: string) {
  const sentences = referenceText
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const words = countText(referenceText).words;
  const avgWordsPerSentence = sentences.length > 0 ? Number((words / sentences.length).toFixed(1)) : 14;
  const questionCount = sentences.filter((s) => s.includes('?')).length;
  const firstSentenceWords = sentences[0] ? countText(sentences[0]).words : 0;

  return {
    hookStructure: firstSentenceWords <= 14 ? 'Punchy concise opener' : 'Context-setting narrative opener',
    sentenceLengthProfile: avgWordsPerSentence <= 11 ? 'Short rapid cadence' : avgWordsPerSentence <= 18 ? 'Balanced spoken cadence' : 'Reflective long-form cadence',
    avgWordsPerSentence,
    questionDensity: sentences.length ? Number((questionCount / sentences.length).toFixed(2)) : 0,
    pacing: avgWordsPerSentence <= 12 ? 'fast' : 'measured',
    copyrightNotice: 'Extracted structural cadence only; copyrighted sample text is never reproduced.',
  };
}

export function runScriptQaChecks(params: {
  segments: ScriptSegment[];
  expectedWpm: number;
  targetWordCount: number;
  wordsToAvoid?: string[];
  hasVerifiedSourceRefs?: boolean;
}): ScriptQaReport {
  const fullText = params.segments.map((s) => s.text).join(' ');
  const totalWords = countText(fullText).words;
  const estDuration = Math.max(1, Math.round((totalWords / Math.max(90, params.expectedWpm)) * 60));

  const hookSeg = params.segments.find((s) => s.type === 'hook') || params.segments[0];
  const hookWords = hookSeg ? countText(hookSeg.text).words : 0;
  const hookStatus: ScriptQaReport['overallStatus'] =
    !hookSeg || hookWords < 4 ? 'NEEDS_REVISION' : hookWords > 45 ? 'WARNING' : 'PASS';

  // Factual check: detect ungrounded percentages / "studies prove" / guaranteed outcome promises
  const unsupportedClaims: string[] = [];
  const affectedFactual: string[] = [];
  const guaranteedPromiseRe = /\b(guaranteed|100% proven|always works|overnight riches|never fails)\b/i;
  const statsRe = /\b\d+(?:\.\d+)?%/;
  for (const seg of params.segments) {
    if (guaranteedPromiseRe.test(seg.text)) {
      unsupportedClaims.push(`Absolute or guaranteed promise detected in ${seg.type} ("${seg.text.slice(0, 60)}")`);
      affectedFactual.push(seg.id);
    } else if (statsRe.test(seg.text) && seg.sourceRefs.length === 0 && !params.hasVerifiedSourceRefs) {
      unsupportedClaims.push(`Numeric percentage in ${seg.type} lacks an attached source reference.`);
      affectedFactual.push(seg.id);
    }
  }
  const factualStatus: ScriptQaReport['overallStatus'] =
    affectedFactual.some((id) => guaranteedPromiseRe.test(params.segments.find((s) => s.id === id)?.text || ''))
      ? 'BLOCKED'
      : unsupportedClaims.length > 0
        ? 'WARNING'
        : 'PASS';

  // Brand check: prohibited words
  const avoidedFound: string[] = [];
  const brandAffected: string[] = [];
  for (const w of params.wordsToAvoid ?? []) {
    const cleanW = w.trim().toLowerCase();
    if (!cleanW) continue;
    for (const seg of params.segments) {
      if (seg.text.toLowerCase().includes(cleanW)) {
        avoidedFound.push(`Avoided brand phrase "${w}" used in ${seg.type}`);
        brandAffected.push(seg.id);
      }
    }
  }
  const brandStatus: ScriptQaReport['overallStatus'] = avoidedFound.length > 0 ? 'NEEDS_REVISION' : 'PASS';

  // Speech naturalness check
  const speechFindings: string[] = [];
  const speechAffected: string[] = [];
  for (const seg of params.segments) {
    const sentences = seg.text.split(/[.!?।]+/).filter((x) => x.trim().length > 0);
    const overLong = sentences.some((s) => countText(s).words > 36);
    if (overLong) {
      speechFindings.push(`Sentence >36 words in ${seg.type} may strain voiceover breath pacing.`);
      speechAffected.push(seg.id);
    }
  }
  const speechStatus: ScriptQaReport['overallStatus'] = speechFindings.length > 0 ? 'WARNING' : 'PASS';

  const narrativeStatus: ScriptQaReport['overallStatus'] =
    params.segments.length >= 2 && totalWords >= 15 ? 'PASS' : 'NEEDS_REVISION';

  const ratio = params.targetWordCount > 0 ? Math.abs(totalWords - params.targetWordCount) / params.targetWordCount : 0;
  const retentionStatus: ScriptQaReport['overallStatus'] = ratio > 0.35 ? 'WARNING' : 'PASS';

  const checks: ScriptQaReport['checks'] = [
    {
      dimension: 'hook',
      status: hookStatus,
      score: hookStatus === 'PASS' ? 90 : 65,
      findings: hookStatus === 'PASS' ? ['Opening clearly introduces premise cleanly'] : ['Hook is too brief or overlong for opening attention'],
      suggestions: hookStatus === 'PASS' ? [] : ['Tighten opening hook to 8-30 spoken words with a clear premise or question.'],
      affectedSegmentIds: hookSeg ? [hookSeg.id] : [],
    },
    {
      dimension: 'narrative',
      status: narrativeStatus,
      score: narrativeStatus === 'PASS' ? 88 : 55,
      findings: narrativeStatus === 'PASS' ? ['Logical flow across segments'] : ['Script needs at least 2 structured segments'],
      suggestions: narrativeStatus === 'PASS' ? [] : ['Break narration into Hook, Main Explanation, and Payoff/CTA.'],
      affectedSegmentIds: [],
    },
    {
      dimension: 'retention',
      status: retentionStatus,
      score: retentionStatus === 'PASS' ? 86 : 72,
      findings: ratio > 0.35 ? [`Word count (${totalWords}) deviates >35% from target (${params.targetWordCount}).`] : ['Word count aligns cleanly with duration target'],
      suggestions: ratio > 0.35 ? ['Trim filler or expand middle proof segment to match duration target.'] : [],
      affectedSegmentIds: [],
    },
    {
      dimension: 'factual',
      status: factualStatus,
      score: factualStatus === 'BLOCKED' ? 20 : factualStatus === 'WARNING' ? 68 : 95,
      findings: unsupportedClaims.length > 0 ? unsupportedClaims : ['No ungrounded absolute guarantees or uncited stats flagged'],
      suggestions: unsupportedClaims.length > 0 ? ['Qualify uncertain claims or attach evidence URL/source ID to numeric claims.'] : [],
      affectedSegmentIds: affectedFactual,
    },
    {
      dimension: 'brand',
      status: brandStatus,
      score: brandStatus === 'PASS' ? 92 : 50,
      findings: avoidedFound.length > 0 ? avoidedFound : ['Respects brand tone and words-to-avoid constraints'],
      suggestions: avoidedFound.length > 0 ? ['Replace prohibited brand phrases before approval.'] : [],
      affectedSegmentIds: brandAffected,
    },
    {
      dimension: 'speech',
      status: speechStatus,
      score: speechStatus === 'PASS' ? 90 : 75,
      findings: speechFindings.length > 0 ? speechFindings : ['Sentences read naturally for spoken synthesis'],
      suggestions: speechFindings.length > 0 ? ['Split long compound sentences at natural pause boundaries.'] : [],
      affectedSegmentIds: speechAffected,
    },
  ];

  // Critical rule: BLOCKED or NEEDS_REVISION cannot be masked by other positive scores
  let overallStatus: ScriptQaReport['overallStatus'] = 'PASS';
  if (checks.some((c) => c.status === 'BLOCKED')) overallStatus = 'BLOCKED';
  else if (checks.some((c) => c.status === 'NEEDS_REVISION')) overallStatus = 'NEEDS_REVISION';
  else if (checks.some((c) => c.status === 'WARNING')) overallStatus = 'WARNING';

  return {
    overallStatus,
    checks,
    estimatedWordsPerMinute: params.expectedWpm,
    estimatedDurationSec: estDuration,
    calibrationNote: `Target ${params.targetWordCount} words · Actual ${totalWords} words (~${estDuration}s estimate before audio synthesis).`,
  };
}

function hydrateSegments(rawSegments: Array<Partial<ScriptSegment>>, expectedWpm: number): ScriptSegment[] {
  return rawSegments.map((s, idx) => {
    const text = String(s.text || '').trim();
    const wc = countText(text).words;
    return {
      id: s.id || uid('seg'),
      order: idx + 1,
      type: (s.type as SegmentType) || (idx === 0 ? 'hook' : idx === rawSegments.length - 1 ? 'cta' : 'main_explanation'),
      text,
      wordCount: wc,
      estimatedDurationSec: Math.max(2, Math.round((wc / Math.max(90, expectedWpm)) * 60)),
      writingDirection: s.writingDirection || 'Clear spoken clarity',
      deliverySuggestion: s.deliverySuggestion || 'neutral',
      sourceRefs: Array.isArray(s.sourceRefs) ? s.sourceRefs : [],
      qaStatus: (s.qaStatus as ScriptSegment['qaStatus']) || 'PASS',
      locked: Boolean(s.locked),
    };
  });
}

export async function generateStructuredScriptTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId: string;
    title?: string;
    topic: string;
    language?: string;
    writingStyleId?: string | null;
    writingDirection?: string;
    targetDurationSec?: number;
    targetWordCount?: number;
    format?: 'short' | 'long' | 'explainer' | 'documentary';
    openaiApiKey?: string;
    fetchFn?: typeof fetch;
  },
) {
  const project = await tx.get<any>(`SELECT * FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [params.projectId, params.userId]);
  if (!project) throw Object.assign(new Error('Project not found'), { status: 404 });

  const lang = params.language || project.language || 'en';
  const cal = calibrateScriptLength({
    language: lang,
    targetDurationSec: params.targetDurationSec,
    targetWordCount: params.targetWordCount,
    narrationStyle: params.writingDirection,
  });

  const styleProfile = params.writingStyleId
    ? await tx.get<any>(`SELECT * FROM cm_writing_style_profiles WHERE id = ? AND user_id = ?`, [params.writingStyleId, params.userId])
    : null;

  const brandRev = await tx.get<any>(
    `SELECT r.* FROM cm_brand_profile_revisions r
     JOIN cm_brand_profiles b ON b.approved_revision_id = r.id
     WHERE b.user_id = ? ORDER BY b.updated_at DESC LIMIT 1`,
    [params.userId],
  );
  const writingIdentity = brandRev?.writing_identity_json
    ? (typeof brandRev.writing_identity_json === 'string' ? JSON.parse(brandRev.writing_identity_json) : brandRev.writing_identity_json)
    : {};
  const wordsToAvoid: string[] = Array.isArray(writingIdentity?.wordsToAvoid) ? writingIdentity.wordsToAvoid : [];

  const apiKey = params.openaiApiKey || process.env.OPENAI_API_KEY || '';
  const allowDeterministic =
    process.env.NODE_ENV === 'test'
    || process.env.PLANNER_ALLOW_DETERMINISTIC === 'true'
    || process.env.CREATE_MODE_ALLOW_DETERMINISTIC === 'true';

  if (!apiKey && !allowDeterministic) {
    return {
      blocked: true as const,
      reason: 'OpenAI script generation credentials (OPENAI_API_KEY / AI worker) are not configured on this host.',
    };
  }

  const runId = uid('orun');
  let rawSegments: Array<Partial<ScriptSegment>> = [];
  let generationMode: 'openai' | 'deterministic_test_fallback' = 'deterministic_test_fallback';

  if (apiKey) {
    const fetchImpl = params.fetchFn || fetch;
    const agentOut = await executeBoundedAgentTx({
      tx,
      userId: params.userId,
      projectId: params.projectId,
      orchestratorRunId: runId,
      agentName: 'ScriptWriter',
      input: { topic: params.topic, targetWordCount: cal.targetWordCount, language: lang },
      executor: async () => {
        const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
            response_format: { type: 'json_object' },
            max_tokens: 2500,
            messages: [
              {
                role: 'system',
                content:
                  'You are FRAMORA ScriptWriter. Output valid JSON {"title": string, "segments": [{"type": "hook|introduction|context|main_explanation|supporting_evidence|examples|transition|payoff|conclusion|cta", "text": string, "writingDirection": string, "deliverySuggestion": string}]}. Keep natural spoken prose near targetWordCount without fabricating stats.',
              },
              {
                role: 'user',
                content: JSON.stringify({
                  topic: params.topic,
                  targetWordCount: cal.targetWordCount,
                  language: lang,
                  writingStyle: styleProfile?.base_style || params.writingDirection || 'educational_explainer',
                  wordsToAvoid,
                }),
              },
            ],
          }),
        });
        if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
        const json: any = await res.json();
        const parsed = JSON.parse(json.choices?.[0]?.message?.content || '{}');
        if (!Array.isArray(parsed.segments) || parsed.segments.length === 0) {
          throw new Error('OpenAI returned empty segments array');
        }
        return {
          output: { segments: parsed.segments, title: parsed.title || params.topic },
          tokensUsed: Number(json.usage?.total_tokens ?? 500),
          modelId: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        };
      },
    });
    rawSegments = (agentOut.output as any).segments;
    generationMode = 'openai';
  } else {
    // Bounded deterministic structural writer for offline verification tests
    const agentOut = await executeBoundedAgentTx({
      tx,
      userId: params.userId,
      projectId: params.projectId,
      orchestratorRunId: runId,
      agentName: 'ScriptWriter',
      input: { topic: params.topic, targetWordCount: cal.targetWordCount, mode: 'deterministic_test' },
      executor: async () => {
        const segs: Array<Partial<ScriptSegment>> = [
          {
            type: 'hook',
            text: `What actually separates reliable work on ${params.topic} from noise? Start right here.`,
            writingDirection: 'Direct premise setup',
            deliverySuggestion: 'curious',
          },
          {
            type: 'introduction',
            text: `In this breakdown, we trace the real mechanism behind ${params.topic} step by step with concrete examples and zero guesswork.`,
            writingDirection: 'Clear promise without exaggeration',
            deliverySuggestion: 'confident',
          },
          {
            type: 'main_explanation',
            text: `First, break ${params.topic} into visible decisions: inputs, timing, validation, and output verification. When each stage keeps its own revision boundary, small edits never destroy earlier work.`,
            writingDirection: 'Measured teaching cadence',
            deliverySuggestion: 'neutral',
          },
          {
            type: 'payoff',
            text: `Notice the practical shift: structured revisions turn one creative spark into repeatable multi-platform videos.`,
            writingDirection: 'Emphasize key resolution',
            deliverySuggestion: 'serious',
          },
          {
            type: 'cta',
            text: `Review these segments, adjust phrasing word-for-word, or approve this revision to configure voiceover synthesis.`,
            writingDirection: 'Clean closing step',
            deliverySuggestion: 'calm',
          },
        ];
        return { output: { segments: segs }, tokensUsed: 95, modelId: 'deterministic-script-writer-v1' };
      },
    });
    rawSegments = (agentOut.output as any).segments;
  }

  const segments = hydrateSegments(rawSegments, cal.expectedWpm);
  const qa = runScriptQaChecks({ segments, expectedWpm: cal.expectedWpm, targetWordCount: cal.targetWordCount, wordsToAvoid });

  const fullText = segments.map((s) => s.text).join('\n\n');
  const scriptId = uid('scr');
  const revId = uid('screv');
  const timestamp = now();
  const title = (params.title || params.topic || 'Untitled Script').slice(0, 120);
  const actualWords = countText(fullText).words;
  const contentHash = sha256Canonical({ segments, fullText, targetDurationSec: cal.targetDurationSec });

  const normalizedScriptFormat =
    params.format === 'long' || params.format === 'documentary'
      ? 'long'
      : params.format === 'short' || params.format === 'explainer'
        ? 'short'
        : project.format === 'long'
          ? 'long'
          : 'short';

  await tx.run(
    `INSERT INTO scripts
     (id, project_id, user_id, title, content, language, format, target_type, target_count, actual_count, count_pass, score, score_report, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'words', ?, ?, ?, ?, ?, 1, ?, ?)`,
    [
      scriptId,
      params.projectId,
      params.userId,
      title,
      fullText,
      lang,
      normalizedScriptFormat,
      cal.targetWordCount,
      actualWords,
      qa.overallStatus === 'PASS' || qa.overallStatus === 'WARNING',
      Math.round(qa.checks.reduce((s, c) => s + c.score, 0) / qa.checks.length),
      JSON.stringify(qa),
      timestamp,
      timestamp,
    ],
  );

  await tx.run(
    `INSERT INTO cm_script_revisions
     (id, user_id, project_id, script_id, revision_number, writing_style_id, target_duration_sec, expected_wpm, target_word_count, actual_word_count, estimated_duration_sec, segments_json, qa_report_json, qa_status, edit_source, edit_summary, content_hash, is_approved, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ai_generate', ?, ?, false, ?)`,
    [
      revId,
      params.userId,
      params.projectId,
      scriptId,
      params.writingStyleId ?? null,
      cal.targetDurationSec,
      cal.expectedWpm,
      cal.targetWordCount,
      actualWords,
      qa.estimatedDurationSec,
      JSON.stringify(segments),
      JSON.stringify(qa),
      qa.overallStatus,
      `Generated (${generationMode})`,
      contentHash,
      timestamp,
    ],
  );

  return {
    blocked: false as const,
    generationMode,
    scriptId,
    revisionId: revId,
    revisionNumber: 1,
    contentHash,
    segments,
    qaReport: qa,
    calibration: cal,
  };
}

export async function createScriptRevisionTx(
  tx: TxClient,
  params: {
    userId: string;
    scriptId: string;
    segments: Array<Partial<ScriptSegment>>;
    editSource: 'manual_edit' | 'composer_patch' | 'restore';
    editSummary: string;
    lockedSegmentIds?: string[];
  },
) {
  const script = await tx.get<any>(`SELECT * FROM scripts WHERE id = ? AND user_id = ?`, [params.scriptId, params.userId]);
  if (!script) throw Object.assign(new Error('Script not found'), { status: 404 });

  const prev = await tx.get<any>(
    `SELECT * FROM cm_script_revisions WHERE script_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`,
    [params.scriptId, params.userId],
  );

  const expectedWpm = prev?.expected_wpm ?? 140;
  const targetWordCount = prev?.target_word_count ?? script.target_count ?? 140;
  const targetDurationSec = prev?.target_duration_sec ?? 60;
  const prevLockedArr: string[] = typeof prev?.locked_segment_ids_json === 'string'
    ? JSON.parse(prev.locked_segment_ids_json || '[]')
    : (prev?.locked_segment_ids_json ?? []);
  const prevLockedSet = new Set<string>(prevLockedArr);
  const lockedSet = new Set<string>(params.lockedSegmentIds ?? prevLockedArr);

  // Protect previously locked paragraphs from silent mutation
  const prevSegments: ScriptSegment[] = prev
    ? (typeof prev.segments_json === 'string' ? JSON.parse(prev.segments_json) : prev.segments_json)
    : [];
  const hydrated = hydrateSegments(params.segments, expectedWpm).map((seg) => {
    if (prevLockedSet.has(seg.id) && lockedSet.has(seg.id)) {
      const priorMatch = prevSegments.find((p) => p.id === seg.id);
      if (priorMatch && priorMatch.text !== seg.text) {
        throw Object.assign(new Error(`Segment "${seg.type}" (${seg.id}) is locked and cannot be edited until unlocked.`), { status: 409 });
      }
    }
    return { ...seg, locked: lockedSet.has(seg.id) };
  });

  const qa = runScriptQaChecks({ segments: hydrated, expectedWpm, targetWordCount });
  const fullText = hydrated.map((s) => s.text).join('\n\n');
  const actualWords = countText(fullText).words;
  const nextNum = (prev?.revision_number ?? 0) + 1;
  const revId = uid('screv');
  const contentHash = sha256Canonical({ segments: hydrated, fullText, targetDurationSec });
  const timestamp = now();

  await tx.run(
    `INSERT INTO cm_script_revisions
     (id, user_id, project_id, script_id, revision_number, parent_revision_id, writing_style_id, target_duration_sec, expected_wpm, target_word_count, actual_word_count, estimated_duration_sec, segments_json, qa_report_json, qa_status, edit_source, edit_summary, content_hash, is_approved, locked_segment_ids_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, false, ?, ?)`,
    [
      revId,
      params.userId,
      script.project_id,
      script.id,
      nextNum,
      prev?.id ?? null,
      prev?.writing_style_id ?? null,
      targetDurationSec,
      expectedWpm,
      targetWordCount,
      actualWords,
      qa.estimatedDurationSec,
      JSON.stringify(hydrated),
      JSON.stringify(qa),
      qa.overallStatus,
      params.editSource,
      params.editSummary,
      contentHash,
      JSON.stringify([...lockedSet]),
      timestamp,
    ],
  );

  await tx.run(
    `UPDATE scripts SET content = ?, actual_count = ?, count_pass = ?, version = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
    [fullText, actualWords, qa.overallStatus === 'PASS' || qa.overallStatus === 'WARNING', nextNum, timestamp, script.id, params.userId],
  );

  // Script changes invalidate stale voiceover & storyboard sessions matching prior script hashes
  await tx.run(
    `UPDATE cm_voiceover_sessions SET status = 'invalidated', updated_at = ?
     WHERE script_id = ? AND user_id = ? AND script_content_hash != ? AND status != 'invalidated'`,
    [timestamp, script.id, params.userId, contentHash],
  );

  return {
    scriptId: script.id,
    revisionId: revId,
    revisionNumber: nextNum,
    contentHash,
    segments: hydrated,
    qaReport: qa,
    actualWords,
  };
}

export async function approveScriptRevisionTx(
  tx: TxClient,
  params: { userId: string; userEmail: string; scriptId: string; revisionId: string; contentHash: string; note?: string },
) {
  const rev = await tx.get<any>(
    `SELECT * FROM cm_script_revisions WHERE id = ? AND script_id = ? AND user_id = ?`,
    [params.revisionId, params.scriptId, params.userId],
  );
  if (!rev) throw Object.assign(new Error('Script revision not found'), { status: 404 });
  if (rev.content_hash !== params.contentHash) {
    throw Object.assign(new Error('Script revision hash mismatch — reload latest revision before approving.'), { status: 409 });
  }
  if (rev.qa_status === 'BLOCKED') {
    throw Object.assign(new Error('Script QA is BLOCKED; resolve critical issues before approval.'), { status: 409 });
  }

  const timestamp = now();
  await tx.run(
    `UPDATE cm_script_approvals SET status = 'superseded' WHERE script_id = ? AND user_id = ? AND status = 'approved'`,
    [params.scriptId, params.userId],
  );
  await tx.run(
    `UPDATE cm_script_revisions SET is_approved = false WHERE script_id = ? AND user_id = ?`,
    [params.scriptId, params.userId],
  );
  await tx.run(
    `UPDATE cm_script_revisions SET is_approved = true, approved_at = ? WHERE id = ? AND user_id = ?`,
    [timestamp, rev.id, params.userId],
  );

  const approvalId = uid('scapr');
  await tx.run(
    `INSERT INTO cm_script_approvals (id, user_id, project_id, script_id, script_revision_id, content_hash, status, approved_by_email, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?)`,
    [approvalId, params.userId, rev.project_id, params.scriptId, rev.id, rev.content_hash, params.userEmail, params.note ?? '', timestamp],
  );

  return { approvalId, scriptRevisionId: rev.id, contentHash: rev.content_hash, approvedAt: timestamp };
}
