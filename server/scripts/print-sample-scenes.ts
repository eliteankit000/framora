import { DeterministicAiProvider } from '../lib/scene-planner/ai-provider.ts';
import { countWords } from '../lib/scene-planner/script-analyzer.ts';

process.env.PLANNER_ALLOW_DETERMINISTIC = 'true';

async function main() {
  const provider = new DeterministicAiProvider();

  // English
  const enScript = `Stop wasting hours animating video ads from scratch. FRAMORA turns your raw script into studio-quality motion graphics in seconds. Direct your camera, choose snappy kinetic typography, and ship content faster. Get started today for free.`;
  const enRes = await provider.generatePlan('system', JSON.stringify({
    script: enScript,
    styleId: 'kinetic-typography',
    targetDurationSeconds: 15.6,
  }));
  const enPlan = JSON.parse(enRes);

  console.log('--- ENGLISH SAMPLE (DeterministicAiProvider: local-deterministic / rule-based-v1) ---');
  console.log('Complete Scene 1 schema output:');
  console.log(JSON.stringify(enPlan.scenes[0], null, 2));

  // Hindi
  const hiScript = `नमस्ते दोस्तों! क्या आप भी घंटों लगाकर वीडियो एनीमेशन बनाने से परेशान हैं? फ़्रामोरा आपके साधारण स्क्रिप्ट को कुछ ही सेकंडों में प्रीमियम मोशन ग्राफ़िक्स में बदल देता है। अपने पसंदीदा कैमरा ऐंगल और काइनेटिक टाइपोग्राफी चुनें। आज ही फ़्रामोरा आज़माएँ और अपने वीडियो को दें एक नया रूप!`;
  const hiRes = await provider.generatePlan('system', JSON.stringify({
    script: hiScript,
    styleId: 'kinetic-typography',
    targetDurationSeconds: 25.7,
  }));
  const hiPlan = JSON.parse(hiRes);

  console.log('\n--- HINDI SAMPLE (DeterministicAiProvider: local-deterministic / rule-based-v1) ---');
  console.log('Complete Scene 1 schema output:');
  console.log(JSON.stringify(hiPlan.scenes[0], null, 2));
}

main().catch(console.error);
