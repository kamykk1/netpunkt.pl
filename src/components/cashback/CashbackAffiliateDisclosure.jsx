import React from 'react';
import { Link } from 'react-router-dom';
import { Info } from 'lucide-react';
import { createPageUrl } from '@/utils';

/**
 * Jawne oznaczenie linków afiliacyjnych — zgodnie z wytycznymi Google dla wydawców
 * (wartościowa treść, brak wprowadzania w błąd co do pochodzenia linków).
 */
export default function CashbackAffiliateDisclosure({
  className = '',
  title = 'Informacja o linkach partnerskich',
  body,
  compact = false,
}) {
  const defaultBody =
    'NetPunkt może otrzymać prowizję od sklepów, gdy kupujesz po wejściu przez nasz link. Część tej prowizji oddajemy Ci jako cashback w punktach. '
    + 'To nie podnosi ceny produktu w sklepie. Reklamy Google (jeśli są wyświetlane) są oddzielone od listy sklepów i nie zastępują treści redakcyjnej.';

  return (
    <aside
      className={`rounded-xl border border-slate-200 bg-slate-50 text-slate-700 ${compact ? 'p-3 text-xs' : 'p-4 sm:p-5 text-sm'} ${className}`}
      aria-label="Informacja o linkach partnerskich"
    >
      <p className={`font-semibold text-slate-900 flex items-start gap-2 ${compact ? 'text-xs' : 'text-sm'}`}>
        <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden />
        {title}
      </p>
      <p className={`mt-2 leading-relaxed ${compact ? 'text-[11px]' : ''}`}>{body || defaultBody}</p>
      {!compact && (
        <p className="mt-3 text-xs text-slate-500">
          Szczegóły:{' '}
          <Link to={createPageUrl('TermsOfService')} className="text-emerald-700 underline">regulamin</Link>
          {' · '}
          <Link to={createPageUrl('PrivacyPolicy')} className="text-emerald-700 underline">polityka prywatności</Link>
          {' · '}
          <Link to={createPageUrl('About')} className="text-emerald-700 underline">o nas</Link>.
        </p>
      )}
    </aside>
  );
}