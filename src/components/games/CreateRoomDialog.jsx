import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Coins, Lock, Plus, Loader2, Swords, Trophy, Gamepad2, Ship, Grid3X3, Circle, Crown, CircleDot, Dices, Type, Square, Spade } from 'lucide-react';

const MULTIPLAYER_TYPES = {
  battleship: { name: 'Okręty', icon: Ship, color: 'from-blue-600 to-cyan-600' },
  tictactoe: { name: 'Kółko i Krzyżyk', icon: Grid3X3, color: 'from-purple-600 to-pink-600' },
  connect4: { name: 'Cztery w rzędzie', icon: Circle, color: 'from-red-600 to-yellow-500' },
  chess: { name: 'Szachy', icon: Crown, color: 'from-stone-500 to-stone-700' },
  checkers: { name: 'Warcaby', icon: CircleDot, color: 'from-red-700 to-rose-900' },
  ludo: { name: 'Chińczyk', icon: Dices, color: 'from-green-600 to-emerald-800' },
  literaki: { name: 'Literaki', icon: Type, color: 'from-amber-500 to-orange-700' },
  domino: { name: 'Domino', icon: Square, color: 'from-lime-600 to-green-800' },
  tysiac: { name: 'Tysiąc', icon: Spade, color: 'from-indigo-600 to-purple-900' },
};

const GAME_MODES = [
  {
    key: 'classic',
    name: 'Klasyczny',
    icon: Gamepad2,
    desc: 'Standardowa gra — wygrywa najlepszy gracz',
    color: 'border-purple-300 bg-purple-100',
  },
  {
    key: 'point_duel',
    name: 'Pojedynek na punkty',
    icon: Swords,
    desc: 'Gra do limitu punktów — stawka jest równa dla obu graczy',
    color: 'border-yellow-500/50 bg-yellow-100',
  },
  {
    key: 'ranked',
    name: 'Bitwa rankingowa',
    icon: Trophy,
    desc: 'Wpływa na ranking ELO — rywalizuj o pozycję w rankingu',
    color: 'border-cyan-300 bg-cyan-100',
  },
];

