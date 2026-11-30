'use client';

// Standalone supervisor route (/supervisor) for the ANM's desktop/laptop.
// Reads only from the synced server database — never from the phone.

import Link from 'next/link';
import { SupervisorView } from '@/components/asha/supervisor-view';
import { Mic } from 'lucide-react';

export default function SupervisorPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Mic className="h-5 w-5" />
          </span>
          <div>
            <p className="text-lg font-bold leading-tight">आशा आवाज़ — सुपरवाइज़र</p>
            <p className="text-xs text-muted-foreground">ASHA Awaaz · flagged cases first · synced from workers&apos; phones</p>
          </div>
          <Link href="/" className="ml-auto text-sm font-semibold text-primary underline">
            वर्कर ऐप →
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <SupervisorView standalone />
      </main>
      <footer className="mt-auto border-t bg-muted/40 py-2.5 text-center text-xs text-muted-foreground">
        प्रोटोटाइप: असली मरीज़ का डेटा न डालें · Prototype: not for real patient data
      </footer>
    </div>
  );
}
