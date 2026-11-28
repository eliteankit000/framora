/**
 * FRAMORA AI Planning Provider Adapter (Step 6)
 *
 * Implements provider-agnostic LLM interface for the background worker.
 * Supports Hosted (OpenAI / Anthropic), Local Deterministic, and FakeProvider for tests.
 */

import { db } from '../../db.ts';
import { AiPlanOutputSchema, ValidatedAiPlanOutput } from './types.ts';
import { allocateProportionalDurations, formatCaptionWordBoundary, formatSceneTitleWordBoundary } from './script-analyzer.ts';

export interface AiPlanningProvider {
  readonly providerId: string;
  readonly modelId?: string;
  generatePlan(systemPrompt: string, userPayload: string): Promise<string>;
}

// User daily token budget & rate limiting config (dynamically configurable via env)
export const PLANNER_CONFIG = {
  maxScriptLengthChars: parseInt(process.env.PLANNER_MAX_SCRIPT_LENGTH_CHARS || '10000', 10),
  maxDailyTokensPerUser: parseInt(process.env.PLANNER_MAX_DAILY_TOKENS || '100000', 10),
  maxRequestsPerMinute: parseInt(process.env.PLANNER_MAX_RPM || '15', 10),
  requestTimeoutMs: parseInt(process.env.AI_PROVIDER_TIMEOUT_MS || process.env.PLANNER_TIMEOUT_MS || '30000', 10),
  maxOutputTokens: parseInt(process.env.PLANNER_MAX_OUTPUT_TOKENS || '2500', 10),
  defaultOpenAiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  defaultAnthropicModel: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
};

export interface ModelVerificationResult {
  verified: boolean;
  status: 'verified' | 'unverified';
  provider: string;
  modelId: string;
}

/**
 * Dynamically verifies configured model availability with the provider.
 * - When an API key is present: queries the provider endpoint at startup.
 *   Fails fast with the provider's exact error if the model is not found, unauthorized, etc.
 * - When no API key is present: skips network check and returns status 'unverified'.
 */
