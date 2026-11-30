import React, { useState, useEffect, useRef, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { Ticket, Play, Clock, Coins, Trophy, RefreshCw, Eye, Loader2, Lock, CheckCircle2, ChevronLeft, History } from 'lucide-react';

const PRIZES = [
  { label: '5 pkt',        points: 5,   prob: 0.35, color: 'from-slate-500 to-slate-600',   glow: '#64748b' },
  { label: '10 pkt',       points: 10,  prob: 0.28, color: 'from-blue-500 to-blue-700',      glow: '#3b82f6' },
  { label: '25 pkt',       points: 25,  prob: 0.18, color: 'from-violet-500 to-purple-700',  glow: '#8b5cf6' },
  { label: '50 pkt',       points: 50,  prob: 0.10, color: 'from-amber-400 to-orange-600',   glow: '#f59e0b' },
  { label: '100 pkt',      points: 100, prob: 0.07, color: 'from-emerald-400 to-green-700',  glow: '#10b981' },
  { label: '500 pkt 💎',   points: 500, prob: 0.02, color: 'from-pink-500 to-rose-700',      glow: '#ec4899' },
];

function pickPrize() {
  const r = Math.random();
  let acc = 0;
  for (const p of PRIZES) { acc += p.prob; if (r < acc) return p; }
  return PRIZES[0];
}

function generateTicket() {
  const win = pickPrize();
  const others = PRIZES.filter(p => p !== win);
  // Build 6 fillers with no triple: pick 6 items where no label appears 3+ times
  const fillers = [];
  while (fillers.length < 6) {
    const candidate = others[Math.floor(Math.random() * others.length)];
    const countIfAdded = fillers.filter(p => p.label === candidate.label).length + 1;
    if (countIfAdded < 3) fillers.push(candidate);
  }
  const cells = [win, win, win, ...fillers];
  return cells.sort(() => Math.random() - 0.5);
}

function todayStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

// ─── Inline Ad Player ────────────────────────────────────────────────────────
function AdPlayer({ ad, onComplete }) {
  const [timeLeft, setTimeLeft] = useState(ad?.view_duration || 15);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const total = (ad?.view_duration || 15) * 1000;
    const start = Date.now();
    const id = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min((elapsed / total) * 100, 100);
      setProgress(pct);
      setTimeLeft(Math.max(0, Math.ceil((total - elapsed) / 1000)));
      if (pct >= 100) { clearInterval(id); setDone(true); }
    }, 200);
    return () => clearInterval(id);
  }, [ad]);

  return (
    <div className="space-y-5">
      {/* Ad content */}
      <div className="relative rounded-2xl overflow-hidden border border-yellow-500/20 bg-gradient-to-br from-purple-100 to-cyan-100">
        {ad?.image_url ? (
          <img src={ad.image_url} alt={ad.title} className="w-full h-44 object-cover opacity-90" />
        ) : (
          <div className="h-44 flex items-center justify-center bg-gradient-to-br from-slate-200 to-slate-300">
            <div className="text-center">
              <Eye className="w-10 h-10 text-slate-500 mx-auto mb-2" />
              <p className="text-slate-500 text-sm">Reklama sponsora</p>
            </div>
          </div>
        )}
        <div className="absolute top-2 right-2">
          <span className="text-[10px] bg-black/70 text-slate-500 px-2 py-0.5 rounded-full">Reklama</span>
        </div>
      </div>

      {ad?.title && (
        <div>
          <p className="text-slate-900 font-semibold text-sm">{ad.title}</p>
          {ad?.description && <p className="text-slate-500 text-xs mt-0.5 line-clamp-2">{ad.description}</p>}
          {ad?.url && (
            <a href={ad.url} target="_blank" rel="noopener noreferrer"
              className="text-xs text-amber-600 hover:text-amber-300 mt-1 inline-block">
              Dowiedz się więcej →
            </a>
          )}
        </div>
      )}

      {/* Timer */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Obejrzyj reklamę</span>
          <span className="font-bold text-slate-900">{timeLeft}s</span>
        </div>
        <Progress value={progress} className="h-2.5 bg-slate-200 [&>div]:bg-gradient-to-r [&>div]:from-amber-500 [&>div]:to-yellow-400" />
      </div>

      <AnimatePresence mode="wait">
        {done ? (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
            <Button onClick={onComplete}
              className="w-full h-12 bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-600 hover:to-yellow-500 text-black font-bold text-base">
              <Ticket className="w-5 h-5 mr-2" /> Odbierz zdrapkę!
            </Button>
          </motion.div>
        ) : (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="text-center text-slate-500 text-sm">
            Zostań na stronie żeby odblokować zdrapkę
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Scratch Grid ─────────────────────────────────────────────────────────────
function ScratchGrid({ cells, onComplete }) {
  const [revealed, setRevealed] = useState(new Set());
  const [winLabel, setWinLabel] = useState(null);
  const [autoRevealing, setAutoRevealing] = useState(false);
  const [winPulsing, setWinPulsing] = useState(false);
  const isDragging = useRef(false);
  const completedRef = useRef(false);

  // After reveal, check for 3-match → auto reveal rest
  const checkAndReveal = useCallback((nextRevealed) => {
    if (completedRef.current) return;

    const counts = {};
    nextRevealed.forEach(idx => {
      const lbl = cells[idx].label;
      counts[lbl] = (counts[lbl] || 0) + 1;
    });
    const triple = Object.entries(counts).find(([, c]) => c >= 3);

    if (triple) {
      completedRef.current = true;
      setWinLabel(triple[0]);
      setAutoRevealing(true);
      // Animate reveal of remaining cells one by one
      const remaining = [0,1,2,3,4,5,6,7,8].filter(i => !nextRevealed.has(i));
      let delay = 0;
      remaining.forEach(idx => {
        delay += 80;
        setTimeout(() => {
          setRevealed(prev => new Set([...prev, idx]));
        }, delay);
      });
      // After all cells revealed, start the long win pulse then complete
      setTimeout(() => {
        setAutoRevealing(false);
        setWinPulsing(true);
        setTimeout(() => {
          setWinPulsing(false);
          onComplete(cells);
        }, 3000); // pulse for 3 seconds
      }, delay + 200);
      return;
    }

    if (nextRevealed.size >= 9 && !completedRef.current) {
      completedRef.current = true;
      setTimeout(() => onComplete(cells), 0);
    }
  }, [cells, onComplete]);

  const reveal = useCallback((idx) => {
    setRevealed(prev => {
      if (prev.has(idx) || completedRef.current) return prev;
      const next = new Set(prev);
      next.add(idx);
      checkAndReveal(next);
      return next;
    });
  }, [checkAndReveal]);

  const revealAll = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    const all = new Set([0,1,2,3,4,5,6,7,8]);
    setRevealed(all);
    setTimeout(() => onComplete(cells), 300);
  };

  const handlePointerDown = (idx) => { isDragging.current = true; reveal(idx); };
  const handlePointerUp = () => { isDragging.current = false; };
  const handlePointerEnter = (idx) => { if (isDragging.current) reveal(idx); };

  const pct = Math.round((revealed.size / 9) * 100);

  return (
    <div className="space-y-4" onPointerUp={handlePointerUp}>
      {/* Progress */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Odkryte: {revealed.size}/9{autoRevealing && <span className="ml-2 text-amber-600 animate-pulse">✨ Odsłaniam...</span>}
          {winPulsing && <span className="ml-2 text-yellow-300 font-bold animate-pulse">🎉 WYGRANA!</span>}
        </span>
        {!autoRevealing && !winPulsing && !completedRef.current && (
          <button onClick={revealAll} className="text-amber-600 hover:text-amber-300 text-xs underline">Odkryj wszystkie</button>
        )}
      </div>
      <Progress value={pct} className="h-1.5 bg-slate-200 [&>div]:bg-gradient-to-r [&>div]:from-amber-500 [&>div]:to-yellow-400" />

      {/* Grid */}
      <div
        className="grid grid-cols-3 gap-2 select-none touch-none"
        style={{ userSelect: 'none' }}
      >
        {cells.map((cell, i) => {
          const isRevealed = revealed.has(i);
          const isWinner = isRevealed && winLabel && cell.label === winLabel;
          return (
            <motion.div
              key={i}
              className={`relative h-[72px] rounded-2xl overflow-hidden cursor-pointer`}
              onPointerDown={() => handlePointerDown(i)}
              onPointerEnter={() => handlePointerEnter(i)}
              style={{ touchAction: 'none' }}
              animate={isWinner && winPulsing ? { scale: [1, 1.1, 1], rotate: [0, -2, 2, 0] } : isWinner ? { scale: [1, 1.06, 1] } : {}}
              transition={
                isWinner && winPulsing
                  ? { duration: 0.5, repeat: Infinity, ease: 'easeInOut' }
                  : isWinner
                  ? { duration: 0.4, delay: 0.1, repeat: 2 }
                  : {}
              }
            >
              {/* Prize underneath */}
              <div
                className={`absolute inset-0 bg-gradient-to-br ${cell.color} flex flex-col items-center justify-center transition-all`}
                style={{
                  boxShadow: isWinner && winPulsing
                    ? `0 0 0 3px #fbbf24, 0 0 30px ${cell.glow}, 0 0 60px ${cell.glow}80`
                    : isWinner
                    ? `0 0 0 2px #fbbf24, 0 0 20px ${cell.glow}80`
                    : isRevealed ? `0 0 8px ${cell.glow}30` : 'none',
                }}
              >
                {isWinner && (
                  <div className={`absolute inset-0 rounded-2xl border-2 ${winPulsing ? 'border-yellow-300' : 'border-yellow-400'} pointer-events-none z-10`} />
                )}
                <Coins className={`w-4 h-4 mb-0.5 ${isWinner ? 'text-yellow-300' : 'text-slate-900/80'}`} />
                <span className={`font-bold text-sm leading-none ${isWinner ? 'text-yellow-200' : 'text-slate-900'}`}>{cell.label}</span>
                {isWinner && <span className="absolute top-1 right-1 text-[9px] text-yellow-300 font-black">WIN</span>}
              </div>

              {/* Foil overlay */}
              <AnimatePresence>
                {!isRevealed && (
                  <motion.div
                    key="foil"
                    initial={{ opacity: 1 }}
                    exit={{ opacity: 0, scale: 1.1 }}
                    transition={{ duration: 0.15 }}
                    className="absolute inset-0 rounded-2xl flex items-center justify-center"
                    style={{
                      background: 'linear-gradient(135deg, #c0c0c0 0%, #e8e8e8 25%, #a8a8a8 50%, #d4d4d4 75%, #b0b0b0 100%)',
                    }}
                  >
                    <span className="text-2xl opacity-60 select-none pointer-events-none">🪙</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
      <p className="text-center text-slate-500 text-xs">Kliknij lub przeciągnij aby zdrapać</p>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────
export default function ScratchCard({ user, onClose }) {
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState('loading');
  const [cells, setCells] = useState([]);
  const [prize, setPrize] = useState(null);
  const [saving, setSaving] = useState(false);
  const [todayCount, setTodayCount] = useState(0);
  const [dailyLimit, setDailyLimit] = useState(3);
  const [ad, setAd] = useState(null);

  const { data: scratchHistory = [] } = useQuery({
    queryKey: ['scratchHistory', user?.id],
    queryFn: () => base44.entities.PointsHistory.filter(
      { user_id: user.id, type: 'scratch' },
      '-created_date',
      5
    ),
    enabled: !!user?.id,
  });

  const { data: siteSettings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list(),
  });

  useEffect(() => {
    const obj = {};
    siteSettings.forEach(s => { obj[s.setting_key] = s.setting_value; });
    const limit = parseInt(obj.scratch_daily_limit || '3', 10);
    setDailyLimit(limit);
    // Load count of today's plays
    base44.entities.PointsHistory.filter({ user_id: user.id, type: 'scratch' }, '-created_date', 50)
      .then(entries => {
        const today = entries.filter(e => new Date(e.created_date) >= new Date(todayStart()));
        setTodayCount(today.length);
        // Fetch an ad
        base44.entities.Advertisement.filter({ status: 'active' }, '-created_date', 5)
          .then(ads => { setAd(ads[0] || null); })
          .catch(() => setAd(null))
          .finally(() => setPhase(today.length >= limit ? 'limit_reached' : 'ad_watch'));
      })
      .catch(() => setPhase('ad_watch'));
  }, [siteSettings, user.id]);

  const handleAdComplete = async () => {
    if (ad) {
      await base44.entities.AdView.create({
        ad_id: ad.id,
        user_id: user.id,
        user_email: user.email,
        viewed_at: new Date().toISOString(),
      }).catch(() => {});
    }
    const ticket = generateTicket();
    setCells(ticket);
    setPhase('scratch');
  };

  const handleScratchComplete = async (finalCells) => {
    const counts = {};
    finalCells.forEach(c => { counts[c.label] = (counts[c.label] || 0) + 1; });
    const won = Object.entries(counts).find(([, cnt]) => cnt >= 3);
    const winPrize = won ? PRIZES.find(p => p.label === won[0]) : null;
    setPrize(winPrize);
    setPhase('result');
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('claim_solo_game_reward', {
        p_game_type: 'scratch',
        p_score: winPrize?.points || 0,
      });
      if (error) throw error;
      if (winPrize) {
        toast.success(`🎰 Wygrałeś ${winPrize.label}!`);
      } else {
        toast('Tym razem bez wygranej!');
      }
    } catch {
      toast.error('Nie udało się naliczyć punktów.');
    }
    queryClient.invalidateQueries({ queryKey: ['currentUser'] });
    queryClient.invalidateQueries({ queryKey: ['scratchHistory', user?.id] });
    setSaving(false);
    setTodayCount(c => c + 1);
  };

  const playAgain = () => {
    if (todayCount >= dailyLimit) { setPhase('limit_reached'); return; }
    setPhase('ad_watch');
  };

  // ── Renders ──────────────────────────────────────────────────────────────

  if (phase === 'loading') return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
      <p className="text-slate-500 text-sm">Ładowanie zdrapki...</p>
    </div>
  );

  if (phase === 'limit_reached') return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-12 gap-5 text-center">
      <div className="w-20 h-20 rounded-full bg-slate-100 border-2 border-slate-300 flex items-center justify-center">
        <Lock className="w-8 h-8 text-slate-500" />
      </div>
      <div>
        <h3 className="text-slate-900 font-bold text-xl mb-1">Limit dzienny wyczerpany</h3>
        <p className="text-slate-500 text-sm">Wykorzystałeś <span className="text-slate-900 font-semibold">{todayCount}/{dailyLimit}</span> zdrapek na dziś.</p>
        <p className="text-slate-500 text-xs mt-1">Wróć jutro po kolejne nagrody!</p>
      </div>
      {onClose && (
        <Button variant="outline" onClick={onClose} className="border-slate-300 text-slate-600 bg-transparent">
          <ChevronLeft className="w-4 h-4 mr-1" /> Wróć
        </Button>
      )}
    </motion.div>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-slate-900 font-bold text-lg flex items-center gap-2">
            <Ticket className="w-5 h-5 text-amber-600" /> Zdrapka
          </h2>
          <p className="text-slate-500 text-xs mt-0.5">
            Dzisiaj: <span className="text-slate-900">{todayCount}/{dailyLimit}</span> zdrapek
          </p>
        </div>
        <div className="flex gap-1.5">
          {Array.from({ length: dailyLimit }).map((_, i) => (
            <div key={i} className={`w-3 h-3 rounded-full border ${
              i < todayCount ? 'bg-amber-500 border-amber-400' : 'bg-slate-200 border-slate-300'
            }`} />
          ))}
        </div>
      </div>

      {/* Prize legend */}
      <div className="flex flex-wrap gap-1.5">
        {PRIZES.map((p, i) => (
          <span key={i} className={`text-[10px] px-2 py-0.5 rounded-full bg-gradient-to-r ${p.color} text-slate-900 font-medium`}>
            {p.label}
          </span>
        ))}
      </div>

      {/* Phase content */}
      <AnimatePresence mode="wait">
        {phase === 'ad_watch' && (
          <motion.div key="ad" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-100 to-slate-100 p-4 mb-4">
              <p className="text-amber-300 text-sm font-semibold mb-1 flex items-center gap-2">
                <Eye className="w-4 h-4" /> Obejrzyj reklamę sponsora
              </p>
              <p className="text-slate-500 text-xs">Po obejrzeniu reklamy odbierzesz bezpłatną zdrapkę!</p>
            </div>
            <AdPlayer
              ad={ad}
              onComplete={handleAdComplete}
            />
          </motion.div>
        )}

        {phase === 'scratch' && (
          <motion.div key="scratch" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <ScratchGrid cells={cells} onComplete={handleScratchComplete} />
          </motion.div>
        )}

        {phase === 'result' && (
          <motion.div key="result" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="space-y-5">
            {/* Result banner */}
            <div className={`rounded-2xl p-6 text-center ${prize
              ? 'bg-gradient-to-br from-amber-950/60 to-yellow-900/30 border border-amber-500/30'
              : 'bg-slate-100/80 border border-slate-300'}`}>
              <div className="text-5xl mb-3">{prize ? '🎉' : '😔'}</div>
              <h3 className="text-2xl font-bold text-slate-900 mb-1">
                {prize ? `Wygrałeś ${prize.label}!` : 'Tym razem bez wygranej'}
              </h3>
              {prize && (
                <div className="flex items-center justify-center gap-2 mt-2">
                  <Coins className="w-5 h-5 text-yellow-600" />
                  <span className="text-yellow-600 font-bold text-lg">+{prize.points} punktów</span>
                  {saving && <Loader2 className="w-4 h-4 animate-spin text-slate-500" />}
                  {!saving && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                </div>
              )}
            </div>

            {/* Final cells */}
            <div className="grid grid-cols-3 gap-2">
              {cells.map((c, i) => (
                <div key={i} className={`h-16 rounded-xl bg-gradient-to-br ${c.color} flex flex-col items-center justify-center`}
                  style={{ boxShadow: `0 0 8px ${c.glow}30` }}>
                  <span className="text-slate-900 font-bold text-sm">{c.label}</span>
                </div>
              ))}
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              {onClose && (
                <Button variant="outline" onClick={onClose} className="flex-1 border-slate-300 text-slate-600 bg-transparent">
                  <ChevronLeft className="w-4 h-4 mr-1" /> Wróć
                </Button>
              )}
              <Button onClick={playAgain} disabled={todayCount >= dailyLimit} className="flex-1 bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-600 hover:to-yellow-500 text-black font-bold"
                title={todayCount >= dailyLimit ? `Limit ${dailyLimit} zdrapek/dzień wyczerpany` : ''}>
                <RefreshCw className="w-4 h-4 mr-2" />
                {todayCount >= dailyLimit ? 'Limit dzienny' : 'Nowa zdrapka'}
              </Button>
            </div>
            {todayCount >= dailyLimit && (
              <p className="text-center text-slate-500 text-xs">Wykorzystałeś {dailyLimit}/{dailyLimit} zdrapek na dziś</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Last 5 scratch history */}
      {scratchHistory.length > 0 && (
        <div className="pt-2 border-t border-slate-200">
          <div className="flex items-center gap-2 mb-2">
            <History className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Ostatnie zdrapki</span>
          </div>
          <div className="space-y-1.5">
            {scratchHistory.map((entry, i) => {
              const isWin = entry.amount > 0;
              const prize = PRIZES.find(p => p.points === entry.amount);
              return (
                <motion.div
                  key={entry.id || i}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white border border-slate-200"
                >
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${isWin ? 'bg-gradient-to-br from-amber-500/20 to-yellow-500/20' : 'bg-slate-100/80'}`}>
                    {isWin
                      ? <Trophy className="w-3.5 h-3.5 text-amber-600" />
                      : <span className="text-slate-600 text-xs">—</span>
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-semibold truncate ${isWin ? 'text-slate-900' : 'text-slate-500'}`}>
                      {isWin ? `+${entry.amount} pkt` : 'Brak wygranej'}
                    </p>
                    <p className="text-[10px] text-slate-600">
                      {new Date(entry.created_date).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  {isWin && prize && (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full bg-gradient-to-r ${prize.color} text-slate-900 font-medium flex-shrink-0`}>
                      {prize.label}
                    </span>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
