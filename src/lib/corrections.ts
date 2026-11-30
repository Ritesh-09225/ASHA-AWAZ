// ─── Spoken correction / confirmation parser ─────────────────────────────────
// She may answer the read-back with:
//   "haan / sahi hai"            → accept
//   "nahi / galat hai"           → reject (app asks which part)
//   "dobara bolna"               → restart
//   "nahi, 150 by 100 tha"       → direct BP correction
//   "BP 150 by 100 tha"          → direct correction (no explicit nahi)
//   "उम्र चौबीस" / "वज़न चार किलो" / "नाम रीना है" / "पीएचसी भेजा" → field fixes
//   "रुकिए"                      → pause listening (handled by the flow)

import { ruleExtract } from '@/lib/extract/rules';
import { normalizeText, CANON } from '@/lib/normalize';
import { parseNumberAt } from '@/lib/numbers';
import type { ReferralTo, VisitRecord } from '@/lib/types';

export type ConfirmIntent = 'accept' | 'reject' | 'again' | 'correction' | 'none';

export interface CorrectionResult {
  intent: ConfirmIntent;
  patch: Partial<VisitRecord>;           // only fields she corrected
  patchConfidence: Record<string, number>;
  changedFields: string[];               // for the single-field re-read
}

function detectBareBp(tokens: string[]): { sys: number; dia?: number } | null {
  for (let i = 0; i < tokens.length; i++) {
    const n1 = parseNumberAt(tokens, i);
    if (!n1 || n1.value < 40 || n1.value > 250) continue;
    if (tokens[n1.end] === CANON.BY) {
      const n2 = parseNumberAt(tokens, n1.end + 1);
      if (n2 && n2.value >= 20 && n2.value < 180) return { sys: Math.round(n1.value), dia: Math.round(n2.value) };
    }
  }
  return null;
}

/** e.g. "चार किलो" with no WEIGHT keyword */
function detectBareWeight(tokens: string[]): number | null {
  for (let i = 1; i < tokens.length; i++) {
    if (tokens[i] === CANON.KG) {
      const n = parseNumberAt(tokens, i - 1);
      if (n && n.end === i && n.value >= 1 && n.value <= 120) return n.value;
    }
  }
  return null;
}

function detectReferralNone(nt: { tokens: string[] }): boolean {
  const T = nt.tokens;
  const r = T.indexOf(CANON.REFER);
  if (r === -1) return false;
  for (let j = Math.max(0, r - 2); j <= Math.min(T.length - 1, r + 2); j++) {
    if (T[j] === CANON.NO) return true;
  }
  return false;
}

export function parseConfirmation(
  text: string,
  opts: { villages?: string[]; allowName?: boolean } = {},
): CorrectionResult {
  const nt = normalizeText(text);
  const T = nt.tokens;
  const patch: Partial<VisitRecord> = {};
  const conf: Record<string, number> = {};
  const changed: string[] = [];

  const hasYes = T.includes(CANON.YES);
  const hasNo = T.includes(CANON.NO);
  const hasAgain = T.includes(CANON.AGAIN);

  // field extraction: rules engine gives us BP/weight/age/months/name/referral etc.
  const ex = ruleExtract(text, opts.villages ?? []);

  // direct correction content wins over accept/reject classification
  const bareBp = detectBareBp(T);
  const bareWeight = detectBareWeight(T);

  if (bareBp) {
    patch.bp_systolic = bareBp.sys;
    conf.bp_systolic = 0.95;
    changed.push('bp_systolic');
    if (bareBp.dia != null) { patch.bp_diastolic = bareBp.dia; conf.bp_diastolic = 0.95; changed.push('bp_diastolic'); }
  } else if (ex.fields.bp_systolic != null && !T.includes(CANON.PREGNANT)) {
    // "BP 150 by 100 tha" (rules need the BP token — it was normalized)
    patch.bp_systolic = ex.fields.bp_systolic;
    conf.bp_systolic = 0.95;
    changed.push('bp_systolic');
    if (ex.fields.bp_diastolic != null) { patch.bp_diastolic = ex.fields.bp_diastolic; conf.bp_diastolic = 0.95; changed.push('bp_diastolic'); }
  }

  if (bareWeight != null && patch.weight_kg == null) {
    patch.weight_kg = bareWeight;
    conf.weight_kg = 0.95;
    changed.push('weight_kg');
  } else if (ex.fields.weight_kg != null && patch.weight_kg == null) {
    patch.weight_kg = ex.fields.weight_kg;
    conf.weight_kg = 0.95;
    changed.push('weight_kg');
  }

  if (ex.fields.age_years != null) {
    patch.age_years = ex.fields.age_years;
    conf.age_years = 0.95;
    changed.push('age_years');
  }
  if (ex.fields.pregnancy_months != null) {
    patch.pregnancy_months = ex.fields.pregnancy_months;
    conf.pregnancy_months = 0.95;
    changed.push('pregnancy_months');
  }
  if (ex.fields.category) {
    patch.category = ex.fields.category;
    conf.category = 0.95;
    changed.push('category');
  }
  if (opts.allowName !== false && ex.fields.patient_name) {
    patch.patient_name = ex.fields.patient_name;
    conf.patient_name = 0.95;
    changed.push('patient_name');
  }
  if (ex.fields.referral_to) {
    patch.referral_to = ex.fields.referral_to;
    conf.referral_to = 0.95;
    changed.push('referral_to');
    patch.action_taken = `Referred to ${ex.fields.referral_to}`;
  } else if (detectReferralNone(nt)) {
    patch.referral_to = 'none' as ReferralTo;
    conf.referral_to = 0.9;
    changed.push('referral_to');
    patch.action_taken = null;
  }
  if (ex.fields.immunization_given?.length) {
    patch.immunization_given = ex.fields.immunization_given;
    conf.immunization_given = 0.9;
    changed.push('immunization_given');
  }
  if (ex.fields.symptoms?.length) {
    patch.symptoms = ex.fields.symptoms;
    conf.symptoms = 0.85;
    changed.push('symptoms');
  }
  if (ex.fields.village_or_hamlet) {
    patch.village_or_hamlet = ex.fields.village_or_hamlet;
    conf.village_or_hamlet = ex.field_confidence.village_or_hamlet ?? 0.8;
    changed.push('village_or_hamlet');
  }

  const hasPatch = changed.length > 0;
  let intent: ConfirmIntent = 'none';
  if (hasAgain && !hasPatch) intent = 'again';
  else if (hasPatch) intent = 'correction';
  else if (hasYes && !hasNo) intent = 'accept';
  else if (hasNo) intent = 'reject';
  else if (hasYes) intent = 'accept';

  return { intent, patch, patchConfidence: conf, changedFields: [...new Set(changed)] };
}
