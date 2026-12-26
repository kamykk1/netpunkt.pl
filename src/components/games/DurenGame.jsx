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

export default function DurenGame({ room, currentUser, opponent, onGameEnd }) {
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
  const isAttacker = st.attackerId === currentUser?.id;
  const isDefender = st.defenderId === currentUser?.id;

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
      const res = await gameAction(room.id, 'duren', body);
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
      <div className="text-center text-xs text-slate-600">
        Atut: <strong className="text-amber-700">{st.trumpCard?.rank}{SUIT_SYM[st.trumpCard?.suit]}</strong>
        {' · '}Runda: {isAttacker ? 'atakujesz' : isDefender ? 'bronisz' : '—'}
        {' · '}Talia: {st.stock?.length ?? 0}
      </div>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && !finished && <Badge className="bg-purple-500 text-white">Twoja kolej</Badge>}

      <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
        <p className="text-xs font-semibold text-slate-500 uppercase">Stół</p>
        {(st.table || []).length === 0 ? (
          <p className="text-sm text-slate-400">Brak kart na stole</p>
        ) : (
          st.table.map((pair, i) => (
            <div key={i} className="flex gap-3 text-sm">
              <span>A: {pair.attack?.rank}{SUIT_SYM[pair.attack?.suit]}</span>
              <span>D: {pair.defense ? `${pair.defense.rank}${SUIT_SYM[pair.defense.suit]}` : '—'}</span>
            </div>
          ))
        )}
      </div>

      <div className="flex flex-wrap gap-2 justify-center">
        {hand.map((c, i) => (
          <CardButton
            key={`${c.suit}-${c.rank}-${i}`}
            card={c}
            disabled={!myTurn || busy || finished}
            onClick={() => {
              if (isDefender && (st.phase === 'defend' || st.phase === 'attack')) {
                call({ durenAction: 'defend', suit: c.suit, rank: c.rank, tableIndex: st.table?.findIndex((p) => !p.defense) });
              } else if (isAttacker) {
                call({ durenAction: 'attack', suit: c.suit, rank: c.rank });
              }
            }}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-2 justify-center">
        {isDefender && myTurn && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => call({ durenAction: 'take' })}>
            Zabierz karty
          </Button>
        )}
        {isAttacker && myTurn && st.phase === 'throw' && (
          <Button size="sm" className="bg-emerald-600 text-white" disabled={busy} onClick={() => call({ durenAction: 'done_throw' })}>
            Koniec ataku
          </Button>
        )}
      </div>

      <p className="text-xs text-center text-slate-500">
        {opponent?.game_nick || opponent?.display_name || 'Przeciwnik'}: {st.handCounts?.[opponent?.id] ?? '?'} kart
      </p>
    </div>
  );
}