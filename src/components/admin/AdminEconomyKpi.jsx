import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, Coins, Landmark, Megaphone, AlertTriangle, Wallet } from 'lucide-react';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import { netpunktyToPln } from '@/lib/netpunktEconomy.js';
import { formatNp } from '@/lib/netpunktLabels';

function KpiCard({ title, description, children, icon: Icon, accent = 'text-purple-600' }) {
  return (
    <Card className="bg-slate-200/500 border-purple-200">
      <CardHeader className="pb-2">
        <CardTitle className="text-slate-900 text-base flex items-center gap-2">
          {Icon ? <Icon className={`w-5 h-5 ${accent}`} /> : null}
          {title}
        </CardTitle>
        {description ? <CardDescription className="text-slate-500 text-xs">{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="text-slate-800 space-y-1 text-sm">{children}</CardContent>
    </Card>
  );
}

export default function AdminEconomyKpi() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-economy-kpi'],
    queryFn: async () => {
      const { data: row, error: rpcError } = await supabase.rpc('admin_economy_kpi');
      if (rpcError) throw rpcError;
      return row;
    },
    refetchInterval: 60_000,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-red-300 bg-red-50">
        <CardContent className="py-8 text-red-700 text-sm">
          Nie udało się wczytać KPI: {error.message}
        </CardContent>
      </Card>
    );
  }

  const k = data || {};
  const pointRate = Number(k.point_rate) || 0.01;
  const balance = Number(k.total_points_balance) || 0;
  const liability = Number(k.liability_pln_est) ?? netpunktyToPln(balance, pointRate);
  const legacyPending = Number(k.cashback_legacy_full_commission_pending) || 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Ekonomia netPunkt — KPI</h2>
        <p className="text-slate-500 text-sm mt-1">
          Szybki przegląd salda użytkowników, cashbacku i reklam. Odświeżanie co minutę.
        </p>
      </div>

      {legacyPending > 0 && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-400/50 bg-amber-50 px-4 py-3 text-amber-900 text-sm">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <p>
            {legacyPending} transakcji cashback w statusie <strong>pending</strong> ma nadal pełną prowizję jako{' '}
            <code>cashback_amount</code> — uruchom migrację VPS lub ręcznie skoryguj przed zatwierdzeniem.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <KpiCard title="Saldo użytkowników" icon={Coins} accent="text-yellow-600"
          description={`Kurs wypłaty: 1 netPunkt = ${pointRate} PLN`}>
          <NetPunktAmount value={balance} numberClassName="text-2xl font-bold text-yellow-700" />
          <p className="text-slate-600">
            Szac. zobowiązanie wypłatowe: <strong>{liability.toLocaleString('pl-PL')} PLN</strong>
          </p>
        </KpiCard>

        <KpiCard title="Cashback (oczekujący)" icon={Landmark} accent="text-cyan-600"
          description={`Udział użytkownika: ${k.cashback_user_share_percent ?? 40}% · kurs ${k.cashback_point_rate ?? 100} np/PLN`}>
          <p>Liczba transakcji: <strong>{k.cashback_pending_count ?? 0}</strong></p>
          <p>Prowizja sieci (suma): <strong>{Number(k.cashback_pending_commission_pln || 0).toLocaleString('pl-PL')} PLN</strong></p>
          <p>Udział użytkownika: <strong>{Number(k.cashback_pending_user_share_pln || 0).toLocaleString('pl-PL')} PLN</strong></p>
          <p>Po zatwierdzeniu ≈ <strong>{Number(k.cashback_pending_np_if_approved || 0).toLocaleString('pl-PL')} netPunktów</strong></p>
        </KpiCard>

        <KpiCard title="Cashback (zatwierdzony)" icon={Wallet} accent="text-emerald-600">
          <p>Suma udziału użytkownika (PLN):{' '}
            <strong>{Number(k.cashback_approved_user_share_pln || 0).toLocaleString('pl-PL')}</strong>
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Punkty na kontach zostały już naliczone przy zatwierdzeniu — cofania bez osobnej procedury nie wykonujemy automatycznie.
          </p>
        </KpiCard>

        <KpiCard title="Wypłaty netPunktów" icon={Wallet} accent="text-violet-600">
          <p>Wnioski oczekujące: <strong>{k.payment_requests_pending ?? 0}</strong></p>
        </KpiCard>

        <KpiCard title="Earn Ads" icon={Megaphone} accent="text-fuchsia-600"
          description="Cap nagrody: ads_max_points_reward (domyślnie 150)">
          <p>Aktywne kampanie: <strong>{k.ads_active_count ?? 0}</strong></p>
          <p>Średnia nagroda: <strong>{k.ads_avg_points_reward ?? 0} netPunktów</strong></p>
        </KpiCard>

        <KpiCard title="Ściąga parametrów" icon={Coins} accent="text-slate-600">
          <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
            <li><code>point_rate</code> — koszt wypłaty 1 netPunktu</li>
            <li><code>cashback_user_share_percent</code> — % prowizji dla użytkownika</li>
            <li><code>cashback_point_rate</code> — PLN udziału → netPunktów</li>
            <li><code>offerwall_points_per_usd</code> — offerwall bez pola points</li>
            <li><code>sp_points_*</code> — SystemPartnerski / reguły produktów</li>
            <li><code>ads_default_points_reward</code> / <code>ads_max_points_reward</code></li>
          </ul>
          <p className="text-xs text-slate-500 pt-2">Pełna edycja: Ustawienia, CashBack Engine, Reguły finansowe.</p>
        </KpiCard>
      </div>
    </div>
  );
}