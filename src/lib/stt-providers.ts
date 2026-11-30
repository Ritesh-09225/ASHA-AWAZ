// ─── STT providers behind one interface: transcribe(audio, langHint) ─────────
//   browser — Web Speech API (hi-IN with en-IN fallback), streaming + interim
//   mock    — canned transcripts, word-by-word streaming (works with no mic/key)
//   server  — records locally, POSTs audio to /api/stt (env-configurable swap)
// Adding a new provider = implementing SttProvider + registering it here.

import type { DemoStep, DetectedLang, SttProvider, SttResult } from '@/lib/types';
import { MOCK_DEFAULT_CONFIRM } from '@/lib/demo-scenarios';
import { detectLang } from '@/lib/languages';

// ── browser: Web Speech API ──────────────────────────────────────────────────

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((ev: { resultIndex: number; results: { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string; confidence: number } } } }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function browserSttSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export function createBrowserProvider(langHint: string): SttProvider & { supported: boolean } {
  const Ctor = getRecognitionCtor();
  const supported = !!Ctor;
  let rec: SpeechRecognitionLike | null = null;
  let active = false;
  let wantActive = false;
  let endNotified = false;
  let networkFailures = 0;
  let gotAnyResult = false;
  let langUsed = langHint;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  let stopTimer: ReturnType<typeof setTimeout> | null = null;

  function notifyEnd() {
    if (endNotified) return;
    endNotified = true;
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    opts.onEnd();
  }

  function build(c: SpeechRecognitionCtor, lang: string) {
    const r = new c();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (ev) => {
      if (!active && !wantActive) return;
      gotAnyResult = true;
      networkFailures = 0;
      let interim = '';
      let finalText = '';
      let conf = 0;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) { finalText += res[0].transcript + ' '; conf = Math.max(conf, res[0].confidence || 0.75); }
        else interim += res[0].transcript;
      }
      if (interim) opts.onResult({ transcript: interim, confidence: 0, lang: detectLang(interim), final: false });
      if (finalText.trim()) opts.onResult({ transcript: finalText.trim(), confidence: conf || 0.75, lang: detectLang(finalText), final: true });
    };
    r.onerror = (ev) => {
      if (ev.error === 'aborted' && !wantActive) return;
      if (ev.error === 'language-not-supported' && langUsed !== 'en-IN') {
        langUsed = 'en-IN';
        r.lang = 'en-IN';
        return;
      }
      const code = ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'mic_denied'
        : ev.error === 'no-speech' ? 'no_speech'
        : ev.error === 'audio-capture' ? 'mic_unavailable'
        : ev.error === 'network' ? 'network' : 'error';
      if (code === 'no_speech') return; // restart handled on end
      if (code === 'mic_denied' || code === 'mic_unavailable') {
        wantActive = false;
        opts.onError({ code, message: ev.error });
        notifyEnd();
        return;
      }
      if (code === 'network') {
        networkFailures++;
        if (networkFailures >= 2 || !gotAnyResult) {
          wantActive = false;
          opts.onError({ code: 'network', message: ev.error });
          notifyEnd();
          return;
        }
      }
      opts.onError({ code, message: ev.error });
    };
    r.onend = () => {
      active = false;
      // Chrome ends the session after pauses — keep it alive while she speaks
      if (wantActive) {
        restartTimer = setTimeout(() => {
          if (!wantActive) return;
          try {
            rec = build(Ctor!, langUsed);
            rec.start();
            active = true;
          } catch {
            wantActive = false;
            notifyEnd();
          }
        }, 250);
      } else notifyEnd();
    };
    return r;
  }

  const opts = {
    onResult: (_r: SttResult) => undefined as void,
    onError: (_e: { code: string; message?: string }) => undefined as void,
    onEnd: () => undefined as void,
  };

  return {
    name: 'browser',
    supported,
    start(o) {
      if (!Ctor) { o.onError({ code: 'unsupported', message: 'Web Speech API unavailable' }); o.onEnd(); return; }
      opts.onResult = o.onResult; opts.onError = o.onError; opts.onEnd = o.onEnd;
      wantActive = true;
      endNotified = false;
      networkFailures = 0;
      gotAnyResult = false;
      if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
      // try hi-IN first; fall back to en-IN if the engine rejects the locale
      langUsed = langHint;
      rec = build(Ctor, langUsed);
      try {
        rec.start();
        active = true;
      } catch {
        try { langUsed = 'en-IN'; rec = build(Ctor, langUsed); rec.start(); active = true; } catch (e) {
          opts.onError({ code: 'error', message: e instanceof Error ? e.message : 'start failed' });
          wantActive = false;
          notifyEnd();
        }
      }
    },
    stop() {
      wantActive = false;
      if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
      if (!active || !rec) {
        notifyEnd();
        return;
      }
      try { rec.stop(); } catch { notifyEnd(); return; }
      // safety fallback if browser does not fire onend promptly after flushing finals
      stopTimer = setTimeout(notifyEnd, 700);
    },
    abort() {
      wantActive = false;
      endNotified = true;
      if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
      if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
      try { rec?.abort(); } catch { /* ignore */ }
      active = false;
    },
  };
}

// ── mock: canned demo transcripts ────────────────────────────────────────────

