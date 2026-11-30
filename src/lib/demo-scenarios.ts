// ─── Demo scenarios for the MOCK STT provider ────────────────────────────────
// The acceptance tests from the spec are canned here so the whole voice flow
// runs with no microphone, no API key and no network. The Mock provider
// consumes one step each time the flow starts listening; after the scripted
// steps run out it falls back to `defaultConfirm` ("haan, sahi hai").

import type { DemoScenario } from '@/lib/types';

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'sunita',
    label: 'सुनीता — गर्भवती, बीपी 150/100 (Test 1)',
    hint: 'pregnant_woman, 7 months, BP 150/100, PHC referral, danger flag',
    steps: [
      { transcript: 'Sunita, saat mahine ki pregnant, BP 150 by 100 tha, PHC refer kiya.', confidence: 0.92, lang: 'hinglish' },
    ],
  },
  {
    id: 'reena',
    label: 'रीना — पोलियो दवा, वज़न चार किलो (Test 2)',
    hint: 'newborn, polio immunization, weight 4 kg',
    steps: [
      { transcript: 'रीना का बच्चा, दो महीने का, पोलियो की दवा दी, वज़न चार किलो।', confidence: 0.93, lang: 'hi' },
    ],
  },
  {
    id: 'kamla',
    label: 'कमला — बुखार + सांस तेज़ (Test 3)',
    hint: 'fever + fast breathing danger flag, referral question asked',
    steps: [
      { transcript: 'Kamla ko teen din se bukhar hai, bachche ko saans tez chal rahi hai.', confidence: 0.94, lang: 'hinglish' },
    ],
  },
  {
    id: 'lowconf',
    label: 'कम आवाज़ — दो बार नहीं सुना (Test 4)',
    hint: 'asks to repeat twice, then big tap buttons appear',
    steps: [
      { transcript: 'umm aaj gaon ... meh', confidence: 0.3, lang: 'hi' },
      { transcript: 'kya ... tha ... umm', confidence: 0.35, lang: 'hi' },
    ],
  },
  {
    id: 'bpfix',
    label: 'बीपी सुधार — 140/90 → 150/100 (Test 5)',
    hint: 'reads back unsure 140/90, she corrects to 150/100, only BP changes',
    steps: [
      { transcript: 'सुनीता सात महीने की गर्भवती, बीपी एक सौ चालीस बाई नब्बे', confidence: 0.85, lang: 'hi', fieldConfidence: { bp_systolic: 0.75, bp_diastolic: 0.75 } },
      { transcript: 'nahi, 150 by 100 tha', confidence: 0.94, lang: 'hinglish' },
    ],
  },
  {
    id: 'bhojpuri',
    label: 'भोजपुरी — पेट से बा',
    hint: 'dialect synonym pack: पेट से बा → pregnant_woman',
    steps: [
      { transcript: 'सुनीता पेट से बा, सात महीने, वजन बा चार किलो', confidence: 0.88, lang: 'hi' },
    ],
  },
  {
    id: 'village',
    label: 'गांव मिलान — रामपुर, सवा चार किलो',
    hint: 'fuzzy village match (रामपुर → Rampur), सवा = +0.25',
    steps: [
      { transcript: 'आज रामपुर गांव में गीता की विज़िट, सवा चार किलो वज़न', confidence: 0.9, lang: 'hi' },
    ],
  },
  {
    id: 'missing',
    label: 'आधी जानकारी — सवाल पूछेगी',
    hint: 'name/category missing → one short question at a time, max 3',
    steps: [
      { transcript: 'बीपी एक सौ साठ बाई सौ रही', confidence: 0.9, lang: 'hi' },
      { transcript: 'उम्र चौबीस', confidence: 0.9, lang: 'hi' },
      { transcript: 'मीरा', confidence: 0.9, lang: 'hi' },
      { transcript: 'गर्भवती', confidence: 0.9, lang: 'hi' },
    ],
  },
];

/** after scripted steps run out, the mock confirms automatically */
export const MOCK_DEFAULT_CONFIRM = { transcript: 'haan sahi hai', confidence: 0.95, lang: 'hinglish' } as const;
