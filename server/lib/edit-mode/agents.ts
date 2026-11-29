import { z, type ZodType } from 'zod';
import { now, uid, type TxClient } from '../../db.ts';

export type EditAgentName =
  | 'EditOrchestrator'
  | 'EditIntentAnalyst'
  | 'FootageInspectorAgent'
  | 'TranscriptIndexerAgent'
  | 'ReferenceStyleAnalyst'
  | 'StyleRecipeSynthesizer'
  | 'EditBriefPlanner'
  | 'EditDirectorAgent'
  | 'BRollMatcherAgent'
  | 'StoryboardArchitectAgent'
  | 'CaptionTimingAgent'
  | 'AudioMixPlannerAgent'
  | 'TechnicalQAAgent'
  | 'EditorialQAAgent'
  | 'SelectiveEditPlannerAgent';

export interface BoundedEditAgentSpec<I = unknown, O = unknown> {
  name: EditAgentName;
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
  name: EditAgentName,
  purpose: string,
  allowedTools: string[],
  maxTokens = 2000,
  timeoutMs = 15000,
): BoundedEditAgentSpec<Record<string, unknown>, Record<string, unknown>> {
  return {
    name,
    purpose,
    promptVersion: '2026.11.edit.v1',
    modelId: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    maxTokens,
    timeoutMs,
    maxRetries: 1,
    allowedTools,
    deniedCapabilities: ['shell_exec', 'raw_sql', 'untrusted_zip_eval', 'cross_tenant_read', 'ai_video_generation', 'unapproved_export'],
    inputSchema: genericObjSchema,
    outputSchema: genericObjSchema,
  };
}

/**
 * Formal bounded specialist agent registry for FRAMORA Edit Mode (Modules A–S).
 */
export const EDIT_AGENT_REGISTRY: Record<EditAgentName, BoundedEditAgentSpec<Record<string, unknown>, Record<string, unknown>>> = {
  EditOrchestrator: defSpec('EditOrchestrator', 'Resolve editing project state, timeline targets, style recipes, and route Edit Mode tasks.', ['read_edit_context', 'classify_intent', 'propose_patch']),
  EditIntentAnalyst: defSpec('EditIntentAnalyst', 'Parse natural-language editing instructions and target selections into bounded edit constraints.', ['parse_edit_prompt', 'resolve_target_scope']),
  FootageInspectorAgent: defSpec('FootageInspectorAgent', 'Inspect uploaded footage via FFprobe/FFmpeg for resolution, codecs, motion, freezes, silence, and take quality.', ['probe_media', 'detect_scenes', 'rank_takes']),
  TranscriptIndexerAgent: defSpec('TranscriptIndexerAgent', 'Build searchable word/segment transcript indexes and mark silences or filler candidates without fabricating words.', ['read_captions', 'index_transcript']),
  ReferenceStyleAnalyst: defSpec('ReferenceStyleAnalyst', 'Measure reference video pacing, cut intervals, color palette, typography zones, and transition rhythms.', ['analyze_frames_ffmpeg', 'extract_palette', 'detect_cuts']),
  StyleRecipeSynthesizer: defSpec('StyleRecipeSynthesizer', 'Combine multi-reference roles into a versioned EditingStyleRecipe and flag cross-reference conflicts.', ['synthesize_style_recipe', 'detect_style_conflicts']),
  EditBriefPlanner: defSpec('EditBriefPlanner', 'Convert editing goal, target platform, duration, and style constraints into an actionable EditBrief.', ['compile_edit_brief', 'generate_clarifications']),
  EditDirectorAgent: defSpec('EditDirectorAgent', 'Sequence uploaded A-roll and best takes using source-grounded timestamps and explicit cut decisions.', ['select_source_intervals', 'plan_pacing_cuts']),
  BRollMatcherAgent: defSpec('BRollMatcherAgent', 'Match semantic shots and B-roll assets to narrative moments while avoiding overuse and flagging missing footage.', ['match_broll_intervals', 'detect_coverage_gaps']),
  StoryboardArchitectAgent: defSpec('StoryboardArchitectAgent', 'Assemble hierarchical Video -> Sequence -> Scene -> Shot edit storyboards honoring locked segments.', ['build_edit_storyboard', 'respect_node_locks']),
  CaptionTimingAgent: defSpec('CaptionTimingAgent', 'Align captions to verified speech timestamps and platform safe zones without obscuring subjects.', ['plan_caption_cues', 'validate_safe_zones']),
  AudioMixPlannerAgent: defSpec('AudioMixPlannerAgent', 'Plan non-destructive loudness normalization, speech-first ducking curves, and transition SFX.', ['plan_audio_ducking', 'validate_loudness_target']),
  TechnicalQAAgent: defSpec('TechnicalQAAgent', 'Evaluate rendered outputs against strict ffprobe, EBU R128 loudness, black/freeze, and checksum criteria.', ['run_strict_media_qa']),
  EditorialQAAgent: defSpec('EditorialQAAgent', 'Check pacing smoothness, source coverage, transition hygiene, caption safety, and instruction adherence.', ['audit_editorial_quality', 'propose_targeted_repair']),
  SelectiveEditPlannerAgent: defSpec('SelectiveEditPlannerAgent', 'Translate Composer + Timeline selections into reversible operations and minimal dependency DAG dirty sets.', ['compile_edit_proposal', 'compute_dirty_dag_nodes']),
};

