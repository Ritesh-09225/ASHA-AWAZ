// ─── Voice flow state machine (framework-agnostic, testable) ─────────────────
// idle → opening → listening → thinking → confirming → (correcting | clarifying)
//   → saving → saved → idle
// All spoken lines come from the language pack; every line is also shown as
// large on-screen text. The app never diagnoses and never says a patient is
// "fine" — absence of danger flags is simply silence.

import { computeFlags } from '@/lib/flags';
import { ruleExtract } from '@/lib/extract/rules';
import { getPromptPack, readBackBody } from '@/lib/languages';
import { parseConfirmation, type CorrectionResult } from '@/lib/corrections';
import { normalizeText } from '@/lib/normalize';
import { playChime, speak, stopSpeaking } from '@/lib/tts';
import { createAudioEngine, type AudioEngine } from '@/lib/audio-engine';
import { createSttProvider, type ProviderBundle } from '@/lib/stt-providers';
import type { AppSettings, DangerFlags, DemoStep, DetectedLang, ExtractResult, FlowPhase, SttResult, VisitRecord } from '@/lib/types';

export type ListenFor = 'visit' | 'confirm' | 'which' | 'clarify' | 'next';
export type ActiveState = 'speaking' | 'listening' | 'thinking' | null;
export type TapOption = { id: string; label: string; icon?: string; kind: 'primary' | 'secondary' | 'danger' };

export interface FlowState {
  phase: FlowPhase;
  active: ActiveState;
  listenFor: ListenFor | null;
  utterance: string | null;       // what the app is speaking / last spoke (also on screen)
  transcript: string;             // final transcript of the current turn
  interim: string;                // live partial transcript
  draft: VisitRecord;             // record being built
  unsure: string[];               // fields below 0.7 confidence
  flags: DangerFlags;
  question: string | null;        // current clarifying question
  questionsAsked: number;
  confirmAttempts: number;        // not-understood count in the current listen loop
  noise: 'ok' | 'quiet' | 'loud';
  paused: boolean;
  tapOptions: TapOption[] | null;
  savedId: string | null;
  lang: DetectedLang;
  engine: 'rules' | 'llm';
  scenarioId: string | null;
  overallConfidence: number;
  fallbackNote: string | null;    // e.g. browser STT unavailable → mock
  editRequest: number;            // increments when UI should open the edit sheet
  error: string | null;
}

function emptyDraft(settings: AppSettings): VisitRecord {
  return {
    visit_id: '',
    timestamp: '',
    worker_id: settings.workerId,
    patient_name: null,
    age_years: null,
    category: '',
    pregnancy_months: null,
    bp_systolic: null,
    bp_diastolic: null,
    weight_kg: null,
    immunization_given: [],
    symptoms: [],
    danger_signs: [],
    action_taken: null,
    referral_to: '',
    follow_up_date: null,
    village_or_hamlet: null,
    raw_transcript: '',
    language_detected: 'hi',
    field_confidence: {},
    needs_review: false,
    audio_blob_ref: null,
    flagged: false,
    flag_reasons: [],
    sync_status: 'local',
  };
}

// join sentences without doubled periods (Hindi danda already ends lines)
function joinSentence(parts: string[]): string {
  const clean = parts.map((p) => p.trim()).filter(Boolean);
  return clean.reduce((acc: string, p: string) => {
    if (!acc) return p;
    return /[\u0964\u0965.!?।]$/.test(acc) ? `${acc} ${p}` : `${acc}. ${p}`;
  }, '');
}

const NUMERIC_FIELDS = ['bp_systolic', 'bp_diastolic', 'weight_kg', 'age_years', 'pregnancy_months'];
const MAX_LISTEN_MS = 60_000;
const SILENCE_MS = 2_000;

export interface FlowDeps {
  getSettings(): AppSettings;
  isOnline(): boolean;
  mockFeed(): { steps: DemoStep[]; lastFieldConfidence?: Record<string, number> };
  setMockScenario(id: string | null): void;
  onSwitchToMock?: () => void;
  onSaved(): void; // refresh visit list
  saveVisitWithAudio(rec: VisitRecord, audioBlob: Blob | null): Promise<void>;
  extractApi(transcript: string, langHint: string, useLLM: boolean): Promise<(ExtractResult & { engine: 'rules' | 'llm'; language_detected?: DetectedLang }) | null>;
}

