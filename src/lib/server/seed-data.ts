// ─── Seed data: demo visits for the supervisor dashboard ─────────────────────
// Loaded via POST /api/seed (idempotent, visitIds prefixed "seed-").
// All data is fictional; the footer says so on every screen.

import type { VisitRecord } from '@/lib/types';

function daysAgo(n: number, hour = 10): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 15 + n, 0, 0);
  return d.toISOString();
}

export interface SeedVisit extends VisitRecord {
  sync_status: 'synced';
  flagged: boolean;
  flag_reasons: string[];
}

export const SEED_VISITS: SeedVisit[] = [
  {
    visit_id: 'seed-001', timestamp: daysAgo(0, 9), worker_id: 'ASHA-001',
    patient_name: 'सुनीता', age_years: 24, category: 'pregnant_woman', pregnancy_months: 7,
    bp_systolic: 150, bp_diastolic: 100, weight_kg: 58, immunization_given: [], symptoms: [],
    danger_signs: ['high_bp'], action_taken: 'Referred to PHC', referral_to: 'PHC', follow_up_date: null,
    village_or_hamlet: 'Rampur',
    raw_transcript: 'Sunita, saat mahine ki pregnant, BP 150 by 100 tha, PHC refer kiya.',
    language_detected: 'hinglish', field_confidence: { patient_name: 0.85, category: 0.95, pregnancy_months: 0.92, bp_systolic: 0.95, bp_diastolic: 0.95, referral_to: 0.92 },
    needs_review: false, audio_blob_ref: 'seed-001', flagged: true, flag_reasons: ['high_bp'], sync_status: 'synced',
  },
  {
    visit_id: 'seed-002', timestamp: daysAgo(0, 10), worker_id: 'ASHA-001',
    patient_name: 'रीना', age_years: null, category: 'newborn', pregnancy_months: null,
    bp_systolic: null, bp_diastolic: null, weight_kg: 4, immunization_given: ['polio'], symptoms: [],
    danger_signs: [], action_taken: 'Polio drops given', referral_to: 'none', follow_up_date: null,
    village_or_hamlet: 'Kishanganj',
    raw_transcript: 'रीना का बच्चा, दो महीने का, पोलियो की दवा दी, वज़न चार किलो।',
    language_detected: 'hi', field_confidence: { patient_name: 0.85, category: 0.88, immunization_given: 0.9, weight_kg: 0.95 },
    needs_review: false, audio_blob_ref: null, flagged: false, flag_reasons: [], sync_status: 'synced',
  },
  {
    visit_id: 'seed-003', timestamp: daysAgo(1, 11), worker_id: 'ASHA-001',
    patient_name: 'कमला', age_years: null, category: 'child_under_5', pregnancy_months: null,
    bp_systolic: null, bp_diastolic: null, weight_kg: null, immunization_given: [],
    symptoms: ['fever', 'fast_breathing'], danger_signs: ['child_fever_fast_breathing'],
    action_taken: null, referral_to: '', follow_up_date: null, village_or_hamlet: 'Devgarh',
    raw_transcript: 'Kamla ko teen din se bukhar hai, bachche ko saans tez chal rahi hai.',
    language_detected: 'hinglish', field_confidence: { patient_name: 0.85, category: 0.75, symptoms: 0.85 },
    needs_review: true, audio_blob_ref: 'seed-003', flagged: true, flag_reasons: ['child_fever_fast_breathing'], sync_status: 'synced',
  },
  {
    visit_id: 'seed-004', timestamp: daysAgo(1, 15), worker_id: 'ASHA-001',
    patient_name: 'मालती', age_years: 28, category: 'pregnant_woman', pregnancy_months: 5,
    bp_systolic: 110, bp_diastolic: 70, weight_kg: 49, immunization_given: ['tt'], symptoms: ['bleeding'],
    danger_signs: ['bleeding'], action_taken: 'Referred to hospital', referral_to: 'hospital', follow_up_date: null,
    village_or_hamlet: 'Salempur',
    raw_transcript: 'मालती पेट से है, पांच महीने की, टीटी लगाया, खून आ रहा है, अस्पताल भेजा।',
    language_detected: 'hi', field_confidence: { patient_name: 0.85, category: 0.95, symptoms: 0.85, referral_to: 0.92 },
    needs_review: false, audio_blob_ref: null, flagged: true, flag_reasons: ['bleeding'], sync_status: 'synced',
  },
  {
    visit_id: 'seed-005', timestamp: daysAgo(2, 9), worker_id: 'ASHA-001',
    patient_name: 'गीता', age_years: 22, category: 'pregnant_woman', pregnancy_months: 8,
    bp_systolic: 145, bp_diastolic: 95, weight_kg: 55, immunization_given: [], symptoms: ['headache'],
    danger_signs: ['high_bp', 'severe_headache'], action_taken: 'Referred to CHC', referral_to: 'CHC', follow_up_date: null,
    village_or_hamlet: 'Chandpur',
    raw_transcript: 'गीता गर्भवती, आठ महीने की, बहुत तेज़ सिरदर्द, बीपी एक सौ पैंतालीस बाई पचानवे, सीएचसी भेजा।',
    language_detected: 'hi', field_confidence: { patient_name: 0.85, category: 0.95, symptoms: 0.85, bp_systolic: 0.9, bp_diastolic: 0.9 },
    needs_review: false, audio_blob_ref: null, flagged: true, flag_reasons: ['high_bp', 'severe_headache'], sync_status: 'synced',
  },
  {
    visit_id: 'seed-006', timestamp: daysAgo(3, 12), worker_id: 'ASHA-001',
    patient_name: null, age_years: null, category: 'newborn', pregnancy_months: null,
    bp_systolic: null, bp_diastolic: null, weight_kg: 2.8, immunization_given: [], symptoms: ['not_feeding'],
    danger_signs: ['newborn_not_feeding'], action_taken: null, referral_to: 'ANM', follow_up_date: null,
    village_or_hamlet: 'Naya Tola',
    raw_transcript: 'नवजात शिशु, ढाई किलो वज़न, दूध नहीं पी रहा, एएनएम को बताया।',
    language_detected: 'hi', field_confidence: { category: 0.9, weight_kg: 0.95, symptoms: 0.85 },
    needs_review: true, audio_blob_ref: null, flagged: true, flag_reasons: ['newborn_not_feeding'], sync_status: 'synced',
  },
  {
    visit_id: 'seed-007', timestamp: daysAgo(4, 10), worker_id: 'ASHA-001',
    patient_name: 'आरती', age_years: 19, category: 'adolescent', pregnancy_months: null,
    bp_systolic: 112, bp_diastolic: 76, weight_kg: 36, immunization_given: [], symptoms: ['weakness'],
    danger_signs: [], action_taken: 'Iron tablet advice note', referral_to: 'none', follow_up_date: null,
    village_or_hamlet: 'Pipra',
    raw_transcript: 'Aarti, unnis saal ki kishori, kamjori hai, BP 112 by 76, vajan chhattis kilo.',
    language_detected: 'hinglish', field_confidence: { patient_name: 0.85, category: 0.9, symptoms: 0.85 },
    needs_review: false, audio_blob_ref: null, flagged: false, flag_reasons: [], sync_status: 'synced',
  },
  {
    visit_id: 'seed-008', timestamp: daysAgo(5, 14), worker_id: 'ASHA-001',
    patient_name: 'शांति', age_years: 30, category: 'pregnant_woman', pregnancy_months: 3,
    bp_systolic: 124, bp_diastolic: 82, weight_kg: 51, immunization_given: [], symptoms: ['dizziness'],
    danger_signs: [], action_taken: null, referral_to: 'none', follow_up_date: null,
    village_or_hamlet: 'Bhagwanpur',
    raw_transcript: 'शांति उम्मीद से, तीन महीने, चक्कर आता है, बीपी एक सौ चौबीस बाई बयासी।',
    language_detected: 'hi', field_confidence: { patient_name: 0.85, category: 0.95, symptoms: 0.85, bp_systolic: 0.9, bp_diastolic: 0.9 },
    needs_review: false, audio_blob_ref: null, flagged: false, flag_reasons: [], sync_status: 'synced',
  },
];

export const SEED_AUDIO_MIME = 'audio/webm';
export function seedAudioBytes(seconds = 2): Uint8Array {
  // tiny synthetic WAV (silence with a soft tone) so replay works in the demo
  const rate = 8000;
  const samples = rate * seconds;
  const buf = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buf);
  const w = (off: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); view.setUint32(4, 36 + samples * 2, true); w(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true);
  view.setUint16(34, 16, true); w(36, 'data'); view.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i++) {
    const t = i / rate;
    const v = Math.round(6000 * Math.sin(2 * Math.PI * 440 * t) * Math.max(0, 1 - t / seconds));
    view.setInt16(44 + i * 2, v, true);
  }
  return new Uint8Array(buf);
}
