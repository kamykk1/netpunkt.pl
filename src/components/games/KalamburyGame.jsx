import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';

function parseState(room) {
  try { return JSON.parse(room.game_state || '{}'); } catch { return {}; }
}

export default function KalamburyGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [guess, setGuess] = useState('');
  const [secret, setSecret] = useState(null);
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;
  const st = useMemo(() => parseState(live), [live.game_state]);
  const isPerformer = st.performerId === currentUser?.id;

  useEffect(() => {
    if (isPerformer) {
      gameAction(room.id, 'kalambury_secret').then((r) => setSecret(r?.secretWord ?? null)).catch(() => {});
    } else setSecret(null);
  }, [room.id, live.game_state, isPerformer]);

  useEffect(() => {
    if (live.status !== 'finished' || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(live.winner_id === currentUser?.id, !live.winner_id);
  }, [live.status, live.winner_id, currentUser?.id]);

  const call = async (kalamburyAction, body = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'kalambury', { kalamburyAction, ...body });
      if (res?.room) setLive(res.room);
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 justify-center">
        {(st.players || []).map((p) => (
          <Badge key={p.id} className="bg-pink-100 text-pink-900">{p.name}: {st.scores?.[p.id] ?? 0}</Badge>
        ))}
      </div>
      {isPerformer && secret && <Badge className="bg-amber-100 text-amber-950 w-fit mx-auto">Hasło: {secret}</Badge>}
      {live.status === 'active' && <TurnClock room={live} />}
      {isPerformer ? (
        <div className="flex justify-center gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => call('redraw')}>Nowe hasło</Button>
          <Button size="sm" disabled={busy} onClick={() => call('pass_turn')}>Zmień prezentera</Button>
        </div>
      ) : (
        <motionGuess guess={guess} setGuess={setGuess} busy={busy} onSubmit={() => { call('guess', { guess }); setGuess(''); }} />
      )}
    </div>
  );
}

function motionGuess({ guess, setGuess, busy, onSubmit }) {
  return (
    <div className="flex justify-center gap-2">
      <Input className="max-w-xs" value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="Zgadnij hasło" onKeyDown={(e) => e.key === 'Enter' && onSubmit()} />
      <Button size="sm" disabled={busy || !guess.trim()} onClick={onSubmit}>Zgadnij</Button>
    </div>
  );
}