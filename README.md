# आशा आवाज़ · ASHA Awaaz

A **voice-first visit recorder** for ASHA/Anganwadi workers in India. After a home
visit the worker speaks a short note in **Hindi, English or Hinglish** — the app
extracts structured fields, **reads the summary back by voice**, accepts **spoken
corrections**, asks at most **3 short questions** for missing information, and
saves everything **offline** until the network returns. No typing in the main flow.

> **Prototype: not for real patient data.** Fictional demo data only.

---

## Quick start

```bash
bun install
bun run db:push        # create the SQLite database
bun run dev            # http://localhost:3000  (worker PWA)
# supervisor dashboard: http://localhost:3000/supervisor
```

Open the app → agree to the one-time Hindi consent line → tap the big **बोलिए**
mic button or a **demo scenario card**. Every voice turn is also shown as large
on-screen text, so the demo works in browsers without speech output.

### Running the acceptance tests (no microphone, no keys needed)

Go to **सेटिंग्स → आवाज़ पहचान (STT) → मॉक**, then use the demo cards on the
home screen. Each card streams a canned transcript through the full voice flow:

| Demo card | Acceptance test | Expected result |
|---|---|---|
| सुनीता (Test 1) | `"Sunita, saat mahine ki pregnant, BP 150 by 100 tha, PHC refer kiya."` | pregnant_woman, 7 months, BP 150/100, PHC referral, **danger flag** |
| रीना (Test 2) | `"रीना का बच्चा, दो महीने का, पोलियो की दवा दी, वज़न चार किलो।"` | newborn, **polio**, weight 4 kg |
| कमला (Test 3) | `"Kamla ko teen din se bukhar hai, bachche ko saans tez chal rahi hai."` | fever + fast breathing, **danger flag**, **referral question asked** |
| कम आवाज़ (Test 4) | low-confidence utterances | asks to repeat, then **big tap buttons** |
| बीपी सुधार (Test 5) | unsure read-back `140/90`, she says `"nahi, 150 by 100 tha"` | **only BP changes**, re-reads just the BP line |
| भोजपुरी | `"पेट से बा"` dialect pack | pregnant_woman via synonym file |
| गांव मिलान | `"रामपुर"`, `"सवा चार किलो"` | fuzzy village match, सवा = +0.25 |
| आधी जानकारी | BP only, then spoken answers | one question at a time, max 3, saves as **needs review** |

Pipeline-level tests (numbers, normalization, dialects, flags) also run headless:

```bash
bun run tests/test-extract.ts     # 47 assertions
```

---

## How speech works (mock vs real STT)

All providers implement one interface — `transcribe(audio, langHint)` in
`src/lib/stt-providers.ts` — and are swapped in **Settings** or via env:

| Provider | Setting | Notes |
|---|---|---|
| **browser** (default) | `browser` | Web Speech API, `hi-IN` hint with `en-IN` fallback. Streaming interim results. If the browser has no Web Speech API (e.g. Firefox, headless Chrome), the app **falls back to mock mode** and tells you. |
| **mock** | `mock` | Canned transcripts from `src/lib/demo-scenarios.ts`, streamed word-by-word. Runs with **no microphone and no API key**. |
| **server** | `server` | Phone records audio → `POST /api/stt` → upstream STT. |

### Swapping in a real server STT

Set these on the server and choose the `server` provider in Settings:

```bash
STT_SERVER_URL=https://api.example.com/v1/transcribe   # required
STT_API_KEY=xxxxxxxx                                   # sent as Bearer token
```

The endpoint receives multipart form fields `audio` (webm) and `lang`
(`hi-IN`/`en-IN`) and should return JSON `{ "transcript": "...", "confidence": 0.9 }`
(common variants like `{text}` / `{result:{transcript}}` are also accepted).
Without `STT_SERVER_URL`, `/api/stt` returns `501` and the flow reports
"not configured" — the browser/mock paths are unaffected.

## How extraction works (rules vs LLM)

`extractVisit(transcript)` always runs the **offline rule-based extractor**
first (`src/lib/extract/rules.ts` + normalization dictionary + Hindi number
engine). It covers the test phrases and needs **no API key**.

Turn on **सेटिंग्स → ऑनलाइन LLM** to also call `POST /api/extract` when the
device is online. The server merges the LLM result over the rule baseline
(LLM fills gaps and overrides low-confidence rules; never invents data; names
are copied verbatim). Two LLM backends, chosen automatically:

```bash
# 1. Any OpenAI-compatible endpoint (used when both are set):
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=sk-xxxxx
LLM_MODEL=gpt-4o-mini          # optional

# 2. Otherwise the built-in sandbox SDK (no key needed) is used.
```

The Settings screen never stores keys on the phone — keys live in server env
only. With no network / no key the rules engine keeps working offline.

## Offline, storage and sync

- **IndexedDB** (phone): `visits`, `audio` blobs, `settings`, consent meta —
  see `src/lib/idb.ts`. Offline state is shown as
  **"फोन पर सेव है, नेटवर्क आने पर अपलोड होगा"** ("Saved on phone, will upload later").
