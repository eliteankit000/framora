import { api } from './api';

export const createStudioApi = {
  // Module B: Brand Intelligence
  listBrandProfiles: () => api.get<{ profiles: any[]; suggestedNiches: string[] }>('/api/create/brand-profiles'),
  createBrandProfile: (data: {
    name: string;
    industry?: string;
    niche?: string;
    customNiche?: string;
    identity?: Record<string, unknown>;
    audience?: Record<string, unknown>;
    writingIdentity?: Record<string, unknown>;
    visualIdentity?: Record<string, unknown>;
    contentStrategy?: Record<string, unknown>;
    businessInfo?: Record<string, unknown>;
  }) => api.post<{ profileId: string; revisionId: string; contentHash: string }>('/api/create/brand-profiles', data),
  getBrandProfile: (id: string) =>
    api.get<{ profile: any; revisions: any[]; sources: any[] }>(`/api/create/brand-profiles/${encodeURIComponent(id)}`),
  addBrandRevision: (id: string, data: Record<string, unknown>) =>
    api.post<{ revisionId: string; revisionNumber: number; contentHash: string }>(`/api/create/brand-profiles/${encodeURIComponent(id)}/revisions`, data),
  approveBrandProfile: (id: string, revisionId: string, contentHash: string) =>
    api.post<{ approvedRevisionId: string; contentHash: string }>(`/api/create/brand-profiles/${encodeURIComponent(id)}/approve`, { revisionId, contentHash }),
  addBrandSource: (id: string, data: {
    category: string;
    title: string;
    projectId?: string | null;
    assetId?: string;
    sourceUrl?: string;
  }) => api.post<{ sourceId: string; extractionStatus: string; extractedTextPreview: string }>(`/api/create/brand-profiles/${encodeURIComponent(id)}/sources`, data),
  analyzeBrandSources: (id: string) =>
    api.post<{ brandProfileId: string; revisionId: string; evidenceCount: number }>(`/api/create/brand-profiles/${encodeURIComponent(id)}/analyze`, {}),

  // Module C & D: Campaigns & Evidence-Backed Research
  listCampaigns: (projectId?: string) =>
    api.get<{ campaigns: any[] }>(`/api/create/campaigns${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`),
  createCampaign: (data: Record<string, unknown>) => api.post<{ campaignId: string }>('/api/create/campaigns', data),
  runResearch: (data: {
    projectId?: string | null;
    campaignId?: string | null;
    query: string;
    niche?: string;
    country?: string;
    language?: string;
    platform?: string;
    requestedCount?: number;
  }) => api.post<any>('/api/create/research/run', data),
  listResearch: () => api.get<{ runs: any[]; ideas: any[] }>('/api/create/research/runs'),
  updateIdea: (id: string, data: { status?: string; calendarDate?: string | null; alternativeAnglePrompt?: string }) =>
    api.patch<{ idea: any }>(`/api/create/ideas/${encodeURIComponent(id)}`, data),
  findSimilarIdeas: (id: string) => api.get<{ similarIdeas: any[] }>(`/api/create/ideas/${encodeURIComponent(id)}/similar`),

  // Module E & F: Writing Styles & Structured Script Studio
  listWritingStyles: () =>
    api.get<{ catalog: any[]; durationPresets: any[]; profiles: any[] }>('/api/create/writing-styles'),
  createWritingStyle: (data: Record<string, unknown>) =>
    api.post<{ styleId: string; analysis: any }>('/api/create/writing-styles', data),
  calibrateLength: (data: Record<string, unknown>) =>
    api.post<any>('/api/create/writing-styles/calibrate', data),
  listScripts: (projectId: string) =>
    api.get<{ scripts: any[]; revisions: any[]; approvals: any[] }>(`/api/create/scripts?projectId=${encodeURIComponent(projectId)}`),
  generateScript: (data: Record<string, unknown>) => api.post<any>('/api/create/scripts/generate', data),
  addScriptRevision: (scriptId: string, data: Record<string, unknown>) =>
    api.post<any>(`/api/create/scripts/${encodeURIComponent(scriptId)}/revisions`, data),
  composerEditScript: (scriptId: string, data: { instruction: string; selectedSegmentIds?: string[]; apply?: boolean }) =>
    api.post<any>(`/api/create/scripts/${encodeURIComponent(scriptId)}/composer-edit`, data),
  approveScript: (scriptId: string, data: { revisionId: string; contentHash: string; note?: string }) =>
    api.post<any>(`/api/create/scripts/${encodeURIComponent(scriptId)}/approve`, data),

  // Module G: ElevenLabs Voiceover Studio
  getVoiceModels: () => api.get<{ models: any[] }>('/api/create/voiceover/models'),
  listVoices: (filters?: { language?: string; accent?: string }) => {
    const sp = new URLSearchParams();
    if (filters?.language) sp.set('language', filters.language);
    if (filters?.accent) sp.set('accent', filters.accent);
    const qs = sp.toString();
    return api.get<{ configured: boolean; voices: any[]; message?: string }>(`/api/create/voiceover/voices${qs ? `?${qs}` : ''}`);
  },
  listVoiceoverSessions: (projectId: string) =>
    api.get<{ sessions: any[] }>(`/api/create/voiceover/sessions?projectId=${encodeURIComponent(projectId)}`),
  createVoiceoverSession: (data: Record<string, unknown>) =>
    api.post<any>('/api/create/voiceover/sessions', data),
  synthesizeVoiceoverSegment: (sessionId: string, segmentId: string, data: Record<string, unknown>) =>
    api.post<any>(`/api/create/voiceover/sessions/${encodeURIComponent(sessionId)}/segments/${encodeURIComponent(segmentId)}/synthesize`, data),
  realignVoiceover: (sessionId: string) =>
    api.post<any>(`/api/create/voiceover/sessions/${encodeURIComponent(sessionId)}/realign`, {}),
  approveVoiceover: (sessionId: string, contentHash: string) =>
    api.post<any>(`/api/create/voiceover/sessions/${encodeURIComponent(sessionId)}/approve`, { contentHash }),

  // Module H & I: Visual Styles, Assets & Characters
  listVisualStyles: () => api.get<{ profiles: any[] }>('/api/create/visual-styles'),
  createVisualStyle: (data: Record<string, unknown>) => api.post<any>('/api/create/visual-styles', data),
  approveVisualStyle: (id: string) => api.post<any>(`/api/create/visual-styles/${encodeURIComponent(id)}/approve`, {}),
  listAssets: (projectId?: string, category?: string, q?: string) => {
    const sp = new URLSearchParams();
    if (projectId) sp.set('projectId', projectId);
    if (category) sp.set('category', category);
    if (q) sp.set('q', q);
    const qs = sp.toString();
    return api.get<{ assets: any[] }>(`/api/create/assets${qs ? `?${qs}` : ''}`);
  },
  updateAssetMetadata: (assetId: string, data: Record<string, unknown>) =>
    api.patch<any>(`/api/create/assets/${encodeURIComponent(assetId)}/metadata`, data),
  listCharacters: () => api.get<{ characters: any[] }>('/api/create/characters'),
  upsertCharacter: (data: Record<string, unknown>) => api.post<any>('/api/create/characters', data),

  // Module K & L: Storyboard & Production Graph
  listStoryboards: (projectId: string) =>
    api.get<{ storyboards: any[]; revisions: any[] }>(`/api/create/storyboards?projectId=${encodeURIComponent(projectId)}`),
  generateStoryboard: (data: Record<string, unknown>) => api.post<any>('/api/create/storyboards/generate', data),
  updateStoryboard: (id: string, data: Record<string, unknown>) =>
    api.post<any>(`/api/create/storyboards/${encodeURIComponent(id)}/revisions`, data),
  composerPatchStoryboard: (id: string, data: { instruction: string; sceneIndex?: number; apply?: boolean }) =>
    api.post<any>(`/api/create/storyboards/${encodeURIComponent(id)}/composer-patch`, data),
  approveStoryboard: (id: string, note?: string) =>
    api.post<any>(`/api/create/storyboards/${encodeURIComponent(id)}/approve`, { note }),
  compileGraph: (data: Record<string, unknown>) => api.post<any>('/api/create/graphs/compile', data),

  // Module M, N, O, Q: Preflight, Monitor, Timeline & Platform Exports
  runPreflight: (data: { projectId: string; planRevisionId: string; planHash: string }) =>
    api.post<any>('/api/create/render/preflight', data),
  getRenderMonitor: (projectId: string) =>
    api.get<any>(`/api/create/render/monitor?projectId=${encodeURIComponent(projectId)}`),
  listTimelines: (projectId: string) =>
    api.get<{ timelines: any[]; revisions: any[] }>(`/api/create/timelines?projectId=${encodeURIComponent(projectId)}`),
  initializeTimeline: (data: { projectId: string; storyboardRevisionId?: string | null }) =>
    api.post<any>('/api/create/timelines/initialize', data),
  mutateTimeline: (id: string, data: Record<string, unknown>) =>
    api.post<any>(`/api/create/timelines/${encodeURIComponent(id)}/revisions`, data),
  composerPatchTimeline: (id: string, data: { instruction: string; selectedClipIds?: string[]; apply?: boolean }) =>
    api.post<any>(`/api/create/timelines/${encodeURIComponent(id)}/composer-patch`, data),
  listPlatformSpecs: () => api.get<{ platforms: any[] }>('/api/create/exports/platforms'),
  listExports: (projectId: string) =>
    api.get<{ exports: any[] }>(`/api/create/exports?projectId=${encodeURIComponent(projectId)}`),
  createExport: (data: Record<string, unknown>) => api.post<any>('/api/create/exports', data),
};
