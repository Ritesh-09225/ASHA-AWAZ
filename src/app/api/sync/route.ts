// POST /api/sync — batch upload of visit records (+ optional audio) from the
// phone. Idempotent: records upsert by visitId, so retries after flaky 2G
// are safe. Returns the visitIds accepted so the client can mark them synced.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { toDb } from '@/lib/server/visit-mapper';
import type { VisitRecord } from '@/lib/types';

interface SyncBody {
  workerId?: string;
  visits?: VisitRecord[];
  audio?: Array<{ visitId: string; mime: string; base64: string }>;
}

export async function POST(req: NextRequest) {
  let body: SyncBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const visits = Array.isArray(body.visits) ? body.visits : [];
  if (!visits.length && !body.audio?.length) {
    return NextResponse.json({ error: 'nothing to sync' }, { status: 400 });
  }

  const synced: string[] = [];
  const errors: Array<{ visit_id: string; error: string }> = [];

  for (const rec of visits) {
    if (!rec?.visit_id) { errors.push({ visit_id: '(none)', error: 'missing visit_id' }); continue; }
    try {
      const data = toDb(rec);
      await db.visit.upsert({
        where: { visitId: rec.visit_id },
        update: { ...data, updatedAt: new Date() },
        create: data,
      });
      synced.push(rec.visit_id);
    } catch (e) {
      errors.push({ visit_id: rec.visit_id, error: e instanceof Error ? e.message : 'db error' });
    }
  }

  // optional audio upload (controlled by the uploadAudio setting)
  let audioSaved = 0;
  for (const a of body.audio ?? []) {
    try {
      const buf = Buffer.from(a.base64, 'base64');
      if (buf.length === 0 || buf.length > 10 * 1024 * 1024) continue;
      await db.visitAudio.upsert({
        where: { visitId: a.visitId },
        update: { mimeType: a.mime, data: buf },
        create: { visitId: a.visitId, mimeType: a.mime, data: buf },
      });
      audioSaved++;
    } catch {
      // audio is best-effort; the record itself is the source of truth
    }
  }

  return NextResponse.json({ ok: true, synced, audio_saved: audioSaved, errors, server_time: new Date().toISOString() });
}
