import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { HAS_FFMPEG, PYTHON, buildChildProcessEnv } from '../media.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED } from '../render-capability.ts';
import { checkDockerAvailable } from '../sandbox/sandbox-runner.ts';

const execFileAsync = promisify(execFile);

export type CapabilityTruthState = 'measured' | 'inferred' | 'unavailable' | 'blocked';

export interface ReAnalyzerCapability {
  id: string;
  group: 'intake' | 'visual_motion' | 'color_framing' | 'typography' | 'audio' | 'synthesis' | 'rendering' | 'governance';
  label: string;
  state: CapabilityTruthState;
  engine: string;
  reason: string;
  dependsOn: string[];
}

export interface ReEnvironmentProbe {
  probedAt: string;
  ffmpegAvailable: boolean;
  pythonAvailable: boolean;
  pythonModules: Record<string, boolean>;
  dockerAvailable: boolean;
  cloudRenderConfigured: boolean;
  openaiConfigured: boolean;
  anthropicConfigured: boolean;
}

let cachedProbe: { value: ReEnvironmentProbe; expiresAt: number } | null = null;

export function resetCapabilityProbeCache(): void {
  cachedProbe = null;
}

export async function probeReverseEngineeringEnvironment(forceRefresh = false): Promise<ReEnvironmentProbe> {
  const nowMs = Date.now();
  if (!forceRefresh && cachedProbe && cachedProbe.expiresAt > nowMs) {
    return cachedProbe.value;
  }

  const pyModules = {
    PIL: false,
    numpy: false,
    scipy: false,
    cv2: false,
    scenedetect: false,
    faster_whisper: false,
    demucs: false,
    rapidocr_onnxruntime: false,
    easyocr: false,
  };

  let pythonAvailable = false;
  try {
    const checkScript = [
      'import importlib.util, json',
      `mods = ${JSON.stringify(Object.keys(pyModules))}`,
      'print(json.dumps({m: importlib.util.find_spec(m) is not None for m in mods}))',
    ].join('; ');
    const { stdout } = await execFileAsync(PYTHON, ['-c', checkScript], {
      timeout: 12_000,
      maxBuffer: 256 * 1024,
      env: buildChildProcessEnv(process.env),
    });
    pythonAvailable = true;
    const parsed = JSON.parse(stdout.trim() || '{}') as Record<string, boolean>;
    for (const k of Object.keys(pyModules)) {
      pyModules[k as keyof typeof pyModules] = Boolean(parsed[k]);
    }
  } catch {
    pythonAvailable = fs.existsSync(PYTHON);
  }

  let dockerAvailable = false;
  try {
    const dockerStatus = await checkDockerAvailable();
    dockerAvailable = Boolean(dockerStatus?.available);
  } catch {
    dockerAvailable = false;
  }

  const probe: ReEnvironmentProbe = {
    probedAt: new Date().toISOString(),
    ffmpegAvailable: HAS_FFMPEG,
    pythonAvailable,
    pythonModules: pyModules,
    dockerAvailable,
    cloudRenderConfigured: CLOUD_RENDER_WORKER_CONFIGURED,
    openaiConfigured: Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 8),
    anthropicConfigured: Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim().length > 8),
  };

  cachedProbe = { value: probe, expiresAt: nowMs + 60_000 };
  return probe;
}

