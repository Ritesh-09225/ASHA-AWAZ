// ─── Danger flag engine ───────────────────────────────────────────────────────
// Configurable thresholds (Settings screen). The app NEVER says a patient
// is "fine" — absence of flags is simply silence.

import type { FlagThresholds, VisitRecord } from '@/lib/types';

export function computeFlags(rec: Partial<VisitRecord>, t: FlagThresholds): { flagged: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const cat = rec.category ?? '';

  // BP >= threshold (default 140/90) — either side
  if (rec.bp_systolic != null && rec.bp_systolic >= t.bpSystolic) reasons.push('high_bp');
  if (rec.bp_diastolic != null && rec.bp_diastolic >= t.bpDiastolic && !reasons.includes('high_bp')) reasons.push('high_bp');

  // bleeding (any patient, critical in pregnancy)
  if (t.bleeding && rec.symptoms?.includes('bleeding')) reasons.push('bleeding');

  // severe headache / blurred vision in pregnancy
  if (t.severeHeadacheBlurredVisionPregnancy && cat === 'pregnant_woman') {
    if (rec.symptoms?.includes('headache') || rec.danger_signs?.includes('severe_headache')) reasons.push('severe_headache');
    if (rec.symptoms?.includes('blurred_vision') || rec.danger_signs?.includes('blurred_vision')) reasons.push('blurred_vision');
  }

  // child fever + fast breathing
  if (t.childFeverFastBreathing && (cat === 'child_under_5' || cat === 'newborn')) {
    if (rec.symptoms?.includes('fever') && rec.symptoms?.includes('fast_breathing')) reasons.push('child_fever_fast_breathing');
  }

  // newborn not feeding
  if (t.newbornNotFeeding && cat === 'newborn' && rec.symptoms?.includes('not_feeding')) reasons.push('newborn_not_feeding');

  // any explicitly extracted danger signs pass through (except stale high_bp when measured BP is normal)
  const hasBp = rec.bp_systolic != null || rec.bp_diastolic != null;
  const bpHigh =
    (rec.bp_systolic != null && rec.bp_systolic >= t.bpSystolic) ||
    (rec.bp_diastolic != null && rec.bp_diastolic >= t.bpDiastolic);
  for (const d of rec.danger_signs ?? []) {
    if (d === 'high_bp' && hasBp && !bpHigh) continue;
    if (!reasons.includes(d)) reasons.push(d);
  }

  return { flagged: reasons.length > 0, reasons };
}
