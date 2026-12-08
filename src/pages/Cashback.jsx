import React, { useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Gift, Coins, Clock, CheckCircle, XCircle, ShoppingBag, Loader2,
  Wallet, ArrowUpRight, Users, Search, Sparkles, Percent,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion';
import StoreCard from '@/components/cashback/StoreCard.jsx';
import {
  CASHBACK_FAQ,
  effectiveCashbackRate,
  parseUserSharePercent,
} from '@/lib/cashbackHelpers';
import { CASHBACK_PAGE_CONFIG_KEY, parseCashbackPageConfig } from '@/lib/cashbackPageConfig';
import { usePageSeo } from '@/hooks/usePageSeo';

const statusConfig = {
  pending: { color: 'bg-amber-100 text-amber-700', icon: Clock, label: 'Oczekuje' },
  approved: { color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle, label: 'Zatwierdzone' },
  declined: { color: 'bg-red-100 text-red-600', icon: XCircle, label: 'Odrzucone' },
};

function PayoutDialog({ open, onClose, balance }) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('points');
  const [details, setDetails] = useState('');

  const requestMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('cashback_request_payout', {
        p_amount: Number(amount),
        p_method: method,
        p_details: details || null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cashbackWallet'] });
      queryClient.invalidateQueries({ queryKey: ['cashbackPayouts'] });
      toast.success('Wniosek o wypłatę złożony. Punkty zostały zablokowane do czasu decyzji administratora.');
      onClose();
      setAmount('');
      setDetails('');
    },
    onError: (err) => toast.error(err?.message?.replace(/^.*?: /, '') || 'Nie udało się złożyć wniosku.'),
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-white border-slate-200 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-slate-900">Wypłać punkty</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="text-slate-700">Kwota (dostępne: {balance.toLocaleString()} pkt)</Label>
            <Input
              type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)}
              placeholder="np. 500" className="mt-1.5 border-slate-300"
            />
          </div>
          <div>
            <Label className="text-slate-700">Metoda</Label>
            <select
              value={method} onChange={(e) => setMethod(e.target.value)}
              className="mt-1.5 w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              <option value="points">Punkty systemowe</option>
              <option value="bank_transfer">Przelew bankowy</option>
              <option value="paypal">PayPal</option>
              <option value="crypto">Kryptowaluta</option>
            </select>
          </div>
          <div>
            <Label className="text-slate-700">Dane do wypłaty (nr konta, e-mail PayPal itp.)</Label>
            <Textarea
              value={details} onChange={(e) => setDetails(e.target.value)}
              placeholder="Uzupełnij, jeśli metoda wymaga danych" className="mt-1.5 border-slate-300" rows={2}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="border-slate-300 text-slate-700">Anuluj</Button>
          <Button
            onClick={() => requestMutation.mutate()}
            disabled={requestMutation.isPending || !amount || Number(amount) <= 0 || Number(amount) > balance}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {requestMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Wallet className="w-4 h-4 mr-2" />}
            Złóż wniosek
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const SORT_OPTIONS = [
  { id: 'featured', label: 'Polecane' },
  { id: 'rate', label: 'Najwyższy %' },
  { id: 'name', label: 'Nazwa A–Z' },
  { id: 'coupons', label: 'Najwięcej kuponów' },
];

