'use client';

// Supervisor dashboard (ANM): danger flags first, date/village filters,
// transcript + audio replay, CSV export. Reads from the synced server DB.

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import type { VisitRecord } from '@/lib/types';
import { CATEGORY_LABELS, REFERRAL_LABELS } from '@/lib/types';
import { localDateStr } from '@/lib/date';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { TriangleAlert, RefreshCw, Download, Database, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  standalone?: boolean; // rendered at /supervisor route
}

export function SupervisorView({ standalone = false }: Props) {
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [village, setVillage] = useState<string>('all');
  const [date, setDate] = useState<string>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [syncingSeed, setSyncingSeed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/visits', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { visits: VisitRecord[] };
      setVisits(data.visits ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const villages = useMemo(() => [...new Set(visits.map((v) => v.village_or_hamlet).filter((v): v is string => !!v))].sort(), [visits]);
  const dates = useMemo(() => [...new Set(visits.map((v) => localDateStr(new Date(v.timestamp))))].sort().reverse(), [visits]);

  const filtered = useMemo(() => {
    return visits
      .filter((v) => (village === 'all' || v.village_or_hamlet === village))
      .filter((v) => (date === 'all' || localDateStr(new Date(v.timestamp)) === date))
      .sort((a, b) => Number(!!b.flagged) - Number(!!a.flagged) || b.timestamp.localeCompare(a.timestamp));
  }, [visits, village, date]);

  const flaggedCount = filtered.filter((v) => v.flagged).length;
  const reviewCount = filtered.filter((v) => v.needs_review).length;

  const seed = async () => {
    setSyncingSeed(true);
    try {
      await fetch('/api/seed', { method: 'POST' });
      await load();
    } finally {
      setSyncingSeed(false);
    }
  };

  const playAudio = (visitId: string) => {
    const a = new Audio(`/api/audio/${visitId}`);
    void a.play().catch(() => alert('ऑडियो उपलब्ध नहीं'));
  };

  return (
    <div className="space-y-4" data-testid="supervisor-view">
      {!standalone && <h1 className="text-xl font-bold">सुपरवाइज़र डैशबोर्ड</h1>}

      {/* summary + controls */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-bold text-red-800">
          खतरे: {flaggedCount}
        </span>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-800">
          समीक्षा: {reviewCount}
        </span>
        <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold text-muted-foreground">
          कुल: {filtered.length}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select
            className="asha-touch rounded-xl border bg-card px-3 text-sm"
            value={village}
            onChange={(e) => setVillage(e.target.value)}
            aria-label="गांव फ़िल्टर"
          >
            <option value="all">सभी गांव</option>
            {villages.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select
            className="asha-touch rounded-xl border bg-card px-3 text-sm"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="तारीख फ़िल्टर"
          >
            <option value="all">सभी तारीख</option>
            {dates.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <Button variant="outline" size="sm" className="asha-touch" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> रिफ्रेश
          </Button>
          <a href="/api/visits/csv" download className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'asha-touch')}>
            <Download className="h-4 w-4" /> CSV
          </a>
          <Button variant="outline" size="sm" className="asha-touch" onClick={() => void seed()} disabled={syncingSeed}>
            <Database className="h-4 w-4" /> डेमो डेटा
          </Button>
        </div>
      </div>

      {/* table */}
      {loading ? (
        <p className="p-6 text-center text-muted-foreground">लोड हो रहा है…</p>
      ) : error ? (
        <div className="rounded-xl border-2 border-red-200 bg-red-50 p-4">
          <p className="font-semibold text-red-700">सर्वर से डेटा नहीं मिला ({error})</p>
          <p className="text-sm text-red-600">नेटवर्क के बाद रिफ्रेश दबाइए।</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-muted/50 p-6 text-center text-muted-foreground">
          कोई रिकॉर्ड नहीं। फोन से सिंक होने के बाद यहां दिखेगा।
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10"></TableHead>
                <TableHead>मरीज़</TableHead>
                <TableHead>श्रेणी</TableHead>
                <TableHead>बीपी / वज़न</TableHead>
                <TableHead>गांव</TableHead>
                <TableHead>तारीख</TableHead>
                <TableHead>निशान</TableHead>
                <TableHead>ऑडियो</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((v) => (
                <Fragment key={v.visit_id}>
                  <TableRow
                    className={cn(v.flagged && 'bg-red-50/70', 'cursor-pointer')}
                    onClick={() => setExpanded(expanded === v.visit_id ? null : v.visit_id)}
                  >
                    <TableCell>
                      <span className="flex items-center gap-1">
                        {v.flagged && <TriangleAlert className="h-4 w-4 text-red-600" />}
                        {expanded === v.visit_id ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </span>
                    </TableCell>
                    <TableCell className="font-semibold">{v.patient_name ?? '—'}</TableCell>
                    <TableCell>
                      {v.category ? CATEGORY_LABELS[v.category]?.hi : '—'}
                      {v.pregnancy_months != null ? ` (${v.pregnancy_months} मा.)` : ''}
                    </TableCell>
                    <TableCell>
                      {[v.bp_systolic != null ? `${v.bp_systolic}/${v.bp_diastolic ?? '-'}` : null, v.weight_kg != null ? `${v.weight_kg} kg` : null].filter(Boolean).join(' · ') || '—'}
                    </TableCell>
                    <TableCell>{v.village_or_hamlet ?? '—'}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {localDateStr(new Date(v.timestamp))} · {new Date(v.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {v.flagged && <span className="rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-bold text-red-700">{v.flag_reasons?.join(', ') || 'खतरा'}</span>}
                        {v.needs_review && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">समीक्षा</span>}
                        {v.referral_to && v.referral_to !== 'none' && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold">{REFERRAL_LABELS[v.referral_to]?.hi ?? v.referral_to}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Button variant="outline" size="sm" className="h-8 px-2" onClick={(e) => { e.stopPropagation(); playAudio(v.visit_id); }}>
                        ▶
                      </Button>
                    </TableCell>
                  </TableRow>
                  {expanded === v.visit_id && (
                    <TableRow>
                      <TableCell colSpan={8} className="bg-muted/30">
                        <div className="space-y-1 p-2 text-sm">
                          <p className="text-xs font-semibold text-muted-foreground">सुनी गई बात ({v.language_detected})</p>
                          <p className="italic">“{v.raw_transcript}”</p>
                          <p className="text-xs text-muted-foreground">
                            कार्यकर्ता {v.worker_id} · विज़िट {v.visit_id.slice(0, 8)}
                            {v.follow_up_date ? ` · फॉलो-अप ${v.follow_up_date}` : ''}
                            {v.action_taken ? ` · ${v.action_taken}` : ''}
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <footer className="text-center text-xs text-muted-foreground">प्रोटोटाइप: असली मरीज़ का डेटा न डालें।</footer>
    </div>
  );
}
