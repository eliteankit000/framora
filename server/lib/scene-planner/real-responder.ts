/**
 * FRAMORA Real Assistant Responder (Step 6)
 *
 * Implements AssistantResponder interface to produce real scene-by-scene
 * storyboard plans with streaming thinking, tool-call tracking, and TodoCard.
 */

import { uid } from '../../db.ts';
import { AssistantResponder, ResponderContext, ResponderResult } from '../assistant-responder.ts';
import { generateScenePlan } from './plan-generator.ts';
import { DirectionMode, VisualMode } from './types.ts';

export class RealResponder implements AssistantResponder {
  async generateResponse(prompt: string, context: ResponderContext): Promise<ResponderResult> {
    // 1. Check editing mode: Editing mode is Step 12, out of scope for Step 6
    if (context.editingMode) {
      return {
        content:
          'Editing mode is in preview. Timeline editing and video cut adjustments will be available in Step 12.',
        structured_parts: {
          suggestedActions: ['Switch to planning mode', 'Select animation style'],
        },
        metadata: {
          mode: 'editing_preview',
        },
      };
    }

    const trimmedPrompt = (prompt || '').trim();
    const attachments = context.attachments || [];

    // 2. Empty input handling
    if (!trimmedPrompt && attachments.length === 0) {
      return {
        content:
          'What story or video idea would you like to direct? Paste your script or describe your concept to begin.',
        structured_parts: {
          suggestedActions: [
            'Write a 30-second promo',
            'Explain a tech concept',
            'Create a brand story',
          ],
        },
        metadata: {
          mode: 'empty_prompt',
        },
      };
    }

    // 3. Call scene plan generator engine
    let planResult;
    try {
      planResult = await generateScenePlan({
        conversationId: context.conversationId,
        projectId: context.projectId,
        userId: context.userId,
        content: trimmedPrompt,
        attachments,
        directionMode: (context.directionMode as DirectionMode) || 'ask',
        selectedStyleId: context.selectedStyleId,
        visualMode: (context.visualMode as VisualMode) || 'custom',
        aspectRatio: context.aspectRatio || '9:16',
      });
    } catch (err: any) {
      return {
        content: `Scene planning encountered an issue: ${err.message}. You can retry directing this scene plan.`,
        structured_parts: {
          suggestedActions: ['Retry'],
        },
        metadata: {
          mode: 'ai_planner_failed',
          error: err.message,
          status: 'failed',
        },
      };
    }

    if (planResult.isEmpty || !planResult.plan) {
      return {
        content:
          planResult.emptyQuestion ||
          'What story or video idea would you like to direct? Paste your script or describe your concept to begin.',
        structured_parts: {
          suggestedActions: ['Paste script', 'Attach voice-over'],
        },
        metadata: {
          mode: 'empty_prompt',
        },
      };
    }

    const { plan, planId } = planResult;

    // 4. Construct thinking & tool call artifacts
    const thinking = {
      isExpanded: false,
      content: `Analyzed ${plan.analysis.wordCount} words (${plan.analysis.detectedLanguage}). Target pacing: ~${plan.targetDurationSeconds}s. Structured ${plan.scenes.length} scenes conforming strictly to ${plan.styleName} capabilities.`,
    };

    const toolCalls = [
      {
        id: `tc-${uid('tool')}`,
        type: 'file' as const,
        summary: `Analyzing script structure & language (${plan.analysis.detectedLanguage}, ${plan.analysis.timingSource})`,
        status: 'done' as const,
      },
      {
        id: `tc-${uid('tool')}`,
        type: 'search' as const,
        summary: `Verifying style capabilities for ${plan.styleName}`,
        status: 'done' as const,
      },
      {
        id: `tc-${uid('tool')}`,
        type: 'terminal' as const,
        summary: `Generated version ${plan.version} scene plan (${plan.scenes.length} scenes, ~${plan.targetDurationSeconds}s)`,
        status: 'done' as const,
      },
    ];

    // 5. Construct TodoCard representation for UI
    const todoCard = {
      title: `Storyboard (${plan.scenes.length} Scenes • ${plan.targetDurationSeconds}s)`,
      items: plan.scenes.map((s) => ({
        id: `scene-${s.sceneNumber}`,
        text: `Scene ${s.sceneNumber}: ${s.title} (${s.durationSeconds}s)`,
        status: 'pending' as const,
      })),
    };

    // 6. Build creator-friendly markdown content
    const lines: string[] = [];
    lines.push(`Here is your storyboard draft (v${plan.version}) for your video concept:\n`);
    lines.push(`**Visual Concept & Pacing**:`);
    lines.push(`- **Format**: ${plan.aspectRatio} motion storyboard`);
    lines.push(
      `- **Visual Style**: ${plan.styleName}${
        plan.autoStyleReason ? ` *(Auto-selected: ${plan.autoStyleReason})*` : ''
      }`
    );
    lines.push(`- **Visual Mode**: ${plan.visualMode}`);
    if (plan.isDeterministic) {
      lines.push(`- **Draft Notice**: Generated using local preview model — storyboard draft only, not final.`);
    }
    lines.push(
      `- **Target Duration**: ~${plan.targetDurationSeconds}s (estimated: ${plan.analysis.wordCount} words at ~${plan.analysis.wpm} WPM; Step 7 real audio timing will replace)\n`
    );

    lines.push(`### Shot Breakdown:`);
    for (const s of plan.scenes) {
      lines.push(`${s.sceneNumber}. **Scene ${s.sceneNumber}: ${s.title} (${s.durationSeconds}s)**`);
      if (s.narration) {
        lines.push(`   - **Narration**: "${s.narration}"`);
      }
      lines.push(`   - **Visual**: ${s.visualDescription}`);
      const motionDetails = [
        `Motion: ${s.animation}`,
        `Camera: ${s.cameraDirection}`,
        `Transition: ${s.transition}`,
      ];
      if (s.typography) motionDetails.push(`Typography: "${s.typography}"`);
      lines.push(`   - **Dynamics**: ${motionDetails.join(' | ')}`);
      if (s.visualSource === 'user_selected') {
        lines.push(`   - **Visual Source**: Attached asset (${s.visualSourceReason || 'user asset'})`);
      }
      if (s.soundDesignSuggestion) {
        lines.push(`   - **Audio Cue**: ${s.soundDesignSuggestion}`);
      }
    }
    lines.push('');

    // Missing information warnings
    if (plan.missingInformation && plan.missingInformation.length > 0) {
      lines.push(`### Missing Information:`);
      for (const info of plan.missingInformation) {
        lines.push(`- ${info}`);
      }
      lines.push('');
    }

    // Unsupported requests adapted
    if (plan.unsupportedRequests && plan.unsupportedRequests.length > 0) {
      lines.push(`### Style Constraints & Adjustments:`);
      for (const un of plan.unsupportedRequests) {
        lines.push(
          `- **Scene ${un.sceneNumber} (${un.field})**: Requested "${un.requested}" is outside ${plan.styleName} capabilities; adapted to "${un.alternative}" (${un.reason}).`
        );
      }
      lines.push('');
    }

    // Style limits note (layer caps, max scenes, scene duration limits)
    if (plan.styleLimitsNote) {
      lines.push(`### Style Limits:`);
      lines.push(`- ${plan.styleLimitsNote}`);
      lines.push('');
    }

    // Missing assets needed in user_selected mode
    if (plan.missingAssets && plan.missingAssets.length > 0) {
      lines.push(`### Missing Assets Needed:`);
      for (const ma of plan.missingAssets) {
        lines.push(`- ${ma}`);
      }
      lines.push('');
    }

    // Unused attached assets
    if (plan.unusedAssets && plan.unusedAssets.length > 0) {
      lines.push(`### Unused Assets:`);
      lines.push(
        `- The following attached assets were not assigned to scenes: ${plan.unusedAssets.join(
          ', '
        )}`
      );
      lines.push('');
    }

    // Direction mode closing note
    // ask  = "Review each step"    — user reviews each scene before proceeding
    // plan = "Storyboard first"    — full storyboard overview shown before any action
    // auto = "Auto-generate"       — rendering begins automatically when engine is ready
    if (plan.directionMode === 'ask') {
      lines.push(
        `Review each step — adjust any scenes, pacing, or animation style before proceeding.`
      );
    } else if (plan.directionMode === 'plan') {
      lines.push(
        `Storyboard first — review the full storyboard overview above, then approve or revise before rendering begins.`
      );
    } else if (plan.directionMode === 'auto') {
      lines.push(
        `Auto-generate — your plan is locked in and rendering will begin automatically when the render engine is available.`
      );
    }

    const content = lines.join('\n');

    return {
      content,
      structured_parts: {
        scenes: plan.scenes.map((s) => ({
          shotNumber: s.sceneNumber,
          durationSeconds: s.durationSeconds,
          visualPrompt: s.visualDescription,
          kineticText: s.typography,
          cameraMotion: s.cameraDirection,
        })),
        planId,
        version: plan.version,
        analysis: plan.analysis,
        targetDurationSeconds: plan.targetDurationSeconds,
        timingSource: plan.timingSource,
        motionStyle: plan.styleId,
        aspectRatio: plan.aspectRatio,
        todoCard,
        thinking,
        toolCalls,
        missingInformation: plan.missingInformation,
        unsupportedRequests: plan.unsupportedRequests,
      },
      metadata: {
        mode: 'ai_planner',
        planId,
        version: plan.version,
        inputsHash: plan.inputsHash,
        generator: 'FRAMORA Script & Scene Planner v1',
        generatedAt: new Date().toISOString(),
        todoCard,
        thinking,
        toolCalls,
      },
    };
  }
}
