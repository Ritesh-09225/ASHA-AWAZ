'use client';

// ─── App context: settings, records, connectivity, sync loop, flow wiring ────

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { VoiceFlow, type FlowState } from '@/lib/voice-flow';
import { DEFAULT_SETTINGS, type AppSettings, type DemoStep, type VisitRecord } from '@/lib/types';
import { DEMO_SCENARIOS } from '@/lib/demo-scenarios';
import { clearAllData, getAllVisits, getMeta, getSetting, putAudio, putVisit, setMeta, setSetting } from '@/lib/idb';
import { syncNow } from '@/lib/sync';
import { warmVoices } from '@/lib/tts';
import type { AudioEngine } from '@/lib/audio-engine';
import type { ExtractResult, DetectedLang } from '@/lib/types';

export type AppView = 'home' | 'visits' | 'settings' | 'supervisor';

interface AppState {
  ready: boolean;
  settings: AppSettings;
  consent: boolean | null;
  records: VisitRecord[];
  online: boolean;
  syncing: boolean;
  pendingSync: number;
  view: AppView;
  flow: FlowState | null;
  flowAudio: AudioEngine | null;
  scenarioId: string | null;
}

interface AppActions {
  setView(v: AppView): void;
  startVisit(scenarioId?: string | null): void;
  abortFlow(): void;
  tapOption(id: string): void;
  stopNow(): void;
  resumeListening(): void;
  pauseListening(): void;
  saveSettings(patch: Partial<AppSettings>): void;
  setConsent(v: boolean): void;
  deleteAll(): Promise<void>;
  syncManual(): Promise<void>;
  setScenario(id: string | null): void;
  refreshRecords(): Promise<void>;
  editDraft(patch: Partial<VisitRecord>): void;
  seedSupervisor(): Promise<{ ok: boolean; inserted?: number }>;
}

const Ctx = createContext<{ state: AppState; actions: AppActions } | null>(null);

