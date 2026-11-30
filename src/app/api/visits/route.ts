// GET /api/visits — supervisor list: danger flags first, newest next.
// HEAD /api/visits or GET /api/visits?ping=1 — lightweight DB reachability check.
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { fromDb, type VisitRow } from '@/lib/server/visit-mapper';

export async function HEAD() {
  try {
    await db.$queryRaw`SELECT 1`;
    return new NextResponse(null, { status: 204 });
  } catch {
    return new NextResponse(null, { status: 503 });
  }
}

export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.has('ping')) {
    try {
      await db.$queryRaw`SELECT 1`;
      return NextResponse.json({ ok: true });
    } catch {
      return NextResponse.json({ ok: false, error: 'database unavailable' }, { status: 503 });
    }
  }
  try {
    const rows = await db.visit.findMany({
      orderBy: [{ timestamp: 'desc' }],
      take: 500,
    });
    const visits = rows
      .map((r) => fromDb(r as unknown as VisitRow))
      .sort((a, b) => Number(!!b.flagged) - Number(!!a.flagged) || b.timestamp.localeCompare(a.timestamp));
    return NextResponse.json({ visits, count: visits.length });
  } catch (e) {
    console.error('GET /api/visits failed:', e instanceof Error ? e.message : e);
    return NextResponse.json({ visits: [], count: 0, error: 'database unavailable' }, { status: 500 });
  }
}
