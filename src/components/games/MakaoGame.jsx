import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

export default function MakaoGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  useSecretGameSync(room, live, setLive);
  const [hand, setHand] = useState([]);
  const [busy, setBusy] = useState(false);
  const [declared, setDeclared] = useState(false);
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

  const call = async (body = {}) => {
    setBusy(true);
    try {
      const payload = { ...body, declaredMakao: declared };
      const res = await gameAction(room.id, 'makao', payload);
      if (res?.room) setLive(res.room);
      if (res?.hand) setHand(res.hand);
      setDeclared(false);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="makao-game">
      <div className="text-center text-sm text-slate-600">
        Wierzch stosu:{' '}
        <strong className="text-lg">
          {st.discardTop?.rank}{SUIT_SYM[st.discardTop?.suit]}
        </strong>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {(st.players || []).map((p) => (
          <Badge key={p.id} className="bg-slate-100 text-slate-800">
            {p.name}: {p.id === currentUser?.id ? hand.length : (opponentHiddenCount(st, p.id) ?? '?')} kart
          </Badge>
        ))}
      </div>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && <Badge className="bg-purple-500 text-white">Twoja kolej</Badge>}

      <div className="flex flex-wrap gap-2 justify-center">
        {hand.map((c, i) => (
          <CardButton
            key={`${c.suit}-${c.rank}-${i}`}
            card={c}
            disabled={!myTurn || busy || finished}
            onClick={() => call({ makaoAction: 'play', suit: c.suit, rank: c.rank })}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-2 justify-center">
        <Button size="sm" variant="outline" disabled={!myTurn || busy} onClick={() => call({ makaoAction: 'draw' })}>
          Dobierz kartę
        </Button>
        {hand.length === 1 && myTurn && (
          <Button size="sm" className="bg-amber-600 text-white" onClick={() => { setDeclared(true); call({ makaoAction: 'declare_makao' }); }}>
            Makao!
          </Button>
        )}
      </div>
    </div>
  );
}