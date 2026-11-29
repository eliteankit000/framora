import { z, type ZodType } from 'zod';
import { now, uid, type TxClient } from '../../db.ts';

export type AgentName =
  | 'MasterOrchestrator'
  | 'IntentAnalyst'
  | 'ResearchPlanner'
  | 'TrendResearchAgent'
  | 'CompetitorResearchAgent'
  | 'ContentGapAgent'
  | 'IdeaGenerationAgent'
  | 'IdeaRankingAgent'
  | 'BrandAnalyst'
  | 'ResearchAgent'
  | 'IdeaAgent'
  | 'ScriptDirector'
  | 'ScriptWriter'
  | 'ScriptCritic'
  | 'FactualQAAgent'
  | 'VoiceDirector'
  | 'VisualAnalyst'
  | 'SceneDirector'
  | 'CameraPlanner'
  | 'MotionPlanner'
  | 'CharacterContinuityAgent'
  | 'SoundDesigner'
  | 'StoryboardQA'
  | 'RenderCoordinator'
  | 'QAIntelligence';

export interface BoundedAgentSpec<I = unknown, O = unknown> {
  name: AgentName;
  purpose: string;
  promptVersion: string;
  modelId: string;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
  allowedTools: string[];
  deniedCapabilities: string[];
  inputSchema: ZodType<I>;
  outputSchema: ZodType<O>;
}

const genericObjSchema = z.record(z.string(), z.unknown());

function defSpec(
  name: AgentName,
  purpose: string,
  allowedTools: string[],
  maxTokens = 2000,
  timeoutMs = 15000,
): BoundedAgentSpec<Record<string, unknown>, Record<string, unknown>> {
  return {
    name,
    purpose,
    promptVersion: '2026.11.v1',
    modelId: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    maxTokens,
    timeoutMs,
    maxRetries: 1,
    allowedTools,
    deniedCapabilities: ['shell_exec', 'raw_sql', 'untrusted_zip_eval', 'cross_tenant_read', 'ai_video_generation'],
    inputSchema: genericObjSchema,
    outputSchema: genericObjSchema,
  };
}

/**
 * Formal bounded specialist agent registry covering Modules A, C, and J.
 */