export interface ExecuteEditAgentParams<TOutput extends Record<string, unknown>> {
  tx: TxClient;
  userId: string;
  projectId?: string | null;
  conversationId?: string | null;
  orchestratorRunId: string;
  agentName: EditAgentName;
  input: Record<string, unknown>;
  executor: (spec: BoundedEditAgentSpec<Record<string, unknown>, Record<string, unknown>>) => Promise<{
    output: TOutput;
    tokensUsed?: number;
    estimatedCostUsd?: number;
    modelId?: string;
    blockedReason?: string;
  }>;
}

export async function executeBoundedEditAgentTx<TOutput extends Record<string, unknown>>(
  params: ExecuteEditAgentParams<TOutput>,
): Promise<{ executionId: string; status: string; output: TOutput; spec: BoundedEditAgentSpec }> {
  const spec = EDIT_AGENT_REGISTRY[params.agentName];
  if (!spec) {
    throw new Error(`Unregistered Edit Mode agent: ${params.agentName}`);
  }

  const parsedInput = spec.inputSchema.safeParse(params.input);
  if (!parsedInput.success) {
    throw new Error(`Invalid input for agent ${spec.name}: ${parsedInput.error.message}`);
  }

  const dailyBudgetRow = await params.tx.get<{ total_tokens: number }>(
    `SELECT COALESCE(SUM(tokens_used), 0)::int AS total_tokens
     FROM em_agent_executions
     WHERE user_id = ? AND created_at >= NOW() - INTERVAL '24 hours'`,
    [params.userId],
  );
  const dailyLimit = Number.parseInt(process.env.EDIT_MODE_MAX_DAILY_TOKENS || '250000', 10);
  if ((dailyBudgetRow?.total_tokens ?? 0) >= dailyLimit) {
    const execId = uid('eagx');
    await params.tx.run(
      `INSERT INTO em_agent_executions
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
        'Daily Edit Mode agent token budget reached.',
        now(),
        now(),
      ],
    );
    throw Object.assign(new Error('Daily Edit Mode agent token budget reached.'), { status: 429, code: 'AGENT_BUDGET_EXCEEDED' });
  }

  const execId = uid('eagx');
  const startMs = Date.now();
  const createdAt = now();
  await params.tx.run(
    `INSERT INTO em_agent_executions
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
      createdAt,
    ],
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const runPromise = params.executor(spec);
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error(`${spec.name} timed out after ${spec.timeoutMs}ms`), { code: 'AGENT_TIMEOUT' })), spec.timeoutMs);
    });
    const res = await Promise.race([runPromise, timeoutPromise]);
    if (timer) clearTimeout(timer);

    const parsedOut = spec.outputSchema.safeParse(res.output);
    if (!parsedOut.success) {
      throw new Error(`Invalid output schema from ${spec.name}: ${parsedOut.error.message}`);
    }

    const finalStatus = res.blockedReason ? 'blocked' : 'completed';
    await params.tx.run(
      `UPDATE em_agent_executions
       SET status = ?, model_id = ?, output_json = ?, tokens_used = ?, estimated_cost_usd = ?, duration_ms = ?, error_message = ?, completed_at = ?
       WHERE id = ?`,
      [
        finalStatus,
        res.modelId ?? spec.modelId,
        JSON.stringify(parsedOut.data),
        Math.max(0, Math.round(res.tokensUsed ?? 0)),
        Number(res.estimatedCostUsd ?? 0),
        Date.now() - startMs,
        res.blockedReason ?? null,
        now(),
        execId,
      ],
    );

    return { executionId: execId, status: finalStatus, output: res.output, spec };
  } catch (err: any) {
    if (timer) clearTimeout(timer);
    const errStatus = err?.code === 'AGENT_TIMEOUT' ? 'timed_out' : 'failed';
    await params.tx.run(
      `UPDATE em_agent_executions
       SET status = ?, duration_ms = ?, error_message = ?, completed_at = ?
       WHERE id = ?`,
      [errStatus, Date.now() - startMs, String(err?.message ?? 'Agent failed').slice(0, 500), now(), execId],
    );
    throw err;
  }
}
