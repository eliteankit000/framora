import {
  Session,
  Message,
  ModelOption,
  FileTreeNode,
  FileDiffSummary,
  UserProfile,
} from './types';

export const INITIAL_USER: UserProfile = {
  name: 'Alex Rivera',
  email: 'alex@framora.video',
  avatarUrl: '',
  plan: 'Pro',
  tokensUsed: 420850,
  tokenLimit: 1000000,
};

export const AVAILABLE_MODELS: ModelOption[] = [
  {
    id: 'framora-cinema-3.7',
    name: 'FRAMORA Cinema 3.7',
    badge: 'Default',
    description: 'Kinetic typography, 3D particles & seamless beat transitions',
  },
  {
    id: 'framora-realism-4.0',
    name: 'FRAMORA Realism 4.0',
    badge: 'Pro',
    description: 'Hyper-realistic lighting, depth maps & cinematic color grading',
  },
  {
    id: 'framora-fastclip-3.5',
    name: 'FRAMORA FastClip 3.5',
    badge: 'Fast',
    description: 'Ultra-low latency rendering for social reels & viral shorts',
  },
  {
    id: 'framora-animator-pro',
    name: 'FRAMORA Animator Pro',
    badge: 'Studio',
    description: 'Complex 2D/3D motion graphics, character rigging & logo reveals',
  },
];

export const MOCK_SESSIONS: Session[] = [
  {
    id: 'sess-today-1',
    title: 'Wireless Earbuds Promo Reel — 9:16 Kinetic Captions',
    repo: 'Reel / Promo',
    branch: '9:16 • 30s',
    status: 'running',
    group: 'today',
    updatedAt: '12m ago',
    aspectRatio: '9:16',
    duration: '30s',
  },
  {
    id: 'sess-today-2',
    title: 'Podcast Clip Highlight — Animated Audiogram Waveform',
    repo: 'Shorts / Captions',
    branch: '9:16 • 60s',
    status: 'done',
    group: 'today',
    updatedAt: '2h ago',
    aspectRatio: '9:16',
    duration: '60s',
  },
  {
    id: 'sess-yesterday-1',
    title: 'Minimalist Brand Logo Reveal & Particle Dissolve',
    repo: 'Branding / Intro',
    branch: '16:9 • 15s',
    status: 'idle',
    group: 'yesterday',
    updatedAt: '1d ago',
    aspectRatio: '16:9',
    duration: '15s',
  },
  {
    id: 'sess-yesterday-2',
    title: 'Kinetic Text Teaser for Summer Streetwear Drop',
    repo: 'Kinetic Text',
    branch: '9:16 • 15s',
    status: 'done',
    group: 'yesterday',
    updatedAt: '1d ago',
    aspectRatio: '9:16',
    duration: '15s',
  },
  {
    id: 'sess-prev-1',
    title: 'SaaS Platform Feature Explainer — 3D Motion Flow',
    repo: 'Motion Graphics',
    branch: '16:9 • 60s',
    status: 'done',
    group: 'previous_7_days',
    updatedAt: '4d ago',
    aspectRatio: '16:9',
    duration: '60s',
  },
  {
    id: 'sess-prev-2',
    title: 'Square Format Instagram Carousel Motion Teaser',
    repo: 'Square / Social',
    branch: '1:1 • 15s',
    status: 'done',
    group: 'previous_7_days',
    updatedAt: '6d ago',
    aspectRatio: '1:1',
    duration: '15s',
  },
  {
    id: 'sess-older-1',
    title: 'Cyberpunk Event Promo with Glitch & Bass Drop',
    repo: 'Event / Trailer',
    branch: '9:16 • 30s',
    status: 'done',
    group: 'older',
    updatedAt: '2w ago',
    aspectRatio: '9:16',
    duration: '30s',
  },
  {
    id: 'sess-older-2',
    title: 'Customer Testimonial Reel with B-Roll & Subtitles',
    repo: 'Testimonial',
    branch: '9:16 • 45s',
    status: 'idle',
    group: 'older',
    updatedAt: '3w ago',
    aspectRatio: '9:16',
    duration: '60s',
  },
];

