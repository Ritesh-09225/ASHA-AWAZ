import type { VisitRecord } from '@/lib/types';
import { numToHindiWords } from '@/lib/numbers';
import { CATEGORY_LABELS, DANGER_LABELS, IMMUNIZATION_LABELS, REFERRAL_LABELS, SYMPTOM_LABELS } from '@/lib/types';

// Every word the app speaks or shows lives here. Adding a language = adding a
// file that exports this shape and registering it in src/lib/languages/index.ts.
export interface PromptPack {
  readonly code: string;
  readonly name: string;
  readonly ttsLang: string; // BCP-47 for speechSynthesis
  readonly dir: 'ltr';

  askVisit: string; // "बताइए, किसकी विज़िट थी?"
  listeningHint: string;
  pauseAck: string;
  resumeHint: string;
  tooQuiet: string;
  tooNoisy: string;
  notUnderstood: string;
  tapOptionsTitle: string;
  thinking: string;

  whichPart: string; // "क्या गलत है? बोलकर बताइए।"
  unsurePrefix: string; // "मैंने सुना ..."
  dangerBanner: string;
  savedLine: string;
  nextVisit: string;
  restartAck: string;
  correctionAck: string;
  reviewSaveNote: string;

  askName: (name?: string | null) => string;
  askCategory: string;
  askAge: (name?: string | null) => string;
  askReferral: string;
  askVitals: string;
  maxQuestionsNote: string;

  savedWillUpload: string;

  // read-back pieces
  confirmAsk: string; // "सही है?"
  namePart: (n: string) => string;
  agePart: (n: number) => string;
  categoryPart: (c: string, months: number | null, lang?: string) => string;
  monthsPart: (m: number) => string;
  bpPart: (sys: number | null, dia: number | null) => string;
  weightPart: (w: number | null) => string;
  immunizationPart: (items: string[]) => string;
  symptomsPart: (items: string[]) => string;
  referralPart: (r: string) => string;
  villagePart: (v: string) => string;
  nothingRecorded: string;

  // single-field re-reads (after a correction)
  fieldRead: (field: string, rec: VisitRecord) => string;
  fieldLabels: Record<string, string>;

  // on-screen only
  ui: {
    appName: string;
    speak: string;
    todayVisits: string;
    visits: string;
    supervisor: string;
    settings: string;
    langToggle: string;
    stop: string;
    listening: string;
    thinking: string;
    speaking: string;
    tapToEdit: string;
    unsure: string;
    danger: string;
    needsReview: string;
    savedOnPhone: string;
    synced: string;
    willUpload: string;
    replay: string;
    transcript: string;
    worker: string;
    online: string;
    offline: string;
    demo: string;
    deleteAll: string;
    consentTitle: string;
    consentBody: string;
    consentAgree: string;
    consentLater: string;
    prototypeFooter: string;
    next: string;
    noVisits: string;
    filters: string;
    exportCsv: string;
    flaggedOnly: string;
    village: string;
    date: string;
    allVillages: string;
    allDates: string;
    syncNow: string;
  };
}

// ─── Hindi pack (default) ─────────────────────────────────────────────────────

function hiCategoryPart(c: string, months: number | null): string {
  if (c === 'pregnant_woman') {
    const m = months != null ? `${numToHindiWords(months)} महीने की` : '';
    return `${m ? m + ' ' : ''}गर्भवती`;
  }
  if (c === 'newborn') return 'नवजात शिशु';
  if (c === 'child_under_5') return 'छोटा बच्चा';
  if (c === 'adolescent') return 'किशोर';
  return '';
}

function hiBpPart(sys: number | null, dia: number | null): string {
  if (sys == null && dia == null) return '';
  if (dia != null) return `बीपी ${numToHindiWords(sys ?? 0)} बाई ${numToHindiWords(dia)}`;
  return `बीपी ${numToHindiWords(sys ?? 0)}`;
}

