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

export default function KanastaGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  useSecretGameSync(room, live, setLive);
  const [hand, setHand] = useState([]);
  const [busy, setBusy] = useState(false);
  const [meldPick, setMeldPick] = useState([]);
  const [meldMode, setMeldMode] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const st = useMemo(() => parseState(live), [live.game_state]);
  const finished = live.status === 'finished';
  const myTurn = live.current_turn === currentUser?.id;
  const team = st.teams?.[currentUser?.id] ?? 0;

  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => {
      if (r?.hand) setHand(r.hand);
    }).catch(() => {});
  }, [room.id, live.game_state]);

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    const won = st.players?.some((p) => p.id === live.winner_id && st.teams?.[p.id] === team);
    onGameEndRef.current?.(won, !live.winner_id);
  }, [finished, live.winner_id, currentUser?.id, team, st.players, st.teams]);

  const call = async (body = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'kanasta', body);
      if (res?.room) setLive(res.room);
      if (res?.hand) setHand(res.hand);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleMeld = (idx) => {
    setMeldPick((prev) => (prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]));
  };

  const submitMeld = () => {
    const cards = meldPick.map((i) => hand[i]).filter(Boolean);
    if (cards.length < 3) {
      toast.error('Wybierz co najmniej 3 karty tej samej rangi.');
      return;
    }
    const rank = cards[0].rank;
    if (!cards.every((c) => c.rank === rank)) {
      toast.error('Meld musi być jednej rangi.');
      return;
    }
    call({ kanastaAction: 'meld', rank, cards });
    setMeldPick([]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-center gap-2">
        <Badge className="bg-emerald-100 text-emerald-800">Para A: {st.teamScores?.[0] ?? 0} netPunktów</Badge>
        <Badge className="bg-teal-100 text-teal-800">Para B: {st.teamScores?.[1] ?? 0} netPunktów</Badge>
      </div>
      {st.discardTop && (
        <p className="text-center text-xs text-slate-500">
          Stos odrzuceń: {st.discardTop.rank}{SUIT_SYM[st.discardTop.suit]} · talia: {st.stock?.length ?? 0}
        </p>
      )}
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && <Badge className="bg-purple-500 text-white">Twoja kolej</Badge>}
      {myTurn && !finished && (
        <MotionActions
          busy={busy}
          meldMode={meldMode}
          onToggleMeldMode={() => { setMeldMode((m) => !m); setMeldPick([]); }}
          onDraw={() => call({ kanastaAction: 'draw_stock' })}
          onMeld={submitMeld}
          meldCount={meldPick.length}
        />
      )}
      <MotionHand
        hand={hand}
        meldPick={meldPick}
        meldMode={meldMode}
        busy={busy}
        finished={finished}
        myTurn={myTurn}
        onToggleMeld={toggleMeld}
        onDiscard={(c) => call({ kanastaAction: 'discard', suit: c.suit, rank: c.rank })}
      />
    </div>
  );
}

function MotionActions({ busy, meldMode, onToggleMeldMode, onDraw, onMeld, meldCount }) {
  return (
    <MotionWrap>
      <Button size="sm" disabled={busy} onClick={onDraw}>Dobierz z talii</Button>
      <Button size="sm" variant={meldMode ? 'default' : 'outline'} disabled={busy} onClick={onToggleMeldMode}>
        {meldMode ? 'Anuluj meld' : 'Tryb meld'}
      </Button>
      {meldMode && (
        <Button size="sm" variant="secondary" disabled={busy || meldCount < 3} onClick={onMeld}>
          Złóż meld ({meldCount})
        </Button>
      )}
    </MotionWrap>
  );
}

function MotionHand({ hand, meldPick, meldMode, busy, finished, myTurn, onToggleMeld, onDiscard }) {
  return (
    <MotionWrap>
      {hand.map((c, i) => (
        <CardButton
          key={`${c.suit}-${c.rank}-${i}`}
          card={c}
          selected={meldPick.includes(i)}
          disabled={busy || finished || !myTurn}
          onClick={() => {
            if (meldMode) onToggleMeld(i);
            else onDiscard(c);
          }}
        />
      ))}
      {myTurn && !finished && (
        <p className="w-full text-center text-[10px] text-slate-400">
          {meldMode ? 'Zaznacz karty tej samej rangi, potem „Złóż meld”' : 'Klik kartę, aby ją odrzucić na koniec tury'}
        </p>
      )}
    </MotionWrap>
  );
}

function MotionWrap({ children }) {
  return <MotionFlex>{children}</MotionFlex>;
}

function MotionFlex({ children }) {
  return <MotionDiv>{children}</MotionDiv>;
}

function MotionDiv({ children }) {
  return (
    <div className="flex flex-wrap gap-2 justify-center items-center">
      {children}
    </div>
  );
}