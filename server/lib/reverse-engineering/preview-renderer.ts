import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { STORAGE_DIR } from '../../db.ts';
import {
  ENGINE,
  compileTimeline,
  encodeVideo,
  masterVideo,
  mixAudio,
  renderShotFrames,
  renderStoryboardSheet,
  runQualityChecks,
  type Episode,
} from '../engine.ts';
import { ffmpeg } from '../media.ts';
import { sha256Hex } from '../canonical-hash.ts';
import { compileEditAstForPreview, type FramoraEditAst } from './edit-ast.ts';

export const FRAMORA_ORIGINAL_DEMO_PACK = {
  packId: 'framora-demo-vertical-v1',
  title: 'FRAMORA Original Demo • Reverse-Engineered Style Preview',
  attribution: '100% Original FRAMORA procedural demo frames & synthesized audio bed — zero third-party pixels reused.',
  beats: [
    'FRAMORA Original Demo: Opening Hook Timing',
    'Reverse-Engineered Beat Cut Rhythm',
    'Extracted Palette & Contrast Grade',
    'Pacing Window & Motion Cadence',
    'Caption Zone Safe-Area Framing',
    'Normalized Audio & Final Master Out',
  ],
};

export interface RenderedStylePreviewResult {
  demoPackId: string;
  aspectRatio: '9:16';
  targetDurationSec: 10;
  measuredDurationSec: number;
  width: number;
  height: number;
  rendererVersion: string;
  videoStorageKey: string;
  storyboardStorageKey: string;
  posterStorageKey: string;
  outputSha256: string;
  qaReport: Awaited<ReturnType<typeof runQualityChecks>>;
  qaPassed: boolean;
}

/**
 * Renders an exact 10-second, 9:16 (720x1280) preview using FRAMORA's deterministic engine (`engine.ts`)
 * and FRAMORA original demo content only — never copying reference video frames or external copyrighted media.
 */