export const HI: PromptPack = {
  code: 'hi',
  name: 'हिंदी',
  ttsLang: 'hi-IN',
  dir: 'ltr',

  askVisit: 'बताइए, किसकी विज़िट थी?',
  listeningHint: 'सुन रही हूं… बोलते रहिए।',
  pauseAck: 'ठीक है, मैंने रुक गई। बोलने के लिए फिर दबाइए।',
  resumeHint: 'फिर से बोलिए।',
  tooQuiet: 'आवाज़ बहुत धीमी है, फोन पास लाइए।',
  tooNoisy: 'शोर ज़्यादा है, शांत जगह जाइए।',
  notUnderstood: 'माफ़ कीजिए, सुनाई नहीं दिया। दोबारा बोलिए।',
  tapOptionsTitle: 'नीचे दिए बटन दबाकर चुनिए:',
  thinking: 'समझ रही हूं…',

  whichPart: 'क्या गलत है? बोलकर बताइए।',
  unsurePrefix: 'मैंने सुना',
  dangerBanner: 'यह खतरे का निशान हो सकता है। प्रोटोकॉल के अनुसार एएनएम या पीएचसी को बताइए।',
  savedLine: 'रिकॉर्ड सेव हो गया।',
  nextVisit: 'अगली विज़िट?',
  restartAck: 'ठीक है, फिर से बोलिए।',
  correctionAck: 'ठीक है, बदल दिया।',
  reviewSaveNote: 'कुछ जानकारी बाकी है, इसे समीक्षा के लिए सेव किया गया है।',

  askName: () => 'रोगी का नाम क्या है?',
  askCategory: 'यह विज़िट किसके लिए है? गर्भवती, नवजात, बच्चा या किशोर?',
  askAge: (name) => (name ? `${name} की उम्र क्या है?` : 'उम्र क्या है?'),
  askReferral: 'क्या किसी को रेफर किया? पीएचसी, सीएचसी, अस्पताल या एएनएम?',
  askVitals: 'बीपी या वज़न बताइए।',
  maxQuestionsNote: 'ठीक है, इसे समीक्षा के लिए सेव करती हूं।',

  savedWillUpload: 'फोन में सेव है, नेटवर्क आने पर अपलोड होगा।',

  confirmAsk: 'सही है?',
  namePart: (n) => n,
  agePart: (n) => `उम्र ${numToHindiWords(n)}`,
  categoryPart: (c, months) => hiCategoryPart(c, months),
  monthsPart: (m) => `${numToHindiWords(m)} महीने`,
  bpPart: hiBpPart,
  weightPart: (w) => (w == null ? '' : `वज़न ${numToHindiWords(w)} किलो`),
  immunizationPart: (items) => `टीका ${items.map((i) => IMMUNIZATION_LABELS[i] ?? i).join(', ')} दिया`,
  symptomsPart: (items) => `शिकायत ${items.map((i) => SYMPTOM_LABELS[i] ?? i).join(', ')}`,
  referralPart: (r) => `रेफर किया गया ${REFERRAL_LABELS[r]?.hi ?? r}`,
  villagePart: (v) => `गांव ${v}`,
  nothingRecorded: 'कुछ समझ नहीं आया।',

  fieldRead: (field, rec) => {
    switch (field) {
      case 'patient_name': return rec.patient_name ? `${rec.patient_name}` : '';
      case 'age_years': return rec.age_years != null ? `उम्र ${numToHindiWords(rec.age_years)}` : '';
      case 'category': return hiCategoryPart(rec.category, null);
      case 'pregnancy_months': return rec.pregnancy_months != null ? `${numToHindiWords(rec.pregnancy_months)} महीने` : '';
      case 'bp_systolic':
      case 'bp_diastolic':
      case 'bp': return hiBpPart(rec.bp_systolic, rec.bp_diastolic);
      case 'weight_kg': return rec.weight_kg != null ? `वज़न ${numToHindiWords(rec.weight_kg)} किलो` : '';
      case 'referral_to': return rec.referral_to && rec.referral_to !== 'none' ? `रेफर किया गया ${REFERRAL_LABELS[rec.referral_to]?.hi ?? rec.referral_to}` : 'रेफर नहीं किया';
      case 'village_or_hamlet': return rec.village_or_hamlet ? `गांव ${rec.village_or_hamlet}` : '';
      case 'immunization_given': return rec.immunization_given.length ? `टीका ${rec.immunization_given.map((i) => IMMUNIZATION_LABELS[i] ?? i).join(', ')} दिया` : '';
      case 'symptoms': return rec.symptoms.length ? `शिकायत ${rec.symptoms.map((i) => SYMPTOM_LABELS[i] ?? i).join(', ')}` : '';
      default: return '';
    }
  },
  fieldLabels: {
    patient_name: 'नाम', age_years: 'उम्र', category: 'श्रेणी', pregnancy_months: 'गर्भ के महीने',
    bp: 'बीपी', weight_kg: 'वज़न', referral_to: 'रेफर', village_or_hamlet: 'गांव',
    immunization_given: 'टीका', symptoms: 'शिकायत', danger_signs: 'खतरे के निशान', follow_up_date: 'फॉलो-अप',
  },

  ui: {
    appName: 'आशा आवाज़',
    speak: 'बोलिए',
    todayVisits: 'आज की विज़िट',
    visits: 'विज़िट सूची',
    supervisor: 'सुपरवाइज़र',
    settings: 'सेटिंग्स',
    langToggle: 'भाषा',
    stop: 'रोकें',
    listening: 'सुन रही हूं',
    thinking: 'सोच रही हूं',
    speaking: 'बोल रही हूं',
    tapToEdit: 'छूकर बदलें',
    unsure: 'पक्का नहीं',
    danger: 'खतरे का निशान',
    needsReview: 'समीक्षा चाहिए',
    savedOnPhone: 'फोन पर सेव',
    synced: 'अपलोड हो गया',
    willUpload: 'बाद में अपलोड होगा',
    replay: 'आवाज़ सुनें',
    transcript: 'सुनी गई बात',
    worker: 'कार्यकर्ता',
    online: 'नेटवर्क चालू',
    offline: 'नेटवर्क नहीं',
    demo: 'डेमो',
    deleteAll: 'सारा डेटा मिटाएं',
    consentTitle: 'सहमति',
    consentBody: 'यह ऐप आपकी बोली गई विज़िट की जानकारी सिर्फ आपके फोन में रखता है और बाद में सरकारी रिकॉर्ड के लिए अपलोड करता है। आधार नंबर, फोन नंबर या घर का पता बताने की ज़रूरत नहीं है। क्या आप सहमत हैं?',
    consentAgree: 'सहमत हूं',
    consentLater: 'अभी नहीं',
    prototypeFooter: 'प्रोटोटाइप: असली मरीज़ का डेटा न डालें।',
    next: 'अगली विज़िट',
    noVisits: 'अभी कोई विज़िट नहीं।',
    filters: 'फ़िल्टर',
    exportCsv: 'सीएसवी डाउनलोड',
    flaggedOnly: 'खतरे वाले पहले',
    village: 'गांव',
    date: 'तारीख',
    allVillages: 'सभी गांव',
    allDates: 'सभी तारीख',
    syncNow: 'अब अपलोड करें',
  },
};

