import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Loader2, Clock, CheckCircle, ExternalLink, AlertTriangle } from 'lucide-react';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { openExternalUrl, sanitizeMediaUrl } from '@/lib/safeUrl';

export default function AdViewer() {
  const [timeLeft, setTimeLeft] = useState(null);
  const [completed, setCompleted] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [started, setStarted] = useState(false);
  const [adViewId, setAdViewId] = useState(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  const urlParams = new URLSearchParams(window.location.search);
  const adId = urlParams.get('id');

  const { data: ad, isLoading: adLoading } = useQuery({
    queryKey: ['ad', adId],
    queryFn: async () => {
      const ads = await base44.entities.Advertisement.filter({ id: adId });
      return ads[0] || null;
    },
    enabled: !!adId,
  });

  const safeAdImage = ad?.image_url ? sanitizeMediaUrl(ad.image_url) : null;

  const { data: user, isLoading: userLoading } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me()
  });

  const { data: existingView, isLoading: viewLoading } = useQuery({
    queryKey: ['existingView', adId, user?.id],
    queryFn: async () => {
      const views = await base44.entities.AdView.filter({ 
        ad_id: adId, 
        user_id: user?.id,
        completed: true 
      });
      return views[0] || null;
    },
    enabled: !!adId && !!user?.id
  });

  const { data: settings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list()
  });

  const getSetting = (key, defaultValue) => {
    const setting = settings.find(s => s.setting_key === key);
    return setting ? setting.setting_value : defaultValue;
  };

  const eventMultiplier = parseFloat(getSetting('event_multiplier', '1'));
  const referralBonusPercent = parseFloat(getSetting('referral_bonus_percent', '10'));

  useEffect(() => {
    if (!started || timeLeft === null || timeLeft <= 0 || completed) return;

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          setCompleted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [started, timeLeft, completed]);

  const startViewing = async () => {
    if (!ad || starting || started) return;
    setStarting(true);
    setError('');
    try {
      const { data: viewId, error: startError } = await supabase.rpc('start_ad_view', {
        p_ad_id: String(ad.id),
      });
      if (startError) throw startError;
      setAdViewId(viewId);
      setTimeLeft(ad.view_duration || 30);
      setStarted(true);
      openExternalUrl(ad.url);
    } catch (err) {
      setError(err.message || 'Nie udało się rozpocząć oglądania');
    } finally {
      setStarting(false);
    }
  };

  const claimReward = async () => {
    if (!ad || !user || claiming) return;
    setClaiming(true);

    try {
      if (!adViewId) {
        throw new Error('Brak aktywnej sesji oglądania. Rozpocznij oglądanie ponownie.');
      }

      const { data: session } = await supabase.auth.getSession();
      const { callEdgeFunction } = await import('@/lib/functionsHttp');
      await callEdgeFunction('/functions/v1/proxy-award-points', {
        method: 'POST',
        token: session?.session?.access_token,
        body: { ad_view_id: adViewId },
      });

      if (user.referred_by) {
        try {
          await base44.auth.awardReferralBonus(adViewId);
        } catch {
          // Bonus polecającego nie jest krytyczny dla odbioru nagrody.
        }
      }

      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      setClaiming(false);
      setClaimed(true);
    } catch (err) {
      setClaiming(false);
      setError(err.message || 'Wystąpił błąd podczas odbierania nagrody');
    }
  };

  const isLoading = userLoading || adLoading || viewLoading;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-purple-500 mx-auto mb-4" />
          <p className="text-slate-500">Ładowanie reklamy...</p>
        </div>
      </div>
    );
  }

  if (!ad) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center text-slate-900 p-8">
          <AlertTriangle className="w-16 h-16 mx-auto text-amber-500 mb-4" />
          <h1 className="text-2xl font-bold mb-2">Nie znaleziono reklamy</h1>
          <p className="text-slate-500">Ta reklama nie istnieje lub została usunięta.</p>
        </div>
      </div>
    );
  }

  if (existingView) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center text-slate-900 p-8">
          <CheckCircle className="w-16 h-16 mx-auto text-emerald-500 mb-4" />
          <h1 className="text-2xl font-bold mb-2">Już obejrzane</h1>
          <p className="text-slate-500 mb-6">Już zarobiłeś punkty za tę reklamę.</p>
          <Button 
            onClick={() => window.close()} 
            className="bg-purple-600 hover:bg-purple-700"
          >
            Zamknij kartę
          </Button>
        </div>
      </div>
    );
  }

  if (claimed) {
    const basePoints = ad.points_reward || 0;
    const multiplier = eventMultiplier * (user?.active_boost_multiplier || 1);
    const finalPoints = Math.floor(basePoints * multiplier);

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <motion.div 
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-center text-slate-900 p-8"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring" }}
            className="w-24 h-24 mx-auto bg-gradient-to-br from-purple-500/20 to-cyan-500/20 rounded-full flex items-center justify-center mb-6 border border-purple-200"
          >
            <NetPunktIcon className="w-12 h-12 text-amber-500" />
          </motion.div>
          <h1 className="text-3xl font-bold mb-2">Gratulacje!</h1>
          <p className="text-4xl text-yellow-600 font-bold mb-2">
            <NetPunktAmount
              value={finalPoints}
              signed
              showWord={false}
              numberClassName="text-4xl font-bold text-yellow-600"
              iconClassName="w-8 h-8 text-amber-500 shrink-0"
            />
          </p>
          <p className="text-slate-500 mb-6">netPunktów zostały dodane do Twojego salda.</p>
          <Button 
            onClick={() => window.close()} 
            className="bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700"
          >
            Zamknij kartę
          </Button>
        </motion.div>
      </div>
    );
  }

  const basePoints = ad.points_reward || 0;
  const multiplier = eventMultiplier * (user?.active_boost_multiplier || 1);
  const finalPoints = Math.floor(basePoints * multiplier);
  const progress = ad && timeLeft !== null ? ((ad.view_duration - timeLeft) / ad.view_duration) * 100 : 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full max-w-lg bg-white/80 backdrop-blur-xl rounded-3xl border border-purple-200 overflow-hidden"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-500/20 to-cyan-500/20 p-6 border-b border-purple-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-500 text-sm">Nagroda za obejrzenie</p>
              <NetPunktAmount
                value={finalPoints}
                showWord={false}
                numberClassName="text-3xl font-bold text-slate-900"
                iconClassName="w-8 h-8 text-amber-500 shrink-0"
              />
              {multiplier > 1 && (
                <p className="text-yellow-600 text-sm">🔥 Mnożnik x{multiplier}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-slate-500 text-sm">Czas oglądania</p>
              <p className="text-xl font-semibold text-slate-900">{ad.view_duration || 30}s</p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          {safeAdImage && (
            <img
              src={safeAdImage}
              alt={ad.title}
              className="w-full h-48 object-cover rounded-xl mb-4"
            />
          )}
          <h2 className="text-xl font-bold text-slate-900 mb-2">{ad.title}</h2>
          <p className="text-slate-500 mb-6">{ad.description}</p>

          {!started ? (
            <>
              {error && (
                <div className="bg-red-100 border border-red-500/30 rounded-xl p-3 text-red-500 text-sm text-center mb-3">
                  {error}
                </div>
              )}
              <Button
                onClick={startViewing}
                disabled={starting}
                className="w-full h-14 text-lg bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700"
              >
                {starting ? (
                  <Loader2 className="w-5 h-5 animate-spin mr-2" />
                ) : (
                  <ExternalLink className="w-5 h-5 mr-2" />
                )}
                Rozpocznij oglądanie
              </Button>
            </>
          ) : !completed ? (
            <div className="space-y-4">
              <div className="bg-slate-100/80 rounded-2xl p-6 text-center border border-purple-200">
                <Clock className="w-12 h-12 text-purple-600 mx-auto mb-3" />
                <p className="text-slate-500 mb-2">Pozostały czas</p>
                <p className="text-5xl font-mono font-bold text-slate-900 mb-4">{timeLeft}s</p>
                <Progress value={progress} className="h-3 bg-slate-200" />
                <p className="text-sm text-slate-500 mt-3">
                  Przeglądaj stronę reklamową w nowej karcie...
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {error && (
                <div className="bg-red-100 border border-red-500/30 rounded-xl p-3 text-red-500 text-sm text-center">
                  {error}
                </div>
              )}
              <Button
                onClick={claimReward}
                disabled={claiming}
                className="w-full h-14 text-lg bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-700 hover:to-cyan-700"
              >
                {claiming ? (
                  <Loader2 className="w-5 h-5 animate-spin mr-2" />
                ) : (
                  <CheckCircle className="w-5 h-5 mr-2" />
                )}
                Odbierz{' '}
                <NetPunktAmount
                  value={finalPoints}
                  showWord={false}
                  numberClassName="font-semibold"
                  iconClassName="w-4 h-4 text-amber-500 shrink-0 inline"
                />
              </Button>
            </div>
          )}
        </div>
      </motion.div>

      {started && !completed && (
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-slate-500 text-sm mt-6 text-center max-w-md"
        >
          💡 Strona reklamowa została otwarta w nowej karcie. Poczekaj aż licznik się skończy, 
          następnie wróć tutaj aby odebrać punkty.
        </motion.p>
      )}
    </div>
  );
}