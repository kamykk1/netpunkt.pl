import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';

function parseState(room) {
  try { return JSON.parse(room.game_state || '{}'); } catch { return {}; }
}

export default function KulkiGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [power, setPower] = useState(5);
  const [lane, setLane] = useState(4);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const st = useMemo(() => parseState(live), [live.game_state]);
  const myTurn = live.current_turn === currentUser?.id;

  useEffect(() => {
    if (live.status !== 'finished' || settledRef.current) return;
    settledRef.current = true;
    onGameEnd?.(live.winner_id === currentUser?.id, !live.winner_id);
  }, [live.status, live.winner_id, currentUser?.id, onGameEnd]);

  const shoot = async () => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'kulki', { power, lane });
      if (res?.room) setLive(res.room);
      if (res?.hit != null) toast.message(res.hit ? `Trafienie +${res.points}` : 'Pudło');
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4 text-center">
      <div className="flex flex-wrap gap-2 justify-center">
        {(st.players || []).map((p) => (
          <Badge key={p.id}>{p.name}: {st.scores?.[p.id] ?? 0}/50</Badge>
        ))}
      </div>
      {live.status === 'active' && <TurnClock room={live} />}
      {myTurn && (
        <>
          <p className="text-sm">Moc {power} · Tor {lane}</p>
          <input type="range" min={1} max={10} value={power} onChange={(e) => setPower(+e.target.value)} className="w-full max-w-xs mx-auto" />
          <input type="range" min={1} max={8} value={lane} onChange={(e) => setLane(+e.target.value)} className="w-full max-w-xs mx-auto" />
          <Button disabled={busy} onClick={shoot}>Strzał</Button>
        </>
      )}
    </div>
  );
}