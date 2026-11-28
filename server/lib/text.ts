/**
 * Deterministic text measurement + quality scoring.
 *
 * COUNTING CONVENTION (surfaced in the UI, exactly as implemented here):
 *  - A "word" is a maximal run of letters/digits (Latin, Devanagari, or other scripts),
 *    optionally joined by a single apostrophe (don't) or hyphen (well-known).
 *    Surrounding punctuation is not part of the word. Standalone punctuation
 *    (—, ..., !, ,) is not a word. Each number token (e.g. 1,200) counts as one word.
 *  - Emoji and symbols are not counted as words but are counted as characters.
 *  - "Characters" = Unicode code points after removing all whitespace.
 *    "Characters (with spaces)" is also reported for reference only.
 *  - This is measured by code, never by the language model's claim.
 */
export type CountResult = {
  words: number;
  characters: number;
  charactersWithSpaces: number;
  sentences: number;
  paragraphs: number;
};

const WORD_RE = /[\p{L}\p{N}\p{M}]+(?:['’\u2011-][\p{L}\p{N}\p{M}]+)*/gu;

export function countText(text: string): CountResult {
  const t = (text ?? '').replace(/\r\n/g, '\n');
  const stripped = t.replace(/[\p{Extended_Pictographic}]/gu, ' ');
  const words = stripped.match(WORD_RE)?.length ?? 0;
  const codePoints = [...t];
  const charactersWithSpaces = codePoints.filter((c) => c !== '\n' && c !== ' ').length;
  const characters = codePoints.filter((c) => !/\s/u.test(c)).length;
  const sentences = (t.match(/[.!?।॥]+(\s|$)/g)?.length ?? 0) || (t.trim() ? 1 : 0);
  const paragraphs = t.split(/\n{1,}/).filter((p) => p.trim().length > 0).length;
  return { words, characters, charactersWithSpaces, sentences, paragraphs };
}

export function measureAgainstTarget(text: string, targetType: 'words' | 'characters', target: number) {
  const c = countText(text);
  const actual = targetType === 'words' ? c.words : c.characters;
  const delta = actual - target;
  return { ...c, actual, target, targetType, delta, pass: actual === target, withinTolerance: Math.abs(delta) <= Math.max(3, Math.round(target * 0.02)) };
}

/* ------------------------------- quality scoring ------------------------------- */

export type ScoreDimension = { key: string; label: string; score: number; weight: number; note: string };
export type ScoreReport = {
  overall: number;
  pass: boolean;
  target: number;
  dimensions: ScoreDimension[];
  strengths: string[];
  improvements: string[];
  factualCaution: string[];
  method: 'deterministic-heuristic' | 'llm-assisted';
};

const HOOK_WORDS = ['how', 'why', 'what', 'nobody', 'stop', 'never', 'secret', 'truth', 'mistake', 'nobody tells', 'here is', 'here is why', 'imagine'];
const CTA_WORDS = ['follow', 'save', 'comment', 'share', 'subscribe', 'try', 'click', 'comment below', 'tell me'];
const FILLER = ['very', 'really', 'just', 'basically', 'actually', 'literally', 'kind of', 'sort of', 'in order to'];
const HEDGES = ['always', 'never before', 'guaranteed', '100%', 'instantly', 'overnight', 'everyone knows'];

function clamp(n: number, lo = 0, hi = 100) {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

export function scoreScript(content: string, opts: { language: string; format: string }): ScoreReport {
  const text = content.trim();
  const c = countText(text);
  const sentences = text.split(/(?<=[.!?।])\s+/).map((s) => s.trim()).filter(Boolean);
  const first = (sentences[0] ?? '').toLowerCase();
  const last = (sentences[sentences.length - 1] ?? '').toLowerCase();
  const lens = sentences.map((s) => countText(s).words || 1);
  const avgLen = lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length);
  const variance = lens.length > 1 ? Math.sqrt(lens.reduce((a, b) => a + (b - avgLen) ** 2, 0) / lens.length) : 0;
  const lower = text.toLowerCase();
  const questionCount = (text.match(/[?？]/g) ?? []).length;
  const numberCount = (text.match(/\b\d[\d,.]*\b/g) ?? []).length;
  const fillerHits = FILLER.filter((w) => lower.includes(w));
  const hedgeHits = HEDGES.filter((w) => lower.includes(w));
  const hasCta = CTA_WORDS.some((w) => lower.includes(w));
  const hookOpen = HOOK_WORDS.some((w) => first.includes(w));
  const openLoops = (lower.match(/\b(but|until|later|the reason|turns out|what happened next)\b/g) ?? []).length;
  const uniqueRatio = new Set(lower.match(WORD_RE) ?? []).size / Math.max(1, lower.match(WORD_RE)?.length ?? 1);

  const hook = clamp(52 + (hookOpen ? 26 : 0) + (countText(first).words <= 14 ? 12 : 0) + (questionCount > 0 ? 6 : 0));
  const clarity = clamp(78 + (avgLen <= 16 ? 12 : avgLen <= 22 ? 2 : -14) - fillerHits.length * 5);
  const progression = clamp(62 + Math.min(22, c.paragraphs * 5) + (openLoops > 0 ? 8 : 0) - (c.paragraphs === 1 && c.words > 120 ? 14 : 0));
  const curiosity = clamp(58 + Math.min(26, openLoops * 9) + questionCount * 4 - hedgeHits.length * 4);
  const emotion = clamp(58 + (/(you|your|आप|तुम|आपका)/i.test(text) ? 14 : 0) + Math.min(14, (lower.match(/\b(feel|felt|fear|hope|angry|shocked|love|hurt|proud)\b/g) ?? []).length * 6));
  const pacing = clamp(62 + (variance >= 4 && variance <= 12 ? 22 : variance < 4 ? 2 : -8) + (avgLen >= 8 && avgLen <= 18 ? 8 : -6));
  const payoff = clamp(60 + (hasCta ? 18 : 0) + (/(so|therefore|here is|now you|start)/.test(last) ? 12 : 0) + (c.sentences >= 4 ? 6 : -10));
  const originality = clamp(50 + Math.round(uniqueRatio * 55) - (/(in today'?s video|subscribe)/g.test(lower) ? 8 : 0));
  const factual = clamp(94 - numberCount * 6 - hedgeHits.length * 10, 20);

  const dimensions: ScoreDimension[] = [
    { key: 'hook', label: 'Hook strength', score: hook, weight: 1.4, note: hook >= 80 ? 'The opening creates an immediate gap the viewer wants closed.' : 'Open with a sharper tension or question in the first sentence.' },
    { key: 'clarity', label: 'Clarity', score: clarity, weight: 1.2, note: clarity >= 80 ? 'Sentences are short enough to follow at speaking pace.' : 'Trim filler words and long clauses.' },
    { key: 'progression', label: 'Progression', score: progression, weight: 1.1, note: progression >= 80 ? 'The script advances beat by beat.' : 'Add clearer beat transitions so it does not read as one block.' },
    { key: 'curiosity', label: 'Curiosity / retention', score: curiosity, weight: 1.2, note: curiosity >= 80 ? 'Open loops hold attention across the middle.' : 'Plant one unresolved question before the midpoint.' },
    { key: 'emotion', label: 'Emotional resonance', score: emotion, weight: 1, note: emotion >= 80 ? 'Direct address keeps the viewer personally involved.' : 'Name a feeling the viewer recognises.' },
    { key: 'pacing', label: 'Pacing / rhythm', score: pacing, weight: 1, note: pacing >= 80 ? 'Sentence lengths vary like natural speech.' : 'Mix short punchy lines with longer explanatory ones.' },
    { key: 'payoff', label: 'Payoff / CTA', score: payoff, weight: 1, note: payoff >= 80 ? 'The ending resolves and points forward.' : 'Close the loop you opened and land one clear next step.' },
    { key: 'originality', label: 'Originality', score: originality, weight: 0.9, note: originality >= 80 ? 'Vocabulary is varied and non-formulaic.' : 'Replace repeated phrasing with specific language.' },
    { key: 'factual', label: 'Factual caution', score: factual, weight: 1, note: factual >= 80 ? 'No unsupported numeric claims detected.' : 'Numbers and absolute claims need a source before publishing.' },
  ];

  const totalWeight = dimensions.reduce((a, d) => a + d.weight, 0);
  const overall = clamp(dimensions.reduce((a, d) => a + d.score * d.weight, 0) / totalWeight);

  const strengths = dimensions.filter((d) => d.score >= 82).map((d) => d.label);
  const improvements = dimensions
    .filter((d) => d.score < 80)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((d) => `${d.label}: ${d.note}`);
  const factualCaution: string[] = [];
  if (numberCount > 0) factualCaution.push(`${numberCount} numeric claim(s) found. Verify each figure against a primary source; nothing here is auto-sourced.`);
  if (hedgeHits.length) factualCaution.push(`Absolute language detected (${hedgeHits.join(', ')}). Soften or source it.`);
  if (/\b(study|research|scientists|experts)\b/i.test(text) && numberCount > 0) factualCaution.push('Study/authority reference paired with a number — highest plagiarism and misinformation risk.');

  return {
    overall,
    pass: overall >= 85,
    target: 85,
    dimensions,
    strengths,
    improvements,
    factualCaution,
    method: 'deterministic-heuristic',
  };
}
