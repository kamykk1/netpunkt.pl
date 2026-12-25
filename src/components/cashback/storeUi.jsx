import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Loader2, Store, TicketPercent } from 'lucide-react';
import { toast } from 'sonner';
import { sanitizeExternalUrl } from '@/lib/safeUrl';
import { buildFunctionsUrl, readFunctionsJson, supabaseAuthHeaders } from '@/lib/functionsHttp';
import { navigateExternalPopup, prepareExternalPopup } from '@/lib/openExternalPopup';
import { userDisplayedCashbackPercent } from '@/lib/cashbackHelpers';
import { Button } from '@/components/ui/button';

export const fmtPct = (v) => `${String(v).replace('.', ',')}%`;

export function rateLabel(store, userSharePercent) {
  if (store.rate_type === 'percent') {
    return `Zwrot do ${fmtPct(userDisplayedCashbackPercent(store, userSharePercent))}`;
  }
  return `${fmtPct(Number(store.rate_value))} zł za zamówienie`;
}

export function shortRateBadge(store, userSharePercent) {
  if (store.rate_type === 'percent') {
    return fmtPct(userDisplayedCashbackPercent(store, userSharePercent));
  }
  return `${fmtPct(Number(store.rate_value))} zł`;
}

/** Logo w całości w ramce — object-contain zamiast przycinania cover. */
export function StoreLogo({ store, variant = 'card' }) {
  const frames = {
    card: 'h-28 w-full rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-center',
    detail: 'h-40 sm:h-48 w-full rounded-2xl bg-white border border-slate-200 p-6 flex items-center justify-center',
    inline: 'h-12 w-12 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shrink-0',
  };

  if (store.logo_url) {
    const imgClass =
      variant === 'inline'
        ? 'h-10 w-10 rounded-lg object-contain'
        : 'max-h-full max-w-full w-auto h-auto object-contain';
    return (
      <div className={variant === 'inline' ? frames.inline : frames[variant]}>
        <img src={store.logo_url} alt={store.name} className={imgClass} loading="lazy" />
      </div>
    );
  }

  if (variant === 'inline') {
    return (
      <div className={frames.inline}>
        <span className="text-white font-bold text-lg">
          {store.name?.charAt(0)?.toUpperCase() || <Store className="w-5 h-5" />}
        </span>
      </div>
    );
  }

  return (
    <div className={`${frames[variant]} bg-gradient-to-br from-cyan-500 to-blue-600`}>
      <span className="text-white font-bold text-3xl">
        {store.name?.charAt(0)?.toUpperCase() || <Store className="w-10 h-10" />}
      </span>
    </div>
  );
}

/** Otwiera link partnerski; przy blokadzie popupów — ta sama karta. */
function openPartnerUrl(url, preOpened = null) {
  return navigateExternalPopup(preOpened, url);
}

async function fetchCashbackRedirectViaRpc(storeId) {
  const { data, error } = await supabase.rpc('cashback_start_redirect', { p_store_id: storeId });
  if (error) {
    if (error.code === 'PGRST202' || /function.*does not exist/i.test(error.message || '')) {
      return null;
    }
    throw new Error(error.message || 'Nie udało się aktywować cashbacku (baza).');
  }
  const payload = data && typeof data === 'object' ? data : {};
  if (payload.error) throw new Error(String(payload.error));
  const safeRedirect = sanitizeExternalUrl(payload.redirect_url);
  if (!safeRedirect) throw new Error('Nieprawidłowy adres sklepu w bazie — popraw link afiliacyjny w panelu cashback.');
  return safeRedirect;
}

