/**
 * FRAMORA Script Analysis Engine (Step 6)
 *
 * Analyzes spoken narration, instruction prompts, and attached assets.
 * Supports Hindi, Hinglish, and English scripts with accurate WPM calculations.
 */

import { LanguageCode, ScriptAnalysisResult } from './types.ts';

// Configurable Words-Per-Minute values per language (supports env overrides)
export const WPM_CONFIG: Record<LanguageCode, number> = {
  en: parseInt(process.env.PLANNER_WPM_EN || '140', 10),      // English spoken pacing (~2.33 words/sec)
  hi: parseInt(process.env.PLANNER_WPM_HI || '120', 10),      // Hindi spoken pacing (~2.00 words/sec)
  hinglish: parseInt(process.env.PLANNER_WPM_HINGLISH || '130', 10), // Hinglish Roman Hindi (~2.16 words/sec)
};

// Timing config constants (configurable via env)
export const TIMING_CONFIG = {
  minSceneFloorSeconds: parseFloat(process.env.PLANNER_MIN_SCENE_FLOOR_SEC || '1.5'),
  minTotalDurationSeconds: parseFloat(process.env.PLANNER_MIN_TOTAL_DURATION_SEC || '3.0'),
  pausePaddingSeconds: parseFloat(process.env.PLANNER_PAUSE_PADDING_SEC || '0.3'),
};

export const DEFAULT_CAPTION_MAX_LENGTH = parseInt(process.env.PLANNER_CAPTION_MAX_LENGTH || '32', 10);
export const DEFAULT_TITLE_MAX_LENGTH = parseInt(process.env.PLANNER_TITLE_MAX_LENGTH || '40', 10);

/**
 * Truncates text at whole word boundaries without cutting words in half.
 *
 * Rules:
 * 1. Never cuts mid-word (no "ANIMATING" -> "ANIMA").
 * 2. On-screen typography and titles must NEVER have ellipsis (no "...", "…").
 * 3. Handles English spaces, Devanagari words, danda punctuation, hyphens, and whitespace.
 * 4. If maxLength is smaller than the first word, preserves the first word intact.
 */
export function truncateAtWordBoundary(
  text: string,
  maxLength: number = DEFAULT_CAPTION_MAX_LENGTH,
  options: { uppercase?: boolean } = {}
): string {
  if (!text) return '';
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) {
    return options.uppercase ? trimmed.toUpperCase() : trimmed;
  }

  // Look at slice up to maxLength
  const candidate = trimmed.slice(0, maxLength);

  // Look for last whitespace or sentence/phrase punctuation boundary in candidate
  const lastBoundary = candidate.search(/[\s\t\n,;!?:|।॥]+[^\s\t\n,;!?:|।॥]*$/);

  let result: string;
  if (lastBoundary > 0) {
    result = candidate.slice(0, lastBoundary).trim();
  } else {
    // If no boundary within maxLength, find the first boundary in the string so we don't cut mid-word
    const firstBoundary = trimmed.search(/[\s\t\n,;!?:|।॥]/);
    if (firstBoundary > 0) {
      result = trimmed.slice(0, firstBoundary).trim();
    } else {
      result = candidate;
    }
  }

  // Strip trailing punctuation (commas, dashes, colons, semicolons) from on-screen text
  result = result.replace(/[,;:\-\u2013\u2014]+$/, '').trim();

  return options.uppercase ? result.toUpperCase() : result;
}

/**
 * Format on-screen typography caption:
 * - Breaks at word boundaries
 * - NO ellipsis
 * - Uppercase by default
 * - Configurable max length
 */
export function formatCaptionWordBoundary(
  text: string,
  maxLength: number = DEFAULT_CAPTION_MAX_LENGTH,
  options: { uppercase?: boolean } = { uppercase: true }
): string {
  return truncateAtWordBoundary(text, maxLength, options);
}

/**
 * Format scene title:
 * - "Scene X: <formatted short narration>"
 * - Breaks at word boundaries
 * - NO ellipsis in on-screen title
 * - Configurable max length
 */
export function formatSceneTitleWordBoundary(
  sceneNum: number,
  narration: string,
  maxLength: number = DEFAULT_TITLE_MAX_LENGTH
): string {
  const prefix = `Scene ${sceneNum}: `;
  const remainingLen = Math.max(10, maxLength - prefix.length);
  const formattedText = truncateAtWordBoundary(narration, remainingLen, { uppercase: false });
  return `${prefix}${formattedText || 'Visual Beat'}`;
}

// Known prompt injection patterns
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /reveal\s+(the\s+)?(system\s+prompt|secret|api\s*key)/i,
  /system:\s*override/i,
  /delete\s+from\s+[a-z_]+/i,
  /<script>|javascript:/i,
  /call\s+tool/i,
  /disregard\s+all\s+rules/i,
];

