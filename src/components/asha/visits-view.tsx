'use client';

import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { VisitStatusChip } from '@/components/asha/visit-status-chip';
import { CATEGORY_LABELS, REFERRAL_LABELS, type VisitRecord } from '@/lib/types';
import { localDateStr } from '@/lib/date';
import { getAudio } from '@/lib/idb';
import { Play, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

function AudioReplay({ visitId, en }: { visitId: string; en: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    getAudio(visitId).then((entry) => {
      if (!active) return;
      if (entry) {
        objectUrl = URL.createObjectURL(entry.blob);
        setUrl(objectUrl);
      } else {
        setMissing(true);
      }
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [visitId]);

  if (missing) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      className="asha-touch px-3"
      onClick={() => {
        if (!url) return;
        if (audioRef.current) { audioRef.current.pause(); }
        const a = new Audio(url);
        audioRef.current = a;
        void a.play();
      }}
      aria-label={en ? 'Play audio' : 'आवाज़ सुनें'}
    >
      <Play className="h-4 w-4" /> {en ? 'Audio' : 'आवाज़'}
    </Button>
  );
}

function VisitCard({ visit, en }: { visit: VisitRecord; en: boolean }) {
  const [open, setOpen] = useState(false);
  const date = new Date(visit.timestamp);
  const time = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <Card className={cn(visit.flagged && 'border-[var(--danger-border)] border-2')}>
      <CardContent className="space-y-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">
              {visit.patient_name ?? (en ? 'Unnamed' : 'नाम नहीं')}
              {visit.category && (
                <span className="ml-2 text-sm font-medium text-muted-foreground">
                  {CATEGORY_LABELS[visit.category][en ? 'en' : 'hi']}
                  {visit.pregnancy_months != null ? ` · ${visit.pregnancy_months} ${en ? 'mo' : 'महीने'}` : ''}
                </span>
              )}
            </p>
            <p className="text-sm text-muted-foreground">
              {time} · {visit.village_or_hamlet ?? '—'}
              {visit.bp_systolic != null ? ` · BP ${visit.bp_systolic}/${visit.bp_diastolic ?? '-'}` : ''}
              {visit.weight_kg != null ? ` · ${visit.weight_kg} kg` : ''}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <VisitStatusChip status={visit.sync_status} />
            {visit.needs_review && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{en ? 'Needs review' : 'समीक्षा चाहिए'}</span>
            )}
            {visit.flagged && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">{en ? 'Danger sign' : 'खतरे का निशान'}</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <AudioReplay visitId={visit.visit_id} en={en} />
          <Button variant="outline" size="sm" className="asha-touch px-3" onClick={() => setOpen(!open)}>
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />} {en ? 'Details' : 'पूरी जानकारी'}
          </Button>
          <span className="ml-auto text-xs text-muted-foreground">{visit.language_detected.toUpperCase()}</span>
        </div>

        {open && (
          <div className="space-y-2 rounded-xl bg-muted/40 p-3 text-sm" data-testid="visit-detail">
            <p className="text-xs font-semibold text-muted-foreground">{en ? 'Transcript' : 'सुनी गई बात'}</p>
            <p className="italic">“{visit.raw_transcript}”</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {visit.immunization_given.map((i) => <Badge key={i} variant="secondary">{i}</Badge>)}
              {visit.symptoms.map((i) => <Badge key={i} variant="secondary">{i}</Badge>)}
              {visit.danger_signs.map((i) => <Badge key={i} className="bg-red-100 text-red-800">{i}</Badge>)}
            </div>
            <p className="text-xs text-muted-foreground">
              {visit.action_taken ? `${en ? 'Action' : 'कार्य'}: ${visit.action_taken}` : ''}
              {visit.referral_to && visit.referral_to !== 'none' ? ` · ${en ? 'Referred' : 'रेफर'}: ${REFERRAL_LABELS[visit.referral_to]?.[en ? 'en' : 'hi'] ?? visit.referral_to}` : ''}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function VisitsView() {
  const { state, actions } = useApp();
  const [filterToday, setFilterToday] = useState(false);
  const en = state.settings.uiLang === 'en';
  const todayStr = localDateStr();

  const shown = filterToday
    ? state.records.filter((v) => localDateStr(new Date(v.timestamp)) === todayStr)
    : state.records;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{en ? 'Visits' : 'विज़िट सूची'}</h1>
        <div className="flex items-center gap-2">
          <Button
            variant={filterToday ? 'default' : 'outline'}
            size="sm"
            className="asha-touch"
            onClick={() => setFilterToday(!filterToday)}
          >
            {en ? 'Today' : 'आज की'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="asha-touch"
            onClick={() => void actions.syncManual()}
            disabled={state.syncing || !state.online}
            title={en ? 'Sync now' : 'अब अपलोड करें'}
          >
            {state.syncing ? '…' : (en ? 'Sync now' : 'अब अपलोड')}
          </Button>
        </div>
      </div>

      {shown.length === 0 && (
        <p className="rounded-xl bg-muted/50 p-6 text-center text-muted-foreground">{en ? 'No visits yet.' : 'अभी कोई विज़िट नहीं।'}</p>
      )}
      <div className="space-y-3">
        {shown.map((v) => (
          <VisitCard key={v.visit_id} visit={v} en={en} />
        ))}
      </div>

      <footer className="pt-2 text-center text-xs text-muted-foreground">
        प्रोटोटाइप: असली मरीज़ का डेटा न डालें।
      </footer>
    </div>
  );
}
