import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { createPageUrl } from '@/utils';
import {
  Coins, Eye, TrendingUp, Users, Gift, Target,
  ArrowRight, Clock, Star, Crown, Loader2, BarChart3, Globe,
} from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ProgressCharts from '@/components/dashboard/ProgressCharts.jsx';
import GeographicReachMap from '@/components/dashboard/GeographicReachMap.jsx';
import DailyBonusWidget from '@/components/dashboard/DailyBonusWidget.jsx';
import PartnerTransactionsPanel from '@/components/partners/PartnerTransactionsPanel.jsx';
import TournamentLeaderboard from '@/components/tournaments/TournamentLeaderboard.jsx';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import NetPunktWord from '@/components/NetPunktWord.jsx';
import { netpunktWord } from '@/lib/netpunktLabels';
import { useCashbackHeroBanner } from '@/hooks/useCashbackHeroBanner';
import { pointsHistoryEntryTitle, pointsHistoryAmount, pointsHistoryType } from '@/lib/pointsHistoryUi';
import { greetingNameFromUser } from '@/lib/polishVocative';

export default function Dashboard() {
  const queryClient = useQueryClient();
  const cashbackHero = useCashbackHeroBanner();

  const { data: user, isLoading } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me()
  });

  const { data: settings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list()
  });

  const { data: pointsHistory = [] } = useQuery({
    queryKey: ['pointsHistory', user?.id],
    queryFn: () => base44.entities.PointsHistory.filter({ user_id: user?.id }, '-created_date', 100),
    enabled: !!user?.id
  });

  const { data: adViews = [] } = useQuery({
    queryKey: ['adViews', user?.id],
    queryFn: () => base44.entities.AdView.filter({ user_id: user?.id }, '-created_date', 100),
    enabled: !!user?.id
  });

  const { data: levels = [] } = useQuery({
    queryKey: ['membershipLevels'],
    queryFn: () => base44.entities.MembershipLevel.list('level')
  });

  const { data: missions = [] } = useQuery({
    queryKey: ['activeMissions'],
    queryFn: () => base44.entities.Mission.filter({ status: 'active' }, null, 5)
  });

  // Generuj kod polecający
  useEffect(() => {
    const generateReferralCode = async () => {
      if (user && !user.referral_code) {
        const code = `${user.full_name?.split(' ')[0]?.toUpperCase() || 'USER'}${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
        await base44.auth.updateMe({ referral_code: code });
        queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      }
    };
    generateReferralCode();
  }, [user]);

  const getSetting = (key, defaultValue) => {
    const setting = settings.find(s => s.setting_key === key);
    return setting ? setting.setting_value : defaultValue;
  };

  const pointRate = parseFloat(getSetting('point_rate', '0.10'));

  const currentLevel = levels.find(l => l.level === user?.membership_level) || { name: 'Bronze', level: 1 };
  const nextLevel = levels.find(l => l.level === (user?.membership_level || 1) + 1);
  const progressToNext = nextLevel 
    ? ((user?.total_points_earned || 0) / nextLevel.min_points_earned) * 100 
    : 100;

  const typeIcons = {
    ad_view: <Eye className="w-4 h-4" />,
    referral_bonus: <Users className="w-4 h-4" />,
    withdrawal: <TrendingUp className="w-4 h-4" />,
    mission: <Target className="w-4 h-4" />,
    cashback: <Gift className="w-4 h-4" />,
    daily_bonus: <Star className="w-4 h-4" />,
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-3xl font-bold text-slate-900">
            Witaj,{' '}<span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-cyan-400">
              {greetingNameFromUser(user)}
            </span>
          </h1>
        </motion.div>

        {/* Main Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-6 mb-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-purple-600/20 to-purple-900/20 border border-purple-200 p-6"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-purple-100 rounded-full blur-3xl" />
            <div className="relative">
              <div className="flex items-center gap-2 mb-3">
                <Coins className="w-8 h-8 text-yellow-600 shrink-0" />
                <p className="text-slate-700 text-sm font-semibold leading-tight">Twoje saldo</p>
              </div>
              <p className="text-slate-900 mb-1">
                <NetPunktAmount
                  value={user?.points_balance || 0}
                  showWord={false}
                  numberClassName="text-4xl font-bold text-slate-900"
                  iconClassName="w-7 h-7 text-amber-500 shrink-0"
                />
              </p>
              <p className="text-xs text-slate-500 inline-flex items-center gap-1 flex-wrap mt-1">
                <span>1</span>
                <NetPunktIcon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>{netpunktWord(1)}</span>
                <span>= {pointRate.toFixed(2)} zł</span>
              </p>
              <p className="text-emerald-600 text-sm mt-2">
                ≈ {((user?.points_balance || 0) * pointRate).toFixed(2)} zł
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600/25 to-teal-900/20 border border-emerald-300/60 p-6"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-100 rounded-full blur-3xl" />
            <div className="relative">
              <div className="flex items-center gap-2 mb-3">
                <Clock className="w-8 h-8 text-amber-600 shrink-0" />
                <p className="text-slate-700 text-sm font-semibold leading-tight">
                  {cashbackHero.copy.wallet_pending_label || 'Oczekujący cashback'}
                </p>
              </div>
              <p className="text-slate-900 mb-2">
                <NetPunktAmount
                  value={cashbackHero.pendingPoints}
                  showWord={false}
                  numberClassName="text-3xl font-bold text-slate-900"
                  iconClassName="w-6 h-6 text-amber-500 shrink-0"
                />
              </p>
              <p className="text-slate-600 text-[11px] leading-snug">
                Średni czas potwierdzenia transakcji wynosi od kilku do ok. 45 dni.{' '}
                <span className="inline-flex items-center gap-0.5 align-middle font-medium text-emerald-800">
                  <NetPunktIcon className="w-3 h-3 text-amber-500 shrink-0" />
                  netPunkty zatwierdzane są automatycznie.
                </span>
              </p>
              <Link
                to={createPageUrl('Cashback')}
                className="inline-flex items-center gap-1 text-emerald-700 text-xs font-semibold mt-3 hover:underline"
              >
                Cashback
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-600/20 to-cyan-900/20 border border-cyan-200 p-6"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-100 rounded-full blur-3xl" />
            <div className="relative">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="w-8 h-8 text-cyan-600 shrink-0" />
                <p className="text-slate-700 text-sm font-semibold leading-tight">Łącznie zdobytych</p>
              </div>
              <p className="text-slate-900 mb-1">
                <NetPunktAmount
                  value={user?.total_points_earned || 0}
                  showWord={false}
                  numberClassName="text-4xl font-bold text-slate-900"
                  iconClassName="w-7 h-7 text-amber-500 shrink-0"
                />
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-pink-600/20 to-pink-900/20 border border-pink-500/30 p-6"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-pink-100 rounded-full blur-3xl" />
            <div className="relative">
              <div className="flex items-center gap-2 mb-3">
                <Eye className="w-8 h-8 text-pink-600 shrink-0" />
                <p className="text-slate-700 text-sm font-semibold leading-tight">Obejrzanych reklam</p>
              </div>
              <p className="text-4xl font-bold text-slate-900 mb-1">
                {user?.ads_viewed || 0}
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600/20 to-emerald-900/20 border border-emerald-500/30 p-6"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-100 rounded-full blur-3xl" />
            <div className="relative">
              <div className="flex items-center gap-2 mb-3">
                <Users className="w-8 h-8 text-emerald-600 shrink-0" />
                <p className="text-slate-700 text-sm font-semibold leading-tight">Twoi poleceni</p>
              </div>
              <p className="text-4xl font-bold text-slate-900 mb-1">
                {user?.referral_count || 0}
              </p>
            </div>
          </motion.div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Level Progress */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-2"
          >
            {/* Tournament Leaderboard */}
            <div className="mb-6">
              <TournamentLeaderboard limit={5} />
            </div>
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900 flex items-center gap-2">
                  <Crown className="w-5 h-5 text-yellow-600" />
                  Poziom członkostwa
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-600 to-cyan-500 flex items-center justify-center">
                      <span className="text-slate-900 font-bold text-lg">{currentLevel.level}</span>
                    </div>
                    <div>
                      <p className="text-slate-900 font-semibold">{currentLevel.name}</p>
                      <p className="text-slate-500 text-sm">Mnożnik: x{currentLevel.points_multiplier || 1}</p>
                    </div>
                  </div>
                  {nextLevel && (
                    <div className="text-right">
                      <p className="text-slate-500 text-sm">Następny poziom</p>
                      <p className="text-slate-900 font-semibold">{nextLevel.name}</p>
                    </div>
                  )}
                </div>
                <Progress value={Math.min(progressToNext, 100)} className="h-3 bg-slate-200" />
                <p className="text-slate-500 text-sm mt-2 inline-flex flex-wrap items-center gap-1">
                  {nextLevel ? (
                    <>
                      <NetPunktAmount value={user?.total_points_earned || 0} />
                      <span>/</span>
                      <NetPunktAmount value={nextLevel.min_points_earned} />
                    </>
                  ) : (
                    'Maksymalny poziom osiągnięty!'
                  )}
                </p>
              </CardContent>
            </Card>
          </motion.div>

          {/* Quick Actions */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-6"
          >
            <DailyBonusWidget />
            <Card className="bg-slate-200/500 border-purple-200">
              <CardHeader>
                <CardTitle className="text-slate-900">Szybkie akcje</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Link to={createPageUrl('EarnAds')} className="block">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700 cursor-pointer transition-all group">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-slate-300/60 flex items-center justify-center">
                        <NetPunktIcon className="w-5 h-5 text-slate-900" />
                      </div>
                      <div>
                        <p className="text-slate-900 font-semibold text-sm flex items-center gap-1 flex-wrap">
                          Zarabiaj <NetPunktWord count={2} iconClassName="w-4 h-4 text-slate-900 shrink-0" wordClassName="text-sm font-semibold text-slate-900" />
                        </p>
                        <p className="text-slate-900/70 text-xs flex items-center gap-1 flex-wrap">
                          Oglądaj reklamy i zbieraj <NetPunktWord count={2} iconClassName="w-3 h-3 text-slate-900/80 shrink-0" wordClassName="text-xs text-slate-900/70" />
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-900 group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
                <Link to={createPageUrl('Missions')} className="block">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-purple-200 cursor-pointer transition-all group">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-purple-100 flex items-center justify-center">
                        <Target className="w-5 h-5 text-purple-600" />
                      </div>
                      <div>
                        <p className="text-slate-900 font-semibold text-sm">Misje dzienne</p>
                        <p className="text-slate-500 text-xs">Wykonuj zadania i zdobywaj bonusy</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
                <Link to={createPageUrl('Shop')} className="block">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-purple-200 cursor-pointer transition-all group">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-pink-100 flex items-center justify-center">
                        <Gift className="w-5 h-5 text-pink-600" />
                      </div>
                      <div>
                        <p className="text-slate-900 font-semibold text-sm">Sklep z nagrodami</p>
                        <p className="text-slate-500 text-xs">Wydaj punkty na nagrody i VIP</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
                <Link to={createPageUrl('Referrals')} className="block">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-purple-200 cursor-pointer transition-all group">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-emerald-100 flex items-center justify-center">
                        <Users className="w-5 h-5 text-emerald-600" />
                      </div>
                      <div>
                        <p className="text-slate-900 font-semibold text-sm">Zaproś znajomych</p>
                        <p className="text-slate-500 text-xs">Kod: {user?.referral_code || '...'}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Points History */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="mt-8"
        >
          <Card className="bg-slate-200/500 border-purple-200">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-slate-900 flex items-center gap-1.5 flex-wrap">
                Historia <NetPunktWord count={5} iconClassName="w-5 h-5 text-amber-500 shrink-0" />
              </CardTitle>
              <Link to={createPageUrl('PointsHistory')}>
                <Button variant="ghost" size="sm" className="text-purple-600 hover:text-purple-600">
                  Zobacz wszystko
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {pointsHistory.length > 0 ? (
                <div className="space-y-3">
                  {pointsHistory.slice(0, 3).map((entry) => {
                    const amt = pointsHistoryAmount(entry);
                    const isPositive = amt > 0;
                    const type = pointsHistoryType(entry);
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-slate-100/80 border border-slate-300"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`p-2 rounded-lg shrink-0 ${isPositive ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-500'}`}>
                            {typeIcons[type] || <Coins className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0">
                            <p className="text-slate-900 font-medium truncate">{pointsHistoryEntryTitle(entry)}</p>
                            <p className="text-slate-500 text-xs flex items-center gap-1">
                              <Clock className="w-3 h-3 shrink-0" />
                              {new Date(entry.created_date).toLocaleDateString('pl-PL')}
                            </p>
                          </div>
                        </div>
                        <div className={`font-bold shrink-0 ml-2 ${isPositive ? 'text-emerald-600' : 'text-red-500'}`}>
                          <NetPunktAmount value={amt} signed className={isPositive ? 'text-emerald-600' : 'text-red-500'} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <Coins className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Brak historii netPunktów</p>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
        {/* Analytics Tabs */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="mt-8"
        >
          <Tabs defaultValue="charts" className="space-y-6">
            <TabsList className="bg-white border border-purple-200 p-1">
              <TabsTrigger value="charts" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
                <BarChart3 className="w-4 h-4 mr-2" /> Statystyki
              </TabsTrigger>
              <TabsTrigger value="map" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
                <Globe className="w-4 h-4 mr-2" /> Mapa zasięgu
              </TabsTrigger>
              <TabsTrigger value="partners" className="data-[state=active]:bg-purple-500 data-[state=active]:text-slate-900">
                <Users className="w-4 h-4 mr-2" /> Transakcje partnerskie
              </TabsTrigger>
            </TabsList>

            <TabsContent value="charts">
              <ProgressCharts pointsHistory={pointsHistory} adViews={adViews} />
            </TabsContent>

            <TabsContent value="map">
              <GeographicReachMap />
            </TabsContent>

            <TabsContent value="partners">
              <PartnerTransactionsPanel userId={user?.id} />
            </TabsContent>
          </Tabs>
        </motion.div>
      </div>
    </div>
  );
}