export default function CreateRoomDialog({ open, onClose, user, onCreate, isPending, initialGameType }) {
  const [form, setForm] = useState({
    game_type: initialGameType || 'tictactoe',
    game_mode: 'classic',
    bet_points: '0',
    is_private: false,
    time_per_move: 60,
    point_limit: '100',
    max_players: 2,
  });

  // Stake kept as text so the field never shows a forced leading zero (e.g. "0100")
  // while typing; normalized to a number on submit.
  const stakeNumber = parseInt(form.bet_points, 10) || 0;
  const pointLimitNumber = parseInt(form.point_limit, 10) || 100;
  const setStake = (raw) => {
    const digits = raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
    setForm(p => ({ ...p, bet_points: digits }));
  };
  const setPointLimit = (raw) => {
    const digits = raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '') || '100';
    setForm(p => ({ ...p, point_limit: digits }));
  };

  // Sync when initialGameType changes (e.g. dialog re-opened with new game)
  React.useEffect(() => {
    if (open && initialGameType) {
      const max = initialGameType === 'ludo' ? 4 : initialGameType === 'tysiac' ? 3 : 2;
      setForm(p => ({ ...p, game_type: initialGameType, max_players: max }));
    }
  }, [open, initialGameType]);

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const selectedMode = GAME_MODES.find(m => m.key === form.game_mode);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-white border-purple-200 text-slate-900 max-w-md">
        <DialogHeader>
          <DialogTitle className="text-slate-900">Utwórz nową grę</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">

          {/* Typ gry */}
          {initialGameType ? (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-100/80 border border-purple-200">
              <div className={`w-9 h-9 rounded-lg bg-gradient-to-br ${
                initialGameType === 'battleship' ? 'from-blue-600 to-cyan-600' :
                initialGameType === 'tictactoe' ? 'from-purple-600 to-pink-600' :
                'from-red-600 to-yellow-500'} flex items-center justify-center`}>
                {React.createElement(
                  initialGameType === 'battleship' ? Ship :
                  initialGameType === 'tictactoe' ? Grid3X3 : Circle,
                  { className: 'w-4 h-4 text-slate-900' }
                )}
              </div>
              <div>
                <p className="text-slate-900 font-semibold text-sm">{MULTIPLAYER_TYPES[initialGameType]?.name}</p>
                <p className="text-slate-500 text-xs">Wybrana gra</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label className="text-slate-600">Wybierz grę</Label>
              <Select value={form.game_type} onValueChange={v => set('game_type', v)}>
                <SelectTrigger className="bg-slate-100 border-purple-200 text-slate-900">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white border-purple-200 text-slate-900">
                  {Object.entries(MULTIPLAYER_TYPES).map(([k, g]) => (
                    <SelectItem key={k} value={k} className="text-slate-900">{g.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Tryb gry */}
          <div className="space-y-2">
            <Label className="text-slate-600">Tryb gry</Label>
            <div className="grid grid-cols-1 gap-2">
              {GAME_MODES.map(mode => {
                const Icon = mode.icon;
                const active = form.game_mode === mode.key;
                return (
                  <button
                    key={mode.key}
                    onClick={() => set('game_mode', mode.key)}
                    className={`flex items-start gap-3 p-3 rounded-xl border transition-all text-left ${active ? mode.color : 'border-slate-300 bg-slate-100/60 hover:border-slate-300'}`}
                  >
                    <Icon className={`w-5 h-5 mt-0.5 flex-shrink-0 ${active ? 'text-slate-900' : 'text-slate-500'}`} />
                    <div>
                      <p className={`font-medium text-sm ${active ? 'text-slate-900' : 'text-slate-600'}`}>{mode.name}</p>
                      <p className="text-slate-500 text-xs">{mode.desc}</p>
                    </div>
                    {active && <Badge className="ml-auto bg-slate-300/60 text-slate-900 text-xs">Wybrany</Badge>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Opcje specyficzne dla trybu */}
          {form.game_mode === 'point_duel' && (
            <div className="space-y-2 p-3 rounded-xl bg-yellow-500/5 border border-yellow-500/20">
              <Label className="text-yellow-300 text-sm">⚔️ Opcje Pojedynku na punkty</Label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-slate-500 text-xs">Stawka (pkt)</Label>
                  <Input type="number" min="0" step="10" inputMode="numeric" value={form.bet_points}
                    onChange={e => setStake(e.target.value)}
                    className="bg-slate-100 border-yellow-500/30 text-slate-900 mt-1" />
                </div>
                <div>
                  <Label className="text-slate-500 text-xs">Cel punktowy</Label>
                  <Input type="number" min="10" step="10" inputMode="numeric" value={form.point_limit}
                    onChange={e => setPointLimit(e.target.value)}
                    className="bg-slate-100 border-yellow-500/30 text-slate-900 mt-1" />
                </div>
              </div>
              <p className="text-slate-500 text-xs">Twoje saldo: {(user?.points_balance || 0).toLocaleString()} pkt • Przy remisie stawka wraca do obu graczy</p>
            </div>
          )}

          {form.game_mode === 'classic' && (
            <div className="space-y-2">
              <Label className="text-slate-600">Stawka (punkty)</Label>
              <Input type="number" min="0" step="10" inputMode="numeric" value={form.bet_points}
                onChange={e => setStake(e.target.value)}
                className="bg-slate-100 border-purple-200 text-slate-900" placeholder="0 = bez stawki" />
              <p className="text-slate-500 text-xs">Twoje saldo: {(user?.points_balance || 0).toLocaleString()} pkt</p>
            </div>
          )}

          {form.game_mode === 'ranked' && (
            <div className="p-3 rounded-xl bg-cyan-500/5 border border-cyan-200">
              <p className="text-cyan-600 text-sm font-medium mb-1">🏆 Tryb rankingowy ELO</p>
              <p className="text-slate-500 text-xs">Wynik tej gry wpłynie na Twój ranking ELO. Twoje aktualne ELO: <span className="text-slate-900 font-bold">{user?.elo_rating || 1000}</span></p>
            </div>
          )}

          {(form.game_type === 'ludo' || form.game_type === 'tysiac') && (
            <div className="space-y-2 p-3 rounded-xl bg-green-500/5 border border-green-500/20">
              <Label className="text-green-300 text-sm">🎲 Liczba graczy</Label>
              <div className="grid grid-cols-3 gap-2">
                {(form.game_type === 'tysiac' ? [3] : [2, 3, 4]).map(n => (
                  <button
                    key={n}
                    onClick={() => set('max_players', n)}
                    className={`py-2 rounded-lg border text-sm font-semibold transition-all ${
                      form.max_players === n
                        ? 'bg-green-600 border-green-500 text-slate-900'
                        : 'border-slate-300 bg-slate-100/60 text-slate-500 hover:border-green-600/40'
                    }`}
                  >
                    {n} graczy
                  </button>
                ))}
              </div>
              <p className="text-slate-500 text-xs">Pozostałe miejsca można wypełnić zapraszając znajomych linkiem</p>
            </div>
          )}

          {/* Czas na ruch */}
          <div className="space-y-2">
            <Label className="text-slate-600">Czas na ruch</Label>
            <Select value={String(form.time_per_move)} onValueChange={v => set('time_per_move', parseInt(v))}>
              <SelectTrigger className="bg-slate-100 border-purple-200 text-slate-900">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-white border-purple-200 text-slate-900">
                <SelectItem value="0" className="text-slate-900">Bez limitu</SelectItem>
                <SelectItem value="30" className="text-slate-900">30 sekund</SelectItem>
                <SelectItem value="60" className="text-slate-900">1 minuta</SelectItem>
                <SelectItem value="120" className="text-slate-900">2 minuty</SelectItem>
                <SelectItem value="300" className="text-slate-900">5 minut</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Prywatny pokój */}
          <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-100/80 border border-slate-300">
            <Lock className="w-4 h-4 text-slate-500" />
            <div className="flex-1">
              <p className="text-slate-900 text-sm">Prywatny pokój</p>
              <p className="text-slate-500 text-xs">Tylko osoby z linkiem mogą dołączyć</p>
            </div>
            <button
              onClick={() => set('is_private', !form.is_private)}
              className={`w-11 h-6 rounded-full transition-colors relative ${form.is_private ? 'bg-purple-600' : 'bg-slate-400'}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${form.is_private ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          <div className="flex gap-3">
            <Button variant="outline" onClick={onClose} className="flex-1 border-slate-300 text-slate-600 bg-transparent">Anuluj</Button>
            <Button onClick={() => onCreate({ ...form, bet_points: stakeNumber, point_limit: pointLimitNumber })} disabled={isPending} className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600">
              {isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />} Utwórz
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}