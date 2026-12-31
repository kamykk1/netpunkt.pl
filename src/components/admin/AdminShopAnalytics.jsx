import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Loader2, MousePointerClick, ShoppingCart, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

function SummaryTile({ label, value, icon: Icon, sub }) {
  return (
    <Card className="bg-slate-100/60 border-purple-200">
      <CardContent className="p-4 flex items-start gap-3">
        <div className="p-2 rounded-lg bg-purple-100 text-purple-700">
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <p className="text-2xl font-bold text-slate-900">{value}</p>
          <p className="text-xs text-slate-600">{label}</p>
          {sub ? <p className="text-[11px] text-slate-500 mt-0.5">{sub}</p> : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function MarketplaceShopAnalytics({ days }) {
  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ['adminMarketplaceShopStats', days],
    queryFn: async () => {
      const { data, error: err } = await supabase.rpc('admin_marketplace_shop_stats', { p_days: days });
      if (err) throw err;
      return data || [];
    },
  });

  const { data: funnel } = useQuery({
    queryKey: ['adminShopFunnel', days],
    queryFn: async () => {
      const { data, error: rpcErr } = await supabase.rpc('admin_shop_purchase_funnel', { p_days: days });
      if (rpcErr) throw rpcErr;
      return data;
    },
  });

  const totals = rows.reduce(
    (acc, r) => ({
      clicks: acc.clicks + Number(r.click_count || 0),
      purchases: acc.purchases + Number(r.purchase_count || 0),
      clicksP: acc.clicksP + Number(r.clicks_period || 0),
      purchasesP: acc.purchasesP + Number(r.purchases_period || 0),
      fulfilled: acc.fulfilled + Number(r.orders_fulfilled || 0),
    }),
    { clicks: 0, purchases: 0, clicksP: 0, purchasesP: 0, fulfilled: 0 },
  );

  if (error) {
    return (
      <p className="text-sm text-red-600">
        Nie udało się wczytać statystyk sklepu portali: {error.message}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {funnel && (
        <div className="rounded-lg border border-purple-200 bg-purple-50/50 p-3 text-xs text-slate-700 space-y-1">
          <p className="font-semibold text-purple-900">Lejek zakupowy ({days} dni)</p>
          <p>Klik „Zobacz w portalu”: <strong>{funnel.clicks_source}</strong></p>
          <p>Klik „Kup”: <strong>{funnel.clicks_purchase}</strong></p>
          <p>Utworzone zamówienia: <strong>{funnel.orders_created}</strong></p>
          <p>Wysłane / zakończone: <strong>{funnel.orders_shipped_or_done}</strong></p>
          <p>Szac. opłata serwisowa (PLN): <strong>{funnel.estimated_service_fee_pln}</strong></p>
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryTile label="Kliknięcia w link źródłowy" value={totals.clicks} icon={MousePointerClick} sub="„Zobacz w …”" />
        <SummaryTile label="Zakupy — klik „Kup”" value={totals.purchases} icon={ShoppingCart} sub="łącznie" />
        <SummaryTile
          label={`„Kup” (${days} dni)`}
          value={totals.purchasesP}
          icon={TrendingUp}
        />
        <SummaryTile
          label="Opłacone zamówienia"
          value={totals.fulfilled}
          icon={BarChart3}
          sub="po zaksięgowaniu w systemie"
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">Brak produktów portali lub jeszcze bez ruchu.</p>
      ) : (
        <div className="rounded-xl border border-purple-200 overflow-x-auto bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produkt</TableHead>
                <TableHead>Portal</TableHead>
                <TableHead className="text-right">Kliknięcia</TableHead>
                <TableHead className="text-right">Klik „Kup”</TableHead>
                <TableHead className="text-right">Opłacone</TableHead>
                <TableHead className="text-right">Link ({days}d)</TableHead>
                <TableHead className="text-right">Kup ({days}d)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.product_id}>
                  <TableCell className="font-medium text-slate-900 max-w-[240px] truncate">{r.product_name}</TableCell>
                  <TableCell className="text-slate-600">{r.source_portal || r.product_type}</TableCell>
                  <TableCell className="text-right">{r.click_count}</TableCell>
                  <TableCell className="text-right">{r.purchase_count}</TableCell>
                  <TableCell className="text-right text-slate-500">{r.orders_fulfilled ?? 0}</TableCell>
                  <TableCell className="text-right text-slate-500">{r.clicks_period}</TableCell>
                  <TableCell className="text-right text-slate-500">{r.purchases_period}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

export function PartnerShopAnalytics({ days }) {
  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ['adminPartnerShopStats', days],
    queryFn: async () => {
      const { data, error: err } = await supabase.rpc('admin_partner_shop_stats', { p_days: days });
      if (err) throw err;
      return data || [];
    },
  });

  const totals = rows.reduce(
    (acc, r) => ({
      purchases: acc.purchases + Number(r.purchase_click_count ?? r.click_count ?? 0),
      confirmed: acc.confirmed + Number(r.confirmed_count || 0),
      purchasesP: acc.purchasesP + Number(r.purchases_period ?? r.clicks_period ?? 0),
      confirmedP: acc.confirmedP + Number(r.confirmed_period || 0),
    }),
    { purchases: 0, confirmed: 0, purchasesP: 0, confirmedP: 0 },
  );

  if (error) {
    return (
      <p className="text-sm text-red-600">
        Nie udało się wczytać statystyk sklepu partnerskiego: {error.message}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Zakupy = kliknięcie przycisku „Kup na…” (link afiliacyjny). Potwierdzenia = postback sieci, gdy dostępny.
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryTile label="Zakupy — klik „Kup na…”" value={totals.purchases} icon={ShoppingCart} />
        <SummaryTile label="Potwierdzone (postback)" value={totals.confirmed} icon={MousePointerClick} />
        <SummaryTile label={`„Kup na…” (${days} dni)`} value={totals.purchasesP} icon={TrendingUp} />
        <SummaryTile label={`Potwierdzone (${days} dni)`} value={totals.confirmedP} icon={BarChart3} />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">Brak zakupów — użytkownicy muszą kliknąć „Kup na AliExpress / Allegro”.</p>
      ) : (
        <div className="rounded-xl border border-orange-200 overflow-x-auto bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Oferta</TableHead>
                <TableHead>Marketplace</TableHead>
                <TableHead>Sieć</TableHead>
                <TableHead className="text-right">Klik „Kup na…”</TableHead>
                <TableHead className="text-right">Potwierdzone</TableHead>
                <TableHead className="text-right">Zam. pkt.</TableHead>
                <TableHead className="text-right">Kup ({days}d)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.offer_id}>
                  <TableCell className="font-medium max-w-[220px] truncate">{r.offer_name}</TableCell>
                  <TableCell>{r.marketplace}</TableCell>
                  <TableCell className="text-slate-500 text-xs">{r.source_network}</TableCell>
                  <TableCell className="text-right">{r.purchase_click_count ?? r.click_count}</TableCell>
                  <TableCell className="text-right">{r.confirmed_count}</TableCell>
                  <TableCell className="text-right">{r.in_app_order_count}</TableCell>
                  <TableCell className="text-right text-slate-500">{r.purchases_period ?? r.clicks_period}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function motionHint() {
  return (
    <p className="text-xs text-slate-500">
      Widok tylko dla moderatora. <strong>Kliknięcia</strong> = „Zobacz w portalu”. <strong>Zakupy</strong> = klik „Kup”.
      Kolumna „Opłacone” to zaksięgowane zamówienia po udanej płatności punktami / Stripe.
    </p>
  );
}

export default function AdminShopAnalytics({ variant = 'both' }) {
  const [days, setDays] = useState('30');

  const period = Number(days) || 30;

  return (
    <Card className="bg-slate-50 border-purple-200">
      <CardHeader className="pb-2 flex flex-row items-center justify-between gap-4 flex-wrap">
        <CardTitle className="text-slate-900 flex items-center gap-2 text-lg">
          <BarChart3 className="w-5 h-5 text-purple-600" />
          Statystyki sklepów
        </CardTitle>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-slate-500">Okres skrócony</Label>
          <Select value={days} onValueChange={setDays}>
            <SelectTrigger className="w-[120px] h-8 text-xs bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">7 dni</SelectItem>
              <SelectItem value="30">30 dni</SelectItem>
              <SelectItem value="90">90 dni</SelectItem>
              <SelectItem value="365">365 dni</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="space-y-8">
        {(variant === 'both' || variant === 'marketplace') && (
          <section>
            <h3 className="text-sm font-semibold text-purple-900 mb-3">Sklep portali (netPunktów)</h3>
            <MarketplaceShopAnalytics days={period} />
          </section>
        )}
        {(variant === 'both' || variant === 'partner') && (
          <section>
            <h3 className="text-sm font-semibold text-orange-900 mb-3">Sklep partnerski (Afiliacja)</h3>
            <PartnerShopAnalytics days={period} />
          </section>
        )}
      </CardContent>
    </Card>
  );
}