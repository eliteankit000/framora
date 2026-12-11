export type ApiError = { message: string; status: number; payload?: any };

export function parseJsonSafe<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

async function request<T>(method: string, url: string, body?: unknown, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(url, { method, headers, body: payload, credentials: 'same-origin', ...init });
  if (res.status === 204) return undefined as T;
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : await res.text();
  if (!res.ok) {
    const message = (data && typeof data === 'object' && 'error' in (data as any) ? (data as any).error : null) ?? `Request failed (${res.status})`;
    const err: ApiError = { message, status: res.status, payload: data };
    throw err;
  }
  return data as T;
}

export const api = {
  get: <T>(url: string) => request<T>('GET', url),
  post: <T>(url: string, body?: unknown, init?: RequestInit) => request<T>('POST', url, body, init),
  patch: <T>(url: string, body?: unknown) => request<T>('PATCH', url, body),
  del: <T>(url: string) => request<T>('DELETE', url),
  upload: <T>(url: string, form: FormData, onProgress?: (percent: number) => void) => {
    if (!onProgress) return request<T>('POST', url, form);
    return new Promise<T>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      xhr.withCredentials = true;
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) {
          onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
        }
      };
      xhr.onload = () => {
        onProgress(100);
        let data: any = null;
        try {
          data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
        } catch {
          data = xhr.responseText;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data as T);
        } else {
          const message = (data && typeof data === 'object' && 'error' in data ? data.error : null) ?? `Request failed (${xhr.status})`;
          reject({ message, status: xhr.status, payload: data } satisfies ApiError);
        }
      };
      xhr.onerror = () => reject({ message: 'Network error during upload', status: 0 } satisfies ApiError);
      xhr.send(form);
    });
  },
};

export type User = {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  avatarColor: string;
  plan: string;
  mfaEnabled: boolean;
  emailVerified: boolean;
  authProvider?: 'local' | 'supabase';
  createdAt: string;
};

export const LANGUAGES = [
  { id: 'en', label: 'English' },
  { id: 'hinglish', label: 'Hinglish (Roman)' },
  { id: 'hi', label: 'हिंदी (Devanagari)' },
] as const;

export const LABEL_STYLES: Record<string, string> = {
  CORE_PATTERN: 'bg-successsoft text-success-ink border-success/20',
  HIGH_PERFORMER_ASSOCIATION: 'bg-infosoft text-info border-info/20',
  CONTEXT_DEPENDENT: 'bg-warnsoft text-warn-ink border-warn/20',
  RARE_TECHNIQUE: 'bg-accentsoft text-accent border-accent/20',
  UNVERIFIED_HYPOTHESIS: 'bg-hover text-muted border-line',
};

