import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

const ROWS = 9, COLS = 9, MINES = 10;

function createBoard() {
  return Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: COLS }, (_, c) => ({ r, c, mine: false, revealed: false, flagged: false, count: 0 }))
  );
}

function placeMines(board, safeR, safeC) {
  let placed = 0;
  while (placed < MINES) {
    const r = Math.floor(Math.random() * ROWS);
    const c = Math.floor(Math.random() * COLS);
    if (board[r][c].mine) continue;
    if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
    board[r][c].mine = true;
    placed++;
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (board[r][c].mine) continue;
    let cnt = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const nr = r+dr, nc = c+dc;
      if (nr>=0&&nr<ROWS&&nc>=0&&nc<COLS&&board[nr][nc].mine) cnt++;
    }
    board[r][c].count = cnt;
  }
}

function reveal(board, r, c) {
  if (r<0||r>=ROWS||c<0||c>=COLS||board[r][c].revealed||board[r][c].flagged) return;
  board[r][c].revealed = true;
  if (board[r][c].count === 0 && !board[r][c].mine) {
    for (let dr=-1;dr<=1;dr++) for (let dc=-1;dc<=1;dc++) reveal(board, r+dr, c+dc);
  }
}

const NUM_COLORS = ['','text-blue-600','text-emerald-600','text-red-500','text-purple-600','text-amber-600','text-cyan-600','text-pink-600','text-slate-600'];

export default function MinesweeperGame({ user, onClose }) {
  const qc = useQueryClient();
  const [board, setBoard] = useState(null);
  const [phase, setPhase] = useState('intro');
  const [time, setTime] = useState(0);
  const [flagCount, setFlagCount] = useState(0);
  const [firstClick, setFirstClick] = useState(true);
  const claimedRef = React.useRef(false);
  const sessionRef = React.useRef(null);
  const timeRef = React.useRef(0);

  useEffect(() => {
    timeRef.current = time;
  }, [time]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const t = setInterval(() => setTime(p => p + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const startGame = async () => {
    claimedRef.current = false;
    sessionRef.current = null;
    try {
      const { data, error } = await supabase.rpc('start_minesweeper_session');
      if (error) throw error;
      sessionRef.current = data?.session_id ?? null;
    } catch {
      toast.error('Nie udało się rozpocząć gry (sesja).');
      return;
    }
    setBoard(createBoard());
    setTime(0); setFlagCount(0); setFirstClick(true);
    setPhase('playing');
  };

  const handleClick = (r, c) => {
    if (phase !== 'playing') return;
    const b = board.map(row => row.map(cell => ({ ...cell })));
    if (b[r][c].flagged || b[r][c].revealed) return;

    if (firstClick) {
      placeMines(b, r, c);
      setFirstClick(false);
    }

    if (b[r][c].mine) {
      b.forEach(row => row.forEach(cell => { if (cell.mine) cell.revealed = true; }));
      setBoard(b); setPhase('lost');
      toast.error('💥 Trafiłeś na minę!');
      return;
    }
    reveal(b, r, c);
    setBoard(b);
    const unrevealed = b.flat().filter(cell => !cell.revealed && !cell.mine);
    if (unrevealed.length === 0 && !claimedRef.current) {
      claimedRef.current = true;
      setPhase('won');
      if (!sessionRef.current) {
        toast.error('Brak sesji gry.');
        return;
      }
      supabase.rpc('complete_minesweeper_session', {
        p_session_id: sessionRef.current,
        p_elapsed_sec: timeRef.current,
      })
        .then(({ data, error }) => {
          if (error) throw error;
          const pts = data?.points || 0;
          if (pts > 0) toast.success(`+${pts} punktów za wygranie sapera!`);
          qc.invalidateQueries({ queryKey: ['gameScores'] });
          qc.invalidateQueries({ queryKey: ['currentUser'] });
        })
        .catch(() => toast.error('Nie udało się naliczyć netPunktów.'));
    }
  };

  const handleRightClick = (e, r, c) => {
    e.preventDefault();
    if (phase !== 'playing' || board[r][c].revealed) return;
    const b = board.map(row => row.map(cell => ({ ...cell })));
    b[r][c].flagged = !b[r][c].flagged;
    setFlagCount(p => b[r][c].flagged ? p+1 : p-1);
    setBoard(b);
  };

  const fmtTime = (s) => `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;

  if (phase === 'intro') return (
    <div className="text-center py-8 space-y-6">
      <div className="text-6xl">💣</div>
      <div>
        <h3 className="text-2xl font-bold text-slate-900 mb-2">Saper (Minesweeper)</h3>
        <p className="text-slate-500">{ROWS}x{COLS} • {MINES} min • Nagroda: 40 netPunktów</p>
        <p className="text-slate-500 text-sm mt-1">Kliknij prawym przyciskiem aby postawić flagę</p>
      </div>
      <div className="flex gap-3 justify-center">
        <Button variant="outline" onClick={onClose} className="border-slate-300 text-slate-600 bg-transparent">Wróć</Button>
        <Button onClick={startGame} className="bg-gradient-to-r from-purple-600 to-cyan-600 px-8">Graj!</Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Badge className="bg-red-100 text-red-500">💣 {MINES - flagCount}</Badge>
        <div className="flex items-center gap-2">
          {phase === 'won' && <span className="text-emerald-600 font-bold">🏆 Wygrałeś! +40 netPunktów</span>}
          {phase === 'lost' && <span className="text-red-500 font-bold">💥 Koniec gry</span>}
        </div>
        <span className="text-slate-500 font-mono text-sm">⏱ {fmtTime(time)}</span>
      </div>
      <div className="overflow-x-auto">
        <div className="inline-grid gap-0.5" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}>
          {board?.map(row => row.map(cell => {
            let bg = 'bg-slate-200 hover:bg-slate-600';
            if (cell.revealed) bg = cell.mine ? 'bg-red-800' : 'bg-white';
            if (cell.flagged) bg = 'bg-amber-900/50';
            return (
              <button key={`${cell.r}-${cell.c}`}
                onClick={() => handleClick(cell.r, cell.c)}
                onContextMenu={(e) => handleRightClick(e, cell.r, cell.c)}
                className={`w-8 h-8 text-xs font-bold rounded transition-colors border border-slate-300/30 ${bg} ${cell.revealed ? NUM_COLORS[cell.count] || '' : ''}`}>
                {cell.flagged && !cell.revealed ? '🚩' :
                 cell.revealed && cell.mine ? '💣' :
                 cell.revealed && cell.count > 0 ? cell.count : ''}
              </button>
            );
          }))}
        </div>
      </div>
      <div className="flex gap-3 justify-center">
        <Button size="sm" variant="outline" onClick={startGame} className="border-purple-200 text-purple-600 bg-transparent">
          <RefreshCw className="w-3 h-3 mr-1" /> Nowa gra
        </Button>
        <Button size="sm" variant="outline" onClick={onClose} className="border-slate-300 text-slate-500 bg-transparent">Wróć</Button>
      </div>
    </div>
  );
}
