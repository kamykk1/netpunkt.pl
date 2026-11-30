import React, { useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Gift, Coins, Clock, CheckCircle, XCircle, ShoppingBag, Loader2,
  ExternalLink, TicketPercent, Wallet, ArrowUpRight, Users, Store,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const statusConfig = {
  pending: { color: 'bg-amber-100 text-amber-700', icon: Clock, label: 'Oczekuje' },
  approved: { color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle, label: 'Zatwierdzone' },
  declined: { color: 'bg-red-100 text-red-600', icon: XCircle, label: 'Odrzucone' },
};

function StoreLogo({ store, className = 'w-12 h-12' }) {
  if (store.logo_url) {
    return <img src={store.logo_url} alt={store.name} className={`${className} rounded-lg object-cover border border-slate-200`} />;
  }
  return (
    <div className={`${className} rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white font-bold text-lg`}>
      {store.name?.charAt(0)?.toUpperCase() || <Store className="w-5 h-5" />}
    </div>
  );
}

function CashbackButton({ store, user }) {
  const [opening, setOpening] = useState(false);

  const openStore = async () => {
    if (!user) {
      toast.error('Zaloguj się, aby aktywować cashback.');
      return;
    }
    setOpening(true);
    // Okno otwieramy OD RAZU w reakcji na kliknięcie — przeglądarki blokują
    // window.open wywołane po zakończeniu fetch (utrata kontekstu gestu).
    const win = window.open('about:blank', '_blank');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('no session');

      const functionUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/cashback-redirect?store_id=${store.id}`;
      // POST: funkcja zwraca wówczas JSON z linkiem. GET zwróciłby 302, za którym
      // fetch podążyłby w tle i wywalił się na CORS — stąd błąd i zamykanie karty.
      const res = await fetch(functionUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.redirect_url) throw new Error(data.error || 'redirect failed');

      if (win && !win.closed) {
        win.location.href = data.redirect_url;
      } else {
        window.open(data.redirect_url, '_blank', 'noopener,noreferrer');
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
    <Button onClick={openStore} disabled={opening} className="w-full mt-4 bg-cyan-600 hover:bg-cyan-500 text-white">
      {opening
        ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
        : <ExternalLink className="w-4 h-4 mr-2" />}
      Przejdź do sklepu i aktywuj cashback
    </Button>
  );
}

function CouponList({ storeId }) {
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
    <div className="mt-4 space-y-2">
      {coupons.map((c) => {
        const expired = c.expires_at && new Date(c.expires_at) < new Date();
        return (
          <div key={c.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-100/80 border border-slate-200">
            <div className="min-w-0">
              <p className="text-slate-900 text-sm font-medium flex items-center gap-2">
                <TicketPercent className="w-4 h-4 text-amber-600 shrink-0" />{c.title}
              </p>
              {c.description && <p className="text-slate-500 text-xs mt-0.5 truncate">{c.description}</p>}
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

export default function Cashback() {
  const [selectedStore, setSelectedStore] = useState(null);
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');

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
      const { data, error } = await supabase
        .from('site_settings')
        .select('setting_key, setting_value')
        .in('setting_key', ['cashback_point_rate']);
      if (error) throw error;
      return data ?? [];
    },
  });
  const pointRateSetting = settingsRows.find((s) => s.setting_key === 'cashback_point_rate')?.setting_value ?? '100';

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
  const selected = stores.find((s) => s.id === selectedStore) || null;

  const categories = useMemo(
    () => ['all', ...Array.from(new Set(stores.map((s) => s.category).filter(Boolean)))],
    [stores],
  );

  const filteredStores = useMemo(
    () => stores.filter((s) => {
      const matchesCategory = category === 'all' || s.category === category;
      const matchesSearch = !search || s.name.toLowerCase().includes(search.toLowerCase());
      return matchesCategory && matchesSearch;
    }),
    [stores, category, search],
  );

  const pendingPln = transactions.filter((t) => t.status === 'pending').reduce((sum, t) => sum + Number(t.cashback_amount || 0), 0);
  const approvedPln = transactions.filter((t) => t.status === 'approved').reduce((sum, t) => sum + Number(t.cashback_amount || 0), 0);

  const pointRate = Number(pointRateSetting) || 100;
  const pendingPoints = Math.floor(pendingPln * pointRate);
  const approvedPoints = Math.floor(approvedPln * pointRate);

  const fmtPct = (v) => `${String(v).replace('.', ',')}%`;

  const rateLabel = (store) => store.rate_type === 'percent'
    ? `Zwrot od ${fmtPct(Number(store.rate_value))}${store.max_rate ? ` do ${fmtPct(Number(store.max_rate))}` : ''} cashbacku`
    : `${fmtPct(Number(store.rate_value))} zł za zamówienie`;

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900">Cashback i kupony</h1>
          <p className="text-slate-500 mt-1">Kupuj przez nasze linki, zbieraj cashback i wypłacaj go w punktach.</p>
        </motion.div>

        {/* Wallet summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <Card className="bg-emerald-50 border-emerald-200">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-slate-500 text-sm">Zatwierdzony cashback</p>
                <p className="text-3xl font-bold text-slate-900 mt-1">{approvedPln.toFixed(2)} zł</p>
              </div>
              <CheckCircle className="w-8 h-8 text-emerald-600" />
            </CardContent>
          </Card>
          <Card className="bg-amber-50 border-amber-200">
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-slate-500 text-sm">Oczekujący cashback</p>
                <p className="text-3xl font-bold text-slate-900 mt-1">{pendingPln.toFixed(2)} zł</p>
              </div>
              <Clock className="w-8 h-8 text-amber-600" />
            </CardContent>
          </Card>
          <Card className="bg-white border-amber-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-sm">Oczekujące punkty</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">{pendingPoints.toLocaleString()} pkt</p>
                  <p className="text-slate-400 text-xs mt-1">Z transakcji oczekujących na zatwierdzenie</p>
                </div>
                <Clock className="w-8 h-8 text-amber-600" />
              </div>
            </CardContent>
          </Card>
          <Card className="bg-white border-emerald-200">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-sm">Punkty z zatwierdzonych</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">{approvedPoints.toLocaleString()} pkt</p>
                  <p className="text-slate-400 text-xs mt-1">Automatycznie dodane do Twojego konta</p>
                </div>
                <Coins className="w-8 h-8 text-emerald-600" />
              </div>
              <Button onClick={() => setPayoutOpen(true)} className="w-full mt-4 bg-emerald-600 hover:bg-emerald-700 text-white">
                <Wallet className="w-4 h-4 mr-2" />Wypłać punkty
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* How it works + referral */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <Card className="bg-cyan-50 border-cyan-200">
            <CardContent className="p-6">
              <h3 className="text-lg font-semibold text-slate-900 mb-3">Jak działa cashback?</h3>
              <ol className="text-slate-600 text-sm leading-relaxed space-y-1.5 list-decimal list-inside">
                <li>Kliknij „Przejdź do sklepu" — cashback aktywuje się automatycznie.</li>
                <li>Zrób zakupy normalnie w sklepie (bez usuwania cookies).</li>
                <li>Transakcja pojawi się jako „Oczekująca", a po zatwierdzeniu przez sklep punkty trafią do Twojego portfela.</li>
              </ol>
            </CardContent>
          </Card>
          {profile?.referral_code && (
            <Card className="bg-purple-50 border-purple-200">
              <CardContent className="p-6">
                <h3 className="text-lg font-semibold text-slate-900 mb-3 flex items-center gap-2"><Users className="w-5 h-5 text-purple-600" />Poleć i zarabiaj</h3>
                <p className="text-slate-600 text-sm">Za każdego poleconego znajomego dostajesz <strong>10%</strong> wartości jego zatwierdzonego cashbacku — na bieżąco, automatycznie.</p>
                <div className="mt-3 flex gap-2">
                  <Input readOnly value={`${window.location.origin}/#/Referrals?ref=${profile.referral_code}`} className="bg-white border-slate-300 text-xs" />
                  <Button
                    variant="outline" size="sm" className="border-purple-300 text-purple-700 shrink-0"
                    onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/#/Referrals?ref=${profile.referral_code}`); toast.success('Link skopiowany'); }}
                  >Kopiuj</Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Stores */}
        <Card className="bg-white border-slate-200 mb-8">
          <CardHeader>
            <CardTitle className="text-slate-900 flex items-center gap-2"><ShoppingBag className="w-5 h-5 text-cyan-600" />Sklepy z cashbackiem</CardTitle>
            <div className="flex flex-col sm:flex-row gap-3 mt-3">
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Szukaj sklepu..." className="sm:max-w-xs border-slate-300" />
              <div className="flex gap-2 flex-wrap">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${category === cat ? 'bg-cyan-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  >
                    {cat === 'all' ? 'Wszystkie' : cat}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {storesLoading ? (
              <div className="flex justify-center py-8"><Loader2 className="w-8 h-8 animate-spin text-cyan-600" /></div>
            ) : filteredStores.length === 0 ? (
              <p className="text-center text-slate-500 py-8">Brak sklepów spełniających kryteria.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredStores.map((store, i) => (
                  <motion.div
                    key={store.id}
                    initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.04, 0.3) }}
                    className="p-5 rounded-xl bg-slate-50 border border-slate-200 hover:border-cyan-300 hover:shadow-md transition-all cursor-pointer text-left"
                    onClick={() => setSelectedStore(store.id)}
                  >
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <StoreLogo store={store} className="w-14 h-14" />
                        <div className="min-w-0">
                          <p className="text-slate-900 font-semibold truncate">{store.name}</p>
                          <p className="text-slate-500 text-xs">
                            {store.rate_type === 'percent'
                              ? `od ${fmtPct(Number(store.rate_value))}${store.max_rate ? ` do ${fmtPct(Number(store.max_rate))}` : ''}`
                              : `${fmtPct(Number(store.rate_value))} zł za zamówienie`}
                          </p>
                        </div>
                      </div>
                      <Badge className="bg-emerald-100 text-emerald-700 shrink-0 text-sm font-bold px-2.5 py-1">
                        {store.rate_type === 'percent'
                          ? (store.max_rate ? `do ${fmtPct(Number(store.max_rate))}` : fmtPct(Number(store.rate_value)))
                          : `${fmtPct(Number(store.rate_value))} zł`}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-end text-xs text-slate-500 mt-3 pt-3 border-t border-slate-200">
                      <span className="flex items-center gap-1 font-medium text-slate-700">
                        <TicketPercent className="w-3.5 h-3.5 text-amber-600" />
                        {couponCounts[store.id] || 0} kuponów
                      </span>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Transactions */}
        <Card className="bg-white border-slate-200 mb-8">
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

        {/* Payouts */}
        <Card className="bg-white border-slate-200">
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
      </div>

      <Dialog open={!!selectedStore} onOpenChange={(o) => !o && setSelectedStore(null)}>
        <DialogContent className="bg-white border-slate-200 sm:max-w-lg w-[calc(100vw-2rem)] max-h-[85vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="text-slate-900 flex items-center gap-3">
                  <StoreLogo store={selected} className="w-10 h-10" />
                  <span className="truncate">{selected.name}</span>
                  <Badge className="bg-emerald-100 text-emerald-700 shrink-0">
                    {selected.rate_type === 'percent'
                      ? `od ${fmtPct(Number(selected.rate_value))}${selected.max_rate ? ` do ${fmtPct(Number(selected.max_rate))}` : ''}`
                      : `${fmtPct(Number(selected.rate_value))} zł`}
                  </Badge>
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <p className="text-slate-700 text-sm font-medium">{rateLabel(selected)}</p>
                {selected.description && <p className="text-slate-500 text-sm">{selected.description}</p>}
                <CashbackButton store={selected} user={user} />
                <CouponList storeId={selected.id} />
                <CashbackButton store={selected} user={user} />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <PayoutDialog open={payoutOpen} onClose={() => setPayoutOpen(false)} balance={profile?.points_balance ?? 0} />
    </div>
  );
}
