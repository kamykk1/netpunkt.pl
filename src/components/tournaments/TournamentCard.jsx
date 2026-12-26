import React from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Coins, Trophy, Users, Clock, CheckCircle, Loader2, Sparkles, Building2 } from 'lucide-react';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';

const GAME_LABELS = {
  battleship: 'Okręty',
  tictactoe: 'Kółko i Krzyżyk',
  connect4: 'Cztery w rzędzie',
};

const STATUS_CONFIG = {
  upcoming: { label: 'Nadchodzący', cls: 'bg-slate-500/20 text-slate-600' },
  registration: { label: 'Zapisy otwarte', cls: 'bg-emerald-100 text-emerald-600' },
  active: { label: 'W trakcie', cls: 'bg-cyan-100 text-cyan-600' },
  finished: { label: 'Zakończony', cls: 'bg-purple-100 text-purple-600' },
  cancelled: { label: 'Anulowany', cls: 'bg-red-100 text-red-500' },
};

export default function TournamentCard({ tournament, user, isJoined, onJoin, onLeave, isPending }) {
  const statusCfg = STATUS_CONFIG[tournament.status] || STATUS_CONFIG.upcoming;
  const isFull = tournament.current_participants >= tournament.max_participants;
  const isFinished = tournament.status === 'finished';
  const isWinner = tournament.winner_id === user?.id;
  const isSponsored = tournament.is_sponsored || !!tournament.sponsor_name;

  const startDate = tournament.start_date ? new Date(tournament.start_date) : null;
  const regDeadline = tournament.registration_deadline ? new Date(tournament.registration_deadline) : null;
  const sponsorPrize = Number(tournament.sponsor_prize_pool_pln || 0);

  return (
    <Card className={`bg-slate-200/500 overflow-hidden ${isSponsored ? 'border-amber-500/40' : 'border-purple-200'} ${isJoined ? 'ring-1 ring-cyan-500/50' : ''}`}>
      {/* Sponsored banner */}
      {isSponsored && (
        <div className="bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-amber-500/20 border-b border-amber-500/30 px-4 py-2">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              {tournament.sponsor_logo_url ? (
                <img src={tournament.sponsor_logo_url} alt="" className="w-6 h-6 rounded object-cover" />
              ) : (
                <Building2 className="w-5 h-5 text-amber-600" />
              )}
              <span className="text-amber-300 font-bold text-sm">
                Sponsor: {tournament.sponsor_name}
              </span>
            </div>
            {sponsorPrize > 0 && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-500/30">
                <Sparkles className="w-3 h-3 text-amber-600" />
                <span className="text-amber-300 text-xs font-semibold">
                  Pula sponsora: {sponsorPrize.toLocaleString('pl-PL')} zł
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h3 className="font-bold text-slate-900 text-lg">{tournament.name}</h3>
            {tournament.description && <p className="text-slate-500 text-sm mt-1">{tournament.description}</p>}
          </div>
          <Badge className={statusCfg.cls}>{statusCfg.label}</Badge>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-100/80">
            <Trophy className="w-4 h-4 text-yellow-600 flex-shrink-0" />
            <div>
              <p className="text-slate-500 text-xs">Gra</p>
              <p className="text-slate-900 text-sm font-medium">{GAME_LABELS[tournament.game_type] || tournament.game_type}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-100/80">
            <Coins className="w-4 h-4 text-yellow-600 flex-shrink-0" />
            <div>
              <p className="text-slate-500 text-xs">Wpisowe</p>
              <p className="text-slate-900 text-sm font-medium">
                <NetPunktAmount
                  value={tournament.entry_fee}
                  showWord={false}
                  numberClassName="text-sm font-medium text-slate-900"
                  iconClassName="w-3.5 h-3.5 text-amber-500 shrink-0"
                />
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-100/80">
            <Trophy className="w-4 h-4 text-yellow-600 flex-shrink-0" />
            <div>
              <p className="text-slate-500 text-xs">Pula nagród</p>
              <p className="text-yellow-600 text-sm font-bold">
                <NetPunktAmount
                  value={tournament.prize_pool}
                  showWord={false}
                  numberClassName="text-sm font-bold text-yellow-600"
                  iconClassName="w-3.5 h-3.5 text-amber-500 shrink-0"
                />
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-100/80">
            <Users className="w-4 h-4 text-cyan-600 flex-shrink-0" />
            <div>
              <p className="text-slate-500 text-xs">Gracze</p>
              <p className="text-slate-900 text-sm font-medium">{tournament.current_participants}/{tournament.max_participants}</p>
            </div>
          </div>
        </div>

        {startDate && (
          <div className="flex items-center gap-2 text-slate-500 text-sm mb-3">
            <Clock className="w-4 h-4" />
            <span>Start: {startDate.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        )}

        {isFinished && tournament.winner_name && (
          <div className={`flex items-center gap-2 p-3 rounded-lg ${isWinner ? 'bg-yellow-100 border border-yellow-500/30' : 'bg-slate-100/80'} mb-3`}>
            <Trophy className="w-5 h-5 text-yellow-600" />
            <div>
              <p className="text-slate-500 text-xs">Zwycięzca</p>
              <p className="text-slate-900 font-bold">{tournament.winner_name}{isWinner ? ' (Ty!) 🎉' : ''}</p>
            </div>
          </div>
        )}

        {isFinished && !tournament.winner_name && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-slate-100/80 mb-3">
            <Loader2 className="w-4 h-4 text-slate-500" />
            <p className="text-slate-500 text-sm">Turniej zakończony — przyznawanie nagród...</p>
          </div>
        )}

        {/* Actions */}
        {!isFinished && tournament.status === 'registration' && (
          isJoined ? (
            <Button variant="outline" onClick={onLeave} disabled={isPending} className="w-full border-red-500/30 text-red-500 bg-transparent">
              {isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Wycofaj się
            </Button>
          ) : (
            <Button onClick={onJoin} disabled={isPending || isFull || (user?.points_balance || 0) < tournament.entry_fee} className={`w-full ${isSponsored ? 'bg-gradient-to-r from-amber-500 to-yellow-600 text-black' : 'bg-gradient-to-r from-emerald-600 to-cyan-600'}`}>
              {isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {isFull ? 'Brak miejsc' : (user?.points_balance || 0) < tournament.entry_fee ? 'Niewystarczające punkty' : 'Dołącz do turnieju'}
            </Button>
          )
        )}

        {isJoined && tournament.status !== 'finished' && (
          <div className="flex items-center justify-center gap-2 mt-2 text-cyan-600 text-sm">
            <CheckCircle className="w-4 h-4" /> Jesteś zapisany!
          </div>
        )}

        {/* Sponsor link */}
        {isSponsored && tournament.sponsor_url && (
          <a href={tournament.sponsor_url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1 mt-3 text-amber-600/70 hover:text-amber-600 text-xs transition-colors">
            <Building2 className="w-3 h-3" /> {tournament.sponsor_name}
          </a>
        )}
      </CardContent>
    </Card>
  );
}