export const JOB_STATE_LABEL: Record<string, string> = {
  draft: 'Draft',
  validating: 'Validating',
  queued: 'Queued',
  preparing: 'Preparing',
  aligning: 'Aligning audio',
  planning: 'Planning',
  storyboarding: 'Storyboarding',
  awaiting_review: 'Awaiting review',
  rendering: 'Rendering',
  mixing: 'Mixing audio',
  mastering: 'Mastering',
  quality_checking: 'Quality checking',
  uploading: 'Uploading',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

/* ------------------------------- Workspace Types ------------------------------- */

export type AspectRatio = '9:16' | '16:9' | '1:1' | '4:5';
export type TimeGroup = 'today' | 'yesterday' | 'previous_7_days' | 'older';
export type DirectionMode = 'ask' | 'auto' | 'plan';

export interface ProjectItem {
  id: string;
  name: string;
  title: string;
  description?: string;
  aspect_ratio: AspectRatio;
  status: string;
  is_archived: number;
  timeGroup: TimeGroup;
  script_count: number;
  asset_count: number;
  job_count: number;
  conversation_count: number;
  created_at: string;
  updated_at: string;
  defaultConversationId?: string;
}

export interface ConversationItem {
  id: string;
  project_id: string;
  user_id: string;
  title: string;
  selected_style_id: string | null;
  visual_mode: string;
  editing_mode: number;
  aspect_ratio: AspectRatio;
  direction_mode: DirectionMode;
  last_right_panel_tab: string;
  right_panel_open: number;
  message_count?: number;
  created_at: string;
  updated_at: string;
}

export interface RecentConversationItem {
  id: string;
  project_id: string;
  title: string;
  updated_at: string;
  aspect_ratio: AspectRatio;
  project_title: string;
}

export interface StructuredParts {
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
  missingInformation?: string[];
  unsupportedRequests?: Array<{ feature?: string; name?: string; reason: string }>;
  analysis?: Record<string, any>;
}

export interface MessageItem {
  id: string;
  conversation_id: string;
  user_id?: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: Record<string, any>;
  structured_parts?: StructuredParts | null;
  feedback?: 'up' | 'down' | null;
  status?: string;
  created_at: string;
}

export interface SearchResult {
  query: string;
  projects: Array<{
    id: string;
    type: 'project';
    title: string;
    snippet: string;
    updatedAt: string;
    timeGroup: TimeGroup;
  }>;
  conversations: Array<{
    id: string;
    projectId: string;
    type: 'conversation';
    title: string;
    projectTitle: string;
    updatedAt: string;
    timeGroup: TimeGroup;
  }>;
  messages: Array<{
    id: string;
    conversationId: string;
    projectId: string;
    type: 'message';
    role: string;
    title: string;
    projectTitle: string;
    snippet: string;
    createdAt: string;
  }>;
  total: number;
}

/* ------------------------------- Workspace API ------------------------------- */

export const workspaceApi = {
  // Projects
  listProjects: (params?: { cursor?: string; limit?: number; filter?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.cursor) sp.set('cursor', params.cursor);
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.filter) sp.set('filter', params.filter);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return api.get<{ projects: ProjectItem[]; nextCursor: string | null; totalCount: number }>(`/api/projects${qs ? `?${qs}` : ''}`);
  },
  getProject: (projectId: string) => api.get<{ project: ProjectItem; conversations: ConversationItem[] }>(`/api/projects/${projectId}`),
  createProject: (data: { title?: string; name?: string; description?: string; aspectRatio?: AspectRatio }) =>
    api.post<{ project: ProjectItem }>(`/api/projects`, data),
  updateProject: (projectId: string, data: Partial<{ title: string; name: string; description: string; aspectRatio: AspectRatio; isArchived: boolean }>) =>
    api.patch<{ project: ProjectItem }>(`/api/projects/${projectId}`, data),
  archiveProject: (projectId: string, archived?: boolean) =>
    api.patch<{ project: ProjectItem }>(`/api/projects/${projectId}/archive`, { archived }),
  deleteProject: (projectId: string, permanent?: boolean) =>
    api.del<{ ok: boolean }>(`/api/projects/${projectId}${permanent ? '?permanent=true' : ''}`),

  // Conversations
  listConversations: (projectId: string) =>
    api.get<{ conversations: ConversationItem[] }>(`/api/projects/${projectId}/conversations`),
  listRecentConversations: (limit?: number) =>
    api.get<{ conversations: RecentConversationItem[] }>(`/api/conversations/recent${limit ? `?limit=${limit}` : ''}`),
  getConversation: (conversationId: string) =>
    api.get<{ conversation: ConversationItem }>(`/api/conversations/${conversationId}`),
  createConversation: (projectId: string, data?: { title?: string; aspectRatio?: AspectRatio; selectedStyleId?: string | null }) =>
    api.post<{ conversation: ConversationItem }>(`/api/projects/${projectId}/conversations`, data),
  updateConversation: (conversationId: string, data: Partial<{
    title: string;
    aspectRatio: AspectRatio;
    selectedStyleId: string | null;
    visualMode: string;
    editingMode: boolean;
    directionMode: DirectionMode;
    lastRightPanelTab: string;
    rightPanelOpen: boolean;
  }>) => api.patch<{ conversation: ConversationItem }>(`/api/conversations/${conversationId}`, data),
  deleteConversation: (conversationId: string) =>
    api.del<{ ok: boolean }>(`/api/conversations/${conversationId}`),

  // Messages
  listMessages: (conversationId: string, params?: { cursor?: string; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.cursor) sp.set('cursor', params.cursor);
    if (params?.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return api.get<{ messages: MessageItem[]; nextCursor: string | null }>(`/api/conversations/${conversationId}/messages${qs ? `?${qs}` : ''}`);
  },
  sendMessage: (conversationId: string, data: {
    content: string;
    attachments?: string[];
    attachmentRoles?: Record<string, string>;
    selectionContext?: Record<string, unknown>;
    directionMode?: DirectionMode;
    animationStyle?: string;
    visualMode?: string;
    aspectRatio?: AspectRatio;
    editingMode?: boolean;
    sourceVideo?: string;
    composerMode?: 'create' | 'edit' | 'reverse_engineering';
  }) =>
    api.post<{ userMessage: MessageItem; assistantMessage: MessageItem }>(`/api/conversations/${conversationId}/messages`, data),
  setMessageFeedback: (messageId: string, feedback: 'up' | 'down' | null) =>
    api.patch<{ message: MessageItem }>(`/api/messages/${messageId}/feedback`, { feedback }),
  retryMessage: (messageId: string) =>
    api.post<{ assistantMessage: MessageItem }>(`/api/messages/${messageId}/retry`),

  // Search
  search: (query: string) =>
    api.get<SearchResult>(`/api/search?q=${encodeURIComponent(query)}`),

  // Conversation plans
  getLatestPlan: (conversationId: string) =>
    api.get<{ plan: any; planningJob?: any }>(`/api/conversations/${conversationId}/plans/latest`),
  listPlans: (conversationId: string) =>
    api.get<{ plans: any[] }>(`/api/conversations/${conversationId}/plans`),

  // Storage
  uploadAsset: async (file: File, options?: { conversationId?: string; projectId?: string; kind?: string }, onProgress?: (percent: number) => void) => {
    const fd = new FormData();
    fd.append('file', file);
    if (options?.conversationId) fd.append('conversationId', options.conversationId);
    if (options?.projectId) fd.append('projectId', options.projectId);
    if (options?.kind) fd.append('kind', options.kind);
    return api.upload<{ asset: { id: string; filename: string; original_name: string; size: number; downloadUrl: string; kind?: string; status?: string } }>(
      '/api/storage/upload',
      fd,
      onProgress,
    );
  },
};

export const storageApi = {
  createUploadIntent: (data: {
    filename: string;
    size: number;
    mimeType?: string;
    kind?: string;
    conversationId?: string;
    projectId?: string;
  }) =>
    api.post<{
      ticketId: string;
      assetId: string;
      chunkSize: number;
      uploadUrl: string;
      confirmUrl: string;
      expiresAt: number;
    }>('/api/storage/upload-intent', data),

  uploadChunk: (
    uploadUrl: string,
    chunk: Blob,
    onProgress?: (loaded: number, total: number) => void,
    signal?: AbortSignal,
    offsetBytes = 0,
  ) => {
    return new Promise<{ receivedBytes: number; expectedSize: number; complete: boolean }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const targetUrl =
        offsetBytes > 0
          ? `${uploadUrl}${uploadUrl.includes('?') ? '&' : '?'}offset=${offsetBytes}`
          : uploadUrl;
      xhr.open('PUT', targetUrl, true);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      if (signal) {
        signal.addEventListener('abort', () => {
          xhr.abort();
          reject(new DOMException('Upload aborted', 'AbortError'));
        });
      }
      if (xhr.upload && onProgress) {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            onProgress(e.loaded, e.total);
          }
        };
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            resolve({ receivedBytes: chunk.size, expectedSize: chunk.size, complete: true });
          }
        } else {
          try {
            const err = JSON.parse(xhr.responseText);
            reject(new Error(err.error || `Upload failed with status ${xhr.status}`));
          } catch {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        }
      };
      xhr.onerror = () => reject(new Error('Network error during upload'));
      xhr.send(chunk);
    });
  },

  confirmUpload: (confirmUrl: string) =>
    api.post<{
      asset: {
        id: string;
        original_name: string;
        kind: string;
        size: number;
        mime: string;
        duration?: number;
        width?: number;
        height?: number;
        status?: string;
        scriptText?: string;
        downloadUrl: string;
      };
    }>(confirmUrl, {}),

  getUploadStatus: (ticketId: string) =>
    api.get<{
      ticketId: string;
      receivedBytes: number;
      expectedSize: number;
      complete: boolean;
      expiresAt: number;
    }>(`/api/storage/upload-status/${ticketId}`),

  getAssetStatus: (assetId: string) =>
    api.get<{
      asset: {
        id: string;
        original_name: string;
        kind: string;
        size: number;
        mime: string;
        duration: number;
        width: number;
        height: number;
        status: 'quarantine' | 'processing' | 'ready' | 'rejected';
        error?: string;
        scriptText?: string;
        downloadUrl: string;
      };
    }>(`/api/storage/assets/${assetId}`),

  cleanupOrphans: () => api.post<{ ok: boolean; deletedCount: number }>('/api/storage/cleanup-orphans'),
};