export function buildAnalyzerCapabilityRegistry(env: ReEnvironmentProbe): ReAnalyzerCapability[] {
  const hasCoreMedia = env.ffmpegAvailable && env.pythonAvailable && env.pythonModules.PIL && env.pythonModules.numpy;
  const hasAudioDsp = hasCoreMedia && env.pythonModules.scipy;

  return [
    {
      id: 'A1_MEDIA_CONTAINER_PROBE',
      group: 'intake',
      label: 'Container, Stream, VFR & Rotation Inspection',
      state: env.ffmpegAvailable ? 'measured' : 'unavailable',
      engine: 'ffprobe JSON stream inspector',
      reason: env.ffmpegAvailable ? 'ffprobe available for packet/stream telemetry' : 'ffprobe binary missing',
      dependsOn: ['ffprobe'],
    },
    {
      id: 'A2_TIMESTAMP_FRAME_INDEX',
      group: 'intake',
      label: 'Rational FPS & Timestamp Normalization',
      state: env.ffmpegAvailable ? 'measured' : 'unavailable',
      engine: 'ffprobe r_frame_rate / avg_frame_rate alignment',
      reason: env.ffmpegAvailable ? 'Exact rational timebase mapping enabled' : 'ffprobe binary missing',
      dependsOn: ['ffprobe'],
    },
    {
      id: 'A3_NORMALIZED_PROXY_AND_STRIPS',
      group: 'intake',
      label: 'Contact Sheet & Temporal Motion Strip Synthesis',
      state: hasCoreMedia ? 'measured' : 'unavailable',
      engine: 'ffmpeg + Pillow',
      reason: hasCoreMedia ? 'Produces timestamped contact sheets and temporal strips inside job workspace' : 'ffmpeg or Pillow missing',
      dependsOn: ['ffmpeg', 'PIL', 'numpy'],
    },
    {
      id: 'A4_CHECKSUM_PROVENANCE',
      group: 'intake',
      label: 'SHA-256 Asset Checksum & Quarantine Gate',
      state: 'measured',
      engine: 'node:crypto + project_assets scan_status gate',
      reason: 'Verifies clean scan status, project match, and immutable SHA-256 provenance',
      dependsOn: ['node:crypto'],
    },
    {
      id: 'A5_EXTERNAL_URL_DOWNLOAD',
      group: 'intake',
      label: 'External URL Downloader (yt-dlp)',
      state: 'blocked',
      engine: 'yt-dlp (disabled)',
      reason: 'Direct creator upload with rights attestation only; third-party URL scraping is intentionally blocked',
      dependsOn: ['yt-dlp'],
    },
    {
      id: 'B1_SHOT_CUT_DETECTION',
      group: 'visual_motion',
      label: 'Shot Boundary & Hard-Cut Detection',
      state: hasCoreMedia ? 'measured' : 'unavailable',
      engine: 'ffmpeg scene score + numpy HSV histogram delta',
      reason: hasCoreMedia
        ? env.pythonModules.scenedetect
          ? 'PySceneDetect + ffmpeg histogram fusion active'
          : 'Measured via ffmpeg scene detection and numpy histogram delta (scenedetect optional package not installed)'
        : 'ffmpeg or numpy missing',
      dependsOn: ['ffmpeg', 'numpy'],
    },
    {
      id: 'B2_CUT_CLASSIFICATION_FLASH_FADE',
      group: 'visual_motion',
      label: 'Fade, Dissolve & Flash Transition Classification',
      state: hasCoreMedia ? 'measured' : 'unavailable',
      engine: 'numpy luminance curve & delta classifier',
      reason: hasCoreMedia ? 'Measures dark/bright fades, abrupt cuts, and luma flash spikes' : 'numpy or ffmpeg missing',
      dependsOn: ['ffmpeg', 'numpy'],
    },
    {
      id: 'B3_PACING_CURVE_AND_CADENCE',
      group: 'visual_motion',
      label: 'Cuts/Min, Hook Length & Shot Duration Distribution',
      state: hasCoreMedia ? 'measured' : 'unavailable',
      engine: 'deterministic shot cadence analyzer',
      reason: hasCoreMedia ? 'Computes opening hook duration, median/p90 shot lengths, and acceleration curve' : 'shot boundaries unavailable',
      dependsOn: ['B1_SHOT_CUT_DETECTION'],
    },
    {
      id: 'B4_FRAME_MOTION_ENERGY',
      group: 'visual_motion',
      label: 'Inter-Frame Motion Energy & Activity Series',
      state: hasCoreMedia ? 'measured' : 'unavailable',
      engine: 'numpy spatial block displacement & luma flux',
      reason: hasCoreMedia ? 'Measures frame-to-frame motion energy curve across sampled frames' : 'numpy missing',
      dependsOn: ['numpy'],
    },
    {
      id: 'B5_CAMERA_TRAJECTORY_OPTICAL_FLOW',
      group: 'visual_motion',
      label: 'Dense Optical Flow & Camera Trajectory (Pan/Zoom)',
      state: env.pythonModules.cv2 ? 'inferred' : 'unavailable',
      engine: env.pythonModules.cv2 ? 'opencv optical flow' : 'none (cv2 not installed)',
      reason: env.pythonModules.cv2
        ? 'Optical flow heuristic requires human review'
        : 'OpenCV / RAFT optical-flow runtime is not installed in Python environment',
      dependsOn: ['cv2'],
    },
    {
      id: 'C1_DOMINANT_PALETTE_EXTRACTION',
      group: 'color_framing',
      label: 'Global & Per-Shot Dominant Palette Extraction',
      state: hasCoreMedia ? 'measured' : 'unavailable',
      engine: 'Pillow median-cut + numpy perceptual clustering',
      reason: hasCoreMedia ? 'Extracts weighted hex swatches across sampled frames and shots' : 'Pillow or numpy missing',
      dependsOn: ['PIL', 'numpy'],
    },
    {
      id: 'C2_LUMA_CONTRAST_SATURATION_TEMP',
      group: 'color_framing',
      label: 'Luminance, Contrast, Saturation & Warm/Cool Bias',
      state: hasCoreMedia ? 'measured' : 'unavailable',
      engine: 'numpy Rec.709 colorimeter metrics',
      reason: hasCoreMedia ? 'Computes frame luminance percentiles, RMS contrast, saturation, and warmth index' : 'numpy missing',
      dependsOn: ['numpy'],
    },
    {
      id: 'C3_FRAMING_LETTERBOX_VIGNETTE_SPLIT',
      group: 'color_framing',
      label: 'Aspect Framing, Letterbox, Vignette & Split-Screen Detection',
      state: hasCoreMedia ? 'measured' : 'unavailable',
      engine: 'numpy spatial edge & border luminance analyzer',
      reason: hasCoreMedia ? 'Measures black bar letterbox/pillarbox ratios, corner falloff, and split seams' : 'numpy missing',
      dependsOn: ['numpy'],
    },
    {
      id: 'C4_SUBJECT_SALIENT_BBOX_DEPTH',
      group: 'color_framing',
      label: 'Subject Segmentation & Depth-of-Field Estimation',
      state: 'unavailable',
      engine: 'none (SAM / depth model not installed)',
      reason: 'Object segmentation and depth-estimation models are not installed on host',
      dependsOn: ['cv2'],
    },
    {
      id: 'D1_SUBTITLE_BAND_CONTRAST_HEURISTIC',
      group: 'typography',
      label: 'Subtitle Safe-Zone Edge Activity Heuristic',
      state: hasCoreMedia ? 'inferred' : 'unavailable',
      engine: 'numpy lower/center-third high-contrast edge density',
      reason: hasCoreMedia
        ? 'Infers likely caption safe-zone region from edge density only; requires human confirmation (no OCR)'
        : 'numpy missing',
      dependsOn: ['numpy'],
    },
    {
      id: 'D2_OCR_TEXT_AND_FONT_RECOGNITION',
      group: 'typography',
      label: 'On-Screen Text OCR & Font Family Classification',
      state: env.pythonModules.rapidocr_onnxruntime || env.pythonModules.easyocr ? 'inferred' : 'unavailable',
      engine: 'none (rapidocr / easyocr not installed)',
      reason: 'No OCR or font-classification model is installed; typography remains unverified unless edited by creator',
      dependsOn: ['rapidocr_onnxruntime'],
    },
    {
      id: 'E1_LOUDNESS_TRUE_PEAK_SILENCE',
      group: 'audio',
      label: 'EBU R128 Loudness, True Peak & Silence Gap Detection',
      state: env.ffmpegAvailable ? 'measured' : 'unavailable',
      engine: 'ffmpeg loudnorm + silencedetect',
      reason: env.ffmpegAvailable ? 'Measures integrated LUFS, true peak dBTP, LRA, and silence ratio' : 'ffmpeg missing',
      dependsOn: ['ffmpeg'],
    },
    {
      id: 'E2_WAVEFORM_AND_SPECTRAL_BANDS',
      group: 'audio',
      label: 'Audio Waveform Envelope & Spectral Band Energy',
      state: hasAudioDsp ? 'measured' : 'unavailable',
      engine: 'ffmpeg PCM + numpy/scipy STFT',
      reason: hasAudioDsp ? 'Computes RMS envelope, spectral centroid, and bass/mid/presence distribution' : 'scipy or ffmpeg missing',
      dependsOn: ['ffmpeg', 'numpy', 'scipy'],
    },
    {
      id: 'E3_TEMPO_AND_BEAT_GRID',
      group: 'audio',
      label: 'Spectral Flux Onset & BPM Tempo Estimation',
      state: hasAudioDsp ? 'inferred' : 'unavailable',
      engine: 'scipy autocorrelation onset peak estimator',
      reason: hasAudioDsp
        ? 'Estimates BPM and beat regularity from spectral flux onsets; half/double-time ambiguity flagged for review'
        : 'scipy missing',
      dependsOn: ['scipy'],
    },
    {
      id: 'E4_SPEECH_ASR_AND_WORD_TIMESTAMPS',
      group: 'audio',
      label: 'Automatic Speech Recognition & Word Timestamps',
      state: env.pythonModules.faster_whisper ? 'measured' : 'unavailable',
      engine: 'none (faster_whisper not installed)',
      reason: 'faster_whisper is not installed and remote ASR transcription is unconfigured',
      dependsOn: ['faster_whisper'],
    },
    {
      id: 'E5_VOCAL_STEM_SEPARATION',
      group: 'audio',
      label: 'Music vs Speech Source Separation (Demucs)',
      state: env.pythonModules.demucs ? 'measured' : 'unavailable',
      engine: 'none (demucs not installed)',
      reason: 'demucs audio source separation package is not installed on host',
      dependsOn: ['demucs'],
    },
    {
      id: 'F1_MULTI_VIDEO_RECURRENCE_AND_CONFLICTS',
      group: 'synthesis',
      label: 'Cross-Video Recurrence, Outlier & Conflict Aggregator',
      state: 'measured',
      engine: 'deterministic multi-source dispersion & provenance aggregator',
      reason: 'Separates recurring cross-video conventions from single-video anomalies and conflicting roles',
      dependsOn: [],
    },
    {
      id: 'G1_EDIT_AST_COMPILER',
      group: 'synthesis',
      label: 'FRAMORA Edit AST Compiler & Allowlist Validator',
      state: 'measured',
      engine: 'Zod-validated EditAST v1 schema + deterministic compiler',
      reason: 'Enforces structural invariants and compiles allowlisted rules without raw shell or FFmpeg string injection',
      dependsOn: [],
    },
    {
      id: 'H1_DEMO_10S_9X16_PREVIEW_RENDERER',
      group: 'rendering',
      label: '10s 9:16 Original-Asset Demo Preview Renderer',
      state: env.ffmpegAvailable && env.pythonAvailable && env.pythonModules.PIL ? 'measured' : 'unavailable',
      engine: 'engine.ts deterministic compositor + qa-verifier.ts',
      reason:
        env.ffmpegAvailable && env.pythonAvailable && env.pythonModules.PIL
          ? 'Renders exact 10s 9:16 demo preview from FRAMORA-approved original assets; full cloud render worker remains gated separately'
          : 'ffmpeg or Python Pillow unavailable',
      dependsOn: ['ffmpeg', 'PIL'],
    },
    {
      id: 'I1_PROMPT_TO_DIFF_PLANNER',
      group: 'synthesis',
      label: 'Revision-Bound Prompt-to-Diff AST Refiner',
      state: 'measured',
      engine: env.openaiConfigured ? 'LLM JSON-diff + deterministic schema guard' : 'deterministic allowlisted JSON-diff planner',
      reason: env.openaiConfigured
        ? 'Uses schema-validated LLM diff proposals with expectedBaseHash concurrency lock'
        : 'Uses deterministic allowlisted JSON-diff planner (external LLM key unset; zero arbitrary code generation)',
      dependsOn: [],
    },
    {
      id: 'J1_PUBLIC_CURATED_PUBLISHING',
      group: 'governance',
      label: 'Curated Public Style Submission & Admin Verification Queue',
      state: 'measured',
      engine: 're_style_submissions + B-01 hardened animation_styles state machine',
      reason: 'Private by default; public catalog entry requires explicit creator rights attestation and admin verification',
      dependsOn: [],
    },
  ];
}
