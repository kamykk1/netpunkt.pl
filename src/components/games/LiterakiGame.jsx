import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import UserAvatar from '@/components/profile/UserAvatar.jsx';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';

const SIZE = 15;
const TIER_CLASS = {
  1: 'bg-amber-100 text-amber-950 border-amber-300',
  2: 'bg-orange-200 text-orange-950 border-orange-400',
  3: 'bg-violet-200 text-violet-950 border-violet-400',
  5: 'bg-rose-300 text-rose-950 border-rose-500',
};

function parseState(room) {
  try {
    return JSON.parse(room.game_state || '{}');
  } catch {
    return {};
  }
}

const playerName = (u) => u?.game_nick || u?.display_name || u?.full_name || 'Gracz';

function premClass(r, c) {
  if (r === 7 && c === 7) return 'bg-red-200/80';
  const tripleW = [[0, 0], [0, 7], [0, 14], [7, 0], [7, 14], [14, 0], [14, 7], [14, 14]];
  if (tripleW.some(([rr, cc]) => rr === r && cc === c)) return 'bg-rose-200/60';
  return 'bg-emerald-50/80';
}

export default function LiterakiGame({ room, currentUser, opponent, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const [selectedRack, setSelectedRack] = useState([]);
  const [pendingCells, setPendingCells] = useState([]);
  const [blankPick, setBlankPick] = useState(null);
  const [exchangeMode, setExchangeMode] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const st = useMemo(() => parseState(live), [live.game_state]);
  const board = st.board || Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const rack = st.racks?.[currentUser?.id] || [];
  const myScore = st.scores?.[currentUser?.id] ?? 0;
  const oppScore = st.scores?.[opponent?.id] ?? 0;
  const finished = live.status === 'finished';
  const isDraw = finished && !live.winner_id;
  const won = finished && live.winner_id === currentUser?.id;
  const myTurn = live.current_turn === currentUser?.id;
  const inReview = st.phase === 'review' && st.pending;
  const awaitingMyReview = inReview && st.pending?.by !== currentUser?.id;

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(won, isDraw);
  }, [finished, won, isDraw]);

  useEffect(() => {
    setPendingCells([]);
    setSelectedRack([]);
    setBlankPick(null);
  }, [live.game_state, live.current_turn]);

  const toggleRack = (idx) => {
    if (exchangeMode) {
      setSelectedRack((p) => (p.includes(idx) ? p.filter((i) => i !== idx) : [...p, idx]));
      return;
    }
    if (rack[idx]?.blank) {
      setBlankPick(idx);
      return;
    }
    if (selectedRack.includes(idx)) setSelectedRack((p) => p.filter((i) => i !== idx));
    else if (selectedRack.length < 7) setSelectedRack((p) => [...p, idx]);
  };

  const onCellClick = async (r, c) => {
    if (!myTurn || inReview || busy || exchangeMode) return;
    if (board[r][c]) return;
    if (selectedRack.length === 0) {
      toast.info('Najpierw wybierz płytki z stojaka.');
      return;
    }
    const idx = selectedRack[pendingCells.length];
    if (idx === undefined) return;
    const tile = rack[idx];
    let blankLetter;
    if (tile?.blank) {
      const letter = window.prompt('Blank — podaj literę (A–Z, ąę…):', 'A');
      if (!letter) return;
      blankLetter = letter.trim().toUpperCase()[0];
    }
    const next = [...pendingCells, { r, c, rackIndex: idx, blankLetter }];
    setPendingCells(next);
    if (next.length === selectedRack.length) {
      setBusy(true);
      try {
        const res = await gameAction(room.id, 'move', { literakiAction: 'place', placements: next });
        setLive(res.room);
        toast.success('Ruch wysłany do akceptacji przeciwnika.');
      } catch (e) {
        toast.error(e.message);
        setPendingCells([]);
      } finally {
        setBusy(false);
      }
    }
  };

  const runAction = async (literakiAction, extra = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'move', { literakiAction, ...extra });
      setLive(res.room);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const displayLetter = (cell) => {
    if (!cell) return '';
    return cell.blankAs || cell.letter === '*' ? (cell.blankAs || '?') : cell.letter;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <UserAvatar user={currentUser} size="sm" />
          <div>
            <p className="text-slate-900 text-sm font-medium">{playerName(currentUser)}</p>
            <p className="text-amber-700 text-xs font-bold">{myScore} pkt</p>
          </div>
          {myTurn && !finished && !inReview && <Badge className="bg-purple-500 text-white text-xs">Twój ruch</Badge>}
        </div>
        <div className="text-slate-500 text-xs text-center">
          Literaki · plansza 15×15
          <div className="text-slate-400">premie jak na Kurniku</div>
        </div>
        <div className="flex items-center gap-2 flex-row-reverse">
          <UserAvatar user={opponent} size="sm" />
          <div className="text-right">
            <p className="text-slate-900 text-sm font-medium">{playerName(opponent)}</p>
            <p className="text-cyan-700 text-xs font-bold">{oppScore} pkt</p>
          </div>
        </div>
      </div>

      {live.status === 'active' && <TurnClock room={live} />}

      {inReview && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Oczekuje akceptacji: <strong>{st.pending.words?.join(', ')}</strong> (+{st.pending.score} pkt)
          {awaitingMyReview && (
            <div className="flex flex-wrap gap-2 mt-2">
              <Button size="sm" disabled={busy} onClick={() => runAction('accept')}>Akceptuj</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => runAction('challenge')}>Sprawdź w słowniku</Button>
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <div
          className="inline-grid gap-0.5 border border-slate-300 rounded-lg p-1 bg-slate-200/50"
          style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(22px, 1fr))` }}
        >
          {board.map((row, r) =>
            row.map((cell, c) => {
              const pending = pendingCells.find((p) => p.r === r && p.c === c);
              const tier = cell?.tier ?? 1;
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => onCellClick(r, c)}
                  className={`w-6 h-6 sm:w-7 sm:h-7 text-[10px] sm:text-xs font-bold border rounded-sm flex items-center justify-center
                    ${cell ? TIER_CLASS[tier] || TIER_CLASS[1] : premClass(r, c)}
                    ${!cell && myTurn && !inReview ? 'hover:ring-2 ring-purple-400' : ''}`}
                  disabled={!!cell || !myTurn || inReview || busy}
                >
                  {pending ? rack[pending.rackIndex]?.letter === '*' ? '?' : rack[pending.rackIndex]?.letter : displayLetter(cell)}
                </button>
              );
            }),
          )}
        </div>
      </div>

      {!finished && (
        <>
          <p className="text-xs text-slate-500">Stojak — kliknij płytki, potem pola na planszy (w jednej linii).</p>
          <div className="flex flex-wrap gap-2 justify-center min-h-[44px]">
            {rack.map((t, idx) => (
              <button
                key={`${t.letter}-${idx}`}
                type="button"
                onClick={() => toggleRack(idx)}
                className={`min-w-[36px] h-10 px-2 rounded-lg border-2 font-bold text-sm
                  ${TIER_CLASS[t.tier] || TIER_CLASS[1]}
                  ${selectedRack.includes(idx) ? 'ring-2 ring-purple-500 scale-105' : ''}`}
              >
                {t.blank || t.letter === '*' ? '□' : t.letter}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 justify-center">
            <Button size="sm" variant="outline" disabled={busy || !myTurn || inReview} onClick={() => runAction('pass')}>Pas</Button>
            <Button
              size="sm"
              variant={exchangeMode ? 'default' : 'outline'}
              disabled={busy || !myTurn || inReview}
              onClick={() => {
                if (exchangeMode && selectedRack.length > 0) {
                  runAction('exchange', { exchangeIndexes: selectedRack });
                  setExchangeMode(false);
                  setSelectedRack([]);
                } else setExchangeMode((v) => !v);
              }}
            >
              {exchangeMode ? `Wymień (${selectedRack.length})` : 'Wymiana płytek'}
            </Button>
            <span className="text-xs text-slate-500 self-center">
              Wymiany: {st.exchangesLeft?.[currentUser?.id] ?? 3} · w puli: {st.bag?.length ?? '?'}
            </span>
          </div>
        </>
      )}

      {finished && (
        <p className="text-center text-lg font-bold text-slate-900">
          {isDraw ? 'Remis punktowy!' : won ? 'Wygrałeś partię Literaki!' : 'Partia zakończona.'}
        </p>
      )}

      {blankPick !== null && (
        <p className="text-xs text-center text-purple-600">Blank wybrany — wskaż pole na planszy i podaj literę.</p>
      )}
    </div>
  );
}