import { now, uid, withTransaction, type TxClient } from '../../db.ts';
import type { AssistantResponder, ResponderContext, ResponderResult } from '../assistant-responder.ts';
import { resolveReverseEngineeringAccessTx } from './access.ts';

export type ReverseEngineeringIntent =
  | 'extract_style_from_references'
  | 'build_personal_template'
  | 'render_10s_preview'
  | 'refine_style_prompt'
  | 'compare_sources'
  | 'submit_for_public_catalog'
  | 'help_missing_references';

export function classifyReverseEngineeringPrompt(prompt: string): ReverseEngineeringIntent[] {
  const lower = prompt.toLowerCase();
  const intents: ReverseEngineeringIntent[] = [];

  if (/\b(template|reusable|slots?|storyboard structure)\b/.test(lower)) {
    intents.push('build_personal_template');
  }
  if (/\b(preview|demo|10s|9:16|render preview)\b/.test(lower)) {
    intents.push('render_10s_preview');
  }
  if (/\b(faster|slower|warmer|cooler|contrast|saturation|vignette|caption|diff|adjust|change|tweak|refine|modify)\b/.test(lower)) {
    intents.push('refine_style_prompt');
  }
  if (/\b(submit|publish|public catalog|catalog|review queue)\b/.test(lower)) {
    intents.push('submit_for_public_catalog');
  }
  if (/\b(compare|conflict|agree|recurrence|multiple|provenance)\b/.test(lower)) {
    intents.push('compare_sources');
  }
  if (intents.length === 0 || /\b(extract|reverse|analyze|analyse|style|break down|study|match)\b/.test(lower)) {
    intents.unshift('extract_style_from_references');
  }
  return [...new Set(intents)];
}

export class ReverseEngineeringResponder implements AssistantResponder {
  async generateResponse(userPrompt: string, ctx: ResponderContext): Promise<ResponderResult> {
    const intents = classifyReverseEngineeringPrompt(userPrompt);
    const hasVideoAttachments = Array.isArray(ctx.attachments) && ctx.attachments.length > 0;

    const overview = await withTransaction(
      { tenantId: ctx.userId, userId: ctx.userId, roleContext: 'api', purpose: 're_orchestrator_context' },
      async (tx) => {
        const access = await resolveReverseEngineeringAccessTx(tx, { id: ctx.userId, email: '', role: 'user' });
        const styles = await tx.all<any>(
          `SELECT id, name, status, current_revision_id FROM re_style_profiles WHERE user_id = ? AND is_archived = FALSE ORDER BY updated_at DESC LIMIT 3`,
          [ctx.userId],
        );
        const sets = await tx.all<any>(
          `SELECT id, title, status, active_style_profile_id FROM re_analysis_sets WHERE user_id = ? ORDER BY updated_at DESC LIMIT 3`,
          [ctx.userId],
        );
        return { access, styles, sets };
      },
    );

    const activeStyle = overview.styles[0] ?? null;
    const latestSet = overview.sets[0] ?? null;

    const proposedActions: Array<Record<string, unknown>> = [];
    if (hasVideoAttachments) {
      proposedActions.push({
        id: uid('react'),
        intent: 'extract_style_from_references',
        title: 'Create Reference Analysis Set & Extract Style Profile',
        description: `Analyze ${ctx.attachments!.length} attached reference asset(s) with per-video provenance and compile Edit AST v1.`,
        endpoint: '/api/reverse-engineering/sets',
        method: 'POST',
        payload: {
          projectId: ctx.projectId,
          conversationId: ctx.conversationId,
          assetIds: ctx.attachments,
        },
        requiresConfirmation: true,
      });
    }

    if (activeStyle && intents.includes('render_10s_preview')) {
      proposedActions.push({
        id: uid('react'),
        intent: 'render_10s_preview',
        title: `Render 10s 9:16 Demo Preview for "${activeStyle.name}"`,
        description: 'Uses FRAMORA original vertical demo assets to preview the extracted pacing, color grade, and audio rules.',
        endpoint: `/api/reverse-engineering/styles/${activeStyle.id}/preview`,
        method: 'POST',
        payload: { styleProfileId: activeStyle.id },
        requiresConfirmation: false,
      });
    }

    if (activeStyle && intents.includes('refine_style_prompt')) {
      proposedActions.push({
        id: uid('react'),
        intent: 'refine_style_prompt',
        title: `Propose Edit AST Diff for "${activeStyle.name}"`,
        description: `Generates a schema-validated before/after diff for: "${userPrompt.slice(0, 90)}"`,
        endpoint: `/api/reverse-engineering/styles/${activeStyle.id}/proposals`,
        method: 'POST',
        payload: { prompt: userPrompt },
        requiresConfirmation: true,
      });
    }

    const lines: string[] = [];
    lines.push('### Reverse Engineering Mode');
    if (!hasVideoAttachments && !activeStyle && !latestSet) {
      lines.push(
        'Attach **one or more reference videos** using the left **References** control on the prompt bar, confirm your usage rights, and describe what style or template you want extracted.',
      );
    } else if (hasVideoAttachments) {
      lines.push(
        `Received **${ctx.attachments!.length} reference attachment(s)** in Reverse Engineering Mode. Ready to probe containers, detect cuts/transitions, extract palettes & audio rhythm, separate recurring rules from one-off conflicts across clips, and compile a private **Edit AST** + **10s 9:16 original-asset demo preview**.`,
      );
    } else if (activeStyle) {
      lines.push(
        `Active private style profile: **${activeStyle.name}** (\`${activeStyle.status}\`). You can inspect recurring traits vs source conflicts, trigger or inspect the **10s 9:16 demo preview**, propose allowlisted **Prompt-to-Diff** refinements, save a **Personal Video Template**, or optionally submit an immutable verified version for public catalog review.`,
      );
    }

    lines.push('');
    lines.push(
      '> **Honest Measurement Boundary**: Visual metrics (cuts, shot pacing, luma/contrast/palette, vignette, letterbox) and FFmpeg/SciPy audio telemetry are directly measured; OCR font classification, optical-flow camera tracking, Faster-Whisper ASR, and Demucs stem separation remain marked unavailable on this host.',
    );

    const structuredParts = {
      reverseEngineeringMode: true,
      mode: 'reverse_engineering',
      intents,
      activeStyle,
      latestSet,
      proposedActions,
      timestamp: now(),
    };

    return {
      content: lines.join('\n'),
      metadata: {
        composerMode: 'reverse_engineering',
        intents,
        provider: 'framora-re-orchestrator',
      },
      structured_parts: structuredParts,
    };
  }
}

export async function recordReOrchestratorTouchTx(tx: TxClient, userId: string, conversationId: string): Promise<void> {
  await tx.run(
    `UPDATE conversations SET active_composer_mode = 'reverse_engineering', updated_at = ? WHERE id = ? AND user_id = ?`,
    [now(), conversationId, userId],
  );
}