export class VoiceFlow {
  readonly audio: AudioEngine = createAudioEngine();
  private deps: FlowDeps;
  private bundle: ProviderBundle | null = null;
  private monitorTimer: ReturnType<typeof setInterval> | null = null;
  private maxListenTimer: ReturnType<typeof setTimeout> | null = null;
  private flowSeq = 0;
  private lastResultAt = 0;
  private hasSpoken = false;
  private suppressResults = false;
  private lowSince = 0;
  private loudSince = 0;
  private noiseWarned = false;
  private stoppedForSilence = false;
  private mainBlob: Blob | null = null;
  private audioStopPromise: Promise<Blob | null> | null = null;
  private state: FlowState;
  private listeners = new Set<(s: FlowState) => void>();
  private wakeProvider: ProviderBundle | null = null;
  private wakeRearmTimer: ReturnType<typeof setInterval> | null = null;

  constructor(deps: FlowDeps) {
    this.deps = deps;
    this.state = {
      phase: 'idle', active: null, listenFor: null, utterance: null,
      transcript: '', interim: '', draft: emptyDraft(deps.getSettings()),
      unsure: [], flags: { flagged: false, reasons: [] }, question: null,
      questionsAsked: 0, confirmAttempts: 0, noise: 'ok', paused: false,
      tapOptions: null, savedId: null, lang: 'hi', engine: 'rules',
      scenarioId: null, overallConfidence: 0, fallbackNote: null, editRequest: 0, error: null,
    };
  }

