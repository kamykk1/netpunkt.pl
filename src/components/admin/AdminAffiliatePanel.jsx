import React, { useMemo, useState } from 'react';
import { supabase, getAnonKey, getSupabaseUrl } from '@/lib/supabase';
import { AdminSwitch } from '@/components/admin/AdminToggle';
import { upsertSiteSetting, loadAdminSiteSettings } from '@/lib/siteSettingsSave';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ShoppingBag, Package, Loader2, CheckCircle2, XCircle, Clock,
  ExternalLink, Trash2, Edit2, RefreshCw, Star, Image as ImageIcon,
  Truck, AlertCircle, Search, Inbox, Layers, Workflow, Network,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AdminCheckbox } from '@/components/admin/AdminToggle';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';

import { openExternalUrl, sanitizeExternalUrl } from '@/lib/safeUrl';
import { navigateAdminTab } from '@/lib/adminPanelNav';
import AdminShopAnalytics from '@/components/admin/AdminShopAnalytics.jsx';

function affiliateApiBase() {
  const base = (getSupabaseUrl() || import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  if (!base) throw new Error('Brak adresu API — odśwież stronę lub sprawdź konfigurację VPS.');
  return base;
}

async function callAffiliateApi(action, method = 'GET', body = null) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Brak sesji — zaloguj się ponownie.');
  const anon = getAnonKey();
  if (!anon) throw new Error('Brak klucza API — poczekaj na załadowanie strony i spróbuj ponownie.');
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      apikey: anon,
    },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${affiliateApiBase()}/functions/v1/proxy-affiliate-products?action=${action}`, opts);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 403 && json.error === 'Forbidden') {
      throw new Error(
        'Odmowa dostępu (Forbidden) — sprawdź ALLOWED_ORIGINS na VPS (domena panelu) oraz uprawnienia moderatora.',
      );
    }
    throw new Error(json.error || json.hint || `Błąd API: ${res.status}`);
  }
  return json;
}

async function triggerSync() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Brak sesji — zaloguj się ponownie.');
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
    apikey: getAnonKey(),
  };
  const res = await fetch(`${affiliateApiBase()}/functions/v1/proxy-affiliate-products?action=sync`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'sync' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 403) {
      throw new Error('Brak uprawnień moderatora — import wymaga roli moderatora na koncie.');
    }
    if (res.status === 401) {
      throw new Error('Sesja wygasła — odśwież stronę i zaloguj się ponownie.');
    }
    throw new Error(
      data.error || data.hint || `Synchronizacja HTTP ${res.status} — sprawdź wdrożenie funkcji proxy-affiliate-products.`,
    );
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

const STATUS_CFG = {
  pending: { label: 'Oczekuje', color: 'bg-amber-100 text-amber-700', icon: Clock },
  approved: { label: 'Zatwierdzone', color: 'bg-blue-100 text-blue-700', icon: CheckCircle2 },
  ordered: { label: 'Zamówione', color: 'bg-cyan-100 text-cyan-700', icon: Truck },
  confirmed: { label: 'Potwierdzone', color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle2 },
  completed: { label: 'Zrealizowane', color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle2 },
  rejected: { label: 'Odrzucone', color: 'bg-red-100 text-red-600', icon: XCircle },
};

const OFFER_STATUS_CFG = {
  pending: { label: 'Do akceptacji', color: 'bg-amber-100 text-amber-700' },
  active: { label: 'W sklepie', color: 'bg-emerald-100 text-emerald-700' },
  inactive: { label: 'Wyłączona', color: 'bg-slate-200 text-slate-600' },
};

const NETWORK_LABEL = { admitad: 'Admitad', mylead: 'MyLead', tradedoubler: 'TradeDoubler' };
const MARKETPLACE_LABEL = { aliexpress: 'AliExpress', allegro: 'Allegro' };

export default function AdminAffiliatePanel() {
  const queryClient = useQueryClient();
  const [editingOffer, setEditingOffer] = useState(null);
  const [orderAction, setOrderAction] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [networkFilter, setNetworkFilter] = useState('all');
  const [marketplaceFilter, setMarketplaceFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);
  const [lastSync, setLastSync] = useState(null);

  const { data: offersData, isLoading: offersLoading, isError: offersError, error: offersErr } = useQuery({
    queryKey: ['adminAffiliateOffers'],
    queryFn: () => callAffiliateApi('admin-list'),
    retry: 1,
  });

  const { data: ordersData, isLoading: ordersLoading, isError: ordersError, error: ordersErr } = useQuery({
    queryKey: ['adminAffiliateOrders'],
    queryFn: () => callAffiliateApi('admin-orders'),
    retry: 1,
  });

  const { data: translateSettings, isError: translateError, error: translateErr } = useQuery({
    queryKey: ['affiliateTranslateSetting'],
    queryFn: () => loadAdminSiteSettings(['affiliate_translate_to_pl', 'cashback_translate_to_pl']),
  });

  const affTranslate = translateSettings?.affiliate_translate_to_pl ?? '';
  const translateEnabled =
    affTranslate === 'true'
    || (affTranslate !== 'false' && translateSettings?.cashback_translate_to_pl !== 'false');

  const translateMutation = useMutation({
    mutationFn: (enabled) =>
      upsertSiteSetting('affiliate_translate_to_pl', enabled ? 'true' : 'false', 'affiliate'),
    onSuccess: (_, enabled) => {
      toast.success(enabled ? 'Tłumaczenie przy imporcie włączone' : 'Tłumaczenie przy imporcie wyłączone');
      queryClient.invalidateQueries({ queryKey: ['affiliateTranslateSetting'] });
    },
    onError: (e) => toast.error(e?.message || 'Nie udało się zapisać ustawienia'),
  });

  const syncMutation = useMutation({
    mutationFn: triggerSync,
    onSuccess: (data) => {
      setLastSync(data);
      const queueHint = data.pending_review
        ? ' Nowe pozycje trafiły do kolejki „Do akceptacji”.'
        : '';
      const hintLines = (data.networks ?? [])
        .filter((n) => n.hint)
        .map((n) => `${NETWORK_LABEL[n.network] || n.network}: ${n.hint}`)
        .join(' ');
      if (data.hint) {
        toast.message(data.hint, { duration: 8000 });
      }
      if (data.total_fetched === 0) {
        toast.warning(
          `Nic nie pobrano z sieci.${hintLines ? ` ${hintLines}` : ' Zapisz klucze API i ID kampanii AliExpress w Ustawieniach.'}`,
        );
      } else if (data.inserted === 0 && data.updated === 0 && data.skipped > 0) {
        toast.warning(
          `Pobrano ${data.total_fetched}, ale nic nie zapisano (pominięto: ${data.skipped}${data.skipped_no_tracking_url ? `, bez linku: ${data.skipped_no_tracking_url}` : ''}).`,
        );
      } else {
        toast.success(
          `Pobrano ${data.total_fetched} z sieci · +${data.inserted} nowych · ${data.updated} zaktualizowanych.${queueHint}`,
        );
      }
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateOffers'] });
    },
    onError: (e) => toast.error(e.message || 'Synchronizacja nie powiodła się'),
  });

  const updateOfferMutation = useMutation({
    mutationFn: (payload) => callAffiliateApi('admin-update', 'POST', payload),
    onSuccess: () => {
      toast.success('Oferta zaktualizowana');
      setEditingOffer(null);
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateOffers'] });
    },
    onError: () => toast.error('Błąd aktualizacji oferty'),
  });

  const bulkMutation = useMutation({
    mutationFn: (payload) => callAffiliateApi('admin-bulk-update', 'POST', payload),
    onSuccess: (data, vars) => {
      const n = data?.count ?? vars.ids.length;
      toast.success(`Opublikowano / zaktualizowano ${n} ofert`);
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateOffers'] });
    },
    onError: (e) => toast.error(e?.message || 'Błąd zmiany zbiorczej'),
  });

  const activateQueueMutation = useMutation({
    mutationFn: () => callAffiliateApi(
      'admin-activate-pending',
      'POST',
      { marketplace: marketplaceFilter === 'all' ? null : marketplaceFilter, limit: 2000 },
    ),
    onSuccess: (data) => {
      const n = data?.activated ?? data?.count ?? 0;
      toast.success(n > 0 ? `Publikacja kolejki: ${n} ofert w sklepie` : 'Brak ofert pending z linkiem śledzącym do publikacji');
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateOffers'] });
    },
    onError: (e) => toast.error(e?.message || 'Nie udało się opublikować kolejki'),
  });

  const deleteOfferMutation = useMutation({
    mutationFn: (id) => callAffiliateApi('admin-delete', 'POST', { id }),
    onSuccess: () => {
      toast.success('Oferta usunięta');
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateOffers'] });
    },
  });

  const orderStatusMutation = useMutation({
    mutationFn: (payload) => callAffiliateApi('admin-approve-order', 'POST', payload),
    onSuccess: () => {
      toast.success('Status zamówienia zapisany');
      setOrderAction(null);
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateOrders'] });
    },
    onError: () => toast.error('Błąd zamówienia'),
  });

  const offers = offersData?.offers || [];
  const orders = ordersData?.orders || [];

  const pendingOffers = useMemo(
    () => offers.filter((o) => o.status === 'pending'),
    [offers],
  );

  const filterOffers = (list) => list.filter((o) => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || o.name?.toLowerCase().includes(q) || o.category?.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
    const matchesNet = networkFilter === 'all' || o.source_network === networkFilter;
    const matchesMp = marketplaceFilter === 'all' || (o.marketplace || 'aliexpress') === marketplaceFilter;
    return matchesSearch && matchesStatus && matchesNet && matchesMp;
  });

  const catalogOffers = useMemo(
    () => filterOffers(offers.filter((o) => o.status !== 'pending')),
    [offers, search, statusFilter, networkFilter, marketplaceFilter],
  );

  const queueOffers = useMemo(
    () => filterOffers(pendingOffers),
    [pendingOffers, search, networkFilter, marketplaceFilter],
  );

  const pendingOrders = orders.filter((o) => o.status === 'pending');
  const pipelineOrders = orders.filter((o) => o.status !== 'pending' && o.status !== 'rejected');

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAllQueue = () => {
    const ids = queueOffers.map((o) => o.id);
    setSelectedIds((prev) => (prev.length === ids.length ? [] : ids));
  };

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Workflow className="w-7 h-7 text-orange-600" />
            Sklep partnerski — AliExpress, Allegro
          </h2>
          <p className="text-slate-600 text-sm mt-2 max-w-2xl leading-relaxed">
            Import z <strong>Admitad, MyLead i TradeDoubler</strong> (promocje i linki, nie pełny katalog SKU).
            Workflow: <span className="text-orange-700">Import → akceptacja → katalog punktowy → zamówienia użytkowników</span>.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            className="border-emerald-300 text-emerald-800"
            onClick={() => navigateAdminTab('affiliate-sync-hub')}
          >
            <Network className="w-4 h-4 mr-2" />
            Hub synchronizacji
          </Button>
          <Button
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white"
          >
            {syncMutation.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Importuj z sieci…</>
            ) : (
              <><RefreshCw className="w-4 h-4 mr-2" /> Tylko sklep</>
            )}
          </Button>
        </div>
      </motion.div>

      <Card className="border-slate-200 bg-white">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-900">Tłumaczenie ofert na polski przy imporcie</p>
            <p className="text-xs text-slate-500 mt-0.5">Nazwy i opisy z Admitad / MyLead / TradeDoubler (bez kodów kuponów).</p>
          </div>
          <motion.div className="flex items-center gap-2 shrink-0">
            {translateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin text-orange-600" /> : null}
            <span className="text-sm font-bold uppercase tracking-wide text-slate-600">
              {translateEnabled ? 'Wł.' : 'Wył.'}
            </span>
            <AdminSwitch
              checked={translateEnabled}
              disabled={translateMutation.isPending || translateError}
              onCheckedChange={(v) => translateMutation.mutate(v)}
            />
          </motion.div>
        </CardContent>
      </Card>

      {(offersError || ordersError || translateError) && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4 flex gap-2 text-sm text-red-800">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              {offersError && <p>{offersErr?.message || 'Nie udało się wczytać ofert.'}</p>}
              {ordersError && <p>{ordersErr?.message || 'Nie udało się wczytać zamówień.'}</p>}
              {translateError && <p>{translateErr?.message || 'Nie udało się wczytać ustawienia tłumaczenia.'}</p>}
            </div>
          </CardContent>
        </Card>
      )}

      {lastSync?.networks && (
        <Card className="border-orange-200 bg-orange-50/40">
          <CardContent className="p-4 flex flex-wrap gap-3 text-xs">
            {lastSync.networks.map((n) => (
              <div key={n.network} className="flex flex-col gap-0.5">
                <Badge variant="outline" className="bg-white">
                  {NETWORK_LABEL[n.network] || n.network}: {n.fetched} pobranych · {n.status}
                </Badge>
                {n.hint && <span className="text-amber-800 max-w-xs">{n.hint}</span>}
              </div>
            ))}
            <span className="text-slate-500 ml-auto">{lastSync.synced_at && new Date(lastSync.synced_at).toLocaleString('pl-PL')}</span>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat icon={Inbox} value={pendingOffers.length} label="Oferty w kolejce" accent="amber" />
        <Stat icon={Layers} value={offers.filter((o) => o.status === 'active').length} label="Aktywne w sklepie" accent="emerald" />
        <Stat icon={Package} value={offers.length} label="Wszystkie oferty" accent="orange" />
        <Stat icon={Clock} value={pendingOrders.length} label="Zamówienia czekają" accent="amber" />
        <Stat icon={Truck} value={orders.length} label="Zamówienia łącznie" accent="cyan" />
      </div>

      <Tabs defaultValue="queue">
        <TabsList className="bg-slate-100/80 border border-orange-200 flex flex-wrap h-auto">
          <TabsTrigger value="queue" className="data-[state=active]:bg-orange-600 data-[state=active]:text-white">
            Kolejka ({pendingOffers.length})
          </TabsTrigger>
          <TabsTrigger value="catalog" className="data-[state=active]:bg-orange-600 data-[state=active]:text-white">
            Katalog ({offers.filter((o) => o.status === 'active').length})
          </TabsTrigger>
          <TabsTrigger value="orders" className="data-[state=active]:bg-orange-600 data-[state=active]:text-white">
            Zamówienia {pendingOrders.length > 0 && <Badge className="ml-1 bg-amber-500 text-white text-[10px]">{pendingOrders.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="stats" className="data-[state=active]:bg-orange-600 data-[state=active]:text-white">
            Statystyki
          </TabsTrigger>
        </TabsList>

        <OfferFilters
          search={search}
          setSearch={setSearch}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          networkFilter={networkFilter}
          setNetworkFilter={setNetworkFilter}
          marketplaceFilter={marketplaceFilter}
          setMarketplaceFilter={setMarketplaceFilter}
          showStatus={false}
        />

        <TabsContent value="queue" className="space-y-4 mt-4">
          {queueOffers.length > 0 && (
            <div className="flex flex-wrap gap-2 items-center p-3 rounded-lg bg-amber-50 border border-amber-200">
              <AdminCheckbox checked={selectedIds.length === queueOffers.length && queueOffers.length > 0} onCheckedChange={toggleAllQueue} />
              <span className="text-sm text-slate-700">Zaznacz wszystkie ({selectedIds.length})</span>
              <Button
                size="sm"
                variant="outline"
                disabled={activateQueueMutation.isPending || bulkMutation.isPending}
                onClick={() => activateQueueMutation.mutate()}
              >
                {activateQueueMutation.isPending ? (
                  <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3 h-3 mr-1" />
                )}
                Publikuj całą kolejkę
              </Button>
              <Button
                size="sm"
                disabled={!selectedIds.length || bulkMutation.isPending}
                className="bg-emerald-600 hover:bg-emerald-500 text-white ml-auto"
                onClick={() => bulkMutation.mutate({ ids: selectedIds, status: 'active' })}
              >
                <CheckCircle2 className="w-3 h-3 mr-1" /> Publikuj zaznaczone
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!selectedIds.length || bulkMutation.isPending}
                onClick={() => bulkMutation.mutate({ ids: selectedIds, status: 'inactive' })}
              >
                Odrzuć / wyłącz
              </Button>
            </div>
          )}
          {offersLoading ? <Loading /> : queueOffers.length === 0 ? (
            <Empty message="Brak ofert do akceptacji. Uruchom import z sieci afiliacyjnej." />
          ) : (
            <OfferGrid
              offers={queueOffers}
              selectedIds={selectedIds}
              onToggle={toggleSelect}
              onEdit={setEditingOffer}
              onDelete={(id) => { if (confirm('Usunąć ofertę?')) deleteOfferMutation.mutate(id); }}
              showCheckbox
            />
          )}
        </TabsContent>

        <TabsContent value="catalog" className="space-y-4 mt-4">
          <OfferFilters
            search={search}
            setSearch={setSearch}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            networkFilter={networkFilter}
            setNetworkFilter={setNetworkFilter}
            marketplaceFilter={marketplaceFilter}
            setMarketplaceFilter={setMarketplaceFilter}
            showStatus
          />
          {offersLoading ? <Loading /> : catalogOffers.length === 0 ? (
            <Empty message="Brak opublikowanych ofert." />
          ) : (
            <OfferGrid
              offers={catalogOffers}
              selectedIds={[]}
              onEdit={setEditingOffer}
              onDelete={(id) => { if (confirm('Usunąć ofertę?')) deleteOfferMutation.mutate(id); }}
            />
          )}
        </TabsContent>

        <TabsContent value="orders" className="space-y-6 mt-4">
          {ordersLoading ? <Loading /> : orders.length === 0 ? (
            <Empty message="Brak zamówień punktowych na nagrody AliExpress." />
          ) : (
            <>
              {pendingOrders.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-amber-700 text-sm font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" /> Do zatwierdzenia ({pendingOrders.length})
                  </h3>
                  {pendingOrders.map((order, i) => (
                    <OrderRow key={order.id} order={order} index={i} onAction={setOrderAction} onStatus={(status) => orderStatusMutation.mutate({ order_id: order.id, status })} />
                  ))}
                </section>
              )}
              {pipelineOrders.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-slate-500 text-sm font-semibold">W realizacji / archiwum</h3>
                  {pipelineOrders.map((order, i) => (
                    <OrderRow key={order.id} order={order} index={i} onAction={setOrderAction} onStatus={(status) => orderStatusMutation.mutate({ order_id: order.id, status })} />
                  ))}
                </section>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="stats" className="mt-4">
          <AdminShopAnalytics variant="partner" />
        </TabsContent>
      </Tabs>

      <Dialog open={!!editingOffer} onOpenChange={() => setEditingOffer(null)}>
        <DialogContent className="bg-white border-orange-200 max-w-md">
          <DialogHeader>
            <DialogTitle>Edycja oferty</DialogTitle>
            <DialogDescription>{editingOffer?.name}</DialogDescription>
          </DialogHeader>
          {editingOffer && (
            <OfferEditForm
              offer={editingOffer}
              onSave={(updates) => updateOfferMutation.mutate({ id: editingOffer.id, ...updates })}
              saving={updateOfferMutation.isPending}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!orderAction} onOpenChange={() => setOrderAction(null)}>
        <DialogContent className="bg-white border-orange-200 max-w-md">
          <DialogHeader>
            <DialogTitle>{orderAction?.action === 'approve' ? 'Zatwierdź zamówienie' : 'Odrzuć zamówienie'}</DialogTitle>
            <DialogDescription>{orderAction?.order?.product_name}</DialogDescription>
          </DialogHeader>
          {orderAction && (
            <OrderActionForm
              order={orderAction.order}
              action={orderAction.action}
              onSubmit={(data) => orderStatusMutation.mutate({
                order_id: orderAction.order.id,
                status: orderAction.action === 'approve' ? 'approved' : 'rejected',
                ...data,
              })}
              saving={orderStatusMutation.isPending}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ icon: Icon, value, label, accent }) {
  const ring = { amber: 'border-amber-200', emerald: 'border-emerald-200', orange: 'border-orange-200', cyan: 'border-cyan-200' }[accent];
  return (
    <Card className={`${ring} bg-white/80`}>
      <CardContent className="p-3 text-center">
        <Icon className="w-5 h-5 text-orange-600 mx-auto mb-1" />
        <p className="text-xl font-bold text-slate-900">{value}</p>
        <p className="text-slate-500 text-[11px]">{label}</p>
      </CardContent>
    </Card>
  );
}

function OfferFilters({
  search, setSearch, statusFilter, setStatusFilter, networkFilter, setNetworkFilter,
  marketplaceFilter, setMarketplaceFilter, showStatus,
}) {
  return (
    <div className="flex flex-wrap gap-3 mt-4">
      <div className="relative flex-1 min-w-[200px]">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Szukaj po nazwie lub kategorii…" className="pl-10" />
      </div>
      <select value={networkFilter} onChange={(e) => setNetworkFilter(e.target.value)} className="border rounded-md px-3 py-2 text-sm bg-white">
        <option value="all">Wszystkie sieci</option>
        <option value="admitad">Admitad</option>
        <option value="mylead">MyLead</option>
        <option value="tradedoubler">TradeDoubler</option>
      </select>
      <select value={marketplaceFilter} onChange={(e) => setMarketplaceFilter(e.target.value)} className="border rounded-md px-3 py-2 text-sm bg-white">
        <option value="all">Wszystkie sklepy</option>
        <option value="aliexpress">AliExpress</option>
        <option value="allegro">Allegro</option>
      </select>
      {showStatus && (
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="border rounded-md px-3 py-2 text-sm bg-white">
          <option value="all">Status: wszystkie</option>
          <option value="active">Aktywne</option>
          <option value="inactive">Wyłączone</option>
        </select>
      )}
    </div>
  );
}

function OfferGrid({ offers, selectedIds = [], onToggle, onEdit, onDelete, showCheckbox }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {offers.map((offer, i) => (
        <motion.div key={offer.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }}>
          <Card className="overflow-hidden border-slate-200 hover:border-orange-300 transition-colors">
            <CardContent className="p-4 space-y-3">
              <div className="flex gap-3">
                {showCheckbox && (
                  <AdminCheckbox checked={selectedIds.includes(offer.id)} onCheckedChange={() => onToggle?.(offer.id)} className="mt-1" />
                )}
                {offer.image_url ? (
                  <img src={offer.image_url} alt="" className="w-14 h-14 rounded-lg object-cover bg-slate-100" onError={(e) => { e.target.style.display = 'none'; }} />
                ) : (
                  <div className="w-14 h-14 rounded-lg bg-orange-100 flex items-center justify-center">
                    <ImageIcon className="w-6 h-6 text-orange-600" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <h4 className="font-medium text-sm text-slate-900 line-clamp-2">{offer.name}</h4>
                  <p className="text-xs text-slate-500">{NETWORK_LABEL[offer.source_network] || offer.source_network}</p>
                </div>
                <Badge className={OFFER_STATUS_CFG[offer.status]?.color}>{OFFER_STATUS_CFG[offer.status]?.label}</Badge>
              </div>
              <motion.div className="flex justify-between text-xs text-slate-600">
                <span><Star className="w-3 h-3 inline text-amber-500" /> <strong>{offer.points_price}</strong> netPunktów</span>
                {offer.price_pln != null && <span>~{offer.price_pln} zł</span>}
                {offer.commission_percent != null && <span className="text-emerald-700">{offer.commission_percent}% prow.</span>}
              </motion.div>
              {offer.description && <p className="text-xs text-slate-500 line-clamp-2">{offer.description}</p>}
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => onEdit(offer)}>
                  <Edit2 className="w-3 h-3 mr-1" /> Edytuj
                </Button>
                {offer.tracking_url && (
                  <Button variant="outline" size="sm" onClick={() => openExternalUrl(offer.tracking_url)}><ExternalLink className="w-3 h-3" /></Button>
                )}
                <Button variant="outline" size="sm" className="text-red-600" onClick={() => onDelete(offer.id)}><Trash2 className="w-3 h-3" /></Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}

function OrderRow({ order, index, onAction, onStatus }) {
  const cfg = STATUS_CFG[order.status] || STATUS_CFG.pending;
  const Icon = cfg.icon;
  const date = new Date(order.created_date).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.02 }}
      className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl bg-white border border-slate-200"
    >
      <motion.div className="flex items-center gap-3 flex-1 min-w-0">
        {order.product_image ? (
          <img src={order.product_image} alt="" className="w-12 h-12 rounded-lg object-cover" />
        ) : (
          <div className="w-12 h-12 rounded-lg bg-orange-100 flex items-center justify-center"><Package className="w-5 h-5 text-orange-600" /></div>
        )}
        <div className="min-w-0">
          <p className="font-medium text-sm truncate">{order.product_name}</p>
          <p className="text-xs text-slate-500">{date} · {order.points_paid} netPunktów</p>
          {order.shipping_address && <p className="text-xs text-slate-500 truncate">Adres: {order.shipping_address}</p>}
        </div>
      </motion.div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge className={cfg.color}><Icon className="w-3 h-3 mr-1" />{cfg.label}</Badge>
        {order.status === 'pending' && (
          <>
            <Button size="sm" className="bg-emerald-600 text-white h-8" onClick={() => onAction({ order, action: 'approve' })}>Akceptuj</Button>
            <Button size="sm" variant="outline" className="text-red-600 h-8" onClick={() => onAction({ order, action: 'reject' })}>Odrzuć</Button>
          </>
        )}
        {order.status === 'approved' && (
          <>
            {order.tracking_url && (
              <Button size="sm" variant="outline" className="h-8" onClick={() => openExternalUrl(order.tracking_url)}>
                <ExternalLink className="w-3 h-3 mr-1" /> Link afiliacyjny
              </Button>
            )}
            <Button size="sm" variant="secondary" className="h-8" onClick={() => onStatus('ordered')}>Oznacz: zamówione</Button>
          </>
        )}
        {order.status === 'ordered' && (
          <Button size="sm" variant="secondary" className="h-8" onClick={() => onStatus('completed')}>Zakończone</Button>
        )}
      </div>
    </motion.div>
  );
}

function OfferEditForm({ offer, onSave, saving }) {
  const [name, setName] = useState(offer.name || '');
  const [pointsPrice, setPointsPrice] = useState(offer.points_price || 100);
  const [status, setStatus] = useState(offer.status || 'pending');
  const [category, setCategory] = useState(offer.category || '');
  const [isFeatured, setIsFeatured] = useState(offer.is_featured || false);
  const [description, setDescription] = useState(offer.description || '');

  return (
    <div className="space-y-4 py-2">
      <motion.div className="space-y-2">
        <Label>Nazwa w sklepie</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </motion.div>
      <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Krótki opis dla użytkownika" className="min-h-[72px]" />
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label>Cena (netPunktów)</Label>
          <Input type="number" min={1} value={pointsPrice} onChange={(e) => setPointsPrice(parseInt(e.target.value, 10) || 0)} />
        </div>
        <div className="space-y-2">
          <Label>Status</Label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full border rounded-md px-3 py-2">
            <option value="pending">Kolejka</option>
            <option value="active">W sklepie</option>
            <option value="inactive">Wyłączona</option>
          </select>
        </div>
      </div>
      <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Kategoria" />
      <div className="flex items-center justify-between">
        <Label>Pozycja polecana</Label>
        <Button type="button" size="sm" variant={isFeatured ? 'default' : 'outline'} onClick={() => setIsFeatured(!isFeatured)}>
          <Star className="w-3 h-3" />
        </Button>
      </div>
      <Button
        className="w-full bg-orange-600 hover:bg-orange-500 text-white"
        disabled={saving}
        onClick={() => onSave({ name, description, points_price: pointsPrice, status, category, is_featured: isFeatured })}
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Zapisz'}
      </Button>
    </div>
  );
}

function OrderActionForm({ order, action, onSubmit, saving }) {
  const [adminNotes, setAdminNotes] = useState('');
  const [orderNumber, setOrderNumber] = useState('');

  return (
    <div className="space-y-4 py-2">
      {action === 'approve' && (
        <div className="space-y-2">
          <Label>Numer zamówienia AliExpress (opcjonalnie)</Label>
          <Input value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="AE-…" />
        </div>
      )}
      <Textarea value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} className="min-h-[80px]" placeholder="Notatka dla zespołu" />
      {action === 'approve' && order.tracking_url && sanitizeExternalUrl(order.tracking_url) && (
        <p className="text-xs text-slate-600 p-3 bg-orange-50 rounded-lg border border-orange-100">
          Po zatwierdzeniu złóż zamówienie linkiem afiliacyjnym (prowizja z subid zamówienia).
        </p>
      )}
      {action === 'reject' && <p className="text-xs text-red-600">netPunktów wrócą na konto użytkownika automatycznie.</p>}
      <Button
        className={`w-full text-white ${action === 'approve' ? 'bg-emerald-600' : 'bg-red-600'}`}
        disabled={saving}
        onClick={() => onSubmit({ admin_notes: adminNotes, order_number: orderNumber })}
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : action === 'approve' ? 'Zatwierdź' : 'Odrzuć'}
      </Button>
    </div>
  );
}

function Loading() {
  return <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>;
}

function Empty({ message }) {
  return (
    <motion.div className="text-center py-16 text-slate-500">
      <ShoppingBag className="w-10 h-10 mx-auto mb-2 opacity-30" />
      <p>{message}</p>
    </motion.div>
  );
}