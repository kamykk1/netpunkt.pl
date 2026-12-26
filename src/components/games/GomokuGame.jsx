import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import UserAvatar from '@/components/profile/UserAvatar.jsx';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { playerLabel } from '@/lib/playerDisplay';

const SIZE = 15;
const EMPTY = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));

function parseBoard(room) {
  try {
    return JSON.parse(room.game_state)?.board ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

const playerName = (u) => playerLabel(u, 'Przeciwnik');

export default function GomokuGame({ room, currentUser, opponent, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const isPlayer1 = live.player1_id === currentUser?.id;
  const myStone = isPlayer1 ? 'black' : 'white';
  const board = parseBoard(live);
  const finished = live.status === 'finished';
  const isDraw = finished && !live.winner_id;
  const won = finished && live.winner_id === currentUser?.id;
  const myTurn = live.status === 'active' && live.current_turn === currentUser?.id;

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(won, isDraw);
  }, [finished, won, isDraw]);

  const place = async (row, col) => {
    if (!myTurn || busy || board[row][col]) return;
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'move', { row, col });
      setLive(res.room);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const stoneClass = (cell) => {
    if (cell === 'black') return 'bg-gradient-to-br from-gray-800 to-black shadow-inner';
    if (cell === 'white') return 'bg-gradient-to-br from-white to-slate-200 shadow-md border border-slate-300';
    return 'bg-amber-100/40 hover:bg-amber-200/60';
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-2">
        <PlayerHeader user={currentUser} stone={myStone} label={playerName(currentUser)} turn={myTurn && !finished} />
        <div className="text-slate-500 font-bold text-sm">VS</div>
        <PlayerHeader user={opponent} stone={isPlayer1 ? 'white' : 'black'} label={playerName(opponent)} turn={!myTurn && !finished} reverse />
      </div>
      {live.time_per_move > 0 && <TurnClock room={live} currentUserId={currentUser?.id} />}
      <div className="overflow-auto max-w-full flex justify-center p-2">
        <div
          className="inline-grid gap-0 border-2 border-amber-900/40 rounded-lg bg-amber-50/90 p-1"
          style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1.35rem))` }}
        >
          {board.map((row, r) =>
            row.map((cell, c) => (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={!myTurn || finished || busy}
                onClick={() => place(r, c)}
                className={`aspect-square w-5 sm:w-6 rounded-full transition-transform ${stoneClass(cell)} ${cell ? '' : 'scale-90'}`}
                aria-label={`Pole ${r + 1},${c + 1}`}
              />
            )),
          )}
        </div>
      </div>
      {finished && (
        <p className="text-center font-semibold text-slate-800">{isDraw ? 'Remis!' : won ? 'Wygrałeś!' : 'Przegrałeś!'}</p>
      )}
    </div>
  );
}

function PlayerHeader({ user, stone, label, turn, reverse }) {
  return (
    <div className={`flex items-center gap-2 ${reverse ? 'flex-row-reverse text-right' : ''}`}>
      <UserAvatar user={user} size="sm" />
      <div>
        <p className="text-slate-900 text-sm font-medium">{label}</p>
        <MotionStone stone={stone} />
        {turn && <Badge className="mt-1 bg-emerald-600 text-white text-xs">Twój ruch</Badge>}
      </div>
    </div>
  );
}

function MotionStone({ stone }) {
  return (
    <span
      className={`inline-block mt-1 w-4 h-4 rounded-full ${stone === 'black' ? 'bg-black' : 'bg-white border border-slate-300'}`}
    />
  );
}