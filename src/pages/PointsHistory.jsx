import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { 
  Coins, Eye, Users, Gift, Target, Star, Clock, 
  ShoppingBag, CreditCard, Mail, Loader2, TrendingUp, TrendingDown, Trophy
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';

const POINTS_HISTORY_PAGE_SIZE = 10;
const POINTS_HISTORY_FETCH_PAGE = 100;

async function fetchAllPointsHistory(userId) {
  const cols = 'id, user_id, amount, type, description, created_date, reference_id, updated_date, balance_after';
  let all = [];
  let from = 0;
  for (;;) {
    const { data, error } = await supabase
      .from('points_history')
      .select(cols)
      .eq('user_id', userId)
      .order('created_date', { ascending: false })
      .range(from, from + POINTS_HISTORY_FETCH_PAGE - 1);
    if (error) throw error;
    if (!data?.length) break;
    all = all.concat(data);
    if (data.length < POINTS_HISTORY_FETCH_PAGE) break;
    from += POINTS_HISTORY_FETCH_PAGE;
  }
  return all;
}

const TYPE_CONFIG = {
  ad_view: { icon: Eye, color: 'text-cyan-600', bg: 'bg-cyan-100', label: 'Reklama' },
  referral_bonus: { icon: Users, color: 'text-purple-600', bg: 'bg-purple-100', label: 'Polecenie' },
  withdrawal: { icon: CreditCard, color: 'text-red-500', bg: 'bg-red-100', label: 'Wypłata' },
  purchase: { icon: ShoppingBag, color: 'text-pink-600', bg: 'bg-pink-100', label: 'Zakup' },
  cashback: { icon: Gift, color: 'text-emerald-600', bg: 'bg-emerald-100', label: 'Cashback' },
  mission: { icon: Target, color: 'text-blue-600', bg: 'bg-blue-100', label: 'Misja' },
  daily_bonus: { icon: Star, color: 'text-yellow-600', bg: 'bg-yellow-100', label: 'Bonus dzienny' },
  event_bonus: { icon: Star, color: 'text-orange-600', bg: 'bg-orange-100', label: 'Event' },
  admin_adjustment: { icon: Coins, color: 'text-slate-500', bg: 'bg-slate-500/20', label: 'Korekta' },
  shop_purchase: { icon: ShoppingBag, color: 'text-pink-600', bg: 'bg-pink-100', label: 'Sklep' },
  email_read: { icon: Mail, color: 'text-cyan-600', bg: 'bg-cyan-100', label: 'Email' },
  achievement: { icon: Trophy, color: 'text-yellow-600', bg: 'bg-yellow-100', label: 'Osiągnięcie' },
  game_win: { icon: Trophy, color: 'text-emerald-600', bg: 'bg-emerald-100', label: 'Wygrana w grze' },
  game_loss: { icon: CreditCard, color: 'text-red-500', bg: 'bg-red-100', label: 'Przegrana w grze' },
};

const GAME_LABELS = {
  Okręty: true, 'Kółko i Krzyżyk': true, 'Cztery w rzędzie': true,
  Szachy: true, Warcaby: true, 'Chińczyk': true,
};

// "Wygrana w grze: Okręty" reads better than the generic fallback label.
const entryTitle = (entry, fallbackLabel) => {
  const d = entry.description || '';
  if (GAME_LABELS[d.split(': ')[1]] && (entry.type === 'game_win' || entry.type === 'game_loss')) {
    return `${entry.type === 'game_win' ? 'Wygrana' : 'Przegrana'} w grze: ${d.split(': ').slice(1).join(': ')}`;
  }
  return d || fallbackLabel;
};

export default function PointsHistory() {
  const [visibleCount, setVisibleCount] = useState(POINTS_HISTORY_PAGE_SIZE);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me()
  });

  const { data: history = [], isLoading } = useQuery({
    queryKey: ['fullPointsHistory', user?.id],
    queryFn: () => fetchAllPointsHistory(user.id),
    enabled: !!user?.id,
  });

  const totalEarned = history.filter(h => h.amount > 0).reduce((sum, h) => sum + h.amount, 0);
  const totalSpent = history.filter(h => h.amount < 0).reduce((sum, h) => sum + Math.abs(h.amount), 0);

  // Newest first, and entries missing balance_after are reconstructed by
  // walking forward from the oldest known balance.
  const historyWithBalance = useMemo(() => {
    const ordered = [...history].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
    const oldestFirst = [...ordered].reverse();
    let running = user?.points_balance ?? 0;
    const balances = new Map();
    for (let i = oldestFirst.length - 1; i >= 0; i--) {
      const entry = oldestFirst[i];
      if (entry.balance_after != null) {
        // Balance BEFORE this entry, so older unknown balances chain correctly.
        running = Number(entry.balance_after) - (Number(entry.amount) || 0);
      } else {
        balances.set(entry.id, running);
        running = running - (Number(entry.amount) || 0);
      }
    }
    return ordered.map(e => ({ ...e, balance_after: e.balance_after != null ? Number(e.balance_after) : balances.get(e.id) }));
  }, [history, user?.points_balance]);

  const visibleEntries = useMemo(
    () => historyWithBalance.slice(0, visibleCount),
    [historyWithBalance, visibleCount],
  );

  const hasMore = visibleCount < historyWithBalance.length;

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2 flex-wrap">
            Pełna historia Twoich transakcji
            <NetPunktIcon className="w-8 h-8 text-amber-500 shrink-0" />
          </h1>
        </motion.div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-6 rounded-2xl bg-slate-200/500 border border-purple-200"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-slate-500 text-sm">Aktualne saldo</p>
                <p className="text-slate-900 mt-1">
                  <NetPunktAmount
                    value={user?.points_balance || 0}
                    showWord={false}
                    numberClassName="text-3xl font-bold text-slate-900"
                    iconClassName="w-7 h-7 text-amber-500 shrink-0"
                  />
                </p>
              </div>
              <Coins className="w-10 h-10 text-yellow-600" />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="p-6 rounded-2xl bg-emerald-100 border border-emerald-500/20"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-slate-500 text-sm">Zdobyte</p>
                <p className="mt-1">
                  <NetPunktAmount
                    value={totalEarned}
                    signed
                    showWord={false}
                    numberClassName="text-3xl font-bold text-emerald-600"
                    iconClassName="w-7 h-7 text-amber-500 shrink-0"
                    className="text-emerald-600"
                  />
                </p>
              </div>
              <TrendingUp className="w-10 h-10 text-emerald-600" />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="p-6 rounded-2xl bg-red-100 border border-red-500/20"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-slate-500 text-sm">Wydane</p>
                <p className="mt-1">
                  <NetPunktAmount
                    value={-totalSpent}
                    showWord={false}
                    numberClassName="text-3xl font-bold text-red-500"
                    iconClassName="w-7 h-7 text-amber-500 shrink-0"
                    className="text-red-500"
                  />
                </p>
              </div>
              <TrendingDown className="w-10 h-10 text-red-500" />
            </div>
          </motion.div>
        </div>

        {/* History List */}
        <Card className="bg-slate-200/500 border-purple-200">
          <CardHeader>
            <CardTitle className="text-slate-900 flex items-center gap-2">
              <Clock className="w-5 h-5 text-purple-600" />
              Ostatnie transakcje
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
              </div>
            ) : history.length > 0 ? (
              <>
                <div className="space-y-3">
                  {visibleEntries.map((entry, index) => {
                    const config = TYPE_CONFIG[entry.type] || TYPE_CONFIG.ad_view;
                    const Icon = config.icon;
                    const isPositive = entry.amount > 0;

                    return (
                      <motion.div
                        key={entry.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.02 }}
                        className="flex items-center justify-between p-4 rounded-xl bg-slate-100/80 border border-purple-200"
                      >
                        <div className="flex items-center gap-4">
                          <div className={`p-2 rounded-lg ${config.bg}`}>
                            <Icon className={`w-5 h-5 ${config.color}`} />
                          </div>
                          <div>
                            <p className="text-slate-900 font-medium">{entryTitle(entry, config.label)}</p>
                            <p className="text-slate-500 text-sm flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {new Date(entry.created_date).toLocaleDateString('pl-PL', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`font-bold text-lg ${isPositive ? 'text-emerald-600' : 'text-red-500'}`}>
                            <NetPunktAmount
                              value={entry.amount}
                              signed
                              showWord={false}
                              numberClassName={`font-bold text-lg ${isPositive ? 'text-emerald-600' : 'text-red-500'}`}
                              iconClassName="w-4 h-4 text-amber-500 shrink-0"
                              className={isPositive ? 'text-emerald-600' : 'text-red-500'}
                            />
                          </p>
                          <p className="text-slate-500 text-xs flex items-center justify-end gap-1 flex-wrap">
                            <span>Saldo:</span>
                            {entry.balance_after != null ? (
                              <NetPunktAmount
                                value={entry.balance_after}
                                showWord={false}
                                numberClassName="text-xs font-medium text-slate-600"
                                iconClassName="w-3 h-3 text-amber-500 shrink-0"
                              />
                            ) : (
                              <span>—</span>
                            )}
                          </p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
                {hasMore ? (
                  <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      className="border-purple-300 text-purple-700"
                      onClick={() => setVisibleCount((n) => Math.min(n + POINTS_HISTORY_PAGE_SIZE, historyWithBalance.length))}
                    >
                      Pokaż kolejne 10
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-slate-600"
                      onClick={() => setVisibleCount(historyWithBalance.length)}
                    >
                      Pokaż wszystkie ({historyWithBalance.length})
                    </Button>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="text-center py-8 text-slate-500">
                <Coins className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>Brak historii netPunktów</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}