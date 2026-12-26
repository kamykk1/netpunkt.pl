import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import UserAvatar from '@/components/profile/UserAvatar.jsx';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { playerLabel } from '@/lib/playerDisplay';

function parseBoard(room) {
  try {
    return JSON.parse(room.game_state)?.board ?? Array(9).fill(null);
  } catch {
    return Array(9).fill(null);
  }
}

const playerName = (u) => playerLabel(u, 'Przeciwnik');

export default function TicTacToeGame({ room, currentUser, opponent, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const isPlayer1 = live.player1_id === currentUser?.id;
  const mySymbol = isPlayer1 ? 'X' : 'O';
  const oppSymbol = isPlayer1 ? 'O' : 'X';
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

  const handleClick = async (idx) => {
    if (!myTurn || board[idx] || busy) return;
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'move', { move: idx });
      setLive(res.room);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const resultText = isDraw ? 'Remis!' : won ? 'Wygrałeś!' : 'Przegrałeś!';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-2">
          <UserAvatar user={currentUser} size="sm" />
          <div>
            <p className="text-slate-900 text-sm font-medium">{playerName(currentUser)}</p>
            <p className="text-purple-600 text-xs font-bold">{mySymbol}</p>
          </div>
          {myTurn && !finished && <Badge className="bg-purple-500 text-slate-900 text-xs animate-pulse">Twój ruch</Badge>}
        </div>
        <div className="text-slate-500 font-bold">VS</div>
        <div className="flex items-center gap-2 flex-row-reverse">
          <UserAvatar user={opponent} size="sm" />
          <div className="text-right">
            <p className="text-slate-900 text-sm font-medium">{playerName(opponent)}</p>
            <p className="text-cyan-600 text-xs font-bold">{oppSymbol}</p>
          </div>
          {!myTurn && !finished && live.status === 'active' && <Badge className="bg-cyan-500 text-slate-900 text-xs animate-pulse">Ruch</Badge>}
        </div>
      </div>

      {live.status === 'active' && <TurnClock room={live} />}

      <div className="grid grid-cols-3 gap-2 max-w-[240px] mx-auto" data-testid="tictactoe-board">
        {board.map((cell, idx) => (
          <button key={idx}
            data-testid={`tictactoe-cell-${idx}`}
            onClick={() => handleClick(idx)}
            disabled={!myTurn || !!cell || busy}
            className={`w-[72px] h-[72px] text-3xl font-bold rounded-xl border-2 transition-all
              ${!cell && myTurn && !finished ? 'hover:bg-purple-100 border-purple-200 cursor-pointer' : 'border-slate-300 cursor-default'}
              ${cell === 'X' ? 'text-purple-600 bg-purple-100' : ''}
              ${cell === 'O' ? 'text-cyan-600 bg-cyan-100' : ''}
              ${!cell ? 'bg-slate-100/80' : ''}
            `}>
            {cell}
          </button>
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
