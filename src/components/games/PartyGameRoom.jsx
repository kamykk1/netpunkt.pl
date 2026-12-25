import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { gameAction } from '@/api/gameActions';
import { useLiveRoom } from './useLiveRoom.js';
import { isPartyGame } from '@/lib/gameCatalog';

function parseParty(room) {
  try {
    const st = JSON.parse(room.game_state || '{}');
    if (st?.engine === 'party') return st;
  } catch { /* ignore */ }
  return null;
}

export default function PartyGameRoom({ room, currentUser, onGameEnd }) {
  const [live, setLive] = useLiveRoom(room);
  const [busy, setBusy] = useState(false);
  const [secretWord, setSecretWord] = useState(null);
  const state = useMemo(() => parseParty(live), [live]);

  const uid = currentUser?.id;
  const isHost = state?.hostId === uid;
  const isPerformer = state?.performerId === uid;
  const players = state?.players ?? [];

  useEffect(() => {
    if (live.status === 'finished') onGameEnd?.({ result: live.winner_id === uid ? 'win' : live.winner_id ? 'loss' : 'draw' });
  }, [live.status, live.winner_id, uid, onGameEnd]);

  useEffect(() => {
    if (!state || state.gameType !== 'kalambury' || !isPerformer || state.phase !== 'playing') {
      setSecretWord(null);
      return;
    }
    gameAction(live.id, 'party_secret').then((res) => {
      if (res?.secretWord) setSecretWord(res.secretWord);
    }).catch(() => {});
  }, [state, isPerformer, live.id, live.game_state]);

  const run = async (action, payload = {}) => {
    setBusy(true);
    try {
      const res = await gameAction(live.id, action, payload);
      if (res?.room) setLive(res.room);
      if (res?.secretWord) setSecretWord(res.secretWord);
      return res;
    } catch (e) {
      toast.error(e?.message || 'Nie udało się wykonać akcji.');
    } finally {
      setBusy(false);
    }
  };

  if (!state || !isPartyGame(live.game_type)) {
    return <p className="text-slate-500 text-sm text-center py-6">Ładowanie pokoju towarzyskiego…</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <Badge className="bg-purple-100 text-purple-800">Gra towarzyska + czat</Badge>
        <span className="text-xs text-slate-500">Faza: {state.phase === 'lobby' ? 'lobby' : state.phase === 'playing' ? 'w toku' : 'koniec'}</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {players.map((p) => (
          <div key={p.id} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
            <p className="font-medium text-slate-900 truncate">{p.name}</p>
            <p className="text-emerald-700 text-xs">{state.scores?.[p.id] ?? 0} netpunktów</p>
          </div>
        ))}
      </div>

      {state.gameType === 'kalambury' && isPerformer && secretWord && state.phase === 'playing' && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-center">
          <p className="text-xs text-amber-800 uppercase tracking-wide mb-1">Twoje hasło (nie zdradzaj!)</p>
          <p className="text-2xl font-bold text-amber-950">{secretWord}</p>
        </div>
      )}

      {state.lastDice != null && (
        <p className="text-center text-slate-700 text-sm">Ostatni rzut kością: <strong>{state.lastDice}</strong></p>
      )}

      <div className="flex flex-wrap gap-2">
        {isHost && state.phase === 'lobby' && (
          <Button disabled={busy} className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => run('party_start')}>
            Rozpocznij grę
          </Button>
        )}
        {state.phase === 'playing' && (
          <>
            <Button variant="outline" disabled={busy} onClick={() => run('party', { partyAction: 'roll_dice' })}>Rzuć kością</Button>
            {state.gameType === 'kalambury' && isPerformer && (
              <Button variant="outline" disabled={busy} onClick={() => run('party', { partyAction: 'draw_kalambury_word' })}>Losuj hasło</Button>
            )}
            <Button variant="outline" disabled={busy} onClick={() => run('party', { partyAction: 'pass_turn' })}>Zmień prezentera</Button>
          </>
        )}
        {isHost && state.phase === 'playing' && players.filter((p) => p.id !== uid).map((p) => (
          <Button key={p.id} size="sm" variant="secondary" disabled={busy}
            onClick={() => run('party', { partyAction: 'award_point', targetUserId: p.id })}>
            +1 netpunktów: {p.name}
          </Button>
        ))}
        {isHost && state.phase === 'playing' && (
          <Button variant="destructive" size="sm" disabled={busy} onClick={() => run('party', { partyAction: 'finish' })}>
            Zakończ i rozlicz
          </Button>
        )}
      </div>

      {state.log?.length > 0 && (
        <div className="rounded-lg bg-slate-100 border border-slate-200 p-3 max-h-40 overflow-y-auto text-xs text-slate-600 space-y-1">
          {state.log.slice(-12).map((line, i) => <p key={i}>{line}</p>)}
        </div>
      )}

      <p className="text-xs text-slate-500 leading-relaxed">
        Używaj czatu obok planszy do zgadywania haseł i ustalania zasad kart — host przyznaje punkty przyciskiem powyżej.
      </p>
    </div>
  );
}