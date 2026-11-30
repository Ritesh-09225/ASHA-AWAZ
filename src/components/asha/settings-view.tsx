'use client';

import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Trash2, Plus, X, Save, Database } from 'lucide-react';
import { browserSttSupported } from '@/lib/stt-providers';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

export function SettingsView() {
  const { state, actions } = useApp();
  const s = state.settings;
  const [workerIdDraft, setWorkerIdDraft] = useState<string | null>(null);
  const [villageInput, setVillageInput] = useState('');
  const [savedTick, setSavedTick] = useState(0);
  const tickTimers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const en = s.uiLang === 'en';
  const workerId = workerIdDraft ?? s.workerId;

  useEffect(() => () => { tickTimers.current.forEach(clearTimeout); }, []);

  const save = (patch: Parameters<typeof actions.saveSettings>[0]) => {
    actions.saveSettings(patch);
    setSavedTick(t => t + 1);
    const id = setTimeout(() => setSavedTick(t => Math.max(0, t - 1)), 1200);
    tickTimers.current.push(id);
  };

  const row = (label: string, desc: string, control: React.ReactNode) => (
    <div className="flex items-center justify-between gap-4 rounded-xl border p-3">
      <div className="min-w-0">
        <p className="font-semibold">{label}</p>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{en ? 'Settings' : 'सेटिंग्स'}</h1>
        {savedTick > 0 && <span className="text-sm font-semibold text-green-700">सेव ✓</span>}
      </div>

      {/* worker + language */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{en ? 'Worker' : 'कार्यकर्ता'}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label>{en ? 'Worker ID' : 'कार्यकर्ता आईडी'}</Label>
            <div className="flex gap-2">
              <Input className="asha-touch" value={workerId} onChange={(e) => setWorkerIdDraft(e.target.value)} />
              <Button size="lg" className="asha-touch" onClick={() => { save({ workerId: workerId.trim() || 'ASHA-001' }); setWorkerIdDraft(null); }}>
                <Save className="h-4 w-4" />
              </Button>
            </div>
          </div>
          {row(
            en ? 'Interface language' : 'इंटरफ़ेस भाषा',
            en ? 'Labels and spoken prompts' : 'लेबल और बोले गए सवाल',
            <div className="flex rounded-full border p-1">
              <button className={cn('rounded-full px-3 py-1 text-sm font-bold', s.uiLang === 'hi' && 'bg-primary text-primary-foreground')} onClick={() => save({ uiLang: 'hi' })}>हिंदी</button>
              <button className={cn('rounded-full px-3 py-1 text-sm font-bold', s.uiLang === 'en' && 'bg-primary text-primary-foreground')} onClick={() => save({ uiLang: 'en' })}>EN</button>
            </div>,
          )}
          {row(
            en ? 'STT language hint' : 'पहचान भाषा',
            en ? 'Primary recognition locale' : 'मुख्य पहचान भाषा',
            <div className="flex rounded-full border p-1">
              <button className={cn('rounded-full px-3 py-1 text-sm font-bold', s.sttLang === 'hi-IN' && 'bg-primary text-primary-foreground')} onClick={() => save({ sttLang: 'hi-IN' })}>hi-IN</button>
              <button className={cn('rounded-full px-3 py-1 text-sm font-bold', s.sttLang === 'en-IN' && 'bg-primary text-primary-foreground')} onClick={() => save({ sttLang: 'en-IN' })}>en-IN</button>
            </div>,
          )}
        </CardContent>
      </Card>

      {/* speech */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{en ? 'Speech input (STT)' : 'आवाज़ पहचान (STT)'}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {([
              ['browser', en ? 'Browser' : 'ब्राउज़र', 'Web Speech API'],
              ['mock', en ? 'Mock' : 'मॉक', en ? 'canned demo' : 'डेमो वाक्य'],
              ['server', en ? 'Server' : 'सर्वर', 'STT_SERVER_URL'],
            ] as const).map(([id, label, sub]) => (
              <button
                key={id}
                className={cn('rounded-xl border p-3 text-center asha-touch', s.sttProvider === id ? 'border-primary bg-accent' : 'bg-card')}
                onClick={() => save({ sttProvider: id })}
              >
                <p className="text-sm font-bold">{label}</p>
                <p className="text-[11px] text-muted-foreground">{sub}</p>
              </button>
            ))}
          </div>
          {s.sttProvider === 'browser' && !browserSttSupported() && (
            <p className="rounded-lg bg-amber-50 p-2 text-xs font-semibold text-amber-800">
              {en ? 'This browser has no Web Speech API — the app will fall back to mock demo mode.' : 'इस ब्राउज़र में वेब स्पीच नहीं है — ऐप डेमो (मॉक) मोड में चलेगा।'}
            </p>
          )}
          {s.sttProvider === 'server' && (
            <p className="rounded-lg bg-muted p-2 text-xs text-muted-foreground">
              {en ? 'Server STT is used when the phone records audio. Configure STT_SERVER_URL + STT_API_KEY on the server (see README).' : 'फोन ऑडियो सर्वर को भेजा जाएगा। सर्वर पर STT_SERVER_URL और STT_API_KEY सेट करें (README देखें)।'}
            </p>
          )}
          {row(en ? 'Wake word "naya record"' : '"नया रिकॉर्ड" वेक वर्ड', en ? 'Start recording from Home by voice' : 'होम से बोलकर शुरू करें', <Switch checked={s.wakeWord} onCheckedChange={(v) => save({ wakeWord: v })} />)}
          {row(en ? 'Upload audio with sync' : 'ऑडियो भी अपलोड', en ? 'Send visit recordings to the server' : 'विज़िट रिकॉर्डिंग सर्वर पर', <Switch checked={s.uploadAudio} onCheckedChange={(v) => save({ uploadAudio: v })} />)}
        </CardContent>
      </Card>

      {/* extraction */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{en ? 'Understanding (extraction)' : 'समझना (एक्सट्रैक्शन)'}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {row(
            en ? 'Use LLM when online' : 'ऑनलाइन LLM',
            en ? 'Server LLM extraction; offline falls back to rules' : 'ऑनलाइन होने पर LLM, ऑफलाइन में नियम',
            <Switch checked={s.llmExtract} onCheckedChange={(v) => save({ llmExtract: v })} />,
          )}
          <p className="rounded-lg bg-muted p-2 text-xs text-muted-foreground">
            {en
              ? 'API keys are configured on the server via environment variables (LLM_BASE_URL, LLM_API_KEY). No key is stored on the phone.'
              : 'एपीआई की सर्वर पर एनवायरनमेंट वेरिएबल से सेट होती है (LLM_BASE_URL, LLM_API_KEY)। फोन पर कोई की नहीं रहती।'}
          </p>
        </CardContent>
      </Card>

      {/* danger thresholds */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{en ? 'Danger flag thresholds' : 'खतरे के निशान — सीमाएं'}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>{en ? 'BP systolic ≥' : 'बीपी ऊपरी ≥'}</Label>
              <Input type="number" inputMode="numeric" value={s.thresholds.bpSystolic} onChange={(e) => save({ thresholds: { ...s.thresholds, bpSystolic: Number(e.target.value) || 140 } })} />
            </div>
            <div className="space-y-1">
              <Label>{en ? 'BP diastolic ≥' : 'बीपी निचला ≥'}</Label>
              <Input type="number" inputMode="numeric" value={s.thresholds.bpDiastolic} onChange={(e) => save({ thresholds: { ...s.thresholds, bpDiastolic: Number(e.target.value) || 90 } })} />
            </div>
          </div>
          {row(en ? 'Bleeding' : 'खून आना', '', <Switch checked={s.thresholds.bleeding} onCheckedChange={(v) => save({ thresholds: { ...s.thresholds, bleeding: v } })} />)}
          {row(en ? 'Severe headache / blurred vision (pregnancy)' : 'तेज़ सिरदर्द / धुंधला दिखना (गर्भ)', '', <Switch checked={s.thresholds.severeHeadacheBlurredVisionPregnancy} onCheckedChange={(v) => save({ thresholds: { ...s.thresholds, severeHeadacheBlurredVisionPregnancy: v } })} />)}
          {row(en ? 'Child fever + fast breathing' : 'बच्चे को बुखार + सांस तेज', '', <Switch checked={s.thresholds.childFeverFastBreathing} onCheckedChange={(v) => save({ thresholds: { ...s.thresholds, childFeverFastBreathing: v } })} />)}
          {row(en ? 'Newborn not feeding' : 'नवजात दूध नहीं पी रहा', '', <Switch checked={s.thresholds.newbornNotFeeding} onCheckedChange={(v) => save({ thresholds: { ...s.thresholds, newbornNotFeeding: v } })} />)}
        </CardContent>
      </Card>

      {/* noise levels */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{en ? 'Noise handling' : 'शोर हैंडलिंग'}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>{en ? 'Too quiet below' : 'धीमी आवाज़ सीमा'} ({s.minSpeakLevel.toFixed(2)})</Label>
            <Slider min={0.005} max={0.2} step={0.005} value={[s.minSpeakLevel]} onValueChange={([v]) => save({ minSpeakLevel: v })} />
          </div>
          <div>
            <Label>{en ? 'Too loud above' : 'शोर सीमा'} ({s.loudLevel.toFixed(2)})</Label>
            <Slider min={0.5} max={1} step={0.05} value={[s.loudLevel]} onValueChange={([v]) => save({ loudLevel: v })} />
          </div>
          <p className="text-xs text-muted-foreground">{en ? 'Mic uses noise suppression + echo cancellation.' : 'माइक में शोर हटाना और इको कैंसिलेशन चालू है।'}</p>
        </CardContent>
      </Card>

      {/* villages */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{en ? 'Village list' : 'गांव सूची'}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {s.villages.map((v) => (
              <span key={v} className="flex items-center gap-1 rounded-full border bg-card px-3 py-1.5 text-sm font-semibold">
                {v}
                <button aria-label={`remove ${v}`} onClick={() => save({ villages: s.villages.filter((x) => x !== v) })}>
                  <X className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              className="asha-touch"
              placeholder={en ? 'Add village' : 'गांव जोड़ें'}
              value={villageInput}
              onChange={(e) => setVillageInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && villageInput.trim()) {
                  save({ villages: [...s.villages, villageInput.trim()] });
                  setVillageInput('');
                }
              }}
            />
            <Button size="lg" className="asha-touch" onClick={() => {
              if (!villageInput.trim()) return;
              save({ villages: [...s.villages, villageInput.trim()] });
              setVillageInput('');
            }}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* privacy */}
      <Card className="border-red-200">
        <CardHeader className="pb-2"><CardTitle className="text-base">{en ? 'Privacy' : 'गोपनीयता'}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {en ? 'No Aadhaar, phone numbers or exact addresses are stored. Data stays on this phone until sync.' : 'आधार, फोन नंबर या सटीक पता नहीं रखा जाता। डेटा सिंक तक इसी फोन में रहता है।'}
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="lg" className="asha-touch w-full text-base">
                <Trash2 className="mr-2 h-5 w-5" /> {en ? 'Delete all data' : 'सारा डेटा मिटाएं'}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{en ? 'Delete everything?' : 'सारा डेटा मिटाएं?'}</AlertDialogTitle>
                <AlertDialogDescription>
                  {en ? 'All visits, audio and settings on this phone will be erased. This cannot be undone.' : 'फोन की सारी विज़िट, ऑडियो और सेटिंग्स मिट जाएंगी। यह वापस नहीं आ सकता।'}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="asha-touch">{en ? 'Cancel' : 'रद्द'}</AlertDialogCancel>
                <AlertDialogAction className="asha-touch" onClick={() => void actions.deleteAll()}>
                  {en ? 'Delete all' : 'मिटाएं'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button
            variant="outline"
            size="lg"
            className="asha-touch w-full text-base"
            onClick={() => void actions.seedSupervisor()}
            disabled={!state.online}
          >
            <Database className="mr-2 h-5 w-5" /> {en ? 'Load demo data on server' : 'सर्वर पर डेमो डेटा लोड'}
          </Button>
        </CardContent>
      </Card>

      <footer className="text-center text-xs text-muted-foreground">
        प्रोटोटाइप: असली मरीज़ का डेटा न डालें।
      </footer>
    </div>
  );
}