export interface DiscoveredStyleItem {
  id: string;
  skill_id?: string;
  name: string;
  slug: string;
  category: string;
  description: string;
  capabilities: string[];
  ratios: string[];
  resolutions: string[];
  thumbnail: string | null;
  status: string;
  version: string;
  evidence: Array<{
    pointer: string;
    filePath: string;
    lineStart: number;
    lineEnd: number;
    snippet: string;
    description: string;
  }>;
  discarded_evidence?: any[];
  limits?: string[];
  dependencies?: string[];
  published: number;
  confidence: number;
  created_at: string;
  updated_at: string;
}

export interface AnimationSkillItem {
  id: string;
  name: string;
  description: string;
  version: string;
  asset_id: string;
  checksum: string;
  size: number;
  status: 'uploaded' | 'extracting' | 'analyzing' | 'analyzed' | 'failed';
  progress: number;
  status_message: string;
  inventory: Array<{
    path: string;
    size: number;
    type: string;
    category: string;
  }>;
  warnings: Array<{
    type: string;
    message: string;
    filePath?: string;
    severity: 'info' | 'warning' | 'error';
  }>;
  report?: any;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
  styles?: DiscoveredStyleItem[];
  styleCount?: number;
}

export const adminApi = {
  listSkills: (params?: { cursor?: string; limit?: number; status?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.cursor) sp.set('cursor', params.cursor);
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.status) sp.set('status', params.status);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return api.get<{ skills: AnimationSkillItem[]; nextCursor: string | null; totalCount: number }>(`/api/admin/skills${qs ? `?${qs}` : ''}`);
  },
  getSkill: (skillId: string) =>
    api.get<{ skill: AnimationSkillItem; styles: DiscoveredStyleItem[] }>(`/api/admin/skills/${skillId}`),
  uploadSkill: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.upload<{ ok: boolean; skillId: string; status: string; message: string }>('/api/admin/skills/upload', fd);
  },
  analyzeSkill: (skillId: string) =>
    api.post<{ ok: boolean; message: string }>(`/api/admin/skills/${skillId}/analyze`),
  deleteSkill: (skillId: string) =>
    api.del<{ ok: boolean }>(`/api/admin/skills/${skillId}`),
  getSkillReport: (skillId: string) =>
    api.get<{ skillId: string; name: string; version: string; warnings: any[]; discardedEvidence: any[]; inventory: any[]; styles: any[]; summary: any }>(
      `/api/admin/skills/${skillId}/report`
    ),
  listStyles: (params?: { cursor?: string; limit?: number; category?: string; skillId?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.cursor) sp.set('cursor', params.cursor);
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.category) sp.set('category', params.category);
    if (params?.skillId) sp.set('skillId', params.skillId);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return api.get<{ styles: DiscoveredStyleItem[]; nextCursor: string | null; totalCount: number }>(`/api/admin/styles${qs ? `?${qs}` : ''}`);
  },
  getStyle: (styleId: string) =>
    api.get<{ style: any }>(`/api/admin/styles/${styleId}`),
  updateStyle: (styleId: string, data: { name?: string; description?: string; category?: string }) =>
    api.patch<{ style: any }>(`/api/admin/styles/${styleId}`, data),
  uploadSample: (styleId: string, file: File, rightsConfirmed: boolean) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('rightsConfirmed', String(rightsConfirmed));
    return api.upload<{ sample: any }>(`/api/admin/styles/${styleId}/samples`, fd);
  },
  setPrimarySample: (styleId: string, sampleId: string) =>
    api.patch<{ ok: boolean }>(`/api/admin/styles/${styleId}/samples/${sampleId}`, { isPrimary: true }),
  deleteSample: (styleId: string, sampleId: string) =>
    api.del<{ ok: boolean }>(`/api/admin/styles/${styleId}/samples/${sampleId}`),
  runStyleTest: (styleId: string) =>
    api.post<{ testRun: any; notice: string }>(`/api/admin/styles/${styleId}/test`),
  cancelStyleTest: (styleId: string, testRunId: string) =>
    api.post<{ cancelled: boolean }>(`/api/admin/styles/${styleId}/test/cancel`, { testRunId }),
  getStyleTest: (styleId: string, testId: string) =>
    api.get<{ testRun: any }>(`/api/admin/styles/${styleId}/tests/${testId}`),
  publishStyle: (styleId: string) =>
    api.post<{ ok: boolean; status: string }>(`/api/admin/styles/${styleId}/publish`),
  unpublishStyle: (styleId: string) =>
    api.post<{ ok: boolean; status: string }>(`/api/admin/styles/${styleId}/unpublish`),
};

