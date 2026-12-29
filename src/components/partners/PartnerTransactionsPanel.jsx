import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Loader2, CheckCircle, XCircle, Clock,
  Search, TrendingUp, ArrowRight,
} from 'lucide-react';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import { supabase } from '@/lib/supabase';
import {
  formatPartnerTransactionLabel,
  partnerAbbrev,
  partnerTransactionPoints,
} from '@/lib/partnerTransactionDisplay';

const PARTNER_COLORS = {
  systempartnerski: 'bg-blue-500',
  comperialead: 'bg-sky-500',
  money2money: 'bg-cyan-500',
  mylead: 'bg-orange-500',
  vivnetwork: 'bg-purple-500',
  superpartners: 'bg-green-500',
  temu: 'bg-orange-600',
  aliexpress: 'bg-red-500',
  cashback: 'bg-emerald-600',
};

function StatValue({ value, colorClass }) {
  return (
    <NetPunktAmount
      value={value}
      showWord={false}
      numberClassName={`text-2xl font-bold ${colorClass}`}
      iconClassName="w-5 h-5 text-amber-500 shrink-0"
    />
  );
}

export default function PartnerTransactionsPanel({ userId }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ['partnerTransactions', userId],
    queryFn: () => base44.entities.PartnerTransaction.filter(
      { user_id: userId },
      '-created_date',
    ),
    enabled: !!userId,
  });

  const { data: pointRateSetting } = useQuery({
    queryKey: ['cashbackPointRatePartnerPanel'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_site_settings', {
        p_keys: ['cashback_point_rate'],
      });
      if (error) throw error;
      return data?.find((s) => s.setting_key === 'cashback_point_rate')?.setting_value;
    },
  });

  const pointRate = Number(pointRateSetting) || 100;

  const { data: pendingCashbackTx = [], isLoading: cashbackLoading } = useQuery({
    queryKey: ['partnerPanelCashbackPending', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_tx')
        .select('id, cashback_amount, status, created_at, network, store_id')
        .eq('user_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!userId,
  });

  const cashbackRows = useMemo(
    () => pendingCashbackTx.map((row) => {
      const pln = Number(row.cashback_amount) || 0;
      const points = Math.floor(pln * pointRate);
      return {
        id: `cashback-${row.id}`,
        kind: 'cashback',
        partner_slug: 'cashback',
        action_description: 'Oczekujący cashback',
        points_earned: points,
        status: 'pending_cashback',
        created_date: row.created_at,
        external_order_id: row.id?.replace(/-/g, '').slice(0, 10),
      };
    }),
    [pendingCashbackTx, pointRate],
  );

  const allRows = useMemo(() => {
    const partnerRows = transactions.map((tx) => ({ ...tx, kind: 'partner' }));
    return [...partnerRows, ...cashbackRows].sort((a, b) => {
      const da = new Date(a.created_date || 0).getTime();
      const db = new Date(b.created_date || 0).getTime();
      return db - da;
    });
  }, [transactions, cashbackRows]);

  const pendingCashbackPoints = cashbackRows.reduce((s, t) => s + partnerTransactionPoints(t), 0);

  const stats = useMemo(() => {
    const pendingPartner = transactions
      .filter((t) => t.status === 'pending')
      .reduce((s, t) => s + partnerTransactionPoints(t), 0);
    const paid = transactions
      .filter((t) => t.status === 'paid')
      .reduce((s, t) => s + partnerTransactionPoints(t), 0);
    return {
      pendingPartner,
      pendingCashback: pendingCashbackPoints,
      paid,
      totalPending: pendingPartner + pendingCashbackPoints,
    };
  }, [transactions, pendingCashbackPoints]);

  const filteredTransactions = allRows.filter((tx) => {
    const label = formatPartnerTransactionLabel(tx);
    const q = searchQuery.toLowerCase();
    const matchesSearch = !searchQuery
      || tx.action_description?.toLowerCase().includes(q)
      || tx.partner_slug?.toLowerCase().includes(q)
      || label.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all'
      || (statusFilter === 'pending' && (tx.status === 'pending' || tx.status === 'pending_cashback'))
      || (statusFilter !== 'pending' && tx.status === statusFilter);
    return matchesSearch && matchesStatus;
  });

  const statusConfig = {
    pending: { color: 'bg-amber-100 text-amber-600', icon: Clock, label: 'Oczekuje' },
    pending_cashback: { color: 'bg-teal-100 text-teal-700', icon: Clock, label: 'Oczekujący cashback' },
    confirmed: { color: 'bg-emerald-100 text-emerald-600', icon: CheckCircle, label: 'Potwierdzona' },
    paid: { color: 'bg-blue-100 text-blue-600', icon: CheckCircle, label: 'Wydane' },
    rejected: { color: 'bg-red-100 text-red-500', icon: XCircle, label: 'Odrzucona' },
  };

  const listLoading = isLoading || cashbackLoading;

  const statTiles = [
    { label: 'Oczekujące', value: stats.pendingPartner, color: 'text-amber-600', icon: Clock },
    { label: 'Oczekujący cashback', value: stats.pendingCashback, color: 'text-teal-600', icon: Clock },
    { label: 'Wydane', value: stats.paid, color: 'text-blue-600', icon: null },
    { label: 'Łącznie oczekujących', value: stats.totalPending, color: 'text-purple-600', icon: TrendingUp },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statTiles.map((stat, i) => (
          <Card key={i} className="bg-slate-200/500 border-purple-200">
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-slate-500 text-xs leading-tight">{stat.label}</p>
                  <div className="mt-1">
                    <StatValue value={stat.value} colorClass={stat.color} />
                  </div>
                </div>
                {stat.icon ? (
                  <stat.icon className={`w-8 h-8 shrink-0 ${stat.color} opacity-50`} />
                ) : (
                  <NetPunktIcon className={`w-8 h-8 shrink-0 ${stat.color} opacity-50`} />
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="bg-slate-200/500 border-purple-200">
        <CardHeader className="pb-3">
          <CardTitle className="text-slate-900 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <NetPunktIcon className="w-5 h-5 text-amber-500" />
              Transakcje partnerskie
            </span>
            <Link
              to="/Cashback"
              className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
            >
              Katalog cashback
              <ArrowRight className="w-3 h-3" />
            </Link>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Szukaj transakcji..."
                className="pl-10 bg-slate-100 border-purple-200 text-slate-900"
              />
            </div>
            <div className="flex gap-2 flex-wrap">
              {['all', 'pending', 'confirmed', 'paid'].map((status) => (
                <Button
                  key={status}
                  variant={statusFilter === status ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setStatusFilter(status)}
                  className={statusFilter === status
                    ? 'bg-purple-600'
                    : 'border-purple-200 text-slate-600'}
                >
                  {status === 'all' ? 'Wszystkie' : status === 'paid' ? 'Wydane' : statusConfig[status]?.label}
                </Button>
              ))}
            </div>
          </div>

          {listLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
            </div>
          ) : filteredTransactions.length > 0 ? (
            <div className="space-y-3">
              {filteredTransactions.map((tx, i) => {
                const config = statusConfig[tx.status] || statusConfig.pending;
                const Icon = config.icon;
                const abbrev = partnerAbbrev(tx.partner_slug);
                const color = PARTNER_COLORS[tx.partner_slug] || 'bg-slate-600';
                const points = partnerTransactionPoints(tx);
                const txLabel = formatPartnerTransactionLabel(tx);

                return (
                  <motion.div
                    key={tx.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="p-4 rounded-xl bg-slate-100/80 border border-purple-200"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className={`w-10 h-10 rounded-lg ${color} flex items-center justify-center text-slate-900 font-bold text-xs shrink-0`}>
                          {abbrev}
                        </div>
                        <div className="min-w-0">
                          <p className="text-slate-900 font-medium truncate">{tx.action_description || 'Transakcja'}</p>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <Badge variant="outline" className="text-xs border-slate-300 text-slate-600 font-mono">
                              {txLabel}
                            </Badge>
                            <span className="text-slate-500 text-xs">
                              {new Date(tx.created_date).toLocaleDateString('pl-PL')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-xl font-bold text-emerald-600">
                          <NetPunktAmount
                            value={points}
                            signed
                            showWord={false}
                            className="text-emerald-600"
                            numberClassName="text-xl font-bold text-emerald-600"
                            iconClassName="w-4 h-4 text-amber-500 shrink-0"
                          />
                        </p>
                        <Badge className={config.color}>
                          <Icon className="w-3 h-3 mr-1" />
                          {config.label}
                        </Badge>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-500">
              <NetPunktIcon className="w-12 h-12 mx-auto mb-3 opacity-50 text-amber-500" />
              <p>Brak transakcji</p>
              <p className="text-sm">netPunktów zostaną naliczone automatycznie po potwierdzeniu przez partnera</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}