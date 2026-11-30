'use client';

// Demo panel: canned acceptance-test scenarios for the MOCK STT provider.
// Lets the whole voice flow run with no microphone and no API key.

import { Play, FlaskConical } from 'lucide-react';
import { useApp } from '@/lib/app-context';
import { DEMO_SCENARIOS } from '@/lib/demo-scenarios';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function DemoPanel({ compact = false }: { compact?: boolean }) {
  const { state, actions } = useApp();
  const en = state.settings.uiLang === 'en';

  return (
    <Card className="border-dashed">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <FlaskConical className="h-4 w-4 text-muted-foreground" />
          {en ? 'Demo: acceptance tests (mock STT)' : 'डेमो: एक्सेप्टेंस टेस्ट (मॉक)'}
          {state.scenarioId && (
            <Badge variant="secondary" className="ml-1">{state.scenarioId}</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {DEMO_SCENARIOS.map((s) => (
          <button
            key={s.id}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors asha-touch',
              state.scenarioId === s.id ? 'border-primary bg-accent' : 'hover:bg-muted/60',
            )}
            onClick={() => actions.startVisit(s.id)}
          >
            <Play className="h-5 w-5 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{s.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{s.hint}</span>
            </span>
          </button>
        ))}
        {compact && null}
      </CardContent>
    </Card>
  );
}
