// GET /api/visits/csv — CSV export for the supervisor dashboard.
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { fromDb, type VisitRow } from '@/lib/server/visit-mapper';

const HEADERS = [
  'visit_id', 'timestamp', 'worker_id', 'patient_name', 'age_years', 'category',
  'pregnancy_months', 'bp_systolic', 'bp_diastolic', 'weight_kg', 'immunization_given',
  'symptoms', 'danger_signs', 'action_taken', 'referral_to', 'follow_up_date',
  'village_or_hamlet', 'language_detected', 'needs_review', 'flagged', 'flag_reasons', 'raw_transcript',
];

function esc(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  try {
    const rows = await db.visit.findMany({ orderBy: [{ timestamp: 'desc' }], take: 1000 });
    const visits = rows.map((r) => fromDb(r as unknown as VisitRow));
    const lines = [HEADERS.join(',')];
    for (const v of visits) {
      lines.push([
        v.visit_id, v.timestamp, v.worker_id, v.patient_name, v.age_years, v.category,
        v.pregnancy_months, v.bp_systolic, v.bp_diastolic, v.weight_kg,
        (v.immunization_given ?? []).join('|'), (v.symptoms ?? []).join('|'), (v.danger_signs ?? []).join('|'),
        v.action_taken, v.referral_to, v.follow_up_date, v.village_or_hamlet, v.language_detected,
        v.needs_review ? 'yes' : 'no', v.flagged ? 'yes' : 'no', (v.flag_reasons ?? []).join('|'), v.raw_transcript,
      ].map(esc).join(','));
    }
    return new NextResponse('\uFEFF' + lines.join('\n'), {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="asha-awaaz-visits-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  } catch (e) {
    console.error('CSV export failed:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'database unavailable' }, { status: 500 });
  }
}
