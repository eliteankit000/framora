import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Plus,
  ArrowUp,
  Square,
  Upload,
  Sparkles,
  ScanSearch,
  ChevronDown,
  X,
  Check,
  ShieldCheck,
  Zap,
  ListTodo,
  Wand2,
  Smartphone,
  Square as SquareIcon,
  Monitor,
  Scissors,
  Film,
  Music,
  Image as ImageIcon,
  Search,
  Play,
  HelpCircle,
  FileText,
  AlertCircle,
  RotateCw,
  Sliders,
} from 'lucide-react';
import {
  Attachment,
  EditMode,
  ModelOption,
  AspectRatio,
  AnimationStylePreset,
  StyleCategory,
  ComposerMode,
  ComposerModeAccessState,
  ApiComposerWorkspaceMode,
  EditAssetRole,
  fromApiComposerMode,
  toApiComposerMode,
} from '../types';
import { ANIMATION_STYLES, STYLE_CATEGORIES } from '../animationStyles';
import { SlashMenu, SLASH_COMMANDS, MENTION_FILES } from './SlashMenu';
import { ComposerPortal } from './ComposerPortal';
import { ComposerModeSelector } from './ComposerModeSelector';
import { EditMediaUploadPanel, type EditUploadCategoryOption } from './EditMediaUploadPanel';
import { ReverseReferenceUploadControl, type ReSourceRole } from './ReverseReferenceUploadControl';
import { editStudioApi, publicStylesApi, storageApi, workspaceApi } from '../../lib/api';
import { reverseEngineeringApi } from '../../lib/reverse-engineering-api';

export type ComposerWorkspaceMode = ApiComposerWorkspaceMode;

interface ComposerProps {
  conversationId?: string;
  projectId?: string;
  initialStyleId?: string | null;
  initialAspectRatio?: AspectRatio;
  composerMode?: ComposerWorkspaceMode;
  onChangeComposerMode?: (mode: ComposerWorkspaceMode) => void;
  createModeAuthorized?: boolean;
  editModeAuthorized?: boolean;
  reverseEngineeringModeAuthorized?: boolean;
  createModeAccess?: ComposerModeAccessState;
  editModeAccess?: ComposerModeAccessState;
  reverseEngineeringModeAccess?: ComposerModeAccessState;
  composerModesLoading?: boolean;
  onOpenCreateStudio?: () => void;
  onOpenEditStudio?: () => void;
  onOpenReLab?: () => void;
  onReJobCreated?: (jobId: string | null, setId: string | null) => void;
  editSelectionLabel?: string | null;
  onSendMessage: (
    text: string,
    attachments: Attachment[],
    format?: {
      aspectRatio: AspectRatio;
      animationStyle?: string;
      visualMode?: string;
      editingMode?: boolean;
      sourceVideo?: Attachment;
      composerMode?: ComposerWorkspaceMode;
      attachmentRoles?: Record<string, EditAssetRole>;
    }
  ) => void;
  onStopStreaming?: () => void;
  isStreaming?: boolean;
  models: ModelOption[];
  selectedModel: ModelOption;
  onSelectModel: (model: ModelOption) => void;
  editMode: EditMode;
  onChangeEditMode: (mode: EditMode) => void;
  placeholder?: string;
  isEditingMode?: boolean;
  onToggleEditingMode?: (enabled: boolean) => void;
}

const UPLOAD_LIMITS: Record<string, number> = {
  script: 1 * 1024 * 1024, // 1MB
  voiceover: 50 * 1024 * 1024, // 50MB
  broll: 150 * 1024 * 1024, // 150MB
  reference_video: 150 * 1024 * 1024, // 150MB
  reference_image: 25 * 1024 * 1024, // 25MB
  other: 50 * 1024 * 1024, // 50MB
};

const AUTO_STYLE: AnimationStylePreset = {
  id: 'auto',
  title: 'Auto (AI picks the best style)',
  category: 'all',
  categoryLabel: 'Smart',
  description: 'FRAMORA chooses the optimal motion style based on your script and assets.',
  gradient: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
  tags: ['Dynamic', 'Tone-matching', 'Auto-scene'],
};