export interface MockFeed {
  /** ordered steps consumed by start(); undefined → default confirm */
  steps: DemoStep[];
  /** field-confidence override of the step being played (read by the flow) */
  lastFieldConfidence?: Record<string, number>;
  /** live waveform simulation level (0..1) reported via onLevel */
  onLevel?: (level: number) => void;
}

export function createMockProvider(feed: () => MockFeed): SttProvider {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let cancelled = false;
  const opts = {
    onResult: (_r: SttResult) => undefined as void,
    onError: (_e: { code: string; message?: string }) => undefined as void,
    onEnd: () => undefined as void,
  };

  function streamStep(step: { transcript: string; confidence: number; lang: DetectedLang }) {
    const words = step.transcript.split(/\s+/);
    let i = 0;
    const tick = () => {
      if (cancelled) return;
      i++;
      const partial = words.slice(0, i).join(' ');
      if (i < words.length) {
        opts.onResult({ transcript: partial, confidence: 0, lang: step.lang, final: false });
        feed().onLevel?.(0.25 + Math.random() * 0.45);
        timer = setTimeout(tick, 170);
      } else {
        opts.onResult({ transcript: step.transcript, confidence: step.confidence, lang: detectLang(step.transcript), final: true });
        feed().onLevel?.(0.05);
        timer = setTimeout(() => { if (!cancelled) { cancelled = true; opts.onEnd(); } }, 400);
      }
    };
    tick();
  }

  return {
    name: 'mock',
    start(o) {
      opts.onResult = o.onResult; opts.onError = o.onError; opts.onEnd = o.onEnd;
      cancelled = false;
      const f = feed();
      const step = f.steps.shift();
      f.lastFieldConfidence = step?.fieldConfidence;
      // simulate a beat of silence before she starts
      timer = setTimeout(() => {
        if (cancelled) return;
        if (step) streamStep(step);
        else streamStep({ ...MOCK_DEFAULT_CONFIRM, lang: 'hinglish' });
      }, 600);
    },
    stop() {
      cancelled = true;
      if (timer) clearTimeout(timer);
      opts.onEnd();
    },
    abort() {
      cancelled = true;
      if (timer) clearTimeout(timer);
    },
  };
}

// ── server: record now, transcribe via /api/stt (env-configurable) ───────────

export function createServerProvider(
  getBlob: () => Promise<Blob | null> | Blob | null,
  langHint: () => string,
): SttProvider {
  const opts = {
    onResult: (_r: SttResult) => undefined as void,
    onError: (_e: { code: string; message?: string }) => undefined as void,
    onEnd: () => undefined as void,
  };
  let running = false;
  let aborted = false;
  let fetchCtrl: AbortController | null = null;

  async function transcribe() {
    const blob = await getBlob();
    if (aborted) return;
    const lang = langHint();
    if (!blob) {
      opts.onError({ code: 'no_audio', message: 'no recording available' });
      opts.onEnd();
      return;
    }
    const form = new FormData();
    form.append('audio', blob, 'speech.webm');
    form.append('lang', lang);
    fetchCtrl = new AbortController();
    fetch('/api/stt', { method: 'POST', body: form, signal: fetchCtrl.signal })
      .then(async (res) => {
        if (aborted) return;
        if (!res.ok) {
          opts.onError({ code: res.status === 501 ? 'not_configured' : 'server_error', message: `HTTP ${res.status}` });
          opts.onEnd();
          return;
        }
        const data = (await res.json()) as { transcript?: string; confidence?: number };
        if (aborted) return;
        if (!data.transcript) opts.onError({ code: 'no_speech', message: 'empty transcript' });
        else opts.onResult({ transcript: data.transcript, confidence: data.confidence ?? 0.8, lang: detectLang(data.transcript), final: true });
        opts.onEnd();
      })
      .catch((e) => {
        if (aborted) return;
        opts.onError({ code: 'network', message: e instanceof Error ? e.message : 'fetch failed' });
        opts.onEnd();
      });
  }

  return {
    name: 'server',
    start(o) {
      opts.onResult = o.onResult; opts.onError = o.onError; opts.onEnd = o.onEnd;
      running = true;
      aborted = false;
      // audio is captured by the AudioEngine while running; transcription
      // happens on stop() when the blob is complete.
    },
    stop() {
      if (!running) { opts.onEnd(); return; }
      running = false;
      void transcribe();
    },
    abort() {
      running = false;
      aborted = true;
      fetchCtrl?.abort();
      fetchCtrl = null;
    },
  };
}

// ── factory ──────────────────────────────────────────────────────────────────

export interface ProviderBundle {
  provider: SttProvider;
  actual: 'browser' | 'mock' | 'server';
  fallbackNote: string | null; // set when browser was unavailable → mock used
}

export function createSttProvider(requested: 'browser' | 'mock' | 'server', langHint: string, opts: {
  mockFeed: () => MockFeed;
  serverBlob: () => Promise<Blob | null> | Blob | null;
}): ProviderBundle {
  if (requested === 'browser') {
    const p = createBrowserProvider(langHint);
    if (p.supported) return { provider: p, actual: 'browser', fallbackNote: null };
    return { provider: createMockProvider(opts.mockFeed), actual: 'mock', fallbackNote: 'browser' };
  }
  if (requested === 'server') {
    return { provider: createServerProvider(opts.serverBlob, () => langHint), actual: 'server', fallbackNote: null };
  }
  return { provider: createMockProvider(opts.mockFeed), actual: 'mock', fallbackNote: null };
}
