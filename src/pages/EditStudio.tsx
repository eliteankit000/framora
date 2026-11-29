import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icons';
import {
  Alert, Badge, Button, Card, PageHeader, Skeleton, TabPanel, Tabs, Textarea, useToast,
} from '../components/ui';
import { MediaIntelligencePanel, ReferenceStyleLibraryPanel } from '../components/edit-mode/MediaStylePanels';
import { EditBriefStoryboardPanel, PreviewSelectionExportPanel } from '../components/edit-mode/StoryboardTimelinePanels';
import { editModeApi, type EditModeCapabilities } from '../lib/api';

type EditTabId =
  | 'overview'
  | 'media'
  | 'styles'
  | 'storyboard'
  | 'preview'
  | 'timeline'
  | 'exports';

export default function EditStudio() {
  const tabsId = useId();
  const [params, setParams] = useSearchParams();
  const projectId = params.get('project') || '';
  const initialTab = (params.get('tab') as EditTabId) || 'overview';
  const [tab, setTab] = useState<EditTabId>(initialTab);

  const [loading, setLoading] = useState(true);
  const [capabilities, setCapabilities] = useState<EditModeCapabilities | null>(null);
  const [contextData, setContextData] = useState<any>(null);
  const [composerMode, setComposerMode] = useState<'general' | 'create' | 'edit'>('general');
  const [selectedStyleId, setSelectedStyleId] = useState<string | null>(null);
  const [promptText, setPromptText] = useState('');
  const [orchestrating, setOrchestrating] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);
  const { push } = useToast();

  useEffect(() => {
    setTab(((params.get('tab') as EditTabId) || 'overview'));
  }, [params]);

  const selectTab = (next: EditTabId) => {
    setTab(next);
    const nextParams = new URLSearchParams(params);
    nextParams.set('tab', next);
    setParams(nextParams);
  };

  const refreshContext = async () => {
    const ctx = await editModeApi.getContext(projectId || null);
    setContextData(ctx.context);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const caps = await editModeApi.getCapabilities();
        if (!active) return;
        setCapabilities(caps);
        if (caps.authorized) {
          setComposerMode('edit');
          const ctx = await editModeApi.getContext(projectId || null);
          if (active) setContextData(ctx.context);
        }
      } catch (err: any) {
        if (active) push({ title: err?.message || 'Unable to inspect Edit Mode capabilities', tone: 'error' });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [projectId]);

  const handleRunOrchestrator = async () => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    if (composerMode !== 'edit') {
      push({ title: 'Switch mode to Edit before running Edit Mode instructions.', tone: 'info' });
      return;
    }
    setOrchestrating(true);
    try {
      const res = await editModeApi.orchestrate({
        prompt: trimmed,
        projectId: contextData?.project?.id || projectId || null,
      });
      setLastResult(res);
      setContextData(res.context);
      push({ title: 'Edit Mode intent resolved', tone: 'success' });
    } catch (err: any) {
      push({ title: err?.message || 'Edit orchestration failed', tone: 'error' });
    } finally {
      setOrchestrating(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }

  if (!capabilities?.authorized) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <Alert tone="warn" title="Edit Mode is Internal-Only">
          {capabilities?.reason || 'Edit Mode is restricted to authorized internal/testing accounts until public release approval.'}
          <div className="mt-3">
            <Link to="/legacy-ui" className="text-[12.5px] font-medium text-accent underline">
              Return to Chat Workspace
            </Link>
          </div>
        </Alert>
      </div>
    );
  }

  const effectiveProjectId = contextData?.project?.id || projectId || '';

  return (
    <div className="space-y-5">
      <PageHeader
        title="FRAMORA Edit Studio"
        description="Conversational AI video editing workspace with footage intelligence, style recipes, verified drafts, selection timeline, and multi-platform exports."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">Internal Preview</Badge>
            <Link
              to="/legacy-ui"
              className="rounded-md border border-line px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-hover"
            >
              Open Composer Chat
            </Link>
          </div>
        }
      />

      {/* Explicit Mode Indicator */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={composerMode === 'edit' ? 'primary' : 'secondary'}
              data-testid="edit-studio-mode-selector"
              onClick={() => setComposerMode((m) => (m === 'edit' ? 'general' : 'edit'))}
            >
              Mode: {composerMode === 'edit' ? 'Edit Mode' : 'General Chat'}
            </Button>
            <span className="text-[12px] text-muted">
              Switching mode preserves conversation history and never auto-triggers renders or analysis.
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <Badge tone={capabilities.providers.ffmpegAvailable ? 'success' : 'danger'}>
              FFmpeg: {capabilities.providers.ffmpegAvailable ? 'Ready' : 'Missing'}
            </Badge>
            <Badge tone={capabilities.providers.cloudRenderConfigured ? 'success' : 'warn'}>
              Cloud Worker: {capabilities.providers.cloudRenderConfigured ? 'Configured' : 'Fail-Closed'}
            </Badge>
            <Badge tone={capabilities.providers.transcriptionConfigured ? 'success' : 'neutral'}>
              Transcript Provider: {capabilities.providers.transcriptionConfigured ? 'Configured' : 'Manual/Caption Only'}
            </Badge>
          </div>
        </div>
      </Card>

      <div className="overflow-x-auto">
        <Tabs
          idPrefix={tabsId}
          label="Edit Studio sections"
          value={tab}
          onChange={selectTab}
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'media', label: 'Footage & Media', count: contextData?.mediaCount ?? 0 },
            { id: 'styles', label: 'Reference Styles', count: contextData?.styleRecipesCount ?? 0 },
            { id: 'storyboard', label: 'Brief & Storyboard' },
            { id: 'preview', label: 'Render & Verified QA' },
            { id: 'timeline', label: 'Selection Timeline' },
            { id: 'exports', label: 'Platform Exports', count: contextData?.exportsCount ?? 0 },
          ]}
        />
      </div>

      <TabPanel idPrefix={tabsId} tabId="overview" activeTab={tab} className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold">Edit Mode Conversational Orchestrator</h2>
              <Badge tone="info">{contextData?.currentStage || 'media_intake'}</Badge>
            </div>
            <Textarea
              rows={3}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="e.g., Inspect uploaded footage, apply high-tempo reference pacing, tighten pauses, and prepare a 9:16 draft..."
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" loading={orchestrating} onClick={handleRunOrchestrator}>
                Analyze Editing Instruction
              </Button>
              <Button size="sm" variant="secondary" onClick={refreshContext}>
                Refresh Context
              </Button>
            </div>
            {lastResult && (
              <div className="space-y-2 rounded-lg border border-line bg-bg p-3 text-[12px]">
                <div className="font-medium">
                  Detected Intents: {(lastResult.intents || []).join(', ')}
                </div>
                {lastResult.clarifications?.length > 0 && (
                  <Alert tone="info" title="Clarification Needed">
                    <ul className="list-disc pl-4 space-y-0.5">
                      {lastResult.clarifications.map((q: string) => <li key={q}>{q}</li>)}
                    </ul>
                  </Alert>
                )}
                {(lastResult.actions || []).map((a: any) => (
                  <div key={a.id} className="rounded border border-line bg-card p-2">
                    <div className="font-medium">{a.title}</div>
                    <div className="text-[11px] text-muted">{a.description}</div>
                    <div className="mt-1">
                      <Button size="sm" onClick={() => selectTab((a.studioTab || 'overview') as EditTabId)}>
                        Open {a.studioTab} panel
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4 space-y-3">
            <h2 className="text-[14px] font-semibold">Active Editing Project State</h2>
            {effectiveProjectId ? (
              <div className="grid grid-cols-2 gap-2 text-[12px]">
                <div className="rounded border border-line p-2.5">
                  <div className="text-[11px] text-muted">Project</div>
                  <div className="font-medium truncate">{contextData?.project?.name || effectiveProjectId}</div>
                </div>
                <div className="rounded border border-line p-2.5">
                  <div className="text-[11px] text-muted">Media / Analyzed</div>
                  <div className="font-medium">{contextData?.mediaCount ?? 0} / {contextData?.analyzedMediaCount ?? 0}</div>
                </div>
                <div className="rounded border border-line p-2.5">
                  <div className="text-[11px] text-muted">Active Style Recipe</div>
                  <div className="font-medium truncate">{contextData?.activeStyleRecipe?.name || 'None selected'}</div>
                </div>
                <div className="rounded border border-line p-2.5">
                  <div className="text-[11px] text-muted">Latest Edit Job</div>
                  <div className="font-medium">{contextData?.latestEditJob?.status || 'None yet'}</div>
                </div>
              </div>
            ) : (
              <Alert tone="info" title="No active project">
                Create or open a project in Projects Studio or Composer Chat first.
              </Alert>
            )}
          </Card>
        </div>
      </TabPanel>

      <TabPanel idPrefix={tabsId} tabId="media" activeTab={tab}>
        {effectiveProjectId ? (
          <MediaIntelligencePanel projectId={effectiveProjectId} onChanged={refreshContext} />
        ) : (
          <Card className="p-4 text-[13px] text-muted">Create or open a project first.</Card>
        )}
      </TabPanel>

      <TabPanel idPrefix={tabsId} tabId="styles" activeTab={tab}>
        <ReferenceStyleLibraryPanel projectId={effectiveProjectId} onSelectedStyle={setSelectedStyleId} />
      </TabPanel>

      <TabPanel idPrefix={tabsId} tabId="storyboard" activeTab={tab}>
        {effectiveProjectId ? (
          <EditBriefStoryboardPanel projectId={effectiveProjectId} selectedStyleId={selectedStyleId} onApproved={() => selectTab('preview')} />
        ) : (
          <Card className="p-4 text-[13px] text-muted">Create or open a project first.</Card>
        )}
      </TabPanel>

      <TabPanel idPrefix={tabsId} tabId="preview" activeTab={tab}>
        {effectiveProjectId ? (
          <PreviewSelectionExportPanel projectId={effectiveProjectId} mode="preview" />
        ) : (
          <Card className="p-4 text-[13px] text-muted">Create or open a project first.</Card>
        )}
      </TabPanel>

      <TabPanel idPrefix={tabsId} tabId="timeline" activeTab={tab}>
        {effectiveProjectId ? (
          <PreviewSelectionExportPanel projectId={effectiveProjectId} mode="timeline" />
        ) : (
          <Card className="p-4 text-[13px] text-muted">Create or open a project first.</Card>
        )}
      </TabPanel>

      <TabPanel idPrefix={tabsId} tabId="exports" activeTab={tab}>
        {effectiveProjectId ? (
          <PreviewSelectionExportPanel projectId={effectiveProjectId} mode="exports" />
        ) : (
          <Card className="p-4 text-[13px] text-muted">Create or open a project first.</Card>
        )}
      </TabPanel>
    </div>
  );
}
