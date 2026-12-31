import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { format } from 'date-fns';
import { pl } from 'date-fns/locale';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { History, Loader2, TrendingDown, TrendingUp } from 'lucide-react';

function PriceTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-purple-200 rounded-lg p-2 text-xs shadow-md">
      <p className="font-semibold text-slate-900">{d.pointsLabel} netPunkt</p>
      {d.plnLabel ? <p className="text-slate-600">szac. {d.plnLabel} zł</p> : null}
      {d.source ? <p className="text-slate-500 mt-0.5">źródło: {d.source}</p> : null}
      <p className="text-slate-400 mt-1">{d.dateLabel}</p>
    </div>
  );
}

/**
 * Mini wykres historii ceny (RPC get_shop_product_price_history).
 */
export default function ShopProductPriceTrend({ productId, compact = false }) {
  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ['shopProductPriceHistory', productId],
    queryFn: async () => {
      const { data, error: err } = await supabase.rpc('get_shop_product_price_history', {
        p_product_id: productId,
        p_limit: compact ? 12 : 24,
      });
      if (err) throw err;
      return data || [];
    },
    enabled: !!productId,
    staleTime: 5 * 60_000,
  });

  const chartData = useMemo(() => rows.map((r, i) => {
    const pts = Number(r.points_price);
    const pln = Number(r.pln_estimate);
    const when = r.recorded_at ? new Date(r.recorded_at) : null;
    return {
      idx: i + 1,
      points: Number.isFinite(pts) ? pts : null,
      pointsLabel: Number.isFinite(pts) ? pts.toLocaleString('pl-PL') : '—',
      plnLabel: Number.isFinite(pln) ? pln.toFixed(2) : null,
      source: r.source_price_text || '',
      dateLabel: when ? format(when, 'd MMM yyyy HH:mm', { locale: pl }) : '',
    };
  }), [rows]);

  const delta = useMemo(() => {
    if (chartData.length < 2) return null;
    const first = chartData[0].points;
    const last = chartData[chartData.length - 1].points;
    if (!Number.isFinite(first) || !Number.isFinite(last) || first === 0) return null;
    const diff = last - first;
    const pct = ((diff / first) * 100);
    return { diff, pct };
  }, [chartData]);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        Historia ceny…
      </div>
    );
  }

  if (error) {
    return null;
  }

  if (chartData.length < 2) {
    return (
      <p className="text-[11px] text-slate-500 flex items-center gap-1 py-1">
        <History className="w-3 h-3 shrink-0" />
        Brak historii ceny — pojawi się po kilku synchronizacjach z portalem.
      </p>
    );
  }

  const height = compact ? 88 : 120;

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs font-medium text-slate-700 flex items-center gap-1">
          <History className="w-3.5 h-3.5 text-purple-600" />
          Historia ceny (ostatnie synchronizacje)
        </p>
        {delta != null && (
          <span
            className={`text-[11px] inline-flex items-center gap-0.5 font-medium ${
              delta.diff > 0 ? 'text-amber-700' : delta.diff < 0 ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            {delta.diff > 0 ? <TrendingUp className="w-3 h-3" /> : delta.diff < 0 ? <TrendingDown className="w-3 h-3" /> : null}
            {delta.diff > 0 ? '+' : ''}
            {delta.diff.toLocaleString('pl-PL')} np ({delta.pct > 0 ? '+' : ''}{delta.pct.toFixed(1)}%)
          </span>
        )}
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={chartData} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
          <XAxis dataKey="idx" hide />
          <YAxis
            tick={{ fill: '#64748b', fontSize: 9 }}
            width={40}
            domain={['auto', 'auto']}
            tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)}
          />
          <Tooltip content={<PriceTooltip />} />
          <Line
            type="monotone"
            dataKey="points"
            stroke="#7c3aed"
            strokeWidth={2}
            dot={{ r: 2, fill: '#7c3aed' }}
            activeDot={{ r: 4 }}
            connectNulls
          />
        </LineChart>
      </ResponsiveContainer>
      <p className="text-[10px] text-slate-500 leading-snug">
        Cena netPunkt aktualizuje się automatycznie według kursu portali i NBP — wykres nie obejmuje Twojej indywidualnej opłaty serwisowej przy każdym zakupie.
      </p>
    </div>
  );
}