import React from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Loader2 } from 'lucide-react';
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

export default function CashbackStore() {
  const params = new URLSearchParams(window.location.search);
  const storeId = params.get('id');
  const storeSlug = params.get('slug');

  const { data: user } = useQuery({ queryKey: ['currentUser'], queryFn: () => base44.auth.me() });

  const { data: store, isLoading, error } = useQuery({
    queryKey: ['cashbackStore', storeId, storeSlug],
    queryFn: async () => {
      let query = supabase
        .from('cashback_stores')
        .select('id, name, slug, logo_url, description, category, network, rate_type, rate_value, max_rate, is_active')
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

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <Button asChild variant="ghost" className="mb-6 text-slate-600 hover:text-slate-900 -ml-2">
          <Link to={createPageUrl('Cashback')}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Wszystkie sklepy
          </Link>
        </Button>

        <Card className="bg-white border-slate-200 overflow-hidden">
          <CardContent className="p-6 sm:p-8 space-y-6">
            <StoreLogo store={store} variant="detail" />

            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h1 className="text-2xl font-bold text-slate-900">{store.name}</h1>
                <Badge className="bg-emerald-100 text-emerald-700">{shortRateBadge(store)}</Badge>
              </div>
              {store.category && (
                <p className="text-slate-500 text-sm">Kategoria: {store.category}</p>
              )}
              <p className="text-slate-700 text-sm font-medium mt-3">{rateLabel(store)}</p>
              {store.description && (
                <p className="text-slate-600 text-sm mt-3 leading-relaxed whitespace-pre-line">{store.description}</p>
              )}
              {store.network && (
                <p className="text-slate-400 text-xs mt-2">Sieć partnerska: {store.network}</p>
              )}
            </div>

            <CashbackButton store={store} user={user} />
            <CouponList storeId={store.id} />
            <CashbackButton store={store} user={user} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}