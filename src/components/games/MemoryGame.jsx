import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { motion, AnimatePresence } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

const EMOJIS = ['🐶','🐱','🦊','🐸','🦋','🌸','🍕','⚽','🎸','🚀','💎','🔥'];
const PAIRS_COUNT = 8;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function MemoryGame({ user, onClose }) {
  const qc = useQueryClient();
  const [cards, setCards] = useState([]);
  const [flipped, setFlipped] = useState([]);
  const [matched, setMatched] = useState([]);
  const [moves, setMoves] = useState(0);
  const [phase, setPhase] = useState('intro');
  const [time, setTime] = useState(0);
  const [saving, setSaving] = useState(false);
  const lockRef = useRef(false);
  const completedRef = useRef(false);
  const movesRef = useRef(0);
  const sessionRef = useRef(null);

  useEffect(() => {
    if (phase !== 'playing') return;
    const t = setInterval(() => setTime(p => p + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (matched.length === PAIRS_COUNT * 2 && phase === 'playing' && !completedRef.current) {
      completedRef.current = true;
      finishGame();
    }
  }, [matched, phase]);

  const startGame = async () => {
    completedRef.current = false;
    movesRef.current = 0;
    sessionRef.current = null;
    try {
      const { data, error } = await supabase.rpc('start_memory_session');
      if (error) throw error;
      sessionRef.current = data?.session_id ?? null;
    } catch {
      toast.error('Nie udało się rozpocząć gry (sesja).');
      return;
    }
    const emojis = shuffle(EMOJIS).slice(0, PAIRS_COUNT);
    const deck = shuffle([...emojis, ...emojis].map((e, i) => ({ id: i, emoji: e })));
    setCards(deck);
    setFlipped([]); setMatched([]); setMoves(0); setTime(0);
    lockRef.current = false;
    setPhase('playing');
  };

  const flip = (card) => {
    if (lockRef.current || flipped.includes(card.id) || matched.includes(card.id)) return;
    const newFlipped = [...flipped, card.id];
    setFlipped(newFlipped);
    if (newFlipped.length === 2) {
      movesRef.current += 1;
      setMoves(p => p + 1);
      lockRef.current = true;
      const [a, b] = newFlipped.map(id => cards.find(c => c.id === id));
      if (a.emoji === b.emoji) {
        setMatched(p => [...p, a.id, b.id]);
        setFlipped([]);
        lockRef.current = false;
      } else {
        setTimeout(() => { setFlipped([]); lockRef.current = false; }, 900);
      }
    }
  };

  const finishGame = async () => {
    setPhase('result');
    setSaving(true);
    try {
      if (!sessionRef.current) throw new Error('no session');
      const { data, error } = await supabase.rpc('complete_memory_session', {
        p_session_id: sessionRef.current,
        p_moves: movesRef.current,
      });
      if (error) throw error;
      const pts = data?.points || 0;
      if (pts > 0) toast.success(`+${pts} netPunktów za Memory!`);
      qc.invalidateQueries({ queryKey: ['gameScores'] });
      qc.invalidateQueries({ queryKey: ['currentUser'] });
    } catch {
      toast.error('Nie udało się naliczyć netPunktów.');
    }
    setSaving(false);
  };

  const fmtTime = (s) => `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;

  if (phase === 'intro') return (
    <div className="text-center py-8 space-y-6">
      <div className="text-6xl">🃏</div>
      <div>
        <h3 className="text-2xl font-bold text-slate-900 mb-2">Memory — Pary kart</h3>
        <p className="text-slate-500">{PAIRS_COUNT} par • Nagroda: 25 netPunktów za ukończenie</p>
      </div>
      <div className="flex gap-3 justify-center">
        <Button variant="outline" onClick={onClose} className="border-slate-300 text-slate-600 bg-transparent">Wróć</Button>
        <Button onClick={startGame} className="bg-gradient-to-r from-purple-600 to-cyan-600 px-8">Graj!</Button>
      </div>
    </div>
  );

  if (phase === 'result') return (
    <div className="text-center py-8 space-y-6">
      <div className="text-6xl">🎉</div>
      <div>
        <h3 className="text-2xl font-bold text-slate-900 mb-2">Gratulacje!</h3>
        <p className="text-slate-500">Czas: <span className="text-cyan-600 font-bold">{fmtTime(time)}</span> • Ruchy: <span className="text-purple-600 font-bold">{moves}</span></p>
        {saving ? <p className="text-slate-500 mt-1">Naliczanie netPunktów...</p> : <p className="text-yellow-600 font-bold mt-1">+25 netPunktów!</p>}
      </div>
      <div className="flex gap-3 justify-center">
        <Button variant="outline" onClick={onClose} className="border-slate-300 text-slate-600 bg-transparent">Wróć</Button>
        <Button onClick={startGame} className="bg-gradient-to-r from-purple-600 to-cyan-600">
          <RefreshCw className="w-4 h-4 mr-2" /> Jeszcze raz
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Badge className="bg-purple-100 text-purple-600">Pary: {matched.length / 2}/{PAIRS_COUNT}</Badge>
        <span className="text-slate-500 font-mono text-sm">{fmtTime(time)}</span>
        <Badge className="bg-cyan-100 text-cyan-600">Ruchy: {moves}</Badge>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {cards.map(card => {
          const isFlipped = flipped.includes(card.id) || matched.includes(card.id);
          const isMatched = matched.includes(card.id);
          return (
            <motion.button key={card.id}
              onClick={() => flip(card)}
              whileHover={{ scale: isFlipped ? 1 : 1.05 }}
              whileTap={{ scale: 0.95 }}
              className={`h-14 sm:h-16 rounded-xl border text-2xl transition-all ${
                isMatched ? 'border-emerald-500/50 bg-emerald-100 cursor-default' :
                isFlipped ? 'border-purple-300 bg-purple-100' :
                'border-slate-300 bg-slate-100/80 hover:border-purple-300 cursor-pointer'
              }`}>
              <AnimatePresence mode="wait">
                {isFlipped ? (
                  <motion.span key="emoji" initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} className="text-xl">
                    {card.emoji}
                  </motion.span>
                ) : (
                  <motion.span key="back" className="text-slate-600 text-lg">?</motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
