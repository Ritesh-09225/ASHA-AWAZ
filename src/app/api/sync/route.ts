// POST /api/sync — batch upload of visit records (+ optional audio) from the
// phone. Idempotent: records upsert by visitId, so retries after flaky 2G
// are safe. Returns the visitIds accepted so the client can mark them synced.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sanitizeAudioMime, isAllowedAudioMime } from '@/lib/server/mime';
import { toDb } from '@/lib/server/visit-mapper';
import type { DetectedLang, ReferralTo, VisitCategory, VisitRecord } from '@/lib/types';

interface SyncBody {
  workerId?: string;
  visits?: VisitRecord[];
  audio?: Array<{ visitId: string; mime: string; base64: string }>;
}

const VISIT_ID_RE = /^[A-Za-z0-9_-]{1,100}$/;
const MAX_VISITS_BATCH = 200;
const MAX_AUDIO_BATCH = 50;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const VALID_CATEGORIES = new Set<string>(['pregnant_woman', 'newborn', 'child_under_5', 'adolescent', 'other', '']);
const VALID_REFERRALS = new Set<string>(['PHC', 'CHC', 'hospital', 'ANM', 'none', '']);
const VALID_LANGS = new Set<string>(['hi', 'hinglish', 'en']);

function clampStr(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s.slice(0, max) : null;
}

function clampNum(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}

function strArr(v: unknown, maxItems = 30, maxLen = 60): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .slice(0, maxItems)
    .map((x) => x.trim().slice(0, maxLen));
}

function sanitizeVisit(raw: unknown): { ok: true; record: VisitRecord } | { ok: false; visitId: string; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, visitId: '(invalid)', error: 'invalid record' };
  const r = raw as Record<string, unknown>;
  const visitId = typeof r.visit_id === 'string' ? r.visit_id.trim() : '';
  if (!VISIT_ID_RE.test(visitId)) return { ok: false, visitId: visitId || '(none)', error: 'invalid visit_id' };

  const tsRaw = typeof r.timestamp === 'string' ? r.timestamp : '';
  const ts = Date.parse(tsRaw);
  if (!tsRaw || Number.isNaN(ts)) return { ok: false, visitId, error: 'invalid timestamp' };

  const workerId = clampStr(r.worker_id, 64);
  if (!workerId) return { ok: false, visitId, error: 'missing worker_id' };

  const category = typeof r.category === 'string' && VALID_CATEGORIES.has(r.category)
    ? (r.category as VisitCategory | '')
    : '';
  const referral = typeof r.referral_to === 'string' && VALID_REFERRALS.has(r.referral_to)
    ? (r.referral_to as ReferralTo)
    : '';
  const lang = typeof r.language_detected === 'string' && VALID_LANGS.has(r.language_detected)
    ? (r.language_detected as DetectedLang)
    : 'hi';

  const conf: Record<string, number> = {};
  if (r.field_confidence && typeof r.field_confidence === 'object' && !Array.isArray(r.field_confidence)) {
    for (const [k, v] of Object.entries(r.field_confidence as Record<string, unknown>).slice(0, 30)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1) conf[k.slice(0, 40)] = v;
    }
  }

  const followUp = clampStr(r.follow_up_date, 20);
  const audioRef = clampStr(r.audio_blob_ref, 100);

  return {
    ok: true,
    record: {
      visit_id: visitId,
      timestamp: new Date(ts).toISOString(),
      worker_id: workerId,
      patient_name: clampStr(r.patient_name, 80),
      age_years: clampNum(r.age_years, 0, 120) != null ? Math.round(r.age_years as number) : null,
      category,
      pregnancy_months: clampNum(r.pregnancy_months, 0, 11) != null ? Math.round(r.pregnancy_months as number) : null,
      bp_systolic: clampNum(r.bp_systolic, 40, 300) != null ? Math.round(r.bp_systolic as number) : null,
      bp_diastolic: clampNum(r.bp_diastolic, 20, 200) != null ? Math.round(r.bp_diastolic as number) : null,
      weight_kg: clampNum(r.weight_kg, 0.5, 200),
      immunization_given: strArr(r.immunization_given),
      symptoms: strArr(r.symptoms),
      danger_signs: strArr(r.danger_signs),
      action_taken: clampStr(r.action_taken, 200),
      referral_to: referral,
      follow_up_date: followUp && /^\d{4}-\d{2}-\d{2}$/.test(followUp) ? followUp : null,
      village_or_hamlet: clampStr(r.village_or_hamlet, 80),
      raw_transcript: clampStr(r.raw_transcript, 8000) ?? '',
      language_detected: lang,
      field_confidence: conf,
      needs_review: Boolean(r.needs_review),
      audio_blob_ref: audioRef && VISIT_ID_RE.test(audioRef) ? audioRef : null,
      flagged: Boolean(r.flagged),
      flag_reasons: strArr(r.flag_reasons),
    },
  };
}

export async function POST(req: NextRequest) {
  let body: SyncBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'invalid payload' }, { status: 400 });
  }
  const visits = Array.isArray(body.visits) ? body.visits : [];
  const audioList = Array.isArray(body.audio) ? body.audio : [];
  if (!visits.length && !audioList.length) {
    return NextResponse.json({ error: 'nothing to sync' }, { status: 400 });
  }
  if (visits.length > MAX_VISITS_BATCH || audioList.length > MAX_AUDIO_BATCH) {
    return NextResponse.json({ error: 'batch too large' }, { status: 413 });
  }

  const synced: string[] = [];
  const errors: Array<{ visit_id: string; error: string }> = [];

  for (const rawRec of visits) {
    const check = sanitizeVisit(rawRec);
    if (!check.ok) {
      errors.push({ visit_id: check.visitId, error: check.error });
      continue;
    }
    try {
      const data = toDb(check.record);
      await db.visit.upsert({
        where: { visitId: check.record.visit_id },
        update: { ...data, updatedAt: new Date() },
        create: data,
      });
      synced.push(check.record.visit_id);
    } catch (e) {
      errors.push({ visit_id: check.record.visit_id, error: e instanceof Error ? e.message : 'db error' });
    }
  }

  // optional audio upload (controlled by the uploadAudio setting)
  let audioSaved = 0;
  const audioErrors: Array<{ visit_id: string; error: string }> = [];
  for (const a of audioList) {
    if (!a || typeof a.visitId !== 'string' || !VISIT_ID_RE.test(a.visitId.trim()) || typeof a.base64 !== 'string') {
      audioErrors.push({ visit_id: a?.visitId ?? '(invalid)', error: 'invalid audio item' });
      continue;
    }
    if (!isAllowedAudioMime(a.mime)) {
      audioErrors.push({ visit_id: a.visitId, error: 'unsupported audio mime' });
      continue;
    }
    const visitId = a.visitId.trim();
    try {
      const buf = Buffer.from(a.base64, 'base64');
      if (buf.length === 0 || buf.length > MAX_AUDIO_BYTES) {
        audioErrors.push({ visit_id: visitId, error: 'audio size out of bounds' });
        continue;
      }
      await db.visitAudio.upsert({
        where: { visitId },
        update: { mimeType: sanitizeAudioMime(a.mime), data: buf },
        create: { visitId, mimeType: sanitizeAudioMime(a.mime), data: buf },
      });
      audioSaved++;
    } catch {
      audioErrors.push({ visit_id: visitId, error: 'audio save failed' });
    }
  }

  return NextResponse.json({
    ok: true,
    synced,
    audio_saved: audioSaved,
    errors,
    audio_errors: audioErrors,
    server_time: new Date().toISOString(),
  });
}
