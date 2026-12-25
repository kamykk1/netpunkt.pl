import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

const TIME_PER_QUESTION = 15;

export default function QuizGame({ user, onClose }) {
  const qc = useQueryClient();
  const [phase, setPhase] = useState('intro');
  const [questions, setQuestions] = useState([]);
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIME_PER_QUESTION);
  const [answered, setAnswered] = useState(false);
  const [saving, setSaving] = useState(false);
  const sessionRef = useRef(null);
  const answersRef = useRef([]);
  const totalQuestions = questions.length || 5;

  const finishGame = useCallback(async () => {
    setPhase('result');
    setSaving(true);
    try {
      const p_answers = {};
      answersRef.current.forEach((ans, i) => { p_answers[String(i)] = ans; });
      const { data, error } = await supabase.rpc('complete_quiz_session', {
        p_session_id: sessionRef.current,
        p_answers,
      });
      if (error) throw error;
      const pts = data?.points || 0;
      const correct = data?.correct ?? 0;
      setScore(correct);
      if (pts > 0) toast.success(`+${pts} netPunktów za quiz!`);
      qc.invalidateQueries({ queryKey: ['gameScores'] });
      qc.invalidateQueries({ queryKey: ['currentUser'] });
    } catch {
      toast.error('Nie udało się naliczyć netPunktów.');
    }
    setSaving(false);
  }, [qc]);

  const handleAnswer = useCallback((idx) => {
    if (answered) return;
    setSelected(idx);
    setAnswered(true);
    answersRef.current.push(idx >= 0 ? idx : -1);
    setTimeout(() => {
      if (current + 1 < questions.length) {
        setCurrent(p => p + 1);
        setSelected(null); setAnswered(false); setTimeLeft(TIME_PER_QUESTION);
      } else {
        finishGame();
      }
    }, 1200);
  }, [answered, questions, current, finishGame]);

  useEffect(() => {
    if (phase !== 'playing' || answered) return;
    if (timeLeft <= 0) { handleAnswer(-1); return; }
    const t = setTimeout(() => setTimeLeft(p => p - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, timeLeft, answered, handleAnswer]);

  const startGame = async () => {
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('start_quiz_session');
      if (error) throw error;
      sessionRef.current = data?.session_id;
      const qs = (data?.questions || []).map((q) => ({
        q: q.q,
        a: q.a,
      }));
      if (!sessionRef.current || qs.length === 0) {
        throw new Error('Brak pytań');
      }
      answersRef.current = [];
      setQuestions(qs);
      setCurrent(0);
      setScore(0);
      setSelected(null);
      setAnswered(false);
      setTimeLeft(TIME_PER_QUESTION);
      setPhase('playing');
    } catch {
      toast.error('Nie udało się rozpocząć quizu.');
    }
    setSaving(false);
  };

  if (phase === 'intro') return (
    <div className="text-center py-8 space-y-6">
      <div className="text-6xl">🧠</div>
      <div>
        <h3 className="text-2xl font-bold text-slate-900 mb-2">Quiz wiedzy</h3>
        <p className="text-slate-500">5 pytań • {TIME_PER_QUESTION}s na pytanie • 10 netPunktów za odpowiedź</p>
      </div>
      <div className="flex gap-3 justify-center">
        <Button variant="outline" onClick={onClose} className="border-slate-300 text-slate-600 bg-transparent">Wróć</Button>
        <Button onClick={startGame} className="bg-gradient-to-r from-purple-600 to-cyan-600 px-8">Rozpocznij!</Button>
      </div>
    </div>
  );

  if (phase === 'result') return (
    <div className="text-center py-8 space-y-6">
      <div className="text-6xl">{score >= 4 ? '🏆' : score >= 2 ? '😊' : '😅'}</div>
      <div>
        <h3 className="text-2xl font-bold text-slate-900 mb-2">Wynik: {score}/{totalQuestions}</h3>
        <p className="text-slate-500">Zdobyłeś <span className="text-yellow-600 font-bold">{Math.min(50, score * 10)}</span> netPunktów</p>
      </div>
      {saving && <Loader2 className="w-5 h-5 animate-spin text-purple-600 mx-auto" />}
      <div className="flex gap-3 justify-center">
        <Button variant="outline" onClick={onClose} className="border-slate-300 text-slate-600 bg-transparent">Wróć</Button>
        <Button onClick={startGame} className="bg-gradient-to-r from-purple-600 to-cyan-600">
          <RefreshCw className="w-4 h-4 mr-2" /> Zagraj ponownie
        </Button>
      </div>
    </div>
  );

  const q = questions[current];
  if (!q) return null;
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Badge className="bg-purple-100 text-purple-600">Pytanie {current + 1}/{totalQuestions}</Badge>
        <div className={`flex items-center gap-2 px-3 py-1 rounded-full font-bold text-sm ${timeLeft <= 5 ? 'bg-red-100 text-red-500 animate-pulse' : 'bg-slate-200 text-slate-900'}`}>
          ⏱ {timeLeft}s
        </div>
        <Badge className="bg-yellow-100 text-yellow-600">✓ {score}</Badge>
      </div>
      <div className="w-full bg-slate-200 rounded-full h-1.5">
        <div className="bg-gradient-to-r from-purple-600 to-cyan-600 h-1.5 rounded-full transition-all"
          style={{ width: `${(timeLeft / TIME_PER_QUESTION) * 100}%` }} />
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={current} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
          <h3 className="text-slate-900 text-lg font-semibold mb-4 text-center">{q.q}</h3>
          <div className="grid grid-cols-2 gap-3">
            {q.a.map((ans, idx) => {
              let cls = 'border-slate-300 text-slate-600 bg-slate-100/80 hover:border-purple-400 hover:bg-purple-100';
              if (answered && idx === selected) {
                cls = 'border-purple-500 bg-purple-100 text-purple-800';
              }
              return (
                <button key={idx} disabled={answered}
                  onClick={() => handleAnswer(idx)}
                  className={`p-3 rounded-xl border text-sm font-medium transition-all text-left ${cls}`}>
                  <span className="mr-2 font-bold text-xs opacity-60">{String.fromCharCode(65 + idx)}.</span>
                  {ans}
                </button>
              );
            })}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
