/**
 * FRAMORA Scene Planning & Script Analysis Types (Step 6)
 */

import { z } from 'zod';
import { StyleCapabilities, UnsupportedRequest } from '../style-capabilities.ts';

export type LanguageCode = 'en' | 'hi' | 'hinglish';
export type VisualMode = 'custom' | 'user_selected' | 'hybrid';
export type DirectionMode = 'ask' | 'auto' | 'plan';

export interface ScriptAnalysisResult {
  languages: LanguageCode[];
  detectedLanguage: LanguageCode;
  summary: string;
  hook: string;
  sections: string[];
  conclusion: string;
  tone: string;
  audience?: string;
  callToAction?: string;
  wordCount: number;
  wpm: number;
  estimatedNarrationDuration: number;
  totalDurationSeconds: number;
  timingSource: 'voiceover' | 'estimated';
  timingNote: string;
  timingBreakdown?: {
    wpm: number;
    wordCount: number;
    pureWpmSeconds: number;
    minSceneFloorSeconds: number;
    pausePaddingSeconds: number;
    pausePaddingTotal?: number;
    floorDriftSeconds?: number;
    totalEstimatedSeconds: number;
    status: 'estimated';
    replacementNote: string;
  };
  segments: Array<{
    sceneNumber: number;
    narration: string;
    wordCount: number;
    estimatedSeconds: number;
  }>;
  missingInformation: string[];
  injectionFlagged: boolean;
}

export interface RawPlannedScene {
  sceneNumber: number;
  title: string;
  narration: string;
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
  visualDescription: string;
  charactersOrObjects: string[];
  background: string;
  animation: string;
  cameraDirection: string;
  typography: string;
  transition: string;
  soundDesignSuggestion: string;
  requiredAssetReferences: string[];
  visualSource: 'user_selected' | 'custom';
  visualSourceReason?: string;
}

export interface ScenePlanPayload {
  version: number;
  status: 'draft' | 'approved' | 'superseded' | 'failed';
  styleId: string;
  styleName: string;
  styleSource: 'preset' | 'published' | 'auto_selected';
  autoStyleReason?: string;
  visualMode: VisualMode;
  aspectRatio: string;
  directionMode: DirectionMode;
  targetDurationSeconds: number;
  timingSource: 'voiceover' | 'estimated';
  voiceoverAssetId?: string;
  inputsHash: string;
  idempotencyKey?: string;
  plannerPromptVersion: string;
  analysis: ScriptAnalysisResult;
  scenes: RawPlannedScene[];
  missingInformation: string[];
  unsupportedRequests: UnsupportedRequest[];
  unusedAssets: string[];
  missingAssets: string[];
  providerId?: string;
  modelId?: string;
  isDeterministic?: boolean;
  styleLimitsNote?: string;
  ratioNote?: string;
}

// Zod schema for validated AI JSON output
export const AiSceneSchema = z.object({
  sceneNumber: z.number().int().positive(),
  title: z.string().min(1).max(120),
  narration: z.string().default(''),
  durationSeconds: z.number().positive().min(1.0).max(30.0),
  visualDescription: z.string().min(1),
  charactersOrObjects: z.array(z.string()).default([]),
  background: z.string().default(''),
  animation: z.string().default('text-reveal'),
  cameraDirection: z.string().default('static'),
  typography: z.string().default(''),
  transition: z.string().default('cut'),
  soundDesignSuggestion: z.string().default(''),
  requiredAssetReferences: z.array(z.string()).default([]),
  visualSource: z.enum(['user_selected', 'custom']).default('custom'),
  visualSourceReason: z.string().optional(),
});

export const AiPlanOutputSchema = z.object({
  summary: z.string().min(1),
  hook: z.string().default(''),
  tone: z.string().default('Dynamic and engaging'),
  audience: z.string().optional(),
  callToAction: z.string().optional(),
  scenes: z.array(AiSceneSchema).min(1).max(20),
  missingInformation: z.array(z.string()).default([]),
});

export type ValidatedAiPlanOutput = z.infer<typeof AiPlanOutputSchema>;
