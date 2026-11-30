// ─── Server-side LLM visit extraction ────────────────────────────────────────
// extractVisit(transcript) → strict JSON. Two providers, chosen by env:
//   1. OpenAI-compatible endpoint:  LLM_BASE_URL + LLM_API_KEY (+ LLM_MODEL)
//   2. Sandbox default: z-ai-web-dev-sdk (no key needed)
// On any failure the caller falls back to the rule-based extractor.

import type { ExtractResult, VisitRecord } from '@/lib/types';

const SYSTEM_PROMPT = `You extract structured community-health visit data from a short spoken note by an ASHA/Anganwadi worker in India. The note may be Hindi, Hinglish, Indian English or mixed mid-sentence.
Return ONLY a JSON object, no prose, no markdown fences. Schema:
{
 "patient_name": string|null,
 "age_years": number|null,
 "category": "pregnant_woman"|"newborn"|"child_under_5"|"adolescent"|"other"|null,
 "pregnancy_months": number|null,
 "bp_systolic": number|null,
 "bp_diastolic": number|null,
 "weight_kg": number|null,
 "immunization_given": string[],
 "symptoms": string[],
 "danger_signs": string[],
 "action_taken": string|null,
 "referral_to": "PHC"|"CHC"|"hospital"|"ANM"|"none"|null,
 "follow_up_date": "YYYY-MM-DD"|null,
 "village_or_hamlet": string|null
}
immunization_given must be a subset of: polio,bcg,measles,dpt,tt,hepatitis,rotavirus,vitamin_a,penta
symptoms must be a subset of: fever,cough,cold,diarrhoea,vomiting,headache,blurred_vision,weakness,abdominal_pain,fast_breathing,bleeding,dizziness,swelling,not_feeding
danger_signs must be a subset of: high_bp,bleeding,severe_headache,blurred_vision,child_fever_fast_breathing,newborn_not_feeding
Rules: never invent data that was not spoken. Never diagnose. Hindi number words (एक सौ साठ=160, नब्बे=90, डेढ़=1.5, ढाई=2.5, सवा=+0.25, साढ़े=+0.5) and "X by Y" mean BP X/Y. "पेट से/उम्मीद से/पेट से बा" = pregnant. Names must be copied EXACTLY as spoken (never spell-correct). Use null for unknown fields.`;

const FIELD_KEYS = [
  'patient_name', 'age_years', 'category', 'pregnancy_months', 'bp_systolic', 'bp_diastolic',
  'weight_kg', 'immunization_given', 'symptoms', 'danger_signs', 'action_taken',
  'referral_to', 'follow_up_date', 'village_or_hamlet',
] as const;

const VALID_CATEGORIES = new Set(['pregnant_woman', 'newborn', 'child_under_5', 'adolescent', 'other']);
const VALID_REFERRALS = new Set(['PHC', 'CHC', 'hospital', 'ANM', 'none']);
const VALID_SYMPTOMS = new Set(['fever', 'cough', 'cold', 'diarrhoea', 'vomiting', 'headache', 'blurred_vision', 'weakness', 'abdominal_pain', 'fast_breathing', 'bleeding', 'dizziness', 'swelling', 'not_feeding']);
const VALID_VACCINES = new Set(['polio', 'bcg', 'measles', 'dpt', 'tt', 'hepatitis', 'rotavirus', 'vitamin_a', 'penta']);
const VALID_DANGER = new Set(['high_bp', 'bleeding', 'severe_headache', 'blurred_vision', 'child_fever_fast_breathing', 'newborn_not_feeding']);

