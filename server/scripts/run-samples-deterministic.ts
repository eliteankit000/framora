import { analyzeScript, countWords } from '../lib/scene-planner/script-analyzer.ts';
import { DeterministicAiProvider } from '../lib/scene-planner/ai-provider.ts';

// Explicitly set env flag for this run
process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';

console.log('========================================================================');
console.log('   FRAMORA STEP 6: SAMPLES RUN WITH PLANNER_ALLOW_DETERMINISTIC=true     ');
console.log('   [PROVIDER LABEL]: DeterministicAiProvider (local-deterministic / rule-based-v1)');
console.log('========================================================================\n');

// 1. English Sample
const enScript = `Stop wasting hours animating video ads from scratch. FRAMORA turns your raw script into studio-quality motion graphics in seconds. Direct your camera, choose snappy kinetic typography, and ship content faster. Get started today for free.`;

const enSentences = [
  'Stop wasting hours animating video ads from scratch.',
  'FRAMORA turns your raw script into studio-quality motion graphics in seconds.',
  'Direct your camera, choose snappy kinetic typography, and ship content faster.',
  'Get started today for free.'
];

console.log('--- SAMPLE 1: ENGLISH (kinetic-typography) ---');
console.log('Full Script Text:');
console.log(`"${enScript}"\n`);
console.log('Per-Sentence Word Counts:');
enSentences.forEach((s, i) => console.log(`  Sentence ${i + 1} (${countWords(s)} words): "${s}"`));
console.log(`Total Script Words: ${countWords(enScript)} words`);

const enAnalysis = analyzeScript(enScript, '');
console.log('\nFull timingBreakdown:');
console.log(JSON.stringify(enAnalysis.timingBreakdown, null, 2));

console.log('\nPer-Scene Breakdown (Allocated Durations):');
enAnalysis.segments.forEach((s) => {
  console.log(`  Scene ${s.sceneNumber}: ${s.wordCount} words | ${s.estimatedSeconds}s | "${s.narration}"`);
});
const enSum = Number(enAnalysis.segments.reduce((acc, s) => acc + s.estimatedSeconds, 0).toFixed(1));
console.log(`Scene Durations Sum: ${enSum}s (Target Total: ${enAnalysis.totalDurationSeconds}s)`);

// Run DeterministicAiProvider to generate complete scene plan output
const provider = new DeterministicAiProvider();
console.log(`\n[PROVIDER CLASS]: DeterministicAiProvider`);
console.log(`[MODEL ID]: ${provider.modelId}`);

async function runPlanSample(name: string, script: string, targetDuration: number) {
  const payload = JSON.stringify({ script, targetDurationSeconds: targetDuration });
  const planJson = await provider.generatePlan('System prompt: create structured storyboard', payload);
  const parsed = JSON.parse(planJson);
  console.log(`\n--- COMPLETE SCENE 1 FOR ${name} (EVERY SCHEMA FIELD) ---`);
  console.log(JSON.stringify(parsed.scenes[0], null, 2));
}

await runPlanSample('ENGLISH', enScript, enAnalysis.totalDurationSeconds);

console.log('\n========================================================================\n');

// 2. Hindi Sample
const hiScript = `नमस्ते दोस्तों! क्या आप भी घंटों लगाकर वीडियो एनीमेशन बनाने से परेशान हैं? फ़्रामोरा आपके साधारण स्क्रिप्ट को कुछ ही सेकंडों में प्रीमियम मोशन ग्राफ़िक्स में बदल देता है। अपने पसंदीदा कैमरा ऐंगल और काइनेटिक टाइपोग्राफी चुनें। आज ही फ़्रामोरा आज़माएँ और अपने वीडियो को दें एक नया रूप!`;

const hiSentences = [
  'नमस्ते दोस्तों!',
  'क्या आप भी घंटों लगाकर वीडियो एनीमेशन बनाने से परेशान हैं?',
  'फ़्रामोरा आपके साधारण स्क्रिप्ट को कुछ ही सेकंडों में प्रीमियम मोशन ग्राफ़िक्स में बदल देता है।',
  'अपने पसंदीदा कैमरा ऐंगल और काइनेटिक टाइपोग्राफी चुनें।',
  'आज ही फ़्रामोरा आज़माएँ और अपने वीडियो को दें एक नया रूप!'
];

console.log('--- SAMPLE 2: HINDI (kinetic-typography) ---');
console.log('Full Script Text:');
console.log(`"${hiScript}"\n`);
console.log('Per-Sentence Word Counts:');
hiSentences.forEach((s, i) => console.log(`  Sentence ${i + 1} (${countWords(s)} words): "${s}"`));
console.log(`Total Script Words: ${countWords(hiScript)} words`);

const hiAnalysis = analyzeScript(hiScript, '');
console.log('\nFull timingBreakdown:');
console.log(JSON.stringify(hiAnalysis.timingBreakdown, null, 2));

console.log('\nPer-Scene Breakdown (Allocated Durations):');
hiAnalysis.segments.forEach((s) => {
  console.log(`  Scene ${s.sceneNumber}: ${s.wordCount} words | ${s.estimatedSeconds}s | "${s.narration}"`);
});
const hiSum = Number(hiAnalysis.segments.reduce((acc, s) => acc + s.estimatedSeconds, 0).toFixed(1));
console.log(`Scene Durations Sum: ${hiSum}s (Target Total: ${hiAnalysis.totalDurationSeconds}s)`);

await runPlanSample('HINDI', hiScript, hiAnalysis.totalDurationSeconds);
