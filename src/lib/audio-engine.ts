// ─── Microphone engine: noise-suppressed capture, level meter, waveform ──────
// - getUserMedia with echoCancellation + noiseSuppression (spec requirement)
// - RMS level (0..1) for "too quiet / too noisy" detection
// - time-domain samples for the waveform canvas
// - MediaRecorder keeps the raw audio so it can be saved offline and replayed
// In MOCK provider mode no mic is opened; the UI renders a simulated waveform.

export interface AudioEngine {
  readonly active: boolean;
  start(): Promise<{ ok: boolean; error?: string }>;
  stop(): Promise<Blob | null>;
  level(): number; // RMS 0..1
  waveform(out: Uint8Array<ArrayBuffer>): void; // fill 0..255 samples
  recording(): Blob | null;
  mime(): string;
  release(): void; // drop the stored recording
}

export function createAudioEngine(): AudioEngine {
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let timeBuf: Uint8Array<ArrayBuffer> | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let recBlob: Blob | null = null;
  let recMime = 'audio/webm';
  let running = false;

  let stopPromise: Promise<Blob | null> | null = null;

  return {
    get active() { return running; },

    async start() {
      if (running) return { ok: true };
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        return { ok: false, error: 'mic unsupported' };
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        const src = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        src.connect(analyser);
        timeBuf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
        chunks = [];
        recBlob = null;
        stopPromise = null;
        try {
          recorder = new MediaRecorder(stream);
          recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
          recorder.onstop = () => {
            if (chunks.length) {
              recMime = recorder?.mimeType || 'audio/webm';
              recBlob = new Blob(chunks, { type: recMime });
            }
          };
          recorder.start(500);
        } catch {
          recorder = null; // recording optional (e.g. iOS Safari quirks)
        }
        running = true;
        return { ok: true };
      } catch (e) {
        const msg = e instanceof Error && e.name === 'NotAllowedError' ? 'denied' : 'unavailable';
        return { ok: false, error: msg };
      }
    },

    stop() {
      if (stopPromise) return stopPromise;
      const cleanup = () => {
        try { stream?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
        void audioCtx?.close().catch(() => undefined);
        stream = null; audioCtx = null; analyser = null; running = false;
      };
      if (!recorder || recorder.state === 'inactive') {
        cleanup();
        return Promise.resolve(recBlob);
      }
      const r = recorder;
      stopPromise = new Promise<Blob | null>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (chunks.length && !recBlob) {
            recMime = r.mimeType || 'audio/webm';
            recBlob = new Blob(chunks, { type: recMime });
          }
          cleanup();
          resolve(recBlob);
        };
        const prevOnStop = r.onstop;
        r.onstop = (ev) => {
          prevOnStop?.call(r, ev);
          finish();
        };
        setTimeout(finish, 500);
        try { r.stop(); } catch { finish(); }
      });
      return stopPromise;
    },

    level() {
      if (!analyser || !timeBuf) return 0;
      analyser.getByteTimeDomainData(timeBuf);
      let sum = 0;
      for (let i = 0; i < timeBuf.length; i++) {
        const v = (timeBuf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / timeBuf.length);
    },

    waveform(out) {
      if (!analyser || !timeBuf) { out.fill(128); return; }
      analyser.getByteTimeDomainData(timeBuf);
      const step = timeBuf.length / out.length;
      for (let i = 0; i < out.length; i++) out[i] = timeBuf[Math.floor(i * step)];
    },

    recording() { return recBlob; },
    mime() { return recMime; },
    release() { recBlob = null; chunks = []; },
  };
}
