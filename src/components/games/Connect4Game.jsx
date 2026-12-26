import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import UserAvatar from '@/components/profile/UserAvatar.jsx';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { playerLabel } from '@/lib/playerDisplay';

const COLS = 7;
const EMPTY_BOARD = Array(6).fill(null).map(() => Array(COLS).fill(null));

function parseBoard(room) {
  try {
    return JSON.parse(room.game_state)?.board ?? EMPTY_BOARD;
  } catch {
    return EMPTY_BOARD;
  }
}

const playerName = (u) => playerLabel(u, 'Przeciwnik');

export default function Connect4Game({ room, currentUser, opponent, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const isPlayer1 = live.player1_id === currentUser?.id;
  const myColor = isPlayer1 ? 'red' : 'yellow';
  const oppColor = isPlayer1 ? 'yellow' : 'red';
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

  const handleDrop = async (col) => {
    if (!myTurn || busy) return;
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'move', { move: col });
      setLive(res.room);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const cellStyle = (cell) => {
    if (cell === 'red') return 'bg-red-500 border-red-700';
    if (cell === 'yellow') return 'bg-yellow-400 border-yellow-600';
    return 'bg-slate-100 border-slate-300/60';
  };

  const resultText = isDraw ? 'Remis!' : won ? 'Wygrałeś!' : 'Przegrałeś!';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-2">
          <UserAvatar user={currentUser} size="sm" />
          <div>
            <p className="text-slate-900 text-sm font-medium">{playerName(currentUser)}</p>
            <div className={`w-4 h-4 rounded-full mt-0.5 ${myColor === 'red' ? 'bg-red-500' : 'bg-yellow-400'}`} />
          </div>
          {myTurn && !finished && <Badge className="bg-purple-500 text-slate-900 text-xs animate-pulse">Twój ruch</Badge>}
        </div>
        <div className="text-slate-500 font-bold">VS</div>
        <div className="flex items-center gap-2 flex-row-reverse">
          <UserAvatar user={opponent} size="sm" />
          <div className="text-right">
            <p className="text-slate-900 text-sm font-medium">{playerName(opponent)}</p>
            <div className={`w-4 h-4 rounded-full ml-auto mt-0.5 ${oppColor === 'red' ? 'bg-red-500' : 'bg-yellow-400'}`} />
          </div>
          {!myTurn && !finished && live.status === 'active' && <Badge className="bg-cyan-500 text-slate-900 text-xs animate-pulse">Ruch</Badge>}
        </div>
      </div>

      {live.status === 'active' && <TurnClock room={live} />}

      <div className="bg-blue-900/40 rounded-xl p-2 inline-block mx-auto block">
        <div className="flex gap-1 mb-1">
          {Array(COLS).fill(null).map((_, c) => (
            <button key={c} onClick={() => handleDrop(c)} disabled={!myTurn || busy}
              className={`w-9 h-5 rounded text-xs ${myTurn && !finished ? 'hover:bg-purple-500/40 cursor-pointer text-purple-600' : 'cursor-default text-transparent'}`}>
              ▼
            </button>
          ))}
        </div>
        {board.map((row, r) => (
          <div key={r} className="flex gap-1 mb-1">
            {row.map((cell, c) => (
              <div key={c} className={`w-9 h-9 rounded-full border-2 transition-all ${cellStyle(cell)}`} />
            ))}
          </div>
        ))}
      </div>

      {finished && (
        <div className="text-center py-2">
          <p className="text-xl font-bold text-slate-900">{resultText}</p>
        </div>
      )}
    </div>
  );
}
