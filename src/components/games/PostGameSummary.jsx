import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Trophy, TrendingUp, TrendingDown, RotateCcw, Home, Swords, Gamepad2, Check } from 'lucide-react';
import EloHistoryChart from './EloHistoryChart.jsx';

const GAME_LABELS = {
  battleship: 'Okręty',
  tictactoe: 'Kółko i Krzyżyk',
  connect4: 'Cztery w rzędzie',
};

const REMATCH_MODES = [
  { key: 'classic', name: 'Klasyczny', icon: Gamepad2 },
  { key: 'point_duel', name: 'Pojedynek na punkty', icon: Swords },
];

export default function PostGameSummary({ room, currentUser, opponent, result, eloChange, pointsDelta, onRematch, onLeave }) {
  const isWin = result === 'win';
  const isDraw = result === 'draw';
  const isRanked = room?.game_mode === 'ranked';
  const opponentName = opponent?.login || opponent?.full_name || opponent?.email?.split('@')[0] || 'Przeciwnik';

  const [showConditions, setShowConditions] = useState(false);
  const [conditions, setConditions] = useState({
    game_mode: room?.game_mode === 'ranked' ? 'classic' : (room?.game_mode || 'classic'),
    bet_points: String(room?.bet_points || 0),
    point_limit: String(room?.point_limit || 100),
  });
  const setStake = (raw) => {
    const digits = raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
    setConditions(p => ({ ...p, bet_points: digits }));
  };
  const setPointLimit = (raw) => {
    const digits = raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '') || '100';
    setConditions(p => ({ ...p, point_limit: digits }));
  };

  const submitRematch = () => {
    onRematch?.({
      game_mode: conditions.game_mode,
      bet_points: parseInt(conditions.bet_points, 10) || 0,
      point_limit: parseInt(conditions.point_limit, 10) || 100,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
    >
      <Card className="bg-white border-purple-200 w-full max-w-md">
        <CardContent className="p-6 space-y-5">
          {/* Result header */}
          <div className="text-center">
            <div className="text-6xl mb-3">
              {isDraw ? '🤝' : isWin ? '🏆' : '💀'}
            </div>
            <h2 className={`text-2xl font-bold ${isDraw ? 'text-yellow-600' : isWin ? 'text-emerald-600' : 'text-red-500'}`}>
              {isDraw ? 'Remis!' : isWin ? 'Wygrałeś!' : 'Przegrałeś'}
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              {GAME_LABELS[room?.game_type] || room?.game_type} · vs {opponentName}
            </p>
            {pointsDelta !== undefined && (
              <p className={`text-3xl font-bold mt-3 ${
                isDraw ? 'text-yellow-600' : pointsDelta > 0 ? 'text-emerald-600' : 'text-red-500'
              }`}>
                {pointsDelta > 0 ? `+${pointsDelta}` : pointsDelta < 0 ? `−${Math.abs(pointsDelta)}` : '±0'} pkt
              </p>
            )}
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-3 rounded-lg bg-slate-100/80">
              <p className="text-slate-500 text-xs">Tryb</p>
              <p className="text-slate-900 text-sm font-medium mt-1">
                {room?.game_mode === 'ranked' ? '🏆 Rankingowy' : room?.game_mode === 'point_duel' ? '⚔️ Punktowy' : '🎮 Klasyczny'}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-100/80">
              <p className="text-slate-500 text-xs">Wygrane ogółem</p>
              <p className="text-slate-900 text-sm font-bold mt-1">{currentUser?.games_won || 0}</p>
            </div>
          </div>

          {/* ELO change */}
          {isRanked && eloChange !== undefined && (
            <div className="p-4 rounded-xl bg-cyan-500/5 border border-cyan-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-cyan-600 text-sm font-medium">Zmiana ELO</p>
                  <p className="text-slate-500 text-xs">Aktualny ranking: {currentUser?.elo_rating || 1000}</p>
                </div>
                <div className="flex items-center gap-2">
                  {eloChange >= 0
                    ? <TrendingUp className="w-5 h-5 text-emerald-600" />
                    : <TrendingDown className="w-5 h-5 text-red-500" />}
                  <span className={`text-2xl font-bold ${eloChange >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                    {eloChange >= 0 ? '+' : ''}{eloChange}
                  </span>
                </div>
              </div>
              <div className="mt-3">
                <EloHistoryChart userId={currentUser?.id} compact />
              </div>
            </div>
          )}

          {/* Rematch with conditions */}
          {showConditions ? (
            <div className="space-y-3 p-4 rounded-xl bg-purple-500/5 border border-purple-200">
              <p className="text-slate-900 text-sm font-medium">Warunki rewanżu z {opponentName}</p>
              <div className="grid grid-cols-2 gap-2">
                {REMATCH_MODES.map(mode => {
                  const Icon = mode.icon;
                  const active = conditions.game_mode === mode.key;
                  return (
                    <button
                      key={mode.key}
                      onClick={() => setConditions(p => ({ ...p, game_mode: mode.key }))}
                      className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-medium transition-colors ${
                        active ? 'border-purple-400 bg-purple-100 text-slate-900' : 'border-slate-300 bg-slate-100/60 text-slate-600'
                      }`}
                    >
                      <Icon className="w-4 h-4" /> {mode.name}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-slate-500 text-xs">Stawka (pkt)</Label>
                  <Input
                    inputMode="numeric"
                    value={conditions.bet_points}
                    onChange={e => setStake(e.target.value)}
                    className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                  />
                </div>
                {conditions.game_mode === 'point_duel' && (
                  <div className="space-y-1">
                    <Label className="text-slate-500 text-xs">Cel punktowy</Label>
                    <Input
                      inputMode="numeric"
                      value={conditions.point_limit}
                      onChange={e => setPointLimit(e.target.value)}
                      className="bg-slate-100 border-purple-200 text-slate-900 h-9"
                    />
                  </div>
                )}
              </div>
              <p className="text-slate-500 text-xs">
                Zmienić warunki możesz dowolnie — gracz musi je zaakceptować, dołączając do pokoju.
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowConditions(false)} className="flex-1 border-slate-300 text-slate-600 bg-transparent">
                  Wróć
                </Button>
                <Button size="sm" onClick={submitRematch} className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600">
                  <Check className="w-4 h-4 mr-1" /> Wyślij zaproszenie
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-3">
              <Button variant="outline" onClick={onLeave} className="flex-1 border-slate-300 text-slate-600 bg-transparent">
                <Home className="w-4 h-4 mr-2" /> Lobby
              </Button>
              {opponent?.id && (
                <Button onClick={() => setShowConditions(true)} className="flex-1 bg-gradient-to-r from-purple-600 to-cyan-600">
                  <RotateCcw className="w-4 h-4 mr-2" /> Rewanż
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
