import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icons';
import {
  Alert, Badge, Button, Card, PageHeader, Skeleton, TabPanel, Tabs, Textarea, useToast,
} from '../components/ui';
import { BrandPanel, ResearchBriefPanel } from '../components/create-mode/BrandResearchPanel';
import { ScriptVoiceoverPanel } from '../components/create-mode/ScriptVoiceoverPanel';
import {
  VisualsAssetsPanel,
  StoryboardGraphPanel,
  RenderTimelineExportsPanel,
} from '../components/create-mode/StoryboardTimelinePanel';
import { createModeApi, type CreateModeCapabilities } from '../lib/api';

type StudioTabId =
  | 'overview'
  | 'brand'
  | 'research'
  | 'script'
  | 'voiceover'
  | 'visuals'
  | 'storyboard'
  | 'render'
  | 'exports';

export default function CreateStudio() {
  const tabsId = useId();
  const [params, setParams] = useSearchParams();
  const projectId = params.get('project') || '';
  const initialTab = (params.get('tab') as StudioTabId) || 'overview';
  const [tab, setTab] = useState<StudioTabId>(initialTab);

  const [loading, setLoading] = useState(true);
  const [capabilities, setCapabilities] = useState<CreateModeCapabilities | null>(null);
  const [contextData, setContextData] = useState<any>(null);
  const [composerMode, setComposerMode] = useState<'general' | 'create'>('general');
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [promptText, setPromptText] = useState('');
  const [orchestrating, setOrchestrating] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);
  const { push } = useToast();

  useEffect(() => {
    setTab(((params.get('tab') as StudioTabId) || 'overview'));
  }, [params]);

  const selectTab = (next: StudioTabId) => {
    setTab(next);
    const nextParams = new URLSearchParams(params);
    nextParams.set('tab', next);
    setParams(nextParams);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const caps = await createModeApi.getCapabilities();
        if (!active) return;
        setCapabilities(caps);
        if (caps.authorized) {
          setComposerMode('create');
          const ctx = await createModeApi.getContext(projectId || null);
          if (active) setContextData(ctx.context);
        }
      } catch (err: any) {
        if (active) push({ title: err?.message || 'Unable to inspect Create Mode capabilities', tone: 'error' });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [projectId]);

  const handleRunOrchestrator = async () => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    if (composerMode !== 'create') {
      push({ title: 'Switch mode to Create before running Create Mode production tasks.', tone: 'info' });
      return;
    }
    setOrchestrating(true);
    try {
      const res = await createModeApi.orchestrate({
        prompt: trimmed,
        projectId: contextData?.project?.id || projectId || null,
      });
      setLastResult(res);
      setContextData(res.context);
      push({ title: 'Create Mode intent resolved', tone: 'success' });
    } catch (err: any) {
      push({ title: err?.message || 'Orchestration request failed', tone: 'error' });
    } finally {
      setOrchestrating(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!capabilities?.authorized) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <Card className="p-6">
          <div className="flex items-start gap-3">
            <Icon.lock size={20} className="mt-0.5 text-muted" />
            <div className="space-y-2">
              <h1 className="text-[18px] font-semibold text-ink">Create Mode is internal-only</h1>
              <p className="text-[13px] text-muted">
                {capabilities?.reason || 'Your account does not currently have internal Create Mode testing access.'}
              </p>
              <div className="pt-2">
                <Link to="/legacy-ui" className="text-[13px] font-medium text-accent hover:underline">
                  Return to General Chat Composer
                </Link>
              </div>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Create Studio"
        description="Prompt-first AI-assisted video production environment with deterministic rendering and hash-bound approvals."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="accent">Internal Preview</Badge>
            <Link
              to="/legacy-ui"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-hover"
            >
              <Icon.arrowLeft size={14} />
              Composer Shell
            </Link>
          </div>
        }
      />

      {/* Connected Prompt-First Composer Bar with explicit left-side mode selector */}
      <Card className="p-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative">
              <button
                type="button"
                data-testid="studio-composer-mode-selector"
                aria-haspopup="menu"
                aria-expanded={modeMenuOpen}
                onClick={() => setModeMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12.5px] font-medium text-ink hover:bg-hover"
              >
                <Icon.sparkles size={14} className={composerMode === 'create' ? 'text-accent' : 'text-muted'} />
                <span>{composerMode === 'create' ? 'Create' : 'General Chat'}</span>
                <Icon.chevronDown size={13} className="text-muted" />
              </button>
              {modeMenuOpen && (
                <div
                  role="menu"
                  aria-label="Studio Composer mode"
                  className="absolute left-0 top-full z-20 mt-1 w-60 rounded-xl border border-line bg-surface p-1 shadow-lg"
                >
                  {[
                    { id: 'general' as const, label: 'General Chat', desc: 'Standard conversation mode' },
                    { id: 'create' as const, label: 'Create', desc: 'Full video production orchestration' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={composerMode === opt.id}
                      onClick={() => {
                        setComposerMode(opt.id);
                        setModeMenuOpen(false);
                      }}
                      className="flex w-full items-start justify-between rounded-lg px-2.5 py-2 text-left text-[12.5px] hover:bg-hover"
                    >
                      <div>
                        <div className="font-medium text-ink">{opt.label}</div>
                        <div className="text-[11px] text-muted">{opt.desc}</div>
                      </div>
                      {composerMode === opt.id && <Icon.check size={14} className="mt-0.5 text-accent" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
              <span>Project: {contextData?.project?.name || 'Auto-selected'}</span>
              <span>·</span>
              <span>Stage: <strong className="text-ink">{contextData?.currentStage || 'idea_discovery'}</strong></span>
            </div>
          </div>

          <Textarea
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            rows={2}
            placeholder="Start anywhere: e.g. 'Find 20 trending topics in my niche', 'Write a 1,500-word documentary script', or 'Create a YouTube Shorts version'..."
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                'Find 20 trending topics in my niche.',
                'Write a 1,500-word documentary script.',
                'Create a storyboard.',
                'Create a YouTube Shorts version.',
              ].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setPromptText(s)}
                  className="rounded-md border border-line bg-canvas px-2.5 py-1 text-[11.5px] text-muted hover:bg-hover hover:text-ink"
                >
                  {s}
                </button>
              ))}
            </div>
            <Button
              variant="primary"
              loading={orchestrating}
              disabled={!promptText.trim()}
              onClick={handleRunOrchestrator}
            >
              Plan / Direct
            </Button>
          </div>
        </div>
      </Card>

      {lastResult && (
        <Alert tone="info" title={`Orchestration Run ${lastResult.runId}`}>
          <div className="space-y-2 text-[12.5px]">
            <pre className="whitespace-pre-wrap font-sans text-ink">{lastResult.content}</pre>
            {Array.isArray(lastResult.proposedActions) && lastResult.proposedActions.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {lastResult.proposedActions.map((act: any) => (
                  <Button
                    key={act.id}
                    size="sm"
                    variant="secondary"
                    onClick={() => selectTab((act.studioTab || 'overview') as StudioTabId)}
                  >
                    {act.title}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </Alert>
      )}

      <div className="overflow-x-auto">
        <Tabs
          idPrefix={tabsId}
          label="Create Mode production modules"
          value={tab}
          onChange={selectTab}
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'brand', label: 'Brand Intelligence' },
            { id: 'research', label: 'Research & Brief' },
            { id: 'script', label: 'Script Studio' },
            { id: 'voiceover', label: 'Voiceover' },
            { id: 'visuals', label: 'Visuals & Assets' },
            { id: 'storyboard', label: 'Storyboard & Graph' },
            { id: 'render', label: 'Render & Timeline' },
            { id: 'exports', label: 'Social Exports' },
          ]}
        />
      </div>

      <TabPanel idPrefix={tabsId} tabId="overview" activeTab={tab} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-4">
            <div className="text-[12px] text-muted">Brand Profile</div>
            <div className="mt-1 text-[16px] font-semibold text-ink">
              {contextData?.brandProfile?.name || 'Not configured yet'}
            </div>
            <div className="text-[11.5px] text-muted">
              {contextData?.brandProfile?.status || 'Optional — never blocks creation'}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-[12px] text-muted">Saved / Discovered Ideas</div>
            <div className="mt-1 text-[16px] font-semibold text-ink">{contextData?.ideasCount ?? 0}</div>
            <div className="text-[11.5px] text-muted">Evidence-backed topic ledger</div>
          </Card>
          <Card className="p-4">
            <div className="text-[12px] text-muted">Active Script</div>
            <div className="mt-1 text-[16px] font-semibold text-ink">
              {contextData?.latestScript ? `${contextData.latestScript.actual_count} words` : 'None yet'}
            </div>
            <div className="text-[11.5px] text-muted">
              {contextData?.latestScriptRevision?.is_approved ? 'Hash approved' : 'Draft / awaiting review'}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-[12px] text-muted">Capabilities</div>
            <div className="mt-1 text-[13px] font-medium text-ink">
              FFmpeg: {capabilities.providers.ffmpegAvailable ? 'Ready' : 'Unavailable'} · Render: {capabilities.providers.cloudRenderConfigured ? 'Cloud Ready' : 'Held'}
            </div>
            <div className="text-[11.5px] text-muted">
              OpenAI: {capabilities.providers.openaiConfigured ? 'Configured' : 'Unconfigured'} · ElevenLabs: {capabilities.providers.elevenlabsConfigured ? 'Configured' : 'Unconfigured'}
            </div>
          </Card>
        </div>
      </TabPanel>

      <TabPanel idPrefix={tabsId} tabId="brand" activeTab={tab} className="space-y-4">
        <BrandPanel projectId={contextData?.project?.id || projectId || ''} />
      </TabPanel>
      <TabPanel idPrefix={tabsId} tabId="research" activeTab={tab} className="space-y-4">
        <ResearchBriefPanel projectId={contextData?.project?.id || projectId || ''} />
      </TabPanel>
      <TabPanel idPrefix={tabsId} tabId="script" activeTab={tab} className="space-y-4">
        <ScriptVoiceoverPanel projectId={contextData?.project?.id || projectId || ''} mode="script" />
      </TabPanel>
      <TabPanel idPrefix={tabsId} tabId="voiceover" activeTab={tab} className="space-y-4">
        <ScriptVoiceoverPanel projectId={contextData?.project?.id || projectId || ''} mode="voiceover" />
      </TabPanel>
      <TabPanel idPrefix={tabsId} tabId="visuals" activeTab={tab} className="space-y-4">
        <VisualsAssetsPanel projectId={contextData?.project?.id || projectId || ''} />
      </TabPanel>
      <TabPanel idPrefix={tabsId} tabId="storyboard" activeTab={tab} className="space-y-4">
        <StoryboardGraphPanel projectId={contextData?.project?.id || projectId || ''} />
      </TabPanel>
      <TabPanel idPrefix={tabsId} tabId="render" activeTab={tab} className="space-y-4">
        <RenderTimelineExportsPanel projectId={contextData?.project?.id || projectId || ''} view="render" />
      </TabPanel>
      <TabPanel idPrefix={tabsId} tabId="exports" activeTab={tab} className="space-y-4">
        <RenderTimelineExportsPanel projectId={contextData?.project?.id || projectId || ''} view="exports" />
      </TabPanel>
    </div>
  );
}
