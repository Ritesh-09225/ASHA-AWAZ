'use client';

// ASHA Awaaz — voice-first visit recorder (PWA). All main views live under /;
// the /supervisor route renders the same dashboard standalone.

import { AppProvider, useApp } from '@/lib/app-context';
import { TopBar } from '@/components/asha/top-bar';
import { HomeView } from '@/components/asha/home-view';
import { RecordView } from '@/components/asha/record-view';
import { VisitsView } from '@/components/asha/visits-view';
import { SettingsView } from '@/components/asha/settings-view';
import { SupervisorView } from '@/components/asha/supervisor-view';
import { ConsentDialog } from '@/components/asha/consent-dialog';
import { Mic } from 'lucide-react';

function AshaApp() {
  const { state } = useApp();

  if (!state.ready) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background">
        <Mic className="h-10 w-10 animate-pulse text-primary" />
        <p className="text-muted-foreground">आशा आवाज़ खुल रहा है…</p>
      </div>
    );
  }

  const flowActive = !!state.flow && state.flow.phase !== 'idle';
  const view = flowActive ? 'record' : state.view;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TopBar />
      <ConsentDialog />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5">
        {view === 'record' && <RecordView />}
        {view === 'home' && <HomeView />}
        {view === 'visits' && <VisitsView />}
        {view === 'settings' && <SettingsView />}
        {view === 'supervisor' && <SupervisorView />}
      </main>
      <footer className="mt-auto border-t bg-muted/40 py-2.5 text-center text-xs text-muted-foreground">
        प्रोटोटाइप: असली मरीज़ का डेटा न डालें · Prototype: not for real patient data
      </footer>
    </div>
  );
}

export default function Home() {
  return (
    <AppProvider>
      <AshaApp />
    </AppProvider>
  );
}
