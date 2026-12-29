import React from 'react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { LayoutDashboard, Eye, Gamepad2, Trophy, User, Gift, ShoppingBag } from 'lucide-react';
import { cn } from '@/lib/utils';

const QUICK_LINKS = [
  { page: 'Dashboard', label: 'Panel', icon: LayoutDashboard },
  { page: 'EarnAds', label: 'Reklamy', icon: Eye },
  { page: 'Games', label: 'Gry', icon: Gamepad2 },
  { page: 'Cashback', label: 'Cashback', icon: ShoppingBag },
  { page: 'Tournaments', label: 'Turnieje', icon: Trophy },
  { page: 'Shop', label: 'Nagrody', icon: Gift },
  { page: 'Profile', label: 'Profil', icon: User },
];

/** Szybka nawigacja pod nagłówkiem — najczęstsze miejsca w aplikacji. */
export default function AppQuickNav({ currentPageName, sectionEnabled }) {
  const links = QUICK_LINKS.filter((l) => {
    if (l.page === 'Dashboard') return sectionEnabled('dashboard');
    if (l.page === 'EarnAds') return sectionEnabled('earnads');
    if (l.page === 'Games') return sectionEnabled('games');
    if (l.page === 'Cashback') return sectionEnabled('cashback');
    if (l.page === 'Tournaments') return sectionEnabled('tournaments');
    if (l.page === 'Shop') return sectionEnabled('shop');
    if (l.page === 'Profile') return sectionEnabled('profile');
    return true;
  });

  if (links.length === 0) return null;

  return (
    <div className="border-b border-purple-100 bg-slate-50/95 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex gap-1.5 py-2 overflow-x-auto scrollbar-thin -mx-1 px-1">
          {links.map(({ page, label, icon: Icon }) => {
            const active = currentPageName === page;
            return (
              <Link
                key={page}
                to={createPageUrl(page)}
                className={cn(
                  'shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors',
                  active
                    ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-purple-300 hover:bg-purple-50',
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}