/** sanitize + coerce an arbitrary parsed object into a safe field patch */
function coerce(raw: unknown): Partial<VisitRecord> | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const out: Partial<VisitRecord> = {};
  const str = (k: string) => (typeof o[k] === 'string' && (o[k] as string).trim() ? (o[k] as string).trim() : null);
  const num = (k: string) => (typeof o[k] === 'number' && isFinite(o[k] as number) ? (o[k] as number) : null);
  const arr = (k: string, allowed?: Set<string>) => {
    if (!Array.isArray(o[k])) return undefined;
    const items = (o[k] as unknown[]).filter((x): x is string => typeof x === 'string');
    return allowed ? items.filter((x) => allowed.has(x)) : items;
  };

  const name = str('patient_name');
  if (name) out.patient_name = name.slice(0, 40);
  const age = num('age_years');
  if (age != null && age >= 0 && age <= 120) out.age_years = Math.round(age);
  const cat = str('category');
  if (cat && VALID_CATEGORIES.has(cat)) out.category = cat as VisitRecord['category'];
  const pm = num('pregnancy_months');
  if (pm != null && pm >= 0 && pm <= 11) out.pregnancy_months = Math.round(pm);
  const sys = num('bp_systolic');
  if (sys != null && sys >= 40 && sys <= 300) out.bp_systolic = Math.round(sys);
  const dia = num('bp_diastolic');
  if (dia != null && dia >= 20 && dia <= 200) out.bp_diastolic = Math.round(dia);
  const w = num('weight_kg');
  if (w != null && w >= 0.5 && w <= 200) out.weight_kg = w;
  const imm = arr('immunization_given', VALID_VACCINES);
  if (imm && imm.length) out.immunization_given = imm;
  const sym = arr('symptoms', VALID_SYMPTOMS);
  if (sym && sym.length) out.symptoms = sym;
  const dg = arr('danger_signs', VALID_DANGER);
  if (dg && dg.length) out.danger_signs = dg;
  const at = str('action_taken');
  if (at) out.action_taken = at.slice(0, 120);
  const ref = str('referral_to');
  if (ref && VALID_REFERRALS.has(ref)) out.referral_to = ref as VisitRecord['referral_to'];
  const fu = str('follow_up_date');
  if (fu && /^\d{4}-\d{2}-\d{2}$/.test(fu)) out.follow_up_date = fu;
  const vil = str('village_or_hamlet');
  if (vil) out.village_or_hamlet = vil.slice(0, 60);
  return out;
}

function parseJsonLoose(text: string): unknown {
  const cleaned = text.replace(/```json|```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) return null;
  try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { return null; }
}

async function viaOpenAICompatible(transcript: string, villages: string[], langHint: string): Promise<Partial<VisitRecord> | null> {
  const base = (process.env.LLM_BASE_URL as string).replace(/\/$/, '');
  const model = process.env.LLM_MODEL || 'gpt-4o-mini';
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.LLM_API_KEY}` },
    body: JSON.stringify({
      model, temperature: 0,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Language hint: ${langHint}\nKnown villages: ${villages.join(', ') || 'none'}\n\nTranscript:\n${transcript}` },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return coerce(parseJsonLoose(data.choices?.[0]?.message?.content ?? ''));
}

async function viaSandboxSDK(transcript: string, villages: string[], langHint: string): Promise<Partial<VisitRecord> | null> {
  const ZAI = (await import('z-ai-web-dev-sdk')).default;
  const zai = await ZAI.create();
  const completion = await Promise.race([
    zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: SYSTEM_PROMPT },
        { role: 'user', content: `Language hint: ${langHint}\nKnown villages: ${villages.join(', ') || 'none'}\n\nTranscript:\n${transcript}` },
      ],
      thinking: { type: 'disabled' },
    }),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 20000)),
  ]);
  if (!completion) return null;
  const content = (completion as { choices?: Array<{ message?: { content?: string } }> }).choices?.[0]?.message?.content ?? '';
  return coerce(parseJsonLoose(content));
}

export interface LlmOutcome {
  ok: boolean;
  engine: 'llm' | 'rules';
  fields: Partial<VisitRecord> | null;
}

/**
 * Merge an LLM extraction into the rule-based baseline:
 * LLM fills gaps and overrides low-confidence rules; strong rule matches stand.
 */
export function mergeLlmIntoBaseline(baseline: ExtractResult, llm: Partial<VisitRecord> | null): ExtractResult {
  if (!llm) return baseline;
  const fields = { ...baseline.fields };
  const conf = { ...baseline.field_confidence };
  for (const k of FIELD_KEYS) {
    const v = (llm as Record<string, unknown>)[k];
    if (v === null || v === undefined) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    const baseConf = conf[k] ?? 0;
    const baseVal = fields[k as keyof VisitRecord];
    const baseMissing = baseVal == null || (Array.isArray(baseVal) && baseVal.length === 0);
    if (baseMissing || baseConf < 0.85) {
      (fields as Record<string, unknown>)[k] = v;
      conf[k] = Math.max(baseConf, 0.8);
    }
  }
  const unsure = Object.entries(conf).filter(([, c]) => c < 0.7).map(([k]) => k);
  return { fields, field_confidence: conf, unsure };
}

export async function llmExtract(transcript: string, villages: string[], langHint: string): Promise<LlmOutcome> {
  try {
    if (process.env.LLM_BASE_URL && process.env.LLM_API_KEY) {
      const f = await viaOpenAICompatible(transcript, villages, langHint);
      return { ok: !!f, engine: 'llm', fields: f };
    }
    const f = await viaSandboxSDK(transcript, villages, langHint);
    return { ok: !!f, engine: 'llm', fields: f };
  } catch (e) {
    console.error('llmExtract failed:', e instanceof Error ? e.message : e);
    return { ok: false, engine: 'rules', fields: null };
  }
}
