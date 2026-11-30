import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Film,
  GitBranch,
  Globe,
  History,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ScanSearch,
  Send,
  ShieldCheck,
  Sparkles,
  Wand2,
  XCircle,
} from 'lucide-react';
import {
  reverseEngineeringApi,
  type ReverseEngineeringCapabilities,
} from '../../lib/reverse-engineering-api';

export interface ReverseEngineeringPanelProps {
  projectId?: string;
  activeJobId?: string | null;
  activeSetId?: string | null;
  activeStyleId?: string | null;
  userRole?: 'admin' | 'user';
  onToast?: (title: string, description?: string, type?: 'success' | 'info' | 'error') => void;
  onSelectActiveStyle?: (styleId: string | null) => void;
}

type PanelSubTab = 'preview' | 'provenance' | 'library' | 'catalog';

export const ReverseEngineeringPanel: React.FC<ReverseEngineeringPanelProps> = ({
  projectId,
  activeJobId,
  activeSetId,
  activeStyleId,
  userRole = 'user',
  onToast,
  onSelectActiveStyle,
}) => {
  const [subTab, setSubTab] = useState<PanelSubTab>('preview');
  const [caps, setCaps] = useState<ReverseEngineeringCapabilities | null>(null);
  const [capsExpanded, setCapsExpanded] = useState(false);

  const [job, setJob] = useState<any>(null);
  const [setDetail, setSetDetail] = useState<any>(null);
  const [myStyles, setMyStyles] = useState<any[]>([]);
  const [selectedStyleId, setSelectedStyleId] = useState<string | null>(activeStyleId ?? null);
  const [styleDetail, setStyleDetail] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [adminSubs, setAdminSubs] = useState<any[]>([]);

  const [loadingStyle, setLoadingStyle] = useState(false);
  const [renderingPreview, setRenderingPreview] = useState(false);
  const [showStoryboard, setShowStoryboard] = useState(false);

  const [refinePrompt, setRefinePrompt] = useState('');
  const [proposingDiff, setProposingDiff] = useState(false);
  const [pendingProposal, setPendingProposal] = useState<any>(null);
  const [decidingProposal, setDecidingProposal] = useState(false);

  const [templateName, setTemplateName] = useState('');
  const [creatingTemplate, setCreatingTemplate] = useState(false);

  const [submitRights, setSubmitRights] = useState(false);
  const [submitNotes, setSubmitNotes] = useState('');
  const [submittingPublic, setSubmittingPublic] = useState(false);

  const refreshLibraryAndCatalog = useCallback(async () => {
    try {
      const [stylesRes, tplsRes, catRes] = await Promise.all([
        reverseEngineeringApi.listStyles().catch(() => ({ styles: [] })),
        reverseEngineeringApi.listTemplates().catch(() => ({ templates: [] })),
        reverseEngineeringApi.getCuratedCatalog().catch(() => ({ styles: [] })),
      ]);
      setMyStyles(stylesRes.styles || []);
      setTemplates(tplsRes.templates || []);
      setCatalog(catRes.styles || []);
      if (!selectedStyleId && stylesRes.styles?.length > 0) {
        const firstId = stylesRes.styles[0].id;
        setSelectedStyleId(firstId);
        onSelectActiveStyle?.(firstId);
      }
      if (userRole === 'admin') {
        const admRes = await reverseEngineeringApi.listAdminSubmissions().catch(() => ({ submissions: [] }));
        setAdminSubs(admRes.submissions || []);
      }
    } catch {
      // keep silent during initial load
    }
  }, [selectedStyleId, userRole, onSelectActiveStyle]);

  const loadStyleDetail = useCallback(async (styleId: string) => {
    setLoadingStyle(true);
    try {
      const res = await reverseEngineeringApi.getStyle(styleId);
      setStyleDetail(res);
      if (res?.analysisSet) setSetDetail(res.analysisSet);
      const pending = (res?.proposals || []).find((p: any) => p.status === 'pending') ?? null;
      setPendingProposal(pending);
    } catch {
      // ignore
    } finally {
      setLoadingStyle(false);
    }
  }, []);

  useEffect(() => {
    reverseEngineeringApi.getCapabilities().then(setCaps).catch(() => {});
    refreshLibraryAndCatalog();
  }, [refreshLibraryAndCatalog]);

  useEffect(() => {
    if (activeStyleId) {
      setSelectedStyleId(activeStyleId);
    }
  }, [activeStyleId]);

  useEffect(() => {
    if (selectedStyleId) {
      loadStyleDetail(selectedStyleId);
    }
  }, [selectedStyleId, loadStyleDetail]);

  useEffect(() => {
    if (activeSetId) {
      reverseEngineeringApi.getSet(activeSetId).then(setSetDetail).catch(() => {});
    }
  }, [activeSetId]);

  // Poll active analysis job if queued or running
  useEffect(() => {
    if (!activeJobId) return;
    let alive = true;
    const poll = async () => {
      try {
        const res = await reverseEngineeringApi.getJob(activeJobId);
        if (!alive) return;
        setJob(res.job);
        if (res.job.status === 'completed') {
          await refreshLibraryAndCatalog();
          if (res.job.style_profile_id) {
            setSelectedStyleId(res.job.style_profile_id);
            onSelectActiveStyle?.(res.job.style_profile_id);
            await loadStyleDetail(res.job.style_profile_id);
          }
          if (res.job.analysis_set_id) {
            reverseEngineeringApi.getSet(res.job.analysis_set_id).then(setSetDetail).catch(() => {});
          }
        }
      } catch {
        // ignore transient poll errors
      }
    };
    void poll();
    const timer = setInterval(poll, 1600);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [activeJobId, refreshLibraryAndCatalog, loadStyleDetail, onSelectActiveStyle]);

  const currentRev = styleDetail?.currentRevision || null;
  const latestPreview = styleDetail?.latestPreview || null;
  const currentAst = currentRev?.edit_ast_json || null;
  const evidenceLedger: any[] = currentRev?.evidence_ledger_json || [];
  const recurrence = currentRev?.recurrence_report_json || {};
  const conflicts: any[] = currentRev?.conflicts_json || [];
  const limitations: string[] = currentRev?.limitations_json || [];
  const sources: any[] = setDetail?.sources || [];
  const artifacts: any[] = setDetail?.artifacts || [];

  const handleRenderPreview = async () => {
    if (!selectedStyleId) return;
    setRenderingPreview(true);
    try {
      await reverseEngineeringApi.renderPreview(selectedStyleId);
      await loadStyleDetail(selectedStyleId);
      onToast?.('10s 9:16 Preview Rendered', 'Verified with FRAMORA original demo assets');
    } catch (err: any) {
      onToast?.('Preview failed', err.message || 'Could not render 10s demo preview', 'error');
    } finally {
      setRenderingPreview(false);
    }
  };

  const handleProposeDiff = async (promptOverride?: string) => {
    const prompt = (promptOverride ?? refinePrompt).trim();
    if (!selectedStyleId || !prompt) return;
    setProposingDiff(true);
    try {
      const res = await reverseEngineeringApi.proposeDiff(selectedStyleId, {
        prompt,
        expectedBaseHash: currentRev?.content_hash,
      });
      setPendingProposal(res.proposal);
      setRefinePrompt('');
      onToast?.('Change Proposal Ready', 'Review the before/after diff before applying.');
    } catch (err: any) {
      onToast?.('Diff proposal error', err.message || 'Could not generate diff proposal', 'error');
    } finally {
      setProposingDiff(false);
    }
  };

  const handleDecideProposal = async (decision: 'approve' | 'reject') => {
    if (!selectedStyleId || !pendingProposal) return;
    setDecidingProposal(true);
    try {
      await reverseEngineeringApi.decideProposal(selectedStyleId, pendingProposal.id, {
        decision,
        expectedBaseHash: pendingProposal.expected_base_hash,
      });
      setPendingProposal(null);
      await loadStyleDetail(selectedStyleId);
      await refreshLibraryAndCatalog();
      onToast?.(
        decision === 'approve' ? 'Revision Approved' : 'Proposal Rejected',
        decision === 'approve' ? 'Immutable AST revision created cleanly.' : 'Style unchanged.',
      );
    } catch (err: any) {
      onToast?.('Proposal conflict', err.message || 'Could not finalize proposal', 'error');
    } finally {
      setDecidingProposal(false);
    }
  };

  const handleRollback = async (targetRevisionId: string) => {
    if (!selectedStyleId) return;
    try {
      await reverseEngineeringApi.rollbackRevision(selectedStyleId, {
        targetRevisionId,
        expectedBaseHash: currentRev?.content_hash,
      });
      await loadStyleDetail(selectedStyleId);
      await refreshLibraryAndCatalog();
      onToast?.('Revision Restored', 'Created a forward restore revision cleanly.');
    } catch (err: any) {
      onToast?.('Restore failed', err.message || 'Could not restore revision', 'error');
    }
  };

  const handleApplyStyle = async (styleId: string, targetMode: 'create' | 'edit') => {
    if (!projectId) {
      onToast?.('Project required', 'Select or open a project to apply this style.', 'error');
      return;
    }
    try {
      const res = await reverseEngineeringApi.applyStyle(styleId, { projectId, targetMode });
      const warns = res?.compatibility?.warnings || [];
      onToast?.(
        `Applied to ${targetMode === 'edit' ? 'Edit' : 'Create'} Mode`,
        warns[0] || 'Style rules are ready for this project.',
      );
    } catch (err: any) {
      onToast?.('Apply failed', err.message || 'Could not apply style', 'error');
    }
  };

  const handleCreateTemplate = async () => {
    if (!selectedStyleId || !templateName.trim()) return;
    setCreatingTemplate(true);
    try {
      await reverseEngineeringApi.createTemplate({
        name: templateName.trim(),
        projectId: projectId ?? null,
        sourceStyleProfileId: selectedStyleId,
        defaultAspectRatio: currentAst?.framing?.preferredAspectRatio || '9:16',
        targetDurationSec: 30,
      });
      setTemplateName('');
      await refreshLibraryAndCatalog();
      onToast?.('Personal Template Created', 'Pinned to current immutable style revision.');
    } catch (err: any) {
      onToast?.('Template failed', err.message || 'Could not save template', 'error');
    } finally {
      setCreatingTemplate(false);
    }
  };

  const handleSubmitPublic = async () => {
    if (!selectedStyleId || !submitRights) return;
    setSubmittingPublic(true);
    try {
      await reverseEngineeringApi.submitStyleForReview(selectedStyleId, {
        rightsAttested: true,
        submissionNotes: submitNotes,
      });
      setSubmitNotes('');
      await loadStyleDetail(selectedStyleId);
      await refreshLibraryAndCatalog();
      onToast?.('Submitted for Review', 'Style stays private until admin verification passes.');
    } catch (err: any) {
      onToast?.('Submission blocked', err.message || 'Check preview QA and rights attestation', 'error');
    } finally {
      setSubmittingPublic(false);
    }
  };

  const handleAdminReview = async (submissionId: string, decision: 'approve_publish' | 'request_changes' | 'reject') => {
    try {
      await reverseEngineeringApi.reviewSubmission(submissionId, { decision });
      await refreshLibraryAndCatalog();
      if (selectedStyleId) await loadStyleDetail(selectedStyleId);
      onToast?.('Review Recorded', `Submission updated: ${decision}`);
    } catch (err: any) {
      onToast?.('Moderation failed', err.message || 'Could not process submission', 'error');
    }
  };

  const measuredCaps = (caps?.analyzers || []).filter((c) => c.state === 'measured').length;
  const inferredCaps = (caps?.analyzers || []).filter((c) => c.state === 'inferred').length;
  const unavailableCaps = (caps?.analyzers || []).filter((c) => c.state === 'unavailable' || c.state === 'blocked').length;

  return (
    <div
      data-testid="reverse-engineering-panel"
      className="h-full flex flex-col overflow-hidden bg-[var(--cc-card)] text-[var(--cc-text)] text-[12px]"
    >
      {/* Header & Truth Status Summary */}
      <div className="px-3.5 py-2.5 border-b border-[var(--cc-border)] bg-[var(--cc-sidebar)] shrink-0 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ScanSearch size={14} style={{ color: 'var(--cc-accent)' }} className="shrink-0" />
            <span className="font-semibold text-[12.5px] truncate">
              Reverse Engineering Lab
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCapsExpanded((p) => !p)}
            className="text-[10.5px] px-2 py-0.5 rounded border border-[var(--cc-border)] bg-[var(--cc-card)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] cursor-pointer"
          >
            Capabilities: {measuredCaps} measured · {unavailableCaps} unavailable
          </button>
        </div>

        {capsExpanded && caps && (
          <div
            data-testid="re-capability-truth-list"
            className="p-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] max-h-44 overflow-y-auto claude-scroll space-y-1 text-[10.5px]"
          >
            {caps.analyzers.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-2 py-0.5 border-b border-[var(--cc-border)]/40 last:border-b-0">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--cc-text)]">{a.label}</div>
                  <div className="text-[var(--cc-muted)]">{a.reason}</div>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] uppercase shrink-0 ${
                    a.state === 'measured'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : a.state === 'inferred'
                        ? 'bg-amber-500/15 text-amber-400'
                        : 'bg-rose-500/15 text-rose-400'
                  }`}
                >
                  {a.state}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Active Job Progress Banner */}
        {job && !['completed', 'cancelled', 'failed'].includes(job.status) && (
          <div
            data-testid="re-active-job-banner"
            className="p-2 rounded-lg border border-[var(--cc-accent)]/40 bg-[var(--cc-accent)]/10 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Loader2 size={13} className="animate-spin shrink-0" style={{ color: 'var(--cc-accent)' }} />
              <div className="min-w-0">
                <div className="font-medium truncate">
                  Stage: {job.current_stage} ({job.progress_pct}%)
                </div>
                <div className="w-40 h-1 bg-[var(--cc-border)] rounded-full overflow-hidden mt-1">
                  <div
                    className="h-full transition-all duration-300"
                    style={{ width: `${job.progress_pct || 10}%`, backgroundColor: 'var(--cc-accent)' }}
                  />
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => reverseEngineeringApi.cancelJob(job.id).then((r) => setJob(r.job)).catch(() => {})}
              className="px-2 py-0.5 rounded border border-rose-500/40 text-rose-400 text-[10.5px] hover:bg-rose-500/15 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Sub-Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto claude-scroll">
          {[
            { id: 'preview', label: '10s Demo & Diff', icon: <Play size={11} /> },
            { id: 'provenance', label: 'Provenance & AST', icon: <Layers size={11} /> },
            { id: 'library', label: `My Styles (${myStyles.length})`, icon: <Wand2 size={11} /> },
            { id: 'catalog', label: `Catalog (${catalog.length})`, icon: <Globe size={11} /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`re-subtab-${t.id}`}
              onClick={() => setSubTab(t.id as PanelSubTab)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                subTab === t.id
                  ? 'bg-[var(--cc-card)] text-[var(--cc-text)] border border-[var(--cc-border-strong)] shadow-2xs'
                  : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 claude-scroll">
        {loadingStyle && (
          <div className="flex items-center gap-2 text-[var(--cc-muted)] py-2">
            <Loader2 size={13} className="animate-spin" />
            <span>Loading style intelligence...</span>
          </div>
        )}

        {/* TAB 1: 10s 9:16 ORIGINAL-DEMO PREVIEW & PROMPT-TO-DIFF */}
        {subTab === 'preview' && (
          <>
            {!styleDetail ? (
              <div className="p-4 rounded-xl border border-dashed border-[var(--cc-border)] bg-[var(--cc-sidebar)]/50 text-center space-y-2">
                <ScanSearch size={20} className="mx-auto text-[var(--cc-muted)]" />
                <div className="font-medium text-[var(--cc-text)]">No Reverse-Engineered Style Selected Yet</div>
                <p className="text-[11px] text-[var(--cc-muted)] leading-relaxed">
                  Use <strong className="text-[var(--cc-text)]">Add reference videos</strong> on the left side of the prompt bar to upload one or more videos, confirm rights, and extract an Edit AST + 10s 9:16 demo preview.
                </p>
                {myStyles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSubTab('library')}
                    className="px-3 py-1 rounded-lg border border-[var(--cc-border-strong)] text-[11px] font-medium hover:bg-[var(--cc-sidebar)] cursor-pointer"
                  >
                    Browse My Styles ({myStyles.length})
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Style Summary Header */}
                <div className="p-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[13px] text-[var(--cc-text)] truncate">
                        {styleDetail.style.name}
                      </div>
                      <div className="text-[10.5px] font-mono text-[var(--cc-muted)] flex items-center gap-2 flex-wrap mt-0.5">
                        <span>Rev v{currentRev?.revision_number ?? 1}</span>
                        <span>•</span>
                        <span>{styleDetail.style.visibility}</span>
                        {currentAst && (
                          <>
                            <span>•</span>
                            <span>{currentAst.pacing.cutsPerMin} cuts/min</span>
                            <span>•</span>
                            <span>{currentAst.transitions.primary}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="re-render-preview-btn"
                      disabled={renderingPreview}
                      onClick={handleRenderPreview}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--cc-accent)]/50 bg-[var(--cc-accent)]/15 text-[11px] font-medium text-[var(--cc-text)] hover:bg-[var(--cc-accent)]/25 disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      {renderingPreview ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
                      <span>{latestPreview ? 'Re-render 10s 9:16 Demo' : 'Render 10s 9:16 Demo'}</span>
                    </button>
                  </div>

                  {/* Color Swatches */}
                  {currentAst?.color?.palette && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      {currentAst.color.palette.slice(0, 6).map((sw: any, i: number) => (
                        <div key={`${sw.hex}-${i}`} className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--cc-card)] border border-[var(--cc-border)] text-[10px] font-mono">
                          <span className="w-2.5 h-2.5 rounded-xs border border-white/15" style={{ backgroundColor: sw.hex }} />
                          <span>{sw.hex}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 10-Second 9:16 Original-Asset Demo Preview */}
                {latestPreview && (
                  <div
                    data-testid="re-preview-player-card"
                    className="p-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Film size={13} style={{ color: 'var(--cc-accent)' }} />
                        <span className="font-semibold text-[12px]">10s 9:16 Original-Asset Preview</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                            latestPreview.qa_passed
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {latestPreview.qa_passed ? 'QA PASS' : 'QA FAIL'} · 9:16 · {Number(latestPreview.measured_duration_sec || 10).toFixed(2)}s
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowStoryboard((p) => !p)}
                          className="text-[10.5px] underline text-[var(--cc-muted)] hover:text-[var(--cc-text)] cursor-pointer"
                        >
                          {showStoryboard ? 'Video' : 'Storyboard'}
                        </button>
                      </div>
                    </div>

                    {showStoryboard ? (
                      <img
                        src={`/api/reverse-engineering/previews/${encodeURIComponent(latestPreview.id)}/media/storyboard`}
                        alt="10s 9:16 Demo Storyboard"
                        className="w-full rounded-lg border border-[var(--cc-border)] object-contain"
                      />
                    ) : (
                      <div className="flex justify-center bg-black/60 rounded-lg p-2">
                        <video
                          key={latestPreview.id}
                          data-testid="re-10s-preview-video"
                          controls
                          playsInline
                          poster={`/api/reverse-engineering/previews/${encodeURIComponent(latestPreview.id)}/media/poster`}
                          src={`/api/reverse-engineering/previews/${encodeURIComponent(latestPreview.id)}/media/video`}
                          className="aspect-[9/16] max-h-[340px] rounded-md bg-black border border-[var(--cc-border)]"
                        />
                      </div>
                    )}

                    <div className="text-[10.5px] text-[var(--cc-muted)] flex items-center gap-1.5">
                      <ShieldCheck size={11} className="text-emerald-400 shrink-0" />
                      <span>
                        Rendered with {FRAMORA_DEMO_LABEL} ({latestPreview.renderer_version || 'deterministic'}). Zero reference frames copied.
                      </span>
                    </div>
                  </div>
                )}

                {/* Prompt-to-Diff Refinement & Revision History */}
                <div className="p-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-semibold text-[12px]">
                      <GitBranch size={13} style={{ color: 'var(--cc-accent)' }} />
                      <span>Prompt-to-Diff Style Refinement</span>
                    </div>
                    <span className="text-[10px] font-mono text-[var(--cc-muted)]">
                      hash:{String(currentRev?.content_hash || '').slice(0, 8)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {['Faster cuts + punchier hook', 'More contrast & warmer grade', 'Move captions to center'].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleProposeDiff(chip)}
                        className="px-2 py-0.5 rounded border border-[var(--cc-border)] bg-[var(--cc-card)] text-[10.5px] text-[var(--cc-muted)] hover:text-[var(--cc-text)] cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      data-testid="re-refine-prompt-input"
                      value={refinePrompt}
                      onChange={(e) => setRefinePrompt(e.target.value)}
                      placeholder="Describe style edit (e.g., 'faster cuts, warmer grade, center captions')..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-page)] text-[11.5px] text-[var(--cc-text)] placeholder-[var(--cc-muted)] focus:outline-none"
                    />
                    <button
                      type="button"
                      data-testid="re-propose-diff-btn"
                      disabled={!refinePrompt.trim() || proposingDiff}
                      onClick={() => handleProposeDiff()}
                      className="px-3 py-1.5 rounded-lg text-[11.5px] font-semibold text-white disabled:opacity-40 cursor-pointer"
                      style={{ backgroundColor: 'var(--cc-accent)' }}
                    >
                      {proposingDiff ? 'Diffing...' : 'Propose Diff'}
                    </button>
                  </div>

                  {pendingProposal && (
                    <div
                      data-testid="re-pending-proposal-card"
                      className="p-2.5 rounded-lg border border-[var(--cc-accent)]/50 bg-[var(--cc-card)] space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span>Pending AST Change Proposal</span>
                        <span className="font-mono text-[10px] text-amber-400">Awaiting Approval</span>
                      </div>
                      <div className="space-y-1 text-[10.5px] font-mono">
                        {(pendingProposal.before_summary_json?.diffs || pendingProposal.patch_ops_json || []).map(
                          (d: any, idx: number) => (
                            <div key={idx} className="p-1.5 rounded bg-[var(--cc-sidebar)] border border-[var(--cc-border)]">
                              <div className="text-[var(--cc-text)] font-semibold">{d.path}</div>
                              {d.before !== undefined && (
                                <div className="text-rose-400">- {JSON.stringify(d.before)}</div>
                              )}
                              <div className="text-emerald-400">+ {JSON.stringify(d.after ?? d.value)}</div>
                              {d.rationale && <div className="text-[var(--cc-muted)] font-sans mt-0.5">{d.rationale}</div>}
                            </div>
                          ),
                        )}
                      </div>
                      <div className="flex items-center gap-2 justify-end">
                        <button
                          type="button"
                          data-testid="re-reject-proposal-btn"
                          disabled={decidingProposal}
                          onClick={() => handleDecideProposal('reject')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--cc-border)] text-[11px] text-[var(--cc-muted)] hover:text-rose-400 cursor-pointer"
                        >
                          <XCircle size={12} />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          data-testid="re-approve-proposal-btn"
                          disabled={decidingProposal}
                          onClick={() => handleDecideProposal('approve')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: 'var(--cc-accent)' }}
                        >
                          <Check size={12} />
                          <span>Approve Revision</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Revision History & Rollback */}
                  {styleDetail.revisions?.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <div className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--cc-muted)] flex items-center gap-1">
                        <History size={11} />
                        <span>Immutable Revisions</span>
                      </div>
                      {styleDetail.revisions.slice(0, 4).map((r: any) => {
                        const isCurr = r.id === currentRev?.id;
                        return (
                          <div
                            key={r.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded border border-[var(--cc-border)] bg-[var(--cc-card)] text-[10.5px]"
                          >
                            <div className="min-w-0">
                              <span className="font-mono font-semibold">v{r.revision_number}</span>
                              <span className="mx-1 text-[var(--cc-muted)]">({r.created_by_kind})</span>
                              <span className="text-[var(--cc-muted)] truncate">{r.change_summary}</span>
                            </div>
                            {isCurr ? (
                              <span className="text-emerald-400 font-mono text-[10px] shrink-0">Active</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRollback(r.id)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--cc-border)] text-[10px] hover:border-[var(--cc-accent)] cursor-pointer shrink-0"
                              >
                                <RotateCcw size={10} />
                                <span>Restore</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* TAB 2: PROVENANCE, CROSS-VIDEO CONFLICTS & EDIT AST */}
        {subTab === 'provenance' && (
          <div className="space-y-3.5">
            {/* Cross-Video Recurrence & Conflict Resolution */}
            <div className="p-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-2">
              <div className="font-semibold text-[12px]">Multi-Video Recurrence & Conflict Resolution</div>
              {recurrence.recurringTraits?.length > 0 ? (
                <ul className="space-y-1 text-[11px] text-emerald-300">
                  {recurrence.recurringTraits.map((t: string, i: number) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 size={12} className="shrink-0 mt-0.5 text-emerald-400" />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-[11px] text-[var(--cc-muted)]">
                  Single-source extraction or conflicting traits prioritized by assigned reference role.
                </div>
              )}

              {conflicts.length > 0 && (
                <div className="space-y-1.5 pt-1" data-testid="re-conflicts-list">
                  {conflicts.map((c, idx) => (
                    <div key={idx} className="p-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-[11px] space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                        <AlertTriangle size={12} />
                        <span>{c.dimension}: {c.message}</span>
                      </div>
                      <div className="text-[10.5px] text-[var(--cc-text)]">Resolution: {c.resolution}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Per-Video Source Provenance & Forensic Artifacts */}
            <div className="space-y-2">
              <div className="font-semibold text-[12px]">Source Videos & Measured Evidence ({sources.length})</div>
              {sources.map((src) => {
                const report = src.per_video_analysis_json || {};
                const sheetArt = artifacts.find((a) => a.source_id === src.id && a.artifact_kind === 'contact_sheet');
                const stripArt = artifacts.find((a) => a.source_id === src.id && a.artifact_kind === 'motion_strip');
                return (
                  <div
                    key={src.id}
                    data-testid={`re-source-card-${src.filename}`}
                    className="p-2.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[11.5px] truncate">{src.filename}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[var(--cc-card)] border border-[var(--cc-border)] text-[10px] font-mono">
                        role: {src.source_role}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[var(--cc-muted)] font-mono flex flex-wrap gap-2">
                      <span>{src.width || '?'}x{src.height || '?'}</span>
                      <span>• {Number(src.duration_sec || 0).toFixed(1)}s</span>
                      {report.pacing && <span>• {report.pacing.cutCount} cuts ({report.pacing.cutsPerMin}/min)</span>}
                      {src.has_vfr && <span className="text-amber-400">• VFR detected</span>}
                    </div>
                    {sheetArt && (
                      <div className="space-y-1">
                        <div className="text-[10px] text-[var(--cc-muted)] flex items-center gap-1">
                          <Eye size={10} />
                          <span>Contact Sheet (Timestamped Frames)</span>
                        </div>
                        <img
                          src={`/api/reverse-engineering/artifacts/${encodeURIComponent(sheetArt.id)}/download`}
                          alt={`Contact sheet for ${src.filename}`}
                          className="w-full rounded border border-[var(--cc-border)] max-h-48 object-contain bg-black"
                        />
                      </div>
                    )}
                    {stripArt && (
                      <img
                        src={`/api/reverse-engineering/artifacts/${encodeURIComponent(stripArt.id)}/download`}
                        alt={`Motion strip for ${src.filename}`}
                        className="w-full rounded border border-[var(--cc-border)] h-12 object-cover"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Evidence Ledger & Honest Limitations */}
            {evidenceLedger.length > 0 && (
              <div className="p-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-1.5">
                <div className="font-semibold text-[12px]">Evidence Ledger</div>
                {evidenceLedger.map((ev, idx) => (
                  <div key={idx} className="p-2 rounded bg-[var(--cc-card)] border border-[var(--cc-border)] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[11px]">{ev.dimension}</span>
                      <span className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] ${
                        ev.state === 'measured' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
                      }`}>
                        {ev.state} · {(ev.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--cc-text)]">{ev.claim}</div>
                  </div>
                ))}
              </div>
            )}

            {limitations.length > 0 && (
              <div className="p-2.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-1 text-[10.5px] text-[var(--cc-muted)]">
                <div className="font-semibold text-[var(--cc-text)]">Disclosed Analysis Limitations</div>
                {limitations.map((l, idx) => (
                  <div key={idx}>• {l}</div>
                ))}
              </div>
            )}

            {currentAst && (
              <details className="p-2.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)]">
                <summary className="cursor-pointer font-semibold text-[11.5px]">Inspect Validated Edit AST v1 JSON</summary>
                <pre className="mt-2 p-2 rounded bg-[var(--cc-code-bg)] text-[10px] font-mono overflow-x-auto claude-scroll">
                  {JSON.stringify(currentAst, null, 2)}
                </pre>
              </details>
            )}
          </div>
        )}

        {/* TAB 3: MY PRIVATE STYLES, PERSONAL TEMPLATES & OPTIONAL PUBLIC SUBMISSION */}
        {subTab === 'library' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="font-semibold text-[12px]">My Private Editing Styles ({myStyles.length})</div>
              {myStyles.map((st) => (
                <div
                  key={st.id}
                  data-testid={`re-mystyle-${st.id}`}
                  className={`p-2.5 rounded-xl border space-y-2 transition-colors ${
                    selectedStyleId === st.id
                      ? 'border-[var(--cc-accent)] bg-[var(--cc-accent)]/8'
                      : 'border-[var(--cc-border)] bg-[var(--cc-sidebar)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStyleId(st.id);
                          onSelectActiveStyle?.(st.id);
                          setSubTab('preview');
                        }}
                        className="font-semibold text-[12px] text-left hover:text-[var(--cc-accent)] truncate cursor-pointer"
                      >
                        {st.name}
                      </button>
                      <div className="text-[10.5px] font-mono text-[var(--cc-muted)]">
                        {st.status} · v{st.currentRevision?.revision_number ?? 1} · {st.visibility}
                      </div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-[var(--cc-card)] border border-[var(--cc-border)] text-[9.5px] font-mono">
                      {st.latestPreview?.qa_passed ? '10s Demo QA ✓' : 'Preview pending'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      data-testid={`re-apply-create-${st.id}`}
                      onClick={() => handleApplyStyle(st.id, 'create')}
                      className="px-2 py-1 rounded border border-[var(--cc-border-strong)] bg-[var(--cc-card)] text-[10.5px] hover:border-[var(--cc-accent)] cursor-pointer"
                    >
                      Apply to Create Mode
                    </button>
                    <button
                      type="button"
                      data-testid={`re-apply-edit-${st.id}`}
                      onClick={() => handleApplyStyle(st.id, 'edit')}
                      className="px-2 py-1 rounded border border-[var(--cc-border-strong)] bg-[var(--cc-card)] text-[10.5px] hover:border-[var(--cc-accent)] cursor-pointer"
                    >
                      Apply to Edit Mode
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Save Separate Personal Video Template */}
            {selectedStyleId && (
              <div className="p-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-2">
                <div className="flex items-center gap-1.5 font-semibold text-[12px]">
                  <Sparkles size={13} style={{ color: 'var(--cc-accent)' }} />
                  <span>Personal Video Templates ({templates.length})</span>
                </div>
                <p className="text-[10.5px] text-[var(--cc-muted)]">
                  Personal templates stay private and pin the selected style revision hash so future edits never drift silently.
                </p>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    data-testid="re-template-name-input"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder="New template name (e.g., High-Pace Product Reel)..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-page)] text-[11px] focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="re-create-template-btn"
                    disabled={!templateName.trim() || creatingTemplate}
                    onClick={handleCreateTemplate}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer"
                    style={{ backgroundColor: 'var(--cc-accent)' }}
                  >
                    {creatingTemplate ? 'Saving...' : 'Save Template'}
                  </button>
                </div>

                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    data-testid={`re-template-card-${tpl.id}`}
                    className="p-2 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] text-[10.5px] space-y-0.5"
                  >
                    <div className="font-semibold text-[var(--cc-text)]">{tpl.name}</div>
                    <div className="font-mono text-[var(--cc-muted)]">
                      {tpl.default_aspect_ratio} · {tpl.target_duration_sec}s · pinned style hash:{String(tpl.source_style_hash || '').slice(0, 8)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Optional Submission to Curated Public Catalog */}
            {selectedStyleId && (
              <div className="p-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-2">
                <div className="flex items-center gap-1.5 font-semibold text-[12px]">
                  <Send size={12} style={{ color: 'var(--cc-accent)' }} />
                  <span>Optional: Submit to Public Style Catalog</span>
                </div>
                <p className="text-[10.5px] text-[var(--cc-muted)]">
                  Extracted styles remain private until you explicitly submit a passing 10s 9:16 original-demo revision and an admin approves it.
                </p>
                <label className="flex items-start gap-1.5 text-[10.5px] text-[var(--cc-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="re-submit-rights-checkbox"
                    checked={submitRights}
                    onChange={(e) => setSubmitRights(e.target.checked)}
                    className="mt-0.5 accent-[var(--cc-accent)]"
                  />
                  <span>I certify these editing rules carry no third-party copyrighted media and use FRAMORA original demo assets only.</span>
                </label>
                <input
                  type="text"
                  value={submitNotes}
                  onChange={(e) => setSubmitNotes(e.target.value)}
                  placeholder="Optional reviewer notes..."
                  className="w-full px-2.5 py-1 rounded border border-[var(--cc-border)] bg-[var(--cc-page)] text-[11px]"
                />
                <button
                  type="button"
                  data-testid="re-submit-public-btn"
                  disabled={!submitRights || submittingPublic}
                  onClick={handleSubmitPublic}
                  className="w-full py-1.5 rounded-lg text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer"
                  style={{ backgroundColor: 'var(--cc-accent)' }}
                >
                  {submittingPublic ? 'Submitting...' : 'Submit Immutable Revision for Admin Review'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: CURATED PUBLIC CATALOG & ADMIN REVIEW QUEUE */}
        {subTab === 'catalog' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="font-semibold text-[12px]">Curated Public Reverse-Engineered Styles</div>
              {catalog.length === 0 ? (
                <div className="p-3 rounded-xl border border-dashed border-[var(--cc-border)] text-[11px] text-[var(--cc-muted)] text-center">
                  No verified public styles published yet. Styles submitted and approved by FRAMORA reviewers appear here.
                </div>
              ) : (
                catalog.map((item) => (
                  <div key={item.id} className="p-2.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[12px]">{item.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-mono text-[10px]">
                        Verified Catalog
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--cc-muted)]">{item.description}</p>
                    {item.previewVideo?.videoUrl && (
                      <video
                        controls
                        playsInline
                        poster={item.previewVideo.posterUrl || undefined}
                        src={item.previewVideo.videoUrl}
                        className="aspect-[9/16] max-h-56 mx-auto rounded bg-black border border-[var(--cc-border)]"
                      />
                    )}
                  </div>
                ))
              )}
            </div>

            {userRole === 'admin' && (
              <div className="space-y-2 pt-2 border-t border-[var(--cc-border)]" data-testid="re-admin-review-queue">
                <div className="font-semibold text-[12px] flex items-center gap-1.5">
                  <Clock size={12} style={{ color: 'var(--cc-accent)' }} />
                  <span>Admin Moderation Queue ({adminSubs.length})</span>
                </div>
                {adminSubs.map((sub) => (
                  <div key={sub.id} className="p-2.5 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[11.5px]">{sub.title}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--cc-card)] border border-[var(--cc-border)]">
                        {sub.status}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[var(--cc-muted)] font-mono">
                      author: {sub.author_email} · QA: {sub.preview_qa_passed ? 'PASS' : 'FAIL'} · {Number(sub.preview_duration_sec || 0).toFixed(1)}s
                    </div>
                    {sub.status === 'pending_review' && (
                      <div className="flex gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleAdminReview(sub.id, 'approve_publish')}
                          className="px-2 py-1 rounded text-[10.5px] font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: 'var(--cc-accent)' }}
                        >
                          Verify & Publish
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdminReview(sub.id, 'request_changes')}
                          className="px-2 py-1 rounded border border-[var(--cc-border)] text-[10.5px] cursor-pointer"
                        >
                          Request Changes
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdminReview(sub.id, 'reject')}
                          className="px-2 py-1 rounded border border-rose-500/40 text-rose-400 text-[10.5px] cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const FRAMORA_DEMO_LABEL = 'FRAMORA Original Vertical Demo';
