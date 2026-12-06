import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';

function parseState(room) {
  try {
    return JSON.parse(room.game_state || '{}');
  } catch {
    return {};
  }
}

export default function TryktrakGame({ room, currentUser, opponent, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const st = useMemo(() => parseState(live), [live.game_state]);
  const finished = live.status === 'finished';
  const myTurn = live.current_turn === currentUser?.id;
  const players = st.players || [];
  const myIdx = players.findIndex((p) => p.id === currentUser?.id);
  const dist = st.distance || [0, 0];

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(live.winner_id === currentUser?.id, !live.winner_id);
  }, [finished, live.winner_id, currentUser?.id]);

  const roll = async () => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'tryktrak', { tryktrakAction: 'roll' });
      if (res?.room) setLive(res.room);
      if (res?.roll) toast.success(`Wypadło: ${res.roll.join(' + ')} → ${res.steps} pól`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <motionScoreRow players={players} dist={dist} myIdx={myIdx} opponent={opponent} />
      {st.lastRoll && (
        <p className="text-center text-sm text-slate-600">
          Ostatni rzut: {st.lastRoll[0]} i {st.lastRoll[1]}
        </p>
      )}
      <p className="text-center text-xs text-slate-500">
        Uproszczony wyścig do 100 pól · para (double) = czterokrotność sumy oczek
      </p>
      <motionBar dist={dist} />
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && (
        <Button className="mx-auto block" size="sm" disabled={busy} onClick={roll}>
          Rzuć kośćmi
        </Button>
      )}
    </div>
  );
}

function motionScoreRow({ players, dist, myIdx, opponent }) {
  const a = players[0]?.name ?? 'A';
  const b = players[1]?.name ?? opponent?.game_nick ?? 'B';
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Badge className="bg-amber-100 text-amber-900">{a}: {dist[0]}/100</Badge>
      <Badge className="bg-yellow-100 text-yellow-900">{b}: {dist[1]}/100</Badge>
      {myIdx >= 0 && <Badge variant="outline">Ty: gracz {myIdx + 1}</Badge>}
    </div>
  );
}

function motionBar({ dist }) {
  const pct = (n) => Math.min(100, Math.max(0, n));
  return (
    <div className="space-y-2 px-4">
      <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
        <div className="h-full bg-amber-500 transition-all" style={{ width: `${pct(dist[0])}%` }} />
      </div>
      <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
        <div className="h-full bg-orange-600 transition-all" style={{ width: `${pct(dist[1])}%` }} />
      </div>
    </div>
  );
}