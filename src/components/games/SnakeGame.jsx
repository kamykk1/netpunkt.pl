import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

const COLS = 20, ROWS = 15, CELL = 20;
const DIR = { ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0] };
const SPEED = 120;

function freeCell(snake) {
  const all = [];
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
    if (!snake.some(s => s.x === x && s.y === y)) all.push({ x, y });
  }
  if (all.length === 0) return null;
  return all[Math.floor(Math.random() * all.length)];
}

export default function SnakeGame({ user, onClose }) {
  const qc = useQueryClient();
  const [phase, setPhase] = useState('intro');
  const [snake, setSnake] = useState([{x:10,y:7}]);
  const [food, setFood] = useState({x:15,y:7});
  const [score, setScore] = useState(0);
  const dirRef = useRef([1,0]);
  const pendingDirRef = useRef([1,0]);
  const phaseRef = useRef('intro');
  const snakeRef = useRef([{x:10,y:7}]);
  const foodRef = useRef({x:15,y:7});
  const scoreRef = useRef(0);
  const claimedRef = useRef(false);
  const sessionRef = useRef(null);

  useEffect(() => { phaseRef.current = phase; }, [phase]);

  useEffect(() => {
    const handler = (e) => {
      if (!DIR[e.key]) return;
      if (phaseRef.current !== 'playing') return;
      e.preventDefault();
      const [dx, dy] = DIR[e.key];
      const [cx, cy] = dirRef.current;
      if (dx === -cx && dy === -cy) return;
      pendingDirRef.current = [dx, dy];
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const claimReward = useCallback(() => {
    if (claimedRef.current || !sessionRef.current) return;
    claimedRef.current = true;
    const apples = scoreRef.current;
    supabase.rpc('complete_snake_session', {
      p_session_id: sessionRef.current,
      p_apples: apples,
    })
      .then(({ data, error }) => {
        if (error) throw error;
        const pts = data?.points || 0;
        if (pts > 0) toast.success(`+${pts} netPunktów za Snake!`);
        qc.invalidateQueries({ queryKey: ['gameScores'] });
        qc.invalidateQueries({ queryKey: ['currentUser'] });
      })
      .catch(() => toast.error('Nie udało się naliczyć netPunktów.'));
  }, [qc]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const interval = setInterval(() => {
      dirRef.current = pendingDirRef.current;
      const newSnake = [...snakeRef.current];
      const head = newSnake[0];
      const [dx, dy] = dirRef.current;
      const next = { x: head.x + dx, y: head.y + dy };
      if (next.x < 0 || next.x >= COLS || next.y < 0 || next.y >= ROWS || newSnake.some(s=>s.x===next.x&&s.y===next.y)) {
        phaseRef.current = 'lost';
        setPhase('lost');
        claimReward();
        return;
      }
      newSnake.unshift(next);
      if (next.x === foodRef.current.x && next.y === foodRef.current.y) {
        const newFood = freeCell(newSnake);
        if (!newFood) {
          phaseRef.current = 'won';
          setPhase('won');
          claimReward();
          return;
        }
        foodRef.current = newFood;
        setFood(newFood);
        scoreRef.current += 10;
        setScore(p => p + 10);
      } else {
        newSnake.pop();
      }
      snakeRef.current = newSnake;
      setSnake([...newSnake]);
    }, SPEED);
    return () => clearInterval(interval);
  }, [phase, claimReward]);

  const startGame = async () => {
    claimedRef.current = false;
    sessionRef.current = null;
    try {
      const { data, error } = await supabase.rpc('start_snake_session');
      if (error) throw error;
      sessionRef.current = data;
    } catch {
      toast.error('Nie udało się rozpocząć gry.');
      return;
    }
    const initSnake = [{x:10,y:7}];
    const initFood = freeCell(initSnake);
    snakeRef.current = initSnake;
    foodRef.current = initFood || {x:15,y:7};
    dirRef.current = [1,0];
    pendingDirRef.current = [1,0];
    scoreRef.current = 0;
    setSnake(initSnake); setFood(initFood || {x:15,y:7}); setScore(0);
    setPhase('playing');
  };

  const handleSwipe = useCallback((dx, dy) => {
    const [cx, cy] = dirRef.current;
    if (dx === -cx && dy === -cy) return;
    pendingDirRef.current = [dx, dy];
  }, []);

  if (phase === 'intro') return (
    <div className="text-center py-8 space-y-6">
      <div className="text-6xl">🐍</div>
      <div>
        <h3 className="text-2xl font-bold text-slate-900 mb-2">Snake</h3>
        <p className="text-slate-500">Użyj strzałek • 10 netPunktów za jedzenie • nagroda punktowa = wynik÷5</p>
      </div>
      <div className="flex gap-3 justify-center">
        <Button variant="outline" onClick={onClose} className="border-slate-300 text-slate-600 bg-transparent">Wróć</Button>
        <Button onClick={startGame} className="bg-gradient-to-r from-purple-600 to-cyan-600 px-8">Graj!</Button>
      </div>
    </div>
  );

  const isOver = phase === 'lost' || phase === 'won';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Badge className="bg-emerald-100 text-emerald-600">🍎 {score}</Badge>
        {isOver && <span className={`font-bold text-sm ${phase === 'won' ? 'text-emerald-600' : 'text-red-500'}`}>{phase === 'won' ? 'Wygrana!' : 'Koniec!'} +{Math.floor(score/5)} netPunktów</span>}
        <Badge className="bg-purple-100 text-purple-600">Długość: {snake.length}</Badge>
      </div>
      <div className="overflow-x-auto flex justify-center">
        <div className="relative bg-white border border-slate-300 rounded-lg"
          style={{ width: COLS*CELL, height: ROWS*CELL }}>
          <div className="absolute text-base flex items-center justify-center"
            style={{ left: food.x*CELL, top: food.y*CELL, width: CELL, height: CELL }}>🍎</div>
          {snake.map((s, i) => (
            <div key={i} className={`absolute rounded-sm ${i===0?'bg-emerald-500':'bg-emerald-600'}`}
              style={{ left: s.x*CELL+1, top: s.y*CELL+1, width: CELL-2, height: CELL-2 }} />
          ))}
          {isOver && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center rounded-lg">
              <p className="text-slate-900 font-bold text-xl">{phase === 'won' ? '🏆 Wygrana!' : '💀 Game Over'}</p>
            </div>
          )}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1 w-32 mx-auto">
        <div/><button className="bg-slate-200 rounded p-2 text-slate-900 text-xs" onClick={()=>handleSwipe(0,-1)}>▲</button><div/>
        <button className="bg-slate-200 rounded p-2 text-slate-900 text-xs" onClick={()=>handleSwipe(-1,0)}>◀</button>
        <button className="bg-slate-200 rounded p-2 text-slate-900 text-xs" onClick={()=>handleSwipe(0,1)}>▼</button>
        <button className="bg-slate-200 rounded p-2 text-slate-900 text-xs" onClick={()=>handleSwipe(1,0)}>▶</button>
      </div>
      <div className="flex gap-3 justify-center">
        <Button size="sm" onClick={startGame} className="bg-gradient-to-r from-purple-600 to-cyan-600">
          <RefreshCw className="w-3 h-3 mr-1" /> {isOver?'Zagraj ponownie':'Restart'}
        </Button>
        <Button size="sm" variant="outline" onClick={onClose} className="border-slate-300 text-slate-500 bg-transparent">Wróć</Button>
      </div>
    </div>
  );
}
