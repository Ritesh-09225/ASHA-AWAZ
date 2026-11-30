// ─── Approximate Devanagari → Latin transliteration ─────────────────────────
// Used ONLY for fuzzy matching (village names), never for display: names are
// never "corrected" to dictionary words. Good enough for "रामपुर" → "ramapur"
// to fuzzy-match "Rampur" in the seed village list.

const CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l', '़': '',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'फ़': 'f',
  'ड़': 'r', 'ढ़': 'rh', 'ृ': 'ri', 'ॄ': 'ri',
};

const VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'अं': 'an', 'ऋ': 'ri',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', 'ः': '',
  'ॅ': '', 'ॉ': 'o',
};

/** Approximate Devanagari → Latin. Latin input passes through unchanged. */
export function translit(word: string): string {
  if (!/[\u0900-\u097F]/.test(word)) return word.toLowerCase();
  let out = '';
  for (const ch of word) {
    if (CONSONANTS[ch] !== undefined) { out += CONSONANTS[ch]; continue; }
    if (VOWELS[ch] !== undefined) { out += VOWELS[ch]; continue; }
    if (/[\u0900-\u097F]/.test(ch)) out += ''; // virama / nukta / misc → skip
    else out += ch.toLowerCase();
  }
  // collapse doubled letters produced by anusvara mapping ("rammun" → "ramun")
  return out.replace(/(.)\1+/g, '$1');
}
