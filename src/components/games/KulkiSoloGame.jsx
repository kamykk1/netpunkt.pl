import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

const TARGET = 50;

export default function KulkiSoloGame({ user, onClose }) {
  const qc = useQueryClient();
  const sessionRef = useRef(null);
  const [phase, setPhase] = useState('loading');
  const [score, setScore] = useState(0);
  const [power, setPower] = useState(5);
  const [lane, setLane] = useState(4);
  const [busy, setBusy] = useState(false);
  const [shots, setShots] = useState(0);

  const startSession = useCallback(async () => {
    setPhase('loading');
    try {
      const { data, error } = await supabase.rpc('start_kulki_solo_session');
      if (error) throw error;
      sessionRef.current = data;
      setScore(0);
      setShots(0);
      setPhase('playing');
    } catch (e) {
      toast.error(e.message || 'Nie udało się rozpocząć gry.');
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    startSession();
  }, [user?.id, startSession]);

  const shoot = async () => {
    if (!sessionRef.current || phase !== 'playing') return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('kulki_solo_shot', {
        p_session_id: sessionRef.current,
        p_power: power,
        p_lane: lane,
      });
      if (error) throw error;
      const nextScore = data?.score ?? score;
      setScore(nextScore);
      setShots((s) => s + 1);
      if (data?.hit) toast.message(`Trafienie +${data.points}`);
      else toast.message('Pudło');
      if (data?.finished) {
        setPhase('won');
        const pts = data?.netpunkty || 0;
        if (pts > 0) toast.success(`+${pts} netPunktów za Kulki solo!`);
        qc.invalidateQueries({ queryKey: ['gameScores'] });
        qc.invalidateQueries({ queryKey: ['currentUser'] });
        qc.invalidateQueries({ queryKey: ['statsGameScores'] });
      }
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (phase === 'loading') {
    return <p className="text-center text-slate-500 text-sm">Przygotowanie toru…</p>;
  }

  if (phase === 'error') {
    return (
      <div className="text-center space-y-3">
        <p className="text-slate-600">Nie udało się uruchomić sesji.</p>
        <Button type="button" variant="outline" onClick={startSession}>Spróbuj ponownie</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-center" data-testid="kulki-solo-game">
      <Badge variant="secondary" className="text-base px-3 py-1" data-testid="kulki-solo-score">
        Wynik: {score}/{TARGET} · strzały: {shots}
      </Badge>

      {phase === 'won' ? (
        <div className="space-y-3">
          <p className="text-emerald-700 font-semibold">Cel osiągnięty!</p>
          <div className="flex flex-wrap gap-2 justify-center">
            <Button type="button" onClick={startSession}>Graj jeszcze raz</Button>
            {onClose && (
              <Button type="button" variant="outline" onClick={onClose}>Wróć</Button>
            )}
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-600">Ustaw moc i tor, potem strzelaj do 50 punktów.</p>
          <p className="text-sm">Moc {power} · Tor {lane}</p>
          <input
            type="range"
            min={1}
            max={10}
            value={power}
            onChange={(e) => setPower(+e.target.value)}
            className="w-full max-w-xs mx-auto block"
            aria-label="Moc strzału"
          />
          <input
            type="range"
            min={1}
            max={8}
            value={lane}
            onChange={(e) => setLane(+e.target.value)}
            className="w-full max-w-xs mx-auto block"
            aria-label="Tor"
          />
          <Button type="button" disabled={busy} onClick={shoot} data-testid="kulki-solo-shoot">Strzał</Button>
        </>
      )}
    </div>
  );
}