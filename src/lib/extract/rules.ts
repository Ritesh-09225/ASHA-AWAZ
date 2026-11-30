// ─── Rule-based visit extractor ───────────────────────────────────────────────
// Deterministic, offline, covers the acceptance-test phrases. Used as the
// default extractor (no API key needed) and as the LLM fallback.

import { localDateStr } from '@/lib/date';
import { dialectPhraseMap } from '@/lib/languages';
import { normalizeText, CANON } from '@/lib/normalize';
import { parseNumberAt } from '@/lib/numbers';
import { translit } from '@/lib/translit';
import type { ExtractResult, ReferralTo, VisitCategory, VisitRecord } from '@/lib/types';

const NAME_STOPWORDS = new Set([
  'aarti', 'visit', 'today', 'bhaiya', 'please', 'okay', 'haan', 'han', 'nahi', 'nahin', 'na',
  'yes', 'no', 'none', 'sahi', 'galat', 'dobara', 'ruko', 'rukiye', 'rukije', 'doctor', 'hospital',
  'fever', 'cough', 'cold', 'bleeding', 'headache', 'weakness', 'weight', 'age', 'pregnant', 'newborn', 'child',
  'polio', 'refer', 'referred', 'given',
  // Hindi/Hinglish function words that precede names
  'ki', 'ka', 'ke', 'ko', 'se', 'mein', 'me', 'aur', 'hai', 'tha', 'thi',
  // measure, vital, clinical, and number words (never patient names)
  'महीने', 'महीना', 'साल', 'वर्ष', 'दिन', 'किलो', 'किलोग्राम', 'बाई', 'सौ', 'हजार', 'हज़ार',
  'एक', 'दो', 'तीन', 'चार', 'पांच', 'पाँच', 'छह', 'सात', 'आठ', 'नौ', 'दस', 'बीस',
  'सवा', 'साढ़े', 'डेढ़', 'ढाई', 'पौने',
  'बताइए', 'आज', 'कल', 'विज़िट', 'विजिट', 'गांव', 'गाँव', 'ग्राम',
  'बुखार', 'बुख़ार', 'खांसी', 'खाँसी', 'सर्दी', 'जुकाम', 'दस्त', 'उल्टी', 'सिरदर्द', 'कमजोरी',
  'चक्कर', 'सूजन', 'खून', 'ख़ून', 'सांस', 'साँस', 'दर्द', 'दूध',
  'वज़न', 'वजन', 'उम्र', 'उमर', 'बीपी', 'ब्लड', 'ब्लडप्रेशर',
  'टीका', 'दवा', 'पोलियो', 'टीटी', 'बीसीजी', 'खसरा', 'पेंटा', 'रोटा',
  'गर्भवती', 'गरभिन', 'गर्भिन', 'पेट', 'उम्मीद', 'शिशु', 'बच्चा', 'बच्चे', 'बच्ची', 'नवजात', 'किशोर', 'किशोरी',
  'रेफर', 'रेफ़र', 'भेजा', 'दिया', 'दी', 'लगाया', 'रही', 'रहा', 'गया', 'नहीं', 'कोई',
  'पीएचसी', 'सीएचसी', 'एएनएम', 'अस्पताल',
  'name', 'naam', 'रोगी', 'मरीज़', 'और', 'यह', 'ये', 'वो', 'phc', 'chc', 'anm', 'bp',
]);

const DEVANAGARI_RE = /[\u0900-\u097F]/;

function isNumericToken(t: string): boolean {
  return /^\d+(\.\d+)?$/.test(t);
}

