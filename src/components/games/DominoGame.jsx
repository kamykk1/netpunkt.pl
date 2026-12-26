import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import UserAvatar from '@/components/profile/UserAvatar.jsx';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { useSecretGameSync, opponentHiddenCount } from './useSecretGameSync.js';
import { playerLabel } from '@/lib/playerDisplay';

function parseState(room) {
  try {
    return JSON.parse(room.game_state || '{}');
  } catch {
    return {};
  }
}

const playerName = (u) => playerLabel(u, 'Gracz');

function tileLabel([a, b]) {
  return a === b ? `[${a}|${b}]` : `[${a}|${b}]`;
}

export default function DominoGame({ room, currentUser, opponent, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  useSecretGameSync(room, live, setLive);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const st = useMemo(() => parseState(live), [live.game_state]);
  const hand = st.hands?.[currentUser?.id] || [];
  const myScore = st.scores?.[currentUser?.id] ?? 0;
  const oppScore = st.scores?.[opponent?.id] ?? 0;
  const finished = live.status === 'finished';
  const won = finished && live.winner_id === currentUser?.id;
  const isDraw = finished && !live.winner_id;
  const myTurn = live.current_turn === currentUser?.id;

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(won, isDraw);
  }, [finished, won, isDraw]);

  const act = async (dominoAction, extra = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'move', { dominoAction, ...extra });
      setLive(res.room);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const endsLabel =
    st.left === null ? 'Zagraj pierwszą płytkę' : `Końce: ${st.left} | ${st.right}`;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-2 px-1">
        <div className="flex items-center gap-2">
          <UserAvatar user={currentUser} size="sm" />
          <div>
            <p className="text-slate-900 text-sm font-medium">{playerName(currentUser)}</p>
            <p className="text-orange-700 text-xs font-bold">{myScore} / 100 netPunktów</p>
          </div>
        </div>
        <p className="text-xs text-slate-500 text-center">{endsLabel}<br />W puli: {st.boneyard?.length ?? 0}</p>
        <div className="flex items-center gap-2 flex-row-reverse">
          <UserAvatar user={opponent} size="sm" />
          <p className="text-right">
            <span className="text-slate-900 text-sm font-medium block">{playerName(opponent)}</span>
            <span className="text-cyan-700 text-xs font-bold">
              {oppScore} / 100 netPunktów
              {opponentHiddenCount(st, opponent?.id) != null && (
                <span className="text-slate-500 font-normal"> · płytki: {opponentHiddenCount(st, opponent?.id)}</span>
              )}
            </span>
          </p>
        </div>
      </div>
      {myTurn && !finished && <Badge className="bg-orange-500 text-white">Twój ruch</Badge>}
      {live.status === 'active' && <TurnClock room={live} />}

      <div className="flex flex-wrap gap-2 justify-center min-h-[3rem]">
        {hand.map((tile, idx) => {
          const canLeft = st.left === null || tile[0] === st.left || tile[1] === st.left;
          const canRight = st.left === null || tile[0] === st.right || tile[1] === st.right;
          return (
            <div key={`${tile[0]}-${tile[1]}-${idx}`} className="flex flex-col gap-1">
              <span className="text-center text-xs font-mono bg-white border border-slate-300 rounded px-2 py-1">
                {tileLabel(tile)}
              </span>
              {myTurn && !finished && (
                <div className="flex gap-1">
                  {(st.left === null || canLeft) && (
                    <Button size="sm" variant="outline" disabled={busy} className="text-[10px] h-7 px-1"
                      onClick={() => act('play', { tileIndex: idx, end: 'left' })}>L</Button>
                  )}
                  {st.left !== null && canRight && (
                    <Button size="sm" variant="outline" disabled={busy} className="text-[10px] h-7 px-1"
                      onClick={() => act('play', { tileIndex: idx, end: 'right' })}>P</Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {myTurn && !finished && (
        <div className="flex gap-2 justify-center">
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => act('draw')}>Dobierz</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => act('pass')}>Pas</Button>
        </div>
      )}

      {finished && (
        <p className="text-center font-bold text-slate-900">
          {isDraw ? 'Remis!' : won ? 'Wygrałeś mecz domino!' : 'Mecz zakończony.'}
        </p>
      )}
    </div>
  );
}