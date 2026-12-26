import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { useSecretGameSync, opponentHiddenCount } from './useSecretGameSync.js';
import { CardButton, SUIT_SYM } from './cardUi.jsx';

function parseState(room) {
  try {
    return JSON.parse(room.game_state || '{}');
  } catch {
    return {};
  }
}

export default function PanGame({ room, currentUser, onGameEnd }) {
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

  const play = async (card) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'play', { suit: card.suit, rank: card.rank });
      if (res?.room) setLive(res.room);
      if (res?.hand) setHand(res.hand);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="pan-game">
      <MotionScoreRow st={st} currentUserId={currentUser?.id} />
      <p className="text-center text-xs text-slate-600">
        Atut: <strong>{SUIT_SYM[st.trump] ?? st.trump}</strong>
        {' · '}Rozdanie {st.round} — 1 pkt za lewę w grze, wygrywa najmniej pkt (przegrana od 50 pkt w meczu)
      </p>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && <Badge className="bg-purple-500 text-white w-fit mx-auto">Twoja kolej</Badge>}
      {st.trick?.plays?.length > 0 && (
        <p className="text-xs text-center text-slate-500">
          Lewa: {st.trick.plays.map((p) => `${p.card.rank}${SUIT_SYM[p.card.suit]}`).join(' · ')}
        </p>
      )}
      <MotionHand hand={hand} busy={busy} finished={finished} myTurn={myTurn} onPlay={play} />
    </div>
  );
}

function MotionScoreRow({ st, currentUserId }) {
  return (
    <MotionWrap>
      {(st.players || []).map((p) => (
        <Badge key={p.id} className="bg-slate-100 text-slate-800">
          {p.name}: {st.scores?.[p.id] ?? 0} netPunktów · lewy: {st.trickCounts?.[p.id] ?? 0}
          {p.id !== currentUserId && opponentHiddenCount(st, p.id) != null && (
            <> · {opponentHiddenCount(st, p.id)} kart</>
          )}
        </Badge>
      ))}
    </MotionWrap>
  );
}

function MotionHand({ hand, busy, finished, myTurn, onPlay }) {
  return (
    <MotionWrap>
      {hand.map((c, i) => (
        <CardButton key={`${c.suit}-${c.rank}-${i}`} card={c} disabled={busy || finished || !myTurn} onClick={() => onPlay(c)} />
      ))}
    </MotionWrap>
  );
}

function MotionWrap({ children }) {
  return <div className="flex flex-wrap gap-2 justify-center">{children}</div>;
}