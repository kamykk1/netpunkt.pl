import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { gameAction } from '@/api/gameActions';

const CLAIM_DELAY_MS = 6000;

export default function TurnClock({ room }) {
  const limitMs = Number(room?.time_per_move || 0) * 1000;
  const startedAt = room?.turn_started_at ? Date.parse(room.turn_started_at) : null;
  const running = room?.status === 'active' && !!room?.current_turn && limitMs > 0 && startedAt !== null;
  const [now, setNow] = useState(() => Date.now());
  const claimedRef = useRef(null);

  useEffect(() => {
    if (!running) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running, startedAt]);

  useEffect(() => {
    if (!running) return undefined;
    const turnKey = room.turn_started_at;
    const wait = Math.max(0, startedAt + limitMs + CLAIM_DELAY_MS - Date.now());
    const id = setTimeout(() => {
      if (claimedRef.current === turnKey) return;
      claimedRef.current = turnKey;
      gameAction(room.id, 'claim_timeout').catch(() => {});
    }, wait);
    return () => clearTimeout(id);
  }, [running, startedAt, limitMs, room?.id, room?.turn_started_at]);

  if (!running) return null;

  const remaining = Math.max(0, Math.ceil((startedAt + limitMs - now) / 1000));
  const urgent = remaining <= 10;

  return (
    <div
      className={`inline-flex items-center gap-1.5 self-center rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition-colors ${
        urgent ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'
      }`}
      role="timer"
      aria-live="off"
    >
      <Clock className={`w-3.5 h-3.5 ${urgent ? 'animate-pulse' : ''}`} />
      Czas na ruch: {remaining} s
    </div>
  );
}
