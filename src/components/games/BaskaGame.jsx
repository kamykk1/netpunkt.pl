import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { gameAction } from '@/api/gameActions';
import TurnClock from './TurnClock.jsx';
import { useLiveRoom } from './useLiveRoom.js';

function parseState(room) {
  try {
    return JSON.parse(room.game_state || '{}');
  } catch {
    return {};
  }
}

export default function BaskaGame({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [meta, setMeta] = useState({});
  const [clue, setClue] = useState('');
  const [guess, setGuess] = useState('');
  const [busy, setBusy] = useState(false);
  const settledRef = useRef(room.status === 'finished');
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const st = useMemo(() => parseState(live), [live.game_state]);
  const finished = live.status === 'finished';
  const isPerformer = st.performerId === currentUser?.id;
  const secret = meta.secretWord ?? (isPerformer ? st.secretWord : null);

  useEffect(() => {
    gameAction(room.id, 'my_hand').then((r) => {
      if (r) setMeta(r);
    }).catch(() => {});
  }, [room.id, live.game_state]);

  useEffect(() => {
    if (!finished || settledRef.current) return;
    settledRef.current = true;
    onGameEndRef.current?.(live.winner_id === currentUser?.id, !live.winner_id);
  }, [finished, live.winner_id, currentUser?.id]);

  const call = async (baskaAction, body = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(room.id, 'baska', { baskaAction, ...body });
      if (res?.room) setLive(res.room);
      const refresh = await gameAction(room.id, 'my_hand');
      if (refresh) setMeta(refresh);
      if (baskaAction === 'guess' && res?.correct) setGuess('');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <MotionScoreRow st={st} players={st.players} />
      <p className="text-center text-sm text-slate-600">
        Runda {st.round} · prowadzący: {(st.players || []).find((p) => p.id === st.performerId)?.name ?? '…'}
      </p>
      {st.lastClue && (
        <p className="text-center font-semibold text-violet-800">Podpowiedź: {st.lastClue}</p>
      )}
      {isPerformer && secret && (
        <Badge className="bg-amber-100 text-amber-900 w-fit mx-auto">Hasło (tylko dla Ciebie): {secret}</Badge>
      )}
      {live.status === 'active' && <TurnClock room={live} />}
      {isPerformer && !finished && (
        <MotionClueForm clue={clue} setClue={setClue} busy={busy} onSubmit={() => { call('clue', { clue }); setClue(''); }} onPass={() => call('pass_round')} />
      )}
      {!isPerformer && !finished && (
        <MotionGuessForm guess={guess} setGuess={setGuess} busy={busy} onSubmit={() => call('guess', { guess })} />
      )}
      {st.log?.length > 0 && (
        <MotionLog entries={st.log.slice(-6)} />
      )}
      <p className="text-[10px] text-center text-slate-400">Na czacie możesz dyskutować — do punktu liczy się trafione hasło przy „Zgadnij”.</p>
    </div>
  );
}

function MotionScoreRow({ st, players }) {
  return (
    <MotionWrap>
      {(players || []).map((p) => (
        <Badge key={p.id} className="bg-violet-100 text-violet-900">
          {p.name}: {st.scores?.[p.id] ?? 0} netpunktów
        </Badge>
      ))}
    </MotionWrap>
  );
}

function MotionClueForm({ clue, setClue, busy, onSubmit, onPass }) {
  return (
    <MotionWrap>
      <Input value={clue} onChange={(e) => setClue(e.target.value.replace(/\s/g, ''))} placeholder="Jedno słowo podpowiedzi" className="max-w-xs" />
      <Button size="sm" disabled={busy || !clue} onClick={onSubmit}>Podaj</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={onPass}>Pomiń rundę</Button>
    </MotionWrap>
  );
}

function MotionGuessForm({ guess, setGuess, busy, onSubmit }) {
  return (
    <MotionWrap>
      <Input value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="Twoje hasło" className="max-w-xs" onKeyDown={(e) => e.key === 'Enter' && onSubmit()} />
      <Button size="sm" disabled={busy || !guess.trim()} onClick={onSubmit}>Zgadnij</Button>
    </MotionWrap>
  );
}

function MotionLog({ entries }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600 space-y-1 max-h-32 overflow-y-auto">
      {entries.map((line, i) => <p key={i}>{line}</p>)}
    </div>
  );
}

function MotionWrap({ children }) {
  return <div className="flex flex-wrap gap-2 justify-center items-center">{children}</div>;
}