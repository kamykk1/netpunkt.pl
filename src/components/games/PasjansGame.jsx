import React, { useState, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { RefreshCw, Trophy } from 'lucide-react';
import {
  newKlondikeGame, drawStock, moveWasteToFoundation, moveTableauToFoundation,
  moveWasteToTableau, moveTableauToTableau, isWon, countFoundationCards,
  rankLabel,
} from '@/lib/klondikeSolitaire';
import { SUIT_SYM, suitClass } from '@/components/games/cardUi';

function CardView({ card, small, onClick, selected }) {
  if (!card) {
    return (
      <div className={`rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 ${small ? 'w-10 h-14' : 'w-12 h-16'}`} />
    );
  }
  if (!card.faceUp) {
    return (
      <button type="button" onClick={onClick} className={`rounded-lg bg-gradient-to-br from-indigo-700 to-purple-900 border border-white/20 ${small ? 'w-10 h-14' : 'w-12 h-16'}`} />
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border bg-white font-bold text-sm shadow ${suitClass(card.suit)} ${selected ? 'ring-2 ring-purple-500' : 'border-slate-300'} ${small ? 'w-10 h-14' : 'w-12 h-16'}`}
    >
      {rankLabel(card.rank)}{SUIT_SYM[card.suit]}
    </button>
  );
}

export default function PasjansGame({ user, onClose }) {
  const qc = useQueryClient();
  const [game, setGame] = useState(() => newKlondikeGame());
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);
  const awardedRef = React.useRef(false);
  const won = isWon(game.foundations);
  const progress = countFoundationCards(game.foundations);

  const wasteCard = game.waste.length ? game.waste[game.waste.length - 1] : null;

  const tryApply = (fn) => {
    const { ok, state } = fn(game);
    if (ok) {
      setGame(state);
      setSelected(null);
      if (isWon(state.foundations)) finishWin(state);
    } else {
      toast.message('Ten ruch jest niedozwolony.');
    }
  };

  const finishWin = async (state) => {
    if (!user?.id || saving || awardedRef.current) return;
    awardedRef.current = true;
    setSaving(true);
    const moves = state.moves || 1;
    const points = Math.max(15, Math.min(80, Math.round(120 - moves * 0.8)));
    try {
      await supabase.rpc('award_points_for_user', {
        p_user_id: user.id,
        p_amount: points,
        p_type: 'solo_game',
        p_description: `Pasjans — wygrana (${moves} ruchów)`,
        p_reference_id: null,
      });
      qc.invalidateQueries({ queryKey: ['currentUser'] });
      toast.success(`Wygrana! +${points} netpunktów netpunkt`);
    } catch {
      toast.info('Wygrana — nie udało się naliczyć netpunktów.');
    } finally {
      setSaving(false);
    }
  };

  const onSelectTableau = (col) => {
    const top = game.tableau[col][game.tableau[col].length - 1];
    if (!top?.faceUp) return;
    if (!selected) {
      setSelected({ type: 'tableau', col });
      return;
    }
    if (selected.type === 'tableau' && selected.col === col) {
      setSelected(null);
      return;
    }
    if (selected.type === 'waste') {
      tryApply((g) => moveWasteToTableau(g, col));
      return;
    }
    if (selected.type === 'tableau') {
      tryApply((g) => moveTableauToTableau(g, selected.col, col));
    }
  };

  const foundationButtons = useMemo(() => ['h', 'd', 'c', 's'], []);

  return (
    <div className="space-y-4 select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Badge variant="outline" className="text-slate-600">Stosy: {progress}/52 · Ruchy: {game.moves}</Badge>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => { awardedRef.current = false; setGame(newKlondikeGame()); setSelected(null); }}>
            <RefreshCw className="w-3.5 h-3.5 mr-1" /> Nowa gra
          </Button>
          {onClose && (
            <Button size="sm" variant="ghost" onClick={onClose}>Zamknij</Button>
          )}
        </div>
      </div>

      {won && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <Trophy className="w-4 h-4" /> Gratulacje — wszystkie karty na stosach!
        </div>
      )}

      <div className="flex flex-wrap gap-3 items-start justify-center">
        <button type="button" onClick={() => tryApply(drawStock)} className="flex flex-col items-center gap-1">
          <CardView card={game.stock.length ? { faceUp: false, suit: 's', rank: 0, id: -1 } : null} />
          <span className="text-[10px] text-slate-500">Talia ({game.stock.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (selected?.type === 'waste') setSelected(null);
            else if (wasteCard) setSelected({ type: 'waste' });
          }}
          className="flex flex-col items-center gap-1"
        >
          <CardView card={wasteCard} selected={selected?.type === 'waste'} />
          <span className="text-[10px] text-slate-500">Odpad</span>
        </button>
        <div className="flex gap-2">
          {foundationButtons.map((s) => (
            <button
              key={s}
              type="button"
              className="flex flex-col items-center"
              onClick={() => {
                if (selected?.type === 'waste') tryApply(moveWasteToFoundation);
                else if (selected?.type === 'tableau') tryApply((g) => moveTableauToFoundation(g, selected.col));
              }}
            >
              <div className={`w-12 h-16 rounded-lg border flex items-center justify-center text-xl ${suitClass(s)} border-slate-300 bg-slate-50`}>
                {game.foundations[s] ? rankLabel(game.foundations[s]) : ''}{SUIT_SYM[s]}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-2 justify-center overflow-x-auto pb-2">
        {game.tableau.map((col, ci) => (
          <div key={ci} className="flex flex-col items-center min-w-[52px] gap-0.5">
            {col.length === 0 ? (
              <CardView onClick={() => onSelectTableau(ci)} />
            ) : (
              col.map((card, ri) => (
                <div
                  key={card.id}
                  style={{ marginTop: ri === 0 ? 0 : -44 }}
                  className="relative"
                >
                  <CardView
                    card={card}
                    selected={selected?.type === 'tableau' && selected.col === ci && ri === col.length - 1}
                    onClick={() => onSelectTableau(ci)}
                  />
                </div>
              ))
            )}
          </div>
        ))}
      </div>

      <p className="text-center text-xs text-slate-500 leading-relaxed">
        Kliknij talię, by dobrać. Zaznacz kartę z odpadu lub kolumny, potem kliknij cel (stos lub kolumna).
        Czerwone na czarne, malejąco — król na puste pole.
      </p>
    </div>
  );
}