async function fetchCashbackRedirectUrl(storeId) {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) throw new Error('Sesja wygasła — zaloguj się ponownie.');

  const functionUrl = await buildFunctionsUrl(
    `/functions/v1/cashback-redirect?store_id=${encodeURIComponent(storeId)}`,
  );
  const headers = supabaseAuthHeaders(token);
  let res;
  try {
    res = await fetch(functionUrl, { method: 'POST', headers });
  } catch {
    const rpcUrl = await fetchCashbackRedirectViaRpc(storeId);
    if (rpcUrl) return rpcUrl;
    throw new Error('Błąd sieci — sprawdź połączenie i proxy /functions/v1/ na serwerze.');
  }

  if (res.status === 405 || res.status === 404) {
    try {
      res = await fetch(functionUrl, { method: 'GET', headers, redirect: 'manual' });
    } catch {
      /* fallback RPC poniżej */
    }
    if (res && (res.status === 302 || res.status === 301)) {
      const loc = res.headers.get('Location');
      const safeRedirect = sanitizeExternalUrl(loc);
      if (safeRedirect) return safeRedirect;
    }
    const rpcUrl = await fetchCashbackRedirectViaRpc(storeId);
    if (rpcUrl) return rpcUrl;
    throw new Error(
      'Przekierowanie cashback niedostępne (405) — uruchom migracje bazy lub deploy/update-vps.sh na serwerze.',
    );
  }

  const { data, parseError } = await readFunctionsJson(res);
  if (parseError) {
    const rpcUrl = await fetchCashbackRedirectViaRpc(storeId);
    if (rpcUrl) return rpcUrl;
    throw new Error(parseError);
  }
  if (!res.ok || !data.redirect_url) {
    if (res.status >= 500 || res.status === 403) {
      const rpcUrl = await fetchCashbackRedirectViaRpc(storeId);
      if (rpcUrl) return rpcUrl;
    }
    const msg = data?.error || (res.status === 403 ? 'Dostęp zabroniony (CORS / origin)' : `Błąd serwera (${res.status})`);
    throw new Error(msg);
  }
  const safeRedirect = sanitizeExternalUrl(data.redirect_url);
  if (!safeRedirect) {
    throw new Error('Nieprawidłowy adres sklepu w bazie — popraw link afiliacyjny w panelu cashback.');
  }
  return safeRedirect;
}

