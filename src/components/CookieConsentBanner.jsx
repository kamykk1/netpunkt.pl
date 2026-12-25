import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { AdminSwitch } from '@/components/admin/AdminToggle';

const STORAGE_KEY = 'np_cookie_consent_v1';

export function readCookieConsent() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function marketingCookiesAllowed() {
  const c = readCookieConsent();
  return c?.marketing === true;
}

/** Baner RODO / zgody na cookies (w tym pod reklamy — świadoma zgoda marketingowa). */
export default function CookieConsentBanner() {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState({ necessary: true, analytics: false, marketing: false });

  useEffect(() => {
    if (!readCookieConsent()) setOpen(true);
  }, []);

  const persist = (next) => {
    const payload = { ...next, necessary: true, ts: new Date().toISOString() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent('np-cookie-consent', { detail: payload }));
    setOpen(false);
  };

  const acceptAll = () => persist({ necessary: true, analytics: true, marketing: true });
  const rejectOptional = () => persist({ necessary: true, analytics: false, marketing: false });
  const saveSelected = () => persist(prefs);

  if (!open) return null;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-[100] p-4 sm:p-6 pointer-events-none"
      role="dialog"
      aria-labelledby="cookie-banner-title"
    >
      <div className="max-w-3xl mx-auto pointer-events-auto rounded-2xl border border-slate-200 bg-white shadow-2xl p-5 sm:p-6 text-sm text-slate-700">
        <h2 id="cookie-banner-title" className="text-base font-semibold text-slate-900">
          Pliki cookie i prywatność
        </h2>
        <p className="mt-2 leading-relaxed">
          Używamy cookies niezbędnych do logowania i bezpieczeństwa. Opcjonalnie — analityka oraz reklamy
          (np. Google AdSense), tylko za Twoją zgodą. Szczegóły w{' '}
          <Link to={createPageUrl('PrivacyPolicy')} className="text-purple-700 underline">
            polityce prywatności
          </Link>
          .
        </p>
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between gap-3 opacity-80">
            <div>
              <p className="font-medium text-slate-900">Niezbędne</p>
              <p className="text-xs text-slate-500">Sesja, preferencje — zawsze włączone</p>
            </div>
            <AdminSwitch checked disabled />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium text-slate-900">Analityka</p>
              <p className="text-xs text-slate-500">Statystyki korzystania z serwisu</p>
            </div>
            <AdminSwitch
              checked={prefs.analytics}
              onCheckedChange={(v) => setPrefs((p) => ({ ...p, analytics: v }))}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium text-slate-900">Reklamy i marketing</p>
              <p className="text-xs text-slate-500">Zgodność z RODO / wybór reklam (IAB, partnerzy)</p>
            </div>
            <AdminSwitch
              checked={prefs.marketing}
              onCheckedChange={(v) => setPrefs((p) => ({ ...p, marketing: v }))}
            />
          </div>
        </div>
        <div className="mt-5 flex flex-col sm:flex-row gap-2 sm:justify-end">
          <Button type="button" variant="outline" onClick={rejectOptional} className="order-3 sm:order-1">
            Tylko niezbędne
          </Button>
          <Button type="button" variant="secondary" onClick={saveSelected} className="order-2">
            Zapisz wybór
          </Button>
          <Button type="button" onClick={acceptAll} className="order-1 sm:order-3 bg-purple-600 hover:bg-purple-700">
            Akceptuj wszystkie
          </Button>
        </div>
      </div>
    </div>
  );
}