export const MOCK_DIFF_SUMMARY: FileDiffSummary = {
  id: 'diff-scene-2',
  filename: 'Scene 2: Bass Drop & Headline',
  additions: 3,
  deletions: 1,
  previewLines: [
    { type: 'same', text: "Cut 02: Macro Earbud Zoom (0:03.200 - 0:08.400)", numOld: 1, numNew: 1 },
    { type: 'del', text: "- Transition: Hard Cut (0ms)", numOld: 2 },
    { type: 'add', text: "+ Transition: Dynamic Whip Pan (180ms) + Bass Rumble Impact", numNew: 2 },
    { type: 'add', text: "+ Typography: 'Silence The Chaos' (Scale: 1.25x -> 1.0x on beat)", numNew: 3 },
    { type: 'add', text: "+ Color Grade: Warm Terracotta Glow (Lut: #D97757 / Saturation: +14%)", numNew: 4 },
  ],
  unifiedDiff: `--- a/scenes/scene-02-breakdown.json
+++ b/scenes/scene-02-breakdown.json
@@ -8,4 +8,18 @@
- "transition": "hard_cut",
- "color_grade": "neutral",
+ "transition": "dynamic_whip_pan",
+ "transition_duration_ms": 180,
+ "sound_effect": "bass_drop_rumble_sub_sweep.wav",
+ "typography": {
+   "headline": "SILENCE THE CHAOS",
+   "style": "kinetic_impact",
+   "highlight_color": "#D97757",
+   "beat_sync_keyframes": [0.0, 0.45, 1.2, 2.1]
+ },
+ "color_grade": {
+   "look": "warm_terracotta_film",
+   "saturation": 1.14,
+   "highlight_tint": "#D97757"
+ }`,
};

export const MOCK_MESSAGES: Message[] = [
  {
    id: 'msg-1',
    role: 'user',
    content: 'Create a high-energy 9:16 Instagram Reel promoting our new wireless earbuds. Include an arresting hook in the first 2 seconds, kinetic typography captions with bold terracotta highlights, beat-synced cuts to the electronic audio bed, and an elegant particle logo reveal outro.',
    timestamp: '10:42 AM',
    attachments: [
      { id: 'att-1', name: 'audio/neon-beat-128bpm.wav', type: 'file', size: '3.4 MB' },
      { id: 'att-2', name: 'footage/earbud-macro-render.mp4', type: 'file', size: '8.2 MB' },
    ],
  },
  {
    id: 'msg-2',
    role: 'assistant',
    content: `I've directed the video storyboard and compiled the motion shot timeline for your 9:16 wireless earbuds reel:

1. **Scene 1 (0:00 - 0:03)**: Dynamic camera push-in on the matte-black earbud with arresting kinetic text: **"Silence The Chaos"**.
2. **Scene 2 (0:03 - 0:14)**: Fast rhythm cuts syncing with bass drop + audio waveform ripple frequency pulse.
3. **Scene 3 (0:14 - 0:24)**: Lifestyle action footage montage with animated captions and warm terracotta brand highlight.
4. **Scene 4 (0:24 - 0:30)**: Minimalist logo reveal with glowing 3D particle dissolve and call-to-action button.`,
    timestamp: '10:43 AM',
    thinking: {
      isExpanded: true,
      content: `• Directing scene flow & rhythm...
• Detected 128 BPM electronic audio bed with heavy 4-on-the-floor kick pattern.
• Structured 4 distinct scenes with 1.8s average cut cadence for high viral retention.
• Applied kinetic typography font with bold terracotta (#D97757) emphasis and spring easing.
• Integrated audio ducking (-14 LUFS) and synced frame transitions to peak transient frequencies.`,
    },
    toolCalls: [
      {
        id: 'tc-1',
        type: 'file',
        summary: 'Loaded asset: audio/neon-beat-128bpm.wav (30s stereo)',
        status: 'done',
        commandOrPath: 'assets/audio/neon-beat-128bpm.wav',
        output: `Sample Rate: 48000 Hz | Bitrate: 320 kbps | BPM: 128 | Transients detected: 64 beats`,
      },
      {
        id: 'tc-2',
        type: 'search',
        summary: "Finding stock footage: query 'urban runner neon night 4k' (5 clips matched)",
        status: 'done',
        commandOrPath: 'stock:library?q=urban+runner+neon+night+4k&aspect=9:16',
        output: `Match 1: clip_runner_neon_01.mp4 (4k, 60fps)
Match 2: clip_earbud_subway_commute.mp4 (4k, 60fps)
Match 3: clip_gym_focus_closeup.mp4 (4k, 60fps)`,
      },
      {
        id: 'tc-3',
        type: 'edit',
        summary: 'Updated scene: timing aligned to 128 BPM transient peaks',
        status: 'done',
        commandOrPath: 'timeline:align-cuts --bpm=128 --quantize=16th',
        output: `Scene 1 -> Cut at 00:03.200 (Beat 8)
Scene 2 -> Cut at 00:14.400 (Beat 32)
Scene 3 -> Cut at 00:24.000 (Beat 52)`,
      },
      {
        id: 'tc-4',
        type: 'terminal',
        summary: 'Rendering scene: Scene 2 bass-drop kinetic typography (ProRes 422)',
        status: 'done',
        commandOrPath: 'ffmpeg -i clip.mp4 -vf "framora_kinetic_text=text=SILENCE THE CHAOS" -r 60 preview.mp4',
        output: `[framora-engine] Frame 1..720 encoded @ 142 fps (GPU NVENC accelerated)
[framora-engine] Quality score: 96/100 | Loudness: -14.1 LUFS | True peak: -1.0 dBTP`,
      },
    ],
    todoCard: {
      title: 'Storyboard (4 Scenes)',
      items: [
        { id: 'td-1', text: 'Scene 1: Hook & Kinetic Headline (0:00 - 0:03)', status: 'completed' },
        { id: 'td-2', text: 'Scene 2: Sound design & bass-drop frequency sync (0:03 - 0:14)', status: 'completed' },
        { id: 'td-3', text: 'Scene 3: B-roll action montage & auto-captions (0:14 - 0:24)', status: 'in_progress' },
        { id: 'td-4', text: 'Scene 4: Logo reveal outro & call-to-action (0:24 - 0:30)', status: 'pending' },
      ],
    },
    permissionRequest: {
      id: 'perm-1',
      command: 'render-pipeline --preset=ultra-hdr --format=9:16 --fps=60 --color-grade=terracotta-warm',
      description: 'Render high-resolution 1080x1920 60fps video preview with GPU motion blur and audio mastering (-14 LUFS)?',
      status: 'pending',
    },
    fileDiffs: [MOCK_DIFF_SUMMARY],
  },
];

