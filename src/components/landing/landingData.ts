import type { IconName } from '../Icons';

export interface NavAnchorItem {
  label: string;
  href: string;
}

export const HEADER_NAV_ITEMS: NavAnchorItem[] = [
  { label: 'Product', href: '#product' },
  { label: 'How it works', href: '#how' },
  { label: 'Security', href: '#security' },
  { label: 'Honest limits', href: '#limits' },
];

export interface HeroModeHighlight {
  id: 'create' | 'edit';
  badge: string;
  description: string;
  icon: IconName;
  href: string;
}

export const HERO_MODE_HIGHLIGHTS: HeroModeHighlight[] = [
  {
    id: 'create',
    badge: 'CREATE',
    description: 'Build a video from an idea, script, brief or visual reference.',
    icon: 'sparkles',
    href: '#create-mode',
  },
  {
    id: 'edit',
    badge: 'EDIT',
    description: 'Work with existing footage, analyze references and guide structured edits.',
    icon: 'film',
    href: '#edit-mode',
  },
];

export interface PhilosophyPrinciple {
  step: string;
  title: string;
  description: string;
  icon: IconName;
  tone: 'accent' | 'success' | 'ink';
}

export const PHILOSOPHY_PRINCIPLES: PhilosophyPrinciple[] = [
  {
    step: 'A',
    title: 'AI assists',
    description:
      'Research, writing, analysis, creative suggestions and structured production proposals.',
    icon: 'sparkles',
    tone: 'accent',
  },
  {
    step: 'B',
    title: 'You control',
    description:
      'Review proposals, refine decisions and approve the exact production plan before rendering.',
    icon: 'check',
    tone: 'success',
  },
  {
    step: 'C',
    title: 'Code produces',
    description:
      'Deterministic media processing, controlled rendering and technical output validation.',
    icon: 'layers',
    tone: 'ink',
  },
];

export interface ModeCapabilityItem {
  title: string;
  description: string;
  status: string;
  tone: 'success' | 'warn' | 'info';
  icon: IconName;
}

export const CREATE_CAPABILITIES: ModeCapabilityItem[] = [
  {
    title: 'Brand & Content Intelligence',
    description:
      'Provide brand documents, logos, colours, typography, audience context, scripts, product details, images and videos to shape an editable, versioned Brand Profile with source references, confidence markers and user approval.',
    status: 'Internal preview',
    tone: 'warn',
    icon: 'folder',
  },
  {
    title: 'Research & Idea Discovery',
    description:
      'Explore topics, content opportunities, market context and source-backed findings with research dates and freshness notes — separating evidence, observations and hypotheses without claiming virality.',
    status: 'Internal preview',
    tone: 'warn',
    icon: 'search',
  },
  {
    title: 'Script Studio',
    description:
      'Turn a creative brief into structured scripts with writing-style guidance, deterministic word-count targets, editorial and factual review, brand consistency checks and editable version history.',
    status: 'Available in beta',
    tone: 'success',
    icon: 'pen',
  },
  {
    title: 'Voice and Audio Planning',
    description:
      'Manage uploaded voice recordings, pronunciation guidance, segment pacing and alignment, audio QA checks, and voiceover generation when an external integration is configured.',
    status: 'Integration gated',
    tone: 'info',
    icon: 'waveform',
  },
  {
    title: 'Visual Reference Intelligence',
    description:
      'Inspect supplied references across composition, lighting, colour, camera treatment, motion, typography, transitions, pacing and supported audio traits to build an original, editable direction.',
    status: 'Available in beta',
    tone: 'success',
    icon: 'image',
  },
  {
    title: 'Storyboard and Production Planning',
    description:
      'Organize Video → Sequence → Scene → Shot → Visual and Audio Elements with timing, narration mapping, characters, backgrounds, camera notes, captions, sound, asset links, revision tracking and approval.',
    status: 'Cloud render pending',
    tone: 'warn',
    icon: 'layers2',
  },
];

