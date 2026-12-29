import React from 'react';
import { usePageSeo } from '@/hooks/usePageSeo';
import { usePublicLegalSettings } from '@/hooks/usePublicLegalSettings';
import LegalDocumentLayout from '@/components/legal/LegalDocumentLayout';
import DefaultTermsBody from '@/components/legal/DefaultTermsBody';

const DEFAULT_LEAD =
  'Regulamin określa zasady korzystania z platformy, programu punktowego i treści partnerskich.';

export default function TermsOfService() {
  const { data: legal } = usePublicLegalSettings();

  usePageSeo({
    title: 'Regulamin serwisu — netpunkt.pl',
    description: 'Warunki korzystania z netpunkt.pl: konto, punkty, gry, cashback, reklamy i odpowiedzialność.',
    canonicalPath: '/TermsOfService',
  });

  const bodyHtml = legal?.legal_terms_html ?? '';
  const lead = legal?.legal_terms_lead?.trim() || DEFAULT_LEAD;
  const updated = legal?.legal_documents_updated?.trim() || '25 grudnia 2026';

  return (
    <LegalDocumentLayout
      title="Regulamin serwisu netpunkt.pl"
      lead={lead}
      bodyHtml={bodyHtml}
      updated={updated}
    >
      <DefaultTermsBody />
    </LegalDocumentLayout>
  );
}