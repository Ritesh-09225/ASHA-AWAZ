'use client';

// Recording + confirmation + correction + clarifying + saved screens.
// One view that follows the voice-flow state machine; everything the app says
// is also shown as large text (fallback when TTS is unavailable).

import { useMemo, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { Waveform } from '@/components/asha/waveform';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from '@/components/ui/sheet';
import {
  Mic, Square, Ear, Brain, Volume2, Play, TriangleAlert, Check, X, RotateCcw,
  PencilLine, CircleStop, Loader2, PauseCircle,
} from 'lucide-react';
import type { VisitRecord } from '@/lib/types';
import { CATEGORY_LABELS, IMMUNIZATION_LABELS, REFERRAL_LABELS, SYMPTOM_LABELS } from '@/lib/types';
import { cn } from '@/lib/utils';

// ── field display helpers ─────────────────────────────────────────────────────

function FieldCell({ label, value, unsure }: { label: string; value: string; unsure?: boolean }) {
  if (!value) return null;
  return (
    <div
      className={cn('rounded-xl border p-3', unsure ? 'bg-[var(--unsure-bg)] border-[var(--unsure-border)]' : 'bg-card')}
      data-unsure={unsure ? 'yes' : 'no'}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-bold leading-tight">{value}</p>
      {unsure && <p className="mt-0.5 text-xs font-semibold text-amber-700">पक्का नहीं?</p>}
    </div>
  );
}

function DangerBanner({ hi }: { hi?: boolean }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border-2 border-[var(--danger-border)] bg-[var(--danger-bg)] p-4" data-testid="danger-banner">
      <TriangleAlert className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
      <div>
        <p className="font-bold text-red-700">{hi ? 'खतरे का निशान' : 'Danger sign'}</p>
        <p className="text-sm text-red-800">
          {hi
            ? 'यह खतरे का निशान हो सकता है। प्रोटोकॉल के अनुसार एएनएम या पीएचसी को बताइए।'
            : 'This may be a danger sign. As per protocol, inform the ANM or PHC.'}
        </p>
      </div>
    </div>
  );
}

