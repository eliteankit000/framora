import fs from 'node:fs';
import path from 'node:path';
import { now, STORAGE_DIR, uid, type TxClient } from '../../db.ts';
import { sha256Canonical, sha256Hex } from '../canonical-hash.ts';
import { HAS_FFMPEG, ffmpeg, probeMedia } from '../media.ts';
import { countText } from '../text.ts';

export type DeliveryEmotion =
  | 'neutral'
  | 'calm'
  | 'excited'
  | 'suspenseful'
  | 'sad'
  | 'confident'
  | 'curious'
  | 'serious'
  | 'humorous'
  | 'energetic'
  | 'dramatic'
  | 'custom';

export interface VoiceModelCapability {
  modelId: string;
  label: string;
  languages: string[];
  supportsSpeed: boolean;
  supportsStability: boolean;
  supportsSimilarity: boolean;
  supportsStyle: boolean;
  supportsSpeakerBoost: boolean;
  supportsPronunciationDict: boolean;
  supportsAudioTags: boolean;
  supportsParagraphDelivery: boolean;
  supportsSentenceDelivery: boolean;
}

/**
 * Explicit voice-model capability registry so the UI hides unsupported settings instead of faking them.
 */
export const ELEVENLABS_MODEL_CAPABILITIES: Record<string, VoiceModelCapability> = {
  eleven_multilingual_v2: {
    modelId: 'eleven_multilingual_v2',
    label: 'Multilingual v2 (Expressive Narration)',
    languages: ['en', 'hi', 'es', 'fr', 'de', 'ja', 'pt'],
    supportsSpeed: true,
    supportsStability: true,
    supportsSimilarity: true,
    supportsStyle: true,
    supportsSpeakerBoost: true,
    supportsPronunciationDict: true,
    supportsAudioTags: false,
    supportsParagraphDelivery: true,
    supportsSentenceDelivery: false,
  },
  eleven_turbo_v2_5: {
    modelId: 'eleven_turbo_v2_5',
    label: 'Turbo v2.5 (Low-Latency)',
    languages: ['en', 'hi', 'es', 'fr', 'de'],
    supportsSpeed: true,
    supportsStability: true,
    supportsSimilarity: true,
    supportsStyle: false,
    supportsSpeakerBoost: true,
    supportsPronunciationDict: true,
    supportsAudioTags: false,
    supportsParagraphDelivery: true,
    supportsSentenceDelivery: false,
  },
  eleven_flash_v2_5: {
    modelId: 'eleven_flash_v2_5',
    label: 'Flash v2.5 (Fast Preview)',
    languages: ['en', 'hi'],
    supportsSpeed: true,
    supportsStability: true,
    supportsSimilarity: false,
    supportsStyle: false,
    supportsSpeakerBoost: false,
    supportsPronunciationDict: false,
    supportsAudioTags: false,
    supportsParagraphDelivery: true,
    supportsSentenceDelivery: false,
  },
  eleven_v3: {
    modelId: 'eleven_v3',
    label: 'Eleven v3 (Dialogue & Audio Tags)',
    languages: ['en', 'hi', 'es'],
    supportsSpeed: true,
    supportsStability: true,
    supportsSimilarity: true,
    supportsStyle: true,
    supportsSpeakerBoost: true,
    supportsPronunciationDict: true,
    supportsAudioTags: true,
    supportsParagraphDelivery: true,
    supportsSentenceDelivery: true,
  },
};

export interface VoiceoverSegmentState {
  segmentId: string;
  order: number;
  text: string;
  delivery: DeliveryEmotion;
  deliveryInstruction?: string;
  pauseAfterSec: number;
  estimatedDurationSec: number;
  measuredDurationSec: number;
  assetId: string | null;
  storageKey: string | null;
  status: 'pending' | 'ready' | 'approved' | 'invalidated' | 'blocked';
  wordTimings: Array<{ word: string; startSec: number; endSec: number; uncertain?: boolean }>;
  qaWarnings: string[];
}

