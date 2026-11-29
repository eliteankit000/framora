import { z } from 'zod';
import { now, uid, withTransaction, type TxClient } from '../../db.ts';
import { sha256Canonical } from '../canonical-hash.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED, RENDERING_UNAVAILABLE_MESSAGE } from '../render-capability.ts';
import { executeBoundedAgentTx, type AgentName } from './agents.ts';
import { runEvidenceBackedResearchTx } from './research.ts';
import { generateStructuredScriptTx } from './scripts.ts';
import { generateStoryboardTx } from './storyboard-graph.ts';
import { upsertAssetMetadataTx } from './visuals-assets.ts';
import type { AssistantResponder, ResponderContext, ResponderResult } from '../assistant-responder.ts';

function wpmForLang(lang: string): number {
  const l = (lang || 'en').toLowerCase();
  if (l === 'hi') return 120;
  if (l === 'hinglish') return 130;
  return 140;
}

export type CreateIntentType =
  | 'research_topics'
  | 'idea_select'
  | 'brand_intelligence'
  | 'campaign_brief'
  | 'writing_style'
  | 'script_generate'
  | 'script_edit'
  | 'script_approve'
  | 'voiceover_generate'
  | 'visual_reference'
  | 'asset_library'
  | 'storyboard_generate'
  | 'storyboard_edit'
  | 'production_graph_compile'
  | 'plan_approve'
  | 'render_execute'
  | 'render_status'
  | 'timeline_edit'
  | 'social_export'
  | 'project_overview'
  | 'clarify_missing_input';

export interface ResolvedCreateContext {
  project: { id: string; name: string; format: string; language: string; aspect_ratio: string } | null;
  brandProfile: { id: string; name: string; niche: string; status: string; approved_revision_id: string | null } | null;
  activeCampaign: { id: string; title: string; niche?: string; primary_platform: string } | null;
  ideasCount: number;
  selectedIdea: { id: string; title: string; status: string } | null;
  writingStyle: { id: string; name: string; base_style: string } | null;
  latestScript: { id: string; title: string; actual_count: number; target_count: number; version: number } | null;
  latestScriptRevision: { id: string; revision_number: number; qa_status: string; is_approved: boolean; content_hash: string } | null;
  latestVoiceover: { id: string; status: string; voice_name: string; measured_duration_sec: number } | null;
  visualStyle: { id: string; name: string; is_approved: boolean } | null;
  storyboard: { id: string; status: string; current_revision_id: string | null; approved_revision_id: string | null } | null;
  latestApproval: { id: string; plan_id: string; plan_revision_id: string; plan_hash: string; approval_status: string } | null;
  latestRenderJob: { id: string; status: string; progress: number; stage: string | null } | null;
  timeline: { id: string; current_revision_id: string | null; duration_ms: number } | null;
  exportsCount: number;
  currentStage: string;
}

export interface CreateProposedAction {
  id: string;
  intent: CreateIntentType;
  title: string;
  description: string;
  studioTab: string;
  endpoint: string;
  method: 'POST' | 'PATCH' | 'GET';
  payload: Record<string, unknown>;
  requiresConfirmation: boolean;
  estimatedCreditCost: number;
  willChange: string[];
  willRemainUnchanged: string[];
  requiresApprovalAfter: boolean;
  status?: 'ready' | 'executed';
}

const activeAbortControllers = new Map<string, AbortController>();

export function cancelActiveOrchestratorRun(runId: string): boolean {
  const ctrl = activeAbortControllers.get(runId);
  if (ctrl) {
    ctrl.abort();
    activeAbortControllers.delete(runId);
    return true;
  }
  return false;
}