export const EDIT_CAPABILITIES: ModeCapabilityItem[] = [
  {
    title: 'Upload Your Media',
    description:
      'Bring raw video footage, B-roll, voiceovers, music and audio, images, graphics, logos and reference videos organized inside project quotas and validated by file signature.',
    status: 'Internal preview',
    tone: 'warn',
    icon: 'upload',
  },
  {
    title: 'Understand Your Footage',
    description:
      'Inspect media metadata, scene and shot boundaries, visual quality, camera motion, repeated or frozen frames, speech and silence, source timestamps and available transcripts to use real clips rather than inventing media.',
    status: 'STT gated',
    tone: 'warn',
    icon: 'eye',
  },
  {
    title: 'Analyze Editing References',
    description:
      'Examine shot lengths, pacing, cut density, composition, colour, lighting, motion graphics, transitions, typography and sound design to build an editable style direction without copying protected sequences.',
    status: 'Internal preview',
    tone: 'warn',
    icon: 'target',
  },
  {
    title: 'Build an Edit Plan',
    description:
      'Prepare structured editing proposals with real media sources, valid in/out points, scene selection, B-roll, cut positions, transitions, visual and audio treatment, captions and dependencies.',
    status: 'Internal preview',
    tone: 'warn',
    icon: 'list',
  },
  {
    title: 'Conversational Editing',
    description:
      'Select a scene, shot, clip or range on the timeline, describe the desired change through the shared Composer, review FRAMORA’s structured edit proposal, and accept or reject it explicitly.',
    status: 'Internal preview',
    tone: 'warn',
    icon: 'edit',
  },
  {
    title: 'Review, Approve and Verify',
    description:
      'Bind approvals to exact plan revisions, run supported deterministic media processing, inspect the actual output file and run technical and editorial QA before marking any draft verified.',
    status: 'Cloud worker pending',
    tone: 'info',
    icon: 'shield',
  },
];

export interface StudioCardItem {
  title: string;
  modeScope: string;
  statusLabel: string;
  statusTone: 'success' | 'warn' | 'info';
  description: string;
  keyOutput: string;
  icon: IconName;
}

export const CREATIVE_STUDIOS: StudioCardItem[] = [
  {
    title: 'Script Studio',
    modeScope: 'CREATE',
    statusLabel: 'Available in beta',
    statusTone: 'success',
    description:
      'Turn ideas and creative briefs into structured narration. Develop writing styles, revise scripts, track word counts and refine content through an editable workflow.',
    keyOutput: 'Structured script and revisions',
    icon: 'pen',
  },
  {
    title: 'DNA Analyzer',
    modeScope: 'CREATE',
    statusLabel: 'Available in beta',
    statusTone: 'success',
    description:
      'Analyze transcripts and organize content findings using source evidence, labels, counterexamples and confidence. Identify patterns without presenting unverified assumptions as facts.',
    keyOutput: 'Evidence-backed findings',
    icon: 'dna',
  },
  {
    title: 'Reference Studio',
    modeScope: 'CREATE & EDIT',
    statusLabel: 'Available in beta',
    statusTone: 'success',
    description:
      'Analyze supplied visual references and create an editable visual direction using colour, composition, lighting, motion and pacing.',
    keyOutput: 'Editable visual style profile',
    icon: 'image',
  },
  {
    title: 'Video Studio',
    modeScope: 'CREATE & EDIT',
    statusLabel: 'In development',
    statusTone: 'warn',
    description:
      'Organize production plans, scenes and video output through a controlled media-processing workflow with measurable QA.',
    keyOutput: 'Production plan and validated output, where supported',
    icon: 'video',
  },
];

export interface WorkflowStage {
  number: string;
  title: string;
  description: string;
  artifactLabel: string;
  verified: boolean;
}

