import React, { useEffect, useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Trophy, Crown, Medal, Loader2 } from 'lucide-react';
import NetPunktAmount from '@/components/NetPunktAmount.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

const RANK_STYLES = [
  { icon: Crown, color: 'text-yellow-600', bg: 'from-yellow-500/20 to-amber-600/20', border: 'border-yellow-500/30' },
  { icon: Medal, color: 'text-slate-600', bg: 'from-slate-400/20 to-slate-500/20', border: 'border-slate-400/30' },
  { icon: Medal, color: 'text-amber-600', bg: 'from-amber-700/20 to-amber-800/20', border: 'border-amber-700/30' },
];

export default function TournamentLeaderboard({ limit = 5 }) {
  const [liveUpdate, setLiveUpdate] = useState(0);

  const { data: participants = [], isLoading } = useQuery({
    queryKey: ['tournamentLeaderboard', liveUpdate],
    queryFn: () => base44.entities.TournamentParticipant.filter({}, '-score', 200),
  });

  useEffect(() => {
    const unsub = base44.entities.TournamentParticipant.subscribe((event) => {
      setLiveUpdate(n => n + 1);
    });
    return unsub;
  }, []);

  const leaderboard = useMemo(() => {
    const map = {};
    participants.forEach(p => {
      if (!p.user_id) return;
      if (!map[p.user_id]) {
        map[p.user_id] = {
          user_id: p.user_id,
          user_name: p.user_name || p.user_email || 'Gracz',
          total_prize: 0,
          tournaments: 0,
          wins: 0,
        };
      }
      map[p.user_id].total_prize += p.prize_awarded || 0;
      map[p.user_id].tournaments += 1;
      if (p.rank === 1) map[p.user_id].wins += 1;
    });
    return Object.values(map)
      .sort((a, b) => b.total_prize - a.total_prize || b.wins - a.wins)
      .slice(0, limit);
  }, [participants, limit]);

  return (
    <Card className="bg-slate-200/500 border-purple-200">
      <CardHeader>
        <CardTitle className="text-slate-900 flex items-center gap-2">
          <Trophy className="w-5 h-5 text-yellow-600" />
          Ranking turniejowy
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
          </div>
        ) : leaderboard.length > 0 ? (
          <div className="space-y-2">
            {leaderboard.map((player, idx) => {
              const style = RANK_STYLES[idx] || null;
              const RankIcon = style?.icon || Trophy;
              return (
                <motion.div
                  key={player.user_id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className={`flex items-center gap-3 p-3 rounded-xl bg-slate-100/80 border ${style?.border || 'border-slate-300'}`}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm ${style?.bg || 'bg-slate-200/50'} ${style?.color || 'text-slate-500'}`}>
                    {idx < 3 ? <RankIcon className="w-4 h-4" /> : idx + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-900 font-medium text-sm truncate">{player.user_name}</p>
                    <p className="text-slate-500 text-xs">
                      {player.tournaments} turniejów · {player.wins} wygranych
                    </p>
                  </div>
                  <div className="shrink-0 text-yellow-600">
                    <NetPunktAmount
                      value={player.total_prize}
                      showWord={false}
                      numberClassName="font-bold text-sm text-yellow-600"
                      iconClassName="w-4 h-4 text-amber-500 shrink-0"
                    />
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-6 text-slate-500">
            <Trophy className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm">Brak wyników turniejowych</p>
            <p className="text-xs mt-1">Zapisz się na pierwszy turniej!</p>
          </div>
        )}
        <Link to={createPageUrl('Tournaments')} className="block mt-3">
          <button className="w-full text-center text-sm text-purple-600 hover:text-purple-600 transition-colors">
            Zobacz turnieje →
          </button>
        </Link>
      </CardContent>
    </Card>
  );
}
