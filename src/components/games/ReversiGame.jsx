import React, { useState, useEffect, useRef, useMemo } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import UserAvatar from '@/components/profile/UserAvatar.jsx';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { playerLabel } from '@/lib/playerDisplay';

const SIZE = 8;
const EMPTY = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));

function parseBoard(room) {
  try {
    return JSON.parse(room.game_state)?.board ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

const playerName = (u) => playerLabel(u, 'Przeciwnik');

function countDiscs(board) {
  let black = 0;
  let white = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell === 'black') black++;
      if (cell === 'white') white++;
    }
  }
  return { black, white };
}

export default function ReversiGame({ room, currentUser, opponent, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const isPlayer1 = live.player1_id === currentUser?.id;
  const myColor = isPlayer1 ? 'black' : 'white';
  const board = parseBoard(live);
  const counts = useMemo(() => countDiscs(board), [board]);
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

  const discClass = (cell) => {
    if (cell === 'black') return 'bg-gradient-to-br from-gray-900 to-black shadow-inner';
    if (cell === 'white') return 'bg-gradient-to-br from-white to-slate-100 border border-slate-200 shadow';
    return 'bg-emerald-700/30 hover:bg-emerald-600/50';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-2">
        <div className="flex items-center gap-2">
          <UserAvatar user={currentUser} size="sm" />
          <ScoreLabel name={playerName(currentUser)} color={myColor} score={myColor === 'black' ? counts.black : counts.white} />
          {myTurn && !finished && <Badge className="bg-teal-600 text-white text-xs">Twój ruch</Badge>}
        </div>
        <div className="text-xs text-slate-500 font-medium">Reversi 8×8</div>
        <div className="flex items-center gap-2 flex-row-reverse">
          <UserAvatar user={opponent} size="sm" />
          <ScoreLabel name={playerName(opponent)} color={myColor === 'black' ? 'white' : 'black'} score={myColor === 'black' ? counts.white : counts.black} alignRight />
        </div>
      </div>
      {live.time_per_move > 0 && <TurnClock room={live} currentUserId={currentUser?.id} />}
      <div className="flex justify-center">
        <div
          className="inline-grid gap-0.5 p-2 rounded-xl bg-gradient-to-br from-emerald-800 to-green-900 border border-emerald-950/50 shadow-lg"
          style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 2.25rem))` }}
        >
          {board.map((row, r) =>
            row.map((cell, c) => (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={!myTurn || finished || busy}
                onClick={() => place(r, c)}
                className={`aspect-square w-9 rounded-sm flex items-center justify-center ${discClass(cell)}`}
              >
                {cell && <span className={`w-7 h-7 rounded-full ${cell === 'black' ? 'bg-black' : 'bg-white border border-slate-200'}`} />}
              </button>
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

function ScoreLabel({ name, color, score, alignRight }) {
  return (
    <div className={alignRight ? 'text-right' : ''}>
      <p className="text-slate-900 text-sm font-medium">{name}</p>
      <p className="text-xs text-slate-500 flex items-center gap-1 justify-end">
        <span className={`inline-block w-3 h-3 rounded-full ${color === 'black' ? 'bg-black' : 'bg-white border border-slate-300'}`} />
        {score} dysków
      </p>
    </div>
  );
}