- **Sync queue** = every visit whose `sync_status !== 'synced'`. Pushes run on
  the `online` event, every 30 s, after each save, and manually via
  **अब अपलोड**. `POST /api/sync` upserts by `visit_id`, so retries on flaky
  2G are idempotent. Audio uploads are optional (Settings toggle).
- **Supervisor dashboard** (`/supervisor`) reads only the synced server DB:
  danger flags first, village/date filters, transcript + audio replay,
  **CSV export** (`/api/visits/csv`).

## Seed data

- `POST /api/seed` loads **8 fictional visits** (`seed-*` ids, `src/lib/server/seed-data.ts`)
  — flagged BP/bleeding/newborn cases, review cases, several villages, plus a
  replayable audio clip. The supervisor dashboard's **डेमो डेटा** button calls it;
  it is idempotent (already-seeded rows are skipped).
- Village list seeds in Settings (editable): Rampur, Kishanganj, Bhagwanpur,
  Salempur, Devgarh, Chandpur, Naya Tola, Pipra. Matching is fuzzy and
  script-tolerant (रामपुर ≈ Rampur) via `src/lib/translit.ts`.

## Adding a language / dialect (config file, not code changes)

Add a synonym file entry in `src/lib/languages/index.ts`:

```ts
const MARATHI: SynonymFile = {
  code: 'marathi',
  name: 'मराठी',
  enabledByDefault: true,
  synonyms: {
    Pregnant: ['पोटात आहे'],
    Fever: ['ताप आहे'],
    // canonical → dialect phrases
  },
};
export const DIALECT_SYNONYMS: SynonymFile[] = [BHOJPURI, AWADHI, MARATHI];
```

Bhojpuri (`पेट से बा`) and Awadhi starter packs are included. Spoken prompts and
read-backs live in the language pack (`src/lib/languages/prompts.ts`); numbers
(डेढ़, ढाई, सवा, साढ़े, एक सौ साठ बाई सौ) are handled by `src/lib/numbers.ts`.

## Voice flow rules implemented

- Chime → `"बताइए, किसकी विज़िट थी?"` → up to 60 s listening with live waveform;
  stops after a **2-second pause** or a second tap; `"रुकिए"` pauses listening.
- Wake word `"नया रिकॉर्ड"` on the home screen (browser provider only).
- Noise: mic uses `echoCancellation + noiseSuppression + autoGainControl`;
  3 s of very low level → `"आवाज़ बहुत धीमी है, फोन पास लाइए।"`; loud background →
  `"शोर ज़्यादा है, शांत जगह जाइए।"`. Not understood twice → big tap buttons.
- Fields below **0.7** confidence are marked **unsure (yellow)**; numbers below
  **0.8** confidence are read back as `"मैंने सुना बीपी एक सौ चालीस बाई नब्बे। सही है?"`.
- Confirm loop: `"haan/sahi"` saves; `"nahi"` asks which part; a direct
  correction (`"BP 150 by 100 tha"`, `"उम्र चौबीस"`) updates **and re-reads only
  that field**; `"dobara bolna"` restarts.
- Danger flags (configurable thresholds): BP ≥ 140/90, bleeding, severe
  headache / blurred vision in pregnancy, child fever + fast breathing, newborn
  not feeding. Flagged cases announce
  `"यह खतरे का निशान हो सकता है। प्रोटोकॉल के अनुसार एएनएम या पीएचसी को बताइए।"`
  and the supervisor must get a referral decision. The app **never** says a
  patient is "fine" and never diagnoses or suggests medicines.
- Privacy: no Aadhaar / phone numbers / exact addresses are collected (digits
  that look like phone numbers are stripped from stored transcripts); one-time
  Hindi consent; **सारा डेटा मिटाएं** wipe button in Settings; footer
  **"प्रोटोटाइप: असली मरीज़ का डेटा न डालें"** everywhere.

## Project layout

```
src/
  app/
    page.tsx                  worker PWA (all views, client-side)
    supervisor/page.tsx       /supervisor dashboard route
    api/extract|sync|visits|visits/csv|audio|seed|stt/
  lib/
    types.ts                  visit schema + settings
    normalize.ts              बीपी→BP, पीएचसी→PHC, पेट से→pregnant_woman …
    numbers.ts                Hindi/Hinglish words ↔ digits (both directions)
    extract/rules.ts          offline rule-based extractor
    corrections.ts            spoken confirmation/correction parser
    voice-flow.ts             the state machine (open→listen→confirm→…→save)
    stt-providers.ts          browser / mock / server STT behind one interface
    tts.ts                    speechSynthesis (hi-IN) + chimes
    audio-engine.ts           mic, level meter, waveform, MediaRecorder
    idb.ts                    IndexedDB (visits, audio, settings, queue)
    sync.ts                   idempotent sync manager
    languages/                prompt packs + dialect synonym files
    server/                   LLM extraction, seed data, mappers
  components/asha/            UI screens (Home, Record, Visits, Settings, Supervisor)
public/                       manifest.webmanifest, sw.js, icons
tests/test-extract.ts         acceptance pipeline tests
```

## Out of scope (per spec)

Diagnosis, medicine advice, government portal integration, multi-user login,
languages beyond Hindi/Hinglish/Indian English (dialect synonym files are the
extension point).