export const AGENT_REGISTRY: Record<AgentName, BoundedAgentSpec<Record<string, unknown>, Record<string, unknown>>> = {
  MasterOrchestrator: defSpec('MasterOrchestrator', 'Resolve production state, intent, dependencies, budgets, and route bounded agents.', ['resolve_context', 'propose_patch', 'read_project_state']),
  IntentAnalyst: defSpec('IntentAnalyst', 'Interpret natural-language requests and extract structured research/production constraints.', ['parse_prompt', 'detect_entities']),
  ResearchPlanner: defSpec('ResearchPlanner', 'Select safe public sources and search parameters with regional/platform filters.', ['plan_sources', 'validate_url_ssrf']),
  TrendResearchAgent: defSpec('TrendResearchAgent', 'Discover topic signals and record timestamped evidence.', ['fetch_public_feeds', 'extract_topics']),
  CompetitorResearchAgent: defSpec('CompetitorResearchAgent', 'Analyze public competitor formats and topical angles without fabrications.', ['analyze_public_pages', 'compare_angles']),
  ContentGapAgent: defSpec('ContentGapAgent', 'Identify underserved audience questions and explanatory gaps.', ['cluster_questions', 'gap_analysis']),
  IdeaGenerationAgent: defSpec('IdeaGenerationAgent', 'Generate original video concepts aligned with approved brand identity.', ['read_brand_profile', 'check_idea_duplicates']),
  IdeaRankingAgent: defSpec('IdeaRankingAgent', 'Score research opportunities deterministically across relevance, gap, freshness, and brand fit.', ['score_ideas', 'deduplicate_ideas']),
  BrandAnalyst: defSpec('BrandAnalyst', 'Extract verifiable brand attributes with source citations and confidence states.', ['parse_brand_docs', 'probe_media', 'cite_sources']),
  ResearchAgent: defSpec('ResearchAgent', 'Coordinate evidence-backed trend/topic synthesis and limitation disclosure.', ['run_research_pipeline']),
  IdeaAgent: defSpec('IdeaAgent', 'Generate alternative hooks, angles, and calendar-ready concepts.', ['generate_ideas', 'reangle_idea']),
  ScriptDirector: defSpec('ScriptDirector', 'Choose writing structure, pace, and WPM calibration without reproducing copyrighted works.', ['analyze_writing_style', 'calibrate_duration']),
  ScriptWriter: defSpec('ScriptWriter', 'Draft structured narration segments (hook, intro, body, proof, payoff, CTA).', ['generate_segments']),
  ScriptCritic: defSpec('ScriptCritic', 'Evaluate hook strength, pacing, retention, and spoken cadence.', ['evaluate_editorial']),
  FactualQAAgent: defSpec('FactualQAAgent', 'Detect ungrounded statistics, overclaims, or unverified brand statements.', ['verify_claims_against_sources']),
  VoiceDirector: defSpec('VoiceDirector', 'Recommend voice settings, pronunciation dictionaries, and segment delivery within model capabilities.', ['check_voice_capabilities', 'plan_delivery']),
  VisualAnalyst: defSpec('VisualAnalyst', 'Analyze authorized visual references into editable style rules.', ['analyze_frames_ffmpeg', 'extract_palette']),
  SceneDirector: defSpec('SceneDirector', 'Map approved script, voice alignment, and visual rules into sequence/scene/shot hierarchy.', ['build_scene_hierarchy']),
  CameraPlanner: defSpec('CameraPlanner', 'Generate bounded camera moves (static, pan, tilt, zoom, push) supported by renderer.', ['validate_camera_ops']),
  MotionPlanner: defSpec('MotionPlanner', 'Generate bounded animation instructions constrained to verified style capabilities.', ['validate_motion_capabilities']),
  CharacterContinuityAgent: defSpec('CharacterContinuityAgent', 'Verify recurring character attributes match approved character revision.', ['compare_character_revisions']),
  SoundDesigner: defSpec('SoundDesigner', 'Plan non-destructive music, SFX, and ambience cues matched to scene timings.', ['plan_audio_cues']),
  StoryboardQA: defSpec('StoryboardQA', 'Verify storyboard completeness, timing alignment, scene locks, and asset availability.', ['validate_storyboard_qa']),
  RenderCoordinator: defSpec('RenderCoordinator', 'Run preflight verification and dispatch approved plan revisions to deterministic worker.', ['run_preflight', 'compile_dag']),
  QAIntelligence: defSpec('QAIntelligence', 'Diagnose QA failures cleanly and propose targeted non-destructive fixes.', ['inspect_qa_report', 'propose_remediation']),
};

export interface ExecuteAgentParams<TOutput extends Record<string, unknown>> {
  tx: TxClient;
  userId: string;
  projectId?: string | null;
  conversationId?: string | null;
  orchestratorRunId: string;
  agentName: AgentName;
  input: Record<string, unknown>;
  executor: (spec: BoundedAgentSpec<Record<string, unknown>, Record<string, unknown>>) => Promise<{
    output: TOutput;
    tokensUsed?: number;
    estimatedCostUsd?: number;
    modelId?: string;
    blockedReason?: string;
  }>;
}

/**
 * Runs a registered specialist agent with strict input/output schema validation,
 * timeout isolation, daily budget enforcement, and durable execution trace persistence.
 */
