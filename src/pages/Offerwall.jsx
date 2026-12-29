import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ClipboardList, Coins, Loader2, CheckCircle2, Award, ChevronRight, Ticket,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import OfferwallProgramPanel from '@/components/offerwall/OfferwallProgramPanel';
import OfferwallOfferCard from '@/components/offerwall/OfferwallOfferCard';
import { getProviderMeta } from '@/lib/offerwall/providers';
import { buildCatalogOfferUrl } from '@/lib/offerwall/buildEntryUrl';
import { openExternalUrl } from '@/lib/safeUrl';
import { CATEGORY_LABELS, OFFER_CATEGORIES } from '@/lib/offerwall/constants';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import { useCashbackHeroBanner } from '@/hooks/useCashbackHeroBanner';

export default function Offerwall() {
  const [selectedNetworkId, setSelectedNetworkId] = useState(null);
  const [activeCategory, setActiveCategory] = useState('all');

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });
  const cashbackBridge = useCashbackHeroBanner();

  const { data: networks = [], isLoading: networksLoading } = useQuery({
    queryKey: ['offerwallNetworks'],
    queryFn: async () => {
      const { data, error } = await supabase.from('offerwall_networks_public').select('*').order('name');
      if (error) throw error;
      return data ?? [];
    },
  });

  const selectedNetwork = useMemo(
    () => networks.find((n) => n.id === selectedNetworkId) || null,
    [networks, selectedNetworkId],
  );

  const { data: offers = [], isLoading: offersLoading } = useQuery({
    queryKey: ['offerwallOffers', activeCategory, selectedNetworkId],
    queryFn: async () => {
      let query = supabase
        .from('offerwall_offers')
        .select('*, offerwall_networks!inner(name, slug, provider)')
        .eq('is_active', true);
      if (selectedNetworkId) {
        query = query.eq('network_id', selectedNetworkId);
      }
      if (activeCategory !== 'all') {
        query = query.eq('category', activeCategory);
      }
      const { data, error } = await query.order('points_reward', { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user?.id,
  });

  const { data: myCompletions = [] } = useQuery({
    queryKey: ['myOfferwallCompletions', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('offerwall_completions')
        .select('id, title, network_slug, points_reward, completed_at, status')
        .eq('user_id', user.id)
        .order('completed_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user?.id,
  });

  const handleOpenOffer = (offer) => {
    const net = networks.find((n) => n.id === offer.network_id) || selectedNetwork;
    if (!offer.offer_url) {
      toast.error('Ta oferta nie ma linku.');
      return;
    }
    const url = buildCatalogOfferUrl(offer.offer_url, user, net);
    if (!url) {
      toast.error('Nieprawidłowy adres oferty.');
      return;
    }
    openExternalUrl(url);
    toast.info('Oferta otwarta. netPunktów po potwierdzeniu postbacku.');
  };

  const totalEarned = myCompletions.reduce((sum, c) => sum + Number(c.points_reward || 0), 0);
  const todayCompletions = myCompletions.filter((c) => {
    const today = new Date();
    return new Date(c.completed_at).toDateString() === today.toDateString();
  }).length;

  const isLoading = networksLoading || offersLoading;

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
                <ClipboardList className="w-8 h-8 text-emerald-600" /> Offerwall
              </h1>
              <p className="text-slate-500 mt-1">
                Wybierz program partnerski — CPX, OfferToro, Ayet i inne — lub pojedyncze oferty z katalogu.
              </p>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-emerald-100 border border-emerald-500/30 rounded-full">
              <NetPunktAmount
                value={user?.points_balance || 0}
                showWord={false}
                numberClassName="font-bold text-slate-900"
                iconClassName="w-4 h-4 text-amber-500 shrink-0"
              />
            </div>
          </div>
        </motion.div>

        <div className="grid grid-cols-3 gap-3 mb-8">
          <StatCard icon={Award} label="Ukończone" value={myCompletions.length} color="text-emerald-600" />
          <StatCard icon={Coins} label="Zarobione" value={(
            <NetPunktAmount
              value={totalEarned}
              showWord={false}
              numberClassName="font-bold text-lg sm:text-xl text-yellow-600"
              iconClassName="w-4 h-4 text-amber-500 shrink-0"
            />
          )} color="text-yellow-600" />
          <StatCard icon={CheckCircle2} label="Dzisiaj" value={todayCompletions} color="text-cyan-600" />
        </div>

        <Link
          to="/Cashback"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-8 p-4 rounded-xl border border-emerald-200 bg-emerald-50/90 hover:border-emerald-400 transition-colors"
          data-testid="offerwall-cashback-bridge"
        >
          <div className="flex items-start gap-3">
            <Ticket className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-slate-900 font-semibold text-sm">Cashback ze sklepów</p>
              <p className="text-slate-600 text-xs mt-0.5">
                Zwrot netPunktów za zakupy online (afiliacja sklepowa), obok ankiet i ofert offerwall.
                {cashbackBridge.storeCount > 0 && ` Sklepów w katalogu: ${cashbackBridge.storeCount}.`}
              </p>
            </div>
          </div>
          {user && cashbackBridge.pendingPoints > 0 ? (
            <div className="flex items-center gap-2 sm:flex-shrink-0">
              <span className="text-slate-600 text-xs">Oczekuje:</span>
              <NetPunktAmount
                value={cashbackBridge.pendingPoints}
                showWord={false}
                numberClassName="text-base font-bold text-amber-700"
                iconClassName="w-4 h-4 text-amber-600"
              />
            </div>
          ) : (
            <span className="text-emerald-700 text-sm font-semibold sm:flex-shrink-0">Zobacz sklepy →</span>
          )}
        </Link>

        {!selectedNetwork ? (
          <>
            <h2 className="text-lg font-bold text-slate-900 mb-3">Programy partnerskie</h2>
            {networksLoading ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <div className="flex justify-center py-16">
                  <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
                </div>
              </motion.div>
            ) : networks.length === 0 ? (
              <Card className="bg-white border-slate-200">
                <CardContent className="py-12 text-center text-slate-500">
                  Brak aktywnych programów. Administrator może dodać sieć w panelu administracyjnym.
                </CardContent>
              </Card>
            ) : (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {networks.map((n) => {
                    const meta = getProviderMeta(n.provider);
                    return (
                      <li key={n.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedNetworkId(n.id)}
                          className="w-full text-left rounded-xl border border-emerald-500/20 bg-white p-4 hover:border-emerald-500/50 hover:shadow-md transition-all"
                        >
                          <div className="flex justify-between items-start gap-2 mb-2">
                            <div>
                              <p className="font-bold text-slate-900">{n.name}</p>
                              <p className="text-xs text-emerald-700 mt-0.5">{meta?.label}</p>
                            </div>
                            <Badge variant="outline" className="text-[10px] border-slate-200">
                              {n.display_mode === 'iframe'
                                ? 'iframe'
                                : n.display_mode === 'catalog_only'
                                  ? 'katalog'
                                  : 'nowa karta'}
                            </Badge>
                          </div>
                          {n.description && (
                            <p className="text-slate-500 text-xs line-clamp-2 mb-3">{n.description}</p>
                          )}
                          <span className="inline-flex items-center text-sm font-medium text-emerald-600">
                            Wejdź <ChevronRight className="w-4 h-4" />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </motion.div>
            )}
          </>
        ) : (
          <OfferwallProgramPanel
            network={selectedNetwork}
            user={user}
            onBack={() => setSelectedNetworkId(null)}
          >
            <Tabs defaultValue="offers" className="w-full mt-6">
              <TabsList className="bg-slate-100/80 border border-emerald-500/20 mb-4 w-full">
                <TabsTrigger value="offers" className="flex-1 data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
                  Oferty w katalogu ({offers.length})
                </TabsTrigger>
                <TabsTrigger value="history" className="flex-1 data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
                  Historia ({myCompletions.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="offers">
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                  <motion.div className="flex gap-2 mb-5 flex-wrap">
                    {OFFER_CATEGORIES.map((cat) => (
                      <Button
                        key={cat}
                        type="button"
                        variant={activeCategory === cat ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setActiveCategory(cat)}
                        className={
                          activeCategory === cat
                            ? 'bg-emerald-600 text-white'
                            : 'border-slate-200 text-slate-600'
                        }
                      >
                        {CATEGORY_LABELS[cat]}
                      </Button>
                    ))}
                  </motion.div>

                  {isLoading ? (
                    <div className="flex justify-center py-12">
                      <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
                    </div>
                  ) : offers.length === 0 ? (
                    <Card className="bg-white border-slate-200">
                      <CardContent className="py-10 text-center text-slate-500 text-sm">
                        Brak ofert w katalogu dla tego programu. Skorzystaj ze ściany partnera powyżej lub dodaj oferty w adminie.
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {offers.map((offer, i) => (
                        <motion.div
                          key={offer.id}
                          initial={{ opacity: 0, y: 16 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.02 }}
                        >
                          <OfferwallOfferCard
                            offer={offer}
                            categoryLabels={CATEGORY_LABELS}
                            onStart={handleOpenOffer}
                          />
                        </motion.div>
                      ))}
                    </div>
                  )}
                </motion.div>
              </TabsContent>

              <TabsContent value="history">
                <CompletionHistory items={myCompletions} />
              </TabsContent>
            </Tabs>
          </OfferwallProgramPanel>
        )}

        {!selectedNetwork && (
          <Tabs defaultValue="history" className="mt-10 w-full">
            <TabsList className="bg-slate-100/80 border border-slate-200 mb-4">
              <TabsTrigger value="history">Ostatnie ukończenia</TabsTrigger>
            </TabsList>
            <TabsContent value="history">
              <CompletionHistory items={myCompletions} />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}

function CompletionHistory({ items }) {
  if (!items.length) {
    return (
      <Card className="bg-white border-slate-200">
        <CardContent className="py-10 text-center text-slate-500">Brak ukończonych ofert.</CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-2">
      {items.map((c) => (
        <Card key={c.id} className="bg-white border-slate-200">
          <CardContent className="p-3 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-slate-900 font-medium text-sm truncate">
                {c.title || c.network_slug || 'Oferta'}
              </p>
              <p className="text-slate-500 text-xs">
                {new Date(c.completed_at).toLocaleDateString('pl-PL', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {c.network_slug ? ` · ${c.network_slug}` : ''}
              </p>
            </div>
            <span className="text-yellow-600 font-bold text-sm">+{formatPoints(c.points_reward)}</span>
          </CardContent>
        </Card>
      ))}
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
        <div className={`font-bold ${color} text-lg sm:text-xl`}>{value}</div>
      </CardContent>
    </Card>
  );
}