export async function renderTenSecondVerticalDemoPreview(params: {
  styleProfileId: string;
  styleName: string;
  revisionId: string;
  revisionNumber: number;
  projectId: string;
  editAst: FramoraEditAst;
}): Promise<RenderedStylePreviewResult> {
  const compiled = compileEditAstForPreview(params.editAst);
  const previewDirRel = path.join('re-previews', params.styleProfileId, params.revisionId);
  const previewDirAbs = path.join(STORAGE_DIR, previewDirRel);
  const workDir = path.join(STORAGE_DIR, 'cache', 're-preview', `${params.revisionId}-${Date.now()}`);
  const framesDir = path.join(workDir, 'frames');
  const cacheDir = path.join(STORAGE_DIR, 'cache', 're-shot-cache');

  await fsp.mkdir(previewDirAbs, { recursive: true });
  await fsp.mkdir(framesDir, { recursive: true });

  try {
    const shots = compiled.shotDurationsSec.map((dur, idx) => {
      const beatNames = ['Hook', 'Tension', 'Insight', 'Proof', 'Turn', 'Payoff', 'CTA'];
      const shotTypes = ['title-card', 'kinetic-text', 'list-beat', 'quote-card', 'diagram', 'transition', 'cta-card'];
      const beat = idx === compiled.shotDurationsSec.length - 1 ? 'CTA' : beatNames[idx % beatNames.length];
      const shotType = idx === 0 ? 'title-card' : idx === compiled.shotDurationsSec.length - 1 ? 'cta-card' : shotTypes[1 + (idx % 5)];
      const text = FRAMORA_ORIGINAL_DEMO_PACK.beats[idx % FRAMORA_ORIGINAL_DEMO_PACK.beats.length];
      const fingerprint = sha256Hex(
        JSON.stringify({
          astHash: compiled.astHash,
          idx,
          beat,
          shotType,
          text,
          palette: compiled.palette,
          dur,
        }),
      ).slice(0, 24);
      return { index: idx, beat, shotType, text, duration: dur, fingerprint };
    });

    const episode: Episode = {
      engine: ENGINE.engineId,
      projectId: params.projectId,
      title: `${params.styleName} — 10s Demo Preview`,
      language: 'en',
      format: 'short',
      aspectRatio: '9:16',
      width: 720,
      height: 1280,
      fps: 30,
      style: {
        id: params.styleProfileId,
        name: params.styleName,
        version: params.revisionNumber,
        palette: compiled.palette,
      },
      referenceProfile: {
        id: params.styleProfileId,
        name: params.styleName,
        palette: [compiled.palette.bg, compiled.palette.surface, compiled.palette.accent],
        pacing: params.editAst.pacing.tempo,
      },
      audio: {
        voiceoverAssetId: null,
        duration: 10,
        timingSource: 'estimated',
      },
      shots,
      script: FRAMORA_ORIGINAL_DEMO_PACK.beats.slice(0, compiled.shotCount).join('. '),
    };

    const timeline = compileTimeline(episode, shots);
    await renderShotFrames(timeline, episode, framesDir, cacheDir);

    const storyboardAbs = path.join(previewDirAbs, 'storyboard.png');
    await renderStoryboardSheet(framesDir, storyboardAbs, `${params.styleName} • 10s 9:16 Demo`);

    const rawVideo = path.join(workDir, 'encoded.mp4');
    await encodeVideo(framesDir, timeline, null, rawVideo);

    const mixedVideo = path.join(workDir, 'mixed.mp4');
    await mixAudio(rawVideo, null, mixedVideo, 10);

    // Apply strictly bounded allowlisted AST visual color/vignette finish before final mastering
    const eqVideo = path.join(workDir, 'graded.mp4');
    const vfParts = [
      `eq=brightness=${compiled.ffmpegColorEq.brightness}:contrast=${compiled.ffmpegColorEq.contrast}:saturation=${compiled.ffmpegColorEq.saturation}`,
    ];
    if (compiled.ffmpegColorEq.vignetteAngleRad > 0.02) {
      vfParts.push(`vignette=angle=${compiled.ffmpegColorEq.vignetteAngleRad}`);
    }
    vfParts.push('format=yuv420p');

    const gradeRes = await ffmpeg(
      [
        '-y',
        '-i', mixedVideo,
        '-vf', vfParts.join(','),
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '22',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'copy',
        '-t', '10',
        eqVideo,
      ],
      { timeoutMs: 120_000 },
    );
    const gradedInput = gradeRes.code === 0 && fs.existsSync(eqVideo) ? eqVideo : mixedVideo;

    const finalAbs = path.join(previewDirAbs, 'preview-10s-9x16.mp4');
    await masterVideo(gradedInput, finalAbs);

    // Export poster PNG from shot 0
    const posterAbs = path.join(previewDirAbs, 'poster.png');
    const shot0 = path.join(framesDir, 'shot_000.png');
    if (fs.existsSync(shot0)) {
      await fsp.copyFile(shot0, posterAbs);
    }

    const qaReport = await runQualityChecks(finalAbs, {
      width: 720,
      height: 1280,
      minDuration: 9.8,
    });
    const finalBuf = await fsp.readFile(finalAbs);
    const outputSha256 = sha256Hex(finalBuf);

    const durationCloseToTen = Math.abs((qaReport.file.durationSec || 0) - 10) <= 0.6;
    const isExact916 = qaReport.file.width === 720 && qaReport.file.height === 1280;
    const qaPassed = Boolean(qaReport.pass && durationCloseToTen && isExact916);

    return {
      demoPackId: FRAMORA_ORIGINAL_DEMO_PACK.packId,
      aspectRatio: '9:16',
      targetDurationSec: 10,
      measuredDurationSec: qaReport.file.durationSec,
      width: qaReport.file.width,
      height: qaReport.file.height,
      rendererVersion: ENGINE.engineId,
      videoStorageKey: `${previewDirRel.replace(/\\/g, '/')}/preview-10s-9x16.mp4`,
      storyboardStorageKey: `${previewDirRel.replace(/\\/g, '/')}/storyboard.png`,
      posterStorageKey: fs.existsSync(posterAbs) ? `${previewDirRel.replace(/\\/g, '/')}/poster.png` : '',
      outputSha256,
      qaReport,
      qaPassed,
    };
  } finally {
    await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
