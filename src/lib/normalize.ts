// ─── Normalization dictionary + text pipeline ─────────────────────────────────
// Converts spoken variants (बीपी, bp, पीएचसी, phc, पेट से, उम्मीद से, …) and
// dialect synonym phrases into canonical uppercase tokens the extractor can match.
//
// NOTE: JavaScript \b is ASCII-only, so Devanagari alternatives use
// script-aware lookarounds via the `w()` helper below.

import { dialectPhraseMap } from '@/lib/languages';

export const CANON = {
  BP: 'BP', WEIGHT: 'WEIGHT', AGE: 'AGE', MONTH: 'MONTH', YEAR: 'YEAR', KG: 'KG',
  PREGNANT: 'PREGNANT', NEWBORN: 'NEWBORN', CHILD: 'CHILD', ADOLESCENT: 'ADOLESCENT',
  FEVER: 'FEVER', FAST_BREATHING: 'FASTBREATHING', BLEEDING: 'BLEEDING',
  HEADACHE: 'HEADACHE', BLURRED: 'BLURRED', NOT_FEEDING: 'NOTFEEDING',
  DIARRHOEA: 'DIARRHOEA', VOMITING: 'VOMITING', COUGH: 'COUGH', COLD: 'COLD',
  WEAKNESS: 'WEAKNESS', DIZZY: 'DIZZY', SWELLING: 'SWELLING', ABDOMINAL_PAIN: 'ABDPAIN',
  REFER: 'REFER', GIVEN: 'GIVEN', VACCINE: 'VACCINE', DAYS: 'DAYS', FROM: 'FROM',
  NAME: 'NAME', PHC: 'PHC', CHC: 'CHC', ANM: 'ANM', HOSPITAL: 'HOSPITAL', VILLAGE: 'VILLAGE',
  POLIO: 'V_POLIO', BCG: 'V_BCG', MEASLES: 'V_MEASLES', DPT: 'V_DPT', TT: 'V_TT',
  HEPATITIS: 'V_HEP', ROTAVIRUS: 'V_ROTA', VITAMIN_A: 'V_VITA', PENTA: 'V_PENTA',
  BY: 'BY', SEVERE: 'SEVERE', YES: 'YES', NO: 'NO', AGAIN: 'AGAIN', STOP: 'STOP',
} as const;

const DEVA = '\u0900-\u097F';
const BOUND = `(?<![A-Za-z${DEVA}])(?:%ALT%)(?![A-Za-z${DEVA}])`;

/** build a boundary-safe regex for mixed Latin/Devanagari alternatives */
function w(alt: string, flags = 'gi'): RegExp {
  return new RegExp(BOUND.replace('%ALT%', alt), flags);
}

