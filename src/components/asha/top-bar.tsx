'use client';

import { Mic, List, Settings as SettingsIcon, Users, Wifi, WifiOff, CloudUpload } from 'lucide-react';
import { useApp } from '@/lib/app-context';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function TopBar() {
  const { state, actions } = useApp();
  const pack = state.settings.uiLang === 'en' ? 'en' : 'hi';
  const T = pack === 'en'
    ? { visits: 'Visits', supervisor: 'Supervisor', settings: 'Settings', app: 'ASHA Awaaz', worker: 'Worker' }
    : { visits: 'विज़िट सूची', supervisor: 'सुपरवाइज़र', settings: 'सेटिंग्स', app: 'आशा आवाज़', worker: 'कार्यकर्ता' };

  const navBtn = (v: typeof state.view, label: string, icon: React.ReactNode) => (
    <Button
      variant={state.view === v ? 'default' : 'ghost'}
      size="lg"
      className="asha-touch flex-col gap-0.5 px-3 text-xs"
      onClick={() => actions.setView(v)}
      aria-label={label}
    >
      {icon}
      <span>{label}</span>
    </Button>
  );

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2">
        <button className="flex items-center gap-2" onClick={() => actions.setView('home')} aria-label={T.app}>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Mic className="h-5 w-5" />
          </span>
          <span className="text-lg font-bold tracking-tight">{T.app}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
              state.online ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800',
            )}
          >
            {state.online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {state.online ? (pack === 'en' ? 'Online' : 'नेटवर्क') : (pack === 'en' ? 'Offline' : 'ऑफलाइन')}
          </span>
          {state.pendingSync > 0 && (
            <span className="flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground" title={pack === 'en' ? 'saved on phone, will upload later' : 'फोन पर सेव, बाद में अपलोड'}>
              <CloudUpload className="h-3.5 w-3.5" />
              {state.pendingSync}
            </span>
          )}
        </div>
      </div>

      <nav className="mx-auto flex max-w-3xl items-center gap-1 px-2 pb-1.5" aria-label="main">
        {navBtn('visits', T.visits, <List className="h-5 w-5" />)}
        {navBtn('supervisor', T.supervisor, <Users className="h-5 w-5" />)}
        {navBtn('settings', T.settings, <SettingsIcon className="h-5 w-5" />)}
        <span className="ml-auto pr-1 text-xs text-muted-foreground">{state.settings.workerId}</span>
      </nav>
    </header>
  );
}
