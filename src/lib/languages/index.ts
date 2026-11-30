// ─── Language registry ────────────────────────────────────────────────────────
// To add a dialect (e.g. Marathi):
//   1. add synonyms.<code>.json  (dialect words -> canonical tokens)
//   2. register it below in DIALECT_SYNONYMS (or add a full PromptPack)
// No extractor or UI code needs to change.

import type { DetectedLang } from '@/lib/types';
import { EN, HI, type PromptPack } from './prompts';

export { readBackSummary, readBackUnsure, readBackBody, type PromptPack } from './prompts';

const PACKS: Record<'hi' | 'en', PromptPack> = { hi: HI, en: EN };

export function getPromptPack(lang: DetectedLang | 'hi' | 'en'): PromptPack {
  if (lang === 'en') return PACKS.en;
  return PACKS.hi; // hi + hinglish reply in Hindi
}

// ─── Dialect synonym files ────────────────────────────────────────────────────
// Each file maps dialect phrases to canonical tokens used by the extractor.
// canonical keys: Pregnant, Newborn, Child, Adolescent, BP, Weight, Age, Month,
// Kg, Year, Fever, FastBreathing, Bleeding, Headache, BlurredVision, NotFeeding,
// Diarrhoea, Vomiting, Cough, Weakness, Dizziness, Swelling, Refer, Given, Days

export interface SynonymFile {
  code: string;
  name: string;
  enabledByDefault: boolean;
  synonyms: Record<string, string[]>; // canonical -> dialect phrases
}

const BHOJPURI: SynonymFile = {
  code: 'bhojpuri',
  name: 'भोजपुरी',
  enabledByDefault: true,
  synonyms: {
    Pregnant: ['पेट से बा', 'पेट में बा', 'गर्भवती बा', 'पेट से है'],
    Newborn: ['नवजात बा', 'नन्हा बा', 'छोटा बा'],
    Child: ['बचवा', 'बचवा के', 'लिकैक', 'लिकैक के'],
    Fever: ['ताप बा', 'ताप', 'बुखार बा'],
    Weight: ['वजन बा', 'वजन'],
    NotFeeding: ['दूध ना पिये', 'दूध नाहीं पिये', 'दूध नहीं पिये'],
    Refer: ['भेज दिहले', 'भेजले', 'रेफर कइले'],
    Given: ['दे दिहली', 'दिहली', 'लगा दिहली'],
    Days: ['दिन से', 'दिन बा'],
  },
};

const AWADHI: SynonymFile = {
  code: 'awadhi',
  name: 'अवधी',
  enabledByDefault: true,
  synonyms: {
    Pregnant: ['पेटे बा', 'गरभिन बा', 'गर्भिन बा', 'पेट में बा'],
    Newborn: ['नवजा बा', 'नन्हे बा'],
    Child: ['बालक', 'बच्छवा के', 'लइका', 'लइका के'],
    Fever: ['तापिया बा', 'तापिया', 'बुखार बा'],
    Weight: ['वजन बा', 'वजन'],
    NotFeeding: ['दूध ना पिए', 'दूध नाहीं पिए'],
    Refer: ['भेज दिन्हें', 'भेजिन', 'रेफर कइन्हें'],
    Given: ['दे दिन्हीं', 'दिन्हीं', 'लगा दिन्हीं'],
    Days: ['दिन से', 'दिन बा'],
  },
};

export const DIALECT_SYNONYMS: SynonymFile[] = [BHOJPURI, AWADHI];

/** flattened dialect phrase -> canonical token (longest phrase first) */
export function dialectPhraseMap(): Map<string, string> {
  const map = new Map<string, string>();
  for (const f of DIALECT_SYNONYMS) {
    for (const [canonical, phrases] of Object.entries(f.synonyms)) {
      for (const p of phrases) map.set(p.toLowerCase(), canonical);
    }
  }
  // longest first so "पेट से बा" wins over shorter overlaps
  return new Map([...map.entries()].sort((a, b) => b[0].length - a[0].length));
}

// ─── spoken-language detection ────────────────────────────────────────────────

const HINGLISH_MARKERS = /\b(tha|thi|hai|hain|ki|ka|ke|ko|kiya|diya|di|bhai|mahine|saal|umar|bukhar|by|refer|kiya|pregnant|weight|kilos?|month)\b/i;

export function detectLang(transcript: string): DetectedLang {
  const devanagari = (transcript.match(/[\u0900-\u097F]/g) || []).length;
  const latin = (transcript.match(/[A-Za-z]/g) || []).length;
  if (devanagari > latin * 0.4 && devanagari > 0) return 'hi';
  if (latin > 0 && HINGLISH_MARKERS.test(transcript)) return 'hinglish';
  if (latin > 0) return 'en';
  return 'hi';
}
