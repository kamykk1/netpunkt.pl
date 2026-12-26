import React, { useEffect, useRef, useState } from 'react';
import { marketingCookiesAllowed } from '@/components/CookieConsentBanner.jsx';
import { mountAdsenseUnit, normalizeAdsenseClientId } from '@/lib/adsenseLoader';

/**
 * Jednostka Google AdSense z etykietą „Reklama” (wymóg przejrzystości wobec użytkownika i recenzenta).
 * Przychód z AdSense nie jest dzielony z użytkownikami — wyłącznie monetyzacja operatora serwisu.
 */
export default function AdSenseUnit({
  clientId,
  slotId,
  className = '',
  minHeight = 90,
  label = 'Reklama',
  testId,
}) {
  const ref = useRef(null);
  const mountedRef = useRef(false);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState(false);

  const client = normalizeAdsenseClientId(clientId);
  const ready = Boolean(client && slotId && marketingCookiesAllowed());

  useEffect(() => {
    if (!ready || mountedRef.current) return;
    let cancelled = false;
    const run = async () => {
      try {
        const ok = await mountAdsenseUnit(ref.current, { clientId: client, slotId });
        if (!cancelled) {
          mountedRef.current = ok;
          if (!ok) setFailed(true);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    const t = setTimeout(run, 50);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [ready, client, slotId]);

  useEffect(() => {
    const onConsent = () => {
      setBlocked(!marketingCookiesAllowed());
      if (marketingCookiesAllowed()) {
        mountedRef.current = false;
        setFailed(false);
      }
    };
    window.addEventListener('np-cookie-consent', onConsent);
    setBlocked(!marketingCookiesAllowed());
    return () => window.removeEventListener('np-cookie-consent', onConsent);
  }, []);

  if (!client || !slotId) return null;

  return (
    <div className={className} data-testid={testId}>
      <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">{label}</p>
      {blocked ? (
        <p className="text-xs text-slate-500 p-3 rounded-lg border border-slate-200 bg-slate-50">
          Reklamy Google wymagają zgody na cookies marketingowe. Możesz je włączyć w banerze cookie na dole strony.
        </p>
      ) : failed ? (
        <p className="text-xs text-amber-800 p-3 rounded-lg border border-amber-200 bg-amber-50">
          Reklama chwilowo niedostępna (sprawdź Client ID i Slot w panelu administracyjnym).
        </p>
      ) : (
        <div
          ref={ref}
          className="w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50/80"
          style={{ minHeight }}
        />
      )}
    </div>
  );
}