export function CashbackButton({ store, user }) {
  const [opening, setOpening] = useState(false);
  const [openHint, setOpenHint] = useState(null);
  const [manualOpenUrl, setManualOpenUrl] = useState(null);

  const openStoreWithUrl = (safeRedirect, popup = null) => {
    const how = openPartnerUrl(safeRedirect, popup);
    if (!how) throw new Error('Nie udało się otworzyć sklepu.');
    if (how === 'blocked' || how === 'same_tab') {
      setManualOpenUrl(safeRedirect);
      setOpenHint('Kliknij przycisk poniżej, aby otworzyć sklep w nowej karcie (przeglądarka zablokowała automatyczne okno).');
      toast.message('Potwierdź otwarcie sklepu w nowej karcie.', { duration: 6000 });
      return false;
    }
    setManualOpenUrl(null);
    toast.success('Cashback aktywowany — dokończ zakup w otwartym sklepie.');
    return true;
  };

  const openStore = async () => {
    if (!user) {
      toast.error('Zaloguj się, aby aktywować cashback.');
      return;
    }
    setOpening(true);
    setOpenHint(null);
    setManualOpenUrl(null);
    const popup = prepareExternalPopup();

    try {
      const safeRedirect = await fetchCashbackRedirectUrl(store.id);
      openStoreWithUrl(safeRedirect, popup);
    } catch (err) {
      popup?.close();
      const msg = err?.message || 'Nie udało się aktywować cashbacku.';
      setOpenHint(msg);
      toast.error(msg);
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button type="button" onClick={openStore} disabled={opening} className="w-full bg-cyan-600 hover:bg-cyan-500 text-white">
        {opening
          ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          : <ExternalLink className="w-4 h-4 mr-2" />}
        Przejdź do sklepu (link partnerski)
      </Button>
      <p className="text-[11px] text-slate-500 text-center leading-snug">
        Kliknięcie otworzy witrynę sklepu w nowej karcie. netPunkt może otrzymać prowizję afiliacyjną — część oddajemy jako cashback.
      </p>
      {manualOpenUrl && (
        <Button
          type="button"
          variant="outline"
          className="w-full border-cyan-500 text-cyan-800"
          onClick={() => {
            const w = prepareExternalPopup();
            try {
              openStoreWithUrl(manualOpenUrl, w);
            } catch (err) {
              toast.error(err?.message || 'Nie udało się otworzyć sklepu.');
            }
          }}
        >
          <ExternalLink className="w-4 h-4 mr-2" />
          Otwórz sklep w nowej karcie
        </Button>
      )}
      {openHint && (
        <p role="status" className="text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-950 px-3 py-2">
          {openHint}
        </p>
      )}
    </div>
  );
}

export function CouponList({ storeId, store, user }) {
  const [copiedId, setCopiedId] = useState(null);
  const [openingCouponId, setOpeningCouponId] = useState(null);
  const { data: coupons = [] } = useQuery({
    queryKey: ['cashbackCoupons', storeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_coupons')
        .select('id, code, title, description, target_url, expires_at')
        .eq('store_id', storeId)
        .eq('is_active', true)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  if (coupons.length === 0) return null;

  const openCouponOffer = async (coupon) => {
    setOpeningCouponId(coupon.id);
    const popup = prepareExternalPopup('Ładowanie oferty…');
    try {
      if (store && user) {
        const safeRedirect = await fetchCashbackRedirectUrl(store.id);
        const how = openPartnerUrl(safeRedirect, popup);
        if (!how) throw new Error('Nie udało się otworzyć sklepu.');
        if (how === 'blocked' || how === 'same_tab') {
          toast.message('Kliknij „Otwórz sklep w nowej karcie” na stronie sklepu.', { duration: 5000 });
        } else {
          toast.success('Cashback aktywowany — wklej skopiowany kod w sklepie.');
        }
        return;
      }
      popup?.close();
      const safe = sanitizeExternalUrl(coupon.target_url);
      if (safe) {
        openPartnerUrl(safe);
        return;
      }
      toast.error('Zaloguj się, aby aktywować śledzony cashback.');
    } catch (err) {
      popup?.close();
      toast.error(err?.message || 'Nie udało się otworzyć oferty.');
    } finally {
      setOpeningCouponId(null);
    }
  };

  const copy = async (coupon) => {
    if (!coupon.code) return;
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopiedId(coupon.id);
      toast.success('Kod skopiowany do schowka');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error('Nie udało się skopiować kodu');
    }
  };

  return (
    <div className="space-y-2">
      <h3 className="text-slate-900 font-semibold flex items-center gap-2 text-sm">
        <TicketPercent className="w-4 h-4 text-amber-600" />
        Kody rabatowe
      </h3>
      {coupons.map((c) => {
        const expired = c.expires_at && new Date(c.expires_at) < new Date();
        return (
          <div key={c.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-100/80 border border-slate-200">
            <div className="min-w-0">
              <p className="text-slate-900 text-sm font-medium">{c.title}</p>
              {c.description && <p className="text-slate-500 text-xs mt-0.5">{c.description}</p>}
              {expired && <p className="text-red-500 text-xs mt-0.5">Kod wygasł</p>}
            </div>
            <div className="flex flex-col sm:flex-row gap-2 shrink-0">
              {(c.target_url || store) && !expired && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={openingCouponId === c.id}
                  onClick={() => openCouponOffer(c)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  {openingCouponId === c.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ExternalLink className="w-3 h-3 mr-1" />}
                  Otwórz ofertę
                </Button>
              )}
              {c.code && !expired && (
                <Button type="button" size="sm" variant="outline" onClick={() => copy(c)} className="border-cyan-300 text-cyan-700">
                  {copiedId === c.id ? 'Skopiowano' : 'Kopiuj kod'}
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}