/** Extract patient name from the ORIGINAL transcript (never dictionary-corrected). */
export function extractName(original: string): { name: string | null; confidence: number } {
  const text = original.replace(/[\u0964\u0965।,.!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return { name: null, confidence: 0 };

  // "नाम X है" / "name is X"
  const naam = text.match(/(?:नाम|name|naam)\s+(?:है\s+|is\s+)?([\u0900-\u097FA-Za-z]{2,20})/i);
  if (naam) return { name: capitalizeIfNeeded(naam[1]), confidence: 0.9 };

  // Token-based Devanagari: "<Name> की|का|को|के" — JS \b is ASCII-only so we
  // match whole tokens instead (सुनीता सात महीने की → सुनीता, not महीने).
  const words = text.split(' ');
  const particles = new Set(['की', 'का', 'को', 'के']);
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/[।,]/g, '');
    if (!DEVANAGARI_RE.test(w) || w.length < 2) continue;
    if (NAME_STOPWORDS.has(w)) continue;
    for (let j = i + 1; j <= Math.min(i + 3, words.length - 1); j++) {
      const p = words[j].replace(/[।,]/g, '');
      if (particles.has(p)) {
        return { name: w, confidence: j - i <= 1 ? 0.85 : 0.75 };
      }
    }
  }

  // Latin/Hinglish: "<Name> ki|ka|ko|, " — first capitalized or first token before particle
  const lat = text.match(/^([A-Za-z]{2,20})(?:\s+(ki|ka|ko|ke)\b|,)/i) || text.match(/\b([A-Z][a-z]{1,19})\b/);
  if (lat) {
    const cand = lat[1].toLowerCase();
    if (!NAME_STOPWORDS.has(cand)) return { name: capitalizeIfNeeded(lat[1]), confidence: 0.85 };
  }
  // Devanagari fallback: first non-stopword token before की/का elsewhere
  const first = words[0] ?? '';
  if (DEVANAGARI_RE.test(first) && !NAME_STOPWORDS.has(first)) return { name: first, confidence: 0.6 };

  return { name: null, confidence: 0 };
}

function capitalizeIfNeeded(n: string): string {
  if (DEVANAGARI_RE.test(n)) return n;
  return n.charAt(0).toUpperCase() + n.slice(1);
}

// ─── main extractor ───────────────────────────────────────────────────────────

