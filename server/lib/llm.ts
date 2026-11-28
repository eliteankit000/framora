/**
 * Provider-agnostic LLM adapter.
 *
 * No key is ever sent to the browser. If no provider credential is configured the
 * adapter uses a deterministic local drafting engine and labels the result
 * `provider: "local-deterministic"` so the UI never implies a hosted model ran.
 */
export type LlmProviderId = 'local-deterministic' | 'openai' | 'anthropic';

export type LlmResult = { text: string; provider: LlmProviderId; model: string; latencyMs: number };

export function activeProvider(): { id: LlmProviderId; model: string; configured: boolean } {
  const provider = (process.env.VISTOON_LLM_PROVIDER ?? '').toLowerCase();
  if (provider === 'openai' && process.env.OPENAI_API_KEY) {
    return { id: 'openai', model: process.env.VISTOON_LLM_MODEL ?? 'gpt-4o-mini', configured: true };
  }
  if (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    return { id: 'anthropic', model: process.env.VISTOON_LLM_MODEL ?? 'claude-3-5-sonnet-latest', configured: true };
  }
  return { id: 'local-deterministic', model: 'vistoon-draft-engine-1', configured: false };
}

async function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  try { return await Promise.race([p, timeout]); } finally { clearTimeout(timer!); }
}

async function callHosted(system: string, user: string): Promise<LlmResult> {
  const p = activeProvider();
  const started = Date.now();
  const run = async (): Promise<string> => {
    if (p.id === 'openai') {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        body: JSON.stringify({ model: p.model, temperature: 0.8, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
      });
      if (!res.ok) throw new Error(`LLM provider error ${res.status}`);
      const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      return json.choices?.[0]?.message?.content ?? '';
    }
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY ?? '', 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: p.model, max_tokens: 2000, system, messages: [{ role: 'user', content: user }] }),
    });
    if (!res.ok) throw new Error(`LLM provider error ${res.status}`);
    const json = (await res.json()) as { content?: { text?: string }[] };
    return json.content?.map((c) => c.text ?? '').join('') ?? '';
  };
  // bounded retry: 2 attempts total, no jitter storms
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const text = await withTimeout(run(), 30_000, 'LLM request');
      return { text: text.trim(), provider: p.id, model: p.model, latencyMs: Date.now() - started };
    } catch (err) { lastErr = err; }
  }
  throw new Error(`LLM provider unavailable: ${(lastErr as Error)?.message ?? 'unknown'}`);
}

/* ----------------------------- local draft engine ----------------------------- */

const HOOK_TEMPLATES: Record<string, string[]> = {
  en: [
    'Most people get {topic} wrong in the first ten seconds.',
    'There is one thing about {topic} nobody explains out loud.',
    'If {topic} has ever felt harder than it should, watch this.',
    'I spent months inside {topic}. Here is what actually moved the needle.',
  ],
  hinglish: [
    'Sab log {topic} ko galat tarike se samajhte hain.',
    'Ek cheez hai jo {topic} ke baare mein koi nahi batata.',
    'Agar {topic} aapko mushkil lagta hai, ye video aapke liye hai.',
  ],
  hi: [
    'ज़्यादातर लोग {topic} को पूरी तरह गलत समझते हैं।',
    'एक बात है जो {topic} के बारे में कोई नहीं बताता।',
    'अगर {topic} आपको मुश्किल लगता है, तो यह वीडियो आपके लिए है।',
  ],
};

const FILLERS: Record<string, string[]> = {
  en: ['Here is the part that changes everything.', 'Watch what happens next.', 'This is where most people stop.', 'Stay with me for one more line.'],
  hinglish: ['Ab dhyan se dekhiye.', 'Yahin par sab log ruk jaate hain.', 'Ek minute aur suniye.', 'Ab asli baat shuru hoti hai.'],
  hi: ['अब ध्यान से देखिए।', 'यहीं पर लोग रुक जाते हैं।', 'एक मिनट और सुनिए।', 'अब असली बात शुरू होती है।'],
};

