// ─── Mapping between the client VisitRecord and the Prisma Visit model ───────
import type { VisitRecord } from '@/lib/types';

export interface VisitRow {
  visitId: string; timestamp: Date; workerId: string; patientName: string | null;
  ageYears: number | null; category: string | null; pregnancyMonths: number | null;
  bpSystolic: number | null; bpDiastolic: number | null; weightKg: number | null;
  immunizationJson: string; symptomsJson: string; dangerSignsJson: string;
  actionTaken: string | null; referralTo: string | null; followUpDate: string | null;
  villageOrHamlet: string | null; rawTranscript: string | null; languageDetected: string | null;
  fieldConfidenceJson: string; needsReview: boolean; flagged: boolean; flagReasonsJson: string;
  audioId: string | null;
}

export function toDb(rec: VisitRecord) {
  return {
    visitId: rec.visit_id,
    timestamp: new Date(rec.timestamp),
    workerId: rec.worker_id,
    patientName: rec.patient_name,
    ageYears: rec.age_years,
    category: rec.category || null,
    pregnancyMonths: rec.pregnancy_months,
    bpSystolic: rec.bp_systolic,
    bpDiastolic: rec.bp_diastolic,
    weightKg: rec.weight_kg,
    immunizationJson: JSON.stringify(rec.immunization_given ?? []),
    symptomsJson: JSON.stringify(rec.symptoms ?? []),
    dangerSignsJson: JSON.stringify(rec.danger_signs ?? []),
    actionTaken: rec.action_taken,
    referralTo: rec.referral_to || null,
    followUpDate: rec.follow_up_date,
    villageOrHamlet: rec.village_or_hamlet,
    rawTranscript: rec.raw_transcript,
    languageDetected: rec.language_detected,
    fieldConfidenceJson: JSON.stringify(rec.field_confidence ?? {}),
    needsReview: !!rec.needs_review,
    flagged: !!rec.flagged,
    flagReasonsJson: JSON.stringify(rec.flag_reasons ?? []),
    audioId: rec.audio_blob_ref,
  };
}

function parse<T>(json: string | null | undefined, fallback: T): T {
  if (!json) return fallback;
  try { return JSON.parse(json) as T; } catch { return fallback; }
}

export function fromDb(r: VisitRow): VisitRecord {
  return {
    visit_id: r.visitId,
    timestamp: r.timestamp instanceof Date ? r.timestamp.toISOString() : String(r.timestamp),
    worker_id: r.workerId,
    patient_name: r.patientName,
    age_years: r.ageYears,
    category: (r.category ?? '') as VisitRecord['category'],
    pregnancy_months: r.pregnancyMonths,
    bp_systolic: r.bpSystolic,
    bp_diastolic: r.bpDiastolic,
    weight_kg: r.weightKg,
    immunization_given: parse<string[]>(r.immunizationJson, []),
    symptoms: parse<string[]>(r.symptomsJson, []),
    danger_signs: parse<string[]>(r.dangerSignsJson, []),
    action_taken: r.actionTaken,
    referral_to: (r.referralTo ?? 'none') as VisitRecord['referral_to'],
    follow_up_date: r.followUpDate,
    village_or_hamlet: r.villageOrHamlet,
    raw_transcript: r.rawTranscript ?? '',
    language_detected: (r.languageDetected ?? 'hi') as VisitRecord['language_detected'],
    field_confidence: parse<Record<string, number>>(r.fieldConfidenceJson, {}),
    needs_review: r.needsReview,
    audio_blob_ref: r.audioId,
    flagged: r.flagged,
    flag_reasons: parse<string[]>(r.flagReasonsJson, []),
    sync_status: 'synced',
  };
}