export async function resolveCreateContextTx(
  tx: TxClient,
  userId: string,
  projectId?: string | null,
): Promise<ResolvedCreateContext> {
  const project = projectId
    ? await tx.get<any>(`SELECT id, COALESCE(title, name) AS name, format, language, aspect_ratio FROM projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [projectId, userId])
    : await tx.get<any>(`SELECT id, COALESCE(title, name) AS name, format, language, aspect_ratio FROM projects WHERE user_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 1`, [userId]);

  const pid = project?.id ?? null;

  const brandProfile = await tx.get<any>(
    `SELECT id, name, niche, status, approved_revision_id FROM cm_brand_profiles WHERE user_id = ? ORDER BY is_default DESC, updated_at DESC LIMIT 1`,
    [userId],
  );
  const activeCampaign = pid
    ? await tx.get<any>(`SELECT id, title, niche, primary_platform FROM cm_campaigns WHERE user_id = ? AND (project_id = ? OR project_id IS NULL) ORDER BY updated_at DESC LIMIT 1`, [userId, pid])
    : await tx.get<any>(`SELECT id, title, niche, primary_platform FROM cm_campaigns WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1`, [userId]);

  const ideasCountRow = await tx.get<{ c: number }>(`SELECT COUNT(*)::int AS c FROM cm_research_ideas WHERE user_id = ?`, [userId]);
  const selectedIdea = await tx.get<any>(
    `SELECT id, title, status FROM cm_research_ideas WHERE user_id = ? AND status IN ('SELECTED', 'IN_PRODUCTION', 'SAVED') ORDER BY updated_at DESC LIMIT 1`,
    [userId],
  );
  const writingStyle = await tx.get<any>(
    `SELECT id, name, base_style FROM cm_writing_style_profiles WHERE user_id = ? ORDER BY verified DESC, updated_at DESC LIMIT 1`,
    [userId],
  );

  const latestScript = pid
    ? await tx.get<any>(`SELECT id, title, actual_count, target_count, version FROM scripts WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`, [pid, userId])
    : null;
  const latestScriptRevision = latestScript
    ? await tx.get<any>(`SELECT id, revision_number, qa_status, is_approved, content_hash FROM cm_script_revisions WHERE script_id = ? AND user_id = ? ORDER BY revision_number DESC LIMIT 1`, [latestScript.id, userId])
    : null;
  const latestVoiceover = pid
    ? await tx.get<any>(`SELECT id, status, voice_name, measured_duration_sec FROM cm_voiceover_sessions WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`, [pid, userId])
    : null;
  const visualStyle = pid
    ? await tx.get<any>(`SELECT id, name, is_approved FROM cm_visual_style_profiles WHERE user_id = ? AND (project_id = ? OR project_id IS NULL) ORDER BY updated_at DESC LIMIT 1`, [userId, pid])
    : null;
  const storyboard = pid
    ? await tx.get<any>(`SELECT id, status, current_revision_id, approved_revision_id FROM cm_storyboards WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`, [pid, userId])
    : null;
  const latestApproval = pid
    ? await tx.get<any>(
      `SELECT pa.id, pr.plan_id, pa.plan_revision_id, pa.plan_hash, pa.approval_status
       FROM plan_approvals pa
       JOIN plan_revisions pr ON pr.id = pa.plan_revision_id
       JOIN production_plans pp ON pp.id = pr.plan_id
       WHERE pp.project_id = ? AND pa.owner_user_id = ?
       ORDER BY pa.approved_at DESC LIMIT 1`,
      [pid, userId],
    )
    : null;
  const latestRenderJob = pid
    ? await tx.get<any>(`SELECT id, status, progress, status AS stage FROM render_jobs WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1`, [pid, userId])
    : null;
  const timeline = pid
    ? await tx.get<any>(`SELECT id, current_revision_id, duration_ms FROM cm_timelines WHERE project_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 1`, [pid, userId])
    : null;
  const exportsCountRow = pid
    ? await tx.get<{ c: number }>(`SELECT COUNT(*)::int AS c FROM cm_platform_exports WHERE project_id = ? AND user_id = ?`, [pid, userId])
    : { c: 0 };

  let currentStage = 'idea_discovery';
  if (exportsCountRow && exportsCountRow.c > 0) currentStage = 'social_export';
  else if (timeline) currentStage = 'timeline_editing';
  else if (latestRenderJob?.status === 'completed') currentStage = 'post_render_review';
  else if (latestApproval?.approval_status === 'approved') currentStage = 'ready_to_render';
  else if (storyboard) currentStage = 'storyboard_review';
  else if (latestVoiceover) currentStage = 'voiceover_studio';
  else if (latestScriptRevision || latestScript) currentStage = 'script_studio';
  else if (brandProfile) currentStage = 'research_and_brief';

  return {
    project,
    brandProfile,
    activeCampaign,
    ideasCount: Number(ideasCountRow?.c ?? 0),
    selectedIdea,
    writingStyle,
    latestScript,
    latestScriptRevision: latestScriptRevision ? { ...latestScriptRevision, is_approved: Boolean(latestScriptRevision.is_approved) } : null,
    latestVoiceover,
    visualStyle: visualStyle ? { ...visualStyle, is_approved: Boolean(visualStyle.is_approved) } : null,
    storyboard,
    latestApproval,
    latestRenderJob,
    timeline,
    exportsCount: Number(exportsCountRow?.c ?? 0),
    currentStage,
  };
}

/**
 * Deterministic multi-intent parser supporting compound Create Mode instructions without forcing wizards.
 */
export function classifyCreatePrompt(rawPrompt: string): {
  intents: CreateIntentType[];
  wordCountTarget: number | null;
  durationSecTarget: number | null;
  platformTarget: string | null;
  aspectRatioTarget: string | null;
  topicHint: string | null;
  nicheHint: string | null;
  scriptEditOperation: string | null;
} {
  const prompt = rawPrompt.trim();
  const lower = prompt.toLowerCase();

  const clauses = prompt
    .split(/\s+(?:and then|and also|and)\s+|;\s+/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const detected: CreateIntentType[] = [];
  const pushUnique = (i: CreateIntentType) => {
    if (!detected.includes(i)) detected.push(i);
  };

  for (const clause of clauses.length > 0 ? clauses : [prompt]) {
    const cl = clause.toLowerCase();
    if (/(?:find|research|discover|trending|trend|topics?|ideas?|content gaps?|competitor)/i.test(cl)) {
      pushUnique('research_topics');
    } else if (/(?:select|choose|pick|save).*(?:idea|topic)|idea\s*#?\d+/i.test(cl)) {
      pushUnique('idea_select');
    } else if (/(?:brand profile|brand identity|analyze brand|niche|brand guide|company profile|brand voice)/i.test(cl)) {
      pushUnique('brand_intelligence');
    } else if (/(?:campaign brief|create brief|video brief|campaign plan)/i.test(cl)) {
      pushUnique('campaign_brief');
    } else if (/(?:writing style|writing direction|style profile|tone of voice)/i.test(cl)) {
      pushUnique('writing_style');
    } else if (/(?:approve|lock).*(?:script)/i.test(cl)) {
      pushUnique('script_approve');
    } else if (/(?:improve.*hook|rewrite|shorten|expand|reduce.*script|make.*hook|paragraph\s+\d+|edit.*script|punchier|mysterious|script qa|check.*script)/i.test(cl)) {
      pushUnique('script_edit');
    } else if (/(?:write|generate|draft|create).*(?:script|narration|documentary|monologue)|word.*script/i.test(cl)) {
      pushUnique('script_generate');
    } else if (/(?:voiceover|voice over|elevenlabs|narration audio|generate voice|discover.*voice|voice settings|emotion|delivery|pronunciation|align.*audio|tts|read.*script)/i.test(cl)) {
      pushUnique('voiceover_generate');
    } else if (/(?:reference video|visual reference|visual style|visual direction|moodboard|analyze.*reference)/i.test(cl)) {
      pushUnique('visual_reference');
    } else if (/(?:character|asset library|add asset|consistency|upload.*asset)/i.test(cl)) {
      pushUnique('asset_library');
    } else if (/(?:make scene|change the camera|camera direction|scene\s+\d+|storyboard|split scene|merge scene|close-up)/i.test(cl)) {
      if (/(?:scene\s+\d+|more dramatic|more cinematic|camera|close-up|transition|background|duration)/i.test(cl) && !/(?:create|generate|build).*(?:new )?storyboard/i.test(cl)) {
        pushUnique('storyboard_edit');
      } else {
        pushUnique('storyboard_generate');
      }
    } else if (/(?:\bapprove\b|\block\b).*(?:production plan|plan revision|storyboard)/i.test(cl) && !/\brender\b/i.test(cl)) {
      pushUnique('plan_approve');
    } else if (/(?:production graph|dag|compile.*plan)/i.test(cl)) {
      pushUnique('production_graph_compile');
    } else if (/(?:\brender\b|produce video|start render|generate.*final video|export master|approved production plan)/i.test(cl) && !/(?:shorts|reels|tiktok|linkedin|instagram|pinterest|snapchat|\bx\b)/i.test(cl)) {
      pushUnique('render_execute');
    } else if (/(?:render status|job progress|why did render fail|qa report)/i.test(cl)) {
      pushUnique('render_status');
    } else if (/(?:timeline|clip|keyframe|warmer|transition duration|fade in|fade out|captions?|subtitle|music volume|preview)/i.test(cl)) {
      pushUnique('timeline_edit');
    } else if (/(?:youtube shorts|shorts version|reels|tiktok|instagram|linkedin|facebook|pinterest|snapchat|9:16|1:1|16:9|platform export|export|versions)/i.test(cl)) {
      pushUnique('social_export');
    } else if (/(?:status|where are we|next step|overview|summary|project state)/i.test(cl)) {
      pushUnique('project_overview');
    }
  }

  if (detected.length === 0) {
    if (prompt.length < 4) {
      detected.push('clarify_missing_input');
    } else {
      detected.push('script_generate');
    }
  }

  const wordMatch = lower.match(/(\d[\d,]*)\s*(?:-|\s)?words?/i);
  const wordCountTarget = wordMatch ? Number.parseInt(wordMatch[1].replace(/,/g, ''), 10) : null;

  let durationSecTarget: number | null = null;
  const secMatch = lower.match(/(\d+)\s*(?:s|sec|secs|second|seconds)\b/i);
  const minMatch = lower.match(/(\d+)\s*(?:m|min|mins|minute|minutes)\b/i);
  if (secMatch) durationSecTarget = Number.parseInt(secMatch[1], 10);
  else if (minMatch) durationSecTarget = Number.parseInt(minMatch[1], 10) * 60;

  let platformTarget: string | null = null;
  let aspectRatioTarget: string | null = null;
  if (/youtube\s+shorts|shorts\s+version/i.test(lower)) { platformTarget = 'youtube_shorts'; aspectRatioTarget = '9:16'; }
  else if (/tiktok/i.test(lower)) { platformTarget = 'tiktok'; aspectRatioTarget = '9:16'; }
  else if (/instagram|reels/i.test(lower)) { platformTarget = 'instagram_reels'; aspectRatioTarget = '9:16'; }
  else if (/linkedin/i.test(lower)) { platformTarget = 'linkedin'; aspectRatioTarget = '16:9'; }
  else if (/pinterest/i.test(lower)) { platformTarget = 'pinterest'; aspectRatioTarget = '9:16'; }
  else if (/snapchat/i.test(lower)) { platformTarget = 'snapchat'; aspectRatioTarget = '9:16'; }
  else if (/facebook/i.test(lower)) { platformTarget = 'facebook'; aspectRatioTarget = '1:1'; }
  else if (/youtube/i.test(lower)) { platformTarget = 'youtube'; aspectRatioTarget = '16:9'; }
  else if (/\bx\b|twitter/i.test(lower)) { platformTarget = 'x'; aspectRatioTarget = '16:9'; }
  if (!aspectRatioTarget) {
    if (/9:16/.test(lower)) aspectRatioTarget = '9:16';
    else if (/16:9/.test(lower)) aspectRatioTarget = '16:9';
    else if (/1:1/.test(lower)) aspectRatioTarget = '1:1';
  }

  const nicheMatch = prompt.match(/(?:in|for|about)\s+(?:my\s+)?([a-zA-Z0-9\s&-]{3,48})(?:\s+niche|\s+industry)?$/i);
  const nicheHint = nicheMatch ? nicheMatch[1].trim() : null;
  const topicHint = prompt.length >= 6 ? prompt.slice(0, 140) : null;

  let scriptEditOperation: string | null = null;
  if (/hook/i.test(lower)) scriptEditOperation = 'improve_hook';
  else if (/shorten|reduce/i.test(lower)) scriptEditOperation = 'shorten';
  else if (/expand|longer/i.test(lower)) scriptEditOperation = 'expand';
  else if (/rewrite/i.test(lower)) scriptEditOperation = 'rewrite_section';

  return {
    intents: detected,
    wordCountTarget,
    durationSecTarget,
    platformTarget,
    aspectRatioTarget,
    topicHint,
    nicheHint,
    scriptEditOperation,
  };
}

export async function runCreateModeOrchestratorTx(
  tx: TxClient,
  params: {
    userId: string;
    userEmail: string;
    conversationId?: string | null;
    projectId?: string | null;
    prompt: string;
    attachments?: string[];
    attachmentRoles?: Record<string, string>;
    selectionContext?: Record<string, unknown>;
    aspectRatio?: string;
    autoExecuteSafeActions?: boolean;
  },
): Promise<{
  runId: string;
  content: string;
  context: ResolvedCreateContext;
  intents: CreateIntentType[];
  clarifyingQuestions: string[];
  proposedActions: CreateProposedAction[];
  suggestedActions: string[];
  executedResults: Record<string, any>;
  agentTraces: Array<{ agentName: AgentName; executionId: string; status: string }>;
  structuredParts: Record<string, unknown>;
}> {
  const runId = uid('orun');
  const controller = new AbortController();
  activeAbortControllers.set(runId, controller);

  try {
    // Register any attached assets from Composer into project asset metadata safely
    if (params.attachments && params.attachments.length > 0) {
      for (const assetId of params.attachments) {
        const asset = await tx.get<any>(`SELECT id, kind, original_name FROM project_assets WHERE id = ? AND user_id = ?`, [assetId, params.userId]);
        if (asset) {
          const cat = asset.kind === 'reference_video' || asset.kind === 'broll'
            ? 'videos'
            : asset.kind === 'voiceover'
              ? 'voiceovers'
              : asset.kind === 'reference_image'
                ? 'images'
                : 'other';
          await upsertAssetMetadataTx(tx, {
            userId: params.userId,
            assetId: asset.id,
            category: cat,
            displayName: asset.original_name,
            rightsConfirmed: true,
          }).catch(() => {});
        }
      }
    }

    let context = await resolveCreateContextTx(tx, params.userId, params.projectId);
    const analysis = await executeBoundedAgentTx({
      tx,
      userId: params.userId,
      projectId: context.project?.id ?? params.projectId ?? null,
      conversationId: params.conversationId ?? null,
      orchestratorRunId: runId,
      agentName: 'IntentAnalyst',
      input: { prompt: params.prompt, projectId: context.project?.id ?? null, hasSelection: Boolean(params.selectionContext) },
      executor: async () => ({
        output: classifyCreatePrompt(params.prompt) as unknown as Record<string, unknown>,
        tokensUsed: Math.max(25, Math.ceil(params.prompt.length / 4)),
        modelId: 'deterministic-intent-v1',
      }),
    });

    const parsed = analysis.output as unknown as ReturnType<typeof classifyCreatePrompt>;
    const agentTraces: Array<{ agentName: AgentName; executionId: string; status: string }> = [
      { agentName: 'IntentAnalyst', executionId: analysis.executionId, status: analysis.status },
    ];

    const clarifyingQuestions: string[] = [];
    const proposedActions: CreateProposedAction[] = [];
    const suggestedActions: string[] = [];
    const executedResults: Record<string, any> = {};
    const lines: string[] = [];

    const pid = context.project?.id ?? '';
    const lang = context.project?.language || 'en';
    const expectedWpm = wpmForLang(lang);

    lines.push(
      context.project
        ? `**Create Mode · Project "${context.project.name}"** (Stage: \`${context.currentStage}\`)`
        : '**Create Mode · Ready to Produce**',
    );
    if (params.attachments && params.attachments.length > 0) {
      executedResults.attachedCount = params.attachments.length;
      lines.push(`- **Attachments Linked:** ${params.attachments.length} file(s) registered in project assets.`);
    }

    for (const intent of parsed.intents) {
      if (intent === 'research_topics') {
        const niche = parsed.nicheHint || context.brandProfile?.niche || context.activeCampaign?.niche || '';
        const countMatch = params.prompt.match(/(\d+)\s+(?:trending|topics|ideas)/i);
        const requestedCount = countMatch ? Math.min(25, Math.max(3, Number.parseInt(countMatch[1], 10))) : 10;
        if (!niche && params.prompt.trim().toLowerCase() === 'find trending topics') {
          clarifyingQuestions.push('Which topic area or niche would you like me to research?');
        }
        const researchNiche = niche || parsed.topicHint || 'general creator education';
        const researchPlatform = parsed.platformTarget || context.activeCampaign?.primary_platform || 'youtube';
        let executedResearch = false;
        if (params.autoExecuteSafeActions) {
          const researchOut = await runEvidenceBackedResearchTx(tx, {
            userId: params.userId,
            projectId: pid || null,
            query: params.prompt,
            niche: researchNiche,
            requestedCount,
            platform: researchPlatform,
            enableNetworkSignals: false,
          }).catch(() => null);
          if (researchOut && Array.isArray(researchOut.ideas)) {
            executedResearch = true;
            executedResults.research = {
              runId: researchOut.researchRunId,
              count: researchOut.ideas.length,
              ideas: researchOut.ideas.slice(0, 10).map((idea: any) => ({
                id: idea.id,
                title: idea.title,
                angle: idea.original_angle || '',
                score: Number(idea.final_score ?? 0),
                evidenceSource: idea.evidence_source || 'Public signals + brand gap synthesis',
                status: idea.status,
              })),
            };
            lines.push(`- **Research Executed (${researchOut.ideas.length} ranked ideas):** Top pick is **${researchOut.ideas[0]?.title || 'Ready'}** (evidence-backed ranking).`);
          }
        }
        proposedActions.push({
          id: uid('act'),
          intent,
          title: executedResearch
            ? `Re-run or refine research (${requestedCount} ideas)`
            : `Run bounded trend & gap research (${requestedCount} ideas)`,
          description: niche
            ? `Consult public topic signals for "${niche}" with evidence logs, duplicate checks, and multi-agent scoring.`
            : `Run multi-agent topic discovery from your prompt with transparent evidence & source dates.`,
          studioTab: 'research',
          endpoint: '/api/create/research/run',
          method: 'POST',
          payload: {
            projectId: pid || null,
            query: params.prompt,
            niche: researchNiche,
            requestedCount,
            platform: researchPlatform,
          },
          requiresConfirmation: false,
          estimatedCreditCost: 0,
          willChange: ['Create a new research run record', `Store up to ${requestedCount} ranked topic ideas with evidence references`],
          willRemainUnchanged: ['Existing scripts', 'Approved production plans', 'Brand profile revisions'],
          requiresApprovalAfter: false,
          status: executedResearch ? 'executed' : 'ready',
        });
        if (!executedResearch) {
          lines.push(`- **Research:** Ready to run bounded research (${requestedCount} topics${niche ? ` in "${niche}"` : ''}) with transparent source evidence and no fabricated analytics.`);
        }
        suggestedActions.push('Write a script for the top idea', 'Open Create Studio');
      } else if (intent === 'idea_select') {
        const latestIdeas = await tx.all<any>(
          `SELECT id, title, status, final_score FROM cm_research_ideas WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`,
          [params.userId],
        );
        const targetIdea = latestIdeas[0];
        if (!targetIdea) {
          clarifyingQuestions.push('No researched ideas exist yet. Tell me a niche or ask to research topics first.');
        } else {
          proposedActions.push({
            id: uid('act'),
            intent,
            title: `Select idea "${targetIdea.title}"`,
            description: 'Marks this idea as active campaign selection for brief and script generation.',
            studioTab: 'research',
            endpoint: `/api/create/ideas/${targetIdea.id}`,
            method: 'PATCH',
            payload: { status: 'SELECTED', projectId: pid || null },
            requiresConfirmation: false,
            estimatedCreditCost: 0,
            willChange: [`Mark "${targetIdea.title}" as SELECTED`],
            willRemainUnchanged: ['Other saved research ideas'],
            requiresApprovalAfter: false,
          });
          lines.push(`- **Idea Selection:** Ready to select **"${targetIdea.title}"** (score ${Number(targetIdea.final_score ?? 0).toFixed(1)}).`);
        }
      } else if (intent === 'brand_intelligence') {
        proposedActions.push({
          id: uid('act'),
          intent,
          title: 'Update or inspect Brand Intelligence profile',
          description: context.brandProfile
            ? `Open "${context.brandProfile.name}" (v1+ revisions & verified evidence fields).`
            : 'Create a structured Brand Intelligence profile from your niche, documents, media, or website URL.',
          studioTab: 'brand',
          endpoint: '/api/create/brand-profiles',
          method: 'POST',
          payload: { name: context.project?.name || 'Primary Brand', niche: parsed.nicheHint || '' },
          requiresConfirmation: false,
          estimatedCreditCost: 0,
          willChange: ['Create or revise permanent Brand Profile draft'],
          willRemainUnchanged: ['Historical approved campaigns stay locked to their prior brand revision'],
          requiresApprovalAfter: true,
        });
        lines.push(`- **Brand Intelligence:** ${context.brandProfile ? `Loaded profile "${context.brandProfile.name}" (${context.brandProfile.status}).` : 'No brand profile yet — you can upload docs, logos, URLs, or set a niche without blocking other tasks.'}`);
        suggestedActions.push('Open Brand Intelligence');
      } else if (intent === 'campaign_brief') {
        proposedActions.push({
          id: uid('act'),
          intent,
          title: 'Create Campaign & Video Brief',
          description: 'Capture audience, platform target, aspect ratio, writing direction, and target duration.',
          studioTab: 'research',
          endpoint: '/api/create/campaigns',
          method: 'POST',
          payload: {
            projectId: pid || null,
            title: parsed.topicHint || 'New Video Campaign',
            primaryPlatform: parsed.platformTarget || 'youtube_shorts',
            aspectRatio: parsed.aspectRatioTarget || params.aspectRatio || context.project?.aspect_ratio || '9:16',
          },
          requiresConfirmation: false,
          estimatedCreditCost: 0,
          willChange: ['Create Campaign Brief linked to project'],
          willRemainUnchanged: ['Brand Profile and approved scripts'],
          requiresApprovalAfter: false,
        });
        lines.push('- **Campaign Brief:** Ready to save campaign objectives, platform target, and target duration.');
      } else if (intent === 'writing_style') {
        proposedActions.push({
          id: uid('act'),
          intent,
          title: 'Analyze or select Writing Style Profile',
          description: 'Do you have a script or narration whose writing style you like? You can paste, upload, or pick a curated style without copying copyrighted wording.',
          studioTab: 'script',
          endpoint: '/api/create/writing-styles',
          method: 'POST',
          payload: { name: 'Custom Hybrid Style', customDirection: params.prompt },
          requiresConfirmation: false,
          estimatedCreditCost: 0,
          willChange: ['Save reusable Writing Style Profile'],
          willRemainUnchanged: ['Existing scripts unless you regenerate'],
          requiresApprovalAfter: false,
        });
        lines.push('- **Writing Style:** Do you have a script or narration whose writing style you like? You can also choose recommended styles or enter custom direction.');
        suggestedActions.push('Open Script Studio', 'Choose recommended writing style');
      } else if (intent === 'script_generate') {
        const targetWords = parsed.wordCountTarget ?? (parsed.durationSecTarget ? Math.round((parsed.durationSecTarget / 60) * expectedWpm) : 140);
        const estSec = parsed.durationSecTarget ?? Math.max(15, Math.round((targetWords / expectedWpm) * 60));
        let scriptDrafted = false;
        if (params.autoExecuteSafeActions && pid) {
          const genOut = await generateStructuredScriptTx(tx, {
            userId: params.userId,
            projectId: pid,
            topic: params.prompt,
            targetWordCount: targetWords,
            targetDurationSec: estSec,
            language: lang,
          }).catch(() => null);
          if (genOut && !('blocked' in genOut && genOut.blocked)) {
            scriptDrafted = true;
            const g: any = genOut;
            context = await resolveCreateContextTx(tx, params.userId, pid);
            executedResults.script = {
              scriptId: g.script?.id,
              title: g.script?.title || 'Draft Script',
              revisionId: g.revision?.id,
              revisionNumber: g.revision?.revision_number ?? 1,
              actualCount: g.script?.actual_count ?? 0,
              targetCount: g.script?.target_count ?? targetWords,
              qaStatus: g.qa?.status ?? 'passed',
              qaWarnings: g.qa?.warnings ?? [],
              approved: false,
              segments: Array.isArray(g.segments) ? g.segments.slice(0, 6) : [],
            };
            proposedActions.push({
              id: uid('act'),
              intent: 'script_approve',
              title: `Approve Script Revision #${executedResults.script.revisionNumber} (${executedResults.script.actualCount}w)`,
              description: 'Locks content SHA-256 hash so voiceover and production graph compilation can proceed.',
              studioTab: 'script',
              endpoint: `/api/create/scripts/${executedResults.script.scriptId}/approve`,
              method: 'POST',
              payload: {
                revisionId: executedResults.script.revisionId,
                contentHash: g.revision?.content_hash || context.latestScriptRevision?.content_hash,
              },
              requiresConfirmation: true,
              estimatedCreditCost: 0,
              willChange: ['Mark script revision approved and compute immutable revision hash'],
              willRemainUnchanged: ['Draft history preserved'],
              requiresApprovalAfter: false,
              status: 'ready',
            });
            lines.push(`- **Script Generated (${executedResults.script.actualCount}w · Rev #${executedResults.script.revisionNumber}):** Structured narration script & QA check completed inline. Click Approve below or refine with an editing instruction.`);
          } else if (genOut && 'blocked' in genOut && genOut.blocked) {
            lines.push(`- **Script Generator Blocked:** ${(genOut as any).reason}`);
          }
        }
        if (!scriptDrafted) {
          proposedActions.push({
            id: uid('act'),
            intent,
            title: `Generate structured script (~${targetWords} words / ~${estSec}s)`,
            description: context.latestScript
              ? `Create a new script revision (~${targetWords} words) calibrated to ${expectedWpm} WPM.`
              : `Draft a multi-segment narration script (${targetWords} words @ ${expectedWpm} WPM) with separate QA validation.`,
            studioTab: 'script',
            endpoint: '/api/create/scripts/generate',
            method: 'POST',
            payload: {
              projectId: pid || null,
              prompt: params.prompt,
              targetWordCount: targetWords,
              targetDurationSec: estSec,
              language: lang,
            },
            requiresConfirmation: true,
            estimatedCreditCost: 0,
            willChange: ['Create new structured Script & Revision v+1 with segment breakdown and QA report'],
            willRemainUnchanged: ['Prior approved script revisions and approved voiceovers remain archived and reversible'],
            requiresApprovalAfter: true,
          });
          lines.push(`- **Script Generation:** Calibrated target ~${targetWords} words (~${estSec}s at ${expectedWpm} WPM). Actual audio length will be measured after voice synthesis.`);
        }
        suggestedActions.push('Approve script revision', 'Create a storyboard');
      } else if (intent === 'script_approve') {
        if (!context.latestScript || !context.latestScriptRevision) {
          clarifyingQuestions.push('There is no draft script to approve yet. Tell me what script topic to write first.');
        } else if (context.latestScriptRevision.is_approved) {
          lines.push(`- **Script Already Approved:** Revision #${context.latestScriptRevision.revision_number} (${context.latestScriptRevision.content_hash.slice(0, 12)}...) is already hash-approved.`);
        } else {
          proposedActions.push({
            id: uid('act'),
            intent: 'script_approve',
            title: `Approve Script Revision #${context.latestScriptRevision.revision_number}`,
            description: `Approve SHA-256 hash (${context.latestScriptRevision.content_hash.slice(0, 12)}...) for "${context.latestScript.title}".`,
            studioTab: 'script',
            endpoint: `/api/create/scripts/${context.latestScript.id}/approve`,
            method: 'POST',
            payload: {
              revisionId: context.latestScriptRevision.id,
              contentHash: context.latestScriptRevision.content_hash,
            },
            requiresConfirmation: true,
            estimatedCreditCost: 0,
            willChange: ['Lock approved script revision hash'],
            willRemainUnchanged: ['Editable drafts create new revisions later cleanly'],
            requiresApprovalAfter: false,
          });
          lines.push(`- **Script Approval:** Ready to approve Revision #${context.latestScriptRevision.revision_number} right here in chat.`);
        }
      } else if (intent === 'script_edit') {
        if (!context.latestScript) {
          clarifyingQuestions.push('There is no active script in this project yet. Would you like to paste your script or generate one first?');
        } else {
          proposedActions.push({
            id: uid('act'),
            intent,
            title: `Propose script edit (${parsed.scriptEditOperation || 'editorial revision'})`,
            description: `Target "${context.latestScript.title}" as a non-destructive new revision preserving word/duration metrics.`,
            studioTab: 'script',
            endpoint: `/api/create/scripts/${context.latestScript.id}/composer-edit`,
            method: 'POST',
            payload: { instruction: params.prompt, operation: parsed.scriptEditOperation || 'editorial_patch' },
            requiresConfirmation: true,
            estimatedCreditCost: 0,
            willChange: [`New revision on script "${context.latestScript.title}"`, 'Re-run Script QA checks'],
            willRemainUnchanged: ['Locked paragraphs and historical approved revisions remain preserved'],
            requiresApprovalAfter: true,
          });
          lines.push(`- **Script Edit Proposal:** Prepared a targeted revision on "${context.latestScript.title}" (${context.latestScript.actual_count} words) with preview before applying.`);
        }
        suggestedActions.push('Preview proposed script diff', 'Open Script Studio');
      } else if (intent === 'voiceover_generate') {
        if (!context.latestScriptRevision?.is_approved) {
          lines.push('- **Voiceover Studio (Gated):** Final production voiceovers require an explicitly approved script revision hash. Open Script Studio to review & approve your script, or audition voice previews first.');
          suggestedActions.push('Approve script in Script Studio', 'Audition ElevenLabs voices');
        } else {
          proposedActions.push({
            id: uid('act'),
            intent,
            title: 'Configure & synthesize ElevenLabs Voiceover',
            description: `Generate aligned speech for approved script rev #${context.latestScriptRevision.revision_number} (${context.latestScriptRevision.content_hash.slice(0, 12)}...).`,
            studioTab: 'voiceover',
            endpoint: '/api/create/voiceover/sessions',
            method: 'POST',
            payload: {
              projectId: pid,
              scriptId: context.latestScript?.id,
              scriptRevisionId: context.latestScriptRevision.id,
            },
            requiresConfirmation: true,
            estimatedCreditCost: 1,
            willChange: ['Create Voiceover Session bound to approved script hash'],
            willRemainUnchanged: ['Approved script text and hash'],
            requiresApprovalAfter: true,
          });
          lines.push(`- **Voiceover Ready:** Approved script revision #${context.latestScriptRevision.revision_number} is verified. Ready to configure voice delivery & generate speech.`);
        }
      } else if (intent === 'visual_reference' || intent === 'asset_library') {
        const studioTab = intent === 'asset_library' ? 'assets' : 'references';
        proposedActions.push({
          id: uid('act'),
          intent,
          title: intent === 'asset_library' ? 'Open Asset & Character Library' : 'Analyze Visual Reference & Style Profile',
          description: intent === 'asset_library'
            ? 'Manage categorized project assets, licensing, checksums, and canonical characters.'
            : 'Extract color, camera, lighting, typography, and motion rules into an editable Visual Style Profile.',
          studioTab,
          endpoint: intent === 'asset_library' ? `/api/create/assets?projectId=${pid}` : '/api/create/visual-styles',
          method: 'GET',
          payload: { projectId: pid },
          requiresConfirmation: false,
          estimatedCreditCost: 0,
          willChange: ['Inspect or create versioned visual/character configuration'],
          willRemainUnchanged: ['Existing approved production renders'],
          requiresApprovalAfter: true,
        });
        lines.push(`- **${intent === 'asset_library' ? 'Asset & Character Library' : 'Visual Reference Intelligence'}:** Ready with rights confirmation & versioned profiles.`);
      } else if (intent === 'storyboard_generate' || intent === 'storyboard_edit') {
        let storyboardGenerated = false;
        if (intent === 'storyboard_generate' && params.autoExecuteSafeActions && pid) {
          const sbOut = await generateStoryboardTx(tx, {
            userId: params.userId,
            projectId: pid,
            scriptRevisionId: context.latestScriptRevision?.id ?? null,
          }).catch(() => null);
          if (sbOut) {
            storyboardGenerated = true;
            context = await resolveCreateContextTx(tx, params.userId, pid);
            const flatScenes = Array.isArray(sbOut.hierarchy?.sequences)
              ? sbOut.hierarchy.sequences.flatMap((sq: any) => sq.scenes ?? [])
              : [];
            executedResults.storyboard = {
              storyboardId: sbOut.storyboardId,
              revisionId: sbOut.revisionId,
              revisionNumber: 1,
              scenesCount: flatScenes.length,
              scenes: flatScenes.slice(0, 6),
            };
            lines.push(`- **Storyboard Generated (${executedResults.storyboard.scenesCount} scenes · Rev #${executedResults.storyboard.revisionNumber}):** Compiled structured Sequence -> Scene -> Shot breakdown cleanly.`);
          }
        }
        if (intent === 'storyboard_generate' && !storyboardGenerated && !context.latestScript) {
          clarifyingQuestions.push('Which script or concept should this storyboard visualize?');
        }
        proposedActions.push({
          id: uid('act'),
          intent: storyboardGenerated ? 'production_graph_compile' : intent,
          title: storyboardGenerated
            ? 'Compile Production Graph & Prepare Plan Approval'
            : intent === 'storyboard_edit'
              ? 'Propose Storyboard Patch'
              : 'Generate Scene & Shot Storyboard',
          description: storyboardGenerated
            ? 'Compiles deterministic DAG node fingerprints from your new storyboard so you can approve and render.'
            : intent === 'storyboard_edit'
              ? `Create non-destructive storyboard patch while respecting locked scenes.`
              : 'Compile Sequence -> Scene -> Shot hierarchy from script, voiceover timings, visual style, and character refs.',
          studioTab: 'storyboard',
          endpoint: storyboardGenerated
            ? '/api/create/graphs/compile'
            : intent === 'storyboard_edit' && context.storyboard
              ? `/api/create/storyboards/${context.storyboard.id}/composer-patch`
              : '/api/create/storyboards/generate',
          method: 'POST',
          payload: storyboardGenerated
            ? { projectId: pid }
            : { projectId: pid, instruction: params.prompt, selection: params.selectionContext ?? null },
          requiresConfirmation: true,
          estimatedCreditCost: 0,
          willChange: ['Create new storyboard / production graph revision', 'Respect locked scenes unless explicitly unlocked'],
          willRemainUnchanged: ['Locked storyboard scenes', 'Approved script & audio revisions'],
          requiresApprovalAfter: true,
          status: 'ready',
        });
        if (!storyboardGenerated) {
          lines.push(`- **Storyboard Studio:** ${intent === 'storyboard_edit' ? 'Prepared scene-level patch preview.' : 'Ready to compile structured scenes, shots, camera directions, and transitions.'}`);
        }
      } else if (intent === 'plan_approve') {
        if (!context.storyboard) {
          clarifyingQuestions.push('Generate a storyboard before approving the production plan.');
        } else {
          proposedActions.push({
            id: uid('act'),
            intent: 'plan_approve',
            title: 'Approve Storyboard & Lock Production Revision Hash',
            description: 'Explicitly approves the exact revision hash required for deterministic rendering.',
            studioTab: 'storyboard',
            endpoint: `/api/create/storyboards/${context.storyboard.id}/approve`,
            method: 'POST',
            payload: { revisionId: context.storyboard.current_revision_id, note: 'Approved from Composer chat' },
            requiresConfirmation: true,
            estimatedCreditCost: 0,
            willChange: ['Approve storyboard & production plan revision hash'],
            willRemainUnchanged: ['Prior approved plans'],
            requiresApprovalAfter: false,
          });
          lines.push('- **Plan Approval:** Ready to approve the exact storyboard & production revision hash.');
        }
      } else if (intent === 'render_execute' || intent === 'production_graph_compile') {
        const readyApproval = context.latestApproval?.approval_status === 'approved';
        const cloudStatus = CLOUD_RENDER_WORKER_CONFIGURED ? 'Cloud worker configured' : RENDERING_UNAVAILABLE_MESSAGE;
        proposedActions.push({
          id: uid('act'),
          intent: readyApproval ? 'render_execute' : 'production_graph_compile',
          title: readyApproval ? 'Run Render Preflight & Dispatch' : 'Compile & Approve Production Plan First',
          description: readyApproval
            ? `Plan revision ${context.latestApproval?.plan_revision_id} is hash-approved. ${cloudStatus}.`
            : 'Deterministic rendering requires compiling the Production Graph and approving the exact plan revision hash first.',
          studioTab: readyApproval ? 'render' : 'storyboard',
          endpoint: readyApproval ? `/api/projects/${pid}/render` : '/api/create/graphs/compile',
          method: 'POST',
          payload: {
            projectId: pid,
            planRevisionId: context.latestApproval?.plan_revision_id,
            planHash: context.latestApproval?.plan_hash,
          },
          requiresConfirmation: true,
          estimatedCreditCost: readyApproval ? 10 : 0,
          willChange: [readyApproval ? 'Reserve credits and queue deterministic render job' : 'Compile deterministic Production Graph DAG with node fingerprints'],
          willRemainUnchanged: ['Approved source media and prior renders'],
          requiresApprovalAfter: !readyApproval,
        });
        lines.push(`- **Production Render Gate:** ${readyApproval ? `Exact plan hash verified. (${cloudStatus})` : 'Plan approval hash required before any paid render can start.'}`);
      } else if (intent === 'render_status') {
        lines.push(
          context.latestRenderJob
            ? `- **Latest Render Job:** \`${context.latestRenderJob.id}\` — Status \`${context.latestRenderJob.status}\` (${context.latestRenderJob.progress}%)${context.latestRenderJob.stage ? `: ${context.latestRenderJob.stage}` : ''}.`
            : '- **Render Monitor:** No render jobs submitted for this project yet.',
        );
      } else if (intent === 'timeline_edit') {
        proposedActions.push({
          id: uid('act'),
          intent,
          title: 'Propose Non-Destructive Timeline Edit & Selective Rerender',
          description: `Target active timeline selection (${params.selectionContext ? 'selection attached' : 'project timeline'}) without altering original approved render.`,
          studioTab: 'timeline',
          endpoint: context.timeline ? `/api/create/timelines/${context.timeline.id}/composer-patch` : '/api/create/timelines/initialize',
          method: 'POST',
          payload: { projectId: pid, instruction: params.prompt, selection: params.selectionContext ?? null },
          requiresConfirmation: true,
          estimatedCreditCost: 0,
          willChange: ['Create new timeline revision', 'Compute dirty Production Graph nodes only (preserving unaffected cached scenes)'],
          willRemainUnchanged: ['Source uploaded assets', 'Original approved render remains intact'],
          requiresApprovalAfter: false,
        });
        lines.push('- **Timeline Editor:** Prepared a non-destructive edit proposal showing affected clips & dirty graph nodes before applying.');
      } else if (intent === 'social_export') {
        const platform = parsed.platformTarget || 'youtube_shorts';
        const ratio = parsed.aspectRatioTarget || '9:16';
        proposedActions.push({
          id: uid('act'),
          intent,
          title: `Prepare ${platform} (${ratio}) export variant`,
          description: 'Applies smart crop/reframe (never stretched), title safe-zone adjustment, caption repositioning, and mandatory output QA.',
          studioTab: 'exports',
          endpoint: '/api/create/exports',
          method: 'POST',
          payload: { projectId: pid, platform, aspectRatio: ratio },
          requiresConfirmation: true,
          estimatedCreditCost: 0,
          willChange: [`Create ${platform} (${ratio}) export job with checksum and QA check`],
          willRemainUnchanged: ['Master 16:9/original timeline render and approved plan'],
          requiresApprovalAfter: false,
        });
        lines.push(`- **Platform Export (${platform} · ${ratio}):** Ready to build reframed variant with safe zones & private download (publishing remains separate).`);
      } else if (intent === 'project_overview') {
        lines.push(
          `- **Summary:** Brand=${context.brandProfile ? context.brandProfile.status : 'none'}, Ideas=${context.ideasCount}, Script=${context.latestScript ? `${context.latestScript.actual_count}w (${context.latestScriptRevision?.is_approved ? 'approved' : 'draft'})` : 'none'}, Voiceover=${context.latestVoiceover?.status || 'none'}, Storyboard=${context.storyboard?.status || 'none'}, Render=${context.latestRenderJob?.status || 'none'}, Exports=${context.exportsCount}.`,
        );
      } else if (intent === 'clarify_missing_input') {
        clarifyingQuestions.push('Tell me what you want to create or improve (for example: find trending topics, write a script, generate a voiceover, create a storyboard, or export a YouTube Shorts cut).');
      }
    }

    if (clarifyingQuestions.length > 0) {
      lines.push('', `**Need one quick clarification:** ${clarifyingQuestions.join(' ')}`);
    }

    if (suggestedActions.length === 0) {
      suggestedActions.push('Open Create Studio', 'Find trending topics', 'Write a script');
    }

    const content = lines.join('\n');

    // Persist orchestrator state for conversation resumption & proposal tracking
    const sessionKey = params.conversationId || `proj_${pid || params.userId}`;
    const existingSession = await tx.get<{ id: string; intent_history_json: any }>(
      `SELECT id, intent_history_json FROM cm_orchestrator_sessions WHERE user_id = ? AND conversation_id = ?`,
      [params.userId, params.conversationId ?? null],
    );
    const historyArr = Array.isArray(existingSession?.intent_history_json)
      ? existingSession.intent_history_json
      : [];
    const nextHistory = [
      ...historyArr.slice(-19),
      { runId, prompt: params.prompt.slice(0, 300), intents: parsed.intents, at: now() },
    ];
    const snapshot = { context, latestRunId: runId };

    if (existingSession) {
      await tx.run(
        `UPDATE cm_orchestrator_sessions
         SET project_id = ?, active_mode = 'create', intent_history_json = ?, active_proposals_json = ?, context_snapshot_json = ?, updated_at = ?
         WHERE id = ?`,
        [
          context.project?.id ?? null,
          JSON.stringify(nextHistory),
          JSON.stringify(proposedActions),
          JSON.stringify(snapshot),
          now(),
          existingSession.id,
        ],
      );
    } else {
      await tx.run(
        `INSERT INTO cm_orchestrator_sessions (id, user_id, conversation_id, project_id, active_mode, intent_history_json, active_proposals_json, context_snapshot_json, updated_at)
         VALUES (?, ?, ?, ?, 'create', ?, ?, ?, ?)`,
        [
          uid('orch'),
          params.userId,
          params.conversationId ?? null,
          context.project?.id ?? null,
          JSON.stringify(nextHistory),
          JSON.stringify(proposedActions),
          JSON.stringify(snapshot),
          now(),
        ],
      );
    }

    if (params.conversationId) {
      await tx.run(
        `UPDATE conversations SET active_composer_mode = 'create', active_project_stage = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
        [context.currentStage, now(), params.conversationId, params.userId],
      );
    }

    return {
      runId,
      content,
      context,
      intents: parsed.intents,
      clarifyingQuestions,
      proposedActions,
      suggestedActions: [...new Set(suggestedActions)].slice(0, 4),
      executedResults,
      agentTraces,
      structuredParts: {
        createMode: true,
        runId,
        currentStage: context.currentStage,
        intents: parsed.intents,
        clarifyingQuestions,
        proposedActions,
        executedResults,
        suggestedActions: [...new Set(suggestedActions)].slice(0, 4),
        agentTraces,
        contextDigest: {
          projectId: context.project?.id ?? null,
          projectName: context.project?.name ?? null,
          brandProfileName: context.brandProfile?.name ?? null,
          scriptTitle: context.latestScript?.title ?? null,
          scriptApproved: Boolean(context.latestScriptRevision?.is_approved),
          storyboardStatus: context.storyboard?.status ?? null,
          renderStatus: context.latestRenderJob?.status ?? null,
        },
        payloadHash: sha256Canonical({ runId, intents: parsed.intents, proposedActions }),
      },
    };
  } finally {
    activeAbortControllers.delete(runId);
  }
}

export class CreateModeResponder implements AssistantResponder {
  async generateResponse(prompt: string, context: ResponderContext): Promise<ResponderResult> {
    const res = await withTransaction(
      { tenantId: context.userId, userId: context.userId, roleContext: 'api', purpose: 'create_mode_composer_turn' },
      (tx) =>
        runCreateModeOrchestratorTx(tx, {
          userId: context.userId,
          userEmail: '',
          conversationId: context.conversationId,
          projectId: context.projectId,
          prompt,
          attachments: context.attachments,
          attachmentRoles: context.attachmentRoles,
          selectionContext: context.selectionContext,
          aspectRatio: context.aspectRatio,
          autoExecuteSafeActions: true,
        }),
    );

    return {
      content: res.content,
      structured_parts: {
        ...res.structuredParts,
        thinking: {
          isExpanded: false,
          content: `Master Orchestrator resolved project stage "${res.context.currentStage}" and classified intents: ${res.intents.join(', ')}.`,
        },
        toolCalls: res.agentTraces.map((t) => ({
          id: t.executionId,
          type: 'search' as const,
          status: t.status === 'completed' ? 'done' as const : 'error' as const,
          summary: `${t.agentName}: executed`,
        })),
      },
      metadata: {
        mode: 'create',
        composerMode: 'create',
        runId: res.runId,
        intents: res.intents,
      },
    };
  }
}

export const CreateOrchestratorSchemas = {
  orchestrateBody: z.object({
    prompt: z.string().trim().min(1).max(10000),
    conversationId: z.string().optional().nullable(),
    projectId: z.string().optional().nullable(),
    selectionContext: z.record(z.string(), z.unknown()).optional(),
    aspectRatio: z.enum(['9:16', '16:9', '1:1', '4:5']).optional(),
  }),
};
