import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ClipboardList, ExternalLink, Clock, Coins, Loader2, CheckCircle2,
  TrendingUp, Gift, Target, Smartphone, Globe, Star, Award,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const CATEGORY_ICONS = {
  survey: ClipboardList,
  app: Smartphone,
  game: Target,
  signup: Globe,
  purchase: Coins,
  video: Star,
  other: Gift,
};

const DIFFICULTY_STYLES = {
  easy: 'bg-emerald-100 text-emerald-600 border-emerald-500/30',
  medium: 'bg-amber-100 text-amber-600 border-amber-500/30',
  hard: 'bg-red-100 text-red-500 border-red-500/30',
};

const DIFFICULTY_LABELS = { easy: 'Łatwe', medium: 'Średnie', hard: 'Trudne' };

function formatPoints(pts) {
  return Number(pts || 0).toLocaleString('pl-PL');
}

export default function Offerwall() {
  const queryClient = useQueryClient();
  const [activeCategory, setActiveCategory] = useState('all');

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: async () => {
      const { data: { user: au } } = await supabase.auth.getUser();
      if (!au) return null;
      const { data: p } = await supabase.from('user_profiles').select('*').eq('id', au.id).maybeSingle();
      return { id: au.id, email: au.email, ...(p || {}) };
    },
  });

  const { data: networks = [], isLoading: networksLoading } = useQuery({
    queryKey: ['offerwallNetworks'],
    queryFn: async () => {
      const { data, error } = await supabase.from('offerwall_networks_public').select('*');
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: offers = [], isLoading: offersLoading } = useQuery({
    queryKey: ['offerwallOffers', activeCategory],
    queryFn: async () => {
      let query = supabase.from('offerwall_offers').select('*, offerwall_networks!inner(name, slug)').eq('is_active', true);
      if (activeCategory !== 'all') {
        query = query.eq('category', activeCategory);
      }
      const { data, error } = await query.order('points_reward', { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: myCompletions = [] } = useQuery({
    queryKey: ['myOfferwallCompletions', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('offerwall_completions')
        .select('*')
        .eq('user_id', user.id)
        .order('completed_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user?.id,
  });

  const { data: allCompletions = [] } = useQuery({
    queryKey: ['offerwallAllCompletions', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('offerwall_completions')
        .select('points_reward, completed_at')
        .eq('user_id', user.id)
        .order('completed_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user?.id,
  });

  const handleOpenOffer = async (offer) => {
    if (!offer.offer_url) {
      toast.error('Ta oferta nie ma linku bezpośredniego.');
      return;
    }
    // Append user id as subid for postback tracking
    const url = new URL(offer.offer_url);
    if (user?.id) {
      url.searchParams.set('subid', user.id);
      url.searchParams.set('aff_sub', user.id);
    }
    window.open(url.toString(), '_blank', 'noopener,noreferrer');
    toast.info('Oferta otwarta w nowej karcie. Punkty zostaną naliczone po ukończeniu!');
  };

  const handleOpenWidget = (network) => {
    if (!network.widget_url) {
      toast.error('Ta sieć nie ma skonfigurowanego widgetu.');
      return;
    }
    let widgetUrl = network.widget_url;
    if (user?.id) {
      const sep = widgetUrl.includes('?') ? '&' : '?';
      widgetUrl += `${sep}subid=${user.id}&aff_sub=${user.id}`;
    }
    window.open(widgetUrl, '_blank', 'noopener,noreferrer');
  };

  const categories = ['all', 'survey', 'app', 'game', 'signup', 'purchase', 'video', 'other'];
  const categoryLabels = {
    all: 'Wszystkie', survey: 'Ankiety', app: 'Aplikacje', game: 'Gry',
    signup: 'Rejestracje', purchase: 'Zakupy', video: 'Wideo', other: 'Inne',
  };

  const totalEarned = myCompletions.reduce((sum, c) => sum + Number(c.points_reward || 0), 0);
  const totalCompletions = myCompletions.length;
  const todayCompletions = myCompletions.filter(c => {
    const today = new Date();
    const completed = new Date(c.completed_at);
    return completed.toDateString() === today.toDateString();
  }).length;

  const isLoading = networksLoading || offersLoading;
  const hasNetworks = networks.length > 0;
  const hasOffers = offers.length > 0;

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Exo+2:wght@700;900&display=swap'); .offerwall-title { font-family: 'Exo 2', sans-serif; }`}</style>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3 offerwall-title">
                <ClipboardList className="w-8 h-8 text-emerald-600" /> Offerwall
              </h1>
              <p className="text-slate-500 mt-1">
                Ukończaj ankiety, pobieraj aplikacje i zdobywaj punkty!
              </p>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-emerald-100 border border-emerald-500/30 rounded-full">
              <Coins className="w-4 h-4 text-yellow-600" />
              <span className="font-bold text-slate-900">{formatPoints(user?.points_balance || 0)}</span>
              <span className="text-slate-500 text-sm">pkt</span>
            </div>
          </div>
        </motion.div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3 mb-8">
          <StatCard icon={Award} label="Ukończone oferty" value={totalCompletions} color="text-emerald-600" />
          <StatCard icon={Coins} label="Punkty zarobione" value={formatPoints(totalEarned)} color="text-yellow-600" />
          <StatCard icon={CheckCircle2} label="Dzisiaj" value={todayCompletions} color="text-cyan-600" />
        </div>

        {/* Network widgets */}
        {hasNetworks && (
          <div className="mb-8">
            <h2 className="text-lg font-bold text-slate-900 mb-3 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-600" /> Sieci partnerskie
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {networks.map(n => (
                <Card key={n.id} className="bg-white border-emerald-500/20 hover:border-emerald-500/40 transition-colors">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <h3 className="text-slate-900 font-bold text-sm">{n.name}</h3>
                        {n.description && <p className="text-slate-500 text-xs mt-1">{n.description}</p>}
                      </div>
                      <Badge className="bg-emerald-100 text-emerald-600">Aktywna</Badge>
                    </div>
                    <Button
                      onClick={() => handleOpenWidget(n)}
                      className="w-full mt-3 bg-gradient-to-r from-emerald-600 to-cyan-600 text-white"
                      size="sm"
                    >
                      <ExternalLink className="w-3.5 h-3.5 mr-1" /> Otwórz oferty
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Offers list */}
        <Tabs defaultValue="offers" className="w-full">
          <TabsList className="bg-slate-100/80 border border-emerald-500/20 mb-6 w-full">
            <TabsTrigger value="offers" className="flex-1 data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-500">
              Dostępne oferty ({offers.length})
            </TabsTrigger>
            <TabsTrigger value="history" className="flex-1 data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-500">
              Moje ukończenia ({myCompletions.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="offers">
            {/* Category filter */}
            <div className="flex gap-2 mb-5 flex-wrap">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    activeCategory === cat
                      ? 'bg-emerald-600 text-slate-900'
                      : 'bg-slate-100/80 text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  {categoryLabels[cat]}
                </button>
              ))}
            </div>

            {isLoading ? (
              <div className="flex justify-center py-16">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
              </div>
            ) : !hasOffers ? (
              <Card className="bg-white border-slate-300">
                <CardContent className="py-12 text-center">
                  <ClipboardList className="w-14 h-14 mx-auto text-slate-600 mb-3" />
                  <p className="text-slate-500 mb-1">Brak dostępnych ofert w tej kategorii.</p>
                  <p className="text-slate-500 text-sm">Sprawdź inne kategorie lub wróć później!</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {offers.map((offer, i) => {
                  const Icon = CATEGORY_ICONS[offer.category] || Gift;
                  const diffStyle = DIFFICULTY_STYLES[offer.difficulty] || DIFFICULTY_STYLES.easy;
                  return (
                    <motion.div key={offer.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                      <Card className="bg-white border-slate-200 hover:border-emerald-500/40 transition-all h-full flex flex-col">
                        <CardContent className="p-4 flex-1 flex flex-col">
                          <div className="flex items-start gap-3 mb-3">
                            {offer.icon_url ? (
                              <img src={offer.icon_url} alt="" className="w-12 h-12 rounded-lg object-cover flex-shrink-0" />
                            ) : (
                              <div className="w-12 h-12 rounded-lg bg-emerald-100 border border-emerald-500/20 flex items-center justify-center flex-shrink-0">
                                <Icon className="w-6 h-6 text-emerald-600" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <h3 className="text-slate-900 font-bold text-sm leading-tight">{offer.title}</h3>
                              {offer.offerwall_networks?.name && (
                                <p className="text-slate-500 text-xs mt-0.5">{offer.offerwall_networks.name}</p>
                              )}
                            </div>
                          </div>

                          {offer.description && (
                            <p className="text-slate-500 text-xs mb-3 line-clamp-2 flex-1">{offer.description}</p>
                          )}

                          <div className="flex items-center gap-2 flex-wrap mb-3">
                            {offer.category && (
                              <Badge className="bg-slate-100 text-slate-600 text-xs">{categoryLabels[offer.category] || offer.category}</Badge>
                            )}
                            <Badge className={`${diffStyle} text-xs border`}>{DIFFICULTY_LABELS[offer.difficulty] || 'Łatwe'}</Badge>
                            {offer.estimated_minutes && (
                              <Badge className="bg-slate-100 text-slate-500 text-xs">
                                <Clock className="w-2.5 h-2.5 mr-0.5" /> {offer.estimated_minutes} min
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 mt-auto">
                            <div className="flex items-center gap-1.5">
                              <Coins className="w-4 h-4 text-yellow-600" />
                              <span className="text-yellow-600 font-bold text-lg">{formatPoints(offer.points_reward)}</span>
                              <span className="text-slate-500 text-xs">pkt</span>
                            </div>
                            <Button
                              onClick={() => handleOpenOffer(offer)}
                              size="sm"
                              className="bg-gradient-to-r from-emerald-600 to-cyan-600 text-white"
                            >
                              <ExternalLink className="w-3 h-3 mr-1" /> Start
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="history">
            {myCompletions.length === 0 ? (
              <Card className="bg-white border-slate-300">
                <CardContent className="py-12 text-center">
                  <CheckCircle2 className="w-14 h-14 mx-auto text-slate-600 mb-3" />
                  <p className="text-slate-500">Nie ukończyłeś jeszcze żadnej oferty.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {myCompletions.map((c, i) => (
                  <motion.div key={c.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }}>
                    <Card className="bg-white border-slate-200">
                      <CardContent className="p-3 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-emerald-100 border border-emerald-500/20 flex items-center justify-center flex-shrink-0">
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-slate-900 font-medium text-sm truncate">{c.title || c.network_slug || 'Oferta offerwall'}</p>
                          <p className="text-slate-500 text-xs">
                            {new Date(c.completed_at).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            {c.network_slug && ` · ${c.network_slug}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <Coins className="w-4 h-4 text-yellow-600" />
                          <span className="text-yellow-600 font-bold">+{formatPoints(c.points_reward)}</span>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <Card className="bg-white border-slate-200">
      <CardContent className="p-3 sm:p-4">
        <div className="flex items-center gap-2 mb-1">
          <Icon className={`w-4 h-4 ${color}`} />
          <span className="text-slate-500 text-xs">{label}</span>
        </div>
        <p className={`font-bold ${color} text-lg sm:text-xl`}>{value}</p>
      </CardContent>
    </Card>
  );
}
