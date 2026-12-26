import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { fetchSeasonRanking, playerDisplayName } from '@/lib/rankingClient';
import { playerLabel } from '@/lib/playerDisplay';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import EloSystemInfo from '@/components/games/EloSystemInfo.jsx';
import { useQuery } from '@tanstack/react-query';
import { Trophy, Crown, Medal, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

const GAME_LABELS = {
  quiz: '🧠 Quiz',
  memory: '🃏 Memory',
  minesweeper: '💣 Saper',
  snake: '🐍 Snake',
  scratch: '🎰 Zdrapka',
  wheel: '🎡 Koło',
  battleship: '🚢 Okręty',
  tictactoe: '⭕ Kółko',
  connect4: '🔴 Cztery',
  literaki: '📝 Literaki',
  domino: '🁢 Domino',
  tysiac: '🃏 Tysiąc',
  chess: '♟ Szachy',
  checkers: '⚫ Warcaby',
  ludo: '🎲 Chińczyk',
};

const NETPUNKT_SCORE_GAMES = new Set(['quiz', 'snake', 'scratch', 'wheel']);

const SCORE_LABELS = {
  memory: (s) => { try { const e = JSON.parse(s.extra||'{}'); return `${s.score} par, ${e.moves||'?'} ruchów`; } catch { return `${s.score}`; } },
  minesweeper: (s) => { try { const e = JSON.parse(s.extra||'{}'); return `✓ ${e.time||'?'}s`; } catch { return `${s.score}`; } },
  battleship: (s) => `${s.score} wygranych`,
  tictactoe: (s) => `${s.score} wygranych`,
  connect4: (s) => `${s.score} wygranych`,
};

function ScoreValue({ row }) {
  if (NETPUNKT_SCORE_GAMES.has(row.game_type)) {
    return (
      <NetPunktAmount
        value={row.score}
        numberClassName="text-sm font-bold text-purple-600"
        iconClassName="w-3.5 h-3.5 text-amber-500"
      />
    );
  }
  const fn = SCORE_LABELS[row.game_type] || ((x) => `${x.score}`);
  return <p className="text-purple-600 font-bold text-sm">{fn(row)}</p>;
}

function RankBadge({ rank }) {
  if (rank === 1) return <Crown className="w-5 h-5 text-yellow-600" />;
  if (rank === 2) return <Medal className="w-5 h-5 text-slate-600" />;
  if (rank === 3) return <Medal className="w-5 h-5 text-amber-600" />;
  return <span className="text-slate-500 font-bold w-5 text-center text-sm">{rank}</span>;
}

function RankingList({ scores }) {
  if (!scores.length) return <p className="text-center text-slate-500 py-8">Brak wyników</p>;
  return (
    <div className="space-y-2">
      {scores.map((s, i) => (
        <div key={s.id} className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
          i === 0 ? 'bg-yellow-100 border-yellow-500/30' :
          i === 1 ? 'bg-slate-400/10 border-slate-400/30' :
          i === 2 ? 'bg-amber-700/10 border-amber-700/30' :
          'bg-slate-100/50 border-slate-200'
        }`}>
          <div className="w-6 flex justify-center"><RankBadge rank={i + 1} /></div>
          <div className="flex-1 min-w-0">
            <p className="text-slate-900 font-medium text-sm truncate">
              {playerLabel({ login: s.user_login, email: s.user_email, display_name: s.user_name }, s.user_name || 'Gracz')}
            </p>
            <p className="text-slate-500 text-xs">{new Date(s.created_date).toLocaleDateString('pl-PL')}</p>
          </div>
          <div className="text-right">
            <ScoreValue row={s} />
          </div>
        </div>
      ))}
    </div>
  );
}

function GlobalRankingList({ users }) {
  if (!users.length) return <p className="text-center text-slate-500 py-8">Brak danych</p>;
  return (
    <div className="space-y-2">
      {users.map((u, i) => (
        <div key={u.id} className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
          i === 0 ? 'bg-yellow-100 border-yellow-500/30' :
          i === 1 ? 'bg-slate-400/10 border-slate-400/30' :
          i === 2 ? 'bg-amber-700/10 border-amber-700/30' :
          'bg-slate-100/50 border-slate-200'
        }`}>
          <div className="w-6 flex justify-center"><RankBadge rank={i + 1} /></div>
          <div className="flex-1 min-w-0">
            <p className="text-slate-900 font-medium text-sm truncate">{playerDisplayName(u)}</p>
            <p className="text-slate-500 text-xs">Win rate: {u.games_played ? Math.round((u.games_won || 0) / u.games_played * 100) : 0}%</p>
          </div>
          <div className="text-right">
            <p className="text-purple-600 font-bold text-sm">{(u.games_won || 0)} W</p>
            <p className="text-slate-500 text-xs">{u.games_played || 0} partii</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function EloRankingList({ users }) {
  if (!users.length) return <p className="text-center text-slate-500 py-8">Brak graczy rankingowych</p>;
  return (
    <div className="space-y-2">
      {users.map((u, i) => (
        <div key={u.id} className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
          i === 0 ? 'bg-yellow-100 border-yellow-500/30' :
          i === 1 ? 'bg-slate-400/10 border-slate-400/30' :
          i === 2 ? 'bg-amber-700/10 border-amber-700/30' :
          'bg-slate-100/50 border-slate-200'
        }`}>
          <div className="w-6 flex justify-center"><RankBadge rank={i + 1} /></div>
          <div className="flex-1 min-w-0">
            <p className="text-slate-900 font-medium text-sm truncate">{playerDisplayName(u)}</p>
            <p className="text-slate-500 text-xs">{u.games_played || 0} partii rankingowych</p>
          </div>
          <div className="text-right">
            <p className="text-cyan-600 font-bold text-sm">{u.elo_rating || 1000}</p>
            <p className="text-slate-500 text-xs">ELO</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function GameRankings() {
  const [activeGame, setActiveGame] = useState('all');

  const { data: rankingUsers = [], isLoading: usersLoading } = useQuery({
    queryKey: ['gameRankingUsers'],
    queryFn: () => fetchSeasonRanking(50),
  });

  const users = rankingUsers;
  const eloUsers = rankingUsers;
  const eloLoading = usersLoading;

  const { data: scores = [], isLoading: scoresLoading } = useQuery({
    queryKey: ['gameScores', activeGame],
    queryFn: () => activeGame === 'all'
      ? base44.entities.GameScore.list('-score', 50)
      : base44.entities.GameScore.filter({ game_type: activeGame }, '-score', 20),
    enabled: activeGame !== 'global' && activeGame !== 'elo'
  });

  const isLoading = usersLoading || scoresLoading || eloLoading;
  const ranked = users.filter(u => (u.games_played || 0) > 0);
  const eloRanked = eloUsers.filter(u => u.elo_rating);

  return (
    <Card className="bg-slate-200/500 border-purple-200">
      <CardHeader>
        <CardTitle className="text-slate-900 flex items-center gap-2">
          <Trophy className="w-5 h-5 text-yellow-600" /> Rankingi graczy
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-8 h-8 animate-spin text-purple-500" /></div>
        ) : (
          <Tabs value={activeGame} onValueChange={setActiveGame}>
            <div className="overflow-x-auto pb-2">
              <TabsList className="bg-slate-100/80 mb-4 w-max min-w-full">
                <TabsTrigger value="all" className="text-xs">🏆 Ogólny</TabsTrigger>
                <TabsTrigger value="global" className="text-xs">👥 Gracze</TabsTrigger>
                <TabsTrigger value="elo" className="text-xs">⚡ ELO</TabsTrigger>
                {Object.entries(GAME_LABELS).map(([k, l]) => (
                  <TabsTrigger key={k} value={k} className="text-xs">{l}</TabsTrigger>
                ))}
              </TabsList>
            </div>
            <TabsContent value="all">
              <p className="text-slate-500 text-xs text-center mb-3">Top wyniki ze wszystkich gier</p>
              <RankingList scores={scores.slice(0, 15)} />
            </TabsContent>
            <TabsContent value="global">
              <p className="text-slate-500 text-xs text-center mb-3">Ranking po liczbie wygranych partii</p>
              <GlobalRankingList users={ranked.slice(0, 15)} />
            </TabsContent>
            <TabsContent value="elo">
              <EloSystemInfo compact className="mb-3" />
              <p className="text-slate-500 text-xs text-center mb-3">Ranking graczy rankingowych (ELO)</p>
              <EloRankingList users={eloRanked.slice(0, 15)} />
            </TabsContent>
            {Object.keys(GAME_LABELS).map(gameKey => (
              <TabsContent key={gameKey} value={gameKey}>
                <RankingList scores={scores.filter(s => s.game_type === gameKey).slice(0, 15)} />
              </TabsContent>
            ))}
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}