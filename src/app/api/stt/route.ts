// POST /api/stt — server-side speech-to-text passthrough (optional).
// The phone's default is the browser Web Speech API or the built-in MOCK
// provider. To swap in a real server STT (e.g. IndicWav2Vec / Sarvam / Bhashini):
//   STT_SERVER_URL=https://api.example.com/v1/transcribe
//   STT_API_KEY=xxxxxxxx
// The endpoint receives multipart/form-data: audio=<file>, lang=<hi-IN|en-IN>
// and forwards them with a Bearer key; expects { transcript, confidence } JSON
// back (the adapter below normalizes a few common response shapes).
import { NextRequest, NextResponse } from 'next/server';

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const VALID_LANGS = new Set(['hi-IN', 'en-IN', 'hi', 'en']);

export async function POST(req: NextRequest) {
  if (!process.env.STT_SERVER_URL) {
    return NextResponse.json(
      { error: 'server STT not configured. Set STT_SERVER_URL and STT_API_KEY to enable.' },
      { status: 501 },
    );
  }
  try {
    const form = await req.formData();
    const upstream = new FormData();
    const audio = form.get('audio');
    if (!(audio instanceof Blob) || audio.size === 0) return NextResponse.json({ error: 'audio file required' }, { status: 400 });
    if (audio.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: 'audio file too large' }, { status: 413 });
    const rawLang = String(form.get('lang') ?? 'hi-IN');
    const lang = VALID_LANGS.has(rawLang) ? rawLang : 'hi-IN';
    upstream.append('audio', audio, 'speech.webm');
    upstream.append('lang', lang);

    const headers: Record<string, string> = {};
    if (process.env.STT_API_KEY) headers.authorization = `Bearer ${process.env.STT_API_KEY}`;

    const res = await fetch(process.env.STT_SERVER_URL, {
      method: 'POST',
      headers,
      body: upstream,
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) return NextResponse.json({ error: `upstream STT ${res.status}` }, { status: 502 });

    const data = (await res.json()) as Record<string, unknown>;
    // normalize common shapes: {transcript|text|result}, {confidence|score}
    const transcript =
      (typeof data.transcript === 'string' && data.transcript) ||
      (typeof data.text === 'string' && data.text) ||
      (typeof (data as { result?: { transcript?: string } }).result?.transcript === 'string' && (data as { result?: { transcript?: string } }).result!.transcript) ||
      '';
    const confRaw = data.confidence ?? data.score ?? 0;
    return NextResponse.json({ transcript, confidence: typeof confRaw === 'number' ? confRaw : 0 });
  } catch (e) {
    console.error('STT passthrough failed:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'stt upstream failed' }, { status: 502 });
  }
}
