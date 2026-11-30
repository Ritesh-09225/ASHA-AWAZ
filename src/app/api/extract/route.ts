// POST /api/extract — extractVisit(transcript) → strict JSON.
// Uses the LLM when enabled (settings toggle or env), always falls back to the
// offline rule-based extractor. No API key required for the rules engine.
import { NextRequest, NextResponse } from 'next/server';
import { ruleExtract } from '@/lib/extract/rules';
import { llmExtract, mergeLlmIntoBaseline } from '@/lib/server/llm-extract';
import { detectLang } from '@/lib/languages';
import { DEFAULT_SETTINGS } from '@/lib/types';

const VALID_LANG_HINTS = new Set(['hi-IN', 'en-IN', 'hi', 'en']);

export async function POST(req: NextRequest) {
  let body: { transcript?: string; langHint?: string; villages?: string[]; useLLM?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }
  const transcript = typeof body.transcript === 'string' ? body.transcript.trim() : '';
  if (!transcript) return NextResponse.json({ error: 'transcript required' }, { status: 400 });
  if (transcript.length > 4000) return NextResponse.json({ error: 'transcript too long' }, { status: 413 });

  const villagesRaw = Array.isArray(body.villages)
    ? body.villages.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 100).map((v) => v.trim().slice(0, 60))
    : [];
  const villages = villagesRaw.length ? villagesRaw : DEFAULT_SETTINGS.villages;
  const langHint = typeof body.langHint === 'string' && VALID_LANG_HINTS.has(body.langHint) ? body.langHint : 'hi-IN';
  const lang = detectLang(transcript);

  // baseline: deterministic rules (always available, offline-capable)
  let result = ruleExtract(transcript, villages);
  let engine: 'llm' | 'rules' = 'rules';

  if (body.useLLM) {
    const llm = await llmExtract(transcript, villages, langHint);
    if (llm.ok && llm.fields) {
      result = mergeLlmIntoBaseline(result, llm.fields);
      engine = 'llm';
    }
  }

  return NextResponse.json({ ...result, engine, language_detected: lang });
}
