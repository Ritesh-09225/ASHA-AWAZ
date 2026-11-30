// POST /api/seed — idempotent demo-data loader for the supervisor dashboard.
// Inserts the fictional SEED_VISITS (visitIds "seed-*"); existing rows are left
// untouched so repeated calls never duplicate.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { toDb } from '@/lib/server/visit-mapper';
import { SEED_AUDIO_MIME, SEED_VISITS, seedAudioBytes } from '@/lib/server/seed-data';

export async function POST(_req: NextRequest) {
  try {
    let inserted = 0;
    for (const rec of SEED_VISITS) {
      const exists = await db.visit.findUnique({ where: { visitId: rec.visit_id } });
      if (exists) continue;
      await db.visit.create({ data: toDb(rec) });
      if (rec.audio_blob_ref === rec.visit_id) {
        const bytes = seedAudioBytes(2);
        await db.visitAudio.upsert({
          where: { visitId: rec.visit_id },
          update: { mimeType: SEED_AUDIO_MIME, data: Buffer.from(bytes) },
          create: { visitId: rec.visit_id, mimeType: SEED_AUDIO_MIME, data: Buffer.from(bytes) },
        });
      }
      inserted++;
    }
    return NextResponse.json({ ok: true, inserted, total: SEED_VISITS.length });
  } catch (e) {
    console.error('seed failed:', e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: 'seed failed' }, { status: 500 });
  }
}