export default function Cashback() {
  usePageSeo({
    title: 'Cashback i kupony',
    description: 'Zwrot części ceny zakupów w setkach sklepów. Aktywuj cashback jednym kliknięciem, kopiuj kody rabatowe i wypłacaj punkty na NetPunkt.',
    canonicalPath: '/#/Cashback',
  });

  const [payoutOpen, setPayoutOpen] = useState(false);
  const [category, setCategory] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('featured');

  const applySearch = () => setSearch(searchInput.trim());

  const { data: user } = useQuery({ queryKey: ['currentUser'], queryFn: () => base44.auth.me() });

  const { data: stores = [], isLoading: storesLoading } = useQuery({
    queryKey: ['cashbackStores'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_stores')
        .select('id, name, slug, logo_url, description, category, network, rate_type, rate_value, max_rate, is_active')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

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

  const { data: payouts = [] } = useQuery({
    queryKey: ['cashbackPayouts', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_payouts')
        .select('id, amount, payment_method, status, created_at, decided_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);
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

  const categories = useMemo(
    () => ['all', ...Array.from(new Set(stores.map((s) => s.category).filter(Boolean)))],
    [stores],
  );

  const filteredStores = useMemo(() => {
    let list = stores.filter((s) => {
      const matchesCategory = category === 'all' || s.category === category;
      const q = search.trim().toLowerCase();
      const matchesSearch = !q
        || s.name.toLowerCase().includes(q)
        || (s.category && s.category.toLowerCase().includes(q));
      return matchesCategory && matchesSearch;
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
  }, [stores, category, search, sortBy, couponCounts, userSharePercent]);

  const featuredStores = useMemo(() => {
    const byRate = [...stores].sort(
      (a, b) => effectiveCashbackRate(b, userSharePercent) - effectiveCashbackRate(a, userSharePercent),
    );
    return byRate.slice(0, 6);
  }, [stores, userSharePercent]);

  const featuredIds = useMemo(() => new Set(featuredStores.map((s) => s.id)), [featuredStores]);

  const pendingPln = transactions.filter((t) => t.status === 'pending').reduce((sum, t) => sum + Number(t.cashback_amount || 0), 0);
  const approvedPln = transactions.filter((t) => t.status === 'approved').reduce((sum, t) => sum + Number(t.cashback_amount || 0), 0);

  const pointRate = Number(pointRateSetting) || 100;
  const pendingPoints = Math.floor(pendingPln * pointRate);
  const approvedPoints = Math.floor(approvedPln * pointRate);

  const walletGrid = (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 mt-4">
      <Card className="bg-emerald-50 border-emerald-200 shadow-md">
        <CardContent className="p-3 sm:p-4">
          <p className="text-slate-500 text-[11px] sm:text-xs leading-tight line-clamp-2">{copy.wallet_approved_label}</p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">{approvedPln.toFixed(2)} zł</p>
          <CheckCircle className="w-5 h-5 text-emerald-600 mt-1" />
        </CardContent>
      </Card>
      <Card className="bg-amber-50 border-amber-200 shadow-md">
        <CardContent className="p-3 sm:p-4">
          <p className="text-slate-500 text-[11px] sm:text-xs leading-tight line-clamp-2">{copy.wallet_pending_label}</p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">{pendingPln.toFixed(2)} zł</p>
          <Clock className="w-5 h-5 text-amber-600 mt-1" />
        </CardContent>
      </Card>
      <Card className="bg-white border-amber-200 shadow-md">
        <CardContent className="p-3 sm:p-4">
          <p className="text-slate-500 text-[11px] sm:text-xs leading-tight line-clamp-2">{copy.wallet_pending_points_label}</p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">{pendingPoints.toLocaleString()} pkt</p>
          <p className="text-slate-400 text-[10px] leading-snug line-clamp-2 mt-0.5">{copy.wallet_pending_points_hint}</p>
        </CardContent>
      </Card>
      <Card className="bg-white border-emerald-200 shadow-md">
        <CardContent className="p-3 sm:p-4 flex flex-col h-full">
          <p className="text-slate-500 text-[11px] sm:text-xs leading-tight line-clamp-2">{copy.wallet_approved_points_label}</p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">{approvedPoints.toLocaleString()} pkt</p>
          <p className="text-slate-400 text-[10px] leading-snug line-clamp-3 mt-0.5 flex-1">{copy.wallet_approved_points_hint}</p>
          <Button onClick={() => setPayoutOpen(true)} size="sm" className="w-full mt-2 h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
            <Wallet className="w-3.5 h-3.5 mr-1" />{copy.payout_button}
          </Button>
        </CardContent>
      </Card>
    </div>
  );

  const statsLine = (
    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs sm:text-sm text-emerald-50">
      <span className="inline-flex items-center gap-1.5"><ShoppingBag className="w-3.5 h-3.5 shrink-0" />{stores.length} aktywnych sklepów</span>
      <span className="inline-flex items-center gap-1.5"><Percent className="w-3.5 h-3.5 shrink-0" />Stawki aktualizowane automatycznie</span>
      <span className="inline-flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 shrink-0" />Kupony + cashback w jednym miejscu</span>
    </div>
  );

  const sectionBlocks = {
    featured: !storesLoading && featuredStores.length > 0 && !search && category === 'all' ? (
      <div key="featured" className="mb-8">
        <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-500" /> Najwyższy cashback teraz
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {featuredStores.map((store, i) => (
            <StoreCard
              key={store.id}
              store={store}
              couponCount={couponCounts[store.id] || 0}
              index={i}
              featured
              userSharePercent={userSharePercent}
            />
          ))}
        </div>
      </div>
    ) : null,
    how_it_works: (
      <div key="how_it_works" className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {(copy.steps || []).map((item) => (
          <Card key={item.step} className="bg-white border-slate-200">
            <CardContent className="p-5">
              <span className="inline-flex w-8 h-8 items-center justify-center rounded-full bg-emerald-600 text-white text-sm font-bold">{item.step}</span>
              <h3 className="text-base font-semibold text-slate-900 mt-3">{item.title}</h3>
              <p className="text-slate-600 text-sm mt-1.5 leading-relaxed">{item.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    ),
    stores: (
      <Card key="stores" className="bg-white border-slate-200 mb-8">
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
                  {cat === 'all' ? 'Wszystkie' : cat}
                </button>
              ))}
            </div>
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
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredStores.map((store, i) => (
                <StoreCard
                  key={store.id}
                  store={store}
                  couponCount={couponCounts[store.id] || 0}
                  index={i}
                  featured={featuredIds.has(store.id) && !search && category === 'all'}
                  userSharePercent={userSharePercent}
                />
              ))}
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
                      <p className="text-emerald-700 font-bold">+{Number(tx.cashback_amount).toFixed(2)} zł</p>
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
    payouts: (
      <Card key="payouts" className="bg-white border-slate-200">
        <CardHeader><CardTitle className="text-slate-900 flex items-center gap-2"><ArrowUpRight className="w-5 h-5 text-emerald-600" />Wnioski o wypłatę</CardTitle></CardHeader>
        <CardContent>
          {payouts.length === 0 ? (
            <p className="text-center text-slate-500 py-8">Brak wniosków o wypłatę.</p>
          ) : (
            <div className="space-y-3">
              {payouts.map((p) => {
                const cfg = {
                  requested: { color: 'bg-amber-100 text-amber-700', label: 'Oczekuje na decyzję' },
                  paid: { color: 'bg-emerald-100 text-emerald-700', label: 'Wypłacono' },
                  rejected: { color: 'bg-red-100 text-red-600', label: 'Odrzucono (punkty zwrócone)' },
                }[p.status] || { color: 'bg-slate-100 text-slate-600', label: p.status };
                return (
                  <div key={p.id} className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <p className="text-slate-900 font-bold">{p.amount.toLocaleString()} pkt</p>
                      <p className="text-slate-500 text-xs">{p.created_at ? new Date(p.created_at).toLocaleDateString('pl-PL') : ''}</p>
                    </div>
                    <Badge className={cfg.color}>{cfg.label}</Badge>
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
      <section className="bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_min(20rem,34%)] gap-x-6 gap-y-3 items-start">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight lg:col-start-1 lg:row-start-1">
                {copy.hero_title}
              </h1>
              {profile?.referral_code && (
                <div className="lg:col-start-2 lg:row-start-1 rounded-xl bg-emerald-500/90 border border-emerald-300/50 p-3 shadow-lg shadow-emerald-900/25 w-full">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5 text-white">
                    <Users className="w-4 h-4" />{copy.referral_title}
                  </h3>
                  <p className="text-emerald-50 text-xs mt-1 leading-snug line-clamp-3">{copy.referral_body}</p>
                  <div className="mt-2 flex gap-2">
                    <Input readOnly value={referralLink} className="h-8 text-[10px] bg-white/95 border-0 text-slate-800" />
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 shrink-0 bg-white text-emerald-800 hover:bg-emerald-50"
                      onClick={() => { navigator.clipboard.writeText(referralLink); toast.success('Link skopiowany'); }}
                    >
                      Kopiuj
                    </Button>
                  </div>
                </div>
              )}
              <p className="text-emerald-50/90 max-w-2xl text-sm sm:text-base leading-snug lg:col-start-1 lg:row-start-2">
                {copy.hero_subtitle}
              </p>

              <div className="lg:col-start-1 lg:row-start-3 flex gap-2 min-w-0 w-full">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-emerald-700/70" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') applySearch(); }}
                    placeholder="Szukaj sklepu (np. moda, elektronika)…"
                    className="pl-11 h-10 sm:h-11 bg-white text-slate-900 border-0 shadow-lg shadow-emerald-900/20 rounded-xl"
                  />
                </div>
                <Button
                  type="button"
                  onClick={applySearch}
                  className="h-10 sm:h-11 px-3 sm:px-4 bg-white text-emerald-800 hover:bg-emerald-50 shadow-lg shadow-emerald-900/20 rounded-xl shrink-0"
                >
                  <Search className="w-4 h-4 sm:mr-1.5" />
                  <span className="hidden sm:inline">Szukaj</span>
                </Button>
              </div>

              <div className="lg:col-start-1 lg:row-start-4 w-full">{statsLine}</div>
              <div className="lg:col-span-full w-full">{walletGrid}</div>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {pageConfig.sectionOrder.filter((id) => id !== 'wallet').map((id) => sectionBlocks[id]).filter(Boolean)}
      </div>

      <PayoutDialog open={payoutOpen} onClose={() => setPayoutOpen(false)} balance={profile?.points_balance ?? 0} />
    </div>
  );
}