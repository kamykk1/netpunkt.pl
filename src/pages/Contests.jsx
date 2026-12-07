import React from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Ticket, Trophy, Crown, Gift, Users, Calendar, Sparkles, CheckCircle2, TrendingUp, Dices, Coins } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

function formatPLN(val) {
  if (!val && val !== 0) return '—';
  return new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', maximumFractionDigits: 0 }).format(Number(val));
}

export default function Contests() {
  const { data: user } = useQuery({ queryKey: ['currentUser'], queryFn: async () => {
    const { data: { user: au } } = await supabase.auth.getUser();
    if (!au) return null;
    const { data: p } = await supabase.from('user_profiles').select('*').eq('id', au.id).maybeSingle();
    return { id: au.id, email: au.email, ...(p || {}) };
  }});

  const { data: contests = [], isLoading } = useQuery({
    queryKey: ['contests'],
    queryFn: async () => {
      const { data } = await supabase.from('contests').select('*').order('created_date', { ascending: false });
      return data ?? [];
    },
  });

  const { data: myParticipations = [] } = useQuery({
    queryKey: ['myContestParticipations', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('contest_participants').select('*, contests(*)').eq('user_id', user.id);
      return data ?? [];
    },
    enabled: !!user?.id,
  });

  const { data: allWinners = [] } = useQuery({
    queryKey: ['contestWinners'],
    queryFn: async () => {
      const { data } = await supabase.from('contest_winners').select('*').order('drawn_at', { ascending: false });
      return data ?? [];
    },
  });

  const { data: leaderboard = [] } = useQuery({
    queryKey: ['loanLeaderboard'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('public_loan_leaderboard', { p_limit: 10 });
      if (error) throw error;
      return data ?? [];
    },
  });

  const activeContests = contests.filter(c => c.status === 'active');
  const finishedContests = contests.filter(c => c.status === 'finished');
  const isEnrolled = (cid) => myParticipations.some(p => p.contest_id === cid);

  const hasHighestLoanContest = activeContests.some(c => (c.contest_type || 'lottery') === 'highest_loan');

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Exo+2:wght@700;900&display=swap'); .contest-title { font-family: 'Exo 2', sans-serif; }`}</style>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3 contest-title">
            <Ticket className="w-8 h-8 text-amber-600" /> Konkursy
          </h1>
          <p className="text-slate-500 mt-1">
            Potwierdź wniosek partnerski i weź udział w konkursie automatycznie!
          </p>
        </motion.div>

        {/* How it works banner */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <Card className="bg-gradient-to-r from-amber-500/10 via-purple-500/10 to-cyan-500/10 border-amber-500/30">
            <CardContent className="p-5">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                  <Sparkles className="w-6 h-6 text-amber-600" />
                </div>
                <div>
                  <h3 className="text-slate-900 font-bold text-lg">Jak działa automatyczne dołączenie?</h3>
                  <p className="text-slate-600 text-sm mt-1">
                    Realizuj wniosek w Centrum Finansowym (kredyt, konto, ubezpieczenie). Gdy partner
                    potwierdzi Twoją transakcję (status „zaakceptowano"), system <strong className="text-amber-300">automatycznie</strong> dodaje Cię
                    do trwającego konkursu — bez żadnego klikania. Im więcej potwierdzonych wniosków, tym większa szansa na wygraną!
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Highest loan leaderboard */}
        {hasHighestLoanContest && leaderboard.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
            <Card className="bg-white border-2 border-amber-500/30">
              <CardHeader>
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-amber-600" /> Ranking najwyższych pożyczek
                </CardTitle>
                <CardDescription className="text-slate-500">
                  Na żywo: użytkownicy z najwyższą potwierdzoną kwotą pożyczki konkurują o nagrodę!
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {leaderboard.slice(0, 5).map((entry, idx) => {
                    const isMe = entry.user_id === user?.id;
                    return (
                      <div
                        key={entry.user_id}
                        className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
                          isMe
                            ? 'bg-amber-500/15 border-amber-500/50'
                            : idx === 0
                            ? 'bg-amber-100 border-amber-500/30'
                            : 'bg-slate-100/60 border-slate-200'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm ${
                          idx === 0 ? 'bg-amber-100 text-amber-600' :
                          idx === 1 ? 'bg-slate-400/20 text-slate-600' :
                          idx === 2 ? 'bg-amber-700/20 text-amber-600' :
                          'bg-slate-200/50 text-slate-500'
                        }`}>
                          {idx + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-slate-900 font-medium text-sm truncate">
                            {isMe ? 'Ty' : (entry.display_name || 'Użytkownik')}
                          </p>
                          <p className="text-slate-500 text-xs">{entry.loan_count} pożyczek</p>
                        </div>
                        <div className="text-right">
                          <p className="text-amber-600 font-bold text-lg">{formatPLN(entry.highest_loan)}</p>
                          <p className="text-slate-500 text-xs">najwyższa</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-600" /> Aktywne konkursy ({activeContests.length})
            </h2>

            {activeContests.length === 0 ? (
              <Card className="bg-white border-slate-300 mb-8">
                <CardContent className="py-12 text-center">
                  <Ticket className="w-14 h-14 mx-auto text-slate-600 mb-3" />
                  <p className="text-slate-500">Brak aktywnych konkursów. Sprawdź wkrótce!</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-5 mb-10">
                {activeContests.map((c, i) => {
                  const enrolled = isEnrolled(c.id);
                  const winners = allWinners.filter(w => w.contest_id === c.id);
                  const isHighestLoan = (c.contest_type || 'lottery') === 'highest_loan';
                  const TypeIcon = isHighestLoan ? TrendingUp : Dices;
                  return (
                    <motion.div key={c.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                      <Card className={`bg-white border-2 ${enrolled || isHighestLoan ? 'border-amber-500/50' : 'border-purple-200'} hover:border-amber-500/40 transition-colors`}>
                        <CardHeader>
                          <div className="flex items-start justify-between gap-4 flex-wrap">
                            <div>
                              <CardTitle className="text-slate-900 text-xl flex items-center gap-2">
                                <Gift className="w-5 h-5 text-amber-600" /> {c.name}
                              </CardTitle>
                              <CardDescription className="text-slate-500 mt-1">{c.description}</CardDescription>
                              <div className="mt-2">
                                <Badge className="bg-cyan-100 text-cyan-600">
                                  <TypeIcon className="w-3 h-3 mr-1" />
                                  {isHighestLoan ? 'Najwyższa pożyczka' : 'Losowanie'}
                                </Badge>
                              </div>
                            </div>
                            {isHighestLoan ? (
                              <Badge className="bg-amber-100 text-amber-300 border border-amber-500/30">
                                <TrendingUp className="w-3 h-3 mr-1" /> Potwierdź pożyczkę aby prowadzić!
                              </Badge>
                            ) : enrolled ? (
                              <Badge className="bg-emerald-100 text-emerald-600 border border-emerald-500/40">
                                <CheckCircle2 className="w-3 h-3 mr-1" /> Jesteś w konkursie!
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-100 text-amber-300 border border-amber-500/30">
                                Potwierdź wniosek aby dołączyć
                              </Badge>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <StatBox icon={Crown} label="Nagroda" value={c.prize_text} accent="text-amber-600" />
                            <StatBox icon={Gift} label="Wartość" value={`${Number(c.prize_value_pln || 0).toLocaleString()} zł`} accent="text-emerald-600" />
                            <StatBox icon={Calendar} label="Koniec" value={c.end_date ? new Date(c.end_date).toLocaleDateString('pl-PL') : 'Bez terminu'} accent="text-cyan-600" />
                            <StatBox icon={Users} label="Losowań" value={`${c.max_winners || 1}`} accent="text-purple-600" />
                          </div>
                          {winners.length > 0 && (
                            <div className="bg-amber-100 border border-amber-500/20 rounded-lg p-3">
                              <p className="text-amber-300 text-sm font-semibold mb-2">Wylosowani zwycięzcy:</p>
                              {winners.map(w => (
                                <p key={w.id} className="text-slate-900 text-sm">👑 {c.prize_text} — wylosowano {new Date(w.drawn_at).toLocaleDateString('pl-PL')}</p>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {finishedContests.length > 0 && (
              <>
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2 mt-10">
                  <Crown className="w-5 h-5 text-yellow-600" /> Zakończone konkursy i zwycięzcy
                </h2>
                <div className="space-y-4">
                  {finishedContests.map(c => {
                    const winners = allWinners.filter(w => w.contest_id === c.id);
                    return (
                      <Card key={c.id} className="bg-white border-purple-200">
                        <CardHeader>
                          <CardTitle className="text-slate-900 text-base flex items-center gap-2">
                            <Trophy className="w-4 h-4 text-yellow-600" /> {c.name}
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          {winners.length === 0 ? (
                            <p className="text-slate-500 text-sm">Losowanie jeszcze nie odbyło się.</p>
                          ) : (
                            <div className="space-y-2">
                              {winners.map(w => (
                                <div key={w.id} className="flex items-center gap-3 bg-yellow-500/5 border border-yellow-500/20 rounded-lg p-3">
                                  <Crown className="w-5 h-5 text-yellow-600 flex-shrink-0" />
                                  <div>
                                    <p className="text-slate-900 font-semibold">{w.prize_text}</p>
                                    <p className="text-slate-500 text-xs">Wylosowano: {new Date(w.drawn_at).toLocaleDateString('pl-PL')}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function StatBox({ icon: Icon, label, value, accent }) {
  return (
    <div className="bg-slate-100/60 rounded-lg p-3 border border-slate-200">
      <div className="flex items-center gap-1.5 text-slate-500 text-xs mb-1">
        <Icon className="w-3.5 h-3.5" /> {label}
      </div>
      <p className={`font-bold ${accent} text-sm truncate`}>{value}</p>
    </div>
  );
}
