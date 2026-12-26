import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { CalendarCheck, Loader2, Check, Flame, Gift } from 'lucide-react';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import { supabase } from '@/lib/supabase';

export default function DailyBonusWidget() {
  const queryClient = useQueryClient();
  const [claiming, setClaiming] = useState(false);

  const { data: status, isLoading } = useQuery({
    queryKey: ['dailyBonusStatus'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_daily_bonus_status');
      if (error) throw error;
      return data;
    },
  });

  const handleClaim = async () => {
    setClaiming(true);
    try {
      const { data, error } = await supabase.rpc('claim_daily_login_bonus');
      if (error) throw error;
      if (data?.success) {
        toast.success(`Otrzymano ${data.points_awarded} netPunktów! Dzień ${data.cur_streak_day}`);
        queryClient.invalidateQueries({ queryKey: ['dailyBonusStatus'] });
        queryClient.invalidateQueries({ queryKey: ['currentUser'] });
        queryClient.invalidateQueries({ queryKey: ['pointsHistory'] });
      } else {
        toast.info(data?.message || 'Nie można odebrać bonusu');
      }
    } catch (err) {
      toast.error('Wystąpił błąd podczas odbierania bonusu');
    } finally {
      setClaiming(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
      </div>
    );
  }

  if (!status?.enabled) return null;

  const rewards = status.day_rewards || [];
  const streakLen = status.streak_length || 7;
  const currentDay = status.cur_streak_day || 1;
  const canClaim = status.can_claim;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl bg-gradient-to-br from-teal-600/20 to-purple-900/20 border border-teal-500/30 p-6"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <CalendarCheck className="w-6 h-6 text-teal-600" />
          <h3 className="text-slate-900 font-bold text-lg">Codzienny bonus</h3>
        </div>
        {status.cur_streak_count > 0 && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-100 border border-orange-500/30">
            <Flame className="w-3.5 h-3.5 text-orange-600" />
            <span className="text-orange-600 text-sm font-bold">{status.cur_streak_count}</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 mb-4">
        {Array.from({ length: streakLen }, (_, i) => {
          const dayNum = i + 1;
          const isCompleted = dayNum < currentDay || (!canClaim && dayNum <= currentDay);
          const isCurrent = dayNum === currentDay;
          const reward = rewards[i] || 0;
          return (
            <div
              key={dayNum}
              className={`flex-1 flex flex-col items-center gap-1 py-2 px-1 rounded-lg border transition-all ${
                isCompleted
                  ? 'bg-emerald-100 border-emerald-500/40'
                  : isCurrent
                    ? 'bg-teal-100 border-teal-400/60 ring-1 ring-teal-400/30'
                    : 'bg-slate-100/60 border-slate-200'
              }`}
            >
              <div className="flex items-center gap-0.5">
                {isCompleted ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <span className={`text-[10px] font-bold ${isCurrent ? 'text-teal-300' : 'text-slate-500'}`}>
                    {dayNum}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-0.5">
                <span className={`text-[10px] font-bold tabular-nums ${isCompleted ? 'text-emerald-600' : isCurrent ? 'text-teal-300' : 'text-slate-500'}`}>
                  {reward}
                </span>
                <NetPunktIcon className={`w-2.5 h-2.5 ${isCompleted ? 'text-emerald-600' : isCurrent ? 'text-teal-600' : 'text-slate-600'}`} />
              </div>
            </div>
          );
        })}
      </div>

      {canClaim ? (
        <button
          onClick={handleClaim}
          disabled={claiming}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-teal-600 to-purple-600 hover:from-teal-500 hover:to-purple-500 text-white font-semibold transition-all disabled:opacity-60"
        >
          {claiming ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Odbieranie...</>
          ) : (
            <><Gift className="w-4 h-4" /> Odbierz bonus — dzień {currentDay}</>
          )}
        </button>
      ) : (
        <div className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-100/60 border border-slate-200 text-slate-500 text-sm">
          <Check className="w-4 h-4 text-emerald-600" />
          Bonus odebrany. Wróć jutro po więcej!
        </div>
      )}
    </motion.div>
  );
}
