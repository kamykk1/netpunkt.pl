import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';
import { useSecretGameSync } from './useSecretGameSync.js';

const LABEL = { b: 'bambus', c: 'znak', d: 'kropka' };

function parseState(room) {
  try { return JSON.parse(room.game_state || '{}'); } catch { return {}; }
}

export default function MahjongGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  useSecretGameSync(room, live, setLive);
  const [hand, setHand] = useState([]);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const st = useMemo(() => parseState(live), [live.game_state]);
  const myTurn = live.current_turn === currentUser?.id;
  const e2eRig =
    typeof localStorage !== 'undefined' && localStorage.getItem('np_e2e_mahjong_rig') === '1';

  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => { if (r?.hand) setHand(r.hand); }).catch(() => {});
  }, [room.id, live.game_state]);

  useEffect(() => {
    if (live.status !== 'finished' || settledRef.current) return;
    settledRef.current = true;
    onGameEnd?.(live.winner_id === currentUser?.id, !live.winner_id);
  }, [live.status, live.winner_id, currentUser?.id, onGameEnd]);

  const call = async (mahjongAction, body = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'mahjong', { mahjongAction, ...body });
      if (res?.room) setLive(res.room);
      if (res?.hand) setHand(res.hand);
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4" data-testid="mahjong-game">
      <p className="text-center text-xs text-slate-500">Uproszczony mahjong: dobierz, odrzuć, złóż zwycięską rękę (4 trójki + para).</p>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && (
        <div className="flex justify-center gap-2 flex-wrap">
          <Button size="sm" disabled={busy} onClick={() => call('draw')}>Dobierz</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => call('win')}>Mam!</Button>
          {e2eRig && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              data-testid="mahjong-e2e-rig"
              onClick={() => call('rig_win_hand')}
            >
              E2E rig
            </Button>
          )}
        </div>
      )}
      <MotionHand hand={hand} busy={busy} myTurn={myTurn} onDiscard={(t) => call('discard', { suit: t.suit, rank: t.rank })} />
    </div>
  );
}

function MotionHand({ hand, busy, myTurn, onDiscard }) {
  return (
    <div className="flex flex-wrap gap-2 justify-center" data-testid="mahjong-hand">
      {hand.map((t, i) => (
        <Button key={i} size="sm" variant="outline" disabled={busy || !myTurn} onClick={() => onDiscard(t)}>
          {t.rank} {LABEL[t.suit] || t.suit}
        </Button>
      ))}
    </div>
  );
}