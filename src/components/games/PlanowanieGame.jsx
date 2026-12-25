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

export default function PlanowanieGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [meta, setMeta] = useState({});
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const st = useMemo(() => parseState(live), [live.game_state]);
  const finished = live.status === 'finished';
  const myTurn = live.current_turn === currentUser?.id;
  const res = meta.resources ?? st.resources?.[currentUser?.id] ?? {};
  const actionsLeft = meta.actionsLeft ?? st.actionsLeft ?? 0;

  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => {
      if (r) setMeta(r);
    }).catch(() => {});
  }, [room.id, live.game_state]);

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(live.winner_id === currentUser?.id, !live.winner_id);
  }, [finished, live.winner_id, currentUser?.id]);

  const call = async (planowanieAction, body = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'planowanie', { planowanieAction, ...body });
      if (res?.room) setLive(res.room);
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
      <MotionPoints st={st} players={st.players} uid={currentUser?.id} />
      <p className="text-center text-sm text-slate-700">
        Drewno {res.wood ?? 0} · Złoto {res.gold ?? 0} · Kamień {res.stone ?? 0}
        {' · '}Akcje: {actionsLeft}/2
      </p>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && (
        <MotionActions busy={busy} onGather={(r) => call('gather', { resource: r })} onBuild={() => call('build')} onEnd={() => call('end_turn')} />
      )}
      <p className="text-xs text-center text-slate-500">
        Start tury +1 każdego surowca · Zbierz +2 wybranego · Budowa (2/1/1) = 3 netpunktów · Cel 20 netpunktów
      </p>
    </div>
  );
}

function MotionPoints({ st, players, uid }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {(players || []).map((p) => (
        <Badge key={p.id} className={p.id === uid ? 'bg-cyan-200 text-cyan-900' : 'bg-slate-100 text-slate-800'}>
          {p.name}: {st.points?.[p.id] ?? 0} netpunktów
        </Badge>
      ))}
    </div>
  );
}

function MotionActions({ busy, onGather, onBuild, onEnd }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Button size="sm" variant="outline" disabled={busy} onClick={() => onGather('wood')}>+2 drewno</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => onGather('gold')}>+2 złoto</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => onGather('stone')}>+2 kamień</Button>
      <Button size="sm" disabled={busy} onClick={onBuild}>Budowa</Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={onEnd}>Koniec tury</Button>
    </div>
  );
}