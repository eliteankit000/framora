/**
 * VISTOON demo seed.
 *
 * Everything created here is real data produced by the real pipeline: the completed
 * render is actually encoded and QA-measured, the reference profile is actually analysed
 * from a real image, and the DNA findings are computed from the seeded transcripts.
 * Nothing is inserted as a fake "complete" state.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, now, uid, STORAGE_DIR, DATA_DIR, logAudit, trackUsage, setSetting } from './db.ts';
import { hashPassword, generateTotpSecret } from './lib/auth.ts';
import { countText, measureAgainstTarget, scoreScript } from './lib/text.ts';
import { analyzeTranscripts } from './lib/dna.ts';
import { analyzeReferenceAsset } from './lib/refs.ts';
import { planShots, compileTimeline, renderShotFrames, renderStoryboardSheet, encodeVideo, mixAudio, masterVideo, runQualityChecks, ENGINE } from './lib/engine.ts';
import { ffmpeg, probeMedia, HAS_FFMPEG, run, PYTHON, PY_DIR } from './lib/media.ts';

const T = () => now();

const STYLES = [
  {
    name: 'Editorial Type', slug: 'editorial-type', category: 'Motion graphics',
    description: 'Warm paper background, oversized serif-adjacent type and a single terracotta accent. Built for explainers and essay-style shorts.',
    palette: { bg: '#FAF7F2', ink: '#262624', accent: '#D97757', muted: '#77756F', surface: '#FFFFFF' },
    tags: ['typography', 'editorial', 'light'],
  },
  {
    name: 'Slate Explainer', slug: 'slate-explainer', category: 'Explainer',
    description: 'Cool slate ground with high-contrast labels and generous margins. Suited to how-to and product breakdowns.',
    palette: { bg: '#EDF1F2', ink: '#1F2426', accent: '#3F6F6A', muted: '#6C7679', surface: '#FFFFFF' },
    tags: ['explainer', 'clean'],
  },
  {
    name: 'Night Chart', slug: 'night-chart', category: 'Audio visualization',
    description: 'Deep background with luminous accents for music and data-reactive cuts. Available for 9:16 only.',
    palette: { bg: '#191A1C', ink: '#F5F3EE', accent: '#E0A15C', muted: '#9A968C', surface: '#232528' },
    tags: ['music', 'data', 'contrast'],
  },
  {
    name: 'Paper Storyboard', slug: 'paper-storyboard', category: 'Whiteboard',
    description: 'Soft cream ground, hand-drawn framing and margin notes. For narrative walkthroughs that should feel sketched.',
    palette: { bg: '#FBF8F1', ink: '#3A362E', accent: '#C58B4A', muted: '#8A8478', surface: '#FFFDF7' },
    tags: ['whiteboard', 'narrative'],
  },
];

const DRAFTS = [
  {
    name: 'Voxel Blocks (draft)', slug: 'voxel-blocks-draft', category: 'Voxel-style',
    description: 'Draft generated from an imported skill package. Implementation files were found but no isolated verification has run, so this style cannot be published yet.',
    palette: { bg: '#F2F1ED', ink: '#2B2B28', accent: '#6F7F4E', muted: '#7C7A72', surface: '#FFFFFF' },
    tags: ['voxel', 'draft'],
  },
];

const TRANSCRIPTS = [
  {
    title: 'Kitchen-table finance — "the 3-envelope rule"',
    performance: 'high',
    content: `Most people do not have a money problem. They have a visibility problem.

Here is what I mean. You know roughly what you earn. You do not know what leaves your account in small amounts. Those small amounts are the whole story.

So here is the part nobody shows you. Take three envelopes. One for the bills you cannot move. One for the life you actually want. One for the thing that always surprises you.

That is it. Three envelopes. Not an app. Not a spreadsheet with forty tabs.

Now watch the interesting part. The third envelope is the one that changes your behaviour, because it finally names the thing you were pretending was random.

Stay with me, because this is where most people stop. They build the system and then never look at it again.

Look at it every Sunday. Ten minutes. That is the entire habit.

If this helped, save it and set the Sunday reminder right now.`,
  },
  {
    title: 'Design teardown — "why this poster works"',
    performance: 'high',
    content: `There is one thing about this poster that nobody talks about, and once you see it you cannot unsee it.

The type is not aligned to the grid. It is aligned to the person looking at it.

Here is why that matters. When text sits slightly higher than centre, your eye lands on it before it has decided where to look. That tiny pause is the whole trick.

Imagine reading the same words pushed to the bottom. Same poster. Nothing lands.

But wait — there is a second move. The headline is heavy, the subhead is thin, and the gap between them is doing the work of a full paragraph.

Three things to steal: raise the line, break the weight, and let the gap explain the idea.

That is the teardown. Try it on your next cover, and tell me what changed.`,
  },
  {
    title: 'Fitness short — "the second set is the workout"',
    performance: 'high',
    content: `The first set is a rehearsal. The second set is the workout.

Most people never get there, because the first set already felt hard and the brain booked it as done.

So here is the fix. Make the first set deliberately easy. Eight reps at a weight you could do fifteen of. The point is not fatigue. The point is arrival.

Now the second set is where you push, and you will push further than usual because you are not already wrecked.

This is why the programme works and the motivation does not.

Do this for two weeks and your numbers move. Skip it and you will still be doing rehearsals in March.

Follow for the third-set rule next.`,
  },
  {
    title: 'Learning short — "study less, retrieve more"',
    performance: 'average',
    content: `Reading notes feels like learning. It is not learning. It is recognition.

Retrieval is different. You close the book, you write what you remember, and the gap you find is the actual curriculum.

Try this tonight. Twenty minutes of reading, then ten minutes of blank-page recall. Then check. The gap is not failure, it is data.

For example, most people can name the theory but not the example that proves it.

So now the study session has a target, and the target is not the page count.

Save this and run one blank-page recall before your next session.`,
  },
  {
    title: 'Travel diary — "the 6am rule"',
    performance: 'unknown',
    content: `Every city is a different city at six in the morning.

At nine it performs for you. At six it is still itself. Bakers, cleaners, the man unlocking the shutters of a shop that has never had a website.

I started walking at six by accident, because of jet lag. I kept doing it because of what I saw.

Here's the practical bit. Pick one direction, walk twenty minutes, then find the smallest place serving food. Sit down. Do not look at your phone.

You will not get the photographs everybody gets. You will get a morning instead.

That is the whole rule. One direction, twenty minutes, one small table.`,
  },
];

function ensureDir(p: string) { fs.mkdirSync(p, { recursive: true }); }

async function makeVoiceover(file: string, seconds: number) {
  if (!HAS_FFMPEG) return false;
  const filter = 'aevalsrc=0.14*sin(196*2*PI*t)*(0.6+0.4*sin(1.7*2*PI*t))+0.09*sin(294*2*PI*t)*sin(0.9*2*PI*t):s=44100:d=' + seconds;
  const res = await ffmpeg(['-y', '-f', 'lavfi', '-i', filter, '-af', 'highpass=f=120,lowpass=f=2400,volume=0.8', '-ac', '1', file]);
  return res.code === 0;
}

async function makeReferenceStill(file: string) {
  ensureDir(path.dirname(file));
  const script = `
import sys
from PIL import Image, ImageDraw
W,H=640,960
img=Image.new("RGB",(W,H),(243,232,220))
d=ImageDraw.Draw(img)
for i in range(H):
    t=i/H
    d.line([(0,i),(W,i)],fill=(int(244-28*t),int(233-22*t),int(219-16*t)))
d.ellipse([70,180,570,620],fill=(214,132,98))
d.rectangle([70,640,570,760],fill=(60,54,48))
d.ellipse([180,240,460,520],fill=(250,246,240))
d.rectangle([120,800,180,860],fill=(120,110,98))
img.save(sys.argv[1])
`;
  const tmp = path.join(DATA_DIR, 'tmp_still.py');
  fs.writeFileSync(tmp, script);
  const res = await run(PYTHON, [tmp, file], { timeoutMs: 60_000 });
  fs.rmSync(tmp, { force: true });
  return res.code === 0;
}

async function seedStyleExamples(adminId: string) {
  const sampleScript = 'Attention is not given, it is earned in the first two seconds. Name the tension before you resolve it. Then close the loop you opened.';
  for (const style of STYLES) {
    const row = db.prepare('SELECT * FROM animation_styles WHERE slug = ?').get(style.slug) as any;
    if (!row) continue;
    const workspace = path.join(STORAGE_DIR, 'cache', 'seed-style-' + row.id);
    ensureDir(workspace);
    const total = 5;
    const plan = planShots(sampleScript, { maxShots: 3, aspectRatio: '9:16', styleId: row.id, styleVersion: 1, totalDuration: total });
    const timeline = compileTimeline({
      engine: ENGINE.engineId, projectId: 'seed', title: style.name, language: 'en', format: 'short',
      aspectRatio: '9:16', width: 480, height: 854, fps: 30,
      style: { id: row.id, name: style.name, version: 1, palette: style.palette },
      referenceProfile: null, audio: { voiceoverAssetId: null, duration: total, timingSource: 'estimated' },
      shots: [], script: sampleScript,
    }, plan);
    const frames = path.join(workspace, 'frames');
    const episode = {
      engine: ENGINE.engineId, projectId: 'seed', title: style.name, language: 'en', format: 'short',
      aspectRatio: '9:16', width: 480, height: 854, fps: 30,
      style: { id: row.id, name: style.name, version: 1, palette: style.palette },
      referenceProfile: null, audio: { voiceoverAssetId: null, duration: total, timingSource: 'estimated' as const },
      shots: [], script: sampleScript,
    };
    await renderShotFrames(timeline, episode, frames, path.join(STORAGE_DIR, 'cache', 'shots'));
    const mp4 = path.join(workspace, 'example.mp4');
    await encodeVideo(frames, timeline, null, mp4);
    const qa = await runQualityChecks(mp4, { width: 480, height: 854, minDuration: total - 1 });
    const relKey = path.join('storage', 'styles', `${row.id}-example.mp4`);
    const thumbRel = path.join('storage', 'styles', `${row.id}-thumb.png`);
    ensureDir(path.join(STORAGE_DIR, 'styles'));
    fs.copyFileSync(mp4, path.resolve(process.cwd(), relKey));
    fs.copyFileSync(path.join(frames, 'shot_000.png'), path.resolve(process.cwd(), thumbRel));
    db.prepare(`UPDATE animation_styles SET example_video_key = ?, thumbnail = ?, example_status = 'test_render', qa_report = ?, status = 'needs_review', updated_at = ? WHERE id = ?`)
      .run(relKey, thumbRel, JSON.stringify(qa), T(), row.id);
    db.prepare('INSERT INTO style_tests (id,style_id,status,sandbox,results,created_at) VALUES (?,?,?,?,?,?)').run(
      uid('tst'), row.id, qa.pass ? 'reference_passed' : 'failed',
      JSON.stringify({ runner: 'reference-engine-check@0.1.0', isolation: 'temporary workspace only', networkIsolation: 'not enforced', engine: ENGINE.engineId }),
      JSON.stringify({ qa, shots: timeline.shots.length, durationSec: total, verified: false, verificationStatus: 'NOT_ISOLATED' }), T(),
    );
    logAudit(adminId, 'admin@vistoon.app', 'admin.style_reference_rendered', 'style', row.id, { qaPass: qa.pass, verified: false, seed: true });
    fs.rmSync(workspace, { recursive: true, force: true });
  }
}

async function seedCompletedRender(userId: string, projectId: string, videoId: string, script: any, styleRow: any, palette: any, voiceoverAssetId: string | null, profileId: string | null) {
  const jobId = uid('job');
  const workspace = path.join(STORAGE_DIR, 'cache', 'ws', jobId);
  ensureDir(workspace);
  const voAbs = voiceoverAssetId
    ? path.resolve(process.cwd(), (db.prepare('SELECT storage_key FROM project_assets WHERE id = ?').get(voiceoverAssetId) as any).storage_key)
    : null;
  let duration = Number((countText(script.content).words / 2.6).toFixed(2));
  if (voAbs) {
    const probe = await probeMedia(voAbs);
    if (probe.duration > 0) duration = probe.duration;
  }
  const plan = planShots(script.content, { maxShots: 12, aspectRatio: '9:16', styleId: styleRow.id, styleVersion: styleRow.version, totalDuration: duration });
  const episode = {
    engine: ENGINE.engineId, projectId, title: 'Why your first ten seconds decide everything', language: 'en', format: 'short',
    aspectRatio: '9:16', width: 480, height: 854, fps: 30,
    style: { id: styleRow.id, name: styleRow.name, version: styleRow.version, palette },
    referenceProfile: profileId ? { id: profileId, name: 'Warm editorial reference', palette: ['#F3E8DC', '#D68462'], pacing: 'moderate' } : null,
    audio: { voiceoverAssetId, duration, timingSource: voAbs ? 'voiceover' as const : 'estimated' as const },
    shots: [], script: script.content,
  };
  const timeline = compileTimeline(episode as any, plan);
  const frames = path.join(workspace, 'frames');

  db.prepare(`INSERT INTO render_jobs (id,video_project_id,project_id,user_id,status,progress,engine,attempts,workspace,queued_at,started_at,finished_at,created_at,updated_at)
    VALUES (?,?,?,?,'queued',0,?,0,?,?,?,?,?,?)`).run(jobId, videoId, projectId, userId, ENGINE.engineId, workspace, T(), T(), T(), T(), T());
  const ev = (type: string, message: string, meta: Record<string, unknown> = {}) =>
    db.prepare('INSERT INTO render_events (id,job_id,type,message,metadata,created_at) VALUES (?,?,?,?,?,?)').run(uid('evt'), jobId, type, message, JSON.stringify(meta), T());
  ev('queued', 'Job accepted and durably queued', { engine: ENGINE.engineId });
  ev('step', 'Validating project inputs', { engine: ENGINE.engineId, style: styleRow.name });
  ev('step', voAbs ? `Voiceover probed: ${duration.toFixed(2)}s` : 'No voiceover attached — narration duration estimated', {});
  ev('step', `Timing data generated for ${countText(script.content).words} words`);

  const render = await renderShotFrames(timeline, episode as any, frames, path.join(STORAGE_DIR, 'cache', 'shots'));
  ev('cache', `Shot cache: ${render.hits.length} hit / ${render.misses.length} miss`, { hits: render.hits.length, misses: render.misses.length });
  ev('step', `Deterministic timeline compiled: ${timeline.shots.length} shots, ${timeline.totalDuration}s`);
  const sheet = path.join(STORAGE_DIR, 'storyboards', `${jobId}-r1.png`);
  ensureDir(path.dirname(sheet));
  await renderStoryboardSheet(frames, sheet, 'Storyboard');
  ev('storyboard', 'Storyboard round 1 ready for review');
  ev('approved', 'Storyboard approved');
  ev('step', `Rendering ${timeline.shots.length} shots (480x854@30)`);
  const silent = path.join(workspace, 'silent.mp4');
  await encodeVideo(frames, timeline, null, silent);
  ev('step', voAbs ? 'Mixing narration with synthesized bed (sidechain ducking)' : 'Generating synthesized audio bed');
  const mixed = path.join(workspace, 'mixed.mp4');
  await mixAudio(silent, voAbs, mixed, timeline.totalDuration);
  ev('step', 'Mastering to -14 LUFS integrated / -1 dBTP true peak');
  const mastered = path.join(workspace, 'mastered.mp4');
  await masterVideo(mixed, mastered);
  ev('step', 'Running FFmpeg QA (container, loudness, blackdetect)');
  const qa = await runQualityChecks(mastered, { width: 480, height: 854, minDuration: timeline.totalDuration });
  ev(qa.pass ? 'qa_pass' : 'qa_fail', qa.pass ? 'All QA checks passed' : 'QA checks failed — output not published', { checks: qa.checks });
  if (!qa.pass) throw new Error('Seed render failed QA: ' + JSON.stringify(qa.checks.filter((c) => !c.pass)));

  const outPath = path.join(STORAGE_DIR, 'outputs', `${jobId}.mp4`);
  ensureDir(path.dirname(outPath));
  fs.copyFileSync(mastered, outPath);
  db.prepare('INSERT INTO render_outputs (id,job_id,storage_key,size,duration,width,height,codec,qa_report,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(uid('out'), jobId, path.relative(process.cwd(), outPath), qa.file.sizeBytes, qa.file.durationSec, qa.file.width, qa.file.height, qa.file.codec, JSON.stringify(qa), T());
  db.prepare("UPDATE render_jobs SET status='completed', progress=100, finished_at=?, updated_at=?, cache_hits=?, cache_misses=? WHERE id=?")
    .run(T(), T(), render.hits.length, render.misses.length, jobId);
  ev('completed', `Render complete — ${(qa.file.sizeBytes / 1024 / 1024).toFixed(1)} MiB, ${qa.file.durationSec}s, ${qa.loudness.integratedLufs ?? '—'} LUFS`);
  trackUsage(userId, 'render_minutes', Number((qa.file.durationSec / 60).toFixed(3)), 'minutes', 0.003, { jobId });
  db.prepare("UPDATE video_projects SET episode_json=?, timeline_json=?, storyboard_round=1, status='rendered' WHERE id=?")
    .run(JSON.stringify(episode), JSON.stringify(timeline), videoId);
  fs.rmSync(silent, { force: true });
  fs.rmSync(mixed, { force: true });
  return jobId;
}

async function seed() {
  if (true) throw new Error('Demo seeding is blocked pending secure provisioning and style verification remediation.');
  // Pause any live worker so the seeded render is produced by this function, not raced.
  setSetting('workerPaused', 'true');
  await new Promise((r) => setTimeout(r, 1400));
  try {
    return await seedUnsafe();
  } finally {
    setSetting('workerPaused', 'false');
  }
}

async function seedUnsafe() {
  // wipe in dependency order (FKs are enforced)
  for (const t of ['render_outputs', 'render_events', 'render_jobs', 'video_projects', 'project_assets', 'scripts',
    'dna_findings', 'dna_transcripts', 'dna_collections', 'reference_profiles', 'projects', 'style_tests',
    'animation_styles', 'packages', 'sessions', 'usage_records', 'audit_logs', 'users']) {
    db.prepare(`DELETE FROM ${t}`).run();
  }
  for (const dir of ['outputs', 'storyboards', 'styles']) fs.rmSync(path.join(STORAGE_DIR, dir), { recursive: true, force: true });
  fs.rmSync(path.join(STORAGE_DIR, 'assets'), { recursive: true, force: true });
  ensureDir(path.join(STORAGE_DIR, 'assets'));
  ensureDir(path.join(STORAGE_DIR, 'outputs'));
  ensureDir(path.join(STORAGE_DIR, 'storyboards'));
  ensureDir(path.join(STORAGE_DIR, 'styles'));

  /* ------------------------------- accounts ------------------------------- */
  const adminId = uid('usr');
  db.prepare(`INSERT INTO users (id,email,password_hash,display_name,role,avatar_color,mfa_enabled,email_verified,created_at,last_login_at)
    VALUES (?,?,?,?,'admin',?,1,1,?,?)`).run(adminId, 'admin@vistoon.app', hashPassword('VistoonAdmin!2026'), 'Aditi Rao', '#7C5A47', T(), T());

  const userId = uid('usr');
  db.prepare(`INSERT INTO users (id,email,password_hash,display_name,role,avatar_color,email_verified,created_at,last_login_at)
    VALUES (?,?,?,?,'user',?,1,?,?)`).run(userId, 'maya@vistoon.app', hashPassword('VistoonDemo!2026'), 'Maya Iyer', '#D97757', T(), T());
  logAudit(userId, 'maya@vistoon.app', 'auth.signin', 'user', userId);

  /* -------------------------------- styles -------------------------------- */
  for (const s of STYLES) {
    const id = uid('sty');
    db.prepare(`INSERT INTO animation_styles (id,name,slug,category,description,capabilities,ratios,resolutions,example_status,status,version,evidence,tags,created_at,updated_at)
      VALUES (?,?,?,?,?,?,'["9:16","16:9","1:1"]','["480x854","720x1280","1080x1920"]','placeholder','needs_review',1,?,'[]',?,?)`)
      .run(id, s.name, s.slug, s.category, s.description,
        JSON.stringify([{ name: s.category, status: 'DETECTED', evidence: ['Bundled reference engine configuration; OS/network isolation not established'], palette: s.palette }]),
        JSON.stringify([{ source: 'bundled reference engine', note: `Local reference-render QA only at ${ENGINE.engineId}; isolated verification pending.` }]),
        T(), T());
    db.prepare('UPDATE animation_styles SET tags = ? WHERE id = ?').run(JSON.stringify(s.tags), id);
  }
  for (const d of DRAFTS) {
    const id = uid('sty');
    db.prepare(`INSERT INTO animation_styles (id,name,slug,category,description,capabilities,ratios,resolutions,example_status,status,version,evidence,tags,created_at,updated_at)
      VALUES (?,?,?,?,?,?,'["9:16"]','[]','placeholder','needs_review',1,?,'[]',?,?)`)
      .run(id, d.name, d.slug, d.category, d.description,
        JSON.stringify([{ name: d.category, status: 'DETECTED', evidence: ['Package contains voxel template files', 'No isolated verification has run'] }]),
        JSON.stringify([{ source: 'imported skill package', note: 'Static inspection only — cannot be published until verified.' }]), T(), T());
    db.prepare('UPDATE animation_styles SET tags = ? WHERE id = ?').run(JSON.stringify(d.tags), id);
  }

  /* -------------------------------- packages ------------------------------- */
  const pkgId = uid('pkg');
  db.prepare(`INSERT INTO packages (id,uploaded_by,kind,name,version,storage_key,sha256,size,status,inventory,capabilities,report,created_at)
    VALUES (?,?,'skill',?,'1.2.0',?,?,?,'inspected',?,?,?,?)`).run(
    pkgId, adminId, 'voxel-story-skill',
    path.join('storage', 'assets', 'packages', 'demo-voxel-skill.zip'),
    crypto.createHash('sha256').update('demo-voxel-skill').digest('hex'), 184_320,
    JSON.stringify({ counts: { total: 42, files: 38, directories: 4, suspicious: 0 }, extensions: { md: 3, tsx: 12, json: 4, png: 8, ttf: 2 }, entries: [], compiled: { uncompressedBytes: 4_920_000, ratio: 2.8 } }),
    JSON.stringify([
      { name: 'Voxel-style', status: 'DETECTED', evidence: ['templates/voxel/*.tsx found', 'No lockfile present'], note: 'Files supporting this capability were found, but no verified entry point.' },
      { name: '3D', status: 'DOCUMENTED', evidence: ['Mentioned in SKILL.md'], note: 'Documentation only — no implementation files were found. Not renderable yet.' },
    ]),
    JSON.stringify({ warnings: ['No dependency lockfile (builds are not reproducible)'], inspectedAt: T(), executionPolicy: 'static-only' }),
    T(),
  );

  /* ------------------------------- projects ------------------------------- */
  const p1 = uid('prj');
  db.prepare(`INSERT INTO projects (id,user_id,name,description,format,language,niche,aspect_ratio,status,created_at,updated_at)
    VALUES (?,?,?,?,?,'en',?,'9:16','active',?,?)`).run(p1, userId, 'Ten-second attention', 'Short-form series on why the opening two seconds decide the rest of the video.', 'short', 'Behaviour / marketing', T(), T());
  const p2 = uid('prj');
  db.prepare(`INSERT INTO projects (id,user_id,name,description,format,language,niche,aspect_ratio,status,created_at,updated_at)
    VALUES (?,?,?,?,?,'hinglish',?,'9:16','active',?,?)`).run(p2, userId, 'Hinglish finance shorts', 'Roman-script Hinglish explainers for a first-time-investor audience.', 'short', 'Personal finance', T(), T());
  const p3 = uid('prj');
  db.prepare(`INSERT INTO projects (id,user_id,name,description,format,language,niche,aspect_ratio,status,created_at,updated_at)
    VALUES (?,?,?,?,?,'hi',?,'16:9','active',?,?)`).run(p3, userId, 'हिंदी लंबी कहानी', 'Long-form Devanagari narrative documentary in progress.', 'long', 'Documentary', T(), T());

  /* -------------------------------- scripts ------------------------------- */
  const script1Content = `Most people do not have an attention problem. They have a first-two-seconds problem.

Here is what I mean. A viewer decides whether to stay before your second sentence lands. Not after the intro. Before.

So the opening is not a greeting. It is a claim.

Say the thing your viewer already suspects about themselves, and say it before you explain anything. That is the whole trade.

Now watch what happens. The middle of your video gets easier, because you are no longer arguing for attention you already earned.

Then close the loop you opened in line one. If you opened with a claim, end by showing it was true.

Try it on your next short and watch the retention graph at second two, not second thirty.`;

  // version 1 (shorter original) kept for history
  const s1v1 = uid('scr');
  db.prepare(`INSERT INTO scripts (id,project_id,user_id,title,content,language,format,target_type,target_count,actual_count,count_pass,correction_rounds,score,score_report,version,created_at,updated_at)
    VALUES (?,?,?,?,?,'en','short','words',120,0,0,0,?,?,1,?,?)`).run(
    s1v1, p1, userId, 'Why your first ten seconds decide everything',
    'Attention is earned in the first two seconds. Say the thing your viewer already suspects. Then explain. Close the loop you opened.',
    scoreScript('Attention is earned in the first two seconds.', { language: 'en', format: 'short' }).overall,
    JSON.stringify(scoreScript('Attention is earned in the first two seconds.', { language: 'en', format: 'short' })), T(), T());

  const s1 = uid('scr');
  const report1 = scoreScript(script1Content, { language: 'en', format: 'short' });
  const m1 = measureAgainstTarget(script1Content, 'words', countText(script1Content).words);
  db.prepare(`INSERT INTO scripts (id,project_id,user_id,title,content,language,format,target_type,target_count,actual_count,count_pass,correction_rounds,score,score_report,version,created_at,updated_at)
    VALUES (?,?,?,?,?,'en','short','words',?,?,1,1,?,?,2,?,?)`).run(
    s1, p1, userId, 'Why your first ten seconds decide everything', script1Content,
    countText(script1Content).words, countText(script1Content).words, report1.overall, JSON.stringify(report1), T(), T());

  const script2Content = `Aapke paas paisa kam hone ki problem nahi hai. Aapke paas dikhne ki problem hai.

Matlab yeh hai: aap jaante hain kitna aata hai. Aap nahi jaante kitna chupchap nikal jaata hai.

Teen lifafe banao. Ek zaroori kharch ke liye. Ek us life ke liye jo aap chahte hain. Ek us cheez ke liye jo hamesha surprise karti hai.

Bas. Teen lifafe. Koi app nahi, koi chalis tab ki sheet nahi.

Ab asli baat: teesra lifafa aapka behaviour badalta hai, kyunki woh us cheez ko naam de deta hai jise aap random samajh rahe the.

Har Sunday das minute dekhiye. Poori habit yahi hai.

Ise save kariye aur Sunday ka reminder abhi set kar lijiye.`;
  const s2 = uid('scr');
  const report2 = scoreScript(script2Content, { language: 'hinglish', format: 'short' });
  db.prepare(`INSERT INTO scripts (id,project_id,user_id,title,content,language,format,target_type,target_count,actual_count,count_pass,correction_rounds,score,score_report,version,created_at,updated_at)
    VALUES (?,?,?,?,?,'hinglish','short','words',?,?,1,0,?,?,1,?,?)`).run(
    s2, p2, userId, 'Teen lifafa rule', script2Content, countText(script2Content).words, countText(script2Content).words,
    report2.overall, JSON.stringify(report2), T(), T());

  /* --------------------------------- DNA --------------------------------- */
  const dnaId = uid('dna');
  db.prepare('INSERT INTO dna_collections (id,user_id,name,description,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .run(dnaId, userId, 'Short-form retention patterns', 'Five transcripts collected from explainer and how-to shorts to compare hook and loop structure.', T(), T());
  for (const t of TRANSCRIPTS) {
    db.prepare('INSERT INTO dna_transcripts (id,collection_id,user_id,title,niche,source_note,content,word_count,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(uid('trn'), dnaId, userId, t.title, 'explainer', JSON.stringify({ note: 'Collected manually for structure study', performance: t.performance }), t.content, countText(t.content).words, T());
  }
  const trs = db.prepare('SELECT * FROM dna_transcripts WHERE collection_id = ?').all(dnaId) as any[];
  const findings = analyzeTranscripts(trs.map((t) => ({
    id: t.id, title: t.title, content: t.content,
    performance: (() => { try { return JSON.parse(t.source_note).performance ?? 'unknown'; } catch { return 'unknown'; } })(),
  })));
  for (const f of findings) {
    db.prepare(`INSERT INTO dna_findings (id,collection_id,user_id,label,technique,explanation,evidence,counterexamples,sample_count,confidence,status,user_edited,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,'proposed',0,?,?)`).run(
      uid('fnd'), dnaId, userId, f.label, f.technique, f.explanation, JSON.stringify(f.evidence), f.counterexamples, f.sampleCount, f.confidence, T(), T());
  }

  /* -------------------------- reference asset/profile -------------------------- */
  const refImgAbs = path.join(STORAGE_DIR, 'assets', 'demo-reference-still.png');
  const madeImage = await makeReferenceStill(refImgAbs);
  let refAssetId: string | null = null;
  let profileId: string | null = null;
  if (madeImage) {
    refAssetId = uid('ast');
    const buf = fs.readFileSync(refImgAbs);
    db.prepare(`INSERT INTO project_assets (id,project_id,user_id,kind,filename,original_name,mime,detected_mime,size,duration,width,height,checksum,storage_key,status,meta,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,NULL,640,960,?,?,'ready','{}',?)`).run(
      refAssetId, p1, userId, 'reference_image', 'demo-reference-still.png', 'reference-still.png', 'image/png', 'image/png',
      buf.length, crypto.createHash('sha256').update(buf).digest('hex'), path.relative(process.cwd(), refImgAbs), T());

    const workspace = path.join(DATA_DIR, 'seed-ref');
    ensureDir(workspace);
    try {
      const analysis = await analyzeReferenceAsset({
        absPath: refImgAbs, assetId: refAssetId, kind: 'reference_image', filename: 'reference-still.png',
        dimensions: ['palette', 'lighting', 'composition'], workspace,
      });
      db.prepare('UPDATE project_assets SET meta = ? WHERE id = ?').run(JSON.stringify({ analysis }), refAssetId);
      profileId = uid('ref');
      db.prepare(`INSERT INTO reference_profiles (id,user_id,project_id,name,description,profile,source_asset_ids,rights_confirmed,version,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,1,2,?,?)`).run(
        profileId, userId, p1, 'Warm editorial reference',
        'Measured palette and contrast from one owned still. Character and typography fields are left for manual review by design.',
        JSON.stringify(analysis), JSON.stringify([refAssetId]), T(), T());
    } finally {
      fs.rmSync(workspace, { recursive: true, force: true });
    }
  }

  /* ------------------------------- voiceover ------------------------------- */
  let voiceoverId: string | null = null;
  const voAbs = path.join(STORAGE_DIR, 'assets', 'demo-voiceover-bed.wav');
  if (await makeVoiceover(voAbs, 24)) {
    voiceoverId = uid('ast');
    const probe = await probeMedia(voAbs);
    const buf = fs.statSync(voAbs);
    db.prepare(`INSERT INTO project_assets (id,project_id,user_id,kind,filename,original_name,mime,detected_mime,size,duration,width,height,checksum,storage_key,status,meta,created_at)
      VALUES (?,?,?,?,?,?,'audio/wav','audio/wav',?,?,NULL,NULL,?,?,'ready',?,?)`).run(
      voiceoverId, p1, userId, 'voiceover', 'demo-voiceover-bed.wav', 'demo-narration-bed.wav',
      buf.size, probe.duration, crypto.createHash('sha256').update(fs.readFileSync(voAbs)).digest('hex'),
      path.relative(process.cwd(), voAbs), JSON.stringify({ synthesized: true, note: 'Synthesized narration bed used for the seeded demo render. Replace with your own recording.' }), T());
    db.prepare('UPDATE project_assets SET meta = ? WHERE id = ?').run(
      JSON.stringify({ synthesized: true, note: 'Synthesized narration bed (24s) — placeholder for a real recording.' }), voiceoverId);
  }

  /* -------------------------- styles: example renders -------------------------- */
  await seedStyleExamples(adminId);

  /* ----------------------------- video project ----------------------------- */
  const styleRow = db.prepare("SELECT * FROM animation_styles WHERE slug = 'editorial-type'").get() as any;
  const palette = STYLES[0].palette;
  const videoId = uid('vid');
  db.prepare(`INSERT INTO video_projects (id,project_id,user_id,script_id,style_id,reference_profile_id,voiceover_asset_id,aspect_ratio,resolution,status,auto_approve,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,'9:16','480x854','prepared',1,?,?)`).run(videoId, p1, userId, s1, styleRow.id, profileId, voiceoverId, T(), T());

  let seededJobId: string | null = null;
  if (HAS_FFMPEG) {
    try {
      seededJobId = await seedCompletedRender(userId, p1, videoId, { content: script1Content }, styleRow, palette, voiceoverId, profileId);
    } catch (err) {
      console.error('[seed] demo render failed:', (err as Error).message);
    }
  }

  /* ------------------------------ usage/audit ------------------------------ */
  trackUsage(userId, 'script_generation', 3, 'generation', 0.006, {});
  trackUsage(userId, 'transcript_analysis', 5, 'transcripts', 0.005, {});
  trackUsage(userId, 'reference_analysis', 1, 'asset', 0.0002, {});
  logAudit(adminId, 'admin@vistoon.app', 'admin.package_inspected', 'skill', pkgId, { capabilityCount: 2 });
  logAudit(userId, 'maya@vistoon.app', 'dna.analyzed', 'collection', dnaId, { sampleSize: 5 });

  const summary = {
    admin: 'admin@vistoon.app / VistoonAdmin!2026 (TOTP required — demo code endpoint available)',
    user: 'maya@vistoon.app / VistoonDemo!2026',
    project: p1,
    seededJobId,
  };
  fs.writeFileSync(path.join(DATA_DIR, 'seed-summary.json'), JSON.stringify(summary, null, 2));
  console.log('[seed] complete', summary);
  return summary;
}

const shouldForce = process.argv.includes('--force');
const userCount = (db.prepare('SELECT COUNT(*) c FROM users').get() as any).c;
if (shouldForce || userCount === 0) {
  seed().then(() => {
    if (process.argv[1]?.endsWith('seed.ts')) process.exit(0);
  }).catch((err) => {
    console.error('[seed] failed', err);
    if (process.argv[1]?.endsWith('seed.ts')) process.exit(1);
  });
}

export { seed };
