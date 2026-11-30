'use client';

import { Mic, CalendarDays, ChevronRight, Volume2 } from 'lucide-react';
import { useApp } from '@/lib/app-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DemoPanel } from '@/components/asha/demo-panel';
import { VisitStatusChip } from '@/components/asha/visit-status-chip';
import { CATEGORY_LABELS } from '@/lib/types';
import { localDateStr } from '@/lib/date';
import { cn } from '@/lib/utils';

export function HomeView() {
  const { state, actions } = useApp();
  const en = state.settings.uiLang === 'en';
  const flowActive = !!state.flow && state.flow.phase !== 'idle';

  const todayStr = localDateStr();
  const today = state.records.filter((v) => localDateStr(new Date(v.timestamp)) === todayStr);
  const flaggedToday = today.filter((v) => v.flagged).length;

  const langToggle = (
    <div className="flex items-center rounded-full border bg-card p-1">
      <button
        className={cn('rounded-full px-4 py-1.5 text-sm font-bold', state.settings.uiLang === 'hi' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
        onClick={() => actions.saveSettings({ uiLang: 'hi' })}
      >
        हिंदी
      </button>
      <button
        className={cn('rounded-full px-4 py-1.5 text-sm font-bold', state.settings.uiLang === 'en' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
        onClick={() => actions.saveSettings({ uiLang: 'en' })}
      >
        English
      </button>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">
          {en ? 'Record a visit' : 'विज़िट रिकॉर्ड करें'}
        </h1>
        {langToggle}
      </div>

      {/* ── huge mic button ── */}
      <div className="flex flex-col items-center gap-4 py-4">
        <button
          className={cn(
            'relative flex h-44 w-44 items-center justify-center rounded-full text-primary shadow-lg transition-transform active:scale-95 asha-pulse',
            'bg-primary text-primary-foreground hover:bg-primary/90',
          )}
          onClick={() => actions.startVisit()}
          aria-label={en ? 'Speak — record visit' : 'बोलिए — विज़िट रिकॉर्ड करें'}
          disabled={flowActive}
        >
          <Mic className="h-20 w-20" strokeWidth={1.75} />
        </button>
        <div className="text-center">
          <p className="text-2xl font-bold">बोलिए</p>
          <p className="text-sm text-muted-foreground">
            {en ? 'Tap or say "naya record" · no typing needed' : 'दबाइए या बोलिए "नया रिकॉर्ड" · टाइपिंग की ज़रूरत नहीं'}
          </p>
        </div>
      </div>

      {/* ── today's visits ── */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarDays className="h-4 w-4" />
            {en ? "Today's visits" : 'आज की विज़िट'}
          </CardTitle>
          <span className="text-sm text-muted-foreground">
            {en ? `${today.length} recorded${flaggedToday ? ` · ${flaggedToday} flagged` : ''}` : `${today.length} रिकॉर्ड${flaggedToday ? ` · ${flaggedToday} खतरे वाले` : ''}`}
          </span>
        </CardHeader>
        <CardContent className="space-y-2">
          {today.length === 0 && (
            <p className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              {en ? 'No visits yet today. Tap the mic to start.' : 'आज अभी कोई विज़िट नहीं। शुरू करने के लिए माइक दबाइए।'}
            </p>
          )}
          {today.slice(0, 4).map((v) => (
            <button
              key={v.visit_id}
              className="flex w-full items-center gap-3 rounded-xl border p-3 text-left hover:bg-muted/50"
              onClick={() => actions.setView('visits')}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {v.patient_name ?? (en ? 'Unnamed' : 'नाम नहीं')}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {v.category ? CATEGORY_LABELS[v.category]?.[en ? 'en' : 'hi'] : ''}
                  </span>
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {[v.bp_systolic != null ? `BP ${v.bp_systolic}/${v.bp_diastolic ?? '-'}` : null, v.weight_kg != null ? `${v.weight_kg} kg` : null, v.village_or_hamlet].filter(Boolean).join(' · ')}
                </p>
              </div>
              {v.flagged && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                  {en ? 'DANGER' : 'खतरा'}
                </span>
              )}
              <VisitStatusChip status={v.sync_status} />
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          ))}
        </CardContent>
      </Card>

      {/* voice hint */}
      <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Volume2 className="h-3.5 w-3.5" />
        {en ? 'Hindi, English or Hinglish — mixed speaking is fine' : 'हिंदी, अंग्रेज़ी या हिंग्लिश — बीच-बीच में बोलना चलेगा'}
      </p>

      {/* demo scenarios (mock provider) */}
      {(state.settings.sttProvider === 'mock' || state.flow?.fallbackNote === 'browser') && <DemoPanel />}
    </div>
  );
}
