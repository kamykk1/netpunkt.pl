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

export default function PikiGame({ room, currentUser, onGameEnd }) {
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
  const bidding = st.phase === 'bid';
  const myBidTurn = bidding && st.players?.find((p) => p.seat === st.bidSeat)?.id === currentUser?.id;
  const team = st.teams?.[currentUser?.id];

  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => {
      if (r?.hand) setHand(r.hand);
    }).catch(() => {});
  }, [room.id, live.game_state]);

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    const won = team != null && st.players?.some((p) => p.id === live.winner_id && st.teams?.[p.id] === team);
    onGameEndRef.current?.(won, !live.winner_id);
  }, [finished, live.winner_id, currentUser?.id, team, st.players, st.teams]);

  const call = async (body = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'piki', body);
      if (res?.room) setLive(res.room);
      if (res?.hand) setHand(res.hand);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <MotionScoreRow team0={st.teamScores?.[0] ?? 0} team1={st.teamScores?.[1] ?? 0} tricks={st.teamTricks} />
      {live.status === 'active' && <TurnClock room={live} />}
      {bidding && (
        <p className="text-center text-sm text-slate-600">
          Licytacja lew (0–13){myBidTurn ? ' — podaj stawkę' : ''}
        </p>
      )}
      {myBidTurn && !finished && (
        <div className="flex flex-wrap justify-center gap-2">
          {Array.from({ length: 14 }, (_, i) => i).map((n) => (
            <Button key={n} size="sm" variant="outline" disabled={busy} onClick={() => call({ amount: n })}>
              {n}
            </Button>
          ))}
        </div>
      )}
      {!bidding && myTurn && !finished && <Badge className="bg-purple-500 text-white">Twoja kolej</Badge>}
      {st.trick?.plays?.length > 0 && (
        <p className="text-xs text-center text-slate-500">
          Lewa: {st.trick.plays.map((p) => `${p.card.rank}${SUIT_SYM[p.card.suit]}`).join(' · ')}
          {st.spadesBroken ? ' · piki otwarte' : ''}
        </p>
      )}
      {!bidding && (
        <div className="flex flex-wrap gap-2 justify-center">
          {hand.map((c, i) => (
            <CardButton
              key={`${c.suit}-${c.rank}-${i}`}
              card={c}
              disabled={busy || finished || !myTurn}
              onClick={() => call({ suit: c.suit, rank: c.rank })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function MotionScoreRow({ team0, team1, tricks }) {
  return (
    <MotionWrap>
      <Badge className="bg-indigo-100 text-indigo-800">Para A: {team0} netPunktów · lewy: {tricks?.[0] ?? 0}</Badge>
      <Badge className="bg-rose-100 text-rose-800">Para B: {team1} netPunktów · lewy: {tricks?.[1] ?? 0}</Badge>
    </MotionWrap>
  );
}

function MotionWrap({ children }) {
  return <div className="flex flex-wrap justify-center gap-2">{children}</div>;
}