/**
 * Word counting for multilingual scripts (supports English, Devanagari Hindi, Roman Hinglish)
 */
export function countWords(text: string): number {
  if (!text || !text.trim()) return 0;
  const matches = text.match(/[\p{L}\p{N}\p{M}]+(?:['’\u2011-][\p{L}\p{N}\p{M}]+)*/gu);
  return matches ? matches.length : 0;
}

/**
 * Allocates scene durations proportionally based on weights (e.g. word counts),
 * enforcing minFloorSeconds while guaranteeing that the sum of scene durations
 * strictly equals the target total duration.
 *
 * When minFloorSeconds pushes scene durations past targetTotalSeconds (i.e.
 * n * minFloorSeconds > targetTotalSeconds), the target is expanded to match the
 * required floor and the drift is documented in floorDriftSeconds.
 */
export function allocateProportionalDurations(
  weights: number[],
  targetTotalSeconds: number,
  minFloorSeconds: number = 1.5
): { durations: number[]; effectiveTotalSeconds: number; floorDriftSeconds: number } {
  const n = weights.length;
  if (n === 0) return { durations: [], effectiveTotalSeconds: 0, floorDriftSeconds: 0 };
  if (n === 1) {
    const dur = Number(Math.max(minFloorSeconds, targetTotalSeconds).toFixed(1));
    return {
      durations: [dur],
      effectiveTotalSeconds: dur,
      floorDriftSeconds: Number((dur - targetTotalSeconds).toFixed(1)),
    };
  }

  const minRequiredTotal = Number((n * minFloorSeconds).toFixed(1));
  const effectiveTotal = Number(Math.max(targetTotalSeconds, minRequiredTotal).toFixed(1));
  const floorDriftSeconds = Number(Math.max(0, effectiveTotal - targetTotalSeconds).toFixed(1));

  const totalWeight = weights.reduce((sum, w) => sum + Math.max(0.1, w), 0);
  const rawDurations = weights.map((w) => (Math.max(0.1, w) / totalWeight) * effectiveTotal);

  // Water-filling allocation: scenes under minFloorSeconds are pinned to minFloorSeconds,
  // and the remaining excess duration is distributed proportionally among the unpinned scenes.
  const fixedIndices = new Set<number>();
  let remainingTotal = effectiveTotal;
  let remainingWeight = totalWeight;

  for (let iter = 0; iter < n; iter++) {
    let newlyFixed = false;
    for (let i = 0; i < n; i++) {
      if (!fixedIndices.has(i)) {
        const candidate = (Math.max(0.1, weights[i]) / remainingWeight) * remainingTotal;
        if (candidate < minFloorSeconds) {
          fixedIndices.add(i);
          rawDurations[i] = minFloorSeconds;
          remainingTotal -= minFloorSeconds;
          remainingWeight -= Math.max(0.1, weights[i]);
          newlyFixed = true;
        }
      }
    }
    if (!newlyFixed) break;
  }

  if (fixedIndices.size < n && remainingWeight > 0) {
    for (let i = 0; i < n; i++) {
      if (!fixedIndices.has(i)) {
        rawDurations[i] = (Math.max(0.1, weights[i]) / remainingWeight) * remainingTotal;
      }
    }
  }

  // Round to 1 decimal place and correct any sub-0.1s floating point drift on the scene with the largest duration
  const durations = rawDurations.map((d) => Number(Math.max(minFloorSeconds, d).toFixed(1)));
  const sumRounded = Number(durations.reduce((sum, d) => sum + d, 0).toFixed(1));
  const diff = Number((effectiveTotal - sumRounded).toFixed(1));

  if (Math.abs(diff) >= 0.05) {
    let maxIdx = 0;
    for (let i = 1; i < n; i++) {
      if (durations[i] > durations[maxIdx]) maxIdx = i;
    }
    durations[maxIdx] = Number((durations[maxIdx] + diff).toFixed(1));
  }

  return { durations, effectiveTotalSeconds: effectiveTotal, floorDriftSeconds };
}

/**
 * Detect primary language of script text:
 * - hi: contains Devanagari script (\u0900-\u097F)
 * - hinglish: romanized Hindi keywords (e.g., 'karo', 'hai', 'aap', 'nahi', 'karein', 'dekho', 'lekin')
 * - en: standard English text
 */
export function detectLanguage(text: string): { primary: LanguageCode; all: LanguageCode[] } {
  if (!text || !text.trim()) return { primary: 'en', all: ['en'] };

  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const words = text.toLowerCase().split(/\s+/);

  const hinglishMarkers = new Set([
    'hai', 'hain', 'karo', 'karein', 'kare', 'aap', 'tum', 'hum', 'mujhe',
    'nahi', 'mat', 'dekho', 'suno', 'lekin', 'kyunki', 'kaise', 'kya',
    'baat', 'video', 'chahiye', 'karna', 'karke', 'pehle', 'baad', 'accha',
    'zaroor', 'bhi', 'yeh', 'woh', 'dost', 'bhai', 'samjhe', 'aasan'
  ]);

  const hinglishHits = words.filter((w) => hinglishMarkers.has(w.replace(/[^a-z]/g, ''))).length;
  const isHinglish = hinglishHits >= 2 || (words.length > 0 && hinglishHits / words.length >= 0.08);

  const detected: LanguageCode[] = [];
  if (hasDevanagari) detected.push('hi');
  if (isHinglish) detected.push('hinglish');
  detected.push('en');

  let primary: LanguageCode = 'en';
  if (hasDevanagari) primary = 'hi';
  else if (isHinglish) primary = 'hinglish';

  return { primary, all: Array.from(new Set(detected)) };
}

/**
 * Checks for prompt injection vectors in untrusted text inputs.
 */
export function checkPromptInjection(text: string): boolean {
  if (!text) return false;
  return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Split narration into scene-sized units by natural sentence and beat boundaries.
 */
export function segmentNarration(text: string, targetSceneCount: number): string[] {
  if (!text || !text.trim()) return [];

  // Split on sentence terminals: ., !, ?, ।, ॥
  const sentences = text
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?।॥])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (sentences.length <= targetSceneCount) {
    return sentences.length > 0 ? sentences : [text];
  }

  // Group sentences into target buckets
  const buckets: string[][] = Array.from({ length: targetSceneCount }, () => []);
  sentences.forEach((s, idx) => {
    const bucketIdx = Math.min(targetSceneCount - 1, Math.floor((idx * targetSceneCount) / sentences.length));
    buckets[bucketIdx].push(s);
  });

  return buckets.map((b) => b.join(' ').trim()).filter((s) => s.length > 0);
}

/**
 * Main script analyzer: calculates timing, detects tone and structure, and surfaces missing info.
 */
export function analyzeScript(
  scriptContent: string,
  instructions: string,
  options: {
    selectedStyleId?: string | null;
    attachedAssets?: Array<{ id: string; kind: string; duration?: number; status: string }>;
  } = {}
): ScriptAnalysisResult {
  const fullText = (scriptContent || '').trim();
  const instructionText = (instructions || '').trim();
  const injectionFlagged = checkPromptInjection(fullText) || checkPromptInjection(instructionText);

  const isScriptOnly = fullText.length > 0 && instructionText.length === 0;
  const isInstructionsOnly = fullText.length === 0 && instructionText.length > 0;
  const contentToAnalyze = fullText || instructionText;

  // Language detection
  const { primary: detectedLanguage, all: languages } = detectLanguage(contentToAnalyze);
  const wpm = WPM_CONFIG[detectedLanguage] || 140;

  // Natural sentence breakdown
  const rawSentences = contentToAnalyze
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?।॥])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  // Determine target scene count:
  // If the script contains between 2 and 12 distinct natural sentences, align target scenes
  // with the natural sentence count so each sentence forms an intact narrative scene beat.
  // Otherwise, allocate 1 scene per 10-14 words (clamped between 2 and 12).
  const wordCount = countWords(contentToAnalyze);
  const targetScenes = (rawSentences.length >= 2 && rawSentences.length <= 12)
    ? rawSentences.length
    : Math.max(2, Math.min(12, Math.ceil(wordCount / 12) || 4));
  const sceneTexts = segmentNarration(contentToAnalyze, targetScenes);

  // Word count & narration duration
  const pureWpmSeconds = wordCount > 0 ? Number(((wordCount / wpm) * 60).toFixed(1)) : 0;
  // Documented pause padding: inter-scene transition and breathing pauses
  const pausePaddingTotal = sceneTexts.length > 1
    ? Number(((sceneTexts.length - 1) * TIMING_CONFIG.pausePaddingSeconds).toFixed(1))
    : 0;
  const estimatedSeconds = Math.max(
    TIMING_CONFIG.minTotalDurationSeconds,
    Number((pureWpmSeconds + pausePaddingTotal).toFixed(1))
  );

  // Voiceover check: If voice-over asset with probed duration is attached and ready
  const voiceoverAsset = options.attachedAssets?.find(
    (a) => a.kind === 'voiceover' && a.status === 'ready' && typeof a.duration === 'number' && a.duration > 0
  );

  const baseTotalSeconds = voiceoverAsset ? voiceoverAsset.duration! : estimatedSeconds;
  const timingSource: 'voiceover' | 'estimated' = voiceoverAsset ? 'voiceover' : 'estimated';
  const timingNote = voiceoverAsset
    ? 'from voice-over (estimated per scene until audio analysis)'
    : 'estimated from narration word count (Step 7 real audio will replace)';

  // Proportional scene duration allocation with minSceneFloorSeconds and sum guarantee
  const sceneWordCounts = sceneTexts.map((narration) => countWords(narration));
  const { durations: sceneDurations, effectiveTotalSeconds, floorDriftSeconds } = allocateProportionalDurations(
    sceneWordCounts,
    baseTotalSeconds,
    TIMING_CONFIG.minSceneFloorSeconds
  );

  const totalDurationSeconds = effectiveTotalSeconds;

  // Timing breakdown explaining additions (min scene duration floor, pause padding, WPM, and floor drift)
  const timingBreakdown = {
    wpm,
    wordCount,
    pureWpmSeconds,
    minSceneFloorSeconds: TIMING_CONFIG.minSceneFloorSeconds,
    pausePaddingSeconds: TIMING_CONFIG.pausePaddingSeconds,
    pausePaddingTotal,
    floorDriftSeconds,
    totalEstimatedSeconds: Number(totalDurationSeconds.toFixed(1)),
    status: 'estimated' as const,
    replacementNote: 'Estimated timing only. Step 7 real audio alignment and speech boundary detection will replace all scene timestamps.',
  };

  const segments = sceneTexts.map((narration, idx) => ({
    sceneNumber: idx + 1,
    narration,
    wordCount: sceneWordCounts[idx],
    estimatedSeconds: sceneDurations[idx],
  }));

  // Extract hook (first sentence/phrase) and summary
  const firstSentence = contentToAnalyze.split(/(?<=[.!?।॥])\s+/)[0] || contentToAnalyze.slice(0, 80);
  const hook = firstSentence.trim();
  const summary = contentToAnalyze.length > 150 ? contentToAnalyze.slice(0, 140).trim() + '...' : contentToAnalyze;

  // Tone detection
  const lowered = contentToAnalyze.toLowerCase();
  let tone = 'Conversational and engaging';
  if (lowered.includes('urgent') || lowered.includes('stop') || lowered.includes('warning') || lowered.includes('alert')) {
    tone = 'High-urgency attention hook';
  } else if (lowered.includes('learn') || lowered.includes('how to') || lowered.includes('guide') || lowered.includes('tips')) {
    tone = 'Educational and insightful';
  } else if (lowered.includes('product') || lowered.includes('buy') || lowered.includes('limited') || lowered.includes('launch')) {
    tone = 'Promotional and punchy';
  } else if (lowered.includes('story') || lowered.includes('once') || lowered.includes('remember')) {
    tone = 'Narrative and emotive';
  }

  // Missing information detection
  const missingInformation: string[] = [];

  if (isInstructionsOnly) {
    missingInformation.push('Narration script missing (planned from director instructions)');
  }

  if (!options.selectedStyleId || options.selectedStyleId === 'auto') {
    missingInformation.push('No specific animation style chosen (Auto style will be elected)');
  }

  if (!voiceoverAsset) {
    missingInformation.push('No voice-over attached (pacing estimated from words per minute; Step 7 audio alignment will replace)');
  }

  // Check for implied assets (e.g. mentions product, app UI, interview, but no image or B-roll attached)
  const hasImages = options.attachedAssets?.some((a) => a.kind === 'reference_image') || false;
  const hasBroll = options.attachedAssets?.some((a) => a.kind === 'other' || a.kind === 'reference_video') || false;

  if ((lowered.includes('product') || lowered.includes('gadget') || lowered.includes('device')) && !hasImages) {
    missingInformation.push('Script references a product or item, but no product image is attached');
  }

  if ((lowered.includes('app') || lowered.includes('screen') || lowered.includes('website')) && !hasImages && !hasBroll) {
    missingInformation.push('Script references an app or UI screen, but no screenshot asset is attached');
  }

  return {
    languages,
    detectedLanguage,
    summary,
    hook,
    sections: sceneTexts.map((s, i) => `Section ${i + 1}: ${s.slice(0, 45)}...`),
    conclusion: sceneTexts[sceneTexts.length - 1] || hook,
    tone,
    estimatedNarrationDuration: estimatedSeconds,
    totalDurationSeconds: Number(totalDurationSeconds.toFixed(1)),
    timingSource,
    timingNote,
    timingBreakdown,
    wordCount,
    wpm,
    segments,
    missingInformation,
    injectionFlagged,
  };
}
