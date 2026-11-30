// Acceptance tests for the rule-based extraction pipeline (spec tests 1-3, 5)
// Run: bun run tests/test-extract.ts
import { ruleExtract, extractName } from '@/lib/extract/rules';
import { computeFlags } from '@/lib/flags';
import { parseNumberAt, numToHindiWords } from '@/lib/numbers';
import { normalizeText } from '@/lib/normalize';
import { detectLang } from '@/lib/languages';
import { DEFAULT_SETTINGS, type FlagThresholds } from '@/lib/types';

const T: FlagThresholds = DEFAULT_SETTINGS.thresholds;
let pass = 0, fail = 0;
function eq(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log(`  ok  ${label}`); }
  else { fail++; console.log(`FAIL  ${label}\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`); }
}

const villages = ['Rampur', 'Kishanganj', 'Bhagwanpur', 'Salempur', 'Devgarh', 'Chandpur', 'Naya Tola', 'Pipra'];

console.log('— Test 1: Sunita pregnant 7 months BP 150/100 PHC —');
const r1 = ruleExtract('Sunita, saat mahine ki pregnant, BP 150 by 100 tha, PHC refer kiya.', villages);
eq('patient_name', r1.fields.patient_name, 'Sunita');
eq('category', r1.fields.category, 'pregnant_woman');
eq('pregnancy_months', r1.fields.pregnancy_months, 7);
eq('bp_systolic', r1.fields.bp_systolic, 150);
eq('bp_diastolic', r1.fields.bp_diastolic, 100);
eq('referral_to', r1.fields.referral_to, 'PHC');
const f1 = computeFlags({ ...r1.fields, danger_signs: [] } as never, T);
eq('flagged', f1.flagged, true);
eq('flag reason', f1.reasons, ['high_bp']);

console.log('— Test 2: रीना का बच्चा, पोलियो की दवा, वज़न चार किलो —');
const r2 = ruleExtract('रीना का बच्चा, दो महीने का, पोलियो की दवा दी, वज़न चार किलो।', villages);
eq('patient_name', r2.fields.patient_name, 'रीना');
eq('category', r2.fields.category, 'newborn');
eq('immunization', r2.fields.immunization_given, ['polio']);
eq('weight_kg', r2.fields.weight_kg, 4);

console.log('— Test 3: Kamla fever + fast breathing —');
const r3 = ruleExtract('Kamla ko teen din se bukhar hai, bachche ko saans tez chal rahi hai.', villages);
eq('patient_name', r3.fields.patient_name, 'Kamla');
eq('symptoms', r3.fields.symptoms, ['fever', 'fast_breathing']);
eq('category', r3.fields.category, 'child_under_5');
const f3 = computeFlags({ ...r3.fields, danger_signs: [] } as never, T);
eq('flagged', f3.flagged, true);
eq('flag reason', f3.reasons, ['child_fever_fast_breathing']);

console.log('— Hindi number words / fractions —');
const n = (s: string) => { const nt = normalizeText(s); return parseNumberAt(nt.tokens, 0)?.value; };
eq('एक सौ साठ', n('एक सौ साठ'), 160);
eq('एक सौ साठ बाई सौ → then 100', (() => { const nt = normalizeText('एक सौ साठ बाई सौ'); const p = parseNumberAt(nt.tokens, 0); return p && parseNumberAt(nt.tokens, p.end + 1)?.value; })(), 100);
eq('डेढ़', n('डेढ़'), 1.5);
eq('ढाई', n('ढाई'), 2.5);
eq('सवा चार', n('सवा चार'), 4.25);
eq('साढ़े चार', n('साढ़े चार'), 4.5);
eq('नब्बे', n('नब्बे'), 90);
eq('150 by 100', n('150 by 100'), 150);
eq('word "one fifty"', n('one fifty'), 150);
eq('readback 150', numToHindiWords(150), 'एक सौ पचास');
eq('readback 90', numToHindiWords(90), 'नब्बे');
eq('readback 4.25', numToHindiWords(4.25), 'चार बिंदु दो पांच');

console.log('— Normalization dictionary —');
eq('बीपी→BP', normalizeText('बीपी एक सौ साठ बाई सौ').tokens.includes('BP'), true);
eq('पीएचसी→PHC', normalizeText('पीएचसी refer').tokens.includes('PHC'), true);
eq('पेट से→PREGNANT', normalizeText('वो पेट से है').tokens.includes('PREGNANT'), true);
eq('उम्मीद से→PREGNANT', normalizeText('उम्मीद से सात महीने').tokens.includes('PREGNANT'), true);

console.log('— Bhojpuri / Awadhi synonyms —');
const rb = ruleExtract('सुनीता पेट से बा, वजन बा चार किलो', villages);
eq('bhojpuri pregnant name', rb.fields.patient_name, 'सुनीता');
eq('bhojpuri category', rb.fields.category, 'pregnant_woman');
eq('bhojpuri weight', rb.fields.weight_kg, 4);
const ra = ruleExtract('गीता गरभिन बा सात महीने', villages);
eq('awadhi category', ra.fields.category, 'pregnant_woman');
eq('awadhi months', ra.fields.pregnancy_months, 7);

console.log('— Village fuzzy match —');
const rv = ruleExtract('आज रामपुर गांव में विज़िट, BP 120 by 80', villages);
eq('village devanagari→latin', rv.fields.village_or_hamlet, 'Rampur');
const rv2 = ruleExtract('visit in rampr gaon today', villages);
eq('village typo fuzzy', rv2.fields.village_or_hamlet, 'Rampur');

console.log('— Language detection —');
eq('hinglish', detectLang('Sunita saat mahine ki pregnant'), 'hinglish');
eq('hindi', detectLang('सुनीता सात महीने की गर्भवती'), 'hi');
eq('english', detectLang('Kamla has fever since three days'), 'en');

console.log('— Name safety (never dictionary-corrected) —');
eq('devanagari name kept', extractName('मालती की विज़िट').name, 'मालती');
eq('hinglish name kept', extractName('Jhumpa ki visit').name, 'Jhumpa');


console.log('— Regression: name confidence with measure words —');
const rn = ruleExtract('सुनीता सात महीने की गर्भवती, बीपी एक सौ चालीस बाई नब्बे', villages);
eq('name not measure word', rn.fields.patient_name, 'सुनीता');
eq('name confidence high', (rn.field_confidence.patient_name ?? 0) >= 0.7, true);

console.log('— Regression: newborn age in months is not pregnancy_months —');
eq('newborn has no pregnancy_months', r2.fields.pregnancy_months, undefined);

console.log('— Regression: Devanagari clinical word BP not extracted as name —');
const rbp = ruleExtract('बीपी एक सौ साठ बाई सौ रही', villages);
eq('BP not extracted as name', rbp.fields.patient_name, undefined);
eq('BP systolic still extracted', rbp.fields.bp_systolic, 160);
eq('BP diastolic still extracted', rbp.fields.bp_diastolic, 100);

console.log('— Regression: negated symptoms are not extracted —');
const rneg = ruleExtract('कमला को बुखार नहीं है और खून नहीं आ रहा', villages);
eq('negated symptoms ignored', rneg.fields.symptoms, undefined);
const fneg = computeFlags({ ...rneg.fields, danger_signs: [] } as never, T);
eq('negated bleeding not flagged', fneg.flagged, false);

console.log('— Regression: stale high_bp cleared when measured BP is normal —');
const fclr = computeFlags({ bp_systolic: 118, bp_diastolic: 76, danger_signs: ['high_bp'] }, T);
eq('normal BP clears stale high_bp', fclr.flagged, false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