const BEATS: Record<string, string[]> = {
  en: [
    'Start with the observable problem: what the viewer is doing today, and why it quietly costs them.',
    'Name the assumption in the middle of it. Once the assumption is visible, the fix stops feeling like magic.',
    'Break the fix into three moves you can repeat: notice, simplify, repeat.',
    'Close the loop you opened, then hand the viewer one concrete next step they can finish today.',
  ],
  hinglish: [
    'Pehle problem samjhiye: aaj aap kya kar rahe hain, aur usme chupchap kya kharch ho raha hai.',
    'Ab us assumption ko naam dijiye. Jab assumption dikh jaata hai, solution aasan lagta hai.',
    'Fix ko teen kadmon mein baant lijiye: pehchano, simplify karo, dohraiye.',
    'Jo loop khola tha use band kijiye, aur ek simple next step dijiye jo aaj hi ho jaye.',
  ],
  hi: [
    'पहले समस्या देखिए: आज आप क्या कर रहे हैं, और उसमें चुपचाप क्या खर्च हो रहा है।',
    'अब उस धारणा को नाम दीजिए। धारणा दिखते ही समाधान आसान लगने लगता है।',
    'समाधान को तीन कदमों में बाँटिए: पहचानिए, सरल कीजिए, दोहराइए।',
    'जो सवाल शुरू किया था उसे पूरा कीजिए, और एक छोटा अगला कदम दीजिए जो आज ही हो जाए।',
  ],
};

const CTAS: Record<string, string[]> = {
  en: ['Save this and try the first move tomorrow.', 'Follow for the breakdown of step two.', 'Tell me which move you will start with.'],
  hinglish: ['Ise save kariye aur kal pehla step try kariye.', 'Step two ke liye follow kariye.', 'Comment mein bataiye aap kaunsa step chunenge.'],
  hi: ['इसे सहेजिए और कल पहला कदम आज़माइए।', 'दूसरे कदम के लिए फॉलो कीजिए।', 'कमेंट में बताइए आप कौन सा कदम चुनेंगे।'],
};

function pick<T>(arr: T[], seed: number): T { return arr[Math.abs(seed) % arr.length]; }

function localDraft(input: {
  topic: string; niche: string; language: string; format: string; tone: string;
  targetType: 'words' | 'characters'; target: number; cta: string; direction: string; facts: string;
}): string {
  const lang = input.language in HOOK_TEMPLATES ? input.language : 'en';
  const seed = [...(input.topic + input.niche)].reduce((a, c) => a + c.charCodeAt(0), 0);
  const hook = pick(HOOK_TEMPLATES[lang], seed).replace('{topic}', input.topic || 'this idea');
  const beats = BEATS[lang];
  const fillers = FILLERS[lang];
  const paragraphs: string[] = [hook];
  paragraphs.push(`${beats[0]}`);
  paragraphs.push(`${beats[1]} ${pick(fillers, seed + 1)}`);
  if (input.facts?.trim()) paragraphs.push(`Given facts supplied by you — verify before publishing: ${input.facts.trim()}`);
  paragraphs.push(`${beats[2]} ${pick(fillers, seed + 2)}`);
  if (input.direction?.trim()) paragraphs.push(`Director's note applied: ${input.direction.trim()}`);
  paragraphs.push(`${beats[3]}`);
  paragraphs.push(input.cta?.trim() ? `Call to action: ${input.cta.trim()}` : pick(CTAS[lang], seed));

  let text = paragraphs.map((p) => (p.endsWith('.') || p.endsWith('।') ? p : p + '.')).join('\n\n');
  // Deterministic expansion/contraction toward the requested length.
  const target = input.targetType === 'words' ? input.target : Math.max(30, Math.round(input.target / 5.6));
  const beatsPool = [...beats.slice(0, 3), ...fillers];
  let guard = 0;
  while (measure(text) < target && guard++ < 60) {
    const extra = pick(beatsPool, seed + guard);
    text = text.replace(/\n\n(?=[^\n]*$)/, `\n\n${extra} `);
  }
  guard = 0;
  while (measure(text) > target + 6 && guard++ < 60) {
    const lines = text.split('\n\n');
    if (lines.length <= 3) break;
    const idx = lines.findIndex((l, i) => i > 0 && i < lines.length - 2 && l.length > 60);
    if (idx === -1) break;
    lines.splice(idx, 1);
    text = lines.join('\n\n');
  }
  return text.trim();
}