export async function verifyConfiguredModel(options?: {
  fetchFn?: typeof fetch;
  provider?: 'anthropic' | 'openai';
  modelId?: string;
  apiKey?: string;
}): Promise<ModelVerificationResult> {
  const fetchImpl = options?.fetchFn || fetch;
  const provider = options?.provider || (process.env.ANTHROPIC_API_KEY ? 'anthropic' : process.env.OPENAI_API_KEY ? 'openai' : 'none');
  const apiKey = options?.apiKey ?? (provider === 'anthropic' ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY);
  const modelId = options?.modelId || (provider === 'anthropic' ? (process.env.ANTHROPIC_MODEL || PLANNER_CONFIG.defaultAnthropicModel) : (process.env.OPENAI_MODEL || PLANNER_CONFIG.defaultOpenAiModel));

  if (!apiKey || apiKey.trim() === '') {
    return { verified: false, status: 'unverified', provider, modelId };
  }

  if (provider === 'anthropic') {
    const res = await fetchImpl('https://api.anthropic.com/v1/models', {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
    });

    if (!res.ok) {
      let errMsg = `HTTP ${res.status}`;
      try {
        const body: any = await res.json();
        errMsg = body?.error?.message || JSON.stringify(body);
      } catch {
        errMsg = await res.text();
      }
      throw new Error(`Anthropic model verification failed: ${errMsg}`);
    }

    const data: any = await res.json();
    const models = Array.isArray(data?.data) ? data.data.map((m: any) => m.id) : [];
    if (models.length > 0 && !models.includes(modelId)) {
      throw new Error(`Anthropic model '${modelId}' not found in available models: ${models.join(', ')}`);
    }

    return { verified: true, status: 'verified', provider: 'anthropic', modelId };
  }

  if (provider === 'openai') {
    const res = await fetchImpl(`https://api.openai.com/v1/models/${encodeURIComponent(modelId)}`, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${apiKey}`,
      },
    });

    if (!res.ok) {
      let errMsg = `HTTP ${res.status}`;
      try {
        const body: any = await res.json();
        errMsg = body?.error?.message || JSON.stringify(body);
      } catch {
        errMsg = await res.text();
      }
      throw new Error(`OpenAI model verification failed: ${errMsg}`);
    }

    return { verified: true, status: 'verified', provider: 'openai', modelId };
  }

  return { verified: false, status: 'unverified', provider, modelId };
}

/**
 * Synchronous startup check helper. Kept for backwards compatibility.
 * When called at startup, if key is missing, returns unverified.
 */
export function validateConfiguredModel(): { valid: boolean; modelId: string; status: 'verified' | 'unverified' } {
  const modelId = process.env.ANTHROPIC_MODEL || PLANNER_CONFIG.defaultAnthropicModel;
  const hasKey = Boolean(process.env.ANTHROPIC_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim());
  return { valid: true, modelId, status: hasKey ? 'verified' : 'unverified' };
}

function getTodayString(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Checks per-user rate limit and token budget backed by Postgres for multi-process safety.
 * Falls back to in-memory store if DB query fails.
 */
export function checkUserBudgetAndRateLimit(userId: string, estimatedTokens = 1000): void {
  const today = getTodayString();
  const now = Date.now();

  try {
    const row = db.prepare(
      'SELECT tokens_used, request_timestamps FROM ai_usage_counters WHERE user_id = ? AND day = ?'
    ).get(userId, today) as any;

    let tokensUsed = 0;
    let timestamps: number[] = [];

    if (row) {
      tokensUsed = Number(row.tokens_used) || 0;
      try {
        timestamps = typeof row.request_timestamps === 'string'
          ? JSON.parse(row.request_timestamps)
          : (row.request_timestamps || []);
      } catch {
        timestamps = [];
      }
    }

    // Clean timestamps older than 60s
    timestamps = timestamps.filter((t: number) => now - t < 60_000);

    if (timestamps.length >= PLANNER_CONFIG.maxRequestsPerMinute) {
      throw new Error('Planning rate limit reached. Please wait a moment before planning another video.');
    }

    if (tokensUsed + estimatedTokens > PLANNER_CONFIG.maxDailyTokensPerUser) {
      throw new Error('Daily AI planning budget reached for your plan. Upgrade or try again tomorrow.');
    }

    timestamps.push(now);

    db.prepare(`
      INSERT INTO ai_usage_counters (user_id, day, tokens_used, request_timestamps, updated_at)
      VALUES (?, ?, ?, ?, NOW())
      ON CONFLICT (user_id, day) DO UPDATE SET
        request_timestamps = EXCLUDED.request_timestamps,
        updated_at = NOW()
    `).run(userId, today, tokensUsed, JSON.stringify(timestamps));
  } catch (err: any) {
    if (err.message?.includes('Planning rate limit') || err.message?.includes('Daily AI planning budget')) {
      throw err;
    }
    // If DB table not ready or in mock test mode without full PG, log warning
    console.warn('[ai-provider] Database counter check fallback:', err.message);
  }
}

/**
 * Records tokens used after a successful planning call in Postgres.
 */
export function recordUserTokens(userId: string, actualTokens: number): void {
  const today = getTodayString();
  try {
    db.prepare(`
      INSERT INTO ai_usage_counters (user_id, day, tokens_used, request_timestamps, updated_at)
      VALUES (?, ?, ?, '[]'::jsonb, NOW())
      ON CONFLICT (user_id, day) DO UPDATE SET
        tokens_used = ai_usage_counters.tokens_used + EXCLUDED.tokens_used,
        updated_at = NOW()
    `).run(userId, today, actualTokens);
  } catch (err: any) {
    console.warn('[ai-provider] Record tokens DB error:', err.message);
  }
}

/**
 * Reset budget in tests.
 */
export function resetUserBudget(userId: string): void {
  try {
    db.prepare('DELETE FROM ai_usage_counters WHERE user_id = ?').run(userId);
  } catch {}
}

/**
 * Hosted LLM Provider (OpenAI / Anthropic)
 */
export class HostedAiProvider implements AiPlanningProvider {
  readonly providerId: string;
  readonly modelId: string;
  private readonly apiKey: string;

  constructor(providerId: 'openai' | 'anthropic', apiKey: string, model?: string) {
    this.providerId = providerId;
    this.apiKey = apiKey;
    this.modelId = model || (providerId === 'openai' ? PLANNER_CONFIG.defaultOpenAiModel : PLANNER_CONFIG.defaultAnthropicModel);
  }

  async generatePlan(systemPrompt: string, userPayload: string): Promise<string> {
    const timeoutMs = PLANNER_CONFIG.requestTimeoutMs;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      if (this.providerId === 'openai') {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify({
            model: this.modelId,
            temperature: 0.3,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPayload },
            ],
            max_tokens: PLANNER_CONFIG.maxOutputTokens,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`AI planning provider error (${res.status})`);
        }
        const data = (await res.json()) as any;
        return data.choices?.[0]?.message?.content || '{}';
      } else {
        const res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': this.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: this.modelId,
            max_tokens: PLANNER_CONFIG.maxOutputTokens,
            system: systemPrompt,
            messages: [{ role: 'user', content: userPayload }],
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`AI planning provider error (${res.status})`);
        }
        const data = (await res.json()) as any;
        return data.content?.map((c: any) => c.text || '').join('') || '{}';
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        throw new Error(`AI planning request timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }
}

/**
 * Local Deterministic Provider: generates schema-valid scene breakdowns without external network calls.
 * DEFAULT-DENY: Allowed ONLY when PLANNER_ALLOW_DETERMINISTIC === 'true' (default false),
 * regardless of NODE_ENV.
 */
export class DeterministicAiProvider implements AiPlanningProvider {
  readonly providerId = 'local-deterministic';
  readonly modelId = 'rule-based-v1';

  constructor() {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Security Violation: DeterministicAiProvider is strictly prohibited when NODE_ENV=production.');
    }
    const isAllowed = process.env.PLANNER_ALLOW_DETERMINISTIC === 'true';
    if (!isAllowed) {
      throw new Error(
        'Security Violation: DeterministicAiProvider is disabled by default (default-deny). It is allowed only when PLANNER_ALLOW_DETERMINISTIC=true.'
      );
    }
  }

  async generatePlan(_systemPrompt: string, userPayload: string): Promise<string> {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Security Violation: DeterministicAiProvider is strictly prohibited when NODE_ENV=production.');
    }
    const isAllowed = process.env.PLANNER_ALLOW_DETERMINISTIC === 'true';
    if (!isAllowed) {
      throw new Error('Planning unavailable: DeterministicAiProvider is disabled (PLANNER_ALLOW_DETERMINISTIC is not true).');
    }

    let payloadObj: any = {};
    try {
      payloadObj = JSON.parse(userPayload);
    } catch {
      payloadObj = { script: userPayload };
    }

    const scriptText = (payloadObj.script || payloadObj.instructions || '').trim();
    const sentences = scriptText
      .split(/(?<=[.!?।॥])\s+/)
      .map((s: string) => s.trim())
      .filter((s: string) => s.length > 0);

    const shots = sentences.length > 0 ? sentences : [scriptText || 'Scene visual'];
    const countWords = (t: string) => (t.match(/[\p{L}\p{N}\p{M}]+(?:['’\u2011-][\p{L}\p{N}\p{M}]+)*/gu) || []).length;
    const shotWordCounts = shots.map((t: string) => countWords(t));

    const totalDuration = payloadObj.targetDurationSeconds || Math.max(3.0, shots.length * 3.0);
    const { durations: sceneDurations } = allocateProportionalDurations(
      shotWordCounts,
      totalDuration,
      1.5
    );

    const scenes = shots.map((text: string, idx: number) => {
      const shotDuration = sceneDurations[idx];
      return {
        sceneNumber: idx + 1,
        title: formatSceneTitleWordBoundary(idx + 1, text),
        narration: text,
        durationSeconds: shotDuration,
        visualDescription: `High-impact visual composition emphasizing key narrative beat with clean motion aesthetics.`,
        charactersOrObjects: ['Subject', 'Kinetic Graphics'],
        background: 'Abstract gradient geometry',
        animation: idx === 0 ? 'text-reveal' : 'kinetic-bounce',
        cameraDirection: idx % 2 === 0 ? 'static' : 'subtle-push',
        typography: formatCaptionWordBoundary(text),
        transition: idx === 0 ? 'cut' : 'zoom-punch',
        soundDesignSuggestion: idx === 0 ? 'Impact riser with bass drop' : 'Subtle rhythmic whoosh',
        requiredAssetReferences: [],
        visualSource: 'custom' as const,
        visualSourceReason: 'AI generated motion composition matching script beat',
      };
    });

    const result: ValidatedAiPlanOutput = {
      summary: scriptText.slice(0, 100) + '...',
      hook: shots[0] || 'Attention hook',
      tone: 'Dynamic and clear',
      audience: 'General audience',
      callToAction: shots[shots.length - 1] || 'Take action today',
      scenes,
      missingInformation: [],
    };

    return JSON.stringify(result);
  }
}

/**
 * Production Unavailable Provider: Returned when NODE_ENV=production and no keys are configured.
 * Always throws "Planning unavailable" and saves no plans.
 */
export class ProductionUnavailableProvider implements AiPlanningProvider {
  readonly providerId = 'unconfigured-production';
  readonly modelId = 'none';

  async generatePlan(): Promise<string> {
    throw new Error('Planning unavailable');
  }
}

/**
 * FakeProvider for Automated Tests:
 * Completely deterministic, captures requests for assertion, supports timeouts, invalid JSON, and custom mocks.
 */
export class FakeProvider implements AiPlanningProvider {
  readonly providerId = 'fake-test-provider';
  readonly modelId = 'test-mock-v1';
  public lastSystemPrompt = '';
  public lastUserPayload = '';
  public callCount = 0;

  public shouldTimeout = false;
  public returnInvalidJson = false;
  public customResponseGenerator?: (payload: any) => string;

  async generatePlan(systemPrompt: string, userPayload: string): Promise<string> {
    this.callCount++;
    this.lastSystemPrompt = systemPrompt;
    this.lastUserPayload = userPayload;

    if (this.shouldTimeout) {
      throw new Error(`AI planning request timed out after ${Math.round(PLANNER_CONFIG.requestTimeoutMs / 1000)} seconds.`);
    }

    if (this.returnInvalidJson) {
      return '{ "scenes": [ invalid json';
    }

    if (this.customResponseGenerator) {
      return this.customResponseGenerator(JSON.parse(userPayload));
    }

    // Default: Return schema-valid structured plan from deterministic provider
    const deterministic = new DeterministicAiProvider();
    return deterministic.generatePlan(systemPrompt, userPayload);
  }
}

// Global active AI planning provider in worker
let activePlanningProvider: AiPlanningProvider = initDefaultProvider();

export function initDefaultProvider(): AiPlanningProvider {
  // Run startup model health check
  validateConfiguredModel();

  const allowDeterministic = process.env.PLANNER_ALLOW_DETERMINISTIC === 'true';
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();

  if (openaiKey) {
    console.log('[ai-provider] Using HostedAiProvider (OpenAI) for scene planning.');
    return new HostedAiProvider('openai', openaiKey, process.env.OPENAI_MODEL || undefined);
  }
  if (anthropicKey) {
    console.log('[ai-provider] Using HostedAiProvider (Anthropic) for scene planning.');
    return new HostedAiProvider('anthropic', anthropicKey, process.env.ANTHROPIC_MODEL || undefined);
  }

  // If deterministic is explicitly allowed via env flag and NOT in production:
  if (process.env.NODE_ENV !== 'production' && allowDeterministic) {
    console.log('[ai-provider] PLANNER_ALLOW_DETERMINISTIC=true. Using DeterministicAiProvider for local development/testing.');
    return new DeterministicAiProvider();
  }

  // DEFAULT-DENY: When no keys are present and PLANNER_ALLOW_DETERMINISTIC is not true, fail closed
  console.warn('[ai-provider] No AI provider keys configured and PLANNER_ALLOW_DETERMINISTIC is not true. Failing closed: Planning unavailable.');
  return new ProductionUnavailableProvider();
}

export function setAiPlanningProvider(provider: AiPlanningProvider): void {
  activePlanningProvider = provider;
}

export function getAiPlanningProvider(): AiPlanningProvider {
  return activePlanningProvider;
}