// ─── Indian English pack ──────────────────────────────────────────────────────

function enCategoryPart(c: string, months: number | null): string {
  if (c === 'pregnant_woman') {
    return months != null ? `${months} months pregnant` : 'pregnant';
  }
  if (c === 'newborn') return 'newborn baby';
  if (c === 'child_under_5') return 'small child';
  if (c === 'adolescent') return 'adolescent';
  return '';
}

export const EN: PromptPack = {
  code: 'en',
  name: 'English',
  ttsLang: 'en-IN',
  dir: 'ltr',

  askVisit: 'Tell me, whose visit was this?',
  listeningHint: 'Listening… keep speaking.',
  pauseAck: 'Okay, I paused. Tap again to speak.',
  resumeHint: 'Please speak again.',
  tooQuiet: 'Your voice is too low, please bring the phone closer.',
  tooNoisy: 'Too much noise, please move to a quiet place.',
  notUnderstood: 'Sorry, I could not hear. Please say it again.',
  tapOptionsTitle: 'Choose by tapping below:',
  thinking: 'Understanding…',

  whichPart: 'What is wrong? Please tell me.',
  unsurePrefix: 'I heard',
  dangerBanner: 'This may be a danger sign. As per protocol, inform the ANM or PHC.',
  savedLine: 'Record is saved.',
  nextVisit: 'Next visit?',
  restartAck: 'Okay, say it again.',
  correctionAck: 'Okay, I have changed it.',
  reviewSaveNote: 'Some information is missing, saving for review.',

  askName: () => 'What is the patient name?',
  askCategory: 'Who is this visit for? Pregnant, newborn, child or adolescent?',
  askAge: (name) => (name ? `What is ${name}'s age?` : 'What is the age?'),
  askReferral: 'Did you refer anywhere? PHC, CHC, hospital or ANM?',
  askVitals: 'Please tell the BP or weight.',
  maxQuestionsNote: 'Okay, saving this for review.',

  savedWillUpload: 'Saved on phone, will upload later.',

  confirmAsk: 'Is this correct?',
  namePart: (n) => n,
  agePart: (n) => `age ${n}`,
  categoryPart: (c, months) => enCategoryPart(c, months),
  monthsPart: (m) => `${m} months`,
  bpPart: (sys, dia) => (dia != null ? `BP ${sys ?? 0} by ${dia}` : sys != null ? `BP ${sys}` : ''),
  weightPart: (w) => `weight ${w} kilos`,
  immunizationPart: (items) => `given ${items.join(', ')}`,
  symptomsPart: (items) => `symptoms ${items.join(', ')}`,
  referralPart: (r) => `referred to ${REFERRAL_LABELS[r]?.en ?? r}`,
  villagePart: (v) => `village ${v}`,
  nothingRecorded: 'I could not understand anything.',

  fieldRead: (field, rec) => {
    switch (field) {
      case 'patient_name': return rec.patient_name ?? '';
      case 'age_years': return rec.age_years != null ? `age ${rec.age_years}` : '';
      case 'category': return enCategoryPart(rec.category, null);
      case 'pregnancy_months': return rec.pregnancy_months != null ? `${rec.pregnancy_months} months` : '';
      case 'bp_systolic':
      case 'bp_diastolic':
      case 'bp': return rec.bp_systolic != null ? `BP ${rec.bp_systolic}${rec.bp_diastolic != null ? ' by ' + rec.bp_diastolic : ''}` : '';
      case 'weight_kg': return rec.weight_kg != null ? `weight ${rec.weight_kg} kilos` : '';
      case 'referral_to': return rec.referral_to && rec.referral_to !== 'none' ? `referred to ${REFERRAL_LABELS[rec.referral_to]?.en ?? rec.referral_to}` : 'no referral';
      case 'village_or_hamlet': return rec.village_or_hamlet ? `village ${rec.village_or_hamlet}` : '';
      case 'immunization_given': return rec.immunization_given.length ? `given ${rec.immunization_given.join(', ')}` : '';
      case 'symptoms': return rec.symptoms.length ? `symptoms ${rec.symptoms.join(', ')}` : '';
      default: return '';
    }
  },
  fieldLabels: {
    patient_name: 'Name', age_years: 'Age', category: 'Category', pregnancy_months: 'Pregnancy months',
    bp: 'BP', weight_kg: 'Weight', referral_to: 'Referral', village_or_hamlet: 'Village',
    immunization_given: 'Immunization', symptoms: 'Symptoms', danger_signs: 'Danger signs', follow_up_date: 'Follow-up',
  },

  ui: {
    appName: 'ASHA Awaaz',
    speak: 'Speak',
    todayVisits: "Today's visits",
    visits: 'Visits',
    supervisor: 'Supervisor',
    settings: 'Settings',
    langToggle: 'Language',
    stop: 'Stop',
    listening: 'Listening',
    thinking: 'Thinking',
    speaking: 'Speaking',
    tapToEdit: 'Tap to edit',
    unsure: 'Not sure',
    danger: 'Danger sign',
    needsReview: 'Needs review',
    savedOnPhone: 'Saved on phone',
    synced: 'Uploaded',
    willUpload: 'Will upload later',
    replay: 'Play audio',
    transcript: 'Transcript',
    worker: 'Worker',
    online: 'Online',
    offline: 'Offline',
    demo: 'Demo',
    deleteAll: 'Delete all data',
    consentTitle: 'Consent',
    consentBody: 'This app keeps your spoken visit details on your phone only and uploads them later for records. You never need to say Aadhaar number, phone number or home address. Do you agree?',
    consentAgree: 'I agree',
    consentLater: 'Not now',
    prototypeFooter: 'Prototype: not for real patient data.',
    next: 'Next visit',
    noVisits: 'No visits yet.',
    filters: 'Filters',
    exportCsv: 'Export CSV',
    flaggedOnly: 'Danger flags first',
    village: 'Village',
    date: 'Date',
    allVillages: 'All villages',
    allDates: 'All dates',
    syncNow: 'Sync now',
  },
};

