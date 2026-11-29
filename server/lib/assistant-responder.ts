import { RealResponder } from './scene-planner/real-responder.ts';
import { UnsupportedRequest } from './style-capabilities.ts';

export interface ResponderContext {
  userId: string;
  projectId: string;
  conversationId: string;
  aspectRatio?: string;
  selectedStyleId?: string | null;
  visualMode?: string;
  directionMode?: string;
  editingMode?: boolean;
  attachments?: string[];
  attachmentRoles?: Record<string, string>;
  selectionContext?: Record<string, unknown>;
}

export interface ResponderResult {
  content: string;
  structured_parts?: {
    scenes?: Array<{
      shotNumber: number;
      durationSeconds: number;
      visualPrompt: string;
      kineticText?: string;
      cameraMotion?: string;
    }>;
    suggestedActions?: string[];
    motionStyle?: string;
    aspectRatio?: string;
    planId?: string;
    version?: number;
    targetDurationSeconds?: number;
    timingSource?: string;
    todoCard?: {
      title: string;
      items: Array<{
        id: string;
        text: string;
        status: 'pending' | 'in_progress' | 'completed';
      }>;
    };
    thinking?: {
      content: string;
      isExpanded: boolean;
      isShimmering?: boolean;
    };
    toolCalls?: Array<{
      id: string;
      type: 'terminal' | 'file' | 'search' | 'edit';
      summary: string;
      status: 'running' | 'done' | 'error';
    }>;
    missingInformation?: string[];
    unsupportedRequests?: UnsupportedRequest[];
    analysis?: any;
    executedResults?: Record<string, any>;
    proposedActions?: any[];
  };
  metadata?: Record<string, unknown>;
}

export interface AssistantResponder {
  generateResponse(prompt: string, context: ResponderContext): Promise<ResponderResult>;
}

export class MockResponder implements AssistantResponder {
  async generateResponse(prompt: string, context: ResponderContext): Promise<ResponderResult> {
    const ratio = context.aspectRatio || '9:16';
    const style = context.selectedStyleId || 'dynamic-kinetic';
    
    // Generate creator-focused motion director response
    const content = `Here is your storyboard draft for "${prompt.slice(0, 60)}${prompt.length > 60 ? '...' : ''}":

**Visual Concept & Pacing**:
- **Format**: ${ratio} social motion reel
- **Visual Style**: ${style}
- **Rhythm**: High-tempo motion cut with snappy kinetic typography.

### Shot Breakdown:
1. **Shot 1 (0:00 - 0:02)**: High-contrast hook with bold centered typography. Zoom punch transition.
2. **Shot 2 (0:02 - 0:05)**: Fluid 3D particle reveal showing key motion assets. Pan left into scene focus.
3. **Shot 3 (0:05 - 0:08)**: Split kinetic layout highlighting key benefits with snappy slide-ins.
4. **Shot 4 (0:08 - 0:10)**: Dynamic call-to-action with pulse glow animation and brand badge.

Would you like to adjust the visual pacing, switch the color palette, or render an animation preview?`;

    return {
      content,
      structured_parts: {
        scenes: [
          {
            shotNumber: 1,
            durationSeconds: 2,
            visualPrompt: 'High-contrast opener with bold kinetic typography punch',
            kineticText: 'STOP SCROLLING',
            cameraMotion: 'Zoom punch-in',
          },
          {
            shotNumber: 2,
            durationSeconds: 3,
            visualPrompt: 'Dynamic motion graphic sequence displaying primary visual assets',
            kineticText: 'NEXT GEN VISUALS',
            cameraMotion: 'Smooth pan left',
          },
          {
            shotNumber: 3,
            durationSeconds: 3,
            visualPrompt: 'Clean split-screen graphic with animated icon highlights',
            kineticText: 'FAST & INTUITIVE',
            cameraMotion: 'Slide right',
          },
          {
            shotNumber: 4,
            durationSeconds: 2,
            visualPrompt: 'Outro card with glowing pulse CTA button and logo badge',
            kineticText: 'CREATE TODAY',
            cameraMotion: 'Subtle push',
          },
        ],
        suggestedActions: [
          'Adjust scene pacing',
          'Change font style',
          'Export animation preview',
        ],
        motionStyle: style,
        aspectRatio: ratio,
      },
      metadata: {
        mode: 'mock',
        generator: 'FRAMORA Motion Engine v2',
        generatedAt: new Date().toISOString(),
      },
    };
  }
}

export class StubResponder implements AssistantResponder {
  async generateResponse(prompt: string, _context: ResponderContext): Promise<ResponderResult> {
    return {
      content: `Got it. Video planning engine is standing by for: "${prompt.slice(0, 50)}".`,
      structured_parts: {
        suggestedActions: ['Configure visual style', 'Upload reference asset'],
      },
      metadata: {
        mode: 'stub',
      },
    };
  }
}

let activeResponder: AssistantResponder = new RealResponder();

export function setAssistantResponder(responder: AssistantResponder) {
  activeResponder = responder;
}

export function getAssistantResponder(): AssistantResponder {
  return activeResponder;
}

export { RealResponder };
