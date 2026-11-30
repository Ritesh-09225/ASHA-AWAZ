// ─── Voice output: speechSynthesis (hi-IN preferred) + UI sounds ─────────────
// If TTS is unavailable (cheap Android without a Hindi voice), callers must
// show the same text in large on-screen text — every spoken line is also text.

export type ChimeKind = 'start' | 'save' | 'error';

let audioCtx: AudioContext | null = null;

function ctx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

/** short non-speech sound: chime before listening, soft tone on save */
export function playChime(kind: ChimeKind): void {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  const tones: Array<[number, number]> =
    kind === 'start' ? [[523.25, 0], [659.25, 0.12], [783.99, 0.24]]
    : kind === 'save' ? [[440, 0], [554.37, 0.14]]
    : [[311.13, 0], [233.08, 0.16]];
  for (const [freq, at] of tones) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + at);
    gain.gain.exponentialRampToValueAtTime(0.22, now + at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.35);
    osc.connect(gain).connect(c.destination);
    osc.start(now + at);
    osc.stop(now + at + 0.4);
  }
}

function pickVoice(lang: string): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices();
  if (!voices.length) return null;
  const base = lang.split('-')[0];
  const exact = voices.find((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
  if (exact) return exact;
  const sameLang = voices.find((v) => v.lang.replace('_', '-').toLowerCase().startsWith(base));
  if (sameLang) return sameLang;
  // hi-IN text will often be read acceptably by an Indian English voice
  return voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ?? null;
}

export function ttsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export interface SpeakOpts {
  lang: string; // BCP-47, e.g. hi-IN
  rate?: number;
  onEnd?: () => void;
}

/** Speak text; always resolves (even if Chromium speechSynthesis stalls). */
export function speak(text: string, opts: SpeakOpts): Promise<boolean> {
  return new Promise((resolve) => {
    if (!ttsSupported() || !text.trim()) { resolve(false); opts.onEnd?.(); return; }
    let settled = false;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (safetyTimer) clearTimeout(safetyTimer);
      resolve(ok);
      opts.onEnd?.();
    };

    try {
      const wasBusy = speechSynthesis.speaking || speechSynthesis.pending;
      if (wasBusy) speechSynthesis.cancel();
      if (speechSynthesis.paused) speechSynthesis.resume();

      const startSpeak = () => {
        if (settled) return;
        const u = new SpeechSynthesisUtterance(text);
        u.lang = opts.lang;
        u.rate = opts.rate ?? 0.95;
        u.pitch = 1;
        const voice = pickVoice(opts.lang);
        if (voice) u.voice = voice;
        u.onend = () => finish(true);
        u.onerror = () => finish(false);
        // Guard against Chromium bug where onend/onerror never fires
        const maxWait = Math.min(18_000, Math.max(3_500, text.length * 160));
        safetyTimer = setTimeout(() => {
          try { speechSynthesis.cancel(); } catch { /* ignore */ }
          finish(false);
        }, maxWait);
        speechSynthesis.speak(u);
      };

      // Small delay after cancel() avoids Chrome dropping the next utterance's onend
      if (wasBusy) setTimeout(startSpeak, 40);
      else startSpeak();
    } catch {
      finish(false);
    }
  });
}

export function stopSpeaking(): void {
  if (ttsSupported()) { try { speechSynthesis.cancel(); } catch { /* ignore */ } }
}

/** warm up voice list (Chrome loads voices async) */
export function warmVoices(): void {
  if (!ttsSupported()) return;
  speechSynthesis.getVoices();
  if (typeof speechSynthesis.onvoiceschanged === 'function') speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
}