function ConfirmCard({ draft, unsure, flagged, reasons }: { draft: VisitRecord; unsure: string[]; flagged: boolean; reasons: string[] }) {
  const { state } = useApp();
  const en = state.settings.uiLang === 'en';
  const conf = draft.field_confidence ?? {};
  const isUnsure = (k: string) => unsure.includes(k) || ((conf[k] ?? 1) < 0.7 && (conf[k] ?? 0) > 0);
  const bpLabel = draft.bp_systolic != null ? `${draft.bp_systolic}/${draft.bp_diastolic ?? '-'}` : '';

  return (
    <Card className="w-full">
      <CardContent className="space-y-3 p-4">
        {flagged && <DangerBanner hi={!en} />}
        <div className="grid grid-cols-2 gap-2">
          <FieldCell label={en ? 'Name' : 'नाम'} value={draft.patient_name ?? ''} unsure={isUnsure('patient_name')} />
          <FieldCell label={en ? 'Category' : 'श्रेणी'} value={draft.category ? CATEGORY_LABELS[draft.category][en ? 'en' : 'hi'] : ''} unsure={isUnsure('category')} />
          <FieldCell label={en ? 'Pregnancy months' : 'गर्भ के महीने'} value={draft.pregnancy_months != null ? String(draft.pregnancy_months) : ''} unsure={isUnsure('pregnancy_months')} />
          <FieldCell label={en ? 'Age' : 'उम्र'} value={draft.age_years != null ? String(draft.age_years) : ''} unsure={isUnsure('age_years')} />
          <FieldCell label={en ? 'BP' : 'बीपी'} value={bpLabel} unsure={isUnsure('bp_systolic') || isUnsure('bp_diastolic')} />
          <FieldCell label={en ? 'Weight' : 'वज़न'} value={draft.weight_kg != null ? `${draft.weight_kg}` : ''} unsure={isUnsure('weight_kg')} />
        </div>
        {(draft.immunization_given.length > 0 || draft.symptoms.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {draft.immunization_given.map((i) => (
              <Badge key={i} variant="secondary">{en ? i : (IMMUNIZATION_LABELS[i] ?? i)}</Badge>
            ))}
            {draft.symptoms.map((i) => (
              <Badge key={i} variant="secondary" className={cn((i === 'bleeding' || i === 'fast_breathing' || i === 'not_feeding') && 'bg-red-100 text-red-800')}>
                {en ? i.replace(/_/g, ' ') : (SYMPTOM_LABELS[i] ?? i)}
              </Badge>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {draft.referral_to && draft.referral_to !== 'none' && (
            <span>{en ? 'Referred' : 'रेफर'}: {REFERRAL_LABELS[draft.referral_to]?.[en ? 'en' : 'hi'] ?? draft.referral_to}</span>
          )}
          {draft.village_or_hamlet && <span>· {en ? 'Village' : 'गांव'}: {draft.village_or_hamlet}</span>}
          {reasons.length > 0 && <span>· {reasons.map((r) => (!en && r === 'high_bp' ? 'बीपी ज़्यादा' : r)).join(', ')}</span>}
        </div>
        {draft.needs_review && (
          <p className="rounded-lg bg-amber-50 p-2 text-sm font-semibold text-amber-800">
            {en ? 'Saved for review — some information missing.' : 'समीक्षा के लिए सेव — कुछ जानकारी बाकी है।'}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// ── tap-to-edit sheet (backup after voice correction) ─────────────────────────

function EditSheet({ draft, onApply, onClose }: { draft: VisitRecord; onApply: (p: Partial<VisitRecord>) => void; onClose: () => void }) {
  const [patch, setPatch] = useState<Partial<VisitRecord>>({});
  const mod = { ...draft, ...patch };

  const stepper = (label: string, value: number | null, set: (n: number | null) => void, step: number, min: number, max: number) => (
    <div className="flex items-center justify-between rounded-xl border p-3">
      <span className="font-semibold">{label}</span>
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" className="asha-touch" onClick={() => set(Math.max(min, (value ?? Math.max(min, 0)) - step))}>−</Button>
        <span className="w-16 text-center text-xl font-bold">{value ?? '—'}</span>
        <Button variant="outline" size="icon" className="asha-touch" onClick={() => set(Math.min(max, (value ?? Math.min(max, 0)) + step))}>+</Button>
      </div>
    </div>
  );

  const chipRow = <K extends keyof VisitRecord>(label: string, options: Array<{ v: string; l: string }>, current: string | string[] | null, set: (v: string) => void, multi?: boolean) => (
    <div className="space-y-1.5">
      <p className="text-sm font-semibold">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = multi ? Array.isArray(current) && current.includes(o.v) : current === o.v;
          return (
            <button
              key={o.v}
              className={cn('rounded-full border px-4 py-2 text-sm font-semibold asha-touch', active ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted')}
              onClick={() => set(o.v)}
            >
              {o.l}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl p-4">
        <SheetHeader className="pb-2 text-left">
          <SheetTitle>छूकर बदलें</SheetTitle>
          <SheetDescription>जो गलत है उसे छूकर ठीक करें।</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 pb-6">
          <div>
            <p className="text-sm font-semibold">नाम</p>
            <input
              className="asha-touch w-full rounded-xl border bg-card px-4 text-lg"
              value={mod.patient_name ?? ''}
              onChange={(e) => setPatch({ ...patch, patient_name: e.target.value || null })}
              placeholder="—"
            />
          </div>
          {chipRow('श्रेणी', Object.entries(CATEGORY_LABELS).map(([v, l]) => ({ v, l: l.hi })), mod.category, (v) => setPatch({ ...patch, category: v as VisitRecord['category'] }))}
          {stepper('गर्भ के महीने', mod.pregnancy_months, (n) => setPatch({ ...patch, pregnancy_months: n }), 1, 0, 10)}
          {stepper('उम्र (साल)', mod.age_years, (n) => setPatch({ ...patch, age_years: n }), 1, 0, 120)}
          {stepper('बीपी — ऊपरी', mod.bp_systolic, (n) => setPatch({ ...patch, bp_systolic: n }), 10, 60, 260)}
          {stepper('बीपी — निचला', mod.bp_diastolic, (n) => setPatch({ ...patch, bp_diastolic: n }), 10, 40, 180)}
          {stepper('वज़न (किलो)', mod.weight_kg, (n) => setPatch({ ...patch, weight_kg: n ? Math.round(n * 4) / 4 : n }), 0.25, 0.5, 150)}
          {chipRow(
            'टीका दिया?',
            Object.entries(IMMUNIZATION_LABELS).map(([v, l]) => ({ v, l })),
            mod.immunization_given,
            (v) => {
              const cur = mod.immunization_given ?? [];
              setPatch({ ...patch, immunization_given: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] });
            },
            true,
          )}
          {chipRow(
            'शिकायत',
            Object.entries(SYMPTOM_LABELS).map(([v, l]) => ({ v, l })),
            mod.symptoms,
            (v) => {
              const cur = mod.symptoms ?? [];
              setPatch({ ...patch, symptoms: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] });
            },
            true,
          )}
          {chipRow('रेफर', Object.entries(REFERRAL_LABELS).map(([v, l]) => ({ v, l: l.hi })), mod.referral_to, (v) => setPatch({ ...patch, referral_to: v as VisitRecord['referral_to'] }))}
          <div className="flex gap-3 pt-2">
            <Button size="lg" className="asha-touch flex-1 text-base" onClick={() => { onApply(patch); onClose(); }}>
              <Check className="mr-1 h-5 w-5" /> ठीक किया
            </Button>
            <Button size="lg" variant="outline" className="asha-touch text-base" onClick={onClose}>
              <X className="mr-1 h-5 w-5" /> रद्द
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ── main record view ──────────────────────────────────────────────────────────

export function RecordView() {
  const { state, actions } = useApp();
  const flow = state.flow!;
  // tap-to-edit sheet: open whenever the flow requests an edit and not yet closed
  const [closedAtEdit, setClosedAtEdit] = useState(0);
  const editOpen = flow.editRequest > closedAtEdit;
  const closeEdit = () => setClosedAtEdit(flow.editRequest);

  const phaseIcon = useMemo(() => {
    if (flow.phase === 'error') return <CircleStop className="h-16 w-16 text-red-600" />;
    if (flow.active === 'listening') return flow.paused ? <PauseCircle className="h-16 w-16 text-amber-600" /> : <Ear className="h-16 w-16 text-primary" />;
    if (flow.active === 'thinking') return <Brain className="h-16 w-16 text-primary" />;
    if (flow.active === 'speaking') return <Volume2 className="h-16 w-16 text-primary" />;
    return <Mic className="h-16 w-16 text-muted-foreground" />;
  }, [flow.active, flow.phase, flow.paused]);

  const statusText = flow.active === 'listening'
    ? (flow.paused ? 'रुकी हुई — दबाकर फिर बोलिए' : 'सुन रही हूं…')
    : flow.active === 'thinking' ? 'समझ रही हूं…'
    : flow.active === 'speaking' ? 'बोल रही हूं'
    : '';

  const listening = flow.active === 'listening';
  const simulated = state.settings.sttProvider !== 'browser' || flow.fallbackNote === 'browser';

  const showCard = ['confirming', 'correcting', 'clarifying', 'saving', 'saved'].includes(flow.phase);
  const liveTranscript = [flow.transcript, flow.interim].filter(Boolean).join(' ');

  return (
    <div className="space-y-4" data-testid="record-view" data-phase={flow.phase}>
      {/* status row */}
      <div className="flex items-center gap-3">
        <span className={cn('flex h-14 w-14 items-center justify-center rounded-full bg-muted', listening && !flow.paused && 'asha-pulse text-primary')}>
          {phaseIcon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold">{statusText}</p>
          {state.settings.sttProvider === 'mock' && (
            <p className="text-xs text-muted-foreground">मॉक मोड — कैंसिड टेस्ट वाक्य</p>
          )}
          {flow.fallbackNote === 'browser' && (
            <p className="text-xs text-amber-700">ब्राउज़र स्पीच उपलब्ध नहीं — डेमो मोड चल रहा है</p>
          )}
          {flow.fallbackNote === 'network' && (
            <p className="text-xs text-amber-700">ब्राउज़र स्पीच के लिए इंटरनेट सेवा उपलब्ध नहीं — मॉक/डेमो या सर्वर STT चुनें</p>
          )}
        </div>
        {/* stop / resume buttons */}
        {listening && !flow.paused && (
          <Button variant="outline" size="lg" className="asha-touch" onClick={actions.stopNow} aria-label="रोकें">
            <Square className="h-5 w-5" /> रुकिए
          </Button>
        )}
        {listening && flow.paused && (
          <Button size="lg" className="asha-touch" onClick={actions.resumeListening} aria-label="फिर बोलिए">
            <Mic className="h-5 w-5" /> फिर बोलिए
          </Button>
        )}
      </div>

      {/* what the app says */}
      {flow.utterance && (
        <div className="rounded-2xl border-2 border-primary/30 bg-accent/60 p-4" data-testid="utterance">
          <p className="flex items-center gap-2 text-xs font-semibold text-primary"><Volume2 className="h-3.5 w-3.5" /> आशा आवाज़ कह रही है</p>
          <p className="mt-1 text-xl font-bold leading-snug">{flow.utterance}</p>
        </div>
      )}

      {/* clarifying question */}
      {flow.question && flow.phase === 'clarifying' && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4" data-testid="clarify-question">
          <p className="text-xl font-bold">{flow.question}</p>
        </div>
      )}

      {/* waveform + live transcript during capture */}
      {(flow.phase === 'listening' || flow.phase === 'thinking' || flow.phase === 'opening') && (
        <>
          <Waveform engine={state.flowAudio} simulated={simulated || !listening} active={listening && !flow.paused} noise={flow.noise} />
          <div className="min-h-[3.5rem] rounded-xl border bg-card p-3" data-testid="live-transcript">
            {liveTranscript ? (
              <p className="text-lg">
                {flow.transcript}
                {flow.interim && <span className="text-muted-foreground"> {flow.interim}</span>}
              </p>
            ) : (
              <p className="flex items-center gap-2 text-muted-foreground">
                {listening ? 'बोलते रहिए…' : <><Loader2 className="h-4 w-4 animate-spin" /> सुन रही हूं…</>}
              </p>
            )}
          </div>
          {flow.noise !== 'ok' && listening && (
            <p className={cn('text-sm font-semibold', flow.noise === 'quiet' ? 'text-amber-700' : 'text-red-700')}>
              {flow.noise === 'quiet' ? 'आवाज़ बहुत धीमी है, फोन पास लाइए।' : 'शोर ज़्यादा है, शांत जगह जाइए।'}
            </p>
          )}
        </>
      )}

      {/* confirmation card + actions */}
      {showCard && flow.phase !== 'saving' && (
        <>
          <ConfirmCard draft={flow.draft} unsure={flow.unsure} flagged={flow.flags.flagged} reasons={flow.flags.reasons} />
          {flow.phase === 'saved' && (
            <div className="flex items-center gap-2 rounded-xl bg-green-50 p-3 text-green-800" data-testid="saved-note">
              <Check className="h-5 w-5" />
              <p className="font-semibold">
                {state.records.find((r) => r.visit_id === flow.savedId)?.sync_status === 'synced'
                  ? 'रिकॉर्ड सेव हो गया और अपलोड हो गया।'
                  : 'फोन में सेव है, नेटवर्क आने पर अपलोड होगा।'}
              </p>
            </div>
          )}
        </>
      )}
      {flow.phase === 'saving' && (
        <div className="flex items-center justify-center gap-2 p-6 text-lg font-semibold text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> सेव हो रहा है…
        </div>
      )}

      {/* error */}
      {flow.phase === 'error' && flow.error && (
        <div className="rounded-xl border-2 border-red-300 bg-red-50 p-4">
          <p className="font-semibold text-red-700">{flow.error}</p>
        </div>
      )}

      {/* big tap options */}
      {flow.tapOptions && (
        <div className="grid grid-cols-2 gap-3" data-testid="tap-options">
          {flow.tapOptions.map((o) => (
            <Button
              key={o.id}
              size="lg"
              variant={o.kind === 'primary' ? 'default' : 'outline'}
              className="asha-touch h-auto whitespace-normal py-3 text-base"
              onClick={() => actions.tapOption(o.id)}
            >
              {o.id === 'accept' && <Check className="mr-1.5 h-5 w-5" />}
              {o.id === 'which' && <PencilLine className="mr-1.5 h-5 w-5" />}
              {o.id === 'again' && <RotateCcw className="mr-1.5 h-5 w-5" />}
              {o.id === 'retry' && <RotateCcw className="mr-1.5 h-5 w-5" />}
              {o.id === 'use_mock' && <Play className="mr-1.5 h-5 w-5" />}
              {o.id === 'edit' && <PencilLine className="mr-1.5 h-5 w-5" />}
              {o.id === 'next' && <Play className="mr-1.5 h-5 w-5" />}
              {o.id === 'close' && <X className="mr-1.5 h-5 w-5" />}
              {o.label}
            </Button>
          ))}
        </div>
      )}

      {/* manual confirm row during confirming (backup to voice) */}
      {flow.phase === 'confirming' && !flow.tapOptions && (
        <div className="grid grid-cols-3 gap-3" data-testid="confirm-row">
          <Button size="lg" className="asha-touch h-auto flex-col gap-1 py-3" onClick={() => actions.tapOption('accept')}>
            <Check className="h-6 w-6" /> सही है
          </Button>
          <Button size="lg" variant="outline" className="asha-touch h-auto flex-col gap-1 py-3" onClick={() => actions.tapOption('which')}>
            <PencilLine className="h-6 w-6" /> गलत है
          </Button>
          <Button size="lg" variant="outline" className="asha-touch h-auto flex-col gap-1 py-3" onClick={() => actions.tapOption('again')}>
            <RotateCcw className="h-6 w-6" /> दोबारा
          </Button>
        </div>
      )}

      {/* abort */}
      {flow.phase !== 'saved' && (
        <button className="mx-auto block text-sm text-muted-foreground underline" onClick={actions.abortFlow}>
          रद्द करें
        </button>
      )}

      {editOpen && (
        <EditSheet
          draft={flow.draft}
          onApply={(p) => actions.editDraft(p)}
          onClose={closeEdit}
        />
      )}
    </div>
  );
}

