import React from 'react';
import { usePageSeo } from '@/hooks/usePageSeo';
import { usePublicLegalSettings } from '@/hooks/usePublicLegalSettings';
import LegalDocumentLayout from '@/components/legal/LegalDocumentLayout';
import DefaultPrivacyBody from '@/components/legal/DefaultPrivacyBody';

const DEFAULT_LEAD =
  'Dbamy o przejrzystość: opisujemy, jakie dane zbieramy w serwisie netpunkt.pl, po co je przetwarzamy i jakie masz prawa.';

export default function PrivacyPolicy() {
  const { data: legal } = usePublicLegalSettings();

  usePageSeo({
    title: 'Polityka prywatności — netpunkt.pl',
    description: 'Zasady przetwarzania danych osobowych, pliki cookie, reklamy i partnerzy afiliacyjni na netpunkt.pl.',
    canonicalPath: '/PrivacyPolicy',
  });

  const bodyHtml = legal?.legal_privacy_html ?? '';
  const lead = legal?.legal_privacy_lead?.trim() || DEFAULT_LEAD;
  const updated = legal?.legal_documents_updated?.trim() || '25 grudnia 2026';

  return (
    <LegalDocumentLayout
      title="Polityka prywatności"
      lead={lead}
      bodyHtml={bodyHtml}
      updated={updated}
    >
      <DefaultPrivacyBody />
    </LegalDocumentLayout>
  );
}