export function readBackBody(pack: PromptPack, rec: VisitRecord): string {
  const parts: string[] = [];
  if (rec.patient_name) parts.push(pack.namePart(rec.patient_name));
  const cat = pack.categoryPart(rec.category, rec.pregnancy_months);
  if (cat) parts.push(cat);
  else if (rec.pregnancy_months != null) parts.push(pack.monthsPart(rec.pregnancy_months));
  if (rec.age_years != null && rec.category !== 'pregnant_woman') parts.push(pack.agePart(rec.age_years));
  const bp = pack.bpPart(rec.bp_systolic, rec.bp_diastolic);
  if (bp) parts.push(bp);
  if (rec.weight_kg != null) parts.push(pack.weightPart(rec.weight_kg));
  if (rec.immunization_given.length) parts.push(pack.immunizationPart(rec.immunization_given));
  if (rec.symptoms.length && rec.category !== 'pregnant_woman') parts.push(pack.symptomsPart(rec.symptoms));
  if (rec.referral_to && rec.referral_to !== 'none') parts.push(pack.referralPart(rec.referral_to));
  if (rec.village_or_hamlet) parts.push(pack.villagePart(rec.village_or_hamlet));
  return parts.join('. ');
}

export function readBackSummary(pack: PromptPack, rec: VisitRecord): string {
  const body = readBackBody(pack, rec);
  if (!body) return pack.nothingRecorded + ' ' + pack.confirmAsk;
  return body + '. ' + pack.confirmAsk;
}

export function readBackUnsure(pack: PromptPack, rec: VisitRecord, unsureFields: string[]): string {
  const parts: string[] = [];
  for (const f of unsureFields) {
    const read = pack.fieldRead(f, rec);
    if (read) parts.push(`${pack.unsurePrefix} ${read}`);
  }
  return parts.join('. ') + '. ' + pack.confirmAsk;
}
