import React from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';
import { History, Loader2, TrendingDown, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

function formatPln(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return `${n.toFixed(2)} zł`;
}

function formatPoints(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('pl-PL');
}

function deltaBadge(prev, next, field) {
  const a = Number(prev?.[field]);
  const b = Number(next?.[field]);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return null;
  const up = b > a;
  const Icon = up ? TrendingUp : TrendingDown;
  const pct = a !== 0 ? (((b - a) / a) * 100).toFixed(1) : null;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] ${up ? 'text-amber-600' : 'text-emerald-600'}`}>
      <Icon className="w-3 h-3" />
      {pct != null ? `${up ? '+' : ''}${pct}%` : up ? 'wzrost' : 'spadek'}
    </span>
  );
}

/** Ostatnie wpisy historii cen (admin RLS). */
export function AdminShopPriceHistoryFeed({ limit = 40, productId = null }) {
  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ['adminShopPriceHistory', limit, productId],
    queryFn: async () => {
      let q = supabase
        .from('shop_product_price_history')
        .select('id, product_id, source_price_text, points_price, pln_estimate, recorded_at, shop_products(name, product_type)')
        .order('recorded_at', { ascending: false })
        .limit(limit);
      if (productId) q = q.eq('product_id', productId);
      const { data, error: err } = await q;
      if (err) throw err;
      return data || [];
    },
  });

  if (error) {
    return (
      <p className="text-sm text-red-600">Historia cen: {error.message}</p>
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <p className="text-sm text-slate-500 py-4">
        Brak zapisów historii cen. Pojawią się po synchronizacji cen z portali.
      </p>
    );
  }

  return (
    <div className="rounded-lg border border-purple-200 overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-purple-50/80">
            <TableHead>Data</TableHead>
            {!productId && <TableHead>Produkt</TableHead>}
            <TableHead>Cena źródłowa</TableHead>
            <TableHead>netPunkt</TableHead>
            <TableHead>Szac. PLN</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, idx) => {
            const prev = rows[idx + 1]?.product_id === row.product_id ? rows[idx + 1] : null;
            const prod = row.shop_products;
            const when = row.recorded_at
              ? new Date(row.recorded_at).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })
              : '—';
            return (
              <TableRow key={row.id}>
                <TableCell className="text-xs text-slate-600 whitespace-nowrap">{when}</TableCell>
                {!productId && (
                  <TableCell className="text-sm text-slate-900 max-w-[180px] truncate">
                    {prod?.name || row.product_id?.slice(0, 8)}
                  </TableCell>
                )}
                <TableCell className="text-sm">{row.source_price_text || '—'}</TableCell>
                <TableCell className="text-sm">
                  <span>{formatPoints(row.points_price)}</span>
                  {deltaBadge(prev, row, 'points_price')}
                </TableCell>
                <TableCell className="text-sm">
                  <span>{formatPln(row.pln_estimate)}</span>
                  {deltaBadge(prev, row, 'pln_estimate')}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export default function AdminShopPriceHistoryCard() {
  return (
    <Card className="bg-slate-100/60 border-purple-200">
      <CardHeader className="pb-2">
        <CardTitle className="text-slate-900 text-base flex items-center gap-2">
          <History className="w-4 h-4 text-purple-600" />
          Historia cen (portale)
        </CardTitle>
        <p className="text-xs text-slate-500 font-normal">
          Ostatnie zapisy z synchronizacji cen. Duże skoki trafiają też do powiadomień admina.
        </p>
      </CardHeader>
      <CardContent>
        <AdminShopPriceHistoryFeed limit={50} />
      </CardContent>
    </Card>
  );
}