  // ── react binding ──────────────────────────────────────────────────────────
  subscribe(fn: (s: FlowState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  getState(): FlowState { return this.state; }
  private set(patch: Partial<FlowState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn(this.state);
  }

  private get settings(): AppSettings { return this.deps.getSettings(); }
  private langHint(): string { return this.settings.sttLang; }

  // ── lifecycle ──────────────────────────────────────────────────────────────
  async startVisit(scenarioId?: string | null, force = false): Promise<void> {
    const active = this.state.phase !== 'idle' && this.state.phase !== 'saved' && this.state.phase !== 'error';
    if (active && !force) return;
    const seq = ++this.flowSeq;
    this.stopWakeWord();
    this.teardown();
    const s = this.settings;
    this.set({
      draft: emptyDraft(s), unsure: [], flags: { flagged: false, reasons: [] },
      question: null, questionsAsked: 0, confirmAttempts: 0, noise: 'ok', paused: false,
      tapOptions: null, savedId: null, transcript: '', interim: '', utterance: null,
      overallConfidence: 0, error: null, lang: 'hi', engine: 'rules',
      scenarioId: scenarioId ?? this.state.scenarioId, fallbackNote: null,
    });
    this.deps.setMockScenario(this.state.scenarioId);
    this.bundle = createSttProvider(s.sttProvider, this.langHint(), {
      mockFeed: () => this.deps.mockFeed(),
      serverBlob: () => this.audio.stop(),
    });
    if (this.bundle.fallbackNote) {
      this.set({ fallbackNote: this.bundle.fallbackNote });
    }
    const pack = getPromptPack(s.uiLang);
    this.set({ phase: 'opening', active: 'speaking', utterance: pack.askVisit });
    playChime('start');
    await speak(pack.askVisit, { lang: pack.ttsLang });
    if (seq !== this.flowSeq) return;
    await this.listen('visit');
  }

  abort(): void {
    this.flowSeq++;
    this.teardown();
    stopSpeaking();
    this.set({ phase: 'idle', active: null, tapOptions: null, utterance: null, paused: false, error: null });
  }

  private teardown(): void {
    if (this.monitorTimer) clearInterval(this.monitorTimer);
    if (this.maxListenTimer) clearTimeout(this.maxListenTimer);
    this.monitorTimer = null; this.maxListenTimer = null;
    try { this.bundle?.provider.abort(); } catch { /* ignore */ }
    void this.audio.stop();
    this.audio.release();
    this.mainBlob = null;
    this.audioStopPromise = null;
  }

  // ── listening ──────────────────────────────────────────────────────────────
  private async listen(forWhat: ListenFor): Promise<void> {
    const s = this.settings;
    stopSpeaking();
    this.set({ active: 'listening', listenFor: forWhat, phase: forWhat === 'visit' ? 'listening' : this.state.phase, paused: false, interim: '', transcript: '', noise: 'ok' });
    this.lastResultAt = Date.now();
    this.hasSpoken = false; this.suppressResults = false;
    this.lowSince = 0; this.loudSince = 0; this.noiseWarned = false; this.stoppedForSilence = false;

    const useMic = this.bundle?.actual === 'browser' || this.bundle?.actual === 'server';
    if (useMic && !this.audio.active) {
      const mic = await this.audio.start();
      if (!mic.ok && (mic.error === 'denied' || this.bundle?.actual === 'server')) {
        this.onSttError({ code: mic.error === 'denied' ? 'mic_denied' : 'mic_unavailable' });
        return;
      }
    }
    if (this.bundle) {
      this.bundle.provider.start({
        langHint: this.langHint(),
        onResult: (r) => this.onSttResult(r),
        onError: (e) => this.onSttError(e),
        onEnd: () => { void this.onSttEnd(); },
      });
    }

    // level / silence / 60 s cap monitor
    if (this.monitorTimer) clearInterval(this.monitorTimer);
    this.monitorTimer = setInterval(() => {
      const level = useMic ? this.audio.level() : 0.3;
      if (level < s.minSpeakLevel) this.lowSince += 0.5;
      else {
        this.lowSince = 0;
        if (useMic && this.bundle?.actual === 'server' && level >= s.minSpeakLevel * 1.5) {
          this.hasSpoken = true;
          this.lastResultAt = Date.now();
        }
      }
      if (level > s.loudLevel) this.loudSince += 0.5; else this.loudSince = 0;
      if (this.lowSince >= 3 && !this.noiseWarned) {
        this.noiseWarned = true;
        this.set({ noise: 'quiet' });
        this.suppressResults = true;
        void speak(getPromptPack('hi').tooQuiet, { lang: getPromptPack('hi').ttsLang }).finally(() => {
          setTimeout(() => { this.suppressResults = false; }, 350);
        });
      } else if (this.loudSince >= 1.5 && !this.noiseWarned) {
        this.noiseWarned = true;
        this.set({ noise: 'loud' });
        this.suppressResults = true;
        void speak(getPromptPack('hi').tooNoisy, { lang: getPromptPack('hi').ttsLang }).finally(() => {
          setTimeout(() => { this.suppressResults = false; }, 350);
        });
      }
      // 2-second pause ends the turn once speech started; allow up to 10s initial silence
      const silenceLimit = this.hasSpoken ? SILENCE_MS : 10_000;
      if (useMic && !this.stoppedForSilence && Date.now() - this.lastResultAt >= silenceLimit) {
        this.stoppedForSilence = true;
        try { this.bundle?.provider.stop(); } catch { /* ignore */ }
      }
    }, 500);

    if (this.maxListenTimer) clearTimeout(this.maxListenTimer);
    this.maxListenTimer = setTimeout(() => {
      try { this.bundle?.provider.stop(); } catch { /* ignore */ }
    }, MAX_LISTEN_MS);
  }

  private onSttResult(r: SttResult): void {
    if (this.state.active !== 'listening' || this.state.paused || this.suppressResults) return;
    this.hasSpoken = true;
    this.lastResultAt = Date.now();
    // "रुकिए" pauses listening mid-sentence
    const nt = normalizeText(r.transcript);
    if (nt.tokens.includes('STOP')) {
      this.pauseListening();
      return;
    }
    if (r.final) {
      const merged = (this.state.transcript ? this.state.transcript + ' ' : '') + r.transcript;
      this.set({ transcript: merged, interim: '', overallConfidence: r.confidence || this.state.overallConfidence, lang: r.lang });
    } else {
      this.set({ interim: r.transcript, lang: r.lang });
    }
  }

  private onSttError(e: { code: string; message?: string }): void {
    const en = this.settings.uiLang === 'en';
    if (e.code === 'mic_denied' || e.code === 'mic_unavailable' || e.code === 'unsupported' || e.code === 'network') {
      if (this.monitorTimer) clearInterval(this.monitorTimer);
      if (this.maxListenTimer) clearTimeout(this.maxListenTimer);
      this.monitorTimer = null; this.maxListenTimer = null;
      void this.audio.stop();
      const msg = e.code === 'mic_denied'
        ? (en ? 'Microphone permission denied. Allow mic access in your browser, or run in Demo (Mock) mode.' : 'माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र में माइक अनुमति दें, या डेमो (मॉक) मोड चलाएं।')
        : e.code === 'network'
        ? (en ? 'Browser speech recognition could not reach the speech service. Try again or run in Demo (Mock) mode.' : 'ब्राउज़र स्पीच सेवा से संपर्क नहीं हो पाया। फिर कोशिश करें या डेमो (मॉक) मोड चलाएं।')
        : (en ? 'Microphone or browser speech recognition is unavailable. Run in Demo (Mock) mode instead.' : 'माइक्रोफ़ोन या ब्राउज़र स्पीच उपलब्ध नहीं है। डेमो (मॉक) मोड चलाएं।');
      this.set({
        error: msg,
        phase: 'error',
        active: null,
        fallbackNote: e.code === 'network' ? 'network' : this.state.fallbackNote,
        tapOptions: [
          { id: 'use_mock', label: en ? 'Run Demo (Mock) mode' : 'डेमो (मॉक) मोड चलाएं', kind: 'primary' },
          { id: 'retry', label: en ? 'Try again' : 'फिर कोशिश करें', kind: 'secondary' },
        ],
      });
    }
  }

  private async onSttEnd(): Promise<void> {
    if (this.state.paused) return;                       // paused by रुकिए — wait for resume
    if (this.state.active !== 'listening') return;       // already processing (or error handled)
    const seq = this.flowSeq;
    const forWhat = this.state.listenFor;
    if (!forWhat) return;
    await this.stopMonitor();
    if (seq !== this.flowSeq) return;
    switch (forWhat) {
      case 'visit': await this.processCapture(); return;
      case 'confirm': await this.processConfirm(); return;
      case 'which': await this.processWhich(); return;
      case 'clarify': await this.processClarify(); return;
      case 'next': await this.processNext(); return;
    }
  }

  private async stopMonitor(): Promise<void> {
    if (this.monitorTimer) clearInterval(this.monitorTimer);
    if (this.maxListenTimer) clearTimeout(this.maxListenTimer);
    this.monitorTimer = null; this.maxListenTimer = null;
    this.audioStopPromise = this.audio.stop();
    const blob = await this.audioStopPromise;
    // keep the main (longest) recording of this visit for offline replay
    if (blob && (!this.mainBlob || blob.size > this.mainBlob.size)) this.mainBlob = blob;
  }

  pauseListening(): void {
    if (this.state.active !== 'listening' || this.state.paused) return;
    try { this.bundle?.provider.abort(); } catch { /* ignore */ }
    void this.stopMonitor();
    this.set({ paused: true });
    const pack = getPromptPack('hi');
    void speak(pack.pauseAck, { lang: pack.ttsLang });
  }

  resumeListening(): void {
    if (!this.state.paused) return;
    this.listen(this.state.listenFor ?? 'visit');
  }

  /** second tap on the mic (or Stop button) → end the turn now */
  stopNow(): void {
    if (this.state.active !== 'listening' || this.state.paused) return;
    try { this.bundle?.provider.stop(); } catch { /* ignore */ }
  }

  private capturedText(): { text: string; conf: number } {
    const text = (this.state.transcript || this.state.interim).trim();
    const conf = this.state.transcript.trim()
      ? (this.state.overallConfidence || 0.75)
      : (text ? 0.75 : 0);
    return { text, conf };
  }

  // ── extraction + read-back ─────────────────────────────────────────────────
  private async processCapture(): Promise<void> {
    const seq = this.flowSeq;
    this.set({ active: 'thinking', phase: 'thinking' });
    const { text, conf: effectiveConf } = this.capturedText();
    const s = this.settings;
    const pack = getPromptPack(s.uiLang);

    if (!text || effectiveConf < 0.45) {
      this.set({ confirmAttempts: this.state.confirmAttempts + 1 });
      if (this.state.confirmAttempts >= 2) {
        this.set({ tapOptions: this.captureTapOptions(), active: null });
        void speak(pack.notUnderstood, { lang: pack.ttsLang });
      } else {
        await speak(pack.notUnderstood, { lang: pack.ttsLang });
        if (seq !== this.flowSeq) return;
        await this.listen('visit');
      }
      return;
    }

    const draft = { ...this.state.draft, raw_transcript: text, language_detected: this.state.lang };
    this.set({ draft });

    type ApiExtract = ExtractResult & { engine: 'rules' | 'llm'; language_detected?: DetectedLang };
    let ex: ApiExtract = { ...ruleExtract(text, s.villages), engine: 'rules' };
    if (s.llmExtract && this.deps.isOnline()) {
      const api = await this.deps.extractApi(text, this.langHint(), true);
      if (seq !== this.flowSeq) return;
      if (api) ex = api;
    }

    // apply extracted fields + confidences
    const conf = { ...draft.field_confidence, ...ex.field_confidence };
    const updated: VisitRecord = { ...draft, field_confidence: conf };
    for (const [k, v] of Object.entries(ex.fields)) {
      if (v === null || v === undefined) continue;
      (updated as unknown as Record<string, unknown>)[k] = v;
    }
    const scenarioStep = this.currentStepOverride();
    // demo steps SET the confidence (they simulate noisy/uncertain hearing)
    if (scenarioStep) for (const [k, v] of Object.entries(scenarioStep)) conf[k] = v;

    const lang = ex.language_detected ?? this.state.lang;
    updated.language_detected = lang;
    const flags = computeFlags(updated, s.thresholds);
    const unsure = Object.entries(conf).filter(([, c]) => c < 0.7).map(([k]) => k);
    this.set({ draft: updated, unsure, flags, engine: ex.engine, lang, confirmAttempts: 0 });

    await this.speakConfirmation();
  }

  /** per-field confidence override injected by the active demo step */
  private currentStepOverride(): Record<string, number> | null {
    // the flow does not know which step ran; the demo feed stores it for us
    return (this.deps.mockFeed().lastFieldConfidence as Record<string, number> | undefined) ?? null;
  }

  private async speakConfirmation(): Promise<void> {
    const seq = this.flowSeq;
    const pack = getPromptPack(this.state.lang);
    const rec = { ...this.state.draft };
    rec.immunization_given = rec.immunization_given ?? [];
    rec.symptoms = rec.symptoms ?? [];
    rec.danger_signs = rec.danger_signs ?? [];

    const body = readBackBody(pack, rec);
    const unsureNums = NUMERIC_FIELDS.filter((f) => (rec.field_confidence[f] ?? 1) < 0.8 && (rec.field_confidence[f] ?? 0) > 0);

    let head = body;
    if (!body) {
      head = pack.nothingRecorded;
    } else if (unsureNums.length) {
      // spec: always read back numbers below 0.8 confidence — "मैंने सुना बीपी …"
      const unsureKeys = [...new Set(unsureNums.map((f) => (f === 'bp_systolic' || f === 'bp_diastolic' ? 'bp' : f)))];
      const unsureLine = unsureKeys
        .map((f) => pack.fieldRead(f, rec))
        .filter(Boolean)
        .join(', ');
      if (unsureLine) head = `${pack.unsurePrefix} ${unsureLine}`;
    }
    const text = joinSentence([head, ...(this.state.flags.flagged && body ? [pack.dangerBanner] : []), pack.confirmAsk]);
    this.set({ phase: 'confirming', active: 'speaking', utterance: text });
    await speak(text, { lang: pack.ttsLang });
    if (seq !== this.flowSeq) return;
    await this.listen('confirm');
  }

  // ── confirmation loop ──────────────────────────────────────────────────────
  private async processConfirm(): Promise<void> {
    this.set({ active: 'thinking' });
    const { text, conf } = this.capturedText();

    if (!text || conf < 0.45) {
      await this.notUnderstoodConfirm();
      return;
    }
    const r = parseConfirmation(text, { villages: this.settings.villages });
    await this.handleConfirmResult(r);
  }

  private async notUnderstoodConfirm(): Promise<void> {
    const seq = this.flowSeq;
    const pack = getPromptPack(this.state.lang);
    this.set({ confirmAttempts: this.state.confirmAttempts + 1 });
    if (this.state.confirmAttempts >= 2) {
      this.set({
        tapOptions: [
          { id: 'accept', label: 'सही है ✓', kind: 'primary' },
          { id: 'which', label: 'गलत है — बदलना है', kind: 'secondary' },
          { id: 'again', label: 'दोबारा बोलिए', kind: 'secondary' },
        ],
        active: null,
      });
      void speak(pack.notUnderstood, { lang: pack.ttsLang });
    } else {
      await speak(pack.notUnderstood, { lang: pack.ttsLang });
      if (seq !== this.flowSeq) return;
      await this.listen('confirm');
    }
  }

  private async handleConfirmResult(r: CorrectionResult): Promise<void> {
    const seq = this.flowSeq;
    const pack = getPromptPack(this.state.lang);
    switch (r.intent) {
      case 'accept':
        await this.preSaveCheck();
        return;
      case 'again':
        await speak(pack.restartAck, { lang: pack.ttsLang });
        if (seq !== this.flowSeq) return;
        await this.startVisit(undefined, true);
        return;
      case 'reject':
        this.set({ phase: 'correcting', active: 'speaking' });
        await speak(pack.whichPart, { lang: pack.ttsLang });
        if (seq !== this.flowSeq) return;
        await this.listen('which');
        return;
      case 'correction':
        await this.applyCorrection(r);
        return;
      default:
        await this.notUnderstoodConfirm();
    }
  }

  private async applyCorrection(r: CorrectionResult): Promise<void> {
    const seq = this.flowSeq;
    const pack = getPromptPack(this.state.lang);
    const draft = { ...this.state.draft };
    const conf = { ...draft.field_confidence, ...r.patchConfidence };
    for (const [k, v] of Object.entries(r.patch)) {
      (draft as unknown as Record<string, unknown>)[k] = v;
    }
    draft.field_confidence = conf;
    if (r.patch.referral_to === 'none') draft.action_taken = null;
    const flags = computeFlags(draft, this.settings.thresholds);
    const unsure = Object.entries(conf).filter(([, c]) => c < 0.7).map(([k]) => k);
    this.set({ draft, flags, unsure });

    // re-read ONLY the corrected fields (bp sys+dia collapse to one BP line)
    const reReadKeys = [...new Set(r.changedFields.map((f) => (f === 'bp_systolic' || f === 'bp_diastolic' ? 'bp' : f)))];
    const reReads = reReadKeys
      .map((f) => pack.fieldRead(f, draft))
      .filter(Boolean);
    const text = reReads.length
      ? joinSentence([`${pack.correctionAck} ${reReads.join(', ')}`, pack.confirmAsk])
      : joinSentence([pack.correctionAck, pack.confirmAsk]);
    this.set({ phase: 'confirming', active: 'speaking', utterance: text });
    await speak(text, { lang: pack.ttsLang });
    if (seq !== this.flowSeq) return;
    await this.listen('confirm');
  }

  // ── which-part correction ──────────────────────────────────────────────────
  private async processWhich(): Promise<void> {
    const seq = this.flowSeq;
    this.set({ active: 'thinking' });
    const pack = getPromptPack(this.state.lang);
    const { text, conf } = this.capturedText();
    if (!text || conf < 0.45) {
      this.set({ confirmAttempts: this.state.confirmAttempts + 1 });
      if (this.state.confirmAttempts >= 2) {
        this.set({
          tapOptions: [
            { id: 'edit', label: 'छूकर बदलें', kind: 'primary' },
            { id: 'accept', label: 'सही है ✓', kind: 'secondary' },
            { id: 'again', label: 'दोबारा बोलिए', kind: 'secondary' },
          ],
          active: null,
        });
        void speak(pack.notUnderstood, { lang: pack.ttsLang });
      } else {
        await speak(pack.notUnderstood, { lang: pack.ttsLang });
        if (seq !== this.flowSeq) return;
        await this.listen('which');
      }
      return;
    }
    const r = parseConfirmation(text, { villages: this.settings.villages });
    if (r.intent === 'correction') {
      await this.applyCorrection(r);
    } else if (r.intent === 'accept') {
      await this.preSaveCheck();
    } else {
      // nothing recognized → ask once more
      await speak(pack.whichPart, { lang: pack.ttsLang });
      if (seq !== this.flowSeq) return;
      await this.listen('which');
    }
  }

  // ── clarifying loop: one short question at a time, max 3 ───────────────────
  private missingInfo(): { name: boolean; category: boolean; clinical: boolean } {
    const d = this.state.draft;
    const clinicalData = !!(d.bp_systolic || d.weight_kg || d.immunization_given.length || d.symptoms.length || (d.referral_to && d.referral_to !== 'none') || d.follow_up_date);
    // danger-flagged visits must end with a referral decision (protocol) — test 3
    const needsReferral = this.state.flags.flagged && !(d.referral_to && d.referral_to !== 'none');
    return { name: !d.patient_name, category: !d.category, clinical: !clinicalData || needsReferral };
  }

  private async preSaveCheck(): Promise<void> {
    const m = this.missingInfo();
    const anyMissing = m.name || m.category || m.clinical;
    if (anyMissing && this.state.questionsAsked < 3) {
      await this.askNextQuestion();
    } else {
      await this.doSave(anyMissing);
    }
  }

  private async askNextQuestion(): Promise<void> {
    const seq = this.flowSeq;
    const pack = getPromptPack(this.state.lang);
    const m = this.missingInfo();
    let q: string;
    if (m.name) q = pack.askName(this.state.draft.patient_name);
    else if (m.category) q = pack.askCategory;
    else q = !this.state.draft.referral_to || this.state.draft.referral_to === 'none' ? pack.askReferral : pack.askVitals;

    this.set({ phase: 'clarifying', question: q, questionsAsked: this.state.questionsAsked + 1, active: 'speaking' });
    await speak(q, { lang: pack.ttsLang });
    if (seq !== this.flowSeq) return;
    await this.listen('clarify');
  }

  private async processClarify(): Promise<void> {
    const seq = this.flowSeq;
    this.set({ active: 'thinking' });
    const pack = getPromptPack(this.state.lang);
    const { text, conf } = this.capturedText();

    if (!text || conf < 0.45) {
      this.set({ confirmAttempts: this.state.confirmAttempts + 1 });
      if (this.state.confirmAttempts >= 2) {
        await this.doSave(true);
        return;
      }
      await speak(pack.notUnderstood, { lang: pack.ttsLang });
      if (seq !== this.flowSeq) return;
      await this.listen('clarify');
      return;
    }

    const r = parseConfirmation(text, { villages: this.settings.villages, allowName: true });
    if (Object.keys(r.patch).length) {
      const draft = { ...this.state.draft };
      const conf = { ...draft.field_confidence, ...r.patchConfidence };
      for (const [k, v] of Object.entries(r.patch)) (draft as unknown as Record<string, unknown>)[k] = v;
      draft.field_confidence = conf;
      if (r.patch.referral_to === 'none') draft.action_taken = null;
      const flags = computeFlags(draft, this.settings.thresholds);
      const unsure = Object.entries(conf).filter(([, c]) => c < 0.7).map(([k]) => k);
      this.set({ draft, flags, unsure, confirmAttempts: 0 });
    }
    const m = this.missingInfo();
    const anyMissing = m.name || m.category || m.clinical;
    if (anyMissing && this.state.questionsAsked < 3) await this.askNextQuestion();
    else await this.doSave(anyMissing);
  }

  // ── save ───────────────────────────────────────────────────────────────────
  private async doSave(needsReview: boolean): Promise<void> {
    this.set({ phase: 'saving', active: 'thinking' });
    if (this.audioStopPromise) await this.audioStopPromise;
    const s = this.settings;
    const d = this.state.draft;
    const visitId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `v-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

    // privacy guard: strip anything that looks like a phone number / Aadhaar
    let transcript = d.raw_transcript;
    transcript = transcript.replace(/(\+?\d[\d\s-]{8,13}\d)/g, '[नंबर हटाया]');
    transcript = transcript.replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, '[आधार हटाया]');

    const audioBlob = this.mainBlob ?? this.audio.recording();
    const rec: VisitRecord = {
      ...d,
      visit_id: visitId,
      timestamp: new Date().toISOString(),
      worker_id: s.workerId,
      raw_transcript: transcript,
      immunization_given: d.immunization_given ?? [],
      symptoms: d.symptoms ?? [],
      danger_signs: d.danger_signs ?? [],
      needs_review: needsReview,
      audio_blob_ref: audioBlob ? visitId : null,
      flagged: this.state.flags.flagged,
      flag_reasons: this.state.flags.reasons,
      sync_status: 'local',
      field_confidence: { ...d.field_confidence },
    };

    await this.deps.saveVisitWithAudio(rec, audioBlob);
    playChime('save');
    this.deps.onSaved();

    const pack = getPromptPack(this.state.lang);
    const offline = !this.deps.isOnline();
    let text = pack.savedLine;
    if (offline) text += ' ' + pack.savedWillUpload;
    if (needsReview) text += ' ' + pack.reviewSaveNote;
    text += ' ' + pack.nextVisit;
    this.set({ phase: 'saved', savedId: visitId, active: 'speaking', utterance: text, tapOptions: [
      { id: 'next', label: 'अगली विज़िट →', kind: 'primary' },
      { id: 'close', label: 'बंद करें', kind: 'secondary' },
    ] });
    await speak(text, { lang: pack.ttsLang });
  }

  private async processNext(): Promise<void> {
    const { text } = this.capturedText();
    const r = parseConfirmation(text, { villages: this.settings.villages });
    if (r.intent === 'accept' || r.intent === 'again') {
      await this.startVisit(undefined, true);
    } else if (r.intent === 'reject' || r.intent === 'correction') {
      this.set({ phase: 'idle', active: null, tapOptions: null, utterance: null });
    } else {
      // silence → stay on the saved card with tap buttons
      this.set({ active: null });
    }
  }

  // ── tap options (big buttons after 2 failures / on saved card) ─────────────
  private captureTapOptions(): TapOption[] {
    const opts: TapOption[] = [
      { id: 'cat:pregnant_woman', label: 'गर्भवती महिला', kind: 'primary' },
      { id: 'cat:newborn', label: 'नवजात शिशु', kind: 'primary' },
      { id: 'cat:child_under_5', label: '5 साल से छोटा बच्चा', kind: 'primary' },
      { id: 'cat:adolescent', label: 'किशोर', kind: 'primary' },
      { id: 'again', label: 'दोबारा बोलिए', kind: 'secondary' },
    ];
    return opts;
  }

  async tapOption(id: string): Promise<void> {
    const pack = getPromptPack(this.state.lang);
    if (id === 'accept') { this.set({ tapOptions: null }); await this.preSaveCheck(); return; }
    if (id === 'which') {
      this.set({ tapOptions: null, phase: 'correcting' });
      await speak(pack.whichPart, { lang: pack.ttsLang });
      this.listen('which');
      return;
    }
    if (id === 'again' || id === 'retry') {
      this.set({ tapOptions: null, confirmAttempts: 0, error: null });
      await this.startVisit(undefined, true);
      return;
    }
    if (id === 'use_mock') {
      this.deps.onSwitchToMock?.();
      this.set({ tapOptions: null, confirmAttempts: 0, error: null });
      await this.startVisit(this.state.scenarioId ?? 'sunita', true);
      return;
    }
    if (id === 'edit') { this.set({ tapOptions: null, editRequest: this.state.editRequest + 1 }); return; }
    if (id === 'next') { this.set({ tapOptions: null }); await this.startVisit(undefined, true); return; }
    if (id === 'close') { this.abort(); return; }
    if (id === 'repeat') {
      this.set({ tapOptions: null, confirmAttempts: 0 });
      this.listen(this.state.listenFor ?? 'visit');
      return;
    }
    if (id.startsWith('cat:')) {
      const cat = id.slice(4);
      const draft = { ...this.state.draft, category: cat as VisitRecord['category'] };
      const conf = { ...draft.field_confidence, category: 0.95 };
      draft.field_confidence = conf;
      const flags = computeFlags(draft, this.settings.thresholds);
      this.set({ draft, flags, tapOptions: null, unsure: this.state.unsure.filter((u) => u !== 'category') });
      const m = this.missingInfo();
      const anyMissing = m.name || m.category || m.clinical;
      if (anyMissing && this.state.questionsAsked < 3) await this.askNextQuestion();
      else await this.doSave(anyMissing);
      return;
    }
    if (id.startsWith('scenario:')) {
      const sid = id.slice(9);
      this.set({ scenarioId: sid, confirmAttempts: 0 });
      await this.startVisit(sid);
      return;
    }
    if (id === 'resume') this.resumeListening();
  }

  /** tap-to-edit backup: apply a manual patch and re-read just that field */
  async applyManualPatch(patch: Partial<VisitRecord>): Promise<void> {
    const seq = this.flowSeq;
    const draft = { ...this.state.draft, ...patch };
    const conf = { ...draft.field_confidence };
    for (const k of Object.keys(patch)) conf[k] = 1;
    draft.field_confidence = conf;
    const flags = computeFlags(draft, this.settings.thresholds);
    this.set({ draft, flags, unsure: Object.entries(conf).filter(([, c]) => c < 0.7).map(([k]) => k) });
    const pack = getPromptPack(this.state.lang);
    const reReadKeys = [...new Set(Object.keys(patch).map((f) => (f === 'bp_systolic' || f === 'bp_diastolic' ? 'bp' : f)))];
    const reReads = reReadKeys
      .map((f) => pack.fieldRead(f, draft))
      .filter(Boolean);
    const text = `${reReads.length ? reReads.join(', ') + '. ' : ''}${pack.confirmAsk}`;
    this.set({ phase: 'confirming', active: 'speaking', utterance: text });
    await speak(text, { lang: pack.ttsLang });
    if (seq !== this.flowSeq) return;
    await this.listen('confirm');
  }

  // ── wake word ("naya record") on the home screen ───────────────────────────
  startWakeWord(): void {
    if (this.wakeProvider || !this.settings.wakeWord) return;
    const p = createSttProvider('browser', 'hi-IN', {
      mockFeed: () => ({ steps: [] }),
      serverBlob: () => null,
    });
    if (p.actual !== 'browser') return;
    this.wakeProvider = p;
    const wakeHandlers = {
      langHint: 'hi-IN',
      onResult: (r: SttResult) => {
        if (/naya\s*record|नया\s*रिकॉर्ड|नया\s*रेकॉर्ड/i.test(r.transcript)) {
          this.stopWakeWord();
          void this.startVisit();
        }
      },
      onError: (e) => {
        if (e.code === 'mic_denied' || e.code === 'mic_unavailable' || e.code === 'network' || e.code === 'unsupported') {
          this.stopWakeWord();
        }
      },
      onEnd: () => undefined,
    };
    p.provider.start(wakeHandlers);
    // re-arm periodically (Web Speech sessions end after pauses)
    if (this.wakeRearmTimer) clearInterval(this.wakeRearmTimer);
    this.wakeRearmTimer = setInterval(() => {
      if (!this.wakeProvider) { this.stopWakeWord(); return; }
      if (this.state.phase !== 'idle') { this.stopWakeWord(); return; }
      try {
        this.wakeProvider.provider.abort();
        this.wakeProvider.provider.start(wakeHandlers);
      } catch { /* ignore */ }
    }, 30000);
  }

  stopWakeWord(): void {
    if (this.wakeRearmTimer) { clearInterval(this.wakeRearmTimer); this.wakeRearmTimer = null; }
    try { this.wakeProvider?.provider.abort(); } catch { /* ignore */ }
    this.wakeProvider = null;
  }
}

// convenience for the demo panel: which phase is active
export function describeFlowPhase(s: FlowState): string {
  switch (s.phase) {
    case 'opening': return 'opening';
    case 'listening': return s.paused ? 'paused' : 'listening';
    case 'thinking': return 'thinking';
    case 'confirming': return 'confirming';
    case 'correcting': return 'correcting';
    case 'clarifying': return 'clarifying';
    case 'saving': return 'saving';
    case 'saved': return 'saved';
    case 'error': return 'error';
    default: return 'idle';
  }
}

