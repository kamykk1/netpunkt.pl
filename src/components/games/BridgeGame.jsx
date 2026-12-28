import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { useSecretGameSync } from './useSecretGameSync.js';
import { CardButton, SUIT_SYM } from './cardUi.jsx';

const STRAINS = [
  { id: 'c', label: '♣' },
  { id: 'd', label: '♦' },
  { id: 'h', label: '♥' },
  { id: 's', label: '♠' },
  { id: 'nt', label: 'NT' },
];

function parseState(room) {
  try {
    return JSON.parse(room.game_state || '{}');
  } catch {
    return {};
  }
}

function strainLabel(strain) {
  const m = STRAINS.find((s) => s.id === strain);
  return m ? m.label : strain;
}

export default function BridgeGame({ room, currentUser, onGameEnd }) {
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
  const auction = st.phase === 'auction';
  const myAuctionTurn = auction && st.players?.find((p) => p.seat === st.auctionSeat)?.id === currentUser?.id;
  const team = st.teams?.[currentUser?.id];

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
      const res = await gameAction(room.id, 'bridge', body);
      if (res?.room) setLive(res.room);
      if (res?.hand) setHand(res.hand);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const contract = st.contract;

  return (
    <div className="space-y-4" data-testid="bridge-game">
      <div className="flex flex-wrap justify-center gap-2">
        <Badge className="bg-indigo-100 text-indigo-800">Para A: {st.teamTricks?.[0] ?? 0} lew</Badge>
        <Badge className="bg-rose-100 text-rose-800">Para B: {st.teamTricks?.[1] ?? 0} lew</Badge>
        {team != null && <Badge variant="outline">Twoja para: {team === 0 ? 'A' : 'B'}</Badge>}
      </div>
      {auction && (
        <p className="text-center text-sm text-slate-600">
          Licytacja{st.highBid ? ` · najwyżej: ${st.highBid.level}${strainLabel(st.highBid.strain)}` : ''}
        </p>
      )}
      {contract && !auction && (
        <p className="text-center text-sm font-medium text-slate-800">
          Kontrakt: {contract.level}{strainLabel(contract.strain)} (cel: {6 + contract.level} lew)
        </p>
      )}
      {live.status === 'active' && <TurnClock room={live} />}
      {myAuctionTurn && !finished && (
        <MotionAuction busy={busy} onPass={() => call({ pass: true })} onBid={(level, strain) => call({ level, strain })} />
      )}
      {!auction && myTurn && !finished && <Badge className="bg-purple-500 text-white w-fit mx-auto">Twoja kolej</Badge>}
      {st.trick?.plays?.length > 0 && (
        <p className="text-xs text-center text-slate-500">
          Lewa: {st.trick.plays.map((p) => `${p.card.rank}${SUIT_SYM[p.card.suit]}`).join(' · ')}
        </p>
      )}
      {!auction && (
        <MotionHand hand={hand} busy={busy} finished={finished} myTurn={myTurn} onPlay={(c) => call({ suit: c.suit, rank: c.rank })} />
      )}
    </div>
  );
}

function MotionAuction({ busy, onPass, onBid }) {
  return (
    <div className="space-y-2">
      <div className="flex justify-center">
        <Button size="sm" variant="outline" disabled={busy} onClick={onPass}>Pas</Button>
      </div>
      <div className="flex flex-wrap gap-2 justify-center">
        {[1, 2, 3, 4, 5, 6, 7].flatMap((level) => STRAINS.map((s) => (
          <Button key={`${level}${s.id}`} size="sm" variant="secondary" disabled={busy} onClick={() => onBid(level, s.id)}>
            {level}{s.label}
          </Button>
        )))}
      </div>
    </div>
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