export const WORKFLOW_STAGES: WorkflowStage[] = [
  {
    number: '01',
    title: 'Bring Your Material',
    description:
      'Start with a creative brief, script, brand information, footage, voiceover or visual references.',
    artifactLabel: 'Inputs & verified uploads',
    verified: true,
  },
  {
    number: '02',
    title: 'Analyze and Plan',
    description:
      'Organize content, research, script revisions, media analysis and structured scene planning.',
    artifactLabel: 'Editable plan & evidence',
    verified: true,
  },
  {
    number: '03',
    title: 'Review and Approve',
    description:
      'Inspect proposed changes and explicitly approve the exact production revision.',
    artifactLabel: 'Hash-bound user approval',
    verified: true,
  },
  {
    number: '04',
    title: 'Render and Audit',
    description:
      'Run the supported media-processing pipeline and validate the actual output file.',
    artifactLabel: 'Local QA · Cloud worker pending',
    verified: false,
  },
];

export interface WorkspaceModePreviewItem {
  id: 'create' | 'edit';
  title: string;
  tagline: string;
  tags: string[];
  icon: IconName;
}

export const WORKSPACE_PREVIEW_MODES: WorkspaceModePreviewItem[] = [
  {
    id: 'create',
    title: 'CREATE',
    tagline: 'Build your story.',
    tags: ['Ideas', 'Research', 'Script', 'Storyboard'],
    icon: 'sparkles',
  },
  {
    id: 'edit',
    title: 'EDIT',
    tagline: 'Shape your footage.',
    tags: ['Media', 'Analysis', 'Edit plan', 'Review'],
    icon: 'film',
  },
];

export const PROJECT_CONTEXT_ITEMS: { label: string; icon: IconName }[] = [
  { label: 'Creative brief', icon: 'folder' },
  { label: 'Script', icon: 'pen' },
  { label: 'Visual references', icon: 'image' },
  { label: 'Footage', icon: 'video' },
  { label: 'Scenes', icon: 'layers2' },
  { label: 'Revisions', icon: 'list' },
];

export const WORKSPACE_SCENE_PROGRESSION = [
  { id: '01', label: 'Scene 01', caption: 'Brief & hook', widthPct: 22 },
  { id: '02', label: 'Scene 02', caption: 'Narrative flow', widthPct: 28 },
  { id: '03', label: 'Scene 03', caption: 'Visual edit', widthPct: 30 },
  { id: '04', label: 'Scene 04', caption: 'Review plan', widthPct: 20 },
] as const;

export interface ExperiencePillarItem {
  number: string;
  title: string;
  description: string;
  meta: string;
  icon: IconName;
}

export const EXPERIENCE_PILLARS: ExperiencePillarItem[] = [
  {
    number: '01',
    title: 'One connected workspace',
    description:
      'Keep your creative briefs, scripts, visual references, media and production planning organized within one project.',
    meta: 'Briefs · Scripts · References · Revisions',
    icon: 'folder',
  },
  {
    number: '02',
    title: 'AI-assisted creativity',
    description:
      'Develop ideas, explore research, refine scripts and understand visual references with structured AI assistance.',
    meta: 'AI planning · Deterministic media code',
    icon: 'sparkles',
  },
  {
    number: '03',
    title: 'Creative control through conversation',
    description:
      'Guide your work through one shared Composer. Describe what you want to create or edit, review structured suggestions and remain in control of important decisions.',
    meta: 'CREATE & EDIT · Editable proposals',
    icon: 'send',
  },
  {
    number: '04',
    title: 'From planning to production',
    description:
      'Connect creative briefs, scripts, scene planning and reviewable production workflows to bring your video projects closer to completion.',
    meta: 'Plan approval · Cloud render pending',
    icon: 'film',
  },
];

export interface HonestLimitItem {
  title: string;
  description: string;
}

export const HONEST_LIMITS: HonestLimitItem[] = [
  {
    title: 'No virality promises',
    description:
      'Research findings may reveal patterns, associations or hypotheses. They are not guaranteed audience outcomes.',
  },
  {
    title: 'No pixel-perfect duplication',
    description:
      'Reference analysis helps develop broad creative techniques. It does not claim to reproduce protected videos or their exact sequences.',
  },
  {
    title: 'No “unhackable” claim',
    description:
      'Security is continuously reviewed and improved. Public launch remains subject to the required remediation and independent verification.',
  },
];
