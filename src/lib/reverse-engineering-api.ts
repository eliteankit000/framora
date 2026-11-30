import { api } from './api';

export interface ReAnalyzerCapability {
  id: string;
  group: string;
  label: string;
  state: 'measured' | 'inferred' | 'unavailable' | 'blocked';
  engine: string;
  reason: string;
}

export interface ReverseEngineeringCapabilities {
  authorized: boolean;
  internalOnly: boolean;
  publicEnabled: boolean;
  killSwitchActive: boolean;
  reason: string;
  userRole: string;
  entitlementSource: string;
  environment: {
    ffmpegAvailable: boolean;
    pythonAvailable: boolean;
    dockerAvailable: boolean;
    cloudRenderConfigured: boolean;
    openaiConfigured: boolean;
    anthropicConfigured: boolean;
  };
  analyzers: ReAnalyzerCapability[];
  demoPack: {
    packId: string;
    title: string;
    attribution: string;
    aspectRatio: '9:16';
    durationSec: 10;
  };
}

export const reverseEngineeringApi = {
  getCapabilities: () =>
    api.get<ReverseEngineeringCapabilities>('/api/reverse-engineering/capabilities'),
  switchMode: (conversationId: string, mode: 'create' | 'edit' | 'reverse_engineering') =>
    api.patch<{ mode: 'create' | 'edit' | 'reverse_engineering'; conversationId: string; projectId: string; context: any }>(
      `/api/composer/sessions/${encodeURIComponent(conversationId)}/mode`,
      { mode },
    ),

  // Multi-video reference sets & jobs
  listSets: (projectId?: string | null) =>
    api.get<{ sets: any[] }>(`/api/reverse-engineering/sets${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`),
  createSet: (data: {
    title?: string;
    notes?: string;
    projectId?: string | null;
    conversationId?: string | null;
    modeGoal?: 'extract_style' | 'build_template' | 'style_and_template';
    targetAspectRatio?: '9:16' | '16:9' | '1:1' | '4:5';
    sources: Array<{
      assetId: string;
      role?: 'overall' | 'pacing' | 'color' | 'typography' | 'transitions' | 'audio' | 'camera';
      rightsConfirmed: boolean;
    }>;
    autoStart?: boolean;
    idempotencyKey?: string;
    styleName?: string;
  }) => api.post<any>('/api/reverse-engineering/sets', data),
  getSet: (setId: string) => api.get<any>(`/api/reverse-engineering/sets/${encodeURIComponent(setId)}`),
  getJob: (jobId: string) => api.get<{ job: any }>(`/api/reverse-engineering/jobs/${encodeURIComponent(jobId)}`),
  cancelJob: (jobId: string) =>
    api.post<{ job: any }>(`/api/reverse-engineering/jobs/${encodeURIComponent(jobId)}/cancel`, {}),
  triggerWorkerStep: () =>
    api.post<{ processed: boolean; jobId?: string; status?: string }>('/api/reverse-engineering/worker/step', {}),

  // My Styles & 10s 9:16 Preview & Prompt-to-Diff
  listStyles: () => api.get<{ styles: any[] }>('/api/reverse-engineering/styles'),
  getStyle: (styleId: string) => api.get<any>(`/api/reverse-engineering/styles/${encodeURIComponent(styleId)}`),
  renderPreview: (styleId: string) =>
    api.post<{ preview: any }>(`/api/reverse-engineering/styles/${encodeURIComponent(styleId)}/preview`, {}),
  proposeDiff: (styleId: string, data: { prompt: string; expectedBaseHash?: string }) =>
    api.post<any>(`/api/reverse-engineering/styles/${encodeURIComponent(styleId)}/proposals`, data),
  decideProposal: (
    styleId: string,
    proposalId: string,
    data: { decision: 'approve' | 'reject'; expectedBaseHash?: string },
  ) =>
    api.post<any>(
      `/api/reverse-engineering/styles/${encodeURIComponent(styleId)}/proposals/${encodeURIComponent(proposalId)}/decide`,
      data,
    ),
  rollbackRevision: (styleId: string, data: { targetRevisionId: string; expectedBaseHash?: string }) =>
    api.post<{ revision: any }>(`/api/reverse-engineering/styles/${encodeURIComponent(styleId)}/rollback`, data),
  applyStyle: (styleId: string, data: { projectId: string; targetMode: 'create' | 'edit' }) =>
    api.post<any>(`/api/reverse-engineering/styles/${encodeURIComponent(styleId)}/apply`, data),
  submitStyleForReview: (
    styleId: string,
    data: { title?: string; description?: string; category?: string; rightsAttested: boolean; submissionNotes?: string },
  ) => api.post<{ submission: any }>(`/api/reverse-engineering/styles/${encodeURIComponent(styleId)}/submit`, data),

  // Personal Video Templates (separate library)
  listTemplates: () => api.get<{ templates: any[] }>('/api/reverse-engineering/templates'),
  createTemplate: (data: {
    name: string;
    description?: string;
    projectId?: string | null;
    sourceStyleProfileId?: string | null;
    defaultAspectRatio?: '9:16' | '16:9' | '1:1' | '4:5';
    targetDurationSec?: number;
  }) => api.post<any>('/api/reverse-engineering/templates', data),

  // Curated catalog & Admin moderation
  getCuratedCatalog: () => api.get<{ styles: any[] }>('/api/reverse-engineering/catalog'),
  listAdminSubmissions: () => api.get<{ submissions: any[] }>('/api/reverse-engineering/admin/submissions'),
  reviewSubmission: (
    submissionId: string,
    data: { decision: 'approve_publish' | 'request_changes' | 'reject'; reviewNotes?: string },
  ) =>
    api.post<any>(`/api/reverse-engineering/admin/submissions/${encodeURIComponent(submissionId)}/review`, data),
};