export async function listElevenLabsVoices(options?: {
  apiKey?: string;
  fetchFn?: typeof fetch;
  filters?: { language?: string; accent?: string; presentation?: string };
}): Promise<{
  configured: boolean;
  voices: Array<{
    voiceId: string;
    name: string;
    language: string;
    accent: string;
    presentation: string;
    category: string;
    previewUrl: string | null;
    cloningPermitted: boolean;
  }>;
  message?: string;
}> {
  const key = options?.apiKey || process.env.ELEVENLABS_API_KEY || '';
  if (!key) {
    return {
      configured: false,
      voices: [],
      message: 'ELEVENLABS_API_KEY is not configured. Live voice discovery is blocked until credentials are provided (or upload your own verified voice recording).',
    };
  }

  const fetchImpl = options?.fetchFn || fetch;
  const res = await fetchImpl('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': key },
  });
  if (!res.ok) {
    throw new Error(`ElevenLabs voice catalog HTTP ${res.status}`);
  }
  const json: any = await res.json();
  let voices = Array.isArray(json.voices)
    ? json.voices.map((v: any) => ({
        voiceId: String(v.voice_id),
        name: String(v.name || 'Unnamed Voice'),
        language: String(v.labels?.language || 'en'),
        accent: String(v.labels?.accent || 'neutral'),
        presentation: String(v.labels?.gender || v.labels?.description || 'general'),
        category: String(v.category || 'premade'),
        previewUrl: v.preview_url || null,
        cloningPermitted: v.category !== 'cloned' || Boolean(v.fine_tuning?.is_allowed_to_fine_tune),
      }))
    : [];

  if (options?.filters?.language) {
    const l = options.filters.language.toLowerCase();
    voices = voices.filter((v: any) => v.language.toLowerCase().includes(l));
  }
  if (options?.filters?.accent) {
    const a = options.filters.accent.toLowerCase();
    voices = voices.filter((v: any) => v.accent.toLowerCase().includes(a));
  }
  if (options?.filters?.presentation) {
    const p = options.filters.presentation.toLowerCase();
    voices = voices.filter((v: any) => v.presentation.toLowerCase().includes(p));
  }

  return { configured: true, voices };
}

export function buildDeterministicWordAlignment(text: string, durationSec: number, offsetSec = 0) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || durationSec <= 0) return [];
  const step = durationSec / words.length;
  return words.map((word, idx) => ({
    word,
    startSec: Number((offsetSec + idx * step).toFixed(3)),
    endSec: Number((offsetSec + (idx + 1) * step).toFixed(3)),
    uncertain: true, // flagged until ElevenLabs native forced-alignment characters/words arrive
  }));
}

export function applyPronunciationDictionary(
  text: string,
  dict: Array<{ term: string; spokenAs: string }>,
): string {
  let out = text;
  for (const entry of dict) {
    if (!entry.term.trim()) continue;
    const escaped = entry.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), entry.spokenAs);
  }
  return out;
}

export async function runAudioQaCheck(absPath: string, expectedText: string) {
  if (!fs.existsSync(absPath)) {
    return {
      status: 'BLOCKED' as const,
      durationSec: 0,
      warnings: ['Audio binary not found in storage'],
      clippingDetected: false,
      silenceAnomaly: true,
    };
  }

  const probe = HAS_FFMPEG ? await probeMedia(absPath) : { duration: 0, hasVideo: false, hasAudio: false, width: 0, height: 0 };
  const warnings: string[] = [];
  let clippingDetected = false;
  let silenceAnomaly = false;

  if (!HAS_FFMPEG) {
    warnings.push('FFmpeg binary missing; duration & waveform QA cannot verify file.');
    return { status: 'BLOCKED' as const, durationSec: 0, warnings, clippingDetected, silenceAnomaly };
  }

  if (!probe.hasAudio || probe.duration <= 0) {
    warnings.push('Audio file contains no valid audio stream or has zero duration.');
    return { status: 'BLOCKED' as const, durationSec: probe.duration, warnings, clippingDetected, silenceAnomaly: true };
  }

  // Run real FFmpeg volumedetect & silencedetect filters cleanly
  try {
    const vol = await ffmpeg(['-i', absPath, '-af', 'volumedetect', '-f', 'null', '-'], { timeoutMs: 12000 });
    const maxVolMatch = vol.stderr.match(/max_volume:\s*([-0-9.]+)\s*dB/);
    if (maxVolMatch && Number.parseFloat(maxVolMatch[1]) >= -0.1) {
      clippingDetected = true;
      warnings.push(`Peak amplitude (${maxVolMatch[1]} dB) indicates potential digital clipping.`);
    }
    const sil = await ffmpeg(['-i', absPath, '-af', 'silencedetect=noise=-45dB:d=1.5', '-f', 'null', '-'], { timeoutMs: 12000 });
    const silenceMatches = [...sil.stderr.matchAll(/silence_duration:\s*([0-9.]+)/g)].map((m) => Number.parseFloat(m[1]));
    if (silenceMatches.some((d) => d > 2.5)) {
      silenceAnomaly = true;
      warnings.push('Long unintended silence interval (>2.5s) detected.');
    }
  } catch {
    warnings.push('Waveform loudness inspection skipped due to filter error.');
  }

  const words = countText(expectedText).words;
  if (words >= 8 && probe.duration < 1.2) {
    warnings.push('Audio duration is abnormally short relative to script word count.');
  }

  const status: 'PASS' | 'WARNING' | 'NEEDS_REVISION' =
    clippingDetected || silenceAnomaly ? 'WARNING' : 'PASS';
  return { status, durationSec: probe.duration, warnings, clippingDetected, silenceAnomaly };
}

