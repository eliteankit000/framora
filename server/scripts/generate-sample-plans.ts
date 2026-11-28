/**
 * Generate sample plans for English and Hindi scripts.
 * Explicitly states provider class, model ID, timing breakdown,
 * style limits, and displays complete scene schema.
 */

import { generateScenePlan } from '../lib/scene-planner/plan-generator.ts';
import { getAiPlanningProvider } from '../lib/scene-planner/ai-provider.ts';
import { db, uid, now } from '../db.ts';

async function main() {
  const ts = now();
  const userId = `usr_sample_${uid()}`;
  const projId = `prj_sample_${uid()}`;
  const convEnId = `cnv_sample_en_${uid()}`;
  const convHiId = `cnv_sample_hi_${uid()}`;

  // Insert test user & project
  db.prepare(`
    INSERT INTO users (id, email, password_hash, display_name, role, created_at)
    VALUES (?, ?, 'hash', 'Sample User', 'user', ?)
  `).run(userId, `sample_${userId}@framora.test`, ts);

  db.prepare(`
    INSERT INTO projects (id, user_id, name, title, description, format, language, niche, aspect_ratio, status, is_archived, created_at, updated_at)
    VALUES (?, ?, 'Sample Proj', 'Sample Proj', '', 'short', 'en', '', '9:16', 'active', FALSE, ?, ?)
  `).run(projId, userId, ts, ts);

  db.prepare(`
    INSERT INTO conversations (id, project_id, user_id, title, selected_style_id, visual_mode, direction_mode, aspect_ratio, created_at, updated_at)
    VALUES (?, ?, ?, 'Sample Conv EN', 'kinetic-typography', 'custom', 'plan', '9:16', ?, ?)
  `).run(convEnId, projId, userId, ts, ts);

  db.prepare(`
    INSERT INTO conversations (id, project_id, user_id, title, selected_style_id, visual_mode, direction_mode, aspect_ratio, created_at, updated_at)
    VALUES (?, ?, ?, 'Sample Conv HI', 'cinematic-zoom', 'user_selected', 'ask', '9:16', ?, ?)
  `).run(convHiId, projId, userId, ts, ts);

  const activeProvider = getAiPlanningProvider();

  // 1. English Script with Kinetic Typography
  console.log('================================================================');
  console.log('SAMPLE PLAN 1: English Script with Kinetic Typography');
  console.log(`PROVIDER CLASS: ${activeProvider.constructor.name}`);
  console.log(`PROVIDER ID:    ${activeProvider.providerId}`);
  console.log(`MODEL ID:       ${activeProvider.modelId || 'default'}`);
  console.log('================================================================\n');

  const enInput = {
    conversationId: convEnId,
    projectId: projId,
    userId,
    content: `Stop wasting hours animating video ads from scratch.
FRAMORA turns your raw script into studio-quality motion graphics in seconds.
Direct your camera with 3D dolly-zoom and hyper-cube transitions.
Get started today for free.`,
    selectedStyleId: 'kinetic-typography',
    visualMode: 'custom' as const,
    directionMode: 'plan' as const,
    aspectRatio: '9:16',
  };

  const enResult = await generateScenePlan(enInput);
  console.log(JSON.stringify(enResult.plan, null, 2));

  // 2. Hindi Script with Cinematic Zoom
  console.log('\n================================================================');
  console.log('SAMPLE PLAN 2: Hindi Script with Cinematic Zoom');
  console.log(`PROVIDER CLASS: ${activeProvider.constructor.name}`);
  console.log(`PROVIDER ID:    ${activeProvider.providerId}`);
  console.log(`MODEL ID:       ${activeProvider.modelId || 'default'}`);
  console.log('================================================================\n');

  const hiInput = {
    conversationId: convHiId,
    projectId: projId,
    userId,
    content: `नमस्ते दोस्तों! क्या आप भी अपनी वीडियो के लिए बेहतरीन एनिमेशन बनाना चाहते हैं?
अब घंटों मेहनत करने की कोई ज़रूरत नहीं है।
फ्रैमोरा के साथ आप कुछ ही सेकंड्स में शानदार मोशन ग्राफिक्स तैयार कर सकते हैं।
आज ही शुरू करें और अपनी वीडियो को अगला स्तर दें।`,
    selectedStyleId: 'cinematic-zoom',
    visualMode: 'user_selected' as const,
    directionMode: 'ask' as const,
    aspectRatio: '9:16',
  };

  const hiResult = await generateScenePlan(hiInput);
  console.log(JSON.stringify(hiResult.plan, null, 2));
  process.exit(0);
}

main().catch(console.error);
