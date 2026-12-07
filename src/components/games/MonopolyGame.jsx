import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';

function parseState(room) {
  try { return JSON.parse(room.game_state || '{}'); } catch { return {}; }
}

export default function MonopolyGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [meta, setMeta] = useState({});
  const [canBuy, setCanBuy] = useState(false);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const st = useMemo(() => parseState(live), [live.game_state]);
  const myTurn = live.current_turn === currentUser?.id;

  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => { if (r) setMeta(r); }).catch(() => {});
  }, [room.id, live.game_state]);

  useEffect(() => {
    if (live.status !== 'finished' || settledRef.current) return;
    settledRef.current = true;
    onGameEnd?.(live.winner_id === currentUser?.id, !live.winner_id);
  }, [live.status, live.winner_id, currentUser?.id, onGameEnd]);

  const call = async (monopolyAction) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'monopoly', { monopolyAction });
      if (res?.room) setLive(res.room);
      if (res?.canBuy != null) setCanBuy(!!res.canBuy);
      if (monopolyAction === 'end_turn') setCanBuy(false);
      const refresh = await gameAction(room.id, 'my_hand');
      if (refresh) setMeta(refresh);
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <Badge className="mx-auto block w-fit">Gotówka: {meta.cash ?? st.cash?.[currentUser?.id]} zł</Badge>
      <p className="text-center text-xs">Pozycja na planszy: {meta.pos ?? st.pos?.[currentUser?.id]}</p>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && (
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" disabled={busy} onClick={() => call('roll')}>Rzuć kośćmi</Button>
          {canBuy && <Button size="sm" variant="secondary" disabled={busy} onClick={() => call('buy')}>Kup pole</Button>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => call('end_turn')}>Koniec tury</Button>
        </div>
      )}
      <ul className="text-xs text-slate-600 max-h-32 overflow-auto">
        {(meta.board || []).map((c) => (
          <li key={c.i}>{c.i}: {c.kind === 'prop' ? `${c.name} (${c.price})` : c.name}{c.owner ? ` — ${c.owner.slice(0, 6)}` : ''}</li>
        ))}
      </ul>
    </div>
  );
}