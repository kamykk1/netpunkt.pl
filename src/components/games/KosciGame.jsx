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

export default function KosciGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [meta, setMeta] = useState({});
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const st = useMemo(() => parseState(live), [live.game_state]);
  const finished = live.status === 'finished';
  const myTurn = live.current_turn === currentUser?.id;
  const dice = meta.dice?.length ? meta.dice : st.dice;

  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => {
      if (r) setMeta((m) => ({ ...m, ...r }));
    }).catch(() => {});
  }, [room.id, live.game_state]);

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(live.winner_id === currentUser?.id, !live.winner_id);
  }, [finished, live.winner_id, currentUser?.id]);

  const call = async (kosciAction) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'kosci', { kosciAction });
      if (res?.room) setLive(res.room);
      if (res?.farkle) toast.message('Farkle — tracisz punkty tury');
      const refresh = await gameAction(room.id, 'my_hand');
      if (refresh) setMeta(refresh);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <MotionScoreRow st={st} players={st.players} />
      <p className="text-center text-xs text-slate-600">
        Tura: {st.turnScore ?? 0} netpunktów · rzuty w turze: {st.rollsLeft ?? 3} · cel: 10 000
      </p>
      {dice?.length > 0 && (
        <div className="flex justify-center gap-2">
          {dice.map((d, i) => (
            <span key={i} className="w-10 h-10 rounded-lg bg-white border border-slate-300 flex items-center justify-center font-bold text-lg">
              {d}
            </span>
          ))}
        </div>
      )}
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && (
        <div className="flex justify-center gap-2">
          <Button size="sm" disabled={busy} onClick={() => call('roll')}>Rzuć 5 kośćmi</Button>
          <Button size="sm" variant="secondary" disabled={busy || !(st.turnScore > 0)} onClick={() => call('bank')}>
            Zbankuj
          </Button>
        </div>
      )}
    </div>
  );
}

function MotionScoreRow({ st, players }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {(players || []).map((p) => (
        <Badge key={p.id} className="bg-orange-100 text-orange-900">
          {p.name}: {(st.scores?.[p.id] ?? 0).toLocaleString()} netpunktów
        </Badge>
      ))}
    </div>
  );
}