export function ruleExtract(transcript: string, villages: string[] = []): ExtractResult {
  const fields: Partial<VisitRecord> = {};
  const conf: Record<string, number> = {};
  const nt = normalizeText(transcript, { extraSynonyms: dialectPhraseMap() });
  const T = nt.tokens;

  const numAt = (i: number) => parseNumberAt(T, i);

  // ── name (from original transcript)
  const nameRes = extractName(transcript);
  if (nameRes.name) {
    fields.patient_name = nameRes.name;
    conf.patient_name = nameRes.confidence;
  }

  // ── BP: "BP 150 BY 100" | "BP एक सौ साठ BY सौ" | "BP 150"
  for (let i = 0; i < T.length; i++) {
    if (T[i] !== CANON.BP) continue;
    const sys = numAt(i + 1);
    if (!sys) continue;
    fields.bp_systolic = Math.round(sys.value);
    conf.bp_systolic = 0.95;
    let j = sys.end;
    if (j < T.length && T[j] === CANON.BY) {
      const dia = numAt(j + 1);
      if (dia) {
        fields.bp_diastolic = Math.round(dia.value);
        conf.bp_diastolic = 0.95;
        j = dia.end;
      }
    }
    break;
  }

  // ── weight: "WEIGHT चार KG" | "WEIGHT 4.25"
  for (let i = 0; i < T.length; i++) {
    if (T[i] !== CANON.WEIGHT) continue;
    const w = numAt(i + 1);
    if (!w) continue;
    if (w.value < 0.5 || w.value > 150) continue;
    fields.weight_kg = w.value;
    conf.weight_kg = 0.95;
    break;
  }

  // ── age: "AGE चौबीस" | "AGE 24" | "<num> YEAR"
  for (let i = 0; i < T.length; i++) {
    if (T[i] === CANON.AGE) {
      const a = numAt(i + 1);
      if (a && a.value >= 0 && a.value <= 120) {
        fields.age_years = Math.round(a.value);
        conf.age_years = 0.9;
        break;
      }
    }
  }
  if (fields.age_years == null) {
    for (let i = 0; i < T.length; i++) {
      if (T[i] === CANON.YEAR && i > 0) {
        // scan back for the number
        for (let k = i - 1; k >= Math.max(0, i - 3); k--) {
          const a = numAt(k);
          if (a && a.end === i || (a && T[a.end] === CANON.YEAR)) {
            if (a && a.value >= 5 && a.value <= 120) {
              fields.age_years = Math.round(a.value);
              conf.age_years = 0.8;
            }
            break;
          }
        }
        if (fields.age_years != null) break;
      }
    }
  }

  // ── pregnancy months: "<num> MONTH" (only for pregnant_woman or uncategorized clarification)
  let months: number | null = null;
  let monthsConf = 0;
  for (let i = 0; i < T.length; i++) {
    if (T[i] === CANON.MONTH && i > 0) {
      for (let k = i - 1; k >= Math.max(0, i - 2); k--) {
        const m = numAt(k);
        if (m && m.value >= 1 && m.value <= 10) {
          months = Math.round(m.value);
          monthsConf = 0.92;
          break;
        }
      }
      if (months != null) break;
    }
  }

  // ── child age in months → category
  let childMonths: number | null = null;
  if (T.includes(CANON.CHILD) || T.includes(CANON.NEWBORN)) {
    for (let i = 0; i < T.length; i++) {
      if (T[i] === CANON.MONTH && i > 0) {
        const m = numAt(i - 1);
        if (m && m.value <= 24) { childMonths = Math.round(m.value); break; }
      }
    }
  }

  // ── category
  let category: VisitCategory | '' = '';
  let catConf = 0;
  if (T.includes(CANON.PREGNANT)) { category = 'pregnant_woman'; catConf = 0.93; }
  else if (T.includes(CANON.NEWBORN)) { category = 'newborn'; catConf = 0.9; }
  else if (T.includes(CANON.ADOLESCENT)) { category = 'adolescent'; catConf = 0.9; }
  else if (T.includes(CANON.CHILD)) {
    // newborn = 0-2 months (HBNC window); beyond that a child under 5
    category = childMonths != null && childMonths <= 2 ? 'newborn' : 'child_under_5';
    catConf = childMonths != null ? 0.88 : 0.75;
  } else if (T.includes(CANON.NOT_FEEDING)) { category = 'newborn'; catConf = 0.7; }
  if (category) {
    fields.category = category;
    conf.category = catConf;
    if (category === 'pregnant_woman' && months != null) conf.category = Math.max(catConf, 0.95);
  }
  if (months != null && (category === 'pregnant_woman' || category === '')) {
    fields.pregnancy_months = months;
    conf.pregnancy_months = monthsConf;
  }

  // ── immunization: V_X within 3 tokens before VACCINE/GIVEN
  const immun: string[] = [];
  const vaccineTokenMap: Record<string, string> = {
    [CANON.POLIO]: 'polio', [CANON.BCG]: 'bcg', [CANON.MEASLES]: 'measles',
    [CANON.DPT]: 'dpt', [CANON.TT]: 'tt', [CANON.HEPATITIS]: 'hepatitis',
    [CANON.ROTAVIRUS]: 'rotavirus', [CANON.VITAMIN_A]: 'vitamin_a', [CANON.PENTA]: 'penta',
  };
  for (let i = 0; i < T.length; i++) {
    const v = vaccineTokenMap[T[i]];
    if (!v) continue;
    for (let j = i + 1; j <= Math.min(i + 4, T.length - 1); j++) {
      if (T[j] === CANON.VACCINE || T[j] === CANON.GIVEN) { if (!immun.includes(v)) immun.push(v); break; }
    }
  }
  if (immun.length) {
    fields.immunization_given = immun;
    conf.immunization_given = 0.9;
  }

  // ── symptoms
  const symptoms: string[] = [];
  const symptomTokens: Array<[string, string]> = [
    [CANON.FEVER, 'fever'], [CANON.COUGH, 'cough'], [CANON.COLD, 'cold'],
    [CANON.DIARRHOEA, 'diarrhoea'], [CANON.VOMITING, 'vomiting'], [CANON.HEADACHE, 'headache'],
    [CANON.BLURRED, 'blurred_vision'], [CANON.WEAKNESS, 'weakness'], [CANON.ABDOMINAL_PAIN, 'abdominal_pain'],
    [CANON.FAST_BREATHING, 'fast_breathing'], [CANON.BLEEDING, 'bleeding'], [CANON.DIZZY, 'dizziness'],
    [CANON.SWELLING, 'swelling'], [CANON.NOT_FEEDING, 'not_feeding'],
  ];
  for (const [tok, id] of symptomTokens) {
    const present = T.some((t, idx) => t === tok && T[idx - 1] !== CANON.NO && T[idx + 1] !== CANON.NO);
    if (present) symptoms.push(id);
  }
  if (symptoms.length) {
    fields.symptoms = symptoms;
    conf.symptoms = 0.85;
  }

  // ── explicit danger signs spoken directly ("khatre ka nishan")
  const danger: string[] = [];
  if (/खतरे|ख़तरे|khatre|khatra/.test(nt.original.toLowerCase())) {
    if (symptoms.includes('bleeding')) danger.push('bleeding');
  }

  // ── referral: REFER near PHC/CHC/HOSPITAL/ANM (either order)
  const placeMap: Record<string, ReferralTo> = {
    [CANON.PHC]: 'PHC', [CANON.CHC]: 'CHC', [CANON.HOSPITAL]: 'hospital', [CANON.ANM]: 'ANM',
  };
  let referral: ReferralTo = '';
  let refConf = 0;
  for (let i = 0; i < T.length; i++) {
    if (T[i] === CANON.REFER) {
      for (let j = Math.max(0, i - 3); j <= Math.min(i + 3, T.length - 1); j++) {
        if (placeMap[T[j]]) { referral = placeMap[T[j]]; refConf = 0.92; break; }
      }
      if (referral) break;
    }
  }
  // bare place mention right after " REFER " also caught above; "रेफर किया गया पीएचसी" covered
  if (referral) {
    fields.referral_to = referral;
    conf.referral_to = refConf;
    fields.action_taken = `Referred to ${referral}`;
  }

  // ── village fuzzy match (script-tolerant: रामपुर ≈ Rampur) ──
  if (villages.length > 0) {
    const words = nt.original.toLowerCase().split(/[\s,।।.]+/).filter((w) => w && w.length >= 3 && !/^\d+$/.test(w));
    const best: { v: string; score: number } = { v: '', score: 0 };
    for (const v of villages) {
      const vl = v.toLowerCase();
      for (const w of words) {
        const candidates = [w, translit(w)];
        for (const cand of candidates) {
          const d = levenshtein(cand, vl);
          const score = cand === vl ? 0.95 : 1 - d / Math.max(cand.length, vl.length);
          if (score >= 0.65 && score > best.score) { best.v = v; best.score = score; }
        }
      }
    }
    if (best.v) {
      fields.village_or_hamlet = best.v;
      conf.village_or_hamlet = best.score;
    }
  }

  // ── follow-up hints (e.g., "एक हफ्ते बाद") — prototype: 7 days from today
  if (/(हफ्ते|सप्ताह|week)/i.test(nt.original)) {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    fields.follow_up_date = localDateStr(d);
    conf.follow_up_date = 0.6;
  }

  const unsure = Object.entries(conf).filter(([, c]) => c < 0.7).map(([k]) => k);
  return { fields, field_confidence: conf, unsure };
}

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 4) return Math.max(m, n);
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[m][n];
}
