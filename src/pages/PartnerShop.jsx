import React, { useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { buildFunctionsUrl, readFunctionsJson, supabaseAuthHeaders } from '@/lib/functionsHttp';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Coins, Loader2, ShoppingCart, Tag, Lock, Truck, Store,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import AffiliateOfferCard from '@/components/shop/AffiliateOfferCard';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

export default function PartnerShop() {
  const [affiliateCheckout, setAffiliateCheckout] = useState(null);
  const queryClient = useQueryClient();

  const { data: user } = useQuery({ queryKey: ['currentUser'], queryFn: () => base44.auth.me() });
  const { data: settings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list(),
  });

  const getSetting = (key, def) => settings.find((s) => s.setting_key === key)?.setting_value ?? def;

  const pageTitle = getSetting('partner_shop_title', 'Sklep partnerski');
  const showAliexpress = getSetting('partner_shop_aliexpress_enabled', 'true') !== 'false';
  const showAllegro = getSetting('partner_shop_allegro_enabled', 'true') !== 'false';
  const anyMarketplace = showAliexpress || showAllegro;

  const { data: affiliateData, isLoading: affiliateLoading, error: affiliateLoadError } = useQuery({
    queryKey: ['affiliateOffers'],
    enabled: anyMarketplace,
    retry: 1,
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) return { offers: [] };
      const url = await buildFunctionsUrl('/functions/v1/proxy-affiliate-products?action=products');
      const res = await fetch(url, { headers: supabaseAuthHeaders(session.session.access_token) });
      const { data, parseError } = await readFunctionsJson(res);
      if (parseError) throw new Error(parseError);
      if (!res.ok) {
        const err = data?.error || `Błąd ${res.status}`;
        if (res.status === 403 && String(err).toLowerCase() === 'forbidden') {
          throw new Error(
            'API odrzuciło żądanie (403). Sprawdź ALLOWED_ORIGINS na VPS i funkcje edge.',
          );
        }
        return { offers: [], error: err };
      }
      return data;
    },
  });

  const { data: affiliateOrdersData } = useQuery({
    queryKey: ['myAffiliateOrders'],
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) return { orders: [] };
      const url = await buildFunctionsUrl('/functions/v1/proxy-affiliate-products?action=my-orders');
      const res = await fetch(url, { headers: supabaseAuthHeaders(session.session.access_token) });
      const { data, parseError } = await readFunctionsJson(res);
      if (parseError || !res.ok) return { orders: [] };
      return data;
    },
  });

  const affiliateOffers = affiliateData?.offers || [];
  const affiliateAli = useMemo(
    () => (showAliexpress ? affiliateOffers.filter((o) => (o.marketplace || 'aliexpress') === 'aliexpress') : []),
    [affiliateOffers, showAliexpress],
  );
  const affiliateAllegro = useMemo(
    () => (showAllegro ? affiliateOffers.filter((o) => o.marketplace === 'allegro') : []),
    [affiliateOffers, showAllegro],
  );
  const myAffiliateOrders = affiliateOrdersData?.orders || [];

  const affiliateOrderMutation = useMutation({
    mutationFn: async ({ offer_id, shipping_address, user_notes }) => {
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) throw new Error('Nie jesteś zalogowany');
      const url = await buildFunctionsUrl('/functions/v1/proxy-affiliate-products?action=place-order');
      const res = await fetch(url, {
        method: 'POST',
        headers: supabaseAuthHeaders(session.session.access_token),
        body: JSON.stringify({ offer_id, shipping_address, user_notes }),
      });
      const { data: json, parseError } = await readFunctionsJson(res);
      if (parseError) throw new Error(parseError);
      if (!res.ok) throw new Error(json?.error || `Błąd ${res.status}`);
      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      queryClient.invalidateQueries({ queryKey: ['myAffiliateOrders'] });
      setAffiliateCheckout(null);
      toast.success('Zamówienie złożone! Oczekuje na akceptację administratora.');
    },
    onError: (e) => toast.error(e.message),
  });

  if (!anyMarketplace) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <Lock className="w-12 h-12 mx-auto text-slate-400 mb-4" />
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Sklep partnerski wyłączony</h1>
          <p className="text-slate-500 mb-6">Administrator wyłączył widoczność marketplace’ów partnerskich.</p>
          <Link to={createPageUrl('Dashboard')}>
            <Button className="bg-purple-600 hover:bg-purple-700">Wróć do panelu</Button>
          </Link>
        </div>
      </div>
    );
  }

  const checkoutMarketplace = affiliateCheckout?.marketplace === 'allegro' ? 'Allegro' : 'AliExpress';

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
                <Store className="w-8 h-8 text-orange-600" />
                {pageTitle}
              </h1>
              <p className="text-slate-500 mt-1">
                Oferty AliExpress i Allegro — płatność wyłącznie punktami z konta netpunkt
              </p>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-500/20 to-cyan-500/20 rounded-full border border-purple-200">
              <Coins className="w-5 h-5 text-yellow-600" />
              <span className="font-bold text-slate-900 text-lg">{(user?.points_balance || 0).toLocaleString()}</span>
              <span className="text-slate-500">pkt</span>
            </div>
          </div>
        </motion.div>

        {affiliateLoadError && (
          <div className="mb-8 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-medium">Błąd połączenia z API partnerskim</p>
            <p className="mt-1 text-amber-900">{affiliateLoadError.message}</p>
          </div>
        )}

        {affiliateLoading && affiliateAli.length + affiliateAllegro.length === 0 && !affiliateLoadError && (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
          </div>
        )}

        {showAliexpress && affiliateAli.length > 0 && (
          <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-10">
            <motion.div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center">
                <Tag className="w-5 h-5 text-slate-900" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  AliExpress
                  <Badge className="bg-orange-100 text-orange-700 text-[10px]">Za punkty</Badge>
                </h2>
                <p className="text-slate-500 text-sm">Admitad / MyLead / TradeDoubler</p>
              </div>
            </motion.div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {affiliateAli.map((offer, i) => (
                <AffiliateOfferCard
                  key={offer.id}
                  offer={offer}
                  user={user}
                  index={i}
                  onOrder={() => setAffiliateCheckout(offer)}
                />
              ))}
            </div>
          </motion.section>
        )}

        {showAllegro && affiliateAllegro.length > 0 && (
          <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-10">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-600 to-amber-500 flex items-center justify-center">
                <Tag className="w-5 h-5 text-slate-900" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  Allegro
                  <Badge className="bg-orange-100 text-orange-700 text-[10px]">Za punkty</Badge>
                </h2>
                <p className="text-slate-500 text-sm">Promocje z sieci afiliacyjnych</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {affiliateAllegro.map((offer, i) => (
                <AffiliateOfferCard
                  key={offer.id}
                  offer={offer}
                  user={user}
                  index={i}
                  onOrder={() => setAffiliateCheckout(offer)}
                />
              ))}
            </div>
          </motion.section>
        )}

        {!affiliateLoading && !affiliateLoadError && affiliateAli.length === 0 && affiliateAllegro.length === 0 && (
          <div className="text-center py-16 text-slate-500">
            <Tag className="w-12 h-12 mx-auto mb-3 opacity-40" />
            <p>Brak aktywnych ofert partnerskich. Sprawdź import w panelu administratora.</p>
          </div>
        )}

        {myAffiliateOrders.length > 0 && (
          <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mt-10">
            <div className="flex items-center gap-3 mb-4">
              <Truck className="w-5 h-5 text-orange-600" />
              <h2 className="text-lg font-bold text-slate-900">Moje zamówienia partnerskie</h2>
            </div>
            <div className="space-y-2">
              {myAffiliateOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center gap-3 p-3 rounded-xl bg-white/60 border border-orange-500/15"
                >
                  {order.product_image ? (
                    <img
                      src={order.product_image}
                      alt=""
                      className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-orange-100 flex items-center justify-center flex-shrink-0">
                      <Tag className="w-4 h-4 text-orange-600" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-900 text-sm font-medium truncate">{order.product_name}</p>
                    <p className="text-slate-500 text-xs">{Number(order.points_paid).toLocaleString()} pkt</p>
                  </div>
                  <Badge className="text-[10px] bg-yellow-100 text-yellow-800">{order.status}</Badge>
                </div>
              ))}
            </div>
          </motion.section>
        )}
      </div>

      <AlertDialog open={!!affiliateCheckout} onOpenChange={() => setAffiliateCheckout(null)}>
        <AlertDialogContent className="bg-white border-orange-500/30 max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-900 flex items-center gap-2">
              <Tag className="w-5 h-5 text-orange-600" /> Zamówienie — {checkoutMarketplace}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-100/80 border border-orange-500/20">
                  {affiliateCheckout?.image_url ? (
                    <img
                      src={affiliateCheckout.image_url}
                      alt=""
                      className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-orange-100 flex items-center justify-center flex-shrink-0">
                      <Tag className="w-5 h-5 text-orange-600" />
                    </div>
                  )}
                  <div>
                    <p className="text-slate-900 font-semibold text-sm">{affiliateCheckout?.name}</p>
                    <p className="text-yellow-600 text-sm font-bold">
                      {Number(affiliateCheckout?.points_price || 0).toLocaleString()} pkt
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-600 text-sm">Adres wysyłki</Label>
                  <Textarea
                    id="partner-shipping-address"
                    placeholder="Imię, nazwisko, ulica, nr, kod pocztowy, miasto, kraj"
                    className="bg-slate-100 border-orange-500/30 text-slate-900 min-h-[60px] text-sm"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-600 text-sm">Uwagi (opcjonalne)</Label>
                  <Textarea
                    id="partner-order-notes"
                    placeholder="Kolor, rozmiar, wariant produktu..."
                    className="bg-slate-100 border-orange-500/30 text-slate-900 min-h-[40px] text-sm"
                  />
                </div>
                <p className="text-xs text-slate-500">
                  Płatność w całości punktami z salda. Punkty pobierane po złożeniu zamówienia; przy odrzuceniu —
                  zwrot.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-slate-300 text-slate-900 bg-transparent">Anuluj</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const addr = document.getElementById('partner-shipping-address')?.value || '';
                const notes = document.getElementById('partner-order-notes')?.value || '';
                if (!addr.trim()) {
                  toast.error('Podaj adres wysyłki');
                  return;
                }
                affiliateOrderMutation.mutate({
                  offer_id: affiliateCheckout.id,
                  shipping_address: addr,
                  user_notes: notes,
                });
              }}
              disabled={
                affiliateOrderMutation.isPending ||
                (user?.points_balance || 0) < (affiliateCheckout?.points_price || 0)
              }
              className="bg-gradient-to-r from-orange-600 to-amber-600"
            >
              {affiliateOrderMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <ShoppingCart className="w-4 h-4 mr-2" />
              )}
              Zamów za punkty
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}