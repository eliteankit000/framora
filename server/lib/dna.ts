/**
 * Viral Script DNA Analyzer — cumulative, evidence-first.
 *
 * Findings are only ever produced from text that actually exists in the collection's
 * transcripts. Every finding carries the transcript IDs + excerpts that support it, the
 * sample size, counterexamples, and a confidence. Nothing here claims causation or
 * guarantees reach: a small sample can only produce associations and hypotheses.
 */
export type DnaLabel = 'CORE_PATTERN' | 'HIGH_PERFORMER_ASSOCIATION' | 'CONTEXT_DEPENDENT' | 'RARE_TECHNIQUE' | 'UNVERIFIED_HYPOTHESIS';

export const DNA_LABELS: { id: DnaLabel; description: string }[] = [
  { id: 'CORE_PATTERN', description: 'Appears in most transcripts of this collection (≥70%, n≥3).' },
  { id: 'HIGH_PERFORMER_ASSOCIATION', description: 'Concentrated in transcripts you marked as high-performing. Association, not causation.' },
  { id: 'CONTEXT_DEPENDENT', description: 'Appears in 40–69% of transcripts — likely tied to topic or format.' },
  { id: 'RARE_TECHNIQUE', description: 'Appears in a single transcript of a larger collection.' },
  { id: 'UNVERIFIED_HYPOTHESIS', description: 'Plausible reading without enough evidence. Treat as a question to test.' },
];

export type TranscriptInput = { id: string; title: string; content: string; performance: string };

type Detector = {
  key: string;
  technique: string;
  category: string;
  explanationIfPresent: string;
  explanationIfRare: string;
  detect: (t: TranscriptInput) => { excerpt: string; offset: number } | null;
};

const firstSentences = (text: string, n = 2) => text.replace(/\n+/g, ' ').split(/(?<=[.!?।])\s+/).slice(0, n).join(' ');
const sentencesOf = (text: string) => text.replace(/\n+/g, ' ').split(/(?<=[.!?।])\s+/).map((s) => s.trim()).filter(Boolean);
const wordCount = (s: string) => (s.match(/[\p{L}\p{N}\p{M}]+/gu) ?? []).length;

function excerptAround(text: string, index: number, len = 150) {
  const start = Math.max(0, index - 50);
  return text.slice(start, start + len).replace(/\s+/g, ' ').trim();
}

function findFirst(text: string, re: RegExp): { excerpt: string; offset: number } | null {
  const m = re.exec(text);
  if (!m) return null;
  return { excerpt: excerptAround(text, m.index), offset: m.index };
}

const YOU = /(\byou\b|\byour\b|\baap\b|\baapka\b|आप|तुम)/i;