function getDeterministicGradient(id: string, category?: string): string {
  const gradients: Record<string, string> = {
    typography: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)',
    cinematic: 'linear-gradient(135deg, #09090b 0%, #1c1917 50%, #292524 100%)',
    cartoon: 'linear-gradient(135deg, #1e293b 0%, #0369a1 50%, #0284c7 100%)',
    '3d': 'linear-gradient(135deg, #2e1065 0%, #581c87 50%, #7e22ce 100%)',
    retro: 'linear-gradient(135deg, #451a03 0%, #78350f 50%, #9a3412 100%)',
    minimal: 'linear-gradient(135deg, #18181b 0%, #27272a 50%, #3f3f46 100%)',
  };
  if (category && gradients[category.toLowerCase()]) {
    return gradients[category.toLowerCase()];
  }
  return 'linear-gradient(135deg, #111827 0%, #1f2937 50%, #374151 100%)';
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const Composer: React.FC<ComposerProps> = ({
  conversationId,
  projectId,
  initialStyleId,
  initialAspectRatio,
  composerMode = 'create',
  onChangeComposerMode,
  createModeAuthorized = false,
  editModeAuthorized = false,
  reverseEngineeringModeAuthorized = false,
  createModeAccess,
  editModeAccess,
  reverseEngineeringModeAccess,
  composerModesLoading = false,
  onOpenCreateStudio,
  onOpenEditStudio,
  onOpenReLab,
  onReJobCreated,
  editSelectionLabel = null,
  onSendMessage,
  onStopStreaming,
  isStreaming = false,
  models,
  selectedModel,
  onSelectModel,
  editMode,
  onChangeEditMode,
  placeholder = 'Describe your video, or paste your voice-over script...',
  isEditingMode = false,
  onToggleEditingMode,
}) => {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Ratio selector state
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(initialAspectRatio || '9:16');
  const [ratioPopoverOpen, setRatioPopoverOpen] = useState(false);
  const [ratioFocusedIdx, setRatioFocusedIdx] = useState(0);
  const [styleFocusedIdx, setStyleFocusedIdx] = useState(0);

  const handleStyleKeyDown = (e: React.KeyboardEvent) => {
    if (!stylePanelOpen || filteredStyles.length === 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      setStyleFocusedIdx((prev) => (prev + 1) % filteredStyles.length);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      setStyleFocusedIdx((prev) => (prev - 1 + filteredStyles.length) % filteredStyles.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = filteredStyles[styleFocusedIdx];
      if (chosen) handleSelectStyle(chosen);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setStylePanelOpen(false);
    }
  };

  // Animation style catalog & selection
  const [stylesCatalog, setStylesCatalog] = useState<AnimationStylePreset[]>([AUTO_STYLE, ...ANIMATION_STYLES.slice(1)]);
  const [loadingStyles, setLoadingStyles] = useState(false);
  const [stylesError, setStylesError] = useState<string | null>(null);
  const [selectedStyleId, setSelectedStyleId] = useState<string>(initialStyleId || 'kinetic-typography');
  const [styleUnavailableWarning, setStyleUnavailableWarning] = useState(false);
  const [stylePanelOpen, setStylePanelOpen] = useState(false);
  const [styleCategory, setStyleCategory] = useState<StyleCategory>('all');
  const [styleSearchQuery, setStyleSearchQuery] = useState('');
  const [hoveredStyleId, setHoveredStyleId] = useState<string | null>(null);
  const [activeHoverVideoId, setActiveHoverVideoId] = useState<string | null>(null);
  const [videoErrors, setVideoErrors] = useState<Record<string, boolean>>({});
  const [justSelectedStyle, setJustSelectedStyle] = useState(false);

  // Visual Mode (custom | user_selected | hybrid)
  const [visualMode, setVisualMode] = useState<'custom' | 'user_selected' | 'hybrid'>('custom');

  // Editing mode toggle
  const [editingMode, setEditingMode] = useState<boolean>(isEditingMode);

  // Floating menus & inline Edit upload drawer state
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [editUploadPanelOpen, setEditUploadPanelOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<Attachment | null>(null);

  // Isolated Reverse Engineering multi-video reference state (never carries into Create/Edit modes)
  const [reRefs, setReRefs] = useState<Array<{ attachment: Attachment; role: ReSourceRole }>>([]);
  const [reRightsConfirmed, setReRightsConfirmed] = useState(false);
  const [reAnalyzing, setReAnalyzing] = useState(false);

  // Strictly three operating modes ('create' | 'edit' | 'reverse_engineering') with synchronous ref-backed submit guarantee
  const resolvedCreateAccess: ComposerModeAccessState = createModeAccess ?? {
    authorized: Boolean(createModeAuthorized),
  };
  const resolvedEditAccess: ComposerModeAccessState = editModeAccess ?? {
    authorized: Boolean(editModeAuthorized),
  };
  const resolvedReAccess: ComposerModeAccessState = reverseEngineeringModeAccess ?? {
    authorized: Boolean(reverseEngineeringModeAuthorized),
  };
  const rawUiMode = fromApiComposerMode(composerMode);
  const activeUiMode: ComposerMode =
    rawUiMode === 'reverse_engineering' && resolvedReAccess.authorized
      ? 'reverse_engineering'
      : rawUiMode === 'edit' && resolvedEditAccess.authorized
        ? 'edit'
        : rawUiMode === 'create' && resolvedCreateAccess.authorized
          ? 'create'
          : resolvedCreateAccess.authorized
            ? 'create'
            : resolvedEditAccess.authorized
              ? 'edit'
              : resolvedReAccess.authorized
                ? 'reverse_engineering'
                : rawUiMode;
  const composerModeRef = useRef<ComposerMode>(activeUiMode);

  useEffect(() => {
    composerModeRef.current = activeUiMode;
  }, [activeUiMode]);

  const handleSelectWorkspaceMode = useCallback(
    (nextMode: ComposerMode) => {
      if (nextMode === 'create' && !resolvedCreateAccess.authorized) return;
      if (nextMode === 'edit' && !resolvedEditAccess.authorized) return;
      if (nextMode === 'reverse_engineering' && !resolvedReAccess.authorized) return;
      composerModeRef.current = nextMode;
      onChangeComposerMode?.(toApiComposerMode(nextMode));
    },
    [
      onChangeComposerMode,
      resolvedCreateAccess.authorized,
      resolvedEditAccess.authorized,
      resolvedReAccess.authorized,
    ],
  );

  // Slash / Mention menu state
  const [slashMenuMode, setSlashMenuMode] = useState<'slash' | 'mention' | null>(null);
  const [slashQuery, setSlashQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Refs
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const attachButtonRef = useRef<HTMLButtonElement>(null);
  const modeButtonRef = useRef<HTMLButtonElement>(null);
  const ratioButtonRef = useRef<HTMLButtonElement>(null);
  const ratioPopoverRef = useRef<HTMLDivElement>(null);
  const stylePanelRef = useRef<HTMLDivElement>(null);
  const styleButtonRef = useRef<HTMLButtonElement>(null);

  // File Inputs for multi-kind upload
  const scriptInputRef = useRef<HTMLInputElement>(null);
  const voiceoverInputRef = useRef<HTMLInputElement>(null);
  const brollInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const refVideoInputRef = useRef<HTMLInputElement>(null);

  // Video element refs for hover preview lifecycle
  const videoRefs = useRef<Record<string, HTMLVideoElement>>({});

  // Sync external props
  useEffect(() => {
    if (isEditingMode !== undefined) {
      setEditingMode(isEditingMode);
    }
  }, [isEditingMode]);

  useEffect(() => {
    if (initialAspectRatio) {
      setAspectRatio(initialAspectRatio);
    }
  }, [initialAspectRatio]);

  // Fetch Published Animation Styles
  const fetchPublishedStyles = useCallback(async () => {
    setLoadingStyles(true);
    setStylesError(null);
    try {
      const res = await publicStylesApi.getPublishedStyles();
      const rawStyles = res.styles || [];

      if (rawStyles.length === 0) {
        // Fallback to built-in presets with no notice (0 published styles is normal and not an error)
        setStylesCatalog([AUTO_STYLE, ...ANIMATION_STYLES.slice(1)]);
        setStylesError(null);
      } else {
        const publishedPresets: AnimationStylePreset[] = rawStyles.map((s: any) => ({
          id: s.id,
          title: s.name,
          category: (s.category || 'all') as StyleCategory,
          categoryLabel: s.category ? s.category.charAt(0).toUpperCase() + s.category.slice(1) : 'General',
          sampleVideoUrl: s.previewVideo?.previewUrl || s.previewVideo?.videoUrl,
          posterUrl: s.previewVideo?.posterUrl,
          description: s.description || 'Verified animation skill renderer.',
          gradient: getDeterministicGradient(s.id, s.category),
          tags: s.capabilities || [],
        }));

        const showBuiltins = Boolean(res.showBuiltinStyles);
        if (showBuiltins) {
          setStylesCatalog([AUTO_STYLE, ...publishedPresets, ...ANIMATION_STYLES.slice(1)]);
        } else {
          setStylesCatalog([AUTO_STYLE, ...publishedPresets]);
        }
        setStylesError(null);
      }
    } catch {
      // In case of real request failure, fall back to built-ins and note the quiet error
      setStylesCatalog([AUTO_STYLE, ...ANIMATION_STYLES.slice(1)]);
      setStylesError("Couldn't load styles right now. Showing the built-in set.");
    } finally {
      setLoadingStyles(false);
    }
  }, []);

  useEffect(() => {
    fetchPublishedStyles();
  }, [fetchPublishedStyles]);

  // Validate initialStyleId against catalog once loaded
  useEffect(() => {
    if (initialStyleId) {
      const match = stylesCatalog.find((s) => s.id === initialStyleId);
      if (match) {
        setSelectedStyleId(match.id);
        setStyleUnavailableWarning(false);
      } else if (initialStyleId === 'auto') {
        setSelectedStyleId('auto');
        setStyleUnavailableWarning(false);
      } else {
        // Style was unpublished or deleted
        setStyleUnavailableWarning(true);
      }
    }
  }, [initialStyleId, stylesCatalog]);

  // Selected animation style object
  const selectedStyle =
    stylesCatalog.find((s) => s.id === selectedStyleId) ||
    stylesCatalog.find((s) => s.id === 'auto') ||
    AUTO_STYLE;

  // Auto-grow textarea height
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const newHeight = Math.min(Math.max(el.scrollHeight, 48), 220);
    el.style.height = `${newHeight}px`;
  }, [text]);

  // Pause all videos when style panel closes
  useEffect(() => {
    if (!stylePanelOpen) {
      Object.values(videoRefs.current).forEach((v) => {
        if (v) {
          v.pause();
          v.currentTime = 0;
        }
      });
      setActiveHoverVideoId(null);
      setHoveredStyleId(null);
    }
  }, [stylePanelOpen]);



  // Ratio items configuration
  const RATIO_OPTIONS = [
    {
      id: '9:16' as AspectRatio,
      ratio: '9:16',
      label: 'Reels / Shorts / TikTok',
      icon: <Smartphone size={13} strokeWidth={1.75} />,
      aspectPreview: 'w-2.5 h-4',
    },
    {
      id: '1:1' as AspectRatio,
      ratio: '1:1',
      label: 'Feed post',
      icon: <SquareIcon size={12} strokeWidth={1.75} />,
      aspectPreview: 'w-3.5 h-3.5',
    },
    {
      id: '4:5' as AspectRatio,
      ratio: '4:5',
      label: 'Instagram portrait',
      icon: <Smartphone size={13} strokeWidth={1.75} />,
      aspectPreview: 'w-3 h-3.5',
    },
    {
      id: '16:9' as AspectRatio,
      ratio: '16:9',
      label: 'YouTube landscape',
      icon: <Monitor size={13} strokeWidth={1.75} />,
      aspectPreview: 'w-4 h-2.5',
    },
  ];

  const handleRatioKeyDown = (e: React.KeyboardEvent) => {
    if (!ratioPopoverOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setRatioFocusedIdx((prev) => (prev + 1) % RATIO_OPTIONS.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setRatioFocusedIdx((prev) => (prev - 1 + RATIO_OPTIONS.length) % RATIO_OPTIONS.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = RATIO_OPTIONS[ratioFocusedIdx].id;
      setAspectRatio(chosen);
      setRatioPopoverOpen(false);
      if (conversationId) {
        workspaceApi.updateConversation(conversationId, { aspectRatio: chosen }).catch(() => {});
      }
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);

    const cursor = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, cursor);

    const slashMatch = textBeforeCursor.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);
    const mentionMatch = textBeforeCursor.match(/(?:^|\s)@([a-zA-Z0-9_\-\./]*)$/);

    if (slashMatch) {
      setSlashMenuMode('slash');
      setSlashQuery(slashMatch[1]);
      setSelectedIndex(0);
    } else if (mentionMatch) {
      setSlashMenuMode('mention');
      setSlashQuery(mentionMatch[1]);
      setSelectedIndex(0);
    } else {
      setSlashMenuMode(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashMenuMode) {
      const itemsLength =
        slashMenuMode === 'slash' ? SLASH_COMMANDS.length : MENTION_FILES.length;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % itemsLength);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + itemsLength) % itemsLength);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const selected =
          slashMenuMode === 'slash'
            ? SLASH_COMMANDS[selectedIndex]
            : MENTION_FILES[selectedIndex];
        if (selected) {
          handleSelectSlashItem(selected);
        }
        return;
      }
      if (e.key === 'Escape') {
        setSlashMenuMode(null);
        return;
      }
    }

    // Shift + Tab cycles edit modes: Review -> Auto -> Storyboard
    if (e.shiftKey && e.key === 'Tab') {
      e.preventDefault();
      const modes: EditMode[] = ['ask', 'auto', 'plan'];
      const nextIdx = (modes.indexOf(editMode) + 1) % modes.length;
      onChangeEditMode(modes[nextIdx]);
      return;
    }

    // Cmd/Ctrl + Enter sends
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSelectSlashItem = (item: any) => {
    if (slashMenuMode === 'slash') {
      setText((prev) => prev.replace(/(?:^|\s)\/[a-zA-Z0-9_-]*$/, ` ${item.name} `));
    } else if (slashMenuMode === 'mention') {
      setText((prev) => prev.replace(/(?:^|\s)@[a-zA-Z0-9_\-\./]*$/, ` @${item.name} `));
    }
    setSlashMenuMode(null);
    textareaRef.current?.focus();
  };

  // Select Animation Style Preset (Single click, 200ms sparkle, debounced conversation patch)
  const handleSelectStyle = (preset: AnimationStylePreset) => {
    setSelectedStyleId(preset.id);
    setStyleUnavailableWarning(false);
    const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (!prefersReducedMotion) {
      setJustSelectedStyle(true);
      setTimeout(() => setJustSelectedStyle(false), 300);
    }

    if (conversationId) {
      workspaceApi.updateConversation(conversationId, { selectedStyleId: preset.id }).catch(() => {});
    }

    setTimeout(() => {
      setStylePanelOpen(false);
      setHoveredStyleId(null);
    }, 200);
  };

  // Video hover preview handling (Single active video, respects prefers-reduced-motion)
  const handleCardMouseEnter = (presetId: string) => {
    setHoveredStyleId(presetId);
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReducedMotion && !videoErrors[presetId]) {
      setActiveHoverVideoId(presetId);
      const v = videoRefs.current[presetId];
      if (v) {
        v.play().catch(() => {});
      }
    }
  };

  const handleCardMouseLeave = (presetId: string) => {
    if (hoveredStyleId === presetId) {
      setHoveredStyleId(null);
    }
    if (activeHoverVideoId === presetId) {
      const v = videoRefs.current[presetId];
      if (v) {
        v.pause();
        v.currentTime = 0;
      }
      setActiveHoverVideoId(null);
    }
  };

  // Toggle Editing Mode
  const handleToggleEditing = () => {
    const next = !editingMode;
    setEditingMode(next);
    if (onToggleEditingMode) {
      onToggleEditingMode(next);
    }
  };

  // Visual mode change
  const handleVisualModeChange = (mode: 'custom' | 'user_selected' | 'hybrid') => {
    setVisualMode(mode);
    if (conversationId) {
      workspaceApi.updateConversation(conversationId, { visualMode: mode }).catch(() => {});
    }
  };

  // Multi-kind file upload & Edit category mapping
  const detectKind = (f: File): 'script' | 'voiceover' | 'broll' | 'reference_image' | 'other' => {
    const name = f.name.toLowerCase();
    const type = f.type.toLowerCase();
    if (name.endsWith('.txt') || name.endsWith('.md') || type === 'text/plain' || type === 'text/markdown') {
      return 'script';
    }
    if (name.endsWith('.srt') || name.endsWith('.vtt') || name.endsWith('.svg')) {
      return 'other';
    }
    if (type.startsWith('audio/') || name.match(/\.(mp3|wav|aac|m4a|flac|ogg)$/)) {
      return 'voiceover';
    }
    if (type.startsWith('video/') || name.match(/\.(mp4|mov|webm|mkv)$/)) {
      return 'broll';
    }
    if (type.startsWith('image/') || name.match(/\.(jpg|jpeg|png|webp)$/)) {
      return 'reference_image';
    }
    return 'other';
  };

  const defaultEditRoleForKind = (
    kind: 'script' | 'voiceover' | 'broll' | 'reference_video' | 'reference_image' | 'other',
  ): EditAssetRole => {
    if (kind === 'reference_video') return 'reference_video';
    if (kind === 'reference_image') return 'image_graphic';
    if (kind === 'voiceover') return 'voiceover';
    if (kind === 'broll') return 'raw_footage';
    return 'other';
  };

  const formatFileSize = (bytes: number): string =>
    bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;

  const uploadChunksAndFinalize = async (
    tempId: string,
    file: File,
    kind: 'script' | 'voiceover' | 'broll' | 'reference_video' | 'reference_image' | 'other',
    editRole: EditAssetRole,
    abortCtrl: AbortController,
    resumeSession?: { ticketId: string; uploadUrl: string; confirmUrl: string; startOffset: number },
  ) => {
    try {
      let ticketId = resumeSession?.ticketId;
      let uploadUrl = resumeSession?.uploadUrl;
      let confirmUrl = resumeSession?.confirmUrl;
      let chunkSize = 5 * 1024 * 1024;
      let uploadedBytes = resumeSession?.startOffset ?? 0;

      if (!ticketId || !uploadUrl || !confirmUrl) {
        const intentRes = await storageApi.createUploadIntent({
          filename: file.name,
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
          kind,
          conversationId,
          projectId,
        });
        ticketId = intentRes.ticketId;
        uploadUrl = intentRes.uploadUrl;
        confirmUrl = intentRes.confirmUrl;
        chunkSize = intentRes.chunkSize || chunkSize;
        uploadedBytes = 0;

        setAttachments((prev) =>
          prev.map((a) =>
            a.id === tempId ? { ...a, ticketId, uploadUrl, confirmUrl } : a
          )
        );
      }

      while (uploadedBytes < file.size) {
        if (abortCtrl.signal.aborted) {
          throw new DOMException('Upload aborted', 'AbortError');
        }
        const start = uploadedBytes;
        const end = Math.min(start + chunkSize, file.size);
        const chunkBlob = file.slice(start, end);

        await storageApi.uploadChunk(
          uploadUrl,
          chunkBlob,
          (loadedInChunk) => {
            const currentTotal = start + loadedInChunk;
            const pct = Math.min(99, Math.round((currentTotal / file.size) * 100));
            setAttachments((prev) =>
              prev.map((a) => (a.id === tempId ? { ...a, progress: pct } : a))
            );
          },
          abortCtrl.signal,
          start,
        );

        uploadedBytes = end;
        const pct = Math.min(99, Math.round((uploadedBytes / file.size) * 100));
        setAttachments((prev) =>
          prev.map((a) => (a.id === tempId ? { ...a, progress: pct } : a))
        );
      }

      const confirmRes = await storageApi.confirmUpload(confirmUrl);
      const asset = confirmRes.asset;

      // Sync Edit Mode intake cleanly in backend when uploading inside an authorized Edit project
      if (composerModeRef.current === 'edit' && resolvedEditAccess.authorized && projectId) {
        editStudioApi.registerMedia(projectId, {
          assetId: asset.id,
          mediaRole: editRole,
          rightsConfirmed: true,
        }).catch(() => {});
      }

      if (asset.status === 'processing') {
        setAttachments((prev) =>
          prev.map((a) =>
            a.id === tempId
              ? {
                  ...a,
                  id: asset.id,
                  status: 'processing',
                  progress: 100,
                  url: asset.downloadUrl,
                  mime: asset.mime,
                  scriptText: asset.scriptText,
                }
              : a
          )
        );

        const pollInterval = setInterval(async () => {
          try {
            const probeRes = await storageApi.getAssetStatus(asset.id);
            const probed = probeRes.asset;
            if (probed.status === 'ready') {
              clearInterval(pollInterval);
              setAttachments((prev) =>
                prev.map((a) =>
                  a.id === asset.id
                    ? {
                        ...a,
                        status: 'ready',
                        duration: probed.duration ? formatDuration(probed.duration) : undefined,
                        width: probed.width,
                        height: probed.height,
                        mime: probed.mime,
                        error: undefined,
                      }
                    : a
                )
              );
            } else if (probed.status === 'rejected') {
              clearInterval(pollInterval);
              setAttachments((prev) =>
                prev.map((a) =>
                  a.id === asset.id
                    ? {
                        ...a,
                        status: 'error',
                        error: probed.error || 'Media validation failed',
                      }
                    : a
                )
              );
            }
          } catch {}
        }, 1200);

        setTimeout(() => clearInterval(pollInterval), 45000);
      } else {
        setAttachments((prev) =>
          prev.map((a) =>
            a.id === tempId
              ? {
                  ...a,
                  id: asset.id,
                  status: 'ready',
                  progress: 100,
                  duration: asset.duration ? formatDuration(asset.duration) : undefined,
                  width: asset.width,
                  height: asset.height,
                  mime: asset.mime,
                  url: asset.downloadUrl,
                  scriptText: asset.scriptText,
                }
              : a
          )
        );
      }
    } catch (err: any) {
      if (abortCtrl.signal.aborted) {
        setAttachments((prev) => prev.filter((a) => a.id !== tempId));
        return;
      }
      setAttachments((prev) =>
        prev.map((a) =>
          a.id === tempId
            ? {
                ...a,
                status: 'error',
                error: err.message || 'Upload failed',
              }
            : a
        )
      );
    }
  };

  const startUpload = async (
    file: File,
    kind: 'script' | 'voiceover' | 'broll' | 'reference_video' | 'reference_image' | 'other',
    explicitEditRole?: EditAssetRole,
    replaceAttachmentId?: string,
  ) => {
    const tempId = `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const abortCtrl = new AbortController();
    const editRole = explicitEditRole || defaultEditRoleForKind(kind);

    let attType: Attachment['type'] = 'file';
    if (kind === 'script') attType = 'script';
    else if (kind === 'voiceover') attType = 'audio';
    else if (kind === 'broll' || kind === 'reference_video') attType = 'video';
    else if (kind === 'reference_image') attType = 'image';

    const newAttachment: Attachment = {
      id: tempId,
      name: file.name,
      size: formatFileSize(file.size),
      type: attType,
      kind,
      editRole,
      rawFile: file,
      mime: file.type || undefined,
      status: 'uploading',
      progress: 0,
      abortController: abortCtrl,
    };

    if (replaceAttachmentId) {
      setAttachments((prev) => {
        const old = prev.find((a) => a.id === replaceAttachmentId);
        old?.abortController?.abort();
        const exists = prev.some((a) => a.id === replaceAttachmentId);
        return exists ? prev.map((a) => (a.id === replaceAttachmentId ? newAttachment : a)) : [...prev, newAttachment];
      });
    } else {
      setAttachments((prev) => [...prev, newAttachment]);
    }

    await uploadChunksAndFinalize(tempId, file, kind, editRole, abortCtrl);
  };

  const handleFilesSelected = (
    files: FileList | File[],
    explicitKind?: 'script' | 'voiceover' | 'broll' | 'reference_video' | 'reference_image' | 'other',
    explicitEditRole?: EditAssetRole,
    replaceAttachmentId?: string,
  ) => {
    const fileArr = Array.from(files);
    if (fileArr.length === 0) return;

    if (!replaceAttachmentId && attachments.length + fileArr.length > 10) {
      alert('Maximum 10 attachments allowed.');
      return;
    }

    let currentTotalSize = 0;
    for (const a of attachments) {
      if (a.rawFile && a.id !== replaceAttachmentId) currentTotalSize += a.rawFile.size;
    }

    for (const f of fileArr) {
      const kind = explicitKind || detectKind(f);
      const limit = UPLOAD_LIMITS[kind] || 25 * 1024 * 1024;

      if (f.size > limit) {
        const limitMb = Math.round(limit / (1024 * 1024));
        const fileMb = (f.size / (1024 * 1024)).toFixed(1);
        alert(`"${f.name}" (${fileMb}MB) exceeds the maximum allowed limit of ${limitMb}MB for ${kind}.`);
        continue;
      }

      if (currentTotalSize + f.size > 500 * 1024 * 1024) {
        alert(`Uploading "${f.name}" would exceed the 500MB cumulative storage limit.`);
        break;
      }

      currentTotalSize += f.size;
      startUpload(f, kind, explicitEditRole, replaceAttachmentId);
      if (replaceAttachmentId) break;
    }
  };

  const handleEditMediaUpload = (
    files: FileList,
    options: { categoryId: EditUploadCategoryOption['id']; defaultRole: EditAssetRole; replaceAttachmentId?: string },
  ) => {
    const fileArr = Array.from(files);
    for (const f of fileArr) {
      const guessed = detectKind(f);
      let kind: 'script' | 'voiceover' | 'broll' | 'reference_video' | 'reference_image' | 'other' = guessed;
      let role: EditAssetRole = options.defaultRole;

      if (options.categoryId === 'primary_footage' || options.categoryId === 'b_roll') {
        if (guessed !== 'broll' && f.type && !f.type.startsWith('video/')) {
          kind = guessed;
          role = defaultEditRoleForKind(guessed);
        } else {
          kind = 'broll';
        }
      } else if (options.categoryId === 'reference_materials') {
        if (guessed === 'reference_image' || f.type.startsWith('image/')) {
          kind = 'reference_image';
          role = 'reference_image';
        } else {
          kind = 'reference_video';
          role = 'reference_video';
        }
      } else if (options.categoryId === 'audio') {
        kind = 'voiceover';
      } else if (options.categoryId === 'other_media') {
        if (guessed === 'reference_image') {
          kind = 'reference_image';
          role = 'image_graphic';
        } else {
          kind = guessed === 'script' ? 'script' : 'other';
          role = 'other';
        }
      }

      handleFilesSelected([f], kind, role, options.replaceAttachmentId);
      if (options.replaceAttachmentId) break;
    }
  };

  const handleEditRoleChange = (id: string, nextRole: EditAssetRole) => {
    setAttachments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, editRole: nextRole } : a))
    );
    const target = attachments.find((a) => a.id === id);
    if (target && !id.startsWith('up-') && resolvedEditAccess.authorized && projectId) {
      editStudioApi.registerMedia(projectId, {
        assetId: id,
        mediaRole: nextRole,
        rightsConfirmed: true,
      }).catch(() => {});
    }
  };

  const handleRetryUpload = async (att: Attachment) => {
    if (!att.rawFile || !att.kind) return;
    const role = att.editRole || defaultEditRoleForKind(att.kind);

    if (att.ticketId && att.uploadUrl && att.confirmUrl) {
      try {
        const statusRes = await storageApi.getUploadStatus(att.ticketId);
        if (!statusRes.complete && statusRes.receivedBytes < att.rawFile.size) {
          const abortCtrl = new AbortController();
          setAttachments((prev) =>
            prev.map((a) =>
              a.id === att.id ? { ...a, status: 'uploading', error: undefined, abortController: abortCtrl } : a
            )
          );
          await uploadChunksAndFinalize(att.id, att.rawFile, att.kind, role, abortCtrl, {
            ticketId: att.ticketId,
            uploadUrl: att.uploadUrl,
            confirmUrl: att.confirmUrl,
            startOffset: statusRes.receivedBytes,
          });
          return;
        }
      } catch {
        // Fallback to clean retry below when ticket is expired or unavailable
      }
    }

    setAttachments((prev) => prev.filter((a) => a.id !== att.id));
    startUpload(att.rawFile, att.kind, role);
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.abortController) {
        target.abortController.abort();
      }
      return prev.filter((a) => a.id !== id);
    });
  };

  const handleInsertScript = (scriptText: string) => {
    setText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return scriptText;
      return `${trimmed}\n\n${scriptText}`;
    });
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesSelected(e.dataTransfer.files);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (e.clipboardData.files && e.clipboardData.files.length > 0) {
      e.preventDefault();
      handleFilesSelected(e.clipboardData.files);
    }
  };

  // Source video attachment detection for editing mode
  const sourceVideoAttachment = attachments.find(
    (a) =>
      (a.status === 'ready' || !a.status) &&
      (a.kind === 'broll' || a.kind === 'reference_video' || a.type === 'video' || a.name.match(/\.(mp4|mov|webm|mkv)$/i))
  );

  // Isolated chunked upload handlers for Reverse Engineering multi-video reference dock
  const uploadReReference = async (tempId: string, file: File, abortCtrl: AbortController) => {
    const kind = detectKind(file) === 'reference_image' ? 'reference_image' : 'reference_video';
    try {
      const intentRes = await storageApi.createUploadIntent({
        filename: file.name,
        size: file.size,
        mimeType: file.type || (kind === 'reference_image' ? 'image/png' : 'video/mp4'),
        kind,
        conversationId,
        projectId,
      });
      const chunkSize = intentRes.chunkSize || 5 * 1024 * 1024;
      let uploadedBytes = 0;

      setReRefs((prev) =>
        prev.map((r) =>
          r.attachment.id === tempId
            ? { ...r, attachment: { ...r.attachment, ticketId: intentRes.ticketId, uploadUrl: intentRes.uploadUrl, confirmUrl: intentRes.confirmUrl } }
            : r,
        ),
      );

      while (uploadedBytes < file.size) {
        if (abortCtrl.signal.aborted) throw new DOMException('Upload aborted', 'AbortError');
        const start = uploadedBytes;
        const end = Math.min(start + chunkSize, file.size);
        await storageApi.uploadChunk(
          intentRes.uploadUrl,
          file.slice(start, end),
          (loaded) => {
            const pct = Math.min(99, Math.round(((start + loaded) / file.size) * 100));
            setReRefs((prev) =>
              prev.map((r) => (r.attachment.id === tempId ? { ...r, attachment: { ...r.attachment, progress: pct } } : r)),
            );
          },
          abortCtrl.signal,
          start,
        );
        uploadedBytes = end;
      }

      const confirmRes = await storageApi.confirmUpload(intentRes.confirmUrl);
      const asset = confirmRes.asset;

      setReRefs((prev) =>
        prev.map((r) =>
          r.attachment.id === tempId
            ? {
                ...r,
                attachment: {
                  ...r.attachment,
                  id: asset.id,
                  status: asset.status === 'processing' ? 'processing' : 'ready',
                  progress: 100,
                  mime: asset.mime,
                  url: asset.downloadUrl,
                  duration: asset.duration ? formatDuration(asset.duration) : undefined,
                  width: asset.width,
                  height: asset.height,
                },
              }
            : r,
        ),
      );

      if (asset.status === 'processing') {
        const pollTimer = setInterval(async () => {
          try {
            const probeRes = await storageApi.getAssetStatus(asset.id);
            const probed = probeRes.asset;
            if (probed.status === 'ready') {
              clearInterval(pollTimer);
              setReRefs((prev) =>
                prev.map((r) =>
                  r.attachment.id === asset.id
                    ? {
                        ...r,
                        attachment: {
                          ...r.attachment,
                          status: 'ready',
                          duration: probed.duration ? formatDuration(probed.duration) : undefined,
                          width: probed.width,
                          height: probed.height,
                        },
                      }
                    : r,
                ),
              );
            } else if (probed.status === 'rejected') {
              clearInterval(pollTimer);
              setReRefs((prev) =>
                prev.map((r) =>
                  r.attachment.id === asset.id
                    ? { ...r, attachment: { ...r.attachment, status: 'error', error: probed.error || 'Media validation failed' } }
                    : r,
                ),
              );
            }
          } catch {}
        }, 1200);
        setTimeout(() => clearInterval(pollTimer), 45000);
      }
    } catch (err: any) {
      if (abortCtrl.signal.aborted) {
        setReRefs((prev) => prev.filter((r) => r.attachment.id !== tempId));
        return;
      }
      setReRefs((prev) =>
        prev.map((r) =>
          r.attachment.id === tempId
            ? { ...r, attachment: { ...r.attachment, status: 'error', error: err.message || 'Upload failed' } }
            : r,
        ),
      );
    }
  };

  const handleReAddFiles = (files: FileList) => {
    const fileArr = Array.from(files);
    for (const f of fileArr) {
      if (reRefs.length >= 8) break;
      const tempId = `reup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const abortCtrl = new AbortController();
      const att: Attachment = {
        id: tempId,
        name: f.name,
        size: formatFileSize(f.size),
        type: f.type.startsWith('image/') ? 'image' : 'video',
        kind: f.type.startsWith('image/') ? 'reference_image' : 'reference_video',
        rawFile: f,
        mime: f.type || undefined,
        status: 'uploading',
        progress: 0,
        abortController: abortCtrl,
      };
      setReRefs((prev) => [...prev, { attachment: att, role: 'overall' }]);
      void uploadReReference(tempId, f, abortCtrl);
    }
  };

  const handleStartReAnalysis = async () => {
    const readyRefs = reRefs.filter((r) => r.attachment.status === 'ready');
    if (readyRefs.length === 0 || !reRightsConfirmed) return;
    setReAnalyzing(true);
    try {
      const created = await reverseEngineeringApi.createSet({
        title: text.trim() ? text.trim().slice(0, 60) : `Style Set (${readyRefs.length} ref${readyRefs.length > 1 ? 's' : ''})`,
        notes: text.trim(),
        projectId: projectId ?? null,
        conversationId: conversationId ?? null,
        modeGoal: 'style_and_template',
        targetAspectRatio: aspectRatio,
        sources: readyRefs.map((r) => ({
          assetId: r.attachment.id,
          role: r.role,
          rightsConfirmed: reRightsConfirmed,
        })),
        autoStart: true,
      });
      onReJobCreated?.(created.job?.id ?? null, created.set?.id ?? null);
      onOpenReLab?.();
      setReRefs([]);
    } catch (err: any) {
      alert(err.message || 'Failed to start reference analysis');
    } finally {
      setReAnalyzing(false);
    }
  };

  // Send validation & submit handler
  const hasUploading = attachments.some((a) => a.status === 'uploading');
  const hasProcessing = attachments.some((a) => a.status === 'processing');
  const hasReadyAttachments = attachments.some((a) => a.status === 'ready' || (!a.status && a.id));
  const hasReadyReRefs = reRefs.some((r) => r.attachment.status === 'ready');

  const noAuthorizedMode =
    !composerModesLoading &&
    !resolvedCreateAccess.authorized &&
    !resolvedEditAccess.authorized &&
    !resolvedReAccess.authorized;
  const legacyInlineEditActive = editingMode && activeUiMode === 'create' && !resolvedCreateAccess.authorized;
  const isSendDisabled =
    noAuthorizedMode ||
    isStreaming ||
    hasUploading ||
    hasProcessing ||
    (activeUiMode === 'reverse_engineering'
      ? !text.trim() && !hasReadyReRefs
      : legacyInlineEditActive
        ? !sourceVideoAttachment || !text.trim()
        : !text.trim() && !hasReadyAttachments);

  const getSendDisabledTooltip = () => {
    if (noAuthorizedMode) return 'Create, Edit, and Reverse Engineering modes require authorization';
    if (isStreaming) return 'Scene directing in progress';
    if (hasUploading) return 'Waiting for uploads to finish';
    if (hasProcessing) return 'Validating media attachments (Checking...)';
    if (legacyInlineEditActive && !sourceVideoAttachment) return 'Attach a video to edit before submitting';
    if (legacyInlineEditActive && !text.trim()) return 'Describe what changes you want to apply';
    if (!text.trim() && !(activeUiMode === 'reverse_engineering' ? hasReadyReRefs : hasReadyAttachments)) {
      if (activeUiMode === 'reverse_engineering') {
        return 'Add reference videos or ask to extract, preview, or refine an editing style';
      }
      return activeUiMode === 'edit'
        ? 'Upload footage or describe how you want FRAMORA to edit your video'
        : 'Describe what you want to create, or attach references';
    }
    return 'Send instruction (Cmd+Enter)';
  };

  const handleSubmit = () => {
    if (isSendDisabled) return;

    const latestUiMode = composerModeRef.current;
    if (latestUiMode === 'reverse_engineering' && resolvedReAccess.authorized) {
      const readyReAttachments = reRefs.filter((r) => r.attachment.status === 'ready').map((r) => r.attachment);
      onSendMessage(
        text.trim() || `Reverse-engineer ${readyReAttachments.length} reference video(s) into a reusable style profile.`,
        readyReAttachments,
        {
          aspectRatio,
          animationStyle: selectedStyleId,
          visualMode,
          editingMode: false,
          composerMode: 'reverse_engineering',
          attachmentRoles: Object.fromEntries(reRefs.map((r) => [r.attachment.id, 'reference_video' as EditAssetRole])),
        },
      );
      setText('');
      setSlashMenuMode(null);
      return;
    }

    const readyAttachments = attachments.filter((a) => a.status === 'ready' || !a.status);
    const attachmentRoles: Record<string, EditAssetRole> = {};
    for (const att of readyAttachments) {
      if (att.id) {
        attachmentRoles[att.id] = att.editRole || defaultEditRoleForKind(att.kind || 'other');
      }
    }

    const effectiveComposerMode: ComposerWorkspaceMode =
      latestUiMode === 'edit' && resolvedEditAccess.authorized
        ? 'edit'
        : 'create';

    onSendMessage(text.trim(), readyAttachments, {
      aspectRatio,
      animationStyle: selectedStyleId,
      visualMode,
      editingMode,
      sourceVideo: sourceVideoAttachment,
      composerMode: effectiveComposerMode,
      attachmentRoles,
    });

    setText('');
    setAttachments([]);
    setEditUploadPanelOpen(false);
    setSlashMenuMode(null);
  };

  // Filtered styles for the panel
  const filteredStyles = stylesCatalog.filter((s) => {
    const matchesCategory =
      styleCategory === 'all' || s.category === styleCategory || s.id === 'auto';
    const matchesSearch =
      !styleSearchQuery.trim() ||
      s.title.toLowerCase().includes(styleSearchQuery.toLowerCase()) ||
      s.description.toLowerCase().includes(styleSearchQuery.toLowerCase()) ||
      s.tags?.some((t) => t.toLowerCase().includes(styleSearchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="w-full max-w-[768px] mx-auto px-4 pb-3 pt-1 select-none">
      <div className="relative">
        {/* Floating Slash/Mention picker */}
        {slashMenuMode && (
          <SlashMenu
            mode={slashMenuMode}
            query={slashQuery}
            selectedIndex={selectedIndex}
            onSelect={handleSelectSlashItem}
            onClose={() => setSlashMenuMode(null)}
          />
        )}

        {/* Outer Composer Card */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onPaste={handlePaste}
          className={`relative overflow-visible rounded-[16px] border composer-card p-2 transition-all duration-200 shadow-sm ${
            isStreaming ? 'composer-generating' : ''
          } ${
            isDragging
              ? 'border-dashed border-[var(--cc-accent)] bg-[var(--cc-accent-subtle)]'
              : 'border-[var(--cc-border)] bg-[var(--cc-card)]'
          }`}
        >
          {/* Drag and Drop Overlay */}
          {isDragging && (
            <div className="absolute inset-0 z-40 rounded-[16px] border-2 border-dashed border-[var(--cc-border-strong)] bg-[var(--cc-card)]/90 backdrop-blur-xs flex flex-col items-center justify-center gap-2 pointer-events-none">
              <Upload size={24} className="text-[var(--cc-text)] animate-bounce" />
              <div className="text-[13px] font-medium text-[var(--cc-text)]">
                Drop script, voice-over, B-roll or images
              </div>
            </div>
          )}

          {/* Inner Prompt Box */}
          <div className="composer-inner-box">
            {/* Left-anchored Multi-Reference Upload Control when Reverse Engineering Mode is active */}
            {activeUiMode === 'reverse_engineering' && resolvedReAccess.authorized && (
              <ReverseReferenceUploadControl
                stagedRefs={reRefs}
                rightsConfirmed={reRightsConfirmed}
                onToggleRights={setReRightsConfirmed}
                onAddFiles={handleReAddFiles}
                onChangeRole={(id, nextRole) =>
                  setReRefs((prev) => prev.map((r) => (r.attachment.id === id ? { ...r, role: nextRole } : r)))
                }
                onRemoveRef={(id) =>
                  setReRefs((prev) => {
                    const target = prev.find((r) => r.attachment.id === id);
                    target?.attachment.abortController?.abort();
                    return prev.filter((r) => r.attachment.id !== id);
                  })
                }
                onRetryRef={(att) => {
                  if (att.rawFile) {
                    const ctrl = new AbortController();
                    setReRefs((prev) =>
                      prev.map((r) =>
                        r.attachment.id === att.id
                          ? { ...r, attachment: { ...r.attachment, status: 'uploading', error: undefined, abortController: ctrl } }
                          : r,
                      ),
                    );
                    void uploadReReference(att.id, att.rawFile, ctrl);
                  }
                }}
                onStartAnalysis={handleStartReAnalysis}
                analyzing={reAnalyzing}
                onOpenLabPanel={onOpenReLab}
              />
            )}

            {/* Zone 1: Attachment Row (Create / Edit modes) */}
            {activeUiMode !== 'reverse_engineering' && (attachments.length > 0 || (editingMode && !sourceVideoAttachment)) && (
              <div className="flex flex-wrap items-center gap-1.5 pb-2 mb-1.5 claude-hairline-b">
                {/* Editing mode "Upload video" slot when no video is attached */}
                {editingMode && !sourceVideoAttachment && (
                  <button
                    onClick={() => brollInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] border border-dashed border-[var(--cc-border-strong)] bg-[var(--cc-sidebar)] text-[var(--cc-accent)] hover:border-[var(--cc-accent)] transition-all group"
                  >
                    <Upload size={12} strokeWidth={2} className="group-hover:-translate-y-0.5 transition-transform" />
                    <span className="font-medium">Upload source video to edit</span>
                  </button>
                )}

                {/* Attached File Chips with Upload State */}
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] font-mono border bg-[var(--cc-card)] text-[var(--cc-text)] shadow-xs animate-fadeIn ${
                      att.status === 'error'
                        ? 'border-rose-500/50 bg-rose-500/10'
                        : 'border-[var(--cc-border)]'
                    }`}
                  >
                    {att.status === 'uploading' ? (
                      <div className="w-3 h-3 rounded-full border border-[var(--cc-accent)] border-t-transparent animate-spin" />
                    ) : att.status === 'processing' ? (
                      <div className="w-3 h-3 rounded-full border border-amber-400 border-t-transparent animate-spin" />
                    ) : att.status === 'error' ? (
                      <AlertCircle size={12} strokeWidth={1.75} className="text-rose-400" />
                    ) : att.type === 'script' || att.kind === 'script' ? (
                      <FileText size={12} strokeWidth={1.75} className="text-amber-400" />
                    ) : att.type === 'video' || att.kind === 'broll' || att.kind === 'reference_video' ? (
                      <Film size={12} strokeWidth={1.75} className="text-blue-400" />
                    ) : att.type === 'audio' || att.kind === 'voiceover' ? (
                      <Music size={12} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
                    ) : (
                      <ImageIcon size={12} strokeWidth={1.75} className="text-emerald-400" />
                    )}

                    <span className="truncate max-w-[130px]">{att.name}</span>

                    {/* Progress indicator or size/duration */}
                    {att.status === 'uploading' ? (
                      <div className="flex items-center gap-1">
                        <div className="w-10 h-1 bg-[var(--cc-border)] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[var(--cc-accent)] transition-all duration-150"
                            style={{ width: `${att.progress || 0}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-[var(--cc-muted)]">{att.progress || 0}%</span>
                      </div>
                    ) : att.status === 'processing' ? (
                      <span className="text-[10px] text-amber-400 font-medium font-sans">Checking...</span>
                    ) : att.status === 'error' ? (
                      <span className="text-[10px] text-rose-400 truncate max-w-[80px]" title={att.error}>
                        {att.error || 'Failed'}
                      </span>
                    ) : (
                      <>
                        {att.duration && (
                          <span className="text-[10px] text-[var(--cc-muted)] font-mono">
                            ({att.duration})
                          </span>
                        )}
                        {att.scriptText && (
                          <button
                            onClick={() => handleInsertScript(att.scriptText!)}
                            title="Insert script into prompt"
                            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-[var(--cc-sidebar)] hover:bg-[var(--cc-accent-subtle)] text-[var(--cc-accent)] transition-colors"
                          >
                            <Sparkles size={9} />
                            <span>Insert</span>
                          </button>
                        )}
                      </>
                    )}

                    {/* Retry button on error */}
                    {att.status === 'error' && (
                      <button
                        onClick={() => handleRetryUpload(att)}
                        title="Retry upload"
                        className="p-0.5 text-[var(--cc-muted)] hover:text-[var(--cc-text)] transition-colors"
                      >
                        <RotateCw size={11} strokeWidth={1.75} />
                      </button>
                    )}

                    {/* Remove button */}
                    <button
                      onClick={() => handleRemoveAttachment(att.id)}
                      title="Remove attachment"
                      className="p-0.5 text-[var(--cc-muted)] hover:text-rose-500 transition-colors"
                    >
                      <X size={11} strokeWidth={1.75} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Zone 2: Auto-growing Textarea */}
            <textarea
              ref={textareaRef}
              value={text}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
              placeholder={
                activeUiMode === 'reverse_engineering'
                  ? 'Upload reference videos on the left, confirm rights, or ask to inspect/refine a style...'
                  : activeUiMode === 'edit'
                    ? 'Describe what you want FRAMORA to edit...'
                    : editingMode
                      ? 'Upload your video, then tell me what to change (cuts, captions, transitions, effects)...'
                      : placeholder
              }
              rows={2}
              className="w-full bg-transparent resize-none border-none focus:outline-none text-[14px] leading-relaxed text-[var(--cc-text)] placeholder-[var(--cc-muted)] claude-scroll"
              style={{ minHeight: '48px', maxHeight: '220px' }}
            />

            {/* Zone 3: Automatic Edit Mode "+ Upload Media" Control & Categorized Attachment Interface */}
            {activeUiMode === 'edit' && resolvedEditAccess.authorized && (
              <EditMediaUploadPanel
                attachments={attachments}
                isExpanded={editUploadPanelOpen}
                onToggleExpanded={() => setEditUploadPanelOpen((prev) => !prev)}
                onFilesUpload={handleEditMediaUpload}
                onRetryOrResume={handleRetryUpload}
                onRemoveAttachment={handleRemoveAttachment}
                onChangeRole={handleEditRoleChange}
                onPreviewAttachment={(att) => setPreviewAttachment(att)}
              />
            )}
          </div>

          {/* Hidden File Inputs for Typed Attachments */}
          <input
            type="file"
            ref={scriptInputRef}
            accept=".txt,.md,text/plain,text/markdown"
            onChange={(e) => {
              if (e.target.files) handleFilesSelected(e.target.files, 'script');
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            type="file"
            ref={voiceoverInputRef}
            accept="audio/*,.mp3,.wav,.aac,.m4a,.flac,.ogg"
            onChange={(e) => {
              if (e.target.files) handleFilesSelected(e.target.files, 'voiceover');
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            type="file"
            ref={brollInputRef}
            accept="video/*,.mp4,.mov,.webm"
            onChange={(e) => {
              if (e.target.files) handleFilesSelected(e.target.files, 'broll');
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            type="file"
            ref={imageInputRef}
            accept="image/*,.jpg,.jpeg,.png,.webp"
            multiple
            onChange={(e) => {
              if (e.target.files) handleFilesSelected(e.target.files, 'reference_image');
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            type="file"
            ref={refVideoInputRef}
            accept="video/*,.mp4,.mov,.webm"
            onChange={(e) => {
              if (e.target.files) handleFilesSelected(e.target.files, 'reference_video');
              e.target.value = '';
            }}
            className="hidden"
          />

          {/* Optional Create Mode contextual prompt-first suggestions */}
          {resolvedCreateAccess.authorized && activeUiMode === 'create' && (
            <div
              data-testid="create-mode-suggestions"
              className="flex items-center justify-between gap-2 pb-2 pt-0.5 px-1 border-b border-[var(--cc-border)]/70 flex-wrap"
            >
              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium border border-[var(--cc-accent)]/40 bg-[var(--cc-accent)]/10 text-[var(--cc-text)]">
                  <Sparkles size={10} style={{ color: 'var(--cc-accent)' }} />
                  Create Mode
                </span>
                {[
                  'Find 20 trending topics in my niche.',
                  'Write a 1,500-word documentary script.',
                  'Create a storyboard.',
                  'Create a YouTube Shorts version.',
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setText(suggestion);
                      textareaRef.current?.focus();
                    }}
                    className="px-2 py-0.5 rounded-md border border-[var(--cc-border)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              {onOpenCreateStudio && (
                <button
                  type="button"
                  onClick={onOpenCreateStudio}
                  className="text-[11px] font-medium px-2 py-0.5 rounded-md border border-[var(--cc-border-strong)] text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors shrink-0"
                >
                  Open Create Studio
                </button>
              )}
            </div>
          )}

          {/* Optional Edit Mode contextual suggestions & selection indicator */}
          {resolvedEditAccess.authorized && activeUiMode === 'edit' && (
            <div
              data-testid="edit-mode-suggestions"
              className="flex items-center justify-between gap-2 pb-2 pt-0.5 px-1 border-b border-[var(--cc-border)]/70 flex-wrap"
            >
              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium border border-[var(--cc-accent)]/40 bg-[var(--cc-accent)]/10 text-[var(--cc-text)]">
                  <Scissors size={10} style={{ color: 'var(--cc-accent)' }} />
                  Edit Mode
                </span>
                {editSelectionLabel && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] border border-[var(--cc-border-strong)] text-[var(--cc-text)]">
                    Target: {editSelectionLabel}
                  </span>
                )}
                {[
                  'Analyze my footage and find the best takes.',
                  'Remove pauses and tighten pacing to match my reference.',
                  'Add punchy captions and export 9:16 Reels.',
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setText(suggestion);
                      textareaRef.current?.focus();
                    }}
                    className="px-2 py-0.5 rounded-md border border-[var(--cc-border)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              {onOpenEditStudio && (
                <button
                  type="button"
                  onClick={onOpenEditStudio}
                  className="text-[11px] font-medium px-2 py-0.5 rounded-md border border-[var(--cc-border-strong)] text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors shrink-0"
                >
                  Open Edit Studio
                </button>
              )}
            </div>
          )}

          {/* Reverse Engineering Mode contextual suggestions */}
          {resolvedReAccess.authorized && activeUiMode === 'reverse_engineering' && (
            <div
              data-testid="re-mode-suggestions"
              className="flex items-center justify-between gap-2 pb-2 pt-0.5 px-1 border-b border-[var(--cc-border)]/70 flex-wrap"
            >
              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium border border-[var(--cc-accent)]/40 bg-[var(--cc-accent)]/10 text-[var(--cc-text)]">
                  <ScanSearch size={10} style={{ color: 'var(--cc-accent)' }} />
                  Reverse Engineering
                </span>
                {[
                  'Extract recurring pacing and color rules across these references.',
                  'Make the extracted style cuts faster and warmer.',
                  'Save this extracted style as a Personal Video Template.',
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setText(suggestion);
                      textareaRef.current?.focus();
                    }}
                    className="px-2 py-0.5 rounded-md border border-[var(--cc-border)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              {onOpenReLab && (
                <button
                  type="button"
                  onClick={onOpenReLab}
                  className="text-[11px] font-medium px-2 py-0.5 rounded-md border border-[var(--cc-border-strong)] text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors shrink-0"
                >
                  Open Style Lab
                </button>
              )}
            </div>
          )}

          {/* Toolbar Row */}
          <div
            data-testid="composer-bottom-toolbar"
            className="flex flex-nowrap items-center justify-between pt-2 px-1 text-[12.5px] gap-x-2 gap-y-1.5 overflow-visible"
          >
            {/* Left Group (Three-Mode Selector [Create | Edit | Reverse Engineering], Attach / Media badge, Mode chip, Ratio selector, Editing mode toggle) */}
            <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5 min-w-0 flex-1 overflow-x-auto overflow-y-visible scrollbar-none">
              {/* 0. Left-side Three-Mode Selector */}
              <ComposerModeSelector
                mode={activeUiMode}
                onChangeMode={handleSelectWorkspaceMode}
                createAccess={resolvedCreateAccess}
                editAccess={resolvedEditAccess}
                reverseEngineeringAccess={resolvedReAccess}
                modesLoading={composerModesLoading}
              />

              {/* Edit mode quick media count chip when attachments exist */}
              {activeUiMode === 'edit' && attachments.length > 0 && (
                <button
                  type="button"
                  data-testid="edit-media-attached-badge"
                  onClick={() => setEditUploadPanelOpen((prev) => !prev)}
                  className="px-2 py-1 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-sidebar)] text-[11.5px] font-medium text-[var(--cc-text)] hover:border-[var(--cc-accent)] transition-colors shrink-0"
                >
                  Media attached: {attachments.length}
                </button>
              )}

              {/* 1. Attach '+' Menu Button */}
              <button
                ref={attachButtonRef}
                onClick={() => setAttachMenuOpen(!attachMenuOpen)}
                title="Attach media or script"
                className="p-1.5 rounded-lg text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors icon-plus-hover focus:outline-none focus:ring-1 focus:ring-[var(--cc-border-strong)] shrink-0"
              >
                <Plus size={16} strokeWidth={1.75} />
              </button>

              {/* 2. Mode Chip ("Review each step" dropdown + Visual Mode) */}
              <button
                ref={modeButtonRef}
                onClick={() => setModeMenuOpen(!modeMenuOpen)}
                title="Direction mode (Shift+Tab to cycle)"
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border border-[var(--cc-border)] hover:bg-[var(--cc-sidebar)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] transition-colors focus:outline-none focus:ring-1 focus:ring-[var(--cc-border-strong)] shrink-0"
              >
                {editMode === 'ask' && (
                  <ShieldCheck size={13} strokeWidth={1.75} className="text-emerald-400 shrink-0" />
                )}
                {editMode === 'auto' && (
                  <Zap size={13} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} className="shrink-0" />
                )}
                {editMode === 'plan' && (
                  <ListTodo size={13} strokeWidth={1.75} className="text-purple-400 shrink-0" />
                )}

                <span className="composer-mode-text text-[12px] font-medium">
                  {editMode === 'ask'
                    ? 'Review each step'
                    : editMode === 'auto'
                    ? 'Auto-generate'
                    : 'Storyboard first'}
                </span>
                <ChevronDown size={11} strokeWidth={1.75} className="opacity-60 shrink-0" />
              </button>

              {/* 3. Ratio Selector */}
              <button
                ref={ratioButtonRef}
                onClick={() => setRatioPopoverOpen(!ratioPopoverOpen)}
                title={`Aspect ratio: ${aspectRatio}`}
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border border-[var(--cc-border)] hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)] transition-colors focus:outline-none focus:ring-1 focus:ring-[var(--cc-border-strong)] shrink-0"
              >
                {aspectRatio === '9:16' && <Smartphone size={13} strokeWidth={1.75} className="shrink-0" />}
                {aspectRatio === '1:1' && <SquareIcon size={12} strokeWidth={1.75} className="shrink-0" />}
                {aspectRatio === '4:5' && <Smartphone size={13} strokeWidth={1.75} className="shrink-0" />}
                {aspectRatio === '16:9' && <Monitor size={13} strokeWidth={1.75} className="shrink-0" />}

                <span className="composer-ratio-text font-mono text-[11.5px] font-semibold">{aspectRatio}</span>
                <ChevronDown size={11} strokeWidth={1.75} className="opacity-60 shrink-0" />
              </button>

              {/* 4. Editing Mode Toggle Switch */}
              <button
                onClick={handleToggleEditing}
                title="Edit your own video and watch the changes live"
                className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border transition-all duration-150 focus:outline-none focus:ring-1 focus:ring-[var(--cc-border-strong)] shrink-0 ${
                  editingMode
                    ? 'border-[var(--cc-accent)] bg-[var(--cc-accent-subtle)] text-[var(--cc-accent)] font-semibold shadow-xs'
                    : 'border-[var(--cc-border)] hover:bg-[var(--cc-sidebar)] text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
                }`}
              >
                <Scissors size={12} strokeWidth={1.75} className="shrink-0" />
                <span className="composer-editing-text text-[11.5px]">Editing mode</span>
                <span
                  className={`w-2 h-2 rounded-full transition-colors shrink-0 ${
                    editingMode ? 'bg-[var(--cc-accent)]' : 'bg-transparent border border-current'
                  }`}
                />
              </button>
            </div>

            {/* Right Group: Animation style selector + Send button */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0 flex-nowrap">
              {/* Animation Style Selector Button */}
              <button
                ref={styleButtonRef}
                onClick={() => setStylePanelOpen(!stylePanelOpen)}
                title={
                  styleUnavailableWarning
                    ? 'Selected style is no longer available. Click to choose another.'
                    : `Animation style: ${selectedStyle.title}`
                }
                className={`flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 rounded-lg border border-[var(--cc-border)] hover:bg-[var(--cc-sidebar)] transition-all group focus:outline-none focus:ring-1 focus:ring-[var(--cc-border-strong)] min-w-0 shrink ${
                  justSelectedStyle ? 'animate-sparkle-burst' : ''
                }`}
              >
                {/* Mini Thumbnail */}
                <div
                  className="w-4 h-6 rounded-xs overflow-hidden shrink-0 shadow-2xs border border-white/10 flex items-center justify-center text-[7px] text-white font-mono"
                  style={{ background: selectedStyle.gradient }}
                >
                  {selectedStyle.id === 'auto' ? (
                    <Wand2 size={9} />
                  ) : (
                    <Sparkles size={8} />
                  )}
                </div>

                <span className="composer-style-text truncate max-w-[90px] sm:max-w-[120px] lg:max-w-[140px] text-[12px] font-medium text-[var(--cc-text)]">
                  {styleUnavailableWarning ? 'Style no longer available' : selectedStyle.title}
                </span>

                {styleUnavailableWarning ? (
                  <AlertCircle size={12} className="text-amber-400 shrink-0" />
                ) : (
                  <ChevronDown size={11} strokeWidth={1.75} className="opacity-60 shrink-0" />
                )}
              </button>

              {/* Circular Send Button / Stop Button */}
              {isStreaming ? (
                <button
                  onClick={onStopStreaming}
                  title="Stop generation (Esc)"
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-all bg-rose-500 hover:bg-rose-600 text-white shadow-xs relative group shrink-0"
                >
                  <Square size={12} strokeWidth={2} fill="currentColor" />
                  <svg className="absolute inset-0 w-8 h-8 animate-spin text-white/40" viewBox="0 0 32 32">
                    <circle
                      cx="16"
                      cy="16"
                      r="14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeDasharray="40 60"
                    />
                  </svg>
                </button>
              ) : (
                <button
                  onClick={handleSubmit}
                  disabled={isSendDisabled}
                  title={getSendDisabledTooltip()}
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs btn-primary-sheen group relative text-white focus:outline-none focus:ring-2 focus:ring-[var(--cc-accent)] shrink-0"
                  style={{
                    backgroundColor: 'var(--cc-accent)',
                  }}
                >
                  <ArrowUp
                    size={15}
                    strokeWidth={2.4}
                    className="transition-transform group-hover:-translate-y-0.5"
                  />
                  <Sparkles
                    size={9}
                    strokeWidth={2}
                    className="absolute -top-1 -right-1 text-amber-200 opacity-0 group-hover:opacity-100 transition-opacity"
                  />
                </button>
              )}
            </div>
          </div>

          {/* 1. Attach Menu Portal */}
          <ComposerPortal
            isOpen={attachMenuOpen}
            onClose={() => setAttachMenuOpen(false)}
            triggerRef={attachButtonRef}
            align="left"
            panelWidth={240}
            isBottomSheetOnMobile={true}
            ariaLabel="Attach media or script"
            className="w-56 py-1.5 rounded-xl text-[12px] bg-[var(--cc-card)] border border-[var(--cc-border-strong)] shadow-xl overflow-hidden"
          >
            <button
              onClick={() => {
                scriptInputRef.current?.click();
                setAttachMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)] text-left transition-colors"
            >
              <FileText size={14} strokeWidth={1.75} className="text-amber-400" />
              <span>Script (.txt, .md)</span>
            </button>
            <button
              onClick={() => {
                voiceoverInputRef.current?.click();
                setAttachMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)] text-left transition-colors"
            >
              <Music size={14} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
              <span>Voice-over (audio)</span>
            </button>
            <button
              onClick={() => {
                brollInputRef.current?.click();
                setAttachMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)] text-left transition-colors"
            >
              <Film size={14} strokeWidth={1.75} className="text-blue-400" />
              <span>B-roll (video)</span>
            </button>
            <button
              onClick={() => {
                imageInputRef.current?.click();
                setAttachMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)] text-left transition-colors"
            >
              <ImageIcon size={14} strokeWidth={1.75} className="text-emerald-400" />
              <span>Images (PNG, JPG, WebP)</span>
            </button>
            <button
              onClick={() => {
                refVideoInputRef.current?.click();
                setAttachMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)] text-left transition-colors"
            >
              <Film size={14} strokeWidth={1.75} className="text-purple-400" />
              <span>Reference video</span>
            </button>

            <div className="claude-hairline-t my-1" />
            <div className="px-3 py-1.5 text-[11px] text-[var(--cc-muted)] flex items-center gap-1.5 italic">
              <HelpCircle size={11} className="shrink-0 opacity-70" />
              <span>Video length follows your voice-over.</span>
            </div>
          </ComposerPortal>

          {/* 2. Direction & Visual Mode Menu Portal */}
          <ComposerPortal
            isOpen={modeMenuOpen}
            onClose={() => setModeMenuOpen(false)}
            triggerRef={modeButtonRef}
            align="left"
            panelWidth={250}
            isBottomSheetOnMobile={true}
            ariaLabel="Direction and visual mode"
            className="w-60 py-1.5 rounded-xl text-[12px] bg-[var(--cc-card)] border border-[var(--cc-border-strong)] shadow-xl overflow-hidden"
          >
            <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--cc-muted)]">
              Direction Mode
            </div>

            {[
              {
                key: 'ask',
                label: 'Review each step',
                icon: <ShieldCheck size={14} strokeWidth={1.75} className="text-emerald-400" />,
                desc: 'Inspects each scene cut and audio track before rendering',
              },
              {
                key: 'auto',
                label: 'Auto-generate',
                icon: <Zap size={14} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />,
                desc: 'Generates full motion reel directly without pauses',
              },
              {
                key: 'plan',
                label: 'Storyboard first',
                icon: <ListTodo size={14} strokeWidth={1.75} className="text-purple-400" />,
                desc: 'Outlines shot-by-shot sequence before generating visuals',
              },
            ].map((m) => (
              <button
                key={m.key}
                onClick={() => {
                  onChangeEditMode(m.key as EditMode);
                  if (conversationId) {
                    workspaceApi.updateConversation(conversationId, { directionMode: m.key as 'ask' | 'auto' }).catch(() => {});
                  }
                  setModeMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 hover:bg-[var(--cc-sidebar)] text-left flex items-start justify-between text-[var(--cc-text)] transition-colors"
              >
                <div className="flex items-start gap-2">
                  <span className="mt-0.5">{m.icon}</span>
                  <div>
                    <div className="font-medium text-[12px]">{m.label}</div>
                    <div className="text-[10.5px] text-[var(--cc-muted)] leading-tight">
                      {m.desc}
                    </div>
                  </div>
                </div>
                {editMode === m.key && (
                  <Check size={13} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
                )}
              </button>
            ))}

            {/* Visual Mode Section inside Mode Popover */}
            <div className="claude-hairline-t my-1.5" />
            <div className="px-3 py-1 flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--cc-muted)]">
                Visual Mode
              </span>
              <Sliders size={11} className="text-[var(--cc-muted)] opacity-60" />
            </div>

            {[
              {
                key: 'custom',
                label: 'Custom dynamic',
                desc: 'AI invents visual execution to match script tone',
              },
              {
                key: 'user_selected',
                label: 'User-selected',
                desc: 'Strictly follows the chosen animation style',
              },
              {
                key: 'hybrid',
                label: 'Hybrid',
                desc: 'Bases look on chosen style with AI adaptations',
              },
            ].map((vm) => (
              <button
                key={vm.key}
                onClick={() => {
                  handleVisualModeChange(vm.key as 'custom' | 'user_selected' | 'hybrid');
                  setModeMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 hover:bg-[var(--cc-sidebar)] text-left flex items-start justify-between text-[var(--cc-text)] transition-colors"
              >
                <div>
                  <div className="font-medium text-[12px]">{vm.label}</div>
                  <div className="text-[10.5px] text-[var(--cc-muted)] leading-tight">
                    {vm.desc}
                  </div>
                </div>
                {visualMode === vm.key && (
                  <Check size={13} strokeWidth={2} style={{ color: 'var(--cc-accent)' }} className="shrink-0 mt-0.5" />
                )}
              </button>
            ))}
          </ComposerPortal>

          {/* 3. Ratio Selector Portal */}
          <ComposerPortal
            isOpen={ratioPopoverOpen}
            onClose={() => setRatioPopoverOpen(false)}
            triggerRef={ratioButtonRef}
            align="left"
            panelWidth={260}
            isBottomSheetOnMobile={true}
            ariaLabel="Aspect ratio selector"
            onKeyDown={handleRatioKeyDown}
            contentRef={ratioPopoverRef}
            tabIndex={0}
            className="w-64 py-1.5 rounded-xl text-[12px] bg-[var(--cc-card)] border border-[var(--cc-border-strong)] shadow-xl overflow-hidden"
          >
            <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--cc-muted)]">
              Aspect Ratio
            </div>

            {RATIO_OPTIONS.map((opt, idx) => {
              const isSelected = aspectRatio === opt.id;
              const isFocused = ratioFocusedIdx === idx;
              return (
                <button
                  key={opt.id}
                  onClick={() => {
                    setAspectRatio(opt.id);
                    setRatioPopoverOpen(false);
                    if (conversationId) {
                      workspaceApi.updateConversation(conversationId, { aspectRatio: opt.id }).catch(() => {});
                    }
                  }}
                  onMouseEnter={() => setRatioFocusedIdx(idx)}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between transition-colors ${
                    isFocused || isSelected
                      ? 'bg-[var(--cc-sidebar)] text-[var(--cc-text)]'
                      : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-5 flex items-center justify-center">
                      <div
                        className={`rounded-xs border border-current ${opt.aspectPreview} ${
                          isSelected ? 'bg-[var(--cc-accent)] text-white' : 'opacity-80'
                        }`}
                      />
                    </div>
                    <div>
                      <div className="font-mono font-semibold text-[12px]">{opt.ratio}</div>
                      <div className="text-[10.5px] text-[var(--cc-muted)]">
                        {opt.label}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <Check
                      size={13}
                      strokeWidth={2}
                      style={{ color: 'var(--cc-accent)' }}
                    />
                  )}
                </button>
              );
            })}
          </ComposerPortal>

          {/* 4. Animation Style Panel Portal */}
          <ComposerPortal
            isOpen={stylePanelOpen}
            onClose={() => {
              setStylePanelOpen(false);
              setHoveredStyleId(null);
            }}
            triggerRef={styleButtonRef}
            align="right"
            panelWidth={560}
            panelMaxHeight={580}
            isBottomSheetOnMobile={true}
            ariaLabel="Animation style catalog"
            onKeyDown={handleStyleKeyDown}
            contentRef={stylePanelRef}
            tabIndex={0}
            className="w-[calc(100vw-32px)] sm:w-[560px] max-h-[70vh] rounded-xl overflow-hidden text-[12px] flex flex-col bg-[var(--cc-card)] border border-[var(--cc-border-strong)] shadow-xl"
          >
            {/* Sticky Header */}
            <div className="p-3.5 border-b border-[var(--cc-border-strong)] bg-[var(--cc-card)] shrink-0 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wand2 size={15} style={{ color: 'var(--cc-accent)' }} />
                  <span className="font-semibold text-[13px] text-[var(--cc-text)]">
                    Animation style
                  </span>
                </div>
                <button
                  onClick={() => {
                    setStylePanelOpen(false);
                    setHoveredStyleId(null);
                  }}
                  className="p-1 rounded-md text-[var(--cc-muted)] hover:text-[var(--cc-text)] hover:bg-[var(--cc-sidebar)] transition-colors cursor-pointer"
                  aria-label="Close"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Quiet Catalog Failure Notice (only on real request error, muted helper size, no amber) */}
              {stylesError && (
                <div className="flex items-center justify-between px-1 text-[11px] text-[var(--cc-muted)]">
                  <span>Couldn&apos;t load styles right now. Showing the built-in set.</span>
                  <button
                    onClick={fetchPublishedStyles}
                    className="ml-2 underline hover:text-[var(--cc-text)] cursor-pointer text-[11px]"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Search styles input */}
              <div className="relative">
                <Search
                  size={13}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cc-muted)]"
                />
                <input
                  type="text"
                  value={styleSearchQuery}
                  onChange={(e) => setStyleSearchQuery(e.target.value)}
                  placeholder="Search styles (typography, 3D, glitch...)"
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-page)] text-[12px] text-[var(--cc-text)] placeholder-[var(--cc-muted)] focus:outline-none focus:border-[var(--cc-border-strong)]"
                />
              </div>
            </div>

            {/* Scrollable Body: Category pills row + Presets Grid */}
            <div className="flex-1 overflow-y-auto claude-scroll min-h-0 flex flex-col p-3.5 gap-3">
              {/* Category Pills Row */}
              <div className="flex items-center gap-1.5 overflow-x-auto claude-scroll pb-1 shrink-0">
                {STYLE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setStyleCategory(cat.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] whitespace-nowrap transition-colors cursor-pointer ${
                      styleCategory === cat.id
                        ? 'bg-[var(--cc-accent)] text-white font-medium shadow-xs'
                        : 'bg-[var(--cc-sidebar)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] border border-[var(--cc-border)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Presets Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {loadingStyles ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[var(--cc-border)] bg-[var(--cc-sidebar)] animate-pulse h-48"
                    />
                  ))
                ) : (
                  filteredStyles.map((preset) => {
                    const isSelected = selectedStyleId === preset.id;

                    return (
                      <div
                        key={preset.id}
                        onClick={() => handleSelectStyle(preset)}
                        onMouseEnter={() => handleCardMouseEnter(preset.id)}
                        onMouseLeave={() => handleCardMouseLeave(preset.id)}
                        className={`group relative flex flex-col rounded-xl overflow-hidden border cursor-pointer transition-all duration-200 ${
                          isSelected
                            ? 'border-[var(--cc-accent)] ring-2 ring-[var(--cc-accent)]/30 shadow-md'
                            : 'border-[var(--cc-border)] hover:border-[var(--cc-accent)] hover:-translate-y-0.5 shadow-xs'
                        }`}
                        style={{ backgroundColor: 'var(--cc-sidebar)' }}
                      >
                        {/* 9:16 Video Thumbnail Canvas */}
                        <div
                          className="relative w-full aspect-[9/16] rounded-t-lg overflow-hidden flex flex-col justify-between p-2.5 text-white"
                          style={{ background: preset.gradient }}
                        >
                          {/* Active Video Player for Hover Preview */}
                          {preset.sampleVideoUrl && (
                            <video
                              ref={(el) => {
                                if (el) videoRefs.current[preset.id] = el;
                              }}
                              src={preset.sampleVideoUrl}
                              poster={preset.posterUrl}
                              muted
                              loop
                              playsInline
                              preload="none"
                              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
                                activeHoverVideoId === preset.id
                                  ? 'opacity-100 z-10'
                                  : 'opacity-0 pointer-events-none'
                              }`}
                              onError={() => {
                                setVideoErrors((prev) => ({ ...prev, [preset.id]: true }));
                              }}
                            />
                          )}

                          {/* Fallback Poster Image */}
                          {preset.posterUrl && !preset.sampleVideoUrl && (
                            <img
                              src={preset.posterUrl}
                              alt={preset.title}
                              className="absolute inset-0 w-full h-full object-cover opacity-80"
                            />
                          )}

                          {/* Corner check badge if selected */}
                          {isSelected && (
                            <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[var(--cc-accent)] text-white flex items-center justify-center shadow-md z-20">
                              <Check size={11} strokeWidth={2.5} />
                            </div>
                          )}

                          {/* Play badge */}
                          {preset.sampleVideoUrl && activeHoverVideoId !== preset.id && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/20 transition-opacity duration-200">
                              <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center text-white">
                                <Play size={13} fill="currentColor" className="ml-0.5" />
                              </div>
                            </div>
                          )}

                          {/* Top category chip */}
                          <div className="relative z-20">
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-black/50 backdrop-blur-xs text-white/90">
                              {preset.categoryLabel}
                            </span>
                          </div>

                          {/* Bottom tags */}
                          <div className="relative z-20 text-[10px] font-mono text-white/90 line-clamp-1 drop-shadow-sm">
                            {preset.tags?.[0]}
                          </div>
                        </div>

                        {/* Card Details */}
                        <div className="p-2.5 flex-1 flex flex-col justify-between bg-[var(--cc-card)]">
                          <div>
                            <div className="font-semibold text-[12px] text-[var(--cc-text)] group-hover:text-[var(--cc-accent)] transition-colors">
                              {preset.title}
                            </div>
                            <div className="text-[10.5px] text-[var(--cc-muted)] line-clamp-2 mt-0.5 leading-snug">
                              {preset.description}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="p-3 border-t border-[var(--cc-border-strong)] bg-[var(--cc-card)] shrink-0 flex items-center justify-between">
              <button
                onClick={() => {
                  setSelectedStyleId('auto');
                  setStyleUnavailableWarning(false);
                  if (conversationId) {
                    workspaceApi.updateConversation(conversationId, { selectedStyleId: 'auto' }).catch(() => {});
                  }
                  setStylePanelOpen(false);
                }}
                className="text-[12px] text-[var(--cc-muted)] hover:text-[var(--cc-text)] transition-colors cursor-pointer"
              >
                Clear
              </button>

              <button
                onClick={() => {
                  setStylePanelOpen(false);
                  setHoveredStyleId(null);
                }}
                className="px-3.5 py-1.5 rounded-lg text-[12px] font-semibold text-white transition-all shadow-xs cursor-pointer"
                style={{ backgroundColor: 'var(--cc-accent)' }}
              >
                Apply style
              </button>
            </div>
          </ComposerPortal>
        </div>
      </div>

      {/* In-Composer Media Preview Modal */}
      {previewAttachment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewAttachment.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          onClick={() => setPreviewAttachment(null)}
        >
          <div
            className="w-full max-w-2xl rounded-xl border border-[var(--cc-border-strong)] bg-[var(--cc-card)] p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-semibold text-[var(--cc-text)] truncate">
                {previewAttachment.name}
              </div>
              <button
                type="button"
                onClick={() => setPreviewAttachment(null)}
                className="p-1 rounded hover:bg-[var(--cc-sidebar)] text-[var(--cc-muted)] hover:text-[var(--cc-text)]"
              >
                <X size={15} />
              </button>
            </div>
            {previewAttachment.scriptText ? (
              <pre className="max-h-80 overflow-auto p-3 rounded-lg bg-[var(--cc-code-bg)] text-[12px] text-[var(--cc-text)] whitespace-pre-wrap">
                {previewAttachment.scriptText}
              </pre>
            ) : previewAttachment.url && (previewAttachment.type === 'video' || previewAttachment.mime?.startsWith('video/')) ? (
              <video controls src={previewAttachment.url} className="w-full max-h-96 rounded-lg bg-black" />
            ) : previewAttachment.url && (previewAttachment.type === 'audio' || previewAttachment.mime?.startsWith('audio/')) ? (
              <audio controls src={previewAttachment.url} className="w-full" />
            ) : previewAttachment.url ? (
              <img src={previewAttachment.url} alt={previewAttachment.name} className="max-h-96 mx-auto rounded-lg object-contain" />
            ) : (
              <div className="text-[12px] text-[var(--cc-muted)]">Preview will be ready once upload finishes.</div>
            )}
          </div>
        </div>
      )}

      {/* Creator Microcopy Footer */}
      <div className="mt-1.5 text-center text-[11px] text-[var(--cc-muted)] select-none">
        FRAMORA motion engine directs scenes deterministically. Preview and refine before exporting.
      </div>
    </div>
  );
};
