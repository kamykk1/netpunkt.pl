import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Loader2, ShieldCheck, Clock, TicketPercent } from 'lucide-react';
import { usePageSeo } from '@/hooks/usePageSeo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { createPageUrl } from '@/utils';
import {
  CashbackButton,
  CouponList,
  StoreLogo,
  rateLabel,
  shortRateBadge,
} from '@/components/cashback/storeUi';
import { parseUserSharePercent } from '@/lib/cashbackHelpers';
import { formatCashbackNetworkLine } from '@/lib/affiliateNetworks';
import { getCashbackCategoryLabel } from '@/lib/cashbackCategories';
import { usePolishDisplayText } from '@/hooks/usePolishDisplayText';
import { useCashbackHeroBanner } from '@/hooks/useCashbackHeroBanner';
import CashbackHeroBanner from '@/components/cashback/CashbackHeroBanner.jsx';

const COUPON_HINT =
  'Kody rabatowe skopiuj przed wejściem do sklepu. Cashback naliczamy tylko po przejściu przez przycisk aktywacji na tej stronie.';

export default function CashbackStore() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const hero = useCashbackHeroBanner();
  const params = new URLSearchParams(window.location.search);
  const storeId = params.get('id');
  const storeSlug = params.get('slug');

  const { data: user } = useQuery({ queryKey: ['currentUser'], queryFn: () => base44.auth.me() });

  const { data: shareSettings = [] } = useQuery({
    queryKey: ['cashbackPublicSettings'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_site_settings', {
        p_keys: ['cashback_user_share_percent'],
      });
      if (error) throw error;
      return data ?? [];
    },
  });
  const userSharePercent = parseUserSharePercent(
    shareSettings.find((s) => s.setting_key === 'cashback_user_share_percent')?.setting_value,
  );

  const { data: store, isLoading, error } = useQuery({
    queryKey: ['cashbackStore', storeId, storeSlug],
    queryFn: async () => {
      let query = supabase
        .from('cashback_stores')
        .select(
          'id, name, slug, logo_url, description, category, network, rate_type, rate_value, max_rate, network_commission, is_active',
        )
        .eq('is_active', true);
      if (storeId) query = query.eq('id', storeId);
      else if (storeSlug) query = query.eq('slug', storeSlug);
      else throw new Error('Brak identyfikatora sklepu');
      const { data, error: qErr } = await query.maybeSingle();
      if (qErr) throw qErr;
      if (!data) throw new Error('Nie znaleziono sklepu');
      return data;
    },
    enabled: !!(storeId || storeSlug),
  });

  const { text: displayName, translating: nameTranslating } = usePolishDisplayText(store?.name);
  const { text: displayDescription, translating: descTranslating } = usePolishDisplayText(store?.description);
  const { text: displayCategory } = usePolishDisplayText(store?.category);

  usePageSeo({
    title: store ? `Cashback ${displayName || store.name}` : 'Sklep partnerski',
    description: store?.description
      ? `${displayName || store.name} — ${String(displayDescription || store.description).slice(0, 140)}`
      : 'Aktywuj cashback w sklepie partnerskim i odbierz zwrot na netPunkt.',
    canonicalPath: store?.id ? `/CashbackStore?id=${store.id}` : undefined,
  });

  if (!storeId && !storeSlug) {
    return (
      <div className="min-h-screen bg-slate-50 py-12 px-4 text-center">
        <p className="text-slate-600 mb-4">Nie podano sklepu.</p>
        <Button asChild variant="outline">
          <Link to={createPageUrl('Cashback')}>Wróć do listy sklepów</Link>
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-cyan-600" />
      </div>
    );
  }

  if (error || !store) {
    return (
      <div className="min-h-screen bg-slate-50 py-12 px-4 text-center">
        <p className="text-slate-600 mb-4">Nie udało się wczytać sklepu.</p>
        <Button asChild variant="outline">
          <Link to={createPageUrl('Cashback')}>Wróć do listy sklepów</Link>
        </Button>
      </div>
    );
  }

  const goCashbackSearch = () => {
    const q = searchInput.trim();
    const target = createPageUrl('Cashback') + (q ? `?q=${encodeURIComponent(q)}` : '');
    navigate(target);
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-24 sm:pb-8">
      <CashbackHeroBanner
        copy={hero.copy}
        pendingPoints={hero.pendingPoints}
        referralLink={hero.referralLink}
        showReferral={hero.showReferral}
        storeCount={hero.storeCount}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        onSearchSubmit={goCashbackSearch}
      />
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <Button asChild variant="ghost" className="mb-6 text-slate-600 hover:text-slate-900 -ml-2">
          <Link to={createPageUrl('Cashback')}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Wszystkie sklepy
          </Link>
        </Button>

        <Card className="bg-white border-slate-200 overflow-hidden shadow-sm">
          <CardContent className="p-6 sm:p-8 space-y-6">
            <StoreLogo store={store} variant="detail" />

            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h1 className="text-2xl font-bold text-slate-900">{displayName}{nameTranslating ? '…' : ''}</h1>
                <Badge
                  variant="outline"
                  className="border-transparent bg-emerald-700 text-white text-sm font-bold px-3 py-1 shadow-sm hover:bg-emerald-800 hover:text-white"
                >
                  {shortRateBadge(store, userSharePercent)}
                </Badge>
              </div>
              {store.category && (
                <p className="text-slate-500 text-sm">Kategoria: {getCashbackCategoryLabel(store.category) || displayCategory}</p>
              )}
              <p className="text-slate-800 text-base font-semibold mt-3">{rateLabel(store, userSharePercent)}</p>
              {store.description && (
                <p className="text-slate-600 text-sm mt-3 leading-relaxed whitespace-pre-line">
                  {displayDescription}{descTranslating ? '…' : ''}
                </p>
              )}
              {store.network && (
                <p className="text-slate-500 text-xs mt-2 font-mono tracking-wide">
                  {formatCashbackNetworkLine(store.network)}
                </p>
              )}
            </div>

            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-amber-200/80 bg-amber-50/90 p-3 text-sm text-slate-700">
                <TicketPercent className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <p>{COUPON_HINT}</p>
              </div>
              <CouponList storeId={store.id} store={store} user={user} />
            </div>

            <div className="rounded-xl border border-emerald-100 bg-emerald-50/80 p-4 space-y-3 text-sm text-slate-700">
              <p className="font-semibold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Zasady tej oferty
              </p>
              <ul className="space-y-2 list-disc list-inside marker:text-emerald-600">
                <li>Aktywuj cashback przyciskiem poniżej — otworzy się nowa karta ze śledzonym linkiem.</li>
                <li>Dokończ zakup w tej samej przeglądarce; nie używaj trybu prywatnego, jeśli możesz tego uniknąć.</li>
                <li className="flex items-start gap-1.5 list-none -ml-0">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>Średni czas potwierdzenia transakcji: od kilku dni do ok. 45 dni (zależy od sklepu).</span>
                </li>
              </ul>
            </div>

            <CashbackButton store={store} user={user} />
          </CardContent>
        </Card>

      </div>

      <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/95 border-t border-slate-200 backdrop-blur sm:hidden z-20">
        <CashbackButton store={store} user={user} />
      </div>
    </div>
  );
}