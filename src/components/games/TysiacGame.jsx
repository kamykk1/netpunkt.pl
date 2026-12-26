import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { useSecretGameSync } from './useSecretGameSync.js';

const SUIT_SYM = { h: '♥', d: '♦', c: '♣', s: '♠' };

function parseState(room) {
  try {
    return JSON.parse(room.game_state || '{}');
  } catch {
    return {};
  }
}

export default function TysiacGame({ room, currentUser, opponent, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  useSecretGameSync(room, live, setLive);
  const [busy, setBusy] = useState(false);
  const [bidAmount, setBidAmount] = useState('100');
  const [pickDiscard, setPickDiscard] = useState([]);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const st = useMemo(() => parseState(live), [live.game_state]);
  const hand = st.hands?.[currentUser?.id] || [];
  const players = st.players || [];
  const finished = live.status === 'finished';
  const won = finished && live.winner_id === currentUser?.id;
  const isDraw = finished && !live.winner_id;
  const myTurn = live.current_turn === currentUser?.id;

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(won, isDraw);
  }, [finished, won, isDraw]);

  const call = async (action, body = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, action, body);
      setLive(res.room);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleDiscard = (idx) => {
    setPickDiscard((p) => {
      if (p.includes(idx)) return p.filter((i) => i !== idx);
      if (p.length >= 3) return p;
      return [...p, idx];
    });
  };

  const canPlayCard =
    (st.phase === 'play' && myTurn) ||
    (st.phase === 'take' && myTurn && st.highBidder === currentUser?.id);

  return (
    <div className="space-y-4">
      <div className="text-center text-xs text-slate-500">
        Atut: <strong className="text-red-600">{st.trump?.rank}{SUIT_SYM[st.trump?.suit]}</strong>
        {' · '}Faza: {st.phase}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {players.map((p) => (
          <Badge key={p.id} className="bg-slate-100 text-slate-800">
            {p.name}: {st.totalScores?.[p.id] ?? 0} netPunktów
          </Badge>
        ))}
      </div>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && <Badge className="bg-purple-500 text-white">Twoja kolej</Badge>}

      {st.phase === 'bidding' && myTurn && (
        <div className="flex flex-wrap gap-2 justify-center items-center">
          <Button size="sm" disabled={busy} onClick={() => call('bid', { pass: true })}>Pas</Button>
          <Input className="w-20 h-9" value={bidAmount} onChange={(e) => setBidAmount(e.target.value)} />
          <Button size="sm" disabled={busy} onClick={() => call('bid', { amount: parseInt(bidAmount, 10) || 100 })}>
            Licytuj
          </Button>
        </div>
      )}

      {st.phase === 'take' && myTurn && st.highBidder === currentUser?.id && (
        <div className="text-center space-y-2">
          <p className="text-sm text-slate-600">Wybierz 3 karty do złożenia po wzięciu kity</p>
          <Button size="sm" disabled={busy || pickDiscard.length !== 3}
            onClick={() => call('take', { discard: pickDiscard })}>
            Zatwierdź złożenie
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-2 justify-center">
        {hand.map((c, i) => (
          <button
            key={`${c.suit}-${c.rank}-${i}`}
            type="button"
            disabled={!canPlayCard || busy}
            onClick={() => {
              if (st.phase === 'take') toggleDiscard(i);
              else call('play', { rank: c.rank, suit: c.suit });
            }}
            className={`min-w-[44px] rounded-lg border px-2 py-1.5 text-sm font-semibold
              ${pickDiscard.includes(i) ? 'ring-2 ring-purple-500' : 'bg-white border-slate-300'}
              ${canPlayCard ? 'hover:bg-purple-50' : 'opacity-60'}`}
          >
            {c.rank}{SUIT_SYM[c.suit] || c.suit}
          </button>
        ))}
      </div>

      {st.trick?.plays?.length > 0 && (
        <p className="text-xs text-center text-slate-500">
          Bieżąca lewa: {st.trick.plays.map((p) => `${p.card.rank}${SUIT_SYM[p.card.suit]}`).join(' · ')}
        </p>
      )}

      {finished && (
        <p className="text-center font-bold">{won ? 'Wygrałeś tysiąca!' : 'Koniec gry.'}</p>
      )}
    </div>
  );
}