export const MOCK_FILE_TREE: FileTreeNode = {
  id: 'root',
  name: 'Project Assets',
  type: 'folder',
  path: '/',
  children: [
    {
      id: 'audio-folder',
      name: 'Audio & Music',
      type: 'folder',
      path: '/audio',
      children: [
        {
          id: 'aud-beat',
          name: 'neon-beat-128bpm.wav',
          type: 'file',
          path: '/audio/neon-beat-128bpm.wav',
          size: '3.4 MB',
          language: 'audio',
          content: `Format: WAV (PCM 24-bit, 48 kHz)\nBPM: 128\nDuration: 00:30.000\nKey: D Minor\nLoudness: -14.2 LUFS`,
        },
        {
          id: 'aud-sfx',
          name: 'bass-drop-rumble.wav',
          type: 'file',
          path: '/audio/bass-drop-rumble.wav',
          size: '420 KB',
          language: 'audio',
          content: `Format: Sub Sweep Impact\nDuration: 00:01.800`,
        },
      ],
    },
    {
      id: 'footage-folder',
      name: 'Video Footage',
      type: 'folder',
      path: '/footage',
      children: [
        {
          id: 'vid-macro',
          name: 'earbud-macro-render.mp4',
          type: 'file',
          path: '/footage/earbud-macro-render.mp4',
          size: '8.2 MB',
          language: 'video',
          content: `Resolution: 1080x1920 (9:16)\nCodec: H.264 / 60 fps\nDuration: 00:03.200`,
        },
        {
          id: 'vid-runner',
          name: 'urban-runner-night.mp4',
          type: 'file',
          path: '/footage/urban-runner-night.mp4',
          size: '14.6 MB',
          language: 'video',
          content: `Resolution: 1080x1920 (9:16)\nCodec: ProRes 422\nDuration: 00:10.800`,
        },
      ],
    },
    {
      id: 'brand-folder',
      name: 'Brand Kit',
      type: 'folder',
      path: '/brand',
      children: [
        {
          id: 'brand-logo',
          name: 'framora-logo-mark.svg',
          type: 'file',
          path: '/brand/framora-logo-mark.svg',
          size: '4.8 KB',
          language: 'svg',
          content: `<svg viewBox="0 0 64 64" fill="#D97757">...</svg>`,
        },
        {
          id: 'brand-font',
          name: 'typography-preset.json',
          type: 'file',
          path: '/brand/typography-preset.json',
          size: '1.2 KB',
          language: 'json',
          content: `{\n  "fontFamily": "Inter Display",\n  "headlineWeight": 800,\n  "highlightColor": "#D97757",\n  "motion": "kinetic_pop"\n}`,
        },
      ],
    },
  ],
};

export const MOCK_TERMINAL_OUTPUT = [
  { type: 'command', text: '[framora-engine] Initializing video render pipeline...' },
  { type: 'info', text: '  [preset] 1080x1920 (9:16 Reels/Shorts), 60.00 fps, ProRes 422 proxy' },
  { type: 'info', text: '  [audio] Decoding neon-beat-128bpm.wav: peak -0.8 dBTP, loudness -14.1 LUFS' },
  { type: 'success', text: '  ✔ Scene 1/4 rendered: 192 frames encoded (macro camera zoom)' },
  { type: 'success', text: '  ✔ Scene 2/4 rendered: 672 frames encoded (kinetic text + bass drop sync)' },
  { type: 'success', text: '  ✔ Scene 3/4 rendered: 576 frames encoded (dynamic b-roll montage)' },
  { type: 'success', text: '  ✔ Scene 4/4 rendered: 360 frames encoded (particle logo reveal)' },
  { type: 'info', text: '  [mix] Applying sidechain compression and master limiter (-14.0 LUFS target)' },
  { type: 'success', text: '  ✔ Video rendered successfully in 2.41s (Real-time speed: 12.4x)' },
  { type: 'prompt', text: 'framora-render:~/output/reel-final.mp4 ready for export' },
];