function measure(text: string): number {
  return (text.match(/[\p{L}\p{N}\p{M}]+(?:['’\u2011-][\p{L}\p{N}\p{M}]+)*/gu) ?? []).length;
}

export async function generateDraft(input: {
  topic: string; niche: string; language: 'en' | 'hi' | 'hinglish'; format: 'short' | 'long';
  tone: string; targetType: 'words' | 'characters'; target: number; cta: string; direction: string; facts: string;
  dnaProfile?: string;
}): Promise<LlmResult> {
  const p = activeProvider();
  if (p.configured) {
    const system = [
      'You are FRAMORA’s script writer. Write an original spoken-word video script.',
      'Rules: never invent statistics, sources, quotes, or named studies. If a factual claim is needed, phrase it as a general observation.',
      'Match the requested language exactly: en = English, hinglish = Roman-script Hindi mixed with English, hi = Devanagari Hindi.',
      `Aim for about ${input.target} ${input.targetType}. Return only the script body, no headings.`,
      input.dnaProfile ? `Blend these structural techniques (do not copy source wording): ${input.dnaProfile}` : '',
    ].join('\n');
    const user = JSON.stringify(input, null, 2);
    return callHosted(system, user);
  }
  const started = Date.now();
  const text = localDraft(input);
  await new Promise((r) => setTimeout(r, 350 + (Date.now() % 200)));
  return { text, provider: 'local-deterministic', model: 'vistoon-draft-engine-1', latencyMs: Date.now() - started };
}

export async function requestCorrection(input: {
  script: string; targetType: 'words' | 'characters'; target: number; actual: number; language: string; round: number;
}): Promise<LlmResult> {
  const p = activeProvider();
  const delta = input.target - input.actual;
  const direction = delta > 0 ? `add about ${delta}` : `remove about ${Math.abs(delta)}`;
  if (p.configured) {
    return callHosted(
      'You revise scripts for exact length. Preserve meaning, language and structure. Return only the revised script.',
      `Current script:\n${input.script}\n\nIt measures ${input.actual} ${input.targetType}. Target is exactly ${input.target} ${input.targetType}. Please ${direction} ${input.targetType}.`,
    );
  }
  const started = Date.now();
  let text = input.script;
  if (delta < 0) {
    const pool = ['One more thing worth saying out loud.', 'Keep the pace tight and the example concrete.', 'Notice how small the first step actually is.', 'That single change compounds faster than it looks.'];
    let guard = 0;
    while (measure(text) < input.target && guard++ < 40) {
      text = text.trim() + '\n\n' + pool[guard % pool.length];
    }
  } else {
    let guard = 0;
    while (measure(text) > input.target && guard++ < 40) {
      const lines = text.split('\n\n');
      const idx = [...lines.keys()].reverse().find((i) => i > 0 && i < lines.length - 1 && lines[i].length > 50);
      if (idx === undefined) break;
      lines.splice(idx, 1);
      text = lines.join('\n\n');
    }
    if (measure(text) > input.target) text = text.split(/\s+/).slice(0, input.target).join(' ');
  }
  await new Promise((r) => setTimeout(r, 220));
  return { text: text.trim(), provider: 'local-deterministic', model: 'vistoon-draft-engine-1', latencyMs: Date.now() - started };
}
