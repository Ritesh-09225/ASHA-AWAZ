// GET /api/visits — supervisor list: danger flags first, newest next.
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { fromDb, type VisitRow } from '@/lib/server/visit-mapper';

export async function GET() {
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
    return NextResponse.json({ visits: [], count: 0, error: 'database unavailable' });
  }
}
