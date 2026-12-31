import React from 'react';
import {
  User, Camera, Building2, History, Gamepad2, TrendingUp, Users, Bell, Trophy, Crown,
  LayoutGrid, ChevronRight, ShoppingBag,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export const PROFILE_TAB_IDS = new Set([
  'data', 'avatar', 'inventory', 'shop-orders', 'shop-watches', 'company', 'history', 'stats', 'elo', 'friends', 'notif', 'achievements', 'quick',
]);

/** @param {string} id */
export function getProfileSectionLabel(id) {
  for (const g of PROFILE_NAV_GROUPS) {
    const hit = g.items.find((i) => i.id === id);
    if (hit) return hit.label;
  }
  return 'Dane';
}

export const PROFILE_NAV_GROUPS = [
  {
    title: 'Konto',
    items: [
      { id: 'data', label: 'Dane', icon: User, hint: 'Imię, adres, login' },
      { id: 'avatar', label: 'Zdjęcie', icon: Camera, hint: 'Awatar i emoji' },
      { id: 'company', label: 'Firma', icon: Building2, hint: 'Profil reklamodawcy' },
    ],
  },
  {
    title: 'Punkty i aktywność',
    items: [
      { id: 'history', label: 'Historia', icon: History, hint: 'Gry i transakcje punktowe' },
      { id: 'inventory', label: 'Ekwipunek', icon: Crown, hint: 'Ramki i awatary ze sklepu' },
      { id: 'shop-orders', label: 'Zamówienia', icon: ShoppingBag, hint: 'Nagrody i śledzenie przesyłek' },
      { id: 'shop-watches', label: 'Obserwacje sklepu', icon: Bell, hint: 'Powiadomienia o dostępności' },
      { id: 'achievements', label: 'Osiągnięcia', icon: Trophy, hint: 'Odznaki i nagrody' },
    ],
  },
  {
    title: 'Gry i społeczność',
    items: [
      { id: 'stats', label: 'Statystyki', icon: Gamepad2, hint: 'Wyniki solo i multiplayer' },
      { id: 'elo', label: 'Turnieje rankingowe', icon: TrendingUp, hint: 'Wykres ELO i ranking' },
      { id: 'friends', label: 'Znajomi', icon: Users, hint: 'Lista znajomych w grach' },
    ],
  },
  {
    title: 'Ustawienia',
    items: [
      { id: 'notif', label: 'Powiadomienia', icon: Bell, hint: 'Email i push' },
      { id: 'quick', label: 'Inne', icon: LayoutGrid, hint: 'Skróty i wylogowanie' },
    ],
  },
];

const ALL_ITEMS = PROFILE_NAV_GROUPS.flatMap((g) => g.items);

export function profileTabFromHash() {
  const id = window.location.hash.replace(/^#/, '');
  return PROFILE_TAB_IDS.has(id) ? id : 'data';
}

/**
 * Nawigacja po podstronach profilu — pionowy panel (desktop) + lista wyboru i przewijane skróty (mobile).
 */
export default function ProfileSectionNav({ value, onChange }) {
  const activeItem = ALL_ITEMS.find((i) => i.id === value) || ALL_ITEMS[0];

  return (
  <div className="space-y-4">
      <div className="lg:hidden">
        <label htmlFor="profile-section-select" className="text-xs font-medium text-slate-600 mb-1.5 block">
          Sekcja profilu
        </label>
        <select
          id="profile-section-select"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-purple-200 bg-white text-slate-900 text-sm px-3 py-2.5 shadow-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
        >
          {PROFILE_NAV_GROUPS.map((group) => (
            <optgroup key={group.title} label={group.title}>
              {group.items.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
        {activeItem?.hint ? (
          <p className="text-xs text-slate-500 mt-2">{activeItem.hint}</p>
        ) : null}
      </div>

      <div className="lg:hidden overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin">
        <div className="flex gap-2 min-w-max">
          {ALL_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = value === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                className={cn(
                  'shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors',
                  active
                    ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-purple-300',
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <nav className="hidden lg:block sticky top-20 self-start w-full max-w-[13.5rem]" aria-label="Nawigacja profilu">
        {PROFILE_NAV_GROUPS.map((group) => (
          <div key={group.title} className="mb-5 last:mb-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 px-2 mb-1.5">{group.title}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = value === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onChange(item.id)}
                      className={cn(
                        'w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                        active
                          ? 'bg-purple-600 text-white font-medium shadow-sm'
                          : 'text-slate-700 hover:bg-purple-50 hover:text-purple-900',
                      )}
                    >
                      <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-white' : 'text-purple-600')} />
                      <span className="flex-1 leading-tight">{item.label}</span>
                      {active ? <ChevronRight className="w-3.5 h-3.5 opacity-80" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}