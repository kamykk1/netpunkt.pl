import React, { useState } from 'react';
import { supabase, getAnonKey } from '@/lib/supabase';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ShoppingBag, Package, Loader2, CheckCircle2, XCircle, Clock,
  ExternalLink, Trash2, Edit2, RefreshCw, Star, Image as ImageIcon,
  Truck, AlertCircle, Search, Filter,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";

import { openExternalUrl, sanitizeExternalUrl } from '@/lib/safeUrl';

const API_URL = import.meta.env.VITE_SUPABASE_URL;

async function callAffiliateApi(action, method = 'GET', body = null) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Brak sesji');
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${API_URL}/functions/v1/proxy-affiliate-products?action=${action}`, opts);
  if (!res.ok) throw new Error(`Błąd API: ${res.status}`);
  return res.json();
}

async function triggerSync() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Brak sesji');
  const res = await fetch(`${API_URL}/functions/v1/proxy-affiliate-products?action=sync`, {
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: getAnonKey(),
    },
  });
  if (!res.ok) throw new Error('Synchronizacja nie powiodła się');
  return res.json();
}

const STATUS_CFG = {
  pending:   { label: 'Oczekuje', color: 'bg-amber-100 text-amber-600',   icon: Clock },
  approved:  { label: 'Zatwierdzone', color: 'bg-blue-100 text-blue-600',  icon: CheckCircle2 },
  ordered:   { label: 'Zamówione', color: 'bg-cyan-100 text-cyan-600',    icon: Truck },
  confirmed: { label: 'Potwierdzone', color: 'bg-emerald-100 text-emerald-600', icon: CheckCircle2 },
  completed: { label: 'Zrealizowane', color: 'bg-emerald-100 text-emerald-600', icon: CheckCircle2 },
  rejected:  { label: 'Odrzucone', color: 'bg-red-100 text-red-500',      icon: XCircle },
};

const OFFER_STATUS_CFG = {
  pending: { label: 'Nowa', color: 'bg-amber-100 text-amber-600' },
  active:  { label: 'Aktywna', color: 'bg-emerald-100 text-emerald-600' },
  inactive: { label: 'Nieaktywna', color: 'bg-slate-500/20 text-slate-500' },
};

export default function AdminAffiliatePanel() {
  const queryClient = useQueryClient();
  const [editingOffer, setEditingOffer] = useState(null);
  const [orderAction, setOrderAction] = useState(null); // { order, action: 'approve' | 'reject' }
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const { data: offersData, isLoading: offersLoading } = useQuery({
    queryKey: ['adminAffiliateOffers'],
    queryFn: () => callAffiliateApi('admin-list'),
  });

  const { data: ordersData, isLoading: ordersLoading } = useQuery({
    queryKey: ['adminAffiliateOrders'],
    queryFn: () => callAffiliateApi('admin-orders'),
  });

  const syncMutation = useMutation({
    mutationFn: triggerSync,
    onSuccess: (data) => {
      toast.success(`Synchronizacja zakończona: ${data.total_fetched} ofert pobranych, ${data.inserted} nowych, ${data.updated} zaktualizowanych`);
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateOffers'] });
    },
    onError: () => toast.error('Synchronizacja nie powiodła się'),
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

  const deleteOfferMutation = useMutation({
    mutationFn: (id) => callAffiliateApi('admin-delete', 'POST', { id }),
    onSuccess: () => {
      toast.success('Oferta usunięta');
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateOffers'] });
    },
  });

  const approveOrderMutation = useMutation({
    mutationFn: ({ order_id, status, admin_notes, order_number }) =>
      callAffiliateApi('admin-approve-order', 'POST', { order_id, status, admin_notes, order_number }),
    onSuccess: () => {
      toast.success('Zamówienie zaktualizowane');
      setOrderAction(null);
      queryClient.invalidateQueries({ queryKey: ['adminAffiliateOrders'] });
    },
    onError: () => toast.error('Błąd aktualizacji zamówienia'),
  });

  const offers = offersData?.offers || [];
  const orders = ordersData?.orders || [];

  const filteredOffers = offers.filter(o => {
    const matchesSearch = !search || o.name?.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const pendingOrders = orders.filter(o => o.status === 'pending');
  const activeOrders = orders.filter(o => o.status !== 'pending');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-orange-600" />
            Oferty afiliacyjne AliExpress
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            Import i zarządzanie ofertami z Admitad/MyLead. Akceptacja zamówień użytkowników.
          </p>
        </div>
        <Button
          onClick={() => syncMutation.mutate()}
          disabled={syncMutation.isPending}
          className="bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white"
        >
          {syncMutation.isPending ? (
            <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Synchronizacja...</>
          ) : (
            <><RefreshCw className="w-4 h-4 mr-2" /> Synchronizuj oferty</>
          )}
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="bg-slate-200/500 border-orange-500/20">
          <CardContent className="p-4 text-center">
            <Package className="w-5 h-5 text-orange-600 mx-auto mb-1" />
            <p className="text-xl font-bold text-slate-900">{offers.length}</p>
            <p className="text-slate-500 text-xs">Wszystkich ofert</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-200/500 border-emerald-500/20">
          <CardContent className="p-4 text-center">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto mb-1" />
            <p className="text-xl font-bold text-slate-900">{offers.filter(o => o.status === 'active').length}</p>
            <p className="text-slate-500 text-xs">Aktywnych</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-200/500 border-amber-500/20">
          <CardContent className="p-4 text-center">
            <Clock className="w-5 h-5 text-amber-600 mx-auto mb-1" />
            <p className="text-xl font-bold text-slate-900">{pendingOrders.length}</p>
            <p className="text-slate-500 text-xs">Zamówień oczekuje</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-200/500 border-cyan-200">
          <CardContent className="p-4 text-center">
            <Truck className="w-5 h-5 text-cyan-600 mx-auto mb-1" />
            <p className="text-xl font-bold text-slate-900">{orders.length}</p>
            <p className="text-slate-500 text-xs">Wszystkich zamówień</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="orders">
        <TabsList className="bg-slate-100/80 border border-orange-500/20">
          <TabsTrigger value="orders" className="data-[state=active]:bg-orange-600 data-[state=active]:text-white">
            Zamówienia {pendingOrders.length > 0 && <Badge className="ml-2 bg-amber-500 text-slate-900 text-xs">{pendingOrders.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="offers" className="data-[state=active]:bg-orange-600 data-[state=active]:text-white">
            Oferty ({offers.length})
          </TabsTrigger>
        </TabsList>

        {/* ORDERS TAB */}
        <TabsContent value="orders" className="space-y-4">
          {ordersLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>
          ) : orders.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <Package className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p>Brak zamówień afiliacyjnych</p>
            </div>
          ) : (
            <>
              {pendingOrders.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-amber-600 text-sm font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" /> Oczekujące na akceptację ({pendingOrders.length})
                  </h3>
                  {pendingOrders.map((order, i) => (
                    <OrderRow key={order.id} order={order} index={i} onAction={setOrderAction} />
                  ))}
                </div>
              )}
              {activeOrders.length > 0 && (
                <div className="space-y-3 pt-4">
                  <h3 className="text-slate-500 text-sm font-semibold">Historia zamówień</h3>
                  {activeOrders.map((order, i) => (
                    <OrderRow key={order.id} order={order} index={i} onAction={setOrderAction} />
                  ))}
                </div>
              )}
            </>
          )}
        </TabsContent>

        {/* OFFERS TAB */}
        <TabsContent value="offers" className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Szukaj ofert..."
                className="bg-slate-100 border-slate-300 text-slate-900 pl-10"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-100 border border-slate-300 text-slate-900 rounded-md px-3 py-2 text-sm"
            >
              <option value="all">Wszystkie statusy</option>
              <option value="active">Aktywne</option>
              <option value="pending">Nowe</option>
              <option value="inactive">Nieaktywne</option>
            </select>
          </div>

          {offersLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>
          ) : filteredOffers.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <Package className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p>Brak ofert. Kliknij „Synchronizuj oferty" aby pobrać z sieci afiliacyjnej.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredOffers.map((offer, i) => (
                <motion.div key={offer.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                  <Card className={`bg-white/60 ${offer.status === 'active' ? 'border-emerald-500/20' : 'border-slate-200'} overflow-hidden`}>
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3 mb-3">
                        {offer.image_url ? (
                          <img src={offer.image_url} alt="" className="w-12 h-12 rounded-lg object-cover bg-slate-200/60" onError={(e) => { e.target.style.display = 'none'; }} />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-orange-100 flex items-center justify-center flex-shrink-0">
                            <ImageIcon className="w-5 h-5 text-orange-600" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <h4 className="text-slate-900 text-sm font-medium truncate">{offer.name}</h4>
                          <p className="text-slate-500 text-xs truncate">{offer.source_network} · {offer.category || 'AliExpress'}</p>
                        </div>
                        <Badge className={OFFER_STATUS_CFG[offer.status]?.color || 'bg-slate-500/20 text-slate-500'}>
                          {OFFER_STATUS_CFG[offer.status]?.label || offer.status}
                        </Badge>
                      </div>

                      <div className="flex items-center justify-between text-xs mb-3">
                        <div className="flex items-center gap-1">
                          <Star className="w-3 h-3 text-yellow-600" />
                          <span className="text-slate-900 font-bold">{offer.points_price}</span>
                          <span className="text-slate-500">pkt</span>
                        </div>
                        {offer.price_pln && <span className="text-slate-500">{offer.price_pln} zł</span>}
                        {offer.commission_percent && <span className="text-emerald-600">{offer.commission_percent}% prow.</span>}
                      </div>

                      <div className="flex gap-2">
                        <Button
                          variant="outline" size="sm"
                          onClick={() => setEditingOffer(offer)}
                          className="flex-1 border-slate-300 text-slate-600 hover:bg-slate-200 text-xs"
                        >
                          <Edit2 className="w-3 h-3 mr-1" /> Edytuj
                        </Button>
                        {offer.tracking_url && (
                          <Button
                            variant="outline" size="sm"
                            onClick={() => openExternalUrl(offer.tracking_url)}
                            className="border-orange-500/30 text-orange-600 hover:bg-orange-100 text-xs"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </Button>
                        )}
                        <Button
                          variant="outline" size="sm"
                          onClick={() => { if (confirm('Usunąć tę ofertę?')) deleteOfferMutation.mutate(offer.id); }}
                          className="border-red-500/30 text-red-500 hover:bg-red-100 text-xs"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Edit Offer Dialog */}
      <Dialog open={!!editingOffer} onOpenChange={() => setEditingOffer(null)}>
        <DialogContent className="bg-white border-orange-500/30 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-slate-900">Edytuj ofertę</DialogTitle>
            <DialogDescription className="text-slate-500">{editingOffer?.name}</DialogDescription>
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

      {/* Order Action Dialog */}
      <Dialog open={!!orderAction} onOpenChange={() => setOrderAction(null)}>
        <DialogContent className="bg-white border-orange-500/30 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-slate-900">
              {orderAction?.action === 'approve' ? 'Zatwierdź zamówienie' : 'Odrzuć zamówienie'}
            </DialogTitle>
            <DialogDescription className="text-slate-500">{orderAction?.order?.product_name}</DialogDescription>
          </DialogHeader>
          {orderAction && (
            <OrderActionForm
              order={orderAction.order}
              action={orderAction.action}
              onSubmit={(data) => approveOrderMutation.mutate({
                order_id: orderAction.order.id,
                status: orderAction.action === 'approve' ? 'approved' : 'rejected',
                ...data,
              })}
              saving={approveOrderMutation.isPending}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OrderRow({ order, index, onAction }) {
  const cfg = STATUS_CFG[order.status] || STATUS_CFG.pending;
  const Icon = cfg.icon;
  const date = new Date(order.created_date).toLocaleDateString('pl-PL', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.03 }}
      className="flex items-center gap-4 p-4 rounded-xl bg-slate-200/500 border border-slate-200"
    >
      {order.product_image ? (
        <img src={order.product_image} alt="" className="w-12 h-12 rounded-lg object-cover bg-slate-200/60 flex-shrink-0" onError={(e) => { e.target.style.display = 'none'; }} />
      ) : (
        <div className="w-12 h-12 rounded-lg bg-orange-100 flex items-center justify-center flex-shrink-0">
          <Package className="w-5 h-5 text-orange-600" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-slate-900 text-sm font-medium truncate">{order.product_name}</p>
        <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
          <span>{date}</span>
          <span>·</span>
          <span className="text-yellow-600">{order.points_paid} pkt</span>
          {order.source_network && <><span>·</span><span className="capitalize">{order.source_network}</span></>}
        </div>
        {order.shipping_address && <p className="text-slate-500 text-xs mt-1 truncate">Adres: {order.shipping_address}</p>}
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        <Badge className={cfg.color}><Icon className="w-3 h-3 mr-1" />{cfg.label}</Badge>
        {order.status === 'pending' && (
          <div className="flex gap-1">
            <Button
              size="sm"
              onClick={() => onAction({ order, action: 'approve' })}
              className="bg-emerald-600 hover:bg-emerald-500 text-white h-8 text-xs"
            >
              <CheckCircle2 className="w-3 h-3 mr-1" /> Akceptuj
            </Button>
            <Button
              size="sm" variant="outline"
              onClick={() => onAction({ order, action: 'reject' })}
              className="border-red-500/30 text-red-500 hover:bg-red-100 h-8 text-xs"
            >
              <XCircle className="w-3 h-3" />
            </Button>
          </div>
        )}
        {order.tracking_url && (order.status === 'approved' || order.status === 'ordered') && (
          <Button
            size="sm" variant="outline"
            onClick={() => openExternalUrl(order.tracking_url)}
            className="border-orange-500/30 text-orange-600 hover:bg-orange-100 h-8 text-xs"
          >
            <ExternalLink className="w-3 h-3 mr-1" /> Zamów
          </Button>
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

  return (
    <div className="space-y-4 py-2">
      <div className="space-y-2">
        <Label className="text-slate-600">Nazwa</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} className="bg-slate-100 border-slate-300 text-slate-900" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label className="text-slate-600">Cena (pkt)</Label>
          <Input type="number" min="1" value={pointsPrice} onChange={(e) => setPointsPrice(parseInt(e.target.value) || 0)} className="bg-slate-100 border-slate-300 text-slate-900" />
        </div>
        <div className="space-y-2">
          <Label className="text-slate-600">Status</Label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full bg-slate-100 border border-slate-300 text-slate-900 rounded-md px-3 py-2">
            <option value="active">Aktywna</option>
            <option value="inactive">Nieaktywna</option>
            <option value="pending">Nowa</option>
          </select>
        </div>
      </div>
      <div className="space-y-2">
        <Label className="text-slate-600">Kategoria</Label>
        <Input value={category} onChange={(e) => setCategory(e.target.value)} className="bg-slate-100 border-slate-300 text-slate-900" placeholder="AliExpress" />
      </div>
      <div className="flex items-center justify-between">
        <Label className="text-slate-600">Polecana (na górze listy)</Label>
        <Button
          size="sm" variant={isFeatured ? 'default' : 'outline'}
          onClick={() => setIsFeatured(!isFeatured)}
          className={isFeatured ? 'bg-yellow-500 text-black' : 'border-slate-300 text-slate-500'}
        >
          <Star className="w-3 h-3" />
        </Button>
      </div>
      <Button
        onClick={() => onSave({ name, points_price: pointsPrice, status, category, is_featured: isFeatured })}
        disabled={saving}
        className="w-full bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Zapisz zmiany'}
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
          <Label className="text-slate-600">Numer zamówienia (opcjonalne)</Label>
          <Input
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            className="bg-slate-100 border-slate-300 text-slate-900"
            placeholder="np. AE-123456789"
          />
          <p className="text-xs text-slate-500">Wpisz numer zamówienia z AliExpress dla śledzenia</p>
        </div>
      )}
      <div className="space-y-2">
        <Label className="text-slate-600">Notatka administracyjna (opcjonalne)</Label>
        <Textarea
          value={adminNotes}
          onChange={(e) => setAdminNotes(e.target.value)}
          className="bg-slate-100 border-slate-300 text-slate-900 min-h-[80px]"
          placeholder={action === 'approve' ? 'Uwagi do zamówienia...' : 'Powód odrzucenia...'}
        />
      </div>
      {action === 'approve' && order.tracking_url && (
        <div className="p-3 rounded-lg bg-orange-500/5 border border-orange-500/20">
          <p className="text-xs text-slate-500 mb-2">Po zatwierdzeniu złóż zamówienie przez ten link (prowizja jest śledzona):</p>
          {sanitizeExternalUrl(order.tracking_url) ? (
            <a href={sanitizeExternalUrl(order.tracking_url)} target="_blank" rel="noopener noreferrer" className="text-orange-600 text-xs underline break-all">
              {order.tracking_url}
            </a>
          ) : (
            <p className="text-xs text-slate-500">Nieprawidłowy adres śledzenia.</p>
          )}
        </div>
      )}
      {action === 'reject' && (
        <div className="p-3 rounded-lg bg-red-500/5 border border-red-500/20">
          <p className="text-xs text-red-300">Punkty zostaną zwrócone użytkownikowi automatycznie.</p>
        </div>
      )}
      <Button
        onClick={() => onSubmit({ admin_notes: adminNotes, order_number: orderNumber })}
        disabled={saving}
        className={`w-full ${action === 'approve'
          ? 'bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500'
          : 'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500'} text-slate-900`}
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : action === 'approve' ? 'Zatwierdź zamówienie' : 'Odrzuć i zwróć punkty'}
      </Button>
    </div>
  );
}
