import React, { useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';
import {
  Gift, Coins, Clock, CheckCircle, XCircle, ShoppingBag, Loader2,
  Sparkles, Star, ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion';
import StoreCard from '@/components/cashback/StoreCard.jsx';
import CashbackAzStrip, { firstLetter } from '@/components/cashback/CashbackAzStrip.jsx';
import {
  CASHBACK_FAQ,
  effectiveCashbackRate,
  parseUserSharePercent,
} from '@/lib/cashbackHelpers';
import { CASHBACK_PAGE_CONFIG_KEY, parseCashbackPageConfig } from '@/lib/cashbackPageConfig';
import { isCashbackFeaturedTopEnabled, parseCashbackStoreIds } from '@/lib/cashbackPageStores';
import { usePageSeo } from '@/hooks/usePageSeo';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import CashbackHeroBanner from '@/components/cashback/CashbackHeroBanner.jsx';
import CashbackCategoryGrid from '@/components/cashback/CashbackCategoryGrid.jsx';
import {
  FALLBACK_CASHBACK_CATEGORIES,
  getCashbackCategoryLabel,
  sortCashbackCategories,
} from '@/lib/cashbackCategories';

const statusConfig = {
  pending: { color: 'bg-amber-100 text-amber-700', icon: Clock, label: 'Oczekuje' },
  approved: { color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle, label: 'Zatwierdzone' },
  declined: { color: 'bg-red-100 text-red-600', icon: XCircle, label: 'Odrzucone' },
};

const SORT_OPTIONS = [
  { id: 'featured', label: 'Polecane' },
  { id: 'rate', label: 'Najwyższy %' },
  { id: 'name', label: 'Nazwa A–Z' },
  { id: 'coupons', label: 'Najwięcej kuponów' },
];

export default function Cashback() {
  usePageSeo({
    title: 'Cashback i kupony',
    description: 'Zwrot części ceny zakupów w setkach sklepów. Aktywuj cashback jednym kliknięciem, kopiuj kody rabatowe — nagroda w netPunkt na koncie.',
    canonicalPath: '/Cashback',
  });

  const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const [category, setCategory] = useState(() => urlParams.get('cat') || 'all');
  const initialQ = urlParams.get('q') || '';
  const [searchInput, setSearchInput] = useState(initialQ || '');
  const [search, setSearch] = useState((initialQ || '').trim());
  const [sortBy, setSortBy] = useState('featured');
  const [azLetter, setAzLetter] = useState(null);

  const applySearch = () => {
    setSearch(searchInput.trim());
    if (searchInput.trim()) setAzLetter(null);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    if (q && q.trim()) {
      setSearchInput(q);
      setSearch(q.trim());
    }
    const cat = params.get('cat');
    if (cat && cat.trim()) setCategory(cat.trim());
  }, []);

  const { data: categoryRows = [] } = useQuery({
    queryKey: ['cashbackCategoriesPublic'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_cashback_categories');
      if (error) throw error;
      return data ?? [];
    },
  });

  const categoryCatalog = useMemo(() => {
    if (categoryRows.length > 0) return sortCashbackCategories(categoryRows);
    return sortCashbackCategories(FALLBACK_CASHBACK_CATEGORIES.map((c) => ({ ...c, store_count: 0 })));
  }, [categoryRows]);

  const { data: user } = useQuery({ queryKey: ['currentUser'], queryFn: () => base44.auth.me() });

  const { data: stores = [], isLoading: storesLoading } = useQuery({
    queryKey: ['cashbackStores'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_stores')
        .select(
          'id, name, slug, logo_url, description, category, network, rate_type, rate_value, max_rate, network_commission, is_active',
        )
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const categoriesWithCounts = useMemo(() => {
    const counts = {};
    for (const s of stores) {
      const slug = (s.category && String(s.category).trim()) || 'inne';
      counts[slug] = (counts[slug] || 0) + 1;
    }
    return sortCashbackCategories(
      categoryCatalog.map((c) => ({
        ...c,
        store_count: counts[c.slug] ?? (Number(c.store_count) || 0),
      })),
    );
  }, [stores, categoryCatalog]);

  const { data: transactions = [] } = useQuery({
    queryKey: ['cashbackTx', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_tx')
        .select('id, order_amount, commission_amount, cashback_amount, status, created_at, network, store_id')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user?.id,
  });

  const { data: profile } = useQuery({
    queryKey: ['cashbackProfile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('points_balance, cashback_pending, cashback_confirmed, referral_code')
        .eq('id', user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: settingsRows = [] } = useQuery({
    queryKey: ['cashbackPublicSettings'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_site_settings', {
        p_keys: ['cashback_point_rate', 'cashback_user_share_percent', CASHBACK_PAGE_CONFIG_KEY],
      });
      if (error) throw error;
      return data ?? [];
    },
  });

  const pageConfig = useMemo(() => {
    const raw = settingsRows.find((s) => s.setting_key === CASHBACK_PAGE_CONFIG_KEY)?.setting_value;
    return parseCashbackPageConfig(raw);
  }, [settingsRows]);

  const copy = pageConfig.content;

  const pointRateSetting = settingsRows.find((s) => s.setting_key === 'cashback_point_rate')?.setting_value ?? '100';
  const userSharePercent = parseUserSharePercent(
    settingsRows.find((s) => s.setting_key === 'cashback_user_share_percent')?.setting_value,
  );

  const { data: couponRows = [] } = useQuery({
    queryKey: ['cashbackCouponCounts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_coupons')
        .select('store_id')
        .eq('is_active', true);
      if (error) throw error;
      return data ?? [];
    },
  });

  const couponCounts = useMemo(() => {
    const m = {};
    for (const c of couponRows) m[c.store_id] = (m[c.store_id] || 0) + 1;
    return m;
  }, [couponRows]);

  const storeName = (storeId) => stores.find((s) => s.id === storeId)?.name || 'Sklep';

  const categorySlugsInStores = useMemo(() => {
    const slugs = new Set(stores.map((s) => (s.category && String(s.category).trim()) || 'inne'));
    return sortCashbackCategories(
      categoryCatalog.filter((c) => slugs.has(c.slug)),
    ).map((c) => c.slug);
  }, [stores, categoryCatalog]);

  const categories = useMemo(() => ['all', ...categorySlugsInStores], [categorySlugsInStores]);

  const pickCategory = (slug) => {
    setCategory(slug);
    setAzLetter(null);
    requestAnimationFrame(() => {
      document.getElementById('cashback-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const filteredStores = useMemo(() => {
    let list = stores.filter((s) => {
      const matchesCategory = category === 'all' || s.category === category;
      const q = search.trim().toLowerCase();
      const catLabel = getCashbackCategoryLabel(s.category, categoryCatalog).toLowerCase();
      const matchesSearch = !q
        || s.name.toLowerCase().includes(q)
        || (s.category && s.category.toLowerCase().includes(q))
        || catLabel.includes(q);
      const matchesAz = !azLetter || firstLetter(s.name) === azLetter;
      return matchesCategory && matchesSearch && matchesAz;
    });

    const sorted = [...list];
    if (sortBy === 'rate') {
      sorted.sort((a, b) => effectiveCashbackRate(b, userSharePercent) - effectiveCashbackRate(a, userSharePercent));
    } else if (sortBy === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    } else if (sortBy === 'coupons') {
      sorted.sort((a, b) => (couponCounts[b.id] || 0) - (couponCounts[a.id] || 0));
    }
    return sorted;
  }, [stores, category, search, sortBy, couponCounts, userSharePercent, azLetter]);

  const showStoresByCategory = category === 'all' && !search.trim() && !azLetter && categorySlugsInStores.length > 1;

  const storesByRateDesc = useMemo(
    () => [...stores].sort(
      (a, b) => effectiveCashbackRate(b, userSharePercent) - effectiveCashbackRate(a, userSharePercent),
    ),
    [stores, userSharePercent],
  );

  const featuredTopStores = useMemo(() => storesByRateDesc.slice(0, 3), [storesByRateDesc]);

  const recommendedStores = useMemo(() => {
    const ids = parseCashbackStoreIds(copy.recommended_store_ids);
    return ids
      .map((id) => stores.find((s) => s.id === id))
      .filter(Boolean);
  }, [stores, copy.recommended_store_ids]);

  const featuredTopEnabled = isCashbackFeaturedTopEnabled(copy);

  const catalogPreview = !search.trim() && category === 'all' && !azLetter;

  const featuredIds = useMemo(
    () => new Set(featuredTopStores.map((s) => s.id)),
    [featuredTopStores],
  );

  const scrollToCatalog = () => {
    setSortBy('rate');
    setCategory('all');
    setAzLetter(null);
    requestAnimationFrame(() => {
      document.getElementById('cashback-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const storesByCategory = useMemo(() => {
    if (!showStoresByCategory) return null;
    const map = new Map(categorySlugsInStores.map((slug) => [slug, []]));
    for (const store of filteredStores) {
      const cat = (store.category && String(store.category).trim()) || 'inne';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(store);
    }
    return [...map.entries()].filter(([, list]) => list.length > 0);
  }, [showStoresByCategory, categorySlugsInStores, filteredStores]);

  const renderStoreCard = (store, i) => (
    <StoreCard
      key={store.id}
      store={store}
      couponCount={couponCounts[store.id] || 0}
      index={i}
      featured={featuredIds.has(store.id) && !search && category === 'all'}
      userSharePercent={userSharePercent}
    />
  );

  const pointRate = Number(pointRateSetting) || 100;
  const pendingPlnFromTx = transactions
    .filter((t) => t.status === 'pending')
    .reduce((sum, t) => sum + Number(t.cashback_amount || 0), 0);
  // Profil trzyma sumę oczekujących PLN (RPC przy zmianie statusu tx) — spójniejsze niż tylko ostatnie 50 tx.
  const pendingPln = profile && user
    ? Number(profile.cashback_pending) || 0
    : pendingPlnFromTx;
  const pendingPoints = Math.floor(pendingPln * pointRate);

  const previewGrid = (list, { featured: isFeat }) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {list.slice(0, 3).map((store, i) => (
        <StoreCard
          key={store.id}
          store={store}
          couponCount={couponCounts[store.id] || 0}
          index={i}
          featured={isFeat}
          userSharePercent={userSharePercent}
        />
      ))}
    </div>
  );

  const seeMoreBtn = (totalCount) => (totalCount > 3 ? (
    <div className="mt-4 flex justify-center">
      <Button type="button" variant="outline" onClick={scrollToCatalog} className="border-emerald-300 text-emerald-800 hover:bg-emerald-50">
        Zobacz więcej
        <ChevronRight className="w-4 h-4 ml-1" />
      </Button>
    </div>
  ) : null);

  const sectionBlocks = {
    recommended: !storesLoading && catalogPreview && recommendedStores.length > 0 ? (
      <div key="recommended" className="mb-8">
        <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
          <Star className="w-5 h-5 text-violet-600 fill-violet-100" /> Polecane
        </h2>
        {previewGrid(recommendedStores, { featured: false })}
        {seeMoreBtn(recommendedStores.length)}
      </div>
    ) : null,
    featured: !storesLoading && catalogPreview && featuredTopEnabled && featuredTopStores.length > 0 ? (
      <div key="featured" className="mb-8">
        <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-500" /> Najwyższy cashback teraz
        </h2>
        {previewGrid(featuredTopStores, { featured: true })}
        {seeMoreBtn(storesByRateDesc.length)}
      </div>
    ) : null,
    categories: !storesLoading && catalogPreview ? (
      <CashbackCategoryGrid
        key="categories"
        categories={categoriesWithCounts}
        activeSlug={category}
        onSelect={pickCategory}
      />
    ) : null,
    how_it_works: (
      <div key="how_it_works" className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {(copy.steps || []).map((item) => (
          <Card key={item.step} className="bg-white border-slate-200">
            <CardContent className="p-5">
              <h3 className="text-base font-semibold text-slate-900">
                <span className="text-emerald-700 tabular-nums">{item.step}</span>
                {' '}
                {item.title}
              </h3>
              <p className="text-slate-600 text-sm mt-3 leading-relaxed">{item.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    ),
    stores: (
      <Card key="stores" id="cashback-catalog" className="bg-white border-slate-200 mb-8 scroll-mt-6">
        <CardHeader>
          <CardTitle className="text-slate-900 flex items-center gap-2"><ShoppingBag className="w-5 h-5 text-emerald-600" />Katalog sklepów</CardTitle>
          <div className="flex flex-col gap-3 mt-4">
            <div className="flex gap-2 flex-wrap">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${category === cat ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  {cat === 'all' ? 'Wszystkie' : getCashbackCategoryLabel(cat, categoryCatalog)}
                </button>
              ))}
            </div>
            <CashbackAzStrip
              stores={stores}
              activeLetter={azLetter}
              onSelectLetter={(letter) => {
                setAzLetter(letter);
                if (letter) {
                  setCategory('all');
                  setSearch('');
                  setSearchInput('');
                }
              }}
              className="mb-3"
            />
            <div className="flex flex-wrap gap-2">
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    sortBy === opt.id
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {storesLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-8 h-8 animate-spin text-emerald-600" /></div>
          ) : filteredStores.length === 0 ? (
            <p className="text-center text-slate-500 py-8">Brak sklepów spełniających kryteria.</p>
          ) : showStoresByCategory && storesByCategory ? (
            <div className="space-y-10">
              {storesByCategory.map(([cat, list]) => (
                <section key={cat} aria-labelledby={`cashback-cat-${cat.replace(/\s+/g, '-')}`}>
                  <h3
                    id={`cashback-cat-${cat.replace(/\s+/g, '-')}`}
                    className="text-base font-semibold text-slate-800 mb-3 flex flex-wrap items-center gap-2"
                  >
                    <ShoppingBag className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{getCashbackCategoryLabel(cat, categoryCatalog)}</span>
                    <span className="text-slate-400 font-normal text-sm">({list.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {list.map((store, i) => renderStoreCard(store, i))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredStores.map((store, i) => renderStoreCard(store, i))}
            </div>
          )}
        </CardContent>
      </Card>
    ),
    faq: (
      <Card key="faq" className="bg-white border-slate-200 mb-8">
        <CardHeader>
          <CardTitle className="text-slate-900 text-lg">Najczęściej zadawane pytania</CardTitle>
        </CardHeader>
        <CardContent>
          <Accordion type="single" collapsible className="w-full">
            {CASHBACK_FAQ.map((item, idx) => (
              <AccordionItem key={item.q} value={`faq-${idx}`}>
                <AccordionTrigger className="text-slate-900">{item.q}</AccordionTrigger>
                <AccordionContent className="text-slate-600 text-sm leading-relaxed">{item.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent>
      </Card>
    ),
    transactions: (
      <Card key="transactions" className="bg-white border-slate-200 mb-8">
        <CardHeader><CardTitle className="text-slate-900 flex items-center gap-2"><Coins className="w-5 h-5 text-yellow-600" />Historia transakcji cashback</CardTitle></CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <p className="text-center text-slate-500 py-8"><Gift className="w-10 h-10 mx-auto mb-3 opacity-50" />Brak transakcji. Zacznij od kliknięcia w jeden ze sklepów powyżej.</p>
          ) : (
            <div className="space-y-3">
              {transactions.map((tx) => {
                const cfg = statusConfig[tx.status] || statusConfig.pending;
                const Icon = cfg.icon;
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className={`w-5 h-5 ${cfg.color.split(' ')[1]} shrink-0`} />
                      <div className="min-w-0">
                        <p className="text-slate-900 font-medium">{storeName(tx.store_id)}</p>
                        <p className="text-slate-500 text-xs">
                          Zamówienie: {Number(tx.order_amount).toFixed(2)} zł
                          {tx.created_at ? ` • ${new Date(tx.created_at).toLocaleDateString('pl-PL')}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-emerald-700 font-bold flex justify-end">
                        <NetPunktAmount
                          value={Math.floor(Number(tx.cashback_amount || 0) * pointRate)}
                          signed
                          className="text-emerald-700"
                        />
                      </p>
                      <Badge className={cfg.color}>{cfg.label}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    ),
  };

  const referralLink = profile?.referral_code
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/#/Referrals?ref=${profile.referral_code}`
    : '';

  return (
    <div className="min-h-screen bg-slate-50">
      <CashbackHeroBanner
        copy={copy}
        pendingPoints={pendingPoints}
        referralLink={referralLink}
        showReferral={!!profile?.referral_code}
        storeCount={stores.length}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        onSearchSubmit={applySearch}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8">
        {pageConfig.sectionOrder.filter((id) => id !== 'wallet').map((id) => sectionBlocks[id]).filter(Boolean)}
      </div>

    </div>
  );
}