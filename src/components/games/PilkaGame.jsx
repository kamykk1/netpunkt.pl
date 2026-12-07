import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';

const DIRS = [
  { id: 'left', label: 'Lewo' },
  { id: 'center', label: 'Środek' },
  { id: 'right', label: 'Prawo' },
];

function parseState(room) {
  try { return JSON.parse(room.game_state || '{}'); } catch { return {}; }
}

export default function PilkaGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const st = useMemo(() => parseState(live), [live.game_state]);
  const uid = currentUser?.id;
  const shooting = st.phase === 'shoot' && st.shooterId === uid;
  const saving = st.phase === 'save' && st.keeperId === uid;

  useEffect(() => {
    if (live.status !== 'finished' || settledRef.current) return;
    settledRef.current = true;
    const team = st.teams?.[uid];
    const won = st.players?.some((p) => p.id === live.winner_id && st.teams?.[p.id] === team);
    onGameEnd?.(won, !live.winner_id);
  }, [live.status, live.winner_id, uid, st.teams, st.players, onGameEnd]);

  const act = async (pilkaAction, extra = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'pilka', { pilkaAction, ...extra });
      if (res?.room) setLive(res.room);
      if (res?.goal != null) toast.message(res.goal ? 'Gol!' : 'Obronione');
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4 text-center">
      <Badge>Para A {st.score?.[0] ?? 0} : {st.score?.[1] ?? 0} Para B</Badge>
      {live.status === 'active' && <TurnClock room={live} />}
      {shooting && (
        <motionDirs label="Strzał" busy={busy} onPick={(d) => act('shoot', { shootDir: d })} />
      )}
      {saving && (
        <motionDirs label="Obrona" busy={busy} onPick={(d) => act('save', { saveDir: d })} />
      )}
    </div>
  );
}

function motionDirs({ label, busy, onPick }) {
  return (
    <div>
      <p className="text-sm mb-2">{label}</p>
      <div className="flex justify-center gap-2">
        {DIRS.map((d) => (
          <Button key={d.id} size="sm" disabled={busy} onClick={() => onPick(d.id)}>{d.label}</Button>
        ))}
      </div>
    </div>
  );
}