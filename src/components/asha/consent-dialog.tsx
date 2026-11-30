'use client';

// One-time Hindi consent line (privacy requirement). Shown before first use.

import { useApp } from '@/lib/app-context';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export function ConsentDialog() {
  const { state, actions } = useApp();
  const en = state.settings.uiLang === 'en';
  if (state.consent !== null || !state.ready) return null;

  return (
    <Dialog open onOpenChange={(o) => { if (!o) actions.setConsent(false); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="text-xl">{en ? 'Consent' : 'सहमति'}</DialogTitle>
          <DialogDescription className="text-base leading-relaxed">
            {en
              ? 'This app keeps your spoken visit details on your phone only and uploads them later for records. You never need to say Aadhaar number, phone number or home address.'
              : 'यह ऐप आपकी बोली गई विज़िट की जानकारी सिर्फ आपके फोन में रखता है और बाद में सरकारी रिकॉर्ड के लिए अपलोड करता है। आधार नंबर, फोन नंबर या घर का पता बताने की ज़रूरत नहीं है।'}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-row gap-3">
          <Button size="lg" className="asha-touch flex-1 text-base" onClick={() => actions.setConsent(true)}>
            {en ? 'I agree' : 'सहमत हूं'}
          </Button>
          <Button size="lg" variant="outline" className="asha-touch flex-1 text-base" onClick={() => actions.setConsent(false)}>
            {en ? 'Not now' : 'अभी नहीं'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
