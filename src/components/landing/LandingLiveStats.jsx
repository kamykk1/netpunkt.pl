import React from 'react';
import NetPunktIcon from '@/components/NetPunktIcon.jsx';
import { usePublicPlatformStats } from '@/hooks/usePublicPlatformStats';
import { Users, Gamepad2, Loader2 } from 'lucide-react';

function fmt(n) {
  return Number(n || 0).toLocaleString('pl-PL');
}

/** Liczniki na stronie głównej — dane z bazy (RPC). */
export default function LandingLiveStats({ compact = false }) {
  const stats = usePublicPlatformStats();

  if (stats.isLoading && stats.usersOnline === 0 && stats.registeredUsers === 0) {
    return (
      <div className={`flex justify-center ${compact ? 'py-1' : 'py-3'}`}>
        <Loader2 className="w-5 h-5 animate-spin text-purple-500" />
      </div>
    );
  }

  const items = [
    { key: 'online', label: 'Teraz online', value: fmt(stats.usersOnline), icon: Users, highlight: true },
    { key: 'registered', label: 'Konta', value: fmt(stats.registeredUsers), icon: Users },
    {
      key: 'points',
      label: 'Łącznie zdobytych',
      value: fmt(stats.pointsEarnedTotal),
      icon: NetPunktIcon,
      npIcon: true,
    },
    { key: 'games', label: 'Gier zakończonych', value: fmt(stats.gamesFinished), icon: Gamepad2 },
  ];

  return (
    <div
      className={
        compact
          ? 'flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs'
          : 'grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-4xl mx-auto'
      }
    >
      {items.map((item) => {
        const Icon = item.icon;
        if (compact) {
          if (item.key !== 'online') return null;
          return (
            <span key={item.key} className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {item.value} online
            </span>
          );
        }
        return (
          <div
            key={item.key}
            className={`rounded-xl border p-4 text-center ${
              item.highlight ? 'bg-emerald-50/80 border-emerald-200' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex justify-center mb-2 text-purple-600">
              {item.npIcon ? (
                <NetPunktIcon className="w-5 h-5 text-amber-500" />
              ) : (
                <Icon className="w-5 h-5" />
              )}
            </div>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">{item.value}</p>
            <p className="text-xs text-slate-500 mt-1">{item.label}</p>
          </div>
        );
      })}
    </div>
  );
}