// ─── Two-way number engine: Hindi/Hinglish/English words ↔ digits ─────────────
// Handles डेढ़, ढाई, सवा, साढ़े, पौने, "एक सौ साठ", "160 by 100", "one fifty"…

const HI_UNITS: Record<string, number> = {
  'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15, 'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19, 'बीस': 20,
  'इक्कीस': 21, 'बाईस': 22, 'तेईस': 23, 'चौबीस': 24, 'पच्चीस': 25, 'छब्बीस': 26, 'सत्ताईस': 27, 'अट्ठाईस': 28, 'उनतीस': 29, 'तीस': 30,
  'इकतीस': 31, 'बत्तीस': 32, 'तैंतीस': 33, 'चौंतीस': 34, 'पैंतीस': 35, 'छत्तीस': 36, 'सैंतीस': 37, 'अड़तीस': 38, 'उनतालीस': 39, 'चालीस': 40,
  'इकतालीस': 41, 'बयालीस': 42, 'तैंतालीस': 43, 'चवालीस': 44, 'पैंतालीस': 45, 'छियालीस': 46, 'सैंतालीस': 47, 'अड़तालीस': 48, 'उनचास': 49, 'पचास': 50,
  'इक्यावन': 51, 'बावन': 52, 'तिरपन': 53, 'चौवन': 54, 'पचपन': 55, 'छप्पन': 56, 'सत्तावन': 57, 'अट्ठावन': 58, 'उनसठ': 59, 'साठ': 60,
  'इकसठ': 61, 'बासठ': 62, 'तिरसठ': 63, 'चौंसठ': 64, 'पैंसठ': 65, 'छियासठ': 66, 'सड़सठ': 67, 'अड़सठ': 68, 'उनहत्तर': 69, 'सत्तर': 70,
  'इकहत्तर': 71, 'बहत्तर': 72, 'तिहत्तर': 73, 'चौहत्तर': 74, 'पचहत्तर': 75, 'छिहत्तर': 76, 'सतहत्तर': 77, 'अठहत्तर': 78, 'उन्यासी': 79, 'अस्सी': 80,
  'इक्यासी': 81, 'बयासी': 82, 'तिरासी': 83, 'चौरासी': 84, 'पचासी': 85, 'छियासी': 86, 'सत्तासी': 87, 'अट्ठासी': 88, 'नवासी': 89, 'नब्बे': 90,
  'इक्यानवे': 91, 'बानवे': 92, 'तिरानवे': 93, 'चौरानवे': 94, 'पचानवे': 95, 'छियानवे': 96, 'सत्तानवे': 97, 'अट्ठानवे': 98, 'निन्यानवे': 99,
};

const HI_MULTIPLIER: Record<string, number> = { 'सौ': 100, 'हज़ार': 1000, 'हजार': 1000 };
const HI_FRACTION: Record<string, number> = { 'सवा': 0.25, 'साढ़े': 0.5, 'डेढ़': 1.5, 'देढ़': 1.5, 'ढाई': 2.5, 'पौने': -0.25 };

// common romanized (Hinglish) spellings
const EN_UNITS: Record<string, number> = {
  zero: 0, one: 1, won: 1, two: 2, three: 3, four: 4, five: 5,
  ek: 1, ik: 1, do: 2, dho: 2, teen: 3, tin: 3, char: 4, chaar: 4, char_: 4, paanch: 5, panch: 5, pach: 5,
  chhe: 6, chah: 6, che: 6, six: 6, saat: 7, sat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9, das: 10, dus: 10, ten: 10,
  gyarah: 11, eleven: 11, baarah: 12, barah: 12, twelve: 12, terah: 13, tera: 13, thirteen: 13, chaudah: 14, chauda: 14, fourteen: 14,
  pandrah: 15, pandra: 15, fifteen: 15, solah: 16, sola: 16, sixteen: 16, satrah: 17, satra: 17, seventeen: 17,
  atharah: 18, athara: 18, eighteen: 18, unnees: 19, unnis: 19, nineteen: 19, bees: 20, twenty: 20,
  ikkees: 21, baees: 22, baais: 22, teintees: 23, teis: 23, chaubees: 24, pachees: 25, pachchees: 25, chhabbees: 26,
  sattaees: 27, adhtees: 28, unatees: 29, tees: 30, thirty: 30, iktees: 31, battees: 32, paintees: 35, chhattis: 36, chatis: 36,
  untaalis: 39, chaalis: 40, fourty: 40, iktaalis: 41, bayalis: 42, chvaalis: 44, paintaalis: 45, unchaas: 49,
  pachas: 50, pachaas: 50, fifty: 50, ikyaavan: 51, baavan: 52, tirpan: 53, chaurvan: 54, pachpan: 55, chhappan: 56,
  sattaavan: 57, unsath: 59, saath: 60, sath: 60, saith: 60, sixty: 60, ikasath: 61, basath: 62, tirasath: 63, chausath: 64,
  painsath: 65, chhiyasath: 66, sadsath: 67, adsath: 68, unhatar: 69, sattar: 70, satar: 70, seventy: 70, ikhattar: 71,
  bahattar: 72, pachattar: 75, unyaasi: 79, assi: 80, asi: 80, eighty: 80, ikyaasi: 81, bayaasi: 82, pachaasi: 85,
  navaasi: 89, nabbe: 90, nabbl: 90, nabbey: 90, ninety: 90, ikyaanve: 91, baanve: 92, chauraanve: 94, pachaanve: 95,
};

