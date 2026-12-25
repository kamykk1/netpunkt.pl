import React, { useState, useEffect, useRef, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { supabase } from '@/lib/supabase';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { Loader2, Clock, Zap, Star, History, Trophy } from 'lucide-react';

const DEFAULT_SEGMENTS = [
  { label: '10 netPunktów',  points: 10,  color: '#8b5cf6' },
  { label: '25 netPunktów',  points: 25,  color: '#06b6d4' },
  { label: '5 netPunktów',   points: 5,   color: '#ec4899' },
  { label: '50 netPunktów',  points: 50,  color: '#f59e0b' },
  { label: '0 netPunktów',   points: 0,   color: '#475569' },
  { label: '100 netPunktów', points: 100, color: '#10b981' },
  { label: '15 netPunktów',  points: 15,  color: '#3b82f6' },
  { label: '💎 500',  points: 500, color: '#f43f5e' },
];

const CX = 180, CY = 180, R = 148, INNER_R = 28;
const LED_COUNT = 24;

// Slightly darken a hex color for gradient inner stop
function darkenHex(hex, amount = 40) {
  const r = Math.max(0, parseInt(hex.slice(1, 3), 16) - amount);
  const g = Math.max(0, parseInt(hex.slice(3, 5), 16) - amount);
  const b = Math.max(0, parseInt(hex.slice(5, 7), 16) - amount);
  return `rgb(${r},${g},${b})`;
}

function segmentPath(cx, cy, r, startDeg, endDeg) {
  const s = (startDeg * Math.PI) / 180;
  const e = (endDeg * Math.PI) / 180;
  const x1 = cx + r * Math.cos(s), y1 = cy + r * Math.sin(s);
  const x2 = cx + r * Math.cos(e), y2 = cy + r * Math.sin(e);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} Z`;
}

function fmtCountdown(ms) {
  if (ms <= 0) return null;
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return {
    h: String(h).padStart(2, '0'),
    m: String(m).padStart(2, '0'),
    s: String(s).padStart(2, '0'),
    total: totalSec,
  };
}

export default function FortuneWheel({ user }) {
  const queryClient = useQueryClient();
  const [rotation, setRotation] = useState(0);
  const rotRef = useRef(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [segments, setSegments] = useState(DEFAULT_SEGMENTS);
  const [cooldownMs, setCooldownMs] = useState(0);
  const [countdown, setCountdown] = useState(null);
  const [burst, setBurst] = useState(false);
  const [ledsOn, setLedsOn] = useState(true);

  const { data: siteSettings = [] } = useQuery({
    queryKey: ['siteSettings'],
    queryFn: () => base44.entities.SiteSettings.list(),
  });

  const { data: wheelHistory = [] } = useQuery({
    queryKey: ['wheelHistory', user?.id],
    queryFn: () => base44.entities.PointsHistory.filter(
      { user_id: user.id, type: 'wheel' },
      '-created_date',
      5
    ),
    enabled: !!user?.id,
  });

  const lastSpinDate = wheelHistory.find(h => h.type === 'wheel')?.created_date;

  const getCooldownHours = useCallback(() => {
    const wCd = siteSettings.find(s => s.setting_key === 'wheel_cooldown_hours');
    return parseInt(wCd?.setting_value || '24');
  }, [siteSettings]);

  // Calculate cooldown from the last wheel entry in points history (server-enforced too)
  useEffect(() => {
    const wSeg = siteSettings.find(s => s.setting_key === 'wheel_segments');
    if (wSeg) {
      try {
        const parsed = JSON.parse(wSeg.setting_value);
        if (Array.isArray(parsed) && parsed.length > 0) setSegments(parsed);
      } catch {}
    }
    const lastSpin = lastSpinDate;
    if (lastSpin) {
      const hours = getCooldownHours();
      const nextSpin = new Date(lastSpin).getTime() + hours * 3600_000;
      const left = nextSpin - Date.now();
      setCooldownMs(Math.max(0, left));
    } else {
      setCooldownMs(0);
    }
  }, [siteSettings, wheelHistory, lastSpinDate, getCooldownHours]);

  // Real-time countdown ticker
  useEffect(() => {
    if (cooldownMs <= 0) { setCountdown(null); return; }
    setCountdown(fmtCountdown(cooldownMs));
    const timer = setInterval(() => {
      setCooldownMs(prev => {
        const next = Math.max(0, prev - 1000);
        setCountdown(next > 0 ? fmtCountdown(next) : null);
        if (next <= 0) clearInterval(timer);
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownMs]);

  // Blinking LEDs while spinning
  useEffect(() => {
    if (!spinning) { setLedsOn(true); return; }
    const t = setInterval(() => setLedsOn(v => !v), 80);
    return () => clearInterval(t);
  }, [spinning]);

  const n = segments.length;
  const arc = 360 / n;

  const spinTimeoutRef = useRef(null);

  const spin = async () => {
    if (spinning || cooldownMs > 0) return;
    if (!segments || segments.length === 0) {
      toast.error('Koło fortuny nie jest skonfigurowane.');
      return;
    }
    setSpinning(true);
    setResult(null);
    setBurst(false);

    let spinResult;
    try {
      const { data, error } = await supabase.rpc('spin_fortune_wheel');
      if (error) throw error;
      spinResult = data;
    } catch {
      setSpinning(false);
      toast.error('Nie można zakręcić kołem (cooldown lub błąd serwera).');
      return;
    }

    const winIdx = typeof spinResult?.segment_index === 'number'
      ? spinResult.segment_index
      : 0;
    const won = segments[winIdx] || {
      label: spinResult?.label,
      points: spinResult?.points ?? 0,
      color: spinResult?.color || segments[winIdx % n]?.color,
    };

    const extraSpins = (6 + Math.floor(Math.random() * 4)) * 360;
    const targetOnWheel = (360 - (winIdx + 0.5) * arc) % 360;
    const currentNorm = rotRef.current % 360;
    const delta = (targetOnWheel - currentNorm + 360) % 360;
    const newRotation = rotRef.current + extraSpins + delta;
    rotRef.current = newRotation;
    setRotation(newRotation);

    spinTimeoutRef.current = setTimeout(() => {
      setResult(won);
      setSpinning(false);
      const pts = spinResult?.points ?? won.points ?? 0;
      if (pts > 0) {
        setBurst(true);
        setTimeout(() => setBurst(false), 2000);
        toast.success(`🎡 Wygrałeś ${won.label || spinResult?.label}!`);
      } else {
        toast('Tym razem bez wygranej. Spróbuj później!');
      }
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      queryClient.invalidateQueries({ queryKey: ['wheelHistory', user?.id] });
      const hours = getCooldownHours();
      setCooldownMs(hours * 3600_000);
    }, 4500);
  };

  useEffect(() => {
    return () => { if (spinTimeoutRef.current) clearTimeout(spinTimeoutRef.current); };
  }, []);

  // Cooldown ring progress (0-1)
  const cooldownHours = getCooldownHours();
  const cooldownProgress = cooldownMs > 0 ? cooldownMs / (cooldownHours * 3600_000) : 0;
  const ringCircumference = 2 * Math.PI * 172;
  const ringOffset = ringCircumference * (1 - cooldownProgress);

  return (
    <div className="flex flex-col items-center gap-6 select-none">
      {/* Outer glow wrapper */}
      <div className="relative" style={{ filter: spinning ? 'drop-shadow(0 0 24px rgba(139,92,246,0.7))' : 'drop-shadow(0 0 12px rgba(139,92,246,0.4))' }}>

        {/* Cooldown progress ring (outside the wheel) */}
        {cooldownProgress > 0 && (
          <svg width="360" height="360" className="absolute inset-0 pointer-events-none" style={{ transform: 'rotate(-90deg)' }}>
            <circle cx="180" cy="180" r="172" fill="none" stroke="rgba(139,92,246,0.12)" strokeWidth="5" />
            <circle
              cx="180" cy="180" r="172" fill="none"
              stroke="url(#cdRing)" strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              style={{ transition: 'stroke-dashoffset 1s linear' }}
            />
            <defs>
              <linearGradient id="cdRing" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#06b6d4" />
              </linearGradient>
            </defs>
          </svg>
        )}

        <svg width="360" height="360" viewBox="0 0 360 360">
          <defs>
            {/* Per-segment radial gradients */}
            {segments.map((seg, i) => (
              <radialGradient key={`g${i}`} id={`seg-grad-${i}`} cx="60%" cy="40%" r="80%">
                <stop offset="0%" stopColor={seg.color} stopOpacity="1" />
                <stop offset="100%" stopColor={darkenHex(seg.color, 60)} stopOpacity="1" />
              </radialGradient>
            ))}
            {/* Center hub gradient */}
            <radialGradient id="hubGrad" cx="40%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#3a3a5c" />
              <stop offset="100%" stopColor="#0f0f1a" />
            </radialGradient>
            {/* Outer rim gradient */}
            <linearGradient id="rimGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            {/* Pointer gradient */}
            <linearGradient id="ptrGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
            {/* Burst filter */}
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          {/* Outer decorative metal rim */}
          <circle cx={CX} cy={CY} r={R + 14} fill="url(#rimGrad)" />
          <circle cx={CX} cy={CY} r={R + 14} fill="none" stroke="#78350f" strokeWidth="2" opacity="0.6" />
          <circle cx={CX} cy={CY} r={R + 10} fill="none" stroke="rgba(251,191,36,0.3)" strokeWidth="1" />

          {/* LED lights on rim */}
          {Array.from({ length: LED_COUNT }).map((_, i) => {
            const angle = (i * 360) / LED_COUNT;
            const rad = (angle * Math.PI) / 180;
            const lx = CX + (R + 11) * Math.cos(rad);
            const ly = CY + (R + 11) * Math.sin(rad);
            const ledColor = spinning && ledsOn
              ? (i % 3 === 0 ? '#fbbf24' : i % 3 === 1 ? '#8b5cf6' : '#06b6d4')
              : (i % 2 === 0 ? '#fbbf24' : '#fff');
            return (
              <circle key={i} cx={lx} cy={ly} r={4}
                fill={ledColor}
                opacity={spinning && !ledsOn ? 0.2 : 0.9}
                filter="url(#glow)"
              />
            );
          })}

          {/* Spinning group */}
          <g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: spinning ? 'transform 4.5s cubic-bezier(0.17, 0.67, 0.08, 0.98)' : 'none' }}>
            {/* Segments */}
            {segments.map((seg, i) => {
              const startDeg = -90 + i * arc;
              const endDeg = -90 + (i + 1) * arc;
              const midRad = ((startDeg + endDeg) / 2) * Math.PI / 180;
              const labelR = R * 0.65;
              const lx = CX + labelR * Math.cos(midRad);
              const ly = CY + labelR * Math.sin(midRad);
              const labelAngle = (startDeg + endDeg) / 2;

              return (
                <g key={i}>
                  <path
                    d={segmentPath(CX, CY, R, startDeg, endDeg)}
                    fill={`url(#seg-grad-${i})`}
                    stroke="rgba(0,0,0,0.35)"
                    strokeWidth="1.5"
                  />
                  {/* Segment shine overlay */}
                  <path
                    d={segmentPath(CX, CY, R * 0.5, startDeg, endDeg)}
                    fill="rgba(255,255,255,0.06)"
                    stroke="none"
                  />
                  {/* Label */}
                  <text
                    x={lx} y={ly}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    transform={`rotate(${labelAngle + 90}, ${lx}, ${ly})`}
                    fill="white"
                    fontSize="11"
                    fontWeight="800"
                    fontFamily="'Inter', sans-serif"
                    style={{ textShadow: '0 1px 3px rgba(0,0,0,0.8)', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }}
                  >
                    {seg.label}
                  </text>
                </g>
              );
            })}

            {/* Divider lines between segments */}
            {segments.map((_, i) => {
              const angle = (-90 + i * arc) * Math.PI / 180;
              return (
                <line key={`line-${i}`}
                  x1={CX} y1={CY}
                  x2={CX + R * Math.cos(angle)}
                  y2={CY + R * Math.sin(angle)}
                  stroke="rgba(0,0,0,0.4)"
                  strokeWidth="2"
                />
              );
            })}
          </g>

          {/* Center hub — fixed, not rotating */}
          <circle cx={CX} cy={CY} r={INNER_R + 6} fill="#1e1b3a" stroke="rgba(139,92,246,0.5)" strokeWidth="2" filter="url(#glow)" />
          <circle cx={CX} cy={CY} r={INNER_R} fill="url(#hubGrad)" stroke="#8b5cf6" strokeWidth="2" />
          <text x={CX} y={CY + 1} textAnchor="middle" dominantBaseline="middle" fill="#a78bfa" fontSize="14" fontWeight="900">★</text>

          {/* Fixed pointer at top (12 o'clock) */}
          <g filter="url(#glow)">
            {/* Shadow behind pointer */}
            <polygon
              points={`${CX - 12},${CY - R - 8} ${CX + 12},${CY - R - 8} ${CX},${CY - R + 18}`}
              fill="rgba(0,0,0,0.4)"
              transform="translate(0,2)"
            />
            {/* Main pointer */}
            <polygon
              points={`${CX - 12},${CY - R - 8} ${CX + 12},${CY - R - 8} ${CX},${CY - R + 18}`}
              fill="url(#ptrGrad)"
              stroke="#92400e"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Pointer highlight */}
            <polygon
              points={`${CX - 6},${CY - R - 6} ${CX + 6},${CY - R - 6} ${CX},${CY - R}`}
              fill="rgba(255,255,255,0.3)"
              stroke="none"
            />
          </g>
        </svg>

        {/* Win burst particles */}
        <AnimatePresence>
          {burst && (
            <motion.div
              className="absolute inset-0 pointer-events-none flex items-center justify-center"
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.5 }}
            >
              {Array.from({ length: 12 }).map((_, i) => (
                <motion.div
                  key={i}
                  className="absolute w-3 h-3 rounded-full"
                  style={{ background: ['#fbbf24','#8b5cf6','#06b6d4','#ec4899','#10b981'][i % 5] }}
                  initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                  animate={{
                    x: Math.cos((i * 30) * Math.PI / 180) * (80 + Math.random() * 80),
                    y: Math.sin((i * 30) * Math.PI / 180) * (80 + Math.random() * 80),
                    scale: 0,
                    opacity: 0,
                  }}
                  transition={{ duration: 1.2, ease: 'easeOut' }}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Result banner */}
      <AnimatePresence mode="wait">
        {result && (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: -10, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ type: 'spring', bounce: 0.4 }}
            className="w-full max-w-xs text-center px-6 py-3 rounded-2xl font-bold text-lg text-slate-900 shadow-lg"
            style={{
              background: `linear-gradient(135deg, ${result.color}cc, ${darkenHex(result.color, 40)}ee)`,
              border: `1px solid ${result.color}66`,
              boxShadow: `0 0 20px ${result.color}55`,
            }}
          >
            {result.points > 0 ? (
              <span className="flex items-center justify-center gap-2">
                <Star className="w-5 h-5 text-yellow-300" />
                Wygrałeś {result.label}!
                <Star className="w-5 h-5 text-yellow-300" />
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2">
                <Clock className="w-4 h-4 opacity-70" />
                Tym razem nic — spróbuj jutro!
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Countdown or Spin button */}
      {countdown ? (
        <div className="flex flex-col items-center gap-3">
          {/* Digital clock */}
          <div className="flex items-center gap-1 bg-slate-100 border border-purple-200 rounded-2xl px-6 py-4 shadow-inner">
            <Clock className="w-4 h-4 text-purple-600 mr-2 flex-shrink-0" />
            {[countdown.h, countdown.m, countdown.s].map((unit, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span className="text-purple-500/60 font-bold text-xl mx-0.5">:</span>}
                <div className="relative w-10 h-12 flex items-center justify-center bg-white rounded-lg border border-purple-200">
                  <AnimatePresence mode="popLayout">
                    <motion.span
                      key={unit}
                      initial={{ y: -16, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: 16, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="text-xl font-black text-slate-900 tabular-nums absolute"
                    >
                      {unit}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </React.Fragment>
            ))}
          </div>
          <p className="text-slate-500 text-xs text-center">
            Następny spin dostępny za <span className="text-purple-600">{countdown.h}h {countdown.m}m {countdown.s}s</span>
          </p>
          {/* Depleting progress bar */}
          <div className="w-full max-w-xs h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-purple-500 to-cyan-500"
              style={{ width: `${cooldownProgress * 100}%` }}
              transition={{ duration: 0.5 }}
            />
          </div>
        </div>
      ) : (
        <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
          <Button
            onClick={spin}
            disabled={spinning}
            className="relative h-14 px-10 text-lg font-black rounded-full overflow-hidden"
            style={{
              background: 'linear-gradient(135deg, #f59e0b, #d97706)',
              boxShadow: spinning ? 'none' : '0 0 30px rgba(245,158,11,0.6), 0 4px 20px rgba(0,0,0,0.4)',
              border: '2px solid rgba(251,191,36,0.5)',
              color: '#1a0a00',
            }}
          >
            <span className="relative z-10 flex items-center gap-2">
              {spinning ? (
                <><Loader2 className="w-5 h-5 animate-spin" />Kręci się...</>
              ) : (
                <><Zap className="w-5 h-5" />ZAKRĘĆ!</>
              )}
            </span>
            {/* Animated shine */}
            {!spinning && (
              <motion.div
                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -skew-x-12"
                animate={{ x: ['-100%', '200%'] }}
                transition={{ duration: 2, repeat: Infinity, repeatDelay: 1.5 }}
              />
            )}
          </Button>
        </motion.div>
      )}

      {!countdown && !spinning && (
        <p className="text-slate-600 text-xs">Jedno kręcenie raz na {cooldownHours}h</p>
      )}

      {/* Prizes legend */}
      <div className="w-full max-w-xs grid grid-cols-4 gap-1.5 mt-1">
        {segments.map((seg, i) => (
          <div key={i} className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-white border border-slate-200">
            <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: seg.color, boxShadow: `0 0 6px ${seg.color}80` }} />
            <span className="text-[10px] text-slate-500 font-medium truncate">{seg.label}</span>
          </div>
        ))}
      </div>

      {/* Last 5 spins history */}
      {wheelHistory.length > 0 && (
        <div className="w-full max-w-xs">
          <div className="flex items-center gap-2 mb-2">
            <History className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Ostatnie kręcenia</span>
          </div>
          <div className="space-y-1.5">
            {wheelHistory.map((entry, i) => {
              const isWin = entry.amount > 0;
              const seg = segments.find(s => s.points === entry.amount) || segments[0];
              return (
                <motion.div
                  key={entry.id || i}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white border border-slate-200"
                >
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${isWin ? 'bg-gradient-to-br from-yellow-500/20 to-orange-500/20' : 'bg-slate-100/80'}`}>
                    {isWin
                      ? <Trophy className="w-3.5 h-3.5 text-yellow-600" />
                      : <span className="text-slate-600 text-xs">—</span>
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-semibold truncate ${isWin ? 'text-slate-900' : 'text-slate-500'}`}>
                      {isWin ? `+${entry.amount} netPunktów` : 'Brak wygranej'}
                    </p>
                    <p className="text-[10px] text-slate-600">
                      {new Date(entry.created_date).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  {isWin && (
                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: seg?.color || '#8b5cf6', boxShadow: `0 0 6px ${seg?.color || '#8b5cf6'}` }} />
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
