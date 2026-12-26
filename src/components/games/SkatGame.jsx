import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { useSecretGameSync } from './useSecretGameSync.js';
import { CardButton, SUIT_SYM } from './cardUi.jsx';

const BIDS = [18, 20, 22, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50];
const TRUMPS = [
  { id: 'c', label: '♣' },
  { id: 'd', label: '♦' },
  { id: 'h', label: '♥' },
  { id: 's', label: '♠' },
];

function parseState(room) {
  try {
    return JSON.parse(room.game_state || '{}');
  } catch {
    return {};
  }
}

export default function SkatGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  useSecretGameSync(room, live, setLive);
  const [hand, setHand] = useState([]);
  const [skat, setSkat] = useState([]);
  const [buryPick, setBuryPick] = useState([]);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const st = useMemo(() => parseState(live), [live.game_state]);
  const finished = live.status === 'finished';
  const myTurn = live.current_turn === currentUser?.id;
  const bidding = st.phase === 'bid';
  const take = st.phase === 'take';
  const isDeclarer = st.declarerId === currentUser?.id;
  const myBidTurn = bidding && st.players?.find((p) => p.seat === st.bidSeat)?.id === currentUser?.id;

  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => {
      if (r?.hand) setHand(r.hand);
      if (r?.skat) setSkat(r.skat);
    }).catch(() => {});
  }, [room.id, live.game_state]);

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    const won = isDeclarer ? live.winner_id === currentUser?.id : live.winner_id !== st.declarerId;
    onGameEndRef.current?.(won, !live.winner_id);
  }, [finished, live.winner_id, currentUser?.id, isDeclarer, st.declarerId]);

  const call = async (body = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'skat', body);
      if (res?.room) setLive(res.room);
      if (res?.hand) setHand(res.hand);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleBury = (idx) => {
    setBuryPick((p) => {
      if (p.includes(idx)) return p.filter((i) => i !== idx);
      if (p.length >= 2) return p;
      return [...p, idx];
    });
  };

  const confirmTake = (trump) => {
    const bury = buryPick.map((i) => hand[i]).filter(Boolean);
    if (bury.length !== 2) {
      toast.error('Wybierz 2 karty do skatu.');
      return;
    }
    call({ trump, bury });
    setBuryPick([]);
  };

  return (
    <MotionShell>
      <p className="text-center text-xs text-slate-600">
        Faza: {st.phase}
        {st.highBid ? ` · licytacja: ${st.highBid}` : ''}
        {st.trump ? ` · atut: ${SUIT_SYM[st.trump]}` : ''}
      </p>
      {live.status === 'active' && <TurnClock room={live} />}
      {myBidTurn && !finished && (
        <MotionWrap>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => call({ pass: true })}>Pas</Button>
          {BIDS.filter((b) => b > (st.highBid || 0)).slice(0, 6).map((b) => (
            <Button key={b} size="sm" disabled={busy} onClick={() => call({ bid: b })}>{b}</Button>
          ))}
        </MotionWrap>
      )}
      {take && isDeclarer && !finished && (
        <MotionWrap>
          <p className="w-full text-center text-sm text-slate-600">Wybierz 2 karty do skatu, potem atut:</p>
          {TRUMPS.map((t) => (
            <Button key={t.id} size="sm" disabled={busy || buryPick.length !== 2} onClick={() => confirmTake(t.id)}>
              Atut {t.label}
            </Button>
          ))}
        </MotionWrap>
      )}
      {!bidding && !take && myTurn && !finished && <Badge className="bg-purple-500 text-white w-fit mx-auto">Twoja kolej</Badge>}
      {st.trick?.plays?.length > 0 && (
        <p className="text-xs text-center text-slate-500">
          Lewa: {st.trick.plays.map((p) => `${p.card.rank}${SUIT_SYM[p.card.suit]}`).join(' · ')}
        </p>
      )}
      <MotionHand
        hand={hand}
        buryPick={buryPick}
        take={take && isDeclarer}
        busy={busy}
        finished={finished}
        myTurn={myTurn && st.phase === 'play'}
        onToggleBury={toggleBury}
        onPlay={(c) => call({ suit: c.suit, rank: c.rank })}
      />
      {skat.length > 0 && take && isDeclarer && (
        <p className="text-xs text-center text-amber-700">Skat ({skat.length} karty w ręce po dobraniu)</p>
      )}
    </MotionShell>
  );
}

function MotionShell({ children }) {
  return <div className="space-y-4">{children}</div>;
}

function MotionHand({ hand, buryPick, take, busy, finished, myTurn, onToggleBury, onPlay }) {
  return (
    <MotionWrap>
      {hand.map((c, i) => (
        <CardButton
          key={`${c.suit}-${c.rank}-${i}`}
          card={c}
          selected={buryPick.includes(i)}
          disabled={busy || finished || (take ? false : !myTurn)}
          onClick={() => {
            if (take) onToggleBury(i);
            else onPlay(c);
          }}
        />
      ))}
    </MotionWrap>
  );
}

function MotionWrap({ children }) {
  return <div className="flex flex-wrap gap-2 justify-center items-center">{children}</div>;
}