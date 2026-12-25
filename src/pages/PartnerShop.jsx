import React, { useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { buildFunctionsUrl, readFunctionsJson, supabaseAuthHeaders } from '@/lib/functionsHttp';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Loader2, Search, Store, Tag, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AffiliateOfferCard from '@/components/shop/AffiliateOfferCard';
import { getAffiliateRedirectUrl } from '@/api/partnerShop';
import { openExternalUrl } from '@/lib/safeUrl';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

export default function PartnerShop() {
  const [search, setSearch] = useState('');
  const [marketplace, setMarketplace] = useState('all');
  const [loadingId, setLoadingId] = useState(null);

  const { data: settings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list(),
  });

  const getSetting = (key, def) => settings.find((s) => s.setting_key === key)?.setting_value ?? def;

  const pageTitle = getSetting('partner_shop_title', 'Sklep partnerski');
  const showAliexpress = getSetting('partner_shop_aliexpress_enabled', 'true') !== 'false';
  const showAllegro = getSetting('partner_shop_allegro_enabled', 'true') !== 'false';
  const anyMarketplace = showAliexpress || showAllegro;

  const queryMarketplace = useMemo(() => {
    if (marketplace === 'aliexpress' && showAliexpress) return 'aliexpress';
    if (marketplace === 'allegro' && showAllegro) return 'allegro';
    return '';
  }, [marketplace, showAliexpress, showAllegro]);

  const { data: affiliateData, isLoading, error: loadError } = useQuery({
    queryKey: ['affiliateOffers', queryMarketplace, search.trim()],
    enabled: anyMarketplace,
    retry: 1,
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) return { offers: [] };
      const params = new URLSearchParams({ action: 'products' });
      if (queryMarketplace) params.set('marketplace', queryMarketplace);
      const q = search.trim();
      if (q.length >= 2) params.set('q', q);
      const url = await buildFunctionsUrl(`/functions/v1/proxy-affiliate-products?${params}`);
      const res = await fetch(url, { headers: supabaseAuthHeaders(session.session.access_token) });
      const { data, parseError } = await readFunctionsJson(res);
      if (parseError) throw new Error(parseError);
      if (!res.ok) throw new Error(data?.error || `Błąd ${res.status}`);
      return data;
    },
  });

  const offers = useMemo(() => {
    const list = affiliateData?.offers || [];
    return list.filter((o) => {
      const mp = o.marketplace || 'aliexpress';
      if (mp === 'allegro') return showAllegro;
      return showAliexpress;
    });
  }, [affiliateData, showAliexpress, showAllegro]);

  const handleGoToStore = async (offer) => {
    setLoadingId(offer.id);
    try {
      const trackingUrl = await getAffiliateRedirectUrl(offer.id);
      const opened = openExternalUrl(trackingUrl);
      if (!opened) toast.error('Nie udało się otworzyć bezpiecznego linku.');
      else toast.success('Przekierowanie na stronę partnerską — dokończ zakup tam.');
    } catch (e) {
      toast.error(e.message || 'Błąd przekierowania.');
    } finally {
      setLoadingId(null);
    }
  };

  if (!anyMarketplace) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <Store className="w-12 h-12 mx-auto text-slate-400 mb-4" />
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Sklep partnerski wyłączony</h1>
          <p className="text-slate-500 mb-6">Administrator wyłączył marketplace’y w ustawieniach.</p>
          <Link to={createPageUrl('Dashboard')}>
            <Button className="bg-purple-600 hover:bg-purple-700">Wróć do panelu</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
            <Store className="w-8 h-8 text-orange-600" />
            {pageTitle}
          </h1>
          <p className="text-slate-500 mt-2 max-w-2xl">
            Wyszukaj oferty z importu Admitad / MyLead / TradeDoubler. Po kliknięciu „Kup na…” otworzysz
            oficjalną stronę AliExpress lub Allegro — tam płacisz normalnie, a netpunkt dostaje prowizję
            partnerską z Twojego przejścia.
          </p>
        </motion.div>

        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Szukaj produktu (min. 2 znaki)…"
              className="pl-9 bg-white border-orange-200"
            />
            {search && (
              <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2" onClick={() => setSearch('')}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            )}
          </div>
          <Tabs value={marketplace} onValueChange={setMarketplace}>
            <TabsList className="bg-white border border-orange-200">
              <TabsTrigger value="all">Wszystkie</TabsTrigger>
              {showAliexpress && <TabsTrigger value="aliexpress">AliExpress</TabsTrigger>}
              {showAllegro && <TabsTrigger value="allegro">Allegro</TabsTrigger>}
            </TabsList>
          </Tabs>
        </div>

        {loadError && (
          <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            {loadError.message}
          </div>
        )}

        {isLoading && (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
          </div>
        )}

        {!isLoading && offers.length === 0 && (
          <div className="text-center py-16 text-slate-500">
            <Tag className="w-12 h-12 mx-auto mb-3 opacity-40" />
            <p>Brak ofert{search.trim().length >= 2 ? ` dla „${search.trim()}”` : ''}. Sprawdź import w panelu admina.</p>
          </div>
        )}

        {offers.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {offers.map((offer, i) => (
              <AffiliateOfferCard
                key={offer.id}
                offer={offer}
                index={i}
                loadingId={loadingId}
                onGoToStore={handleGoToStore}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}