export const publicStylesApi = {
  getPublishedStyles: () => api.get<{ styles: any[]; showBuiltinStyles?: boolean }>('/api/public/styles'),
};

export interface CreateModeCapabilities {
  authorized: boolean;
  internalOnly: boolean;
  publicEnabled: boolean;
  killSwitchActive: boolean;
  reason: string;
  userRole: string;
  entitlementSource: string;
  providers: {
    openaiConfigured: boolean;
    elevenlabsConfigured: boolean;
    cloudRenderConfigured: boolean;
    ffmpegAvailable: boolean;
  };
}

export const createModeApi = {
  getCapabilities: () => api.get<CreateModeCapabilities>('/api/create/capabilities'),
  getContext: (projectId?: string | null) =>
    api.get<{ context: any }>(`/api/create/context${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`),
  getSession: (conversationId: string) =>
    api.get<{ conversation: any; session: any; context: any }>(`/api/create/sessions/${encodeURIComponent(conversationId)}`),
  switchMode: (conversationId: string, mode: 'create' | 'edit') =>
    api.patch<{ mode: 'create' | 'edit'; conversationId: string; projectId: string; context: any }>(
      `/api/create/sessions/${encodeURIComponent(conversationId)}/mode`,
      { mode },
    ),
  orchestrate: (data: {
    prompt: string;
    conversationId?: string | null;
    projectId?: string | null;
    selectionContext?: Record<string, unknown>;
    aspectRatio?: '9:16' | '16:9' | '1:1' | '4:5';
  }) => api.post<any>('/api/create/orchestrate', data),
  cancelRun: (runId: string) => api.post<{ ok: boolean; runId: string }>('/api/create/orchestrator/cancel', { runId }),
  getAgents: () => api.get<{ registry: any[]; executions: any[] }>('/api/create/agents'),
  listAdminUsers: () => api.get<{ users: any[]; settings: Record<string, string> }>('/api/create/admin/users'),
  setUserEntitlement: (userId: string, enabled: boolean, note = '') =>
    api.post<{ ok: boolean }>('/api/create/admin/entitlements', { userId, enabled, note }),
  updateReleaseGate: (data: { killSwitch?: boolean; publicEnabled?: boolean; confirmReleaseApproval?: boolean }) =>
    api.patch<{ ok: boolean }>('/api/create/admin/release-gate', data),
};

export * from './edit-mode-api';
export * from './reverse-engineering-api';



