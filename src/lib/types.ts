// ─── ASHA Awaaz core types ────────────────────────────────────────────────────

export type VisitCategory =
  | 'pregnant_woman'
  | 'newborn'
  | 'child_under_5'
  | 'adolescent'
  | 'other';

export type ReferralTo = 'PHC' | 'CHC' | 'hospital' | 'ANM' | 'none' | '';

export type SyncStatus = 'local' | 'queued' | 'syncing' | 'synced' | 'error';

export type DetectedLang = 'hi' | 'hinglish' | 'en';

// JSON schema from the spec
export interface VisitRecord {
  visit_id: string;
  timestamp: string; // ISO
  worker_id: string;
  patient_name: string | null;
  age_years: number | null;
  category: VisitCategory | '';
  pregnancy_months: number | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  weight_kg: number | null;
  immunization_given: string[];
  symptoms: string[];
  danger_signs: string[];
  action_taken: string | null;
  referral_to: ReferralTo;
  follow_up_date: string | null;
  village_or_hamlet: string | null;
  raw_transcript: string;
  language_detected: DetectedLang;
  field_confidence: Record<string, number>;
  needs_review: boolean;
  audio_blob_ref: string | null;
  // prototype extensions (not part of upload schema)
  flagged?: boolean;
  flag_reasons?: string[];
  sync_status?: SyncStatus;
}

export interface ExtractResult {
  fields: Partial<VisitRecord>;
  field_confidence: Record<string, number>;
  unsure: string[]; // fields below 0.7
}

export interface DangerFlags {
  flagged: boolean;
  reasons: string[];
}

// ─── STT provider interface (one interface to swap implementations) ──────────

export interface SttResult {
  transcript: string;
  confidence: number; // overall 0..1 (0 = unknown)
  lang: DetectedLang;
  final: boolean;
}

export interface SttProvider {
  readonly name: string;
  // Start streaming recognition. Callbacks fire for interim/final results.
  start(opts: {
    langHint: string; // BCP-47 e.g. hi-IN, en-IN
    onResult: (r: SttResult) => void;
    onError: (e: { code: string; message?: string }) => void;
    onEnd: () => void;
  }): void;
  stop(): void;
  abort(): void;
}

// ─── Voice-flow state machine ────────────────────────────────────────────────

export type FlowPhase =
  | 'idle'
  | 'opening' // chime + "batayein, kiski visit thi?"
  | 'listening'
  | 'thinking'
  | 'confirming'
  | 'correcting' // which part is wrong / accepting a correction
  | 'clarifying' // one short question at a time, max 3
  | 'saving'
  | 'saved'
  | 'error';

export interface FlowUtterance {
  phase: FlowPhase;
  text: string; // what TTS says (also shown on screen)
  lang: DetectedLang;
}

export interface DemoStep {
  transcript: string;
  confidence: number; // overall confidence the mock STT reports
  lang: DetectedLang;
  fieldConfidence?: Record<string, number>; // per-field override (simulates accent/noise)
}

export interface DemoScenario {
  id: string;
  label: string;
  hint: string;
  steps: DemoStep[]; // consumed in order as the flow listens
}

// ─── Settings ────────────────────────────────────────────────────────────────

export interface FlagThresholds {
  bpSystolic: number; // default 140
  bpDiastolic: number; // default 90
  bleeding: boolean;
  severeHeadacheBlurredVisionPregnancy: boolean;
  childFeverFastBreathing: boolean;
  newbornNotFeeding: boolean;
}

export interface AppSettings {
  uiLang: 'hi' | 'en'; // interface language (Hindi default)
  sttLang: 'hi-IN' | 'en-IN'; // primary recognition hint
  workerId: string;
  villages: string[];
  thresholds: FlagThresholds;
  sttProvider: 'browser' | 'mock' | 'server';
  llmExtract: boolean; // use /api/extract when online, else rules
  apiKeyNote: string; // informational only; server reads env vars
  wakeWord: boolean; // listen for "naya record" on home
  uploadAudio: boolean; // include audio blob in sync payload
  minSpeakLevel: number; // 0..1 RMS below this => "too quiet"
  loudLevel: number; // 0..1 RMS above this => "too noisy"
}

export const DEFAULT_SETTINGS: AppSettings = {
  uiLang: 'hi',
  sttLang: 'hi-IN',
  workerId: 'ASHA-001',
  villages: [
    'Rampur',
    'Kishanganj',
    'Bhagwanpur',
    'Salempur',
    'Devgarh',
    'Chandpur',
    'Naya Tola',
    'Pipra',
  ],
  thresholds: {
    bpSystolic: 140,
    bpDiastolic: 90,
    bleeding: true,
    severeHeadacheBlurredVisionPregnancy: true,
    childFeverFastBreathing: true,
    newbornNotFeeding: true,
  },
  sttProvider: 'browser',
  llmExtract: false,
  apiKeyNote: '',
  wakeWord: true,
  uploadAudio: true,
  minSpeakLevel: 0.02,
  loudLevel: 0.85,
};

export const CATEGORY_LABELS: Record<VisitCategory, { hi: string; en: string }> = {
  pregnant_woman: { hi: 'गर्भवती महिला', en: 'Pregnant woman' },
  newborn: { hi: 'नवजात शिशु', en: 'Newborn' },
  child_under_5: { hi: '5 साल से छोटा बच्चा', en: 'Child under 5' },
  adolescent: { hi: 'किशोर', en: 'Adolescent' },
  other: { hi: 'अन्य', en: 'Other' },
};

export const REFERRAL_LABELS: Record<string, { hi: string; en: string }> = {
  PHC: { hi: 'पीएचसी', en: 'PHC' },
  CHC: { hi: 'सीएचसी', en: 'CHC' },
  hospital: { hi: 'अस्पताल', en: 'Hospital' },
  ANM: { hi: 'एएनएम', en: 'ANM' },
  none: { hi: 'नहीं', en: 'None' },
};

// canonical internal symptom / danger-sign ids -> display strings
export const SYMPTOM_LABELS: Record<string, string> = {
  fever: 'बुखार',
  cough: 'खांसी',
  cold: 'सर्दी',
  diarrhoea: 'दस्त',
  vomiting: 'उल्टी',
  headache: 'सिरदर्द',
  blurred_vision: 'धुंधला दिखना',
  weakness: 'कमजोरी',
  abdominal_pain: 'पेट दर्द',
  fast_breathing: 'सांस तेज चलना',
  bleeding: 'खून आना',
  swelling: 'सूजन',
  dizziness: 'चक्कर आना',
  not_feeding: 'दूध नहीं पी रहा',
};

export const DANGER_LABELS: Record<string, string> = {
  high_bp: 'बीपी ज़्यादा',
  bleeding: 'खून आना',
  severe_headache: 'बहुत तेज़ सिरदर्द',
  blurred_vision: 'धुंधला दिखना',
  child_fever_fast_breathing: 'बच्चे को बुखार + सांस तेज',
  newborn_not_feeding: 'नवजात दूध नहीं पी रहा',
};

export const IMMUNIZATION_LABELS: Record<string, string> = {
  polio: 'पोलियो',
  bcg: 'बीसीजी',
  measles: 'खसरा',
  dpt: 'डीपीटी',
  tt: 'टीटी',
  hepatitis: 'हेपेटाइटिस',
  rotavirus: 'रोटा',
  vitamin_a: 'विटामिन ए',
  penta: 'पेंटा',
};
