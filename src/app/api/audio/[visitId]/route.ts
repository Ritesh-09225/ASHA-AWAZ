// GET /api/audio/[visitId] — stream a synced visit's audio back (supervisor replay).
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sanitizeAudioMime } from '@/lib/server/mime';

const VISIT_ID_RE = /^[A-Za-z0-9_-]{1,100}$/;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ visitId: string }> }) {
  const { visitId } = await params;
  if (!VISIT_ID_RE.test(visitId)) {
    return NextResponse.json({ error: 'invalid visitId' }, { status: 400 });
  }
  try {
    const row = await db.visitAudio.findUnique({ where: { visitId } });
    if (!row) return NextResponse.json({ error: 'audio not found' }, { status: 404 });
    const bytes = row.data as unknown as Uint8Array;
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        'content-type': sanitizeAudioMime(row.mimeType),
        'content-disposition': 'inline',
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, max-age=3600',
      },
    });
  } catch {
    return NextResponse.json({ error: 'audio unavailable' }, { status: 500 });
  }
}