export async function createVoiceoverSessionTx(
  tx: TxClient,
  params: {
    userId: string;
    projectId: string;
    scriptId: string;
    scriptRevisionId: string;
    provider?: 'elevenlabs' | 'uploaded' | 'custom';
    voiceId?: string;
    voiceName?: string;
    modelId?: string;
    settings?: Record<string, unknown>;
    globalDelivery?: DeliveryEmotion;
    pronunciationDict?: Array<{ term: string; spokenAs: string }>;
  },
) {
  const rev = await tx.get<any>(
    `SELECT * FROM cm_script_revisions WHERE id = ? AND script_id = ? AND project_id = ? AND user_id = ?`,
    [params.scriptRevisionId, params.scriptId, params.projectId, params.userId],
  );
  if (!rev) throw Object.assign(new Error('Script revision not found'), { status: 404 });
  if (!rev.is_approved) {
    throw Object.assign(
      new Error('Voiceover session requires an explicitly approved script revision hash.'),
      { status: 409 },
    );
  }

  const modelId = params.modelId || 'eleven_multilingual_v2';
  const cap = ELEVENLABS_MODEL_CAPABILITIES[modelId] || ELEVENLABS_MODEL_CAPABILITIES.eleven_multilingual_v2;
  const rawSettings = params.settings ?? {};
  const filteredSettings: Record<string, unknown> = {};
  if (cap.supportsSpeed && typeof rawSettings.speed === 'number') filteredSettings.speed = rawSettings.speed;
  if (cap.supportsStability && typeof rawSettings.stability === 'number') filteredSettings.stability = rawSettings.stability;
  if (cap.supportsSimilarity && typeof rawSettings.similarityBoost === 'number') filteredSettings.similarityBoost = rawSettings.similarityBoost;
  if (cap.supportsStyle && typeof rawSettings.style === 'number') filteredSettings.style = rawSettings.style;
  if (cap.supportsSpeakerBoost && typeof rawSettings.speakerBoost === 'boolean') filteredSettings.speakerBoost = rawSettings.speakerBoost;

  const scriptSegments: Array<any> =
    typeof rev.segments_json === 'string' ? JSON.parse(rev.segments_json) : (rev.segments_json ?? []);
  const voSegments: VoiceoverSegmentState[] = scriptSegments.map((seg, i) => ({
    segmentId: seg.id,
    order: seg.order || i + 1,
    text: seg.text,
    delivery: (seg.deliverySuggestion as DeliveryEmotion) || params.globalDelivery || 'neutral',
    pauseAfterSec: seg.type === 'hook' ? 0.35 : 0.25,
    estimatedDurationSec: seg.estimatedDurationSec || 5,
    measuredDurationSec: 0,
    assetId: null,
    storageKey: null,
    status: 'pending',
    wordTimings: [],
    qaWarnings: [],
  }));

  const sessionId = uid('vos');
  const contentHash = sha256Canonical({
    scriptRevisionId: rev.id,
    scriptContentHash: rev.content_hash,
    voiceId: params.voiceId || '',
    modelId,
    filteredSettings,
    voSegments,
  });
  const timestamp = now();

  await tx.run(
    `INSERT INTO cm_voiceover_sessions
     (id, user_id, project_id, script_id, script_revision_id, script_content_hash, provider, voice_id, voice_name, model_id, settings_json, global_delivery, pronunciation_dict_json, segments_json, alignment_json, qa_report_json, qa_status, measured_duration_sec, content_hash, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}'::jsonb, '{}'::jsonb, 'NEEDS_REVISION', 0, ?, 'draft', ?, ?)`,
    [
      sessionId,
      params.userId,
      params.projectId,
      params.scriptId,
      rev.id,
      rev.content_hash,
      params.provider || 'elevenlabs',
      params.voiceId || '',
      params.voiceName || '',
      modelId,
      JSON.stringify(filteredSettings),
      params.globalDelivery || 'neutral',
      JSON.stringify(params.pronunciationDict ?? []),
      JSON.stringify(voSegments),
      contentHash,
      timestamp,
      timestamp,
    ],
  );

  return { sessionId, contentHash, modelCapabilities: cap, segments: voSegments };
}

