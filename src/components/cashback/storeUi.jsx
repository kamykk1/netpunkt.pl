import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Loader2, Store, TicketPercent } from 'lucide-react';
import { toast } from 'sonner';
import { openExternalUrl, sanitizeExternalUrl } from '@/lib/safeUrl';
import { userDisplayedCashbackPercent } from '@/lib/cashbackHelpers';
import { Button } from '@/components/ui/button';

export const fmtPct = (v) => `${String(v).replace('.', ',')}%`;

export function rateLabel(store, userSharePercent) {
  if (store.rate_type === 'percent') {
    const shown = userDisplayedCashbackPercent(store, userSharePercent);
    const pct = userSharePercent != null ? Number(userSharePercent) : 45;
    return `Zwrot do ${fmtPct(shown)} (${pct}% prowizji partnerskiej dla Ciebie)`;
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

export function CashbackButton({ store, user }) {
  const [opening, setOpening] = useState(false);

  const openStore = async () => {
    if (!user) {
      toast.error('Zaloguj się, aby aktywować cashback.');
      return;
    }
    setOpening(true);
    const win = window.open('about:blank', '_blank');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('no session');

      const functionUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/cashback-redirect?store_id=${store.id}`;
      const res = await fetch(functionUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.redirect_url) throw new Error(data.error || 'redirect failed');
      const safeRedirect = sanitizeExternalUrl(data.redirect_url);
      if (!safeRedirect) throw new Error('Nieprawidłowy adres sklepu.');

      if (win && !win.closed) {
        win.location.href = safeRedirect;
      } else {
        openExternalUrl(safeRedirect);
      }
      toast.success('Cashback aktywowany! Zakup zarejestruje się automatycznie.');
    } catch (err) {
      win?.close();
      toast.error(err?.message || 'Nie udało się aktywować cashbacku.');
    } finally {
      setOpening(false);
    }
  };

  return (
    <Button onClick={openStore} disabled={opening} className="w-full bg-cyan-600 hover:bg-cyan-500 text-white">
      {opening
        ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
        : <ExternalLink className="w-4 h-4 mr-2" />}
      Przejdź do sklepu i aktywuj cashback
    </Button>
  );
}

export function CouponList({ storeId }) {
  const [copiedId, setCopiedId] = useState(null);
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
            {c.code && !expired && (
              <Button size="sm" variant="outline" onClick={() => copy(c)} className="border-cyan-300 text-cyan-700 shrink-0">
                {copiedId === c.id ? 'Skopiowano' : 'Kopiuj kod'}
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}