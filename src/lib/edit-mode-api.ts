import { api } from './api';

export interface EditModeCapabilities {
  authorized: boolean;
  internalOnly: boolean;
  publicEnabled: boolean;
  killSwitchActive: boolean;
  reason: string;
  userRole: string;
  entitlementSource: string;
  providers: {
    openaiConfigured: boolean;
    transcriptionConfigured: boolean;
    elevenlabsConfigured: boolean;
    cloudRenderConfigured: boolean;
    ffmpegAvailable: boolean;
  };
}

export const editModeApi = {
  getCapabilities: () => api.get<EditModeCapabilities>('/api/edit/capabilities'),
  getContext: (projectId?: string | null) =>
    api.get<{ context: any }>(`/api/edit/context${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`),
  getSession: (conversationId: string) =>
    api.get<{ conversation: any; session: any; context: any }>(`/api/edit/sessions/${encodeURIComponent(conversationId)}`),
  switchMode: (conversationId: string, mode: 'create' | 'edit' | 'reverse_engineering') =>
    api.patch<{ mode: 'create' | 'edit' | 'reverse_engineering'; conversationId: string; projectId: string; context: any }>(
      `/api/composer/sessions/${encodeURIComponent(conversationId)}/mode`,
      { mode },
    ),
  orchestrate: (data: {
    prompt: string;
    conversationId?: string | null;
    projectId?: string | null;
    selectionContext?: Record<string, unknown>;
    aspectRatio?: '9:16' | '16:9' | '1:1';
  }) => api.post<any>('/api/edit/orchestrate', data),
  cancelRun: (runId: string) => api.post<{ ok: boolean; runId: string }>('/api/edit/orchestrator/cancel', { runId }),
  getAgents: () => api.get<{ registry: any[]; executions: any[] }>('/api/edit/agents'),
  listAdminUsers: () => api.get<{ users: any[]; settings: Record<string, string> }>('/api/edit/admin/users'),
  setUserEntitlement: (userId: string, enabled: boolean, note = '') =>
    api.post<{ ok: boolean }>('/api/edit/admin/entitlements', { userId, enabled, note }),
  updateReleaseGate: (data: { killSwitch?: boolean; publicEnabled?: boolean; confirmReleaseApproval?: boolean }) =>
    api.patch<{ ok: boolean }>('/api/edit/admin/release-gate', data),
};

export const editStudioApi = {
  // Media intake & footage intelligence
  listMedia: (projectId: string) =>
    api.get<{ media: any[]; segments: any[]; transcripts: any[] }>(`/api/edit/projects/${encodeURIComponent(projectId)}/media`),
  registerMedia: (projectId: string, data: { assetId: string; mediaRole?: string; sourceOrigin?: string; sourceProjectId?: string; rightsConfirmed?: boolean; notes?: string }) =>
    api.post<{ media: any }>(`/api/edit/projects/${encodeURIComponent(projectId)}/media`, data),
  analyzeMedia: (projectId: string, assetIds?: string[]) =>
    api.post<any>(`/api/edit/projects/${encodeURIComponent(projectId)}/media/analyze`, { assetIds }),
  attachTranscript: (projectId: string, data: { assetId: string; fullText: string; segments?: any[]; language?: string }) =>
    api.post<any>(`/api/edit/projects/${encodeURIComponent(projectId)}/transcripts`, data),
  searchMedia: (projectId: string, query: string) =>
    api.get<{ matches: any[] }>(`/api/edit/projects/${encodeURIComponent(projectId)}/media/search?q=${encodeURIComponent(query)}`),

  // Reference styles & library
  listStyles: (projectId?: string) =>
    api.get<{ styles: any[] }>(`/api/edit/styles${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`),
  analyzeStyle: (data: Record<string, unknown>) =>
    api.post<any>('/api/edit/styles/analyze', data),
  getStyle: (id: string) =>
    api.get<{ style: any; revisions: any[] }>(`/api/edit/styles/${encodeURIComponent(id)}`),
  addStyleRevision: (id: string, data: Record<string, unknown>) =>
    api.post<any>(`/api/edit/styles/${encodeURIComponent(id)}/revisions`, data),
  cloneStyle: (id: string, name?: string) =>
    api.post<any>(`/api/edit/styles/${encodeURIComponent(id)}/clone`, { name }),
  archiveStyle: (id: string, archived: boolean) =>
    api.patch<any>(`/api/edit/styles/${encodeURIComponent(id)}`, { isArchived: archived }),

  // Edit Brief & Storyboard & Approval
  listBriefs: (projectId: string) =>
    api.get<{ briefs: any[] }>(`/api/edit/projects/${encodeURIComponent(projectId)}/briefs`),
  createBrief: (projectId: string, data: Record<string, unknown>) =>
    api.post<any>(`/api/edit/projects/${encodeURIComponent(projectId)}/briefs`, data),
  getStoryboard: (projectId: string) =>
    api.get<{ storyboard: any; revisions: any[]; latestManifest: any; latestApproval: any }>(`/api/edit/projects/${encodeURIComponent(projectId)}/storyboard`),
  generateStoryboard: (projectId: string, data: Record<string, unknown>) =>
    api.post<any>(`/api/edit/projects/${encodeURIComponent(projectId)}/storyboard/generate`, data),
  updateStoryboard: (projectId: string, data: Record<string, unknown>) =>
    api.post<any>(`/api/edit/projects/${encodeURIComponent(projectId)}/storyboard/revisions`, data),
  compileAndApprove: (projectId: string, data: { storyboardRevisionId: string; storyboardHash: string; note?: string }) =>
    api.post<any>(`/api/edit/projects/${encodeURIComponent(projectId)}/approve`, data),

  // Execution, QA & Verified Preview
  executeEditJob: (projectId: string, data: { manifestId: string; approvalId: string; jobKind?: string }) =>
    api.post<any>(`/api/edit/projects/${encodeURIComponent(projectId)}/jobs/execute`, data),
  listJobs: (projectId: string) =>
    api.get<{ jobs: any[] }>(`/api/edit/projects/${encodeURIComponent(projectId)}/jobs`),

  // Selection Timeline & Conversational Proposals & Exports
  getTimeline: (projectId: string) =>
    api.get<{ timeline: any; revisions: any[]; proposals: any[] }>(`/api/edit/projects/${encodeURIComponent(projectId)}/timeline`),
  createProposal: (timelineId: string, data: { instruction: string; selection: Record<string, unknown> }) =>
    api.post<any>(`/api/edit/timelines/${encodeURIComponent(timelineId)}/proposals`, data),
  applyProposal: (proposalId: string, executeSelective?: boolean) =>
    api.post<any>(`/api/edit/proposals/${encodeURIComponent(proposalId)}/apply`, { executeSelective }),
  undoTimeline: (timelineId: string) =>
    api.post<any>(`/api/edit/timelines/${encodeURIComponent(timelineId)}/undo`, {}),
  redoTimeline: (timelineId: string) =>
    api.post<any>(`/api/edit/timelines/${encodeURIComponent(timelineId)}/redo`, {}),
  repurposeShorts: (projectId: string, data: { count?: number; aspectRatio?: string; clipDurationSec?: number }) =>
    api.post<any>(`/api/edit/projects/${encodeURIComponent(projectId)}/repurpose-shorts`, data),
  listExports: (projectId: string) =>
    api.get<{ exports: any[]; platforms: any[] }>(`/api/edit/projects/${encodeURIComponent(projectId)}/exports`),
  createExport: (projectId: string, data: Record<string, unknown>) =>
    api.post<any>(`/api/edit/projects/${encodeURIComponent(projectId)}/exports`, data),
};