const EN_MULTIPLIER: Record<string, number> = { sau: 100, hundred: 100, thousand: 1000, hazaar: 1000, hazar: 1000 };
const EN_FRACTION: Record<string, number> = { sava: 0.25, sawa: 0.25, sadhe: 0.5, sade: 0.5, dedh: 1.5, dhai: 2.5, dhaai: 2.5, paune: -0.25 };

export interface ParsedNumber {
  value: number;
  end: number; // index in token array after the consumed number
}

/**
 * Parse a number starting at token index i.
 * Understands: digits ("150", "4.25"), Hindi words ("एक सौ साठ", "चार"),
 * fractions ("सवा चार", "डेढ़"), digit-by-digit ("one five zero" / "1 5 0"),
 * unit+tens patterns ("one fifty" -> 150, "do sau" -> 200).
 */
export function parseNumberAt(tokens: string[], i: number): ParsedNumber | null {
  if (i >= tokens.length) return null;
  const t0 = tokens[i];

  // plain numeric token (may contain decimal point, commas)
  const numeric = t0.replace(/[,]/g, '');
  if (/^\d+(\.\d+)?$/.test(numeric)) {
    // digit-by-digit sequence like "1 5 0" (each token a single digit)
    if (/^\d$/.test(numeric)) {
      const digits: string[] = [numeric];
      let j = i + 1;
      while (j < tokens.length && (/^\d$/.test(tokens[j]) || SINGLE_DIGIT_WORDS.has(tokens[j]))) {
        digits.push(/^\d$/.test(tokens[j]) ? tokens[j] : String(SINGLE_DIGIT_WORDS.get(tokens[j])));
        j++;
        if (digits.length >= 3) break;
      }
      if (digits.length >= 2) return { value: parseInt(digits.join(''), 10), end: j };
      // single digit followed by a tens word: "one fifty" -> 150, "two forty" -> 240
      if (j < tokens.length) {
        const tens = lookupWord(tokens[j]);
        if (tens !== null && tens % 10 === 0 && tens >= 20) {
          return { value: parseInt(numeric, 10) * 100 + tens, end: j + 1 };
        }
      }
      return { value: parseInt(numeric, 10), end: i + 1 };
    }
    return { value: parseFloat(numeric), end: i + 1 };
  }

  // word-based number
  let result = 0;
  let current = 0;
  let fraction = 0;
  let consumed = 0;
  let standaloneFraction: number | null = null;
  let j = i;

  while (j < tokens.length) {
    const w = tokens[j];
    if (HI_FRACTION[w] !== undefined || EN_FRACTION[w] !== undefined) {
      const f = HI_FRACTION[w] ?? EN_FRACTION[w];
      if (f === 1.5 || f === 2.5) { standaloneFraction = f; consumed = j - i + 1; j++; continue; }
      fraction = f;
      consumed = j - i + 1;
      j++;
      continue;
    }
    const mult = HI_MULTIPLIER[w] ?? EN_MULTIPLIER[w];
    if (mult !== undefined) {
      current = (current || 1) * mult;
      result += current;
      current = 0;
      consumed = j - i + 1;
      j++;
      continue;
    }
    const v = lookupWord(w);
    if (v === null) break;
    current += v;
    consumed = j - i + 1;
    j++;
    // "one fifty" / "do paanch" spoken digit+tens (BP style): 1×100 + 50 = 150
    if (consumed === 1 && current >= 1 && current <= 9) {
      const nxt = tokens[j];
      const nv = nxt ? lookupWord(nxt) : null;
      if (nv !== null && nv >= 20 && nv % 10 === 0) return { value: current * 100 + nv, end: j + 1 };
    }
  }

  let value = result + current;
  if (value === 0 && standaloneFraction !== null) return { value: standaloneFraction, end: i + (consumed || 1) };
  if (consumed === 0) return null;
  if (value === 0 && standaloneFraction === null) return null;
  if (fraction !== 0 && value !== 0) {
    value = fraction > 0 ? value + fraction : value + fraction; // पौने चार = 3.75
    if (fraction < 0) value = Math.max(value, 0);
  }
  // सौ alone = 100
  return { value, end: j };
}