const RULES: Array<[RegExp, string]> = [
  // fillers / noise
  [w('are|yaani|matlab|like|actually|basically|i mean|अरे|यानी|मतलब'), ' '],
  // vitals
  [w('b\\.?p\\.?|blood\\s*pressure|बी\\.?पी\\.?|ब्लड\\s*प्रेशर|ब्लडप्रेशर'), ` ${CANON.BP} `],
  [w('weight|wajan|vajan|वज़न|वजन|वज़ना'), ` ${CANON.WEIGHT} `],
  [w('age|umar|umr|उम्र|उमर'), ` ${CANON.AGE} `],
  [w('months?|mahine|mahina|महीने|महीना|महीनों'), ` ${CANON.MONTH} `],
  [w('years?|saal|साल|वर्ष'), ` ${CANON.YEAR} `],
  [w('kilos?|kgs?|kg|किलो|किलोग्राम'), ` ${CANON.KG} `],
  [w('days?|din|दिन'), ` ${CANON.DAYS} `],
  [w('name|naam|नाम'), ` ${CANON.NAME} `],
  [w('village|gaon|गांव|गाँव|ग्राम'), ` ${CANON.VILLAGE} `],
  // categories
  [w('pregnant|pregnancy|garbhwati|garbhavati|pregnant-lady|गर्भवती|गर्भावस्था|पेट\\s*से|उम्मीद\\s*से|प्रेगनेंट|प्रेगनेसी'), ` ${CANON.PREGNANT} `],
  [w('new\\s*born|newborn|navjaat|nav\\s*jat|नवजात|नवजात\\s*शिशु|शिशु|नवजा'), ` ${CANON.NEWBORN} `],
  [w('child|children|kid|baby|bachcha|bachche|bachchi|बच्चा|बच्चे|बच्ची|बच्चों|बालक'), ` ${CANON.CHILD} `],
  [w('adolescent|teenager|kishor|किशोर|किशोरी'), ` ${CANON.ADOLESCENT} `],
  // referrals
  [w('p\\.?h\\.?c\\.?|पी\\.?एच\\.?सी\\.?|प्राथमिक\\s*स्वास्थ्य\\s*केंद्र'), ` ${CANON.PHC} `],
  [w('c\\.?h\\.?c\\.?|सी\\.?एच\\.?सी\\.?|सामुदायिक\\s*स्वास्थ्य\\s*केंद्र'), ` ${CANON.CHC} `],
  [w('a\\.?n\\.?m\\.?|ए\\.?एन\\.?एम\\.?'), ` ${CANON.ANM} `],
  [w('hospital|hosp|अस्पताल'), ` ${CANON.HOSPITAL} `],
  [w('refer|referred|referral|रेफर|रेफ़र|भेजा|भेज\\s*दिया|भेजा\\s*गया'), ` ${CANON.REFER} `],
  // symptoms
  [w('fever|bukhar|bukhaar|fevar|बुखार|बुख़ार|ताप'), ` ${CANON.FEVER} `],
  [w('fast\\s*breathing|breathing\\s*fast|saans\\s*tez(\\s*chal)?|सांस\\s*तेज|सांस\\s*तेज़|सांस\\s*फूल|दम\\s*तेज'), ` ${CANON.FAST_BREATHING} `],
  [w('bleeding|khoon\\s*(aa)?|खून|ख़ून|रक्तस्राव|खून\\s*आ'), ` ${CANON.BLEEDING} `],
  [w('(severe\\s*)?headache|sir\\s*(mein\\s*)?dard|sirdard|सिरदर्द|सिर\\s*दर्द|सिर\\s*में\\s*दर्द'), ` ${CANON.HEADACHE} `],
  [w('severe|bahut\\s*tej|बहुत\\s*तेज़'), ` ${CANON.SEVERE} `],
  [w('blurred|dhundhla|dhundhala|धुंधला|धुँधला|धुंधले|धुंधला\\s*दिख'), ` ${CANON.BLURRED} `],
  [w('not\\s*feeding|refusing\\s*feed|doodh\\s*nahi(n)?|dudh\\s*nahi(n)?|दूध\\s*नहीं|दूध\\s*ना|स्तनपान\\s*नहीं'), ` ${CANON.NOT_FEEDING} `],
  [w('diarrhoea|diarrhea|loose\\s*motions?|दस्त|पतले\\s*दस्त'), ` ${CANON.DIARRHOEA} `],
  [w('vomit(ing)?|ulti|उल्टी|उलटी'), ` ${CANON.VOMITING} `],
  [w('cough|khaansi|khansi|खांसी|खाँसी'), ` ${CANON.COUGH} `],
  [w('cold|sardi|zukam|ज़ुकाम|सर्दी|जुकाम'), ` ${CANON.COLD} `],
  [w('weakness|kamzori|kamjori|कमजोरी|कमज़ोरी'), ` ${CANON.WEAKNESS} `],
  [w('dizzy|chakkar|चक्कर'), ` ${CANON.DIZZY} `],
  [w('swelling|sujan|सूजन|सुजन'), ` ${CANON.SWELLING} `],
  [w('abdominal\\s*pain|pet\\s*dard|पेट\\s*दर्द|पेट\\s*में\\s*दर्द'), ` ${CANON.ABDOMINAL_PAIN} `],
  // immunization
  [w('polio|पोलियो'), ` ${CANON.POLIO} `],
  [w('bcg|बीसीजी'), ` ${CANON.BCG} `],
  [w('measles|khasra|khasre|खसरा|खसरे'), ` ${CANON.MEASLES} `],
  [w('dpt|डीपीटी|डी\\.?पी\\.?टी'), ` ${CANON.DPT} `],
  [w('tt|टीटी|टी\\.?टी|tetanus'), ` ${CANON.TT} `],
  [w('hepatitis|हेपेटाइटिस'), ` ${CANON.HEPATITIS} `],
  [w('rotavirus|rota|रोटा'), ` ${CANON.ROTAVIRUS} `],
  [w('vitamin\\s*a|विटामिन\\s*ए'), ` ${CANON.VITAMIN_A} `],
  [w('penta|पेंटा'), ` ${CANON.PENTA} `],
  [w('vaccine|vaccination|tika|teeke|टीका|टीके|टीकाकरण|दवा\\s*(दी|दिया|दें)|दवा'), ` ${CANON.VACCINE} `],
  [w('given|gave|diya|dii|di|lagaya|laga|दिया|दी|लगाया|लगा'), ` ${CANON.GIVEN} `],
  // FROM must come after pregnancy phrases ("पेट से", "उम्मीद से") and symptoms
  [w('from|se|से'), ` ${CANON.FROM} `],
  // connectives / control
  [w('by|बाई|बाय|upon', 'gi'), ` ${CANON.BY} `],
  [w('haan(ji)?|han|ha|sahi(\\s*hai)?|theek|thik|हां|हाँ|हांजी|हाँजी|सही|ठीक|yes|yeah|ok|okay|correct|ho\\s*gaya'), ` ${CANON.YES} `],
  [w('nahi(n)?|na|galat|गलत|नहीं|ना|no|wrong'), ` ${CANON.NO} `],
  [w('dobara|phir\\s*se|phirse|फिर\\s*से|दोबारा|again|restart|शुरू\\s*से'), ` ${CANON.AGAIN} `],
  [w('rukije|rukiye|ruko|रुकिए|रुको|रुक\\s*जाओ|रुक|stop|wait'), ` ${CANON.STOP} `],
  // slashes as BY (after word rules)
  [/\//g, ` ${CANON.BY} `],
  // danda / punctuation
  [/[^\u0900-\u097FA-Za-z0-9_\s.\-]/g, ' '],
  [/[।॥,]/g, ' '],
];

function applySynonymPhrases(text: string, map: Map<string, string>): string {
  let out = ` ${text} `;
  for (const [phrase, canonical] of map) {
    if (out.includes(phrase)) out = out.split(phrase).join(` ${canonical} `);
  }
  return out;
}

export interface NormalizedText {
  normalized: string; // canonical token stream with uppercase markers
  tokens: string[];
  original: string;
}

export function normalizeText(raw: string, opts: { extraSynonyms?: Map<string, string> } = {}): NormalizedText {
  let text = ' ' + raw.toLowerCase() + ' ';
  const synMap = opts.extraSynonyms ?? dialectPhraseMap();
  text = applySynonymPhrases(text, synMap);
  for (const [re, rep] of RULES) text = text.replace(re, rep);
  text = text.replace(/\s+/g, ' ').trim();
  const tokens = text.split(' ').filter(Boolean);
  return { normalized: text, tokens, original: raw };
}

export const SYNONYM_VARIANTS: Record<string, string[]> = {
  // exposed for tests / dialect packs
  BP: ['बीपी', 'bp', 'blood pressure'],
  PHC: ['पीएचसी', 'phc'],
  pregnant_woman: ['पेट से', 'उम्मीद से', 'pregnant', 'गर्भवती'],
  '160/100': ['एक सौ साठ बाई सौ', '160 by 100'],
};