export function useApp(): { state: AppState; actions: AppActions } {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside provider');
  return v;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [consent, setConsentState] = useState<boolean | null>(null);
  const [records, setRecords] = useState<VisitRecord[]>([]);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [view, setView] = useState<AppView>('home');
  const [flowState, setFlowState] = useState<FlowState | null>(null);
  const [scenarioId, setScenarioIdState] = useState<string | null>(null);
  const [pendingSync, setPendingSync] = useState(0);

  const settingsRef = useRef(settings);
  const onlineRef = useRef(true);
  const syncingRef = useRef(false);
  const feedRef = useRef<{ steps: DemoStep[]; lastFieldConfidence?: Record<string, number> }>({ steps: [] });
  const flowRef = useRef<VoiceFlow | null>(null);
  const [flowAudio, setFlowAudio] = useState<AudioEngine | null>(null);

  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { onlineRef.current = online; }, [online]);

  const refreshRecords = useCallback(async () => {
    const all = await getAllVisits();
    setRecords(all);
    setPendingSync(all.filter((v) => v.sync_status !== 'synced').length);
  }, []);

  const runSync = useCallback(async (quiet = true) => {
    if (syncingRef.current) return;
    const pending = (await getAllVisits()).filter((v) => v.sync_status !== 'synced');
    if (!pending.length) return;
    syncingRef.current = true;
    if (!quiet) setSyncing(true);
    try {
      await syncNow(settingsRef.current);
      await refreshRecords();
    } finally {
      syncingRef.current = false;
      if (!quiet) setSyncing(false);
    }
  }, [refreshRecords]);

  // ── init ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const savedSettings = await getSetting<AppSettings>('app');
      if (savedSettings) setSettings({ ...DEFAULT_SETTINGS, ...savedSettings, thresholds: { ...DEFAULT_SETTINGS.thresholds, ...(savedSettings.thresholds ?? {}) } });
      const c = await getMeta<boolean>('consent');
      setConsentState(c ?? null);
      await refreshRecords();
      setOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
      setReady(true);
      warmVoices();
    })();
    const onOnline = () => { setOnline(true); void runSync(); };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const timer = setInterval(() => { if (navigator.onLine) void runSync(); }, 30000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      clearInterval(timer);
    };
  }, [refreshRecords, runSync]);

  // ── flow wiring ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!ready || flowRef.current) return;
    const flow = new VoiceFlow({
      getSettings: () => settingsRef.current,
      isOnline: () => onlineRef.current,
      mockFeed: () => feedRef.current,
      setMockScenario: (id) => {
        const sc = DEMO_SCENARIOS.find((s) => s.id === id);
        feedRef.current.steps = sc ? sc.steps.map((s) => ({ ...s })) : [];
        feedRef.current.lastFieldConfidence = undefined;
      },
      onSwitchToMock: () => {
        const next = { ...settingsRef.current, sttProvider: 'mock' as const };
        settingsRef.current = next;
        setSettings(next);
        void setSetting('app', next);
        setScenarioIdState((prev) => prev ?? 'sunita');
      },
      onSaved: () => {
        void refreshRecords();
        void runSync(); // push as soon as possible when online
      },
      saveVisitWithAudio: async (rec, blob) => {
        await putVisit(rec);
        if (blob) await putAudio(rec.visit_id, blob, blob.type || flow.audio.mime() || 'audio/webm');
      },
      extractApi: async (transcript, langHint, useLLM): Promise<(ExtractResult & { engine: 'rules' | 'llm'; language_detected?: DetectedLang }) | null> => {
        try {
          const res = await fetch('/api/extract', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ transcript, langHint, villages: settingsRef.current.villages, useLLM }),
            signal: AbortSignal.timeout(25000),
          });
          if (!res.ok) return null;
          return await res.json();
        } catch {
          return null;
        }
      },
    });
    const unsub = flow.subscribe((s) => setFlowState(s));
    flowRef.current = flow;
    setFlowAudio(flow.audio);
    setFlowState(flow.getState());
    return () => {
      unsub();
      flow.stopWakeWord();
      flow.abort();
      flowRef.current = null;
    };
  }, [ready, refreshRecords, runSync]);

  // wake word only while idle on home
  useEffect(() => {
    const flow = flowRef.current;
    if (!flow) return;
    if (view === 'home' && flow.getState().phase === 'idle' && settings.wakeWord && settings.sttProvider === 'browser') {
      flow.startWakeWord();
    } else {
      flow.stopWakeWord();
    }
    return () => flow.stopWakeWord();
  }, [view, settings.wakeWord, settings.sttProvider, flowState?.phase]);

  const actions = useMemo<AppActions>(() => ({
    setView: (v) => setView(v),
    startVisit: (scenarioId2) => {
      const flow = flowRef.current;
      if (!flow) return;
      if (scenarioId2 !== undefined) setScenarioIdState(scenarioId2);
      void flow.startVisit(scenarioId2 ?? scenarioId, true);
      setView('home');
    },
    abortFlow: () => flowRef.current?.abort(),
    tapOption: (id) => void flowRef.current?.tapOption(id),
    stopNow: () => flowRef.current?.stopNow(),
    resumeListening: () => flowRef.current?.resumeListening(),
    pauseListening: () => flowRef.current?.pauseListening(),
    saveSettings: (patch) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        void setSetting('app', next);
        return next;
      });
    },
    setConsent: (v) => {
      setConsentState(v);
      void setMeta('consent', v);
    },
    deleteAll: async () => {
      flowRef.current?.abort();
      await clearAllData();
      setSettings(DEFAULT_SETTINGS);
      setConsentState(null);
      await refreshRecords();
    },
    syncManual: async () => {
      await runSync(false);
    },
    setScenario: (id) => {
      setScenarioIdState(id);
      const sc = DEMO_SCENARIOS.find((s) => s.id === id);
      feedRef.current.steps = sc ? sc.steps.map((s) => ({ ...s })) : [];
      feedRef.current.lastFieldConfidence = undefined;
    },
    refreshRecords,
    editDraft: (patch) => void flowRef.current?.applyManualPatch(patch),
    seedSupervisor: async () => {
      try {
        const res = await fetch('/api/seed', { method: 'POST' });
        return await res.json();
      } catch {
        return { ok: false };
      }
    },
  }), [refreshRecords, runSync, scenarioId]);

  // when the edit sheet is requested, show it (RecordView listens to flow.editRequest)
  const state: AppState = { ready, settings, consent, records, online, syncing, pendingSync, view, flow: flowState, flowAudio, scenarioId };
  return <Ctx.Provider value={{ state, actions }}>{children}</Ctx.Provider>;
}