const DETECTORS: Detector[] = [
  {
    key: 'hook_question', technique: 'Question hook in the opening line', category: 'hook',
    explanationIfPresent: 'Opens with a question in the first two sentences, creating an immediate information gap.',
    explanationIfRare: 'A question hook appears rarely here — may be a signature of one creator, not the niche.',
    detect: (t) => {
      const f = firstSentences(t.content);
      const m = /\?|？/.exec(f);
      return m ? { excerpt: f.slice(0, 160), offset: 0 } : null;
    },
  },
  {
    key: 'hook_number', technique: 'Concrete number in the opening', category: 'hook',
    explanationIfPresent: 'Uses a specific figure in the opening to signal density and credibility.',
    explanationIfRare: 'Numeric openings are uncommon in this set.', 
    detect: (t) => {
      const f = firstSentences(t.content);
      const m = /\b\d[\d,.]*\b/.exec(f);
      return m ? { excerpt: f.slice(0, 160), offset: 0 } : null;
    },
  },
  {
    key: 'hook_contradiction', technique: 'Contrarian / assumption-breaking hook', category: 'hook',
    explanationIfPresent: 'Challenges a belief the audience holds, which forces a re-read of the premise.',
    explanationIfRare: 'Only one transcript opens by contradicting the audience.',
    detect: (t) => {
      const f = firstSentences(t.content).toLowerCase();
      const m = /\b(most people|nobody|no one|everyone gets|myth|wrong|stop|mistake|actually|galat|koi nahi)\b/.exec(f);
      return m ? { excerpt: firstSentences(t.content).slice(0, 160), offset: 0 } : null;
    },
  },
  {
    key: 'second_person', technique: 'Sustained second-person address', category: 'voice',
    explanationIfPresent: 'Addresses the viewer directly throughout, keeping the script personal rather than reported.',
    explanationIfRare: 'Direct address is used sparingly in this set.',
    detect: (t) => {
      const hits = (t.content.match(/(\byou\b|\byour\b|\baap\b|\baapka\b|आप|तुम)/gi) ?? []).length;
      const per100 = (hits / Math.max(1, wordCount(t.content))) * 100;
      if (per100 < 2) return null;
      return findFirst(t.content, YOU);
    },
  },
  {
    key: 'curiosity_gap', technique: 'Explicit curiosity gap phrasing', category: 'retention',
    explanationIfPresent: 'Names a withheld explanation ("the reason", "here is why"), which converts into a watch-through motive.',
    explanationIfRare: 'Gap-phrasing shows up once — test it before adopting it.',
    detect: (t) => findFirst(t.content, /\b(here'?s why|the reason|what actually|nobody tells|turns out|kyunki asli|asli wajah)\b/i),
  },
  {
    key: 'open_loop', technique: 'Open loop held across the middle', category: 'retention',
    explanationIfPresent: 'Deliberately defers a payoff, carrying the viewer past the drop-off point.',
    explanationIfRare: 'Loop-deferral is a single-creator pattern in this sample.',
    detect: (t) => findFirst(t.content, /\b(stay (till|until) the end|in a (second|moment)|we'?ll come back|keep watching|aage dekhiye|end tak)\b/i),
  },
  {
    key: 'pattern_interrupt', technique: 'Mid-script pattern interrupt', category: 'retention',
    explanationIfPresent: 'Breaks the established rhythm with a short pivot line ("but", "wait", "plot twist").',
    explanationIfRare: 'Interrupts appear only once here.',
    detect: (t) => findFirst(t.content, /\b(but wait|wait\.|plot twist|and then everything|ruk|lekin)\b/i),
  },
  {
    key: 'short_rhythm', technique: 'Short-sentence rhythm', category: 'rhythm',
    explanationIfPresent: 'Median sentence stays short enough to breathe at speaking pace.',
    explanationIfRare: 'Sentence length runs long in this set — may suit long-form better.',
    detect: (t) => {
      const lens = sentencesOf(t.content).map(wordCount).filter((n) => n > 0).sort((a, b) => a - b);
      if (!lens.length) return null;
      const median = lens[Math.floor(lens.length / 2)];
      if (median > 13) return null;
      return { excerpt: `Median sentence length: ${median} words across ${lens.length} sentences`, offset: 0 };
    },
  },
  {
    key: 'triple_rule', technique: 'Three-item list (rule of three)', category: 'structure',
    explanationIfPresent: 'Groups ideas in threes — the smallest structure the ear still tracks as complete.',
    explanationIfRare: 'Triple-listing appears once; possibly style-specific.',
    detect: (t) => findFirst(t.content, /\b(three things|three moves|first[^.]{0,40}second[^.]{0,40}third|teen baatein)\b/i),
  },
  {
    key: 'escalation', technique: 'Escalation by stacked short lines', category: 'structure',
    explanationIfPresent: 'Stacks short declaratives to raise pace toward the turn.',
    explanationIfRare: 'Escalation appears once in this collection.',
    detect: (t) => {
      const s = sentencesOf(t.content);
      for (let i = 0; i + 2 < s.length; i++) {
        if ([s[i], s[i + 1], s[i + 2]].every((x) => wordCount(x) <= 8)) {
          return { excerpt: [s[i], s[i + 1], s[i + 2]].join(' ').slice(0, 160), offset: t.content.indexOf(s[i]) };
        }
      }
      return null;
    },
  },
  {
    key: 'concrete_example', technique: 'Concrete example or imagined scene', category: 'proof',
    explanationIfPresent: 'Grounds an abstraction in a specific scene, which is what viewers repeat later.',
    explanationIfRare: 'Concrete example work is rare here.',
    detect: (t) => findFirst(t.content, /\b(for example|imagine|like when|for instance|socho|jaise)\b/i),
  },
  {
    key: 'emotional_beat', technique: 'Named emotional beat', category: 'emotion',
    explanationIfPresent: 'Names a feeling the viewer recognises instead of describing a topic.',
    explanationIfRare: 'Emotion naming appears in a single transcript.',
    detect: (t) => findFirst(t.content, /\b(feel|felt|anxious|afraid|shocked|relieved|proud|frustrat|pareshan|dar)\b/i),
  },
  {
    key: 'transition_markers', technique: 'Explicit transition markers', category: 'editing',
    explanationIfPresent: 'Signposts each turn ("so", "now", "that is why") so the edit can breathe between beats.',
    explanationIfRare: 'Transitions are mostly implicit in this set.',
    detect: (t) => findFirst(t.content, /\b(so now|now here|that'?s why|next|this is where|ab|isliye)\b/i),
  },
  {
    key: 'explicit_cta', technique: 'Explicit closing call to action', category: 'ending',
    explanationIfPresent: 'Ends on one instruction rather than a summary, which converts attention into action.',
    explanationIfRare: 'A closing CTA is used sparingly here.',
    detect: (t) => {
      const s = sentencesOf(t.content);
      const tail = s.slice(-2).join(' ');
      const m = /\b(follow|save|comment|share|subscribe|try|link|bataiye|kariye)\b/i.exec(tail);
      return m ? { excerpt: tail.slice(0, 160), offset: Math.max(0, t.content.length - 200) } : null;
    },
  },
  {
    key: 'ending_callback', technique: 'Ending that calls back to the hook', category: 'ending',
    explanationIfPresent: 'Closes by echoing the opening promise, which makes the piece feel finished rather than cut.',
    explanationIfRare: 'Callback endings appear once.',
    detect: (t) => {
      const s = sentencesOf(t.content);
      if (s.length < 4) return null;
      const hookWords = new Set((s[0].toLowerCase().match(/[\p{L}]{4,}/gu) ?? []));
      const lastWords = s.slice(-2).join(' ').toLowerCase().match(/[\p{L}]{4,}/gu) ?? [];
      const shared = lastWords.filter((w) => hookWords.has(w));
      return shared.length ? { excerpt: s.slice(-2).join(' ').slice(0, 160), offset: Math.max(0, t.content.length - 200) } : null;
    },
  },
];

export type Finding = {
  id?: string;
  label: DnaLabel;
  technique: string;
  explanation: string;
  evidence: { transcriptId: string; transcriptTitle: string; excerpt: string; offset: number }[];
  counterexamples: string;
  sampleCount: number;
  confidence: number;
};

export function analyzeTranscripts(transcripts: TranscriptInput[]): Finding[] {
  const n = transcripts.length;
  if (!n) return [];
  const highPerformers = transcripts.filter((t) => t.performance === 'high');
  const findings: Finding[] = [];

  for (const d of DETECTORS) {
    const hits: Finding['evidence'] = [];
    for (const t of transcripts) {
      const hit = d.detect(t);
      if (hit) hits.push({ transcriptId: t.id, transcriptTitle: t.title, excerpt: hit.excerpt, offset: hit.offset });
    }
    if (!hits.length) continue;
    const ratio = hits.length / n;
    const inHigh = highPerformers.filter((h) => hits.some((x) => x.transcriptId === h.id));
    const highRatio = highPerformers.length ? inHigh.length / highPerformers.length : 0;
    const missing = transcripts.filter((t) => !hits.some((h) => h.transcriptId === t.id));

    let label: DnaLabel;
    if (ratio >= 0.7 && n >= 3) label = 'CORE_PATTERN';
    else if (highPerformers.length >= 2 && highRatio >= 0.6 && ratio < 0.7) label = 'HIGH_PERFORMER_ASSOCIATION';
    else if (ratio >= 0.4 && n >= 2) label = 'CONTEXT_DEPENDENT';
    else if (n >= 4 && hits.length === 1) label = 'RARE_TECHNIQUE';
    else label = 'UNVERIFIED_HYPOTHESIS';

    const confidence = Math.min(0.93, 0.3 + ratio * 0.42 + Math.min(0.2, n * 0.035));
    findings.push({
      label,
      technique: d.technique,
      explanation: label === 'RARE_TECHNIQUE' || label === 'UNVERIFIED_HYPOTHESIS' ? d.explanationIfRare : d.explanationIfPresent,
      evidence: hits.slice(0, 6),
      counterexamples: missing.length
        ? `${missing.length} of ${n} transcripts do not show this: ${missing.slice(0, 3).map((m) => `“${m.title}”`).join(', ')}.`
        : `Present in all ${n} transcripts analysed — still a descriptive pattern, not proof of causation.`,
      sampleCount: n,
      confidence: Number(confidence.toFixed(2)),
    });
  }

  // Always surface the epistemic limit explicitly.
  findings.push({
    label: 'UNVERIFIED_HYPOTHESIS',
    technique: 'These patterns plausibly improve retention',
    explanation:
      `With n=${n} transcript(s) and no controlled performance data, no technique above can be said to cause reach. ` +
      'Use these as hypotheses to test on your own channel, and keep a counterexample for each.',
    evidence: transcripts.slice(0, 3).map((t) => ({ transcriptId: t.id, transcriptTitle: t.title, excerpt: `${t.title} contributes ${wordCount(t.content)} words to this sample.`, offset: 0 })),
    counterexamples: 'Survivorship bias: transcripts were selected because they were visible, not sampled randomly.',
    sampleCount: n,
    confidence: Number(Math.min(0.6, 0.2 + n * 0.05).toFixed(2)),
  });

  return findings;
}

export function findingsToMarkdown(collection: { name: string; description: string }, findings: Finding[], transcripts: TranscriptInput[]) {
  const lines: string[] = [`# DNA profile — ${collection.name}`, '', collection.description || '', '', `Sample: ${transcripts.length} transcript(s).`, ''];
  lines.push('> Evidence-only analysis. Labels describe the sample, not causation. Do not republish source wording.', '');
  for (const f of findings) {
    lines.push(`## ${f.technique}`, '', `**Label:** \`${f.label}\` · **Confidence:** ${(f.confidence * 100).toFixed(0)}% · **Sample:** ${f.sampleCount}`, '', f.explanation, '');
    lines.push('**Evidence**');
    for (const e of f.evidence) lines.push(`- _${e.transcriptTitle}_ (offset ${e.offset}): “${e.excerpt}”`);
    lines.push('', `**Counterexamples / limits:** ${f.counterexamples}`, '');
  }
  return lines.join('\n');
}
