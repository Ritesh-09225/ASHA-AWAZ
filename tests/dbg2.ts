import { ruleExtract, extractName } from '@/lib/extract/rules';
const t = 'सुनीता सात महीने की गर्भवती, बीपी एक सौ चालीस बाई नब्बे';
console.log('extractName:', extractName(t));
const r = ruleExtract(t, ['Rampur']);
console.log('fields:', JSON.stringify(r.fields));
console.log('conf:', JSON.stringify(r.field_confidence));