export async function synthesizeVoiceoverSegmentTx(
  tx: TxClient,
  params: {
    userId: string;
    sessionId: string;
    segmentId: string;
    delivery?: DeliveryEmotion;
    deliveryInstruction?: string;
    pauseAfterSec?: number;
    uploadedAssetId?: string;
    elevenlabsApiKey?: string;
    fetchFn?: typeof fetch;
  },
) {
  const sess = await tx.get<any>(`SELECT * FROM cm_voiceover_sessions WHERE id = ? AND user_id = ?`, [params.sessionId, params.userId]);
  if (!sess) throw Object.assign(new Error('Voiceover session not found'), { status: 404 });
  if (sess.status === 'invalidated') {
    throw Object.assign(new Error('Voiceover session was invalidated by a script update. Create or resync with the approved script revision.'), { status: 409 });
  }

  const segments: VoiceoverSegmentState[] =
    typeof sess.segments_json === 'string' ? JSON.parse(sess.segments_json) : (sess.segments_json ?? []);
  const targetIdx = segments.findIndex((s) => s.segmentId === params.segmentId);
  if (targetIdx === -1) throw Object.assign(new Error('Voiceover segment not found'), { status: 404 });

  const seg = { ...segments[targetIdx] };
  if (params.delivery) seg.delivery = params.delivery;
  if (params.deliveryInstruction !== undefined) seg.deliveryInstruction = params.deliveryInstruction;
  if (typeof params.pauseAfterSec === 'number') seg.pauseAfterSec = Math.max(0, Math.min(4, params.pauseAfterSec));

  const dict = typeof sess.pronunciation_dict_json === 'string'
    ? JSON.parse(sess.pronunciation_dict_json || '[]')
    : (sess.pronunciation_dict_json ?? []);
  const spokenText = applyPronunciationDictionary(seg.text, dict);

  let relKey = '';
  let assetId = '';
  let absPath = '';
  let alignmentWords: Array<{ word: string; startSec: number; endSec: number; uncertain?: boolean }> = [];

  if (params.uploadedAssetId) {
    const uploaded = await tx.get<any>(
      `SELECT * FROM project_assets WHERE id = ? AND user_id = ? AND kind = 'voiceover' AND scan_status = 'clean'`,
      [params.uploadedAssetId, params.userId],
    );
    if (!uploaded) {
      throw Object.assign(new Error('Uploaded voiceover asset not found or not scanned clean'), { status: 404 });
    }
    assetId = uploaded.id;
    relKey = uploaded.storage_key;
    absPath = path.resolve(process.cwd(), relKey);
  } else {
    const key = params.elevenlabsApiKey || process.env.ELEVENLABS_API_KEY || '';
    if (!key) {
      seg.status = 'blocked';
      seg.qaWarnings = ['ELEVENLABS_API_KEY not configured; upload a voiceover recording or configure ElevenLabs credentials.'];
      segments[targetIdx] = seg;
      await tx.run(
        `UPDATE cm_voiceover_sessions SET segments_json = ?, status = 'blocked', qa_status = 'BLOCKED', updated_at = ? WHERE id = ? AND user_id = ?`,
        [JSON.stringify(segments), now(), sess.id, params.userId],
      );
      return { blocked: true as const, reason: seg.qaWarnings[0], segment: seg };
    }

    if (!sess.voice_id) {
      throw Object.assign(new Error('Select an authorized ElevenLabs voiceId first'), { status: 400 });
    }

    const fetchImpl = params.fetchFn || fetch;
    const settingsObj = typeof sess.settings_json === 'string' ? JSON.parse(sess.settings_json || '{}') : (sess.settings_json || {});
    const ttsRes = await fetchImpl(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(sess.voice_id)}/with-timestamps`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'xi-api-key': key,
      },
      body: JSON.stringify({
        text: spokenText,
        model_id: sess.model_id || 'eleven_multilingual_v2',
        voice_settings: {
          stability: typeof settingsObj.stability === 'number' ? settingsObj.stability : 0.5,
          similarity_boost: typeof settingsObj.similarityBoost === 'number' ? settingsObj.similarityBoost : 0.75,
          style: typeof settingsObj.style === 'number' ? settingsObj.style : 0,
          use_speaker_boost: Boolean(settingsObj.speakerBoost ?? true),
        },
      }),
    });
    if (!ttsRes.ok) {
      throw new Error(`ElevenLabs synthesis HTTP ${ttsRes.status}`);
    }
    const ttsJson: any = await ttsRes.json();
    const audioBuf = Buffer.from(ttsJson.audio_base64 || '', 'base64');
    if (audioBuf.length === 0) throw new Error('ElevenLabs returned empty audio buffer');

    assetId = uid('ast');
    relKey = path.join('storage', 'assets', params.userId, `${assetId}.mp3`);
    absPath = path.resolve(process.cwd(), relKey);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, audioBuf);

    await tx.run(
      `INSERT INTO project_assets (id, project_id, user_id, kind, filename, original_name, mime, detected_mime, size, checksum, storage_key, status, scan_status, created_at)
       VALUES (?, ?, ?, 'voiceover', ?, ?, 'audio/mpeg', 'audio/mpeg', ?, ?, ?, 'ready', 'clean', ?)`,
      [assetId, sess.project_id, params.userId, `${assetId}.mp3`, `vo-seg-${seg.order}.mp3`, audioBuf.length, sha256Hex(audioBuf), relKey, now()],
    );

    if (ttsJson.alignment?.characters && Array.isArray(ttsJson.alignment.character_start_times_seconds)) {
      const chars: string[] = ttsJson.alignment.characters;
      const starts: number[] = ttsJson.alignment.character_start_times_seconds;
      const ends: number[] = ttsJson.alignment.character_end_times_seconds || starts;
      let curWord = '';
      let wStart = 0;
      let wEnd = 0;
      for (let ci = 0; ci < chars.length; ci++) {
        const ch = chars[ci];
        if (/\s/.test(ch)) {
          if (curWord) {
            alignmentWords.push({ word: curWord, startSec: wStart, endSec: wEnd, uncertain: false });
            curWord = '';
          }
        } else {
          if (!curWord) wStart = starts[ci] ?? 0;
          curWord += ch;
          wEnd = ends[ci] ?? wStart;
        }
      }
      if (curWord) alignmentWords.push({ word: curWord, startSec: wStart, endSec: wEnd, uncertain: false });
    }
  }

  const audioQa = await runAudioQaCheck(absPath, spokenText);
  seg.assetId = assetId;
  seg.storageKey = relKey;
  seg.measuredDurationSec = Number(audioQa.durationSec.toFixed(3));
  seg.qaWarnings = audioQa.warnings;
  seg.status = audioQa.status === 'BLOCKED' ? 'blocked' : 'ready';
  seg.wordTimings = alignmentWords.length > 0 ? alignmentWords : buildDeterministicWordAlignment(spokenText, seg.measuredDurationSec);

  segments[targetIdx] = seg;

  // Rebuild cumulative session timing & QA without fabricating missing segments
  let cursor = 0;
  const allTimings: Array<Record<string, unknown>> = [];
  for (const s of segments) {
    for (const w of s.wordTimings) {
      allTimings.push({ ...w, segmentId: s.segmentId, absoluteStartSec: Number((cursor + w.startSec).toFixed(3)), absoluteEndSec: Number((cursor + w.endSec).toFixed(3)) });
    }
    cursor += (s.measuredDurationSec || s.estimatedDurationSec) + s.pauseAfterSec;
  }

  const measuredTotal = Number(segments.reduce((acc, s) => acc + s.measuredDurationSec, 0).toFixed(3));
  const missingSegs = segments.filter((s) => !s.assetId || s.status !== 'ready');
  const blockedSegs = segments.filter((s) => s.status === 'blocked');
  const qaStatus: 'PASS' | 'WARNING' | 'NEEDS_REVISION' | 'BLOCKED' =
    blockedSegs.length > 0 ? 'BLOCKED' : missingSegs.length > 0 ? 'NEEDS_REVISION' : audioQa.warnings.length > 0 ? 'WARNING' : 'PASS';
  const nextStatus = blockedSegs.length > 0 ? 'blocked' : missingSegs.length > 0 ? 'generating' : 'ready';
  const nextHash = sha256Canonical({ scriptContentHash: sess.script_content_hash, segments });

  await tx.run(
    `UPDATE cm_voiceover_sessions
     SET segments_json = ?, alignment_json = ?, qa_report_json = ?, qa_status = ?, measured_duration_sec = ?, content_hash = ?, status = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
    [
      JSON.stringify(segments),
      JSON.stringify({ totalMeasuredDurationSec: measuredTotal, words: allTimings }),
      JSON.stringify({ qaStatus, missingSegments: missingSegs.map((m) => m.segmentId), warnings: segments.flatMap((s) => s.qaWarnings) }),
      qaStatus,
      measuredTotal,
      nextHash,
      nextStatus,
      now(),
      sess.id,
      params.userId,
    ],
  );

  return { blocked: false as const, segment: seg, measuredTotalDurationSec: measuredTotal, qaStatus, sessionHash: nextHash };
}
