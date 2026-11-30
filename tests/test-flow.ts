// Headless tests for VoiceFlow danger-flag updates, corrections, MIME sanitization, and seed audio
// Run: bun run tests/test-flow.ts
import { VoiceFlow } from '@/lib/voice-flow';
import { parseConfirmation } from '@/lib/corrections';
import { sanitizeAudioMime, isAllowedAudioMime } from '@/lib/server/mime';
import { escapeCsvCell } from '@/lib/server/csv';
import { SEED_AUDIO_MIME, seedAudioBytes } from '@/lib/server/seed-data';
import { localDateStr } from '@/lib/date';
import { DEFAULT_SETTINGS, type DemoStep, type VisitRecord } from '@/lib/types';

let pass = 0, fail = 0;
function eq(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log(`  ok  ${label}`); }
  else { fail++; console.log(`FAIL  ${label}\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`); }
}

async function waitFor(pred: () => boolean, timeoutMs = 4000) {
  const start = Date.now();
  while (!pred()) {
    if (Date.now() - start > timeoutMs) throw new Error('timeout waiting for condition');
    await new Promise((r) => setTimeout(r, 25));
  }
}

async function main() {
  console.log('— parseConfirmation: BP correction —');
  const c1 = parseConfirmation('nahi, 150 by 100 tha', { villages: DEFAULT_SETTINGS.villages });
  eq('intent is correction', c1.intent, 'correction');
  eq('changedFields only BP', c1.changedFields, ['bp_systolic', 'bp_diastolic']);
  eq('no false patient_name', c1.patch.patient_name, undefined);

  console.log('— MIME allowlist & sanitization —');
  eq('webm+codecs allowed', isAllowedAudioMime('audio/webm;codecs=opus'), true);
  eq('wav allowed', isAllowedAudioMime('audio/wav'), true);
  eq('text/html rejected', isAllowedAudioMime('text/html'), false);
  eq('text/html sanitized to audio/webm', sanitizeAudioMime('text/html'), 'audio/webm');

  console.log('— Seed audio MIME matches RIFF/WAVE bytes —');
  eq('SEED_AUDIO_MIME is audio/wav', SEED_AUDIO_MIME, 'audio/wav');
  const bytes = seedAudioBytes(1);
  const riff = String.fromCharCode(...bytes.slice(0, 4));
  const wave = String.fromCharCode(...bytes.slice(8, 12));
  eq('seed audio starts with RIFF', riff, 'RIFF');
  eq('seed audio has WAVE header', wave, 'WAVE');

  console.log('— localDateStr formatting —');
  eq('localDateStr pads month and day', localDateStr(new Date(2026, 0, 5)), '2026-01-05');

  console.log('— CSV formula escaping —');
  eq('formula prefix neutralized', escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  eq('plus prefix neutralized', escapeCsvCell('+123'), `'+123`);
  eq('normal text unchanged', escapeCsvCell('Sunita'), 'Sunita');

  console.log('— VoiceFlow: clarification recomputes danger flags before save —');
  const saved: VisitRecord[] = [];
  const steps: DemoStep[] = [
    // Initial capture: name + category only (no clinical data yet -> triggers clarify)
    { transcript: 'सुनीता गर्भवती', confidence: 0.9, lang: 'hi' },
    // Confirm readback -> yes
    { transcript: 'haan sahi hai', confidence: 0.95, lang: 'hinglish' },
    // Clarify clinical info -> high BP 160/100 (should recompute flags AND ask referral)
    { transcript: 'BP 160 by 100', confidence: 0.95, lang: 'hinglish' },
    // Clarify referral -> PHC
    { transcript: 'PHC refer kiya', confidence: 0.95, lang: 'hinglish' },
  ];
  const feed: { steps: DemoStep[]; lastFieldConfidence?: Record<string, number> } = { steps };
  const flow = new VoiceFlow({
    getSettings: () => ({ ...DEFAULT_SETTINGS, sttProvider: 'mock' }),
    isOnline: () => false,
    mockFeed: () => feed,
    setMockScenario: () => undefined,
    onSaved: () => undefined,
    saveVisitWithAudio: async (rec) => { saved.push(rec); },
    extractApi: async () => null,
  });

  await flow.startVisit();
  await waitFor(() => flow.getState().phase === 'saved', 8000);
  eq('one record saved', saved.length, 1);
  eq('clarified BP flagged record', saved[0]?.flagged, true);
  eq('clarified BP flag_reasons', saved[0]?.flag_reasons, ['high_bp']);
  eq('clarified referral recorded', saved[0]?.referral_to, 'PHC');
  flow.abort();

  console.log('— VoiceFlow: low-confidence twice shows tap fallback buttons —');
  const lowFeed: { steps: DemoStep[]; lastFieldConfidence?: Record<string, number> } = {
    steps: [
      { transcript: 'umm ...', confidence: 0.3, lang: 'hi' },
      { transcript: 'kya ...', confidence: 0.35, lang: 'hi' },
    ],
  };
  const lowFlow = new VoiceFlow({
    getSettings: () => ({ ...DEFAULT_SETTINGS, sttProvider: 'mock' }),
    isOnline: () => false,
    mockFeed: () => lowFeed,
    setMockScenario: () => undefined,
    onSaved: () => undefined,
    saveVisitWithAudio: async () => undefined,
    extractApi: async () => null,
  });
  await lowFlow.startVisit();
  await waitFor(() => (lowFlow.getState().tapOptions?.length ?? 0) > 0, 8000);
  eq('tapOptions shown after 2 failures', (lowFlow.getState().tapOptions?.length ?? 0) >= 4, true);
  lowFlow.abort();

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

void main();
