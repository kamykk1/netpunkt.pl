import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { useSecretGameSync } from './useSecretGameSync.js';
import { CardButton, SUIT_SYM } from './cardUi.jsx';

function parseState(room) {
  try {
    return JSON.parse(room.game_state || '{}');
  } catch {
    return {};
  }
}

export default function RemikGinGame({ room, currentUser, opponent, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  useSecretGameSync(room, live, setLive);
  const [hand, setHand] = useState([]);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const st = useMemo(() => parseState(live), [live.game_state]);
  const finished = live.status === 'finished';
  const myTurn = live.current_turn === currentUser?.id;
  const oppId = opponent?.id ?? st.players?.find((p) => p.id !== currentUser?.id)?.id;

  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => {
      if (r?.hand) setHand(r.hand);
    }).catch(() => {});
  }, [room.id, live.game_state]);

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(live.winner_id === currentUser?.id, !live.winner_id);
  }, [finished, live.winner_id, currentUser?.id]);

  const call = async (remikAction, extra = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'remik_gin', { remikAction, ...extra });
      if (res?.room) setLive(res.room);
      if (res?.hand) setHand(res.hand);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const topDiscard = st.discard?.[st.discard.length - 1];

  return (
    <div className="space-y-4">
      <MotionScoreRow st={st} currentUser={currentUser} oppId={oppId} />
      <p className="text-center text-xs text-slate-500">
        Stos odrzuceń: {topDiscard ? `${topDiscard.rank}${SUIT_SYM[topDiscard.suit]}` : '—'}
        {' · '}Talia: {st.stock?.length ?? 0}
      </p>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && (
        <MotionActions busy={busy} onDrawStock={() => call('draw_stock')} onDrawDiscard={() => call('draw_discard')} onKnock={() => call('knock')} onGin={() => call('gin')} />
      )}
      {!myTurn && !finished && <Badge variant="outline" className="mx-auto block w-fit">Czekaj na turę</Badge>}
      <MotionHand hand={hand} busy={busy} finished={finished} myTurn={myTurn} onDiscard={(c) => call('discard', { suit: c.suit, rank: c.rank })} />
    </div>
  );
}

function MotionScoreRow({ st, currentUser, oppId }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Badge className="bg-teal-100 text-teal-800">Ty: {st.scores?.[currentUser?.id] ?? 0} netPunktów</Badge>
      <Badge className="bg-slate-100 text-slate-800">Rywal: {st.scores?.[oppId] ?? 0} netPunktów</Badge>
    </div>
  );
}

function MotionActions({ busy, onDrawStock, onDrawDiscard, onKnock, onGin }) {
  return (
    <MotionWrap>
      <Button size="sm" disabled={busy} onClick={onDrawStock}>Dobierz z talii</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={onDrawDiscard}>Weź ze stosu</Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={onKnock}>Knock</Button>
      <Button size="sm" className="bg-emerald-600" disabled={busy} onClick={onGin}>Gin</Button>
    </MotionWrap>
  );
}

function MotionHand({ hand, busy, finished, myTurn, onDiscard }) {
  return (
    <MotionWrap>
      {hand.map((c, i) => (
        <CardButton key={`${c.suit}-${c.rank}-${i}`} card={c} disabled={busy || finished || !myTurn} onClick={() => onDiscard(c)} />
      ))}
      {myTurn && !finished && <p className="w-full text-center text-[10px] text-slate-400">Po dobraniu: odrzuć kartę lub knock / gin</p>}
    </MotionWrap>
  );
}

function MotionWrap({ children }) {
  return <div className="flex flex-wrap gap-2 justify-center items-center">{children}</div>;
}