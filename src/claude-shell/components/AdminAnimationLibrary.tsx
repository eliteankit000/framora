import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Layers,
  UploadCloud,
  FileArchive,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  Trash2,
  Search,
  ArrowLeft,
  FileText,
  FileCode,
  FolderArchive,
  Eye,
  X,
  Sparkles,
  Info,
  Clock,
  ChevronRight,
  ShieldCheck,
  Film,
  Play,
  Pause,
  Star,
  Check,
  Ban,
  Activity,
  Terminal,
  Cpu,
  Shield,
} from 'lucide-react';
import { adminApi, AnimationSkillItem, DiscoveredStyleItem } from '../../lib/api';
import { UserProfile } from '../types';

export const ALLOWED_STYLE_CATEGORIES = [
  'Text and Typography',
  'Cinematic',
  'Cartoon and Doodle',
  '3D and Product',
  'Retro and Glitch',
  'Minimal',
  'Other',
] as const;

interface AdminAnimationLibraryProps {
  user: UserProfile;
  onClose: () => void;
  onToast: (title: string, description?: string, type?: 'success' | 'info' | 'error') => void;
}

export const AdminAnimationLibrary: React.FC<AdminAnimationLibraryProps> = ({
  user,
  onClose,
  onToast,
}) => {
  const [skills, setSkills] = useState<AnimationSkillItem[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<AnimationSkillItem | null>(null);
  const [selectedStyleId, setSelectedStyleId] = useState<string | null>(null);
  const [styleDetail, setStyleDetail] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isStyleLoading, setIsStyleLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'styles' | 'inventory' | 'findings'>('styles');
  const [styleTab, setStyleTab] = useState<'overview' | 'adapter' | 'samples' | 'test' | 'publish'>('overview');

  // Edit style form state
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState<string>('Text and Typography');
  const [isSavingStyle, setIsSavingStyle] = useState(false);

  // Adapter state
  const [isBuildingAdapter, setIsBuildingAdapter] = useState(false);
  const [selectedAdapterId, setSelectedAdapterId] = useState<string | null>(null);
  const [adapterDiffData, setAdapterDiffData] = useState<any[] | null>(null);

  // Upload pack state
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sample video upload state
  const [isUploadingSample, setIsUploadingSample] = useState(false);
  const [sampleRightsConfirmed, setSampleRightsConfirmed] = useState(false);
  const sampleFileInputRef = useRef<HTMLInputElement>(null);
  const [hoveredSampleId, setHoveredSampleId] = useState<string | null>(null);

  // Test render state
  const [isRunningTest, setIsRunningTest] = useState(false);
  const [activeTestRunId, setActiveTestRunId] = useState<string | null>(null);
  const [testPhase, setTestPhase] = useState<'idle' | 'preparing' | 'rendering' | 'checking'>('idle');

  // Polling for analyzing status
  const pollTimerRef = useRef<any>(null);

  const fetchSkills = useCallback(async () => {
    try {
      const res = await adminApi.listSkills();
      setSkills(res.skills || []);
    } catch (err: any) {
      onToast('Failed to load animation packs', err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (user.role === 'admin') {
      fetchSkills();
    }
  }, [user.role, fetchSkills]);

  // If active selected skill is analyzing, poll every 2s
  useEffect(() => {
    if (selectedSkill && (selectedSkill.status === 'extracting' || selectedSkill.status === 'analyzing')) {
      pollTimerRef.current = setTimeout(async () => {
        try {
          const res = await adminApi.getSkill(selectedSkill.id);
          setSelectedSkill(res.skill);
          setSkills((prev) => prev.map((s) => (s.id === res.skill.id ? res.skill : s)));
        } catch {
          // ignore transient poll error
        }
      }, 2000);
    }
    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, [selectedSkill]);

  // Load single pack detail
  const handleSelectSkill = async (skillId: string) => {
    try {
      setIsLoading(true);
      const res = await adminApi.getSkill(skillId);
      setSelectedSkill(res.skill);
      setActiveTab('styles');
    } catch (err: any) {
      onToast('Could not load pack details', err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch detailed style
  const loadStyleDetail = useCallback(async (styleId: string) => {
    try {
      setIsStyleLoading(true);
      const res = await adminApi.getStyle(styleId);
      setStyleDetail(res.style);
      setEditName(res.style.name);
      setEditDesc(res.style.description || '');
      setEditCategory(res.style.category || 'Text and Typography');
    } catch (err: any) {
      onToast('Could not load style details', err.message, 'error');
    } finally {
      setIsStyleLoading(false);
    }
  }, [onToast]);

  const handleSelectStyle = (styleId: string) => {
    setSelectedStyleId(styleId);
    setStyleTab('overview');
    loadStyleDetail(styleId);
  };

  // Upload pack archive handler
  const handleFileUpload = async (file: File) => {
    if (!file.name.endsWith('.zip')) {
      setUploadError('Only zip archives containing animation skills (.zip) are supported.');
      return;
    }
    if (file.size > 60 * 1024 * 1024) {
      setUploadError('File exceeds the 60 MB archive limit.');
      return;
    }

    setUploadError(null);
    setIsUploading(true);

    try {
      const res = await adminApi.uploadSkill(file);
      onToast('Animation pack uploaded', 'Safe static analysis has started.', 'success');
      await fetchSkills();
      if (res.skillId) {
        await handleSelectSkill(res.skillId);
      }
    } catch (err: any) {
      setUploadError(err.message || 'Upload failed');
      onToast('Upload failed', err.message, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleReanalyze = async (skillId: string) => {
    try {
      await adminApi.analyzeSkill(skillId);
      onToast('Analysis restarted', 'Discovering styles and verifying evidence...', 'info');
      await handleSelectSkill(skillId);
    } catch (err: any) {
      onToast('Failed to restart analysis', err.message, 'error');
    }
  };

  const handleDelete = async (skillId: string, name: string) => {
    if (!window.confirm(`Are you sure you want to remove "${name}" from the animation library?`)) {
      return;
    }
    try {
      await adminApi.deleteSkill(skillId);
      onToast('Animation pack deleted', `"${name}" was removed.`, 'info');
      setSelectedSkill(null);
      await fetchSkills();
    } catch (err: any) {
      onToast('Deletion blocked', err.message, 'error');
    }
  };

  // Save style edits
  const handleSaveStyleEdits = async () => {
    if (!selectedStyleId) return;
    try {
      setIsSavingStyle(true);
      await adminApi.updateStyle(selectedStyleId, {
        name: editName,
        description: editDesc,
        category: editCategory,
      });
      onToast('Style updated', 'Changes have been saved.', 'success');
      await loadStyleDetail(selectedStyleId);
      if (selectedSkill) {
        await handleSelectSkill(selectedSkill.id);
      }
    } catch (err: any) {
      onToast('Failed to update style', err.message, 'error');
    } finally {
      setIsSavingStyle(false);
    }
  };

  // Upload sample video
  const handleUploadSample = async (file: File) => {
    if (!selectedStyleId) return;
    if (!sampleRightsConfirmed) {
      onToast('Rights confirmation required', 'Please confirm copyright authorization to upload preview videos.', 'error');
      return;
    }

    setIsUploadingSample(true);
    try {
      await adminApi.uploadSample(selectedStyleId, file, true);
      onToast('Preview video attached', 'Validated 9:16 vertical ratio and generated poster frame.', 'success');
      setSampleRightsConfirmed(false);
      await loadStyleDetail(selectedStyleId);
    } catch (err: any) {
      onToast('Sample upload failed', err.message, 'error');
    } finally {
      setIsUploadingSample(false);
      if (sampleFileInputRef.current) sampleFileInputRef.current.value = '';
    }
  };

  // Set primary sample
  const handleSetPrimarySample = async (sampleId: string) => {
    if (!selectedStyleId) return;
    try {
      await adminApi.setPrimarySample(selectedStyleId, sampleId);
      onToast('Primary preview updated', 'Selected as default card preview.', 'success');
      await loadStyleDetail(selectedStyleId);
    } catch (err: any) {
      onToast('Could not set primary preview', err.message, 'error');
    }
  };

  // Delete sample
  const handleDeleteSample = async (sampleId: string) => {
    if (!selectedStyleId) return;
    if (!window.confirm('Delete this preview video?')) return;
    try {
      await adminApi.deleteSample(selectedStyleId, sampleId);
      onToast('Preview video removed', 'Sample video deleted.', 'info');
      await loadStyleDetail(selectedStyleId);
    } catch (err: any) {
      onToast('Could not remove preview', err.message, 'error');
    }
  };

  // Run isolated test render (dev stub)
  const handleRunTest = async () => {
    if (!selectedStyleId) return;
    setIsRunningTest(true);
    setTestPhase('preparing');

    const pTimer1 = setTimeout(() => setTestPhase('rendering'), 1500);
    const pTimer2 = setTimeout(() => setTestPhase('checking'), 3500);

    try {
      const res = await adminApi.runStyleTest(selectedStyleId);
      setActiveTestRunId(res.testRun.testRunId);
      onToast('Test render complete (dev stub)', res.notice, res.testRun.status === 'passed' ? 'info' : 'error');
      await loadStyleDetail(selectedStyleId);
      if (selectedSkill) {
        await handleSelectSkill(selectedSkill.id);
      }
    } catch (err: any) {
      onToast('Test render error', err.message, 'error');
    } finally {
      clearTimeout(pTimer1);
      clearTimeout(pTimer2);
      setIsRunningTest(false);
      setTestPhase('idle');
    }
  };

  // Cancel test render
  const handleCancelTest = async () => {
    if (!selectedStyleId || !activeTestRunId) return;
    try {
      await adminApi.cancelStyleTest(selectedStyleId, activeTestRunId);
      onToast('Test render cancelled', 'The operation was stopped.', 'info');
      setIsRunningTest(false);
      setTestPhase('idle');
      await loadStyleDetail(selectedStyleId);
    } catch (err: any) {
      onToast('Cancel failed', err.message, 'error');
    }
  };

  // Publish style
  const handlePublish = async () => {
    if (!selectedStyleId) return;
    if (!window.confirm('Are you ready to publish this style to the creator catalog?')) return;

    try {
      await adminApi.publishStyle(selectedStyleId);
      onToast('Style published', 'Now available in the creator catalog.', 'success');
      await loadStyleDetail(selectedStyleId);
      if (selectedSkill) {
        await handleSelectSkill(selectedSkill.id);
      }
    } catch (err: any) {
      onToast('Publishing blocked', err.message, 'error');
    }
  };

  // Unpublish style
  const handleUnpublish = async () => {
    if (!selectedStyleId) return;
    if (!window.confirm('Unpublish this style? It will immediately be hidden from creator catalogs.')) return;

    try {
      await adminApi.unpublishStyle(selectedStyleId);
      onToast('Style unpublished', 'Style removed from creator catalog.', 'info');
      await loadStyleDetail(selectedStyleId);
      if (selectedSkill) {
        await handleSelectSkill(selectedSkill.id);
      }
    } catch (err: any) {
      onToast('Unpublish failed', err.message, 'error');
    }
  };

  const handleBuildAdapter = async () => {
    if (!selectedStyleId) return;
    setIsBuildingAdapter(true);
    try {
      const res = await fetch(`/api/admin/styles/${selectedStyleId}/adapters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier: 'A' }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to build adapter');
      }
      onToast('Adapter Compiled', 'New versioned style adapter generated successfully.', 'success');
      await loadStyleDetail(selectedStyleId);
    } catch (err: any) {
      onToast('Adapter Build Failed', err.message, 'error');
    } finally {
      setIsBuildingAdapter(false);
    }
  };

  const handleSelectAdapter = async (adapterId: string) => {
    if (!selectedStyleId) return;
    setSelectedAdapterId(adapterId);
    try {
      const res = await fetch(`/api/admin/styles/${selectedStyleId}/adapters/${adapterId}`);
      if (res.ok) {
        const data = await res.json();
        setAdapterDiffData(data.diff || []);
      }
    } catch {}
  };

  // 403 Forbidden State for non-admins
  if (user.role !== 'admin') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[var(--cc-bg)] select-none">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 bg-amber-500/10 text-amber-500 border border-amber-500/20">
          <ShieldAlert size={32} strokeWidth={1.75} />
        </div>
        <h2 className="text-xl font-semibold text-[var(--cc-text)] mb-2">Access Restricted</h2>
        <p className="text-sm text-[var(--cc-muted)] max-w-md mb-6 leading-relaxed">
          The Animation Library is reserved for studio administrators to inspect, discover, and verify animation style packages.
        </p>
        <button
          onClick={onClose}
          className="px-4 py-2 rounded-lg bg-[var(--cc-accent)] text-white text-sm font-medium hover:brightness-110 transition-all shadow-sm"
        >
          Return to Studio Workspace
        </button>
      </div>
    );
  }

  // Filter skills list
  const filteredSkills = skills.filter((s) => {
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        (s.description && s.description.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-[var(--cc-bg)] overflow-hidden">
      {/* Top Bar Navigation */}
      <div className="h-14 border-b border-[var(--cc-border)] px-6 flex items-center justify-between bg-[var(--cc-card)] shrink-0">
        <div className="flex items-center gap-3">
          {selectedSkill ? (
            <button
              onClick={() => setSelectedSkill(null)}
              className="p-1.5 -ml-1.5 rounded-lg text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors"
              title="Back to all packages"
            >
              <ArrowLeft size={18} strokeWidth={1.75} />
            </button>
          ) : null}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[var(--cc-accent)]/10 text-[var(--cc-accent)] flex items-center justify-center">
              <Layers size={18} strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-[var(--cc-text)]">
                {selectedSkill ? selectedSkill.name : 'Animation Style Library'}
              </h1>
              <p className="text-[11px] text-[var(--cc-muted)]">
                {selectedSkill
                  ? `Package Version ${selectedSkill.version} · Safe static analysis & review`
                  : 'Admin studio for review, isolated testing, and publishing'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {selectedSkill && (
            <>
              <button
                onClick={() => handleReanalyze(selectedSkill.id)}
                className="px-3 py-1.5 rounded-lg border border-[var(--cc-border)] hover:bg-[var(--cc-sidebar)] text-xs text-[var(--cc-text)] flex items-center gap-1.5 transition-colors"
                title="Re-run static discovery analysis"
              >
                <RefreshCw size={14} strokeWidth={1.75} />
                <span>Re-analyze</span>
              </button>
              <button
                onClick={() => handleDelete(selectedSkill.id, selectedSkill.name)}
                className="px-3 py-1.5 rounded-lg border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 text-xs flex items-center gap-1.5 transition-colors"
                title="Remove package"
              >
                <Trash2 size={14} strokeWidth={1.75} />
                <span>Delete</span>
              </button>
            </>
          )}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors ml-2"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 overflow-y-auto">
        {!selectedSkill ? (
          /* ========================================================================= */
          /* View 1: Package List & Upload Dropzone                                     */
          /* ========================================================================= */
          <div className="max-w-5xl mx-auto p-6 space-y-6">
            {/* Upload Box */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
                isDragging
                  ? 'border-[var(--cc-accent)] bg-[var(--cc-accent)]/5'
                  : 'border-[var(--cc-border-strong)] hover:border-[var(--cc-accent)]/60 bg-[var(--cc-card)]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileUpload(e.target.files[0]);
                  }
                }}
              />
              <div className="w-12 h-12 rounded-xl bg-[var(--cc-sidebar)] border border-[var(--cc-border)] text-[var(--cc-accent)] flex items-center justify-center mx-auto mb-3">
                <UploadCloud size={24} strokeWidth={1.75} />
              </div>
              <h3 className="text-sm font-semibold text-[var(--cc-text)]">
                {isUploading ? 'Inspecting animation package...' : 'Upload Animation Skill Package'}
              </h3>
              <p className="text-xs text-[var(--cc-muted)] mt-1 max-w-md mx-auto leading-relaxed">
                Drop your skill package archive (.zip) here. Untrusted files are analyzed in a sandboxed, read-only boundary.
              </p>
              {uploadError && (
                <div className="mt-3 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs inline-flex items-center gap-2">
                  <AlertTriangle size={14} />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>

            {/* Filter and Search Bar */}
            <div className="flex items-center justify-between gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--cc-muted)]" strokeWidth={1.75} />
                <input
                  type="text"
                  placeholder="Search packages..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] text-xs text-[var(--cc-text)] placeholder-[var(--cc-muted)] focus:outline-none focus:border-[var(--cc-accent)] transition-colors"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--cc-muted)]">Status:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] text-xs text-[var(--cc-text)] focus:outline-none"
                >
                  <option value="all">All statuses</option>
                  <option value="analyzed">Analyzed</option>
                  <option value="analyzing">Analyzing</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
            </div>

            {/* Packages Grid */}
            {isLoading ? (
              <div className="py-16 text-center text-xs text-[var(--cc-muted)]">
                Loading animation library...
              </div>
            ) : filteredSkills.length === 0 ? (
              <div className="py-16 text-center rounded-2xl border border-[var(--cc-border)] bg-[var(--cc-card)] p-8">
                <FileArchive size={32} className="mx-auto text-[var(--cc-muted)] mb-3 opacity-60" strokeWidth={1.75} />
                <h4 className="text-sm font-medium text-[var(--cc-text)]">No animation packages found</h4>
                <p className="text-xs text-[var(--cc-muted)] mt-1">
                  Upload an animation skill package (.zip) above to discover and review animation styles.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredSkills.map((sk) => (
                  <div
                    key={sk.id}
                    onClick={() => handleSelectSkill(sk.id)}
                    className="group border border-[var(--cc-border)] hover:border-[var(--cc-accent)]/50 rounded-2xl p-5 bg-[var(--cc-card)] hover:bg-[var(--cc-sidebar)]/40 transition-all cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h4 className="text-sm font-semibold text-[var(--cc-text)] group-hover:text-[var(--cc-accent)] transition-colors">
                          {sk.name}
                        </h4>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-medium uppercase tracking-wider shrink-0 ${
                            sk.status === 'analyzed'
                              ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                              : sk.status === 'failed'
                              ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                              : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                          }`}
                        >
                          {sk.status}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--cc-muted)] line-clamp-2 leading-relaxed">
                        {sk.description || 'No description provided.'}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[var(--cc-border)] flex items-center justify-between text-[11px] text-[var(--cc-muted)]">
                      <span className="font-mono">v{sk.version}</span>
                      <span>{(sk.size / (1024 * 1024)).toFixed(1)} MB</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* ========================================================================= */
          /* View 2: Package Detail (Discovered Styles, Inventory, Findings)           */
          /* ========================================================================= */
          <div className="max-w-5xl mx-auto p-6 space-y-6">
            {/* Navigation Tabs */}
            <div className="flex items-center gap-2 border-b border-[var(--cc-border)] pb-2 text-xs">
              <button
                onClick={() => setActiveTab('styles')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  activeTab === 'styles'
                    ? 'bg-[var(--cc-accent)] text-white shadow-sm'
                    : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)]'
                }`}
              >
                Discovered Styles ({selectedSkill.styles?.length || 0})
              </button>
              <button
                onClick={() => setActiveTab('inventory')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  activeTab === 'inventory'
                    ? 'bg-[var(--cc-accent)] text-white shadow-sm'
                    : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)]'
                }`}
              >
                Package Inventory
              </button>
              <button
                onClick={() => setActiveTab('findings')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  activeTab === 'findings'
                    ? 'bg-[var(--cc-accent)] text-white shadow-sm'
                    : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)]'
                }`}
              >
                Security & Findings ({selectedSkill.warnings?.length || 0})
              </button>
            </div>

            {/* Tab 1: Discovered Styles */}
            {activeTab === 'styles' && (
              <div className="space-y-4">
                {!selectedSkill.styles || selectedSkill.styles.length === 0 ? (
                  <div className="py-12 text-center rounded-2xl border border-[var(--cc-border)] bg-[var(--cc-card)] p-6">
                    <Sparkles size={28} className="mx-auto text-[var(--cc-muted)] mb-2 opacity-60" strokeWidth={1.75} />
                    <h4 className="text-sm font-medium text-[var(--cc-text)]">No styles discovered</h4>
                    <p className="text-xs text-[var(--cc-muted)] mt-1">
                      Static analysis did not identify discrete animation styles in this package.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {selectedSkill.styles.map((st) => (
                      <div
                        key={st.id}
                        onClick={() => handleSelectStyle(st.id)}
                        className="group border border-[var(--cc-border)] hover:border-[var(--cc-accent)]/50 rounded-2xl p-5 bg-[var(--cc-card)] hover:bg-[var(--cc-sidebar)]/30 transition-all cursor-pointer flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div>
                              <h4 className="text-sm font-semibold text-[var(--cc-text)] group-hover:text-[var(--cc-accent)] transition-colors">
                                {st.name}
                              </h4>
                              <span className="text-[11px] text-[var(--cc-muted)]">{st.category}</span>
                            </div>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0 ${
                                st.status === 'PUBLISHED' || st.status === 'published'
                                  ? 'bg-[var(--cc-accent)]/20 text-[var(--cc-accent)] border border-[var(--cc-accent)]/30'
                                  : st.status === 'VERIFIED' || st.status === 'verified'
                                  ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                                  : st.status === 'TESTED' || st.status === 'testing'
                                  ? 'bg-cyan-500/10 text-cyan-500 border border-cyan-500/20'
                                  : st.status === 'FAILED_TEST' || st.status === 'failed_test'
                                  ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                                  : 'bg-[var(--cc-sidebar)] text-[var(--cc-muted)] border border-[var(--cc-border)]'
                              }`}
                            >
                              {st.status}
                            </span>
                          </div>

                          <p className="text-xs text-[var(--cc-muted)] line-clamp-2 mt-2 leading-relaxed">
                            {st.description || 'No description provided.'}
                          </p>

                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {(st.capabilities || []).slice(0, 3).map((cap, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded-md bg-[var(--cc-sidebar)] text-[var(--cc-text)] text-[10px] border border-[var(--cc-border)]"
                              >
                                {cap}
                              </span>
                            ))}
                            {(st.capabilities || []).length > 3 && (
                              <span className="text-[10px] text-[var(--cc-muted)] self-center">
                                +{(st.capabilities || []).length - 3} more
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-[var(--cc-border)] flex items-center justify-between text-[11px] text-[var(--cc-muted)]">
                          <span>Evidence: {st.evidence?.length || 0} pointers</span>
                          <span className="text-[var(--cc-accent)] font-medium flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                            Review & Test <ChevronRight size={13} />
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Inventory */}
            {activeTab === 'inventory' && (
              <div className="rounded-2xl border border-[var(--cc-border)] bg-[var(--cc-card)] p-4">
                <div className="text-xs font-medium text-[var(--cc-text)] mb-3 flex items-center gap-2">
                  <FolderArchive size={15} className="text-[var(--cc-accent)]" />
                  <span>Unpacked Package Manifest & Files</span>
                </div>
                <div className="space-y-1.5 font-mono text-[11px] max-h-96 overflow-y-auto">
                  {(Array.isArray(selectedSkill.inventory) ? selectedSkill.inventory : []).map((f: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-2 rounded-lg bg-[var(--cc-sidebar)] border border-[var(--cc-border)] flex items-center justify-between text-[var(--cc-text)]"
                    >
                      <span className="truncate pr-2">{f.path}</span>
                      <span className="text-[var(--cc-muted)] shrink-0">{(f.size / 1024).toFixed(1)} KB</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 3: Security & Findings */}
            {activeTab === 'findings' && (
              <div className="space-y-3">
                {(!selectedSkill.warnings || selectedSkill.warnings.length === 0) ? (
                  <div className="p-6 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 text-center">
                    <ShieldCheck size={28} className="mx-auto text-emerald-500 mb-2" />
                    <h4 className="text-sm font-semibold text-[var(--cc-text)]">Clean Security Profile</h4>
                    <p className="text-xs text-[var(--cc-muted)] mt-1">No security warnings, secrets, or prompt injection flags detected.</p>
                  </div>
                ) : (
                  selectedSkill.warnings.map((w, idx) => (
                    <div
                      key={idx}
                      className={`p-4 rounded-xl border flex items-start gap-3 text-xs ${
                        w.severity === 'error'
                          ? 'border-rose-500/20 bg-rose-500/10 text-rose-500'
                          : 'border-amber-500/20 bg-amber-500/10 text-amber-500'
                      }`}
                    >
                      <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">{w.type}</div>
                        <div className="mt-0.5 text-xs opacity-90">{w.message}</div>
                        {w.filePath && <div className="mt-1 font-mono text-[10px] opacity-75">{w.filePath}</div>}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* Modal / Drawer: Step 4 Style Review, Isolated Test, Samples & Publishing   */}
      {/* ========================================================================= */}
      {selectedStyleId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-3xl max-h-[90vh] rounded-2xl border border-[var(--cc-border-strong)] bg-[var(--cc-card)] shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-[var(--cc-border)] flex items-start justify-between gap-4 shrink-0 bg-[var(--cc-sidebar)]">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-[var(--cc-text)]">
                    {styleDetail?.name || 'Loading style...'}
                  </h2>
                  <span
                    className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      styleDetail?.status === 'PUBLISHED' || styleDetail?.status === 'published'
                        ? 'bg-[var(--cc-accent)]/20 text-[var(--cc-accent)] border border-[var(--cc-accent)]/30'
                        : styleDetail?.status === 'VERIFIED' || styleDetail?.status === 'verified'
                        ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                        : styleDetail?.status === 'TESTED' || styleDetail?.status === 'testing'
                        ? 'bg-cyan-500/10 text-cyan-500 border border-cyan-500/20'
                        : styleDetail?.status === 'FAILED_TEST' || styleDetail?.status === 'failed_test'
                        ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                        : 'bg-[var(--cc-card)] text-[var(--cc-muted)] border border-[var(--cc-border)]'
                    }`}
                  >
                    {styleDetail?.status || 'DISCOVERED'}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded bg-[var(--cc-card)] text-[var(--cc-muted)] border border-[var(--cc-border)]">
                    {styleDetail?.category || 'General'}
                  </span>
                  {styleDetail?.hashChanged && (
                    <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-amber-500/10 text-amber-500 border border-amber-500/20">
                      Hash changed, needs re-test
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--cc-muted)] mt-1.5 leading-relaxed">
                  {styleDetail?.description || 'Review metadata, attach sample previews, and run isolated test render.'}
                </p>
              </div>

              <button
                onClick={() => {
                  setSelectedStyleId(null);
                  setStyleDetail(null);
                }}
                className="p-1 rounded-lg hover:bg-[var(--cc-card)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] transition-colors"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            </div>

            {/* Section Subtabs */}
            <div className="flex items-center gap-2 px-5 py-2 border-b border-[var(--cc-border)] bg-[var(--cc-card)] text-xs shrink-0 overflow-x-auto">
              <button
                onClick={() => setStyleTab('overview')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  styleTab === 'overview'
                    ? 'bg-[var(--cc-accent)] text-white'
                    : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)]'
                }`}
              >
                Overview & Editing
              </button>
              <button
                onClick={() => setStyleTab('adapter')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
                  styleTab === 'adapter'
                    ? 'bg-[var(--cc-accent)] text-white'
                    : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)]'
                }`}
              >
                <Cpu size={13} strokeWidth={1.75} />
                <span>Adapter ({styleDetail?.adapters?.length || 0})</span>
              </button>
              <button
                onClick={() => setStyleTab('samples')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  styleTab === 'samples'
                    ? 'bg-[var(--cc-accent)] text-white'
                    : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)]'
                }`}
              >
                Sample Videos ({styleDetail?.samples?.length || 0})
              </button>
              <button
                onClick={() => setStyleTab('test')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
                  styleTab === 'test'
                    ? 'bg-[var(--cc-accent)] text-white'
                    : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)]'
                }`}
              >
                <Activity size={13} strokeWidth={1.75} />
                <span>Test Render (Dev Stub)</span>
              </button>
              <button
                onClick={() => setStyleTab('publish')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
                  styleTab === 'publish'
                    ? 'bg-[var(--cc-accent)] text-white'
                    : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)]'
                }`}
              >
                <CheckCircle2 size={13} strokeWidth={1.75} />
                <span>Publishing</span>
              </button>
            </div>

            {/* Scrollable Modal Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6 text-xs">
              {isStyleLoading ? (
                <div className="py-16 text-center text-[var(--cc-muted)]">
                  Loading style details...
                </div>
              ) : !styleDetail ? (
                <div className="py-16 text-center text-rose-500">
                  Could not load style details.
                </div>
              ) : (
                <>
                  {/* TAB 1: Overview & Editing */}
                  {styleTab === 'overview' && (
                    <div className="space-y-5">
                      {/* Form */}
                      <div className="p-4 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-4">
                        <div className="font-semibold text-xs text-[var(--cc-text)]">
                          Edit Style Metadata (Audited)
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-[var(--cc-muted)] mb-1">
                            Style Title
                          </label>
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] text-xs text-[var(--cc-text)] focus:outline-none focus:border-[var(--cc-accent)]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-[var(--cc-muted)] mb-1">
                            Category
                          </label>
                          <select
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] text-xs text-[var(--cc-text)] focus:outline-none focus:border-[var(--cc-accent)]"
                          >
                            {ALLOWED_STYLE_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-[var(--cc-muted)] mb-1">
                            Description
                          </label>
                          <textarea
                            rows={3}
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] text-xs text-[var(--cc-text)] focus:outline-none focus:border-[var(--cc-accent)] resize-none"
                          />
                        </div>

                        <div className="flex justify-end">
                          <button
                            onClick={handleSaveStyleEdits}
                            disabled={isSavingStyle}
                            className="px-4 py-1.5 rounded-lg bg-[var(--cc-accent)] text-white text-xs font-medium hover:brightness-110 transition-all disabled:opacity-50 shadow-sm"
                          >
                            {isSavingStyle ? 'Saving changes...' : 'Save Changes'}
                          </button>
                        </div>
                      </div>

                      {/* Capabilities */}
                      <div>
                        <div className="font-medium text-[var(--cc-text)] mb-2 flex items-center gap-1.5">
                          <Sparkles size={13} className="text-[var(--cc-accent)]" />
                          <span>Discovered Capabilities</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(styleDetail.capabilities || []).map((c: string, i: number) => (
                            <span
                              key={i}
                              className="px-2.5 py-1 rounded-lg bg-[var(--cc-sidebar)] border border-[var(--cc-border)] text-[var(--cc-text)] text-[11px]"
                            >
                              {c}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Evidence */}
                      <div>
                        <div className="font-medium text-[var(--cc-text)] mb-2 flex items-center gap-1.5">
                          <ShieldCheck size={14} className="text-emerald-500" />
                          <span>Verified Evidence in Package</span>
                        </div>
                        {(!styleDetail.evidence || styleDetail.evidence.length === 0) ? (
                          <p className="text-xs text-[var(--cc-muted)]">No verified code pointers extracted.</p>
                        ) : (
                          <div className="space-y-3">
                            {styleDetail.evidence.map((ev: any, i: number) => (
                              <div
                                key={i}
                                className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] p-3 space-y-2"
                              >
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-medium text-[var(--cc-text)]">{ev.pointer}</span>
                                  <span className="font-mono text-[var(--cc-muted)] text-[10px]">
                                    {ev.filePath}:{ev.lineStart}-{ev.lineEnd}
                                  </span>
                                </div>
                                {ev.description && (
                                  <p className="text-[11px] text-[var(--cc-muted)]">{ev.description}</p>
                                )}
                                {ev.snippet && (
                                  <pre className="p-2.5 rounded-lg bg-[var(--cc-code-bg)] border border-[var(--cc-border)] font-mono text-[11px] text-[var(--cc-text)] overflow-x-auto whitespace-pre-wrap">
                                    {ev.snippet}
                                  </pre>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB: Style Adapter */}
                  {styleTab === 'adapter' && (
                    <div className="space-y-5">
                      <div className="p-4 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-semibold text-xs text-[var(--cc-text)] flex items-center gap-2">
                              <Cpu size={14} className="text-[var(--cc-accent)]" />
                              <span>Style Adapter Specification</span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--cc-card)] border border-[var(--cc-border)] text-[var(--cc-text)]">
                                Tier {styleDetail.currentAdapter?.tier || 'A'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                                v{styleDetail.currentAdapter?.version || 1}
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--cc-muted)] mt-1">
                              Deterministic schema-validated adapter for animation rendering. Capabilities without evidence are dropped.
                            </p>
                          </div>

                          <button
                            onClick={handleBuildAdapter}
                            disabled={isBuildingAdapter}
                            className="px-3 py-1.5 rounded-lg bg-[var(--cc-accent)] text-white text-xs font-medium hover:brightness-110 transition-all disabled:opacity-40 shadow-sm flex items-center gap-1.5"
                          >
                            <RefreshCw size={12} className={isBuildingAdapter ? 'animate-spin' : ''} />
                            <span>{isBuildingAdapter ? 'Compiling...' : `Build Adapter (v${(styleDetail.adapters?.length || 0) + 1})`}</span>
                          </button>
                        </div>

                        {/* Hash details */}
                        {styleDetail.currentAdapter && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                            <div className="p-2.5 rounded-lg bg-[var(--cc-card)] border border-[var(--cc-border)]">
                              <span className="text-[var(--cc-muted)] block text-[10px] uppercase font-sans font-semibold">Adapter Hash</span>
                              <span className="text-[var(--cc-text)] select-all">{styleDetail.currentAdapter.adapter_hash}</span>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[var(--cc-card)] border border-[var(--cc-border)]">
                              <span className="text-[var(--cc-muted)] block text-[10px] uppercase font-sans font-semibold">Package Hash</span>
                              <span className="text-[var(--cc-text)] select-all">{styleDetail.currentAdapter.package_hash}</span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Structured View & Version Diff */}
                      {styleDetail.currentAdapter ? (
                        <div className="space-y-4">
                          {/* Version selector */}
                          {(styleDetail.adapters || []).length > 1 && (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-[var(--cc-muted)] font-medium">Versions:</span>
                              {(styleDetail.adapters || []).map((adp: any) => (
                                <button
                                  key={adp.id}
                                  onClick={() => handleSelectAdapter(adp.id)}
                                  className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                                    (selectedAdapterId || styleDetail.currentAdapter.id) === adp.id
                                      ? 'bg-[var(--cc-accent)] text-white'
                                      : 'bg-[var(--cc-sidebar)] border border-[var(--cc-border)] text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
                                  }`}
                                >
                                  v{adp.version} ({adp.adapter_hash.slice(0, 8)})
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Version Diff Panel if exists */}
                          {adapterDiffData && adapterDiffData.length > 0 && (
                            <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 space-y-2">
                              <div className="font-semibold text-xs text-amber-500">
                                Adapter Version Diff
                              </div>
                              <div className="space-y-1 text-[11px] font-mono">
                                {adapterDiffData.map((d: any, idx: number) => (
                                  <div key={idx} className="flex items-start gap-2">
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold ${
                                      d.kind === 'added' ? 'bg-emerald-500/20 text-emerald-400' :
                                      d.kind === 'removed' ? 'bg-rose-500/20 text-rose-400' :
                                      'bg-amber-500/20 text-amber-400'
                                    }`}>
                                      {d.kind}
                                    </span>
                                    <span className="font-semibold text-[var(--cc-text)]">{d.field}:</span>
                                    <span className="text-[var(--cc-muted)] truncate max-w-md">
                                      {JSON.stringify(d.newValue ?? d.oldValue)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Structured Definition */}
                          <div>
                            <div className="text-[11px] font-medium text-[var(--cc-muted)] mb-1.5">
                              Schema Definition (Read-Only)
                            </div>
                            <pre className="p-3 rounded-xl bg-[var(--cc-code-bg)] border border-[var(--cc-border)] font-mono text-[11px] text-[var(--cc-text)] max-h-72 overflow-y-auto whitespace-pre-wrap">
                              {JSON.stringify(styleDetail.currentAdapter.definition || {}, null, 2)}
                            </pre>
                          </div>
                        </div>
                      ) : (
                        <div className="p-8 rounded-xl border border-dashed border-[var(--cc-border)] text-center text-[var(--cc-muted)] space-y-2">
                          <p>No adapter compiled for this style yet.</p>
                          <button
                            onClick={handleBuildAdapter}
                            disabled={isBuildingAdapter}
                            className="px-4 py-1.5 rounded-lg bg-[var(--cc-accent)] text-white text-xs font-medium hover:brightness-110 shadow-sm"
                          >
                            Build Initial Adapter (v1)
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 2: Sample Videos */}
                  {styleTab === 'samples' && (
                    <div className="space-y-6">
                      {/* Upload Box */}
                      <div className="p-4 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-3">
                        <div className="font-semibold text-xs text-[var(--cc-text)] flex items-center gap-2">
                          <Film size={15} className="text-[var(--cc-accent)]" />
                          <span>Attach 9:16 Preview Video (MP4, H.264, max 60s, max 50MB)</span>
                        </div>

                        <label className="flex items-center gap-2 text-[11px] text-[var(--cc-muted)] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={sampleRightsConfirmed}
                            onChange={(e) => setSampleRightsConfirmed(e.target.checked)}
                            className="rounded border-[var(--cc-border)] text-[var(--cc-accent)] focus:ring-0"
                          />
                          <span>I confirm that I hold the copyright or license to use this video as a preview.</span>
                        </label>

                        <div className="flex items-center gap-3">
                          <input
                            ref={sampleFileInputRef}
                            type="file"
                            accept="video/mp4"
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files && e.target.files[0]) {
                                handleUploadSample(e.target.files[0]);
                              }
                            }}
                          />
                          <button
                            onClick={() => sampleFileInputRef.current?.click()}
                            disabled={!sampleRightsConfirmed || isUploadingSample}
                            className="px-4 py-1.5 rounded-lg bg-[var(--cc-accent)] text-white text-xs font-medium hover:brightness-110 transition-all disabled:opacity-40 shadow-sm flex items-center gap-2"
                          >
                            <UploadCloud size={14} />
                            <span>{isUploadingSample ? 'Probing & Processing...' : 'Select 9:16 Video'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Samples List */}
                      <div>
                        <div className="font-semibold text-xs text-[var(--cc-text)] mb-3">
                          Attached Sample Videos ({styleDetail.samples?.length || 0})
                        </div>

                        {(!styleDetail.samples || styleDetail.samples.length === 0) ? (
                          <div className="p-8 text-center rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)]">
                            <Film size={28} className="mx-auto text-[var(--cc-muted)] mb-2 opacity-50" />
                            <p className="text-xs text-[var(--cc-muted)]">No preview videos attached yet. Attach at least one 9:16 video before publishing.</p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                            {styleDetail.samples.map((s: any) => (
                              <div
                                key={s.id}
                                className="relative rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] overflow-hidden flex flex-col group"
                                onMouseEnter={() => setHoveredSampleId(s.id)}
                                onMouseLeave={() => setHoveredSampleId(null)}
                              >
                                {/* Video Aspect Ratio 9:16 Container */}
                                <div className="relative aspect-[9/16] bg-black overflow-hidden flex items-center justify-center">
                                  {hoveredSampleId === s.id && s.previewUrl ? (
                                    <video
                                      src={s.previewUrl}
                                      autoPlay
                                      loop
                                      muted
                                      playsInline
                                      className="w-full h-full object-cover"
                                    />
                                  ) : s.posterUrl ? (
                                    <img
                                      src={s.posterUrl}
                                      alt="Preview Poster"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Film size={32} className="text-white/30" />
                                  )}

                                  {/* Primary Badge */}
                                  {s.isPrimary && (
                                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[var(--cc-accent)] text-white text-[10px] font-bold flex items-center gap-1 shadow-md">
                                      <Star size={10} fill="currentColor" />
                                      <span>Primary</span>
                                    </div>
                                  )}

                                  {/* Metrics Overlay */}
                                  <div className="absolute bottom-2 left-2 right-2 px-2 py-1 rounded bg-black/60 backdrop-blur-xs text-[10px] text-white/80 flex items-center justify-between">
                                    <span>{s.width}x{s.height}</span>
                                    <span>{s.duration?.toFixed(1)}s</span>
                                  </div>
                                </div>

                                {/* Controls */}
                                <div className="p-3 border-t border-[var(--cc-border)] flex items-center justify-between">
                                  {!s.isPrimary ? (
                                    <button
                                      onClick={() => handleSetPrimarySample(s.id)}
                                      className="text-[11px] text-[var(--cc-accent)] hover:underline font-medium"
                                    >
                                      Make Primary
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-[var(--cc-muted)] font-medium">Default Card</span>
                                  )}

                                  <button
                                    onClick={() => handleDeleteSample(s.id)}
                                    className="p-1 rounded text-rose-500 hover:bg-rose-500/10 transition-colors"
                                    title="Delete preview"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 3: Test Render (Dev Stub) */}
                  {styleTab === 'test' && (
                    <div className="space-y-6">
                      {/* Isolation Line */}
                      <div className="p-3 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <Shield size={14} className={styleDetail.testRuns?.[0]?.isolationType === 'container' ? 'text-emerald-500' : 'text-amber-500'} />
                          <span className="text-[var(--cc-muted)]">Isolation:</span>
                          <span className="font-medium text-[var(--cc-text)] font-mono text-[11px]">
                            {styleDetail.testRuns?.[0]?.isolationType === 'container'
                              ? `${styleDetail.testRuns[0].runtime || 'docker-runc'} (${styleDetail.testRuns[0].imageDigest?.slice(0, 19) || 'sha256:...'})`
                              : styleDetail.testEnvironmentInfo?.isIsolatedContainerAvailable
                              ? 'Dev stub, not verified'
                              : 'Test environment unavailable'}
                          </span>
                        </div>
                        {styleDetail.currentAdapter && (
                          <span className="font-mono text-[11px] text-[var(--cc-muted)]">
                            Adapter: {styleDetail.currentAdapter.adapter_hash.slice(0, 8)}
                          </span>
                        )}
                      </div>

                      {/* Notice Banner */}
                      <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-xs text-[var(--cc-text)] space-y-1">
                        <div className="flex items-center gap-2 font-semibold text-amber-500">
                          <AlertTriangle size={15} />
                          <span>Dev stub: does not test the uploaded package</span>
                        </div>
                        <p className="text-[11px] text-[var(--cc-muted)] leading-relaxed">
                          This local stub runs pre-built reference frames through automated output QA checks. It does not execute the uploaded package and does not change the style's status. Authentic verification requires an isolated container (Test environment unavailable).
                        </p>
                      </div>

                      {/* Action & Progress */}
                      <div className="p-4 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] flex items-center justify-between gap-4">
                        <div>
                          <div className="font-semibold text-xs text-[var(--cc-text)]">
                            Isolated Style Test Render
                          </div>
                          <p className="text-[11px] text-[var(--cc-muted)] mt-0.5">
                            Renders a 1.5s 9:16 vertical sequence and verifies output stream metrics.
                          </p>
                        </div>

                        {isRunningTest ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono text-[var(--cc-accent)] animate-pulse">
                              {testPhase === 'preparing' && 'Preparing timeline...'}
                              {testPhase === 'rendering' && 'Rendering frames & video...'}
                              {testPhase === 'checking' && 'Running QA checks...'}
                            </span>
                            <button
                              onClick={handleCancelTest}
                              className="px-3 py-1.5 rounded-lg border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 text-xs font-medium"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={handleRunTest}
                            className="px-4 py-2 rounded-lg bg-[var(--cc-accent)] text-white text-xs font-semibold hover:brightness-110 transition-all shadow-sm flex items-center gap-2"
                          >
                            <Play size={13} fill="currentColor" />
                            <span>Run Test Render (Dev Stub)</span>
                          </button>
                        )}
                      </div>

                      {/* Latest Test Result */}
                      {styleDetail.testRuns && styleDetail.testRuns.length > 0 && (
                        <div className="space-y-4">
                          <div className="font-semibold text-xs text-[var(--cc-text)] flex items-center justify-between">
                            <span>Latest Output QA Check Report</span>
                            <span className="text-[11px] font-mono text-[var(--cc-muted)]">
                              Duration: {(styleDetail.testRuns[0].durationMs / 1000).toFixed(1)}s
                            </span>
                          </div>

                          {/* Check Chips */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(styleDetail.testRuns[0].checksReport?.checks || []).map((chk: any, idx: number) => (
                              <div
                                key={idx}
                                className={`p-2.5 rounded-lg border flex items-center justify-between text-xs ${
                                  chk.passed
                                    ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-500'
                                    : 'border-rose-500/20 bg-rose-500/5 text-rose-500'
                                }`}
                              >
                                <span className="font-medium text-[var(--cc-text)]">{chk.label}</span>
                                <span className="font-mono text-[10px]">{chk.passed ? 'PASS' : 'FAIL'}</span>
                              </div>
                            ))}
                          </div>

                          {/* Log Viewer */}
                          <div>
                            <div className="text-[11px] font-medium text-[var(--cc-muted)] mb-1 flex items-center gap-1.5">
                              <Terminal size={13} />
                              <span>Execution Telemetry & Scrubbed Logs</span>
                            </div>
                            <pre className="p-3 rounded-xl bg-[var(--cc-code-bg)] border border-[var(--cc-border)] font-mono text-[11px] text-[var(--cc-text)] max-h-48 overflow-y-auto whitespace-pre-wrap">
                              {styleDetail.testRuns[0].checksReport
                                ? `[DEV STUB] Style test run ${styleDetail.testRuns[0].id} executed.\n` +
                                  `Status: ${styleDetail.testRuns[0].status.toUpperCase()}\n` +
                                  `All output QA checks evaluated.`
                                : 'No logs recorded.'}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 4: Publishing & Pre-Publish Checklist */}
                  {styleTab === 'publish' && (
                    <div className="space-y-6">
                      <div className="p-4 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] space-y-4">
                        <div className="font-semibold text-xs text-[var(--cc-text)]">
                          Pre-Publish Verification Checklist
                        </div>

                        <div className="space-y-2.5">
                          {/* Item 1: Isolated Verification */}
                          <div className="flex items-start gap-3 p-3 rounded-lg bg-[var(--cc-card)] border border-[var(--cc-border)]">
                            {styleDetail.status === 'VERIFIED' ? (
                              <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                            ) : (
                              <Ban size={16} className="text-amber-500 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <div className="font-medium text-xs text-[var(--cc-text)]">
                                Authentic Isolated Verification
                              </div>
                              <div className="text-[11px] text-[var(--cc-muted)] mt-0.5">
                                {styleDetail.status === 'VERIFIED'
                                  ? 'Verified in isolated container with passing QA checks.'
                                  : 'Test environment unavailable. Dev stub cannot produce VERIFIED status.'}
                              </div>
                            </div>
                          </div>

                          {/* Item 2: Primary 9:16 Sample */}
                          <div className="flex items-start gap-3 p-3 rounded-lg bg-[var(--cc-card)] border border-[var(--cc-border)]">
                            {styleDetail.prePublishValidation?.checklist?.primarySample ? (
                              <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                            ) : (
                              <Ban size={16} className="text-rose-500 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <div className="font-medium text-xs text-[var(--cc-text)]">
                                Primary 9:16 Preview Video
                              </div>
                              <div className="text-[11px] text-[var(--cc-muted)] mt-0.5">
                                {styleDetail.prePublishValidation?.checklist?.primarySample
                                  ? 'Approved 9:16 vertical preview video with copyright confirmed.'
                                  : 'Missing primary 9:16 preview video with copyright confirmed.'}
                              </div>
                            </div>
                          </div>

                          {/* Item 3: Title & Description */}
                          <div className="flex items-start gap-3 p-3 rounded-lg bg-[var(--cc-card)] border border-[var(--cc-border)]">
                            {styleDetail.prePublishValidation?.checklist?.titleAndDesc ? (
                              <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                            ) : (
                              <Ban size={16} className="text-rose-500 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <div className="font-medium text-xs text-[var(--cc-text)]">
                                Title & Creator Description
                              </div>
                              <div className="text-[11px] text-[var(--cc-muted)] mt-0.5">
                                {styleDetail.prePublishValidation?.checklist?.titleAndDesc
                                  ? 'Non-empty creator title and description present.'
                                  : 'Title and description are required.'}
                              </div>
                            </div>
                          </div>

                          {/* Item 4: Dependencies */}
                          <div className="flex items-start gap-3 p-3 rounded-lg bg-[var(--cc-card)] border border-[var(--cc-border)]">
                            {styleDetail.prePublishValidation?.checklist?.dependencies ? (
                              <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                            ) : (
                              <Ban size={16} className="text-rose-500 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <div className="font-medium text-xs text-[var(--cc-text)]">
                                Verified Dependencies
                              </div>
                              <div className="text-[11px] text-[var(--cc-muted)] mt-0.5">
                                {styleDetail.prePublishValidation?.checklist?.dependencies
                                  ? 'All declared dependencies are verified.'
                                  : 'All declared dependencies must be verified first.'}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="pt-2 flex items-center justify-between">
                          {styleDetail.status === 'PUBLISHED' || styleDetail.status === 'published' ? (
                            <button
                              onClick={handleUnpublish}
                              className="px-4 py-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 hover:bg-rose-500/20 text-xs font-semibold transition-colors"
                            >
                              Unpublish from Catalog
                            </button>
                          ) : (
                            <button
                              onClick={handlePublish}
                              disabled={!styleDetail.prePublishValidation?.ok}
                              title={
                                !styleDetail.prePublishValidation?.ok
                                  ? `Blocked: ${styleDetail.prePublishValidation?.missing?.join('; ')}`
                                  : 'Publish style'
                              }
                              className="px-5 py-2 rounded-lg bg-[var(--cc-accent)] text-white text-xs font-semibold hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
                            >
                              Publish to Catalog
                            </button>
                          )}

                          <span className="text-[11px] text-[var(--cc-muted)]">
                            {styleDetail.status === 'PUBLISHED'
                              ? 'Currently visible in creator catalog'
                              : 'Hidden from creator catalog'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-[var(--cc-border)] bg-[var(--cc-sidebar)] flex items-center justify-between shrink-0">
              <span className="text-[11px] text-[var(--cc-muted)]">
                Step 4: Style Review, Sample Videos & Test Rendering.
              </span>
              <button
                onClick={() => {
                  setSelectedStyleId(null);
                  setStyleDetail(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-[var(--cc-card)] border border-[var(--cc-border)] text-xs text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
