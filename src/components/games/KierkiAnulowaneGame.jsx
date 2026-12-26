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

export default function KierkiAnulowaneGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  useSecretGameSync(room, live, setLive);
  const [hand, setHand] = useState([]);
  const [passPick, setPassPick] = useState([]);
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

  const call = async (action, body = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, action, body);
      if (res?.room) setLive(res.room);
      if (res?.hand) setHand(res.hand);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const togglePass = (idx) => {
    setPassPick((p) => {
      if (p.includes(idx)) return p.filter((i) => i !== idx);
      if (p.length >= 3) return p;
      return [...p, idx];
    });
  };

  const submitPass = () => {
    const cards = passPick.map((i) => hand[i]).filter(Boolean);
    if (cards.length !== 3) {
      toast.error('Wybierz 3 karty.');
      return;
    }
    call('kierki_anulowane', { cards });
    setPassPick([]);
  };

  return (
    <div className="space-y-4">
      <MotionScoreRow st={st} />
      <p className="text-center text-xs text-slate-500">
        Runda {st.round} · {st.phase === 'pass' ? `Przekaż 3 karty (${st.passDir})` : 'Lewy'}
        {st.heartsBroken ? ' · Kier pękł' : ''}
        {' · '}Lewy 0 netPunktów nie liczą się; runda anulowana, gdy każdy wziął lewę
      </p>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && <Badge className="bg-purple-500 text-white">Twoja kolej</Badge>}
      {st.phase === 'pass' && !st.passed?.[currentUser?.id] && (
        <div className="text-center">
          <Button size="sm" disabled={busy || passPick.length !== 3} onClick={submitPass}>
            Przekaż wybrane 3 karty
          </Button>
        </div>
      )}
      <MotionHand
        hand={hand}
        passPick={passPick}
        busy={busy}
        finished={finished}
        myTurn={myTurn}
        phase={st.phase}
        onPassToggle={togglePass}
        onPlay={(c) => call('play', { suit: c.suit, rank: c.rank })}
      />
      {st.trick?.plays?.length > 0 && (
        <p className="text-xs text-center text-slate-500">
          Lewa: {st.trick.plays.map((p) => `${p.card.rank}${SUIT_SYM[p.card.suit]}`).join(' · ')}
        </p>
      )}
    </div>
  );
}

function MotionScoreRow({ st }) {
  return (
    <MotionWrap>
      {(st.players || []).map((p) => (
        <Badge key={p.id} className="bg-slate-100 text-slate-800">
          {p.name}: {st.scores?.[p.id] ?? 0} netPunktów · lewy: {st.tricksTaken?.[p.id] ?? 0}
        </Badge>
      ))}
    </MotionWrap>
  );
}

function MotionHand({ hand, passPick, busy, finished, myTurn, phase, onPassToggle, onPlay }) {
  return (
    <MotionWrap>
      {hand.map((c, i) => (
        <CardButton
          key={`${c.suit}-${c.rank}-${i}`}
          card={c}
          selected={passPick.includes(i)}
          disabled={busy || finished || (phase === 'pass' ? false : !myTurn)}
          onClick={() => {
            if (phase === 'pass') onPassToggle(i);
            else onPlay(c);
          }}
        />
      ))}
    </MotionWrap>
  );
}

function MotionWrap({ children }) {
  return <div className="flex flex-wrap gap-2 justify-center">{children}</div>;
}