const SINGLE_DIGIT_WORDS = new Map<string, number>([
  ['0', 0], ['1', 1], ['2', 2], ['3', 3], ['4', 4], ['5', 5], ['6', 6], ['7', 7], ['8', 8], ['9', 9],
  ['zero', 0], ['one', 1], ['two', 2], ['three', 3], ['four', 4], ['five', 5], ['six', 6], ['seven', 7], ['eight', 8], ['nine', 9],
  ['शून्य', 0], ['एक', 1], ['दो', 2], ['तीन', 3], ['चार', 4], ['पांच', 5], ['छह', 6], ['सात', 7], ['आठ', 8], ['नौ', 9],
]);

function lookupWord(w: string): number | null {
  if (HI_UNITS[w] !== undefined) return HI_UNITS[w];
  if (EN_UNITS[w] !== undefined) return EN_UNITS[w];
  return null;
}

// ─── digits → words (for read-back) ──────────────────────────────────────────

const HI_WORDS_0_99 = [
  'शून्य', 'एक', 'दो', 'तीन', 'चार', 'पांच', 'छह', 'सात', 'आठ', 'नौ',
  'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस',
  'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस',
  'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस',
  'चालीस', 'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास',
  'पचास', 'इक्यावन', 'बावन', 'तिरपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ',
  'साठ', 'इकसठ', 'बासठ', 'तिरसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर',
  'सत्तर', 'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उन्यासी',
  'अस्सी', 'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अट्ठासी', 'नवासी',
  'नब्बे', 'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे',
];

/** 150 -> "एक सौ पचास", 100 -> "एक सौ", 4.25 -> "चार बिंदु दो पांच" */
export function numToHindiWords(n: number): string {
  if (!isFinite(n)) return '';
  const intPart = Math.floor(Math.abs(n));
  const dec = Math.abs(n) - intPart;
  let out = intToHindi(intPart);
  if (dec > 0) {
    const digits = String(Math.round(dec * 100)).replace(/0+$/, '') || '0';
    out += ' बिंदु ' + digits.split('').map((d) => HI_WORDS_0_99[parseInt(d, 10)]).join(' ');
  }
  if (n < 0) out = 'माइनस ' + out;
  return out;
}

function intToHindi(n: number): string {
  if (n === 0) return 'शून्य';
  const parts: string[] = [];
  const thousands = Math.floor(n / 1000);
  const hundreds = Math.floor((n % 1000) / 100);
  const rest = n % 100;
  if (thousands) parts.push(`${intToHindi(thousands)} हज़ार`);
  if (hundreds) parts.push(`${HI_WORDS_0_99[hundreds]} सौ`);
  if (rest) parts.push(HI_WORDS_0_99[rest]);
  return parts.join(' ');
}

const EN_WORDS_0_19 = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

export function numToEnglishWords(n: number): string {
  const intPart = Math.floor(Math.abs(n));
  const dec = Math.abs(n) - intPart;
  let out = '';
  if (intPart >= 100) {
    out += `${EN_WORDS_0_19[Math.floor(intPart / 100)]} hundred`;
    const rest = intPart % 100;
    if (rest) out += ' ' + under100(rest);
  } else out = under100(intPart);
  if (dec > 0) {
    const digits = String(Math.round(dec * 100)).replace(/0+$/, '') || '0';
    out += ' point ' + digits.split('').map((d) => EN_WORDS_0_19[parseInt(d, 10)]).join(' ');
  }
  return out;
  function under100(x: number): string {
    if (x < 20) return EN_WORDS_0_19[x];
    const t = Math.floor(x / 10);
    const u = x % 10;
    return EN_TENS[t] + (u ? ' ' + EN_WORDS_0_19[u] : '');
  }
}
