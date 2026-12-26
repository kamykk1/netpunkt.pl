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

export default function Game358Game({ room, currentUser, onGameEnd }) {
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
  const myContract = st.contracts?.[currentUser?.id];
  const myTricks = st.tricksWon?.[currentUser?.id] ?? 0;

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
      const res = await gameAction(room.id, 'game358', { suit: card.suit, rank: card.rank });
      if (res?.room) setLive(res.room);
      if (res?.hand) setHand(res.hand);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="game358-game">
      <p className="text-center text-xs text-slate-600">
        Atut: <strong>{SUIT_SYM[st.trump] ?? st.trump}</strong>
        {' · '}Twój kontrakt: <strong>{myContract}</strong> lew ({myTricks}/{myContract})
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {(st.players || []).map((p) => (
          <Badge key={p.id} className="bg-slate-100 text-slate-800">
            {p.name}: {st.scores?.[p.id] ?? 0} pkt · {st.tricksWon?.[p.id] ?? 0}/{st.contracts?.[p.id]} lew
            {p.id !== currentUser?.id && opponentHiddenCount(st, p.id) != null && (
              <> · {opponentHiddenCount(st, p.id)} kart</>
            )}
          </Badge>
        ))}
      </div>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && <Badge className="bg-purple-500 text-white">Twoja kolej</Badge>}
      {st.trick?.plays?.length > 0 && (
        <p className="text-xs text-center text-slate-500">
          Lewa: {st.trick.plays.map((p) => `${p.card.rank}${SUIT_SYM[p.card.suit]}`).join(' · ')}
        </p>
      )}
      <div className="flex flex-wrap gap-2 justify-center">
        {hand.map((c, i) => (
          <CardButton
            key={`${c.suit}-${c.rank}-${i}`}
            card={c}
            disabled={busy || finished || !myTurn}
            onClick={() => play(c)}
          />
        ))}
      </div>
    </div>
  );
}