export async function executeBoundedAgentTx<TOutput extends Record<string, unknown>>(
  params: ExecuteAgentParams<TOutput>,
): Promise<{ executionId: string; status: string; output: TOutput; spec: BoundedAgentSpec }> {
  const spec = AGENT_REGISTRY[params.agentName];
  if (!spec) {
    throw new Error(`Unregistered agent: ${params.agentName}`);
  }

  const parsedInput = spec.inputSchema.safeParse(params.input);
  if (!parsedInput.success) {
    throw new Error(`Invalid input for agent ${spec.name}: ${parsedInput.error.message}`);
  }

  // Enforce per-user bounded daily token cap for Create Mode agent executions
  const dailyBudgetRow = await params.tx.get<{ total_tokens: number }>(
    `SELECT COALESCE(SUM(tokens_used), 0)::int AS total_tokens
     FROM cm_agent_executions
     WHERE user_id = ? AND created_at >= NOW() - INTERVAL '24 hours'`,
    [params.userId],
  );
  const dailyLimit = Number.parseInt(process.env.CREATE_MODE_MAX_DAILY_TOKENS || '250000', 10);
  if ((dailyBudgetRow?.total_tokens ?? 0) >= dailyLimit) {
    const execId = uid('agx');
    await params.tx.run(
      `INSERT INTO cm_agent_executions
       (id, user_id, project_id, conversation_id, orchestrator_run_id, agent_name, prompt_version, model_id, status, input_summary_json, output_json, error_message, created_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'budget_exceeded', ?, '{}'::jsonb, ?, ?, ?)`,
      [
        execId,
        params.userId,
        params.projectId ?? null,
        params.conversationId ?? null,
        params.orchestratorRunId,
        spec.name,
        spec.promptVersion,
        spec.modelId,
        JSON.stringify(parsedInput.data),
        'Daily Create Mode agent token budget reached.',
        now(),
        now(),
      ],
    );
    throw new Error('Daily Create Mode agent token budget reached.');
  }

  const execId = uid('agx');
  const startMs = Date.now();
  const startedAt = now();

  await params.tx.run(
    `INSERT INTO cm_agent_executions
     (id, user_id, project_id, conversation_id, orchestrator_run_id, agent_name, prompt_version, model_id, status, input_summary_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'running', ?, ?)`,
    [
      execId,
      params.userId,
      params.projectId ?? null,
      params.conversationId ?? null,
      params.orchestratorRunId,
      spec.name,
      spec.promptVersion,
      spec.modelId,
      JSON.stringify(parsedInput.data),
      startedAt,
    ],
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`Agent ${spec.name} timed out after ${spec.timeoutMs}ms`)), spec.timeoutMs);
    });

    const result = await Promise.race([params.executor(spec), timeoutPromise]);
    if (timer) clearTimeout(timer);

    const validatedOut = spec.outputSchema.safeParse(result.output);
    if (!validatedOut.success) {
      throw new Error(`Invalid output from ${spec.name}: ${validatedOut.error.message}`);
    }

    const durationMs = Math.max(1, Date.now() - startMs);
    const status = result.blockedReason ? 'blocked' : 'completed';

    await params.tx.run(
      `UPDATE cm_agent_executions
       SET status = ?, model_id = ?, output_json = ?, tokens_used = ?, estimated_cost_usd = ?, duration_ms = ?, error_message = ?, completed_at = ?
       WHERE id = ?`,
      [
        status,
        result.modelId || spec.modelId,
        JSON.stringify(validatedOut.data),
        result.tokensUsed ?? 0,
        result.estimatedCostUsd ?? 0,
        durationMs,
        result.blockedReason ?? null,
        now(),
        execId,
      ],
    );

    return { executionId: execId, status, output: validatedOut.data as TOutput, spec };
  } catch (err: any) {
    if (timer) clearTimeout(timer);
    const durationMs = Math.max(1, Date.now() - startMs);
    const isTimeout = typeof err?.message === 'string' && err.message.includes('timed out');
    await params.tx.run(
      `UPDATE cm_agent_executions
       SET status = ?, duration_ms = ?, error_message = ?, completed_at = ?
       WHERE id = ?`,
      [
        isTimeout ? 'timed_out' : 'failed',
        durationMs,
        String(err?.message || 'Agent execution failed').slice(0, 500),
        now(),
        execId,
      ],
    );
    throw err;
  }
}
