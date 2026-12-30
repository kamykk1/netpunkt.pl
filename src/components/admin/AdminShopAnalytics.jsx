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

  const totals = rows.reduce(
    (acc, r) => ({
      clicks: acc.clicks + Number(r.click_count || 0),
      purchases: acc.purchases + Number(r.purchase_count || 0),
      clicksP: acc.clicksP + Number(r.clicks_period || 0),
      purchasesP: acc.purchasesP + Number(r.purchases_period || 0),
    }),
    { clicks: 0, purchases: 0, clicksP: 0, purchasesP: 0 },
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
      <motionHint />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryTile label="Kliknięcia w link (łącznie)" value={totals.clicks} icon={MousePointerClick} />
        <SummaryTile label="Zakupy w netPunktach (łącznie)" value={totals.purchases} icon={ShoppingCart} />
        <SummaryTile
          label={`Kliknięcia (${days} dni)`}
          value={totals.clicksP}
          icon={TrendingUp}
          sub="„Zobacz w portalu”"
        />
        <SummaryTile
          label={`Zakupy (${days} dni)`}
          value={totals.purchasesP}
          icon={BarChart3}
          sub="zamówienia bez anulowanych"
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
                <TableHead className="text-right">Zakupy</TableHead>
                <TableHead className="text-right">Klik. ({days}d)</TableHead>
                <TableHead className="text-right">Zak. ({days}d)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.product_id}>
                  <TableCell className="font-medium text-slate-900 max-w-[240px] truncate">{r.product_name}</TableCell>
                  <TableCell className="text-slate-600">{r.source_portal || r.product_type}</TableCell>
                  <TableCell className="text-right">{r.click_count}</TableCell>
                  <TableCell className="text-right">{r.purchase_count}</TableCell>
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
      clicks: acc.clicks + Number(r.click_count || 0),
      confirmed: acc.confirmed + Number(r.confirmed_count || 0),
      clicksP: acc.clicksP + Number(r.clicks_period || 0),
      confirmedP: acc.confirmedP + Number(r.confirmed_period || 0),
    }),
    { clicks: 0, confirmed: 0, clicksP: 0, confirmedP: 0 },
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
        Kliknięcia = przejścia przez link afiliacyjny (status <code className="text-[10px]">redirect</code>).
        Zakupy potwierdzone = postback sieci (<code className="text-[10px]">confirmed</code> / <code className="text-[10px]">approved</code>).
        Zakup poza portalem nie zawsze wraca do systemu.
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryTile label="Kliknięcia (łącznie)" value={totals.clicks} icon={MousePointerClick} />
        <SummaryTile label="Potwierdzone zakupy" value={totals.confirmed} icon={ShoppingCart} />
        <SummaryTile label={`Kliknięcia (${days} dni)`} value={totals.clicksP} icon={TrendingUp} />
        <SummaryTile label={`Potwierdzone (${days} dni)`} value={totals.confirmedP} icon={BarChart3} />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">Brak kliknięć w oferty partnerskie — najpierw użytkownicy muszą kliknąć „Kup na…”.</p>
      ) : (
        <div className="rounded-xl border border-orange-200 overflow-x-auto bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Oferta</TableHead>
                <TableHead>Marketplace</TableHead>
                <TableHead>Sieć</TableHead>
                <TableHead className="text-right">Kliknięcia</TableHead>
                <TableHead className="text-right">Potwierdzone</TableHead>
                <TableHead className="text-right">Zam. pkt.</TableHead>
                <TableHead className="text-right">Klik. ({days}d)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.offer_id}>
                  <TableCell className="font-medium max-w-[220px] truncate">{r.offer_name}</TableCell>
                  <TableCell>{r.marketplace}</TableCell>
                  <TableCell className="text-slate-500 text-xs">{r.source_network}</TableCell>
                  <TableCell className="text-right">{r.click_count}</TableCell>
                  <TableCell className="text-right">{r.confirmed_count}</TableCell>
                  <TableCell className="text-right">{r.in_app_order_count}</TableCell>
                  <TableCell className="text-right text-slate-500">{r.clicks_period}</TableCell>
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
      Kliknięcie liczy się po przycisku „Zobacz w …” w sklepie punktowym. Zakupy = zamówienia <code className="text-[10px]">shop